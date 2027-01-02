// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Standby in the Salon look: the time is the page, the moon beside it, and by night only the time on black. The words of the head
 * row are Clock, Car, Drives, Playing, and More where the car or the driver has more pages than one behind them (Weather,
 * Charging, the valet log). Which page is open is main.js' st.tab as ever, so what it reads only while a page is shown stays so.
 *
 * Every value, word and action is the one of pages.js; what every app has in common is lib/salonapp.js.
 */
const lib = (built, repo) => { try { return require(built); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require(repo); } };
const S = lib('./garage_salon', '../../lib/salonapp');
const UI = lib('./garage_ui', '../../lib/ui');
const M = require('./model');
const P = require('./pages');
const PK = require('./parked');
const WX = require('./weather');
const A = require('./art');
const NP = require('./nowplaying');
const X = P.shared, INFO = P.INFO, isNum = M.isNum, f0 = X.f, tr = UI.shared.tr;
const WORDS = { Glance: 'Car' };                                // what the other look calls a page, and what it is called here
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SKY = { sun: 'sun', partly: 'some', cloud: 'cloud', fog: 'fog', drizzle: 'rain', rain: 'rain', showers: 'rain', sleet: 'snow', snow: 'snow', storm: 'storm' };
const heavy = { w: 800, sp: -0.01 }, CLOCK = 0, CAR = 1, DRIVES = 2, TRIPS = 3, VALET = 4, PLAYING = 5;
let U = X.units({});
const cap = (s) => { const t = tr(s); return t.charAt(0).toUpperCase() + t.slice(1); };
const rgb = (c) => (typeof c === 'string' ? S.Salon.hex(c) : c.slice(0, 3));
/** Words that are turned one by one and then put together. */
const said = (l) => l.filter(Boolean).map((t) => tr(t)).join(' ');
/** A text whose figures are put in after it is turned: say('{0} to {1}', a, b). Each figure is turned by itself. */
function say(t) { const a = arguments; return tr(t).replace(/\{(\d)\}/g, (m, i) => tr(String(a[+i + 1]))); }
/** What a colour of the other look is worth here: amber and red only where something is wrong. */
const inkOf = (p, c) => (c === 'bad' ? p.c.bad : c === 'warm' ? p.c.warn : p.c.ink);
const quoted = (km, d) => { const q = X.dist(km, d).split(' '); return { value: q[0], unit: q[1] }; };

/* ---------- Clock ---------- */
/** By night the figures are the cabin's light, or the app's own colour; on a light page that is a dark ink, so the light itself. */
const nightHue = () => (UI.look.day ? X.hex(UI.mix(UI.ambRaw(), '#ffffff', 0.62)) : X.hex(UI.C.accent));
/** Every digit in a slot of one width, so a new minute moves nothing. Returns { w, size }. o.mid: x is the middle; most: no wider. */
function figures(p, st, now, x, y, size, c, o) {
    const s = st.settings, q = M.timeText(now, s.clock), font = { w: 900, sp: 0, raw: true }, blink = s.secs === 'colon' && now.getSeconds() % 2 === 1, tail = s.secs === 'secs' || q.ampm ? 0.44 : 0;
    const slots = (z) => M.digitSlots(q.text.replace(' ', ''), (ch) => p.width(ch, z, font) - 0.08 * z, 0);
    let sl = slots(size);
    if (o.most && sl.w + tail * size > o.most) { size *= o.most / (sl.w + tail * size); sl = slots(size); }
    const x0 = o.mid ? x - sl.w / 2 : x - size * 0.045 - Math.max(0, sl.slots[0].w - (p.width(sl.slots[0].ch, size, font) - 0.08 * size)) / 2;     // the first one stands on the edge of the text
    sl.slots.forEach((k) => p.faded(k.ch === ':' && blink ? 0.18 : 1, () => p.text(k.ch, x0 + k.x + k.w / 2, y, size, c, { w: 900, sp: 0, raw: true, align: 'center' })));
    const sx = x0 + sl.w + size * 0.07, small = { w: 800, sp: -0.02, raw: true };
    if (s.secs === 'secs') p.text(('0' + now.getSeconds()).slice(-2), sx, y, size * 0.3, o.small || p.c.mute, small);
    if (q.ampm) p.text(q.ampm, sx, y - (s.secs === 'secs' ? size * 0.52 : 0), size * 0.17, o.small || p.c.mute, small);
    return { w: sl.w + tail * size, size: size };
}
/** What a value that asks for a look is called: a colour never stands without its word. */
function named(g, v) {
    const ice = g.label === 'Outside' && M.iceRisk(v.outside), low = g.color === 'warm' || g.color === 'bad';
    if (ice && ice.level === 'likely') return ['Ice likely', 'bad'];
    if (ice && ice.level === 'possible') return ['Ice possible', 'warm'];
    if (low && g.label === 'Range') return [g.color === 'bad' ? 'Range, refuel now' : 'Range, getting short', g.color];
    if (low && g.label === '12 V battery') return [g.color === 'bad' ? '12 V, charge it' : '12 V, getting low', g.color];
    if (low && /attery$/.test(g.label)) return ['Battery, getting low', g.color];
    return [g.label, null];
}
/** One of glanceCards' numbers as a value of a page. */
function value(p, g, v, face) {
    const q = named(g, v);
    return { key: 'val|' + g.label, value: num(g).value, unit: g.unit, text: q[0], c: q[1] ? inkOf(p, q[1]) : p.c.ink, run: () => explain(face, v, g.info, () => (g.sub ? [[g.label, cap(g.sub)]] : [])) };
}
const num = (g) => ({ value: isNum(g.value) ? g.value.toFixed(g.decimals || 0) : '--', unit: g.unit });
/** Under the time at most three: what stands outside, the range, and the battery that matters in this car. */
function around(v, p, f, face) {
    const all = P.glanceCards(v, f.act, f.st.settings.clock).filter((c) => c.kind === 'stat').map((c) => c.g), by = (n) => all.filter((g) => g.label === n)[0];
    return [by('Outside'), by('Range'), by('Battery') || by('Hybrid battery') || by('12 V battery')].filter(Boolean).map((g) => value(p, g, v, face));
}
function clock(p, f, face) {
    const st = f.st, v = f.v, s = st.settings, now = UI.T.carTime(st.now), np = Math.round((st.nightP || 0) * 12) / 12, menu = st.menuA === undefined ? 1 : st.menuA, still = s.nightLook !== 'full';
    // the quiet night clock: the room goes dark first, then the time comes up alone in its place
    const black = still ? 1 - (1 - np * (p.c.night ? 0.85 : 0)) * (1 - np * (1 - menu)) : 0, day = still ? 1 - Math.min(1, np * 2) : 1, night = still ? Math.max(0, np * 2 - 1) : 0;
    if (black < 1) { face.room(p, 't'); face.thing(p, 'standby', 1270, 556, 430); } else p.cv.clear([0, 0, 0]);
    if (black > 0 && black < 1) p.cv.fillRect(-p.sides[0], -p.above, p.w + p.sides[0] + p.sides[1], p.h + p.above + 2, [0, 0, 0, Math.round(255 * black)]);
    p.faded(day, () => {
        const note = v.parked && v.parked.text ? p.even(v.parked.text, 32, 620, Object.assign({ raw: true }, heavy)) : null, list = around(v, p, f, face).map((q) => { if (menu <= 0.5) q.run = null; return q; }), vt = p.values(list, 74, 900, true);
        let top = 112;
        if (note) {
            p.stage.put(S.Salon.thing('park'), 74 + 32, top + 68, 64, { still: true });
            p.block(note, 158, top + (note.length < 2 ? 15 : 0), 32, 1.2, p.c.ink, heavy);
            top += Math.max(70, note.length * 38.4) + 14;
        }
        const room = vt - 30 - top - 64, h = Math.min(290 * 0.84, room), q = figures(p, st, now, 74, top + Math.max(0, (room - h) * 0.42) + h * 0.985, h / 0.84, p.c.ink, { most: 705 });
        const y = top + Math.max(0, (room - h) * 0.42) + h + (q.size < h / 0.84 ? 4 : 22);
        p.text(M.dateText(now), 74, y + 36, 38, p.c.ink, { w: 600, sp: -0.01 });
        p.values(list, 74, 900);
        if (menu > 0.5) p.press(56, top - 6, 900, y + 50 - top, 'about', () => face.explain(INFO.clock), 30).ring('about', 56, top - 6, Math.min(900, Math.max(q.w, p.width(M.dateText(now), 38)) + 50), y + 60 - top, 30);
    });
    if (night > 0) p.faded(night, () => {
        const ink = rgb(M.nightFigure(nightHue(), s.bright)), c = p.c.night || black >= 1 ? ink : p.c.ink, list = M.nightLine(s.under, v.has).map((n) => (n === 'speed' ? f0(U.speed(v.speed)) + ' ' + U.speedU : X.deg(v.outside)));
        const mid = 960, size = list.length ? 380 : 440, y = p.h / 2 - 20 + size * 0.36 - (list.length ? 44 : 0);
        const q = figures(p, st, now, mid, y, size, c, { mid: true, small: c, most: 1500 });
        void q;
        list.forEach((t, i) => p.text(t, mid + (i - (list.length - 1) / 2) * 340, y + 112, 62, c, { w: 800, sp: -0.02, align: 'center', raw: true }));
    });
    // with the head row gone a tap, a press or a turn of the knob only brings it back
    if (menu <= 0.5) { p.press(-p.sides[0], -p.above, p.w + p.sides[0] + p.sides[1], p.h + p.above, 'wake', f.act.wake, 0); if (p.on('wake')) f.act.wake(); }
    face.head(p, { a: menu });
}

/* ---------- what a value means, with what it was in the last minutes ---------- */
function explain(face, v, info, live) {
    const hist = info === INFO.outside ? { l: v.outsideHist, t: (n) => U.temp(n), u: U.tempU, d: 0, name: 'Outside' } : info === INFO.battery && v.has('volts') ? { l: v.voltsHist, t: (n) => n, u: 'V', d: 1, name: '12 V battery' } : null;
    const l = hist && hist.l ? hist.l.map((n) => (isNum(n) ? hist.t(n) : null)) : [], real = l.filter(isNum);
    if (real.length < 2) { face.explain(info, live); return; }
    face.explain(Object.assign({}, info, { chart: (p, x, y, w, h) => {
        const lo0 = Math.min.apply(null, real), hi0 = Math.max.apply(null, real), more = Math.max(0, 2 - (hi0 - lo0)) / 2, lo = lo0 - more, hi = hi0 + more, at = (n) => (n - lo) / (hi - lo), runs = [[]], n0 = Math.max(60, l.length);
        l.forEach((n, i) => { if (n === null) runs.push([]); else runs[runs.length - 1].push([(n0 - l.length + i) / (n0 - 1), at(n)]); });
        p.text(hist.name, x, y - 26, 28, p.c.mute);
        p.graph(x, y, w, h, { runs: runs.filter((r) => r.length), levels: [lo, hi].map((n) => ({ at: at(n), text: n.toFixed(hist.d) + ' ' + hist.u })), foot: [[0, '10 min ago'], [1, 'now']] });
    } }), live);
}

/* ---------- Car ---------- */
const DOOR = { driver: 'driver door', passenger: 'passenger door', 'driver rear': 'driver rear door', 'passenger rear': 'passenger rear door' }, doorName = (n) => DOOR[n] || n;
function car(p, f, face) {
    const v = f.v, st = f.st, cards = P.glanceCards(v, f.act, st.settings.clock), stats = cards.filter((c) => c.kind === 'stat').map((c) => Object.assign({ key: c.g.label }, c.g)), words = cards.filter((c) => c.kind === 'word');
    face.room(p, cards.length > 1 ? 'g' : 't');
    face.head(p);
    if (!cards.length) { face.thing(p, 'standby', 1270, 556, 430); face.one(p, { big: { text: 'Waiting', size: 210, c: p.c.mute }, says: 'Values appear as the car sends them.' }); return; }
    const doors = words.filter((c) => c.raw && c.raw.doors)[0], take = (name) => { const i = stats.findIndex((g) => g.label === name); return i < 0 ? null : stats.splice(i, 1)[0]; };
    let big, values = [];
    if (doors) {
        const open = doors.raw.open, hood = doors.color === 'bad';
        big = { text: open.length === 1 ? cap(doorName(open[0]) + ' open') : cap(doors.big), raw: true, size: open.length === 1 && doorName(open[0]) !== open[0] ? 130 : 180, lines: open.length === 1 && doorName(open[0]) !== open[0] ? 2 : 1, c: open.length ? inkOf(p, hood ? 'bad' : 'warm') : p.c.ink };
        const low = open.length > 1 ? cap(doorName(open[0])) + open.slice(1).map((n) => ', ' + tr(doorName(n))).join('') + '.' : v.locked === true ? 'The car is locked.' : v.locked === false ? 'The car is not locked.' : doors.label;
        values = ['Outside', 'Range', '12 V battery'].map(take).filter(Boolean);
        face.one(p, { big: big, says: low, w: 760, about: () => face.explain(INFO.doors), values: values.map((g) => value(p, g, v, face)) });
    } else {
        const g = take('Range') || take('Outside') || stats.shift(), w = g ? null : words.shift();
        values = ['Outside', '12 V battery', 'Battery', 'Hybrid battery'].map(take).filter(Boolean).slice(0, 3);
        face.one(p, { big: g ? Object.assign({ text: num(g).value, unit: g.unit, size: 250, c: inkOf(p, g.color) }) : { text: cap(w.big || w.label), raw: true, size: 190 }, says: g ? [tr(named(g, v)[0]) + '.', g.sub && named(g, v)[0] === g.label ? cap(g.sub) + '.' : ''].join(' ').trim() : w.sub, w: 760, about: () => explain(face, v, (g || w).info), values: values.map((q) => value(p, q, v, face)) });
    }
    // everything else the car says, each in a row of its own
    const rows = [];
    stats.forEach((g) => rows.push({ key: 'row|' + g.label, name: g.label, sub: g.sub, big: num(g).value + ' ' + num(g).unit, c: inkOf(p, g.color), run: () => explain(face, v, g.info) }));
    words.filter((c) => c !== doors).forEach((c) => {
        const pk = c.raw && c.raw.park;
        if (pk) rows.unshift({ key: 'park', name: pk.empty ? 'Where did you park?' : pk.text, raw: !pk.empty, sub: pk.empty ? c.sub : tr(c.label) + ', ' + tr(c.sub), pen: true, thing: 'park', run: f.act.noteOpen });
        else rows.push({ key: 'row|' + c.label, name: c.label, sub: c.sub, big: cap(c.big), c: p.c.ink, run: () => face.explain(c.info) });
    });
    if (rows.length) face.list(p, 'car', rows.map((r) => line(p, r, 900)), { x: 920, w: 900, top: Math.max(112, 112 + (p.h - 150 - rows.length * 120) / 2) });
    else if (cards.length > 1) face.thing(p, 'standby', 1380, 556, 400);
}
/** One thing the car says: its name with what belongs to it, and the value large at the right. */
function line(p, r, w) {
    const c = p.c, lead = r.thing ? 104 : 0, bw = r.big ? p.width(r.big, 46, { w: 900, sp: -0.035 }) : r.pen ? 60 : 0, room = w - 60 - lead - bw - 30, a = p.lines(r.name, 32, room, Object.assign({ raw: r.raw }, heavy)), b = r.sub ? p.lines(r.sub, 27, room) : [], inner = a.length * 38 + (b.length ? 4 + b.length * 32 : 0), h = Math.max(108, inner + 34);
    return { high: h, keys: [r.key], draw: (x, y) => {
        p.cv.roundRect(x, y, w, h, 30, c.night ? c.soft : [255, 255, 255, 200]);
        if (r.thing) p.stage.put(S.Salon.thing(r.thing), x + 66, y + h / 2 + 36, 72, { still: true });
        const ty = p.block(a, x + 30 + lead, y + (h - inner) / 2, 32, 38 / 32, c.ink, heavy);
        if (b.length) p.block(b, x + 30 + lead, ty + 4, 27, 32 / 27, c.mute);
        if (r.big) p.text(r.big, x + w - 30, y + h / 2 + 16, 46, r.c || c.ink, { w: 900, sp: -0.035, align: 'right' });
        if (r.pen) p.icon('pen', x + w - 66, y + h / 2 - 18, 36);
        p.ring(r.key, x, y, w, h, 30); p.press(x, y, w, h, r.key, r.run, 30);
    } };
}

/* ---------- Drives ---------- */
function outsideOf(s) { const lo = U.temp(s.lo), hi = U.temp(s.hi); return Math.round(lo) === Math.round(hi) ? X.deg(s.lo) : f0(lo) + ' to ' + X.deg(s.hi); }
function drives(p, f, face) {
    const v = f.v, st = f.st, d = v.drives, now = st.now, s = d ? d.summary(now) : null, day = d ? d.day(now) : null, time = (ms) => M.shortTime(ms, st.settings.clock);
    face.room(p, 'g');
    face.head(p);
    if (!s) face.one(p, { big: { text: 'No drive', size: 180, c: p.c.mute }, says: 'No drive yet today. It starts by itself when the car moves.', w: 740, about: () => face.explain(INFO.drive) });
    else {
        const t = X.hm(s.min), values = [{ key: 'time', value: t, text: 'Time', run: () => face.explain(INFO.drive) }];
        if (isNum(s.avg)) values.push({ key: 'avg', value: f0(U.speed(s.avg)), unit: U.speedU, text: 'Average', run: () => face.explain(INFO.drive) });
        if (isNum(s.fuel)) values.push({ key: 'fuel', value: f0(s.fuel, 1), unit: 'l/100 km', text: 'Fuel', c: inkOf(p, M.fuelBand(s.fuel)), run: () => face.explain(INFO.drive) });
        face.one(p, { big: Object.assign({ size: 250 }, { text: quoted(s.km, 1).value, unit: U.distU }), w: 740, values: values,
            says: [say(s.live ? 'This drive, since {0}.' : 'Last drive, began at {0}.', time(s.start)), isNum(s.lo) ? say('Outside {0}.', outsideOf(s)) : ''].join(' ').trim(),
            about: () => face.explain(INFO.drive, () => [['Distance', X.dist(s.km, 1)], ['Time', t]].concat(isNum(s.avg) ? [['Average', f0(U.speed(s.avg)) + ' ' + U.speedU]] : [], isNum(s.fuel) ? [['Fuel (trip computer)', f0(s.fuel, 1) + ' l/100 km']] : [], isNum(s.lo) ? [['Outside', outsideOf(s)]] : [], [['Started', time(s.start) + (s.live ? ', still going' : '')]])) });
    }
    const x = 900, y = 176, foot = p.h - 104, h = foot - y - 76, w = 800;
    p.rise(face.t0 + 80, (dy) => {
        if (!day || !day.n) { p.text('Today', x, 150 + dy, 28, p.c.mute); p.graph(x, y + dy, w, h, { runs: [], levels: [{ at: 0, text: '' }] }); p.text('Nothing driven today', x + 30, y + 60 + dy, 32, p.c.ink, heavy); return; }
        // the distance so far today, on even steps from the first drive's hour to the next hour after now
        const h0 = UI.T.carTime(day.pts[0][0]); h0.setMinutes(0, 0, 0);
        const t0 = UI.T.fromCar(h0.getTime()), hrs = Math.max(4, Math.ceil((now - t0) / 3600000 / 4) * 4), t1 = t0 + hrs * 3600000, top = Math.max(5, U.dist(day.km) * 1.15), run = [], at = (t) => (t - t0) / (t1 - t0);
        day.pts.forEach((q) => run.push([Math.min(1, at(q[0])), U.dist(q[1]) / top]));
        if (now > day.pts[day.pts.length - 1][0]) run.push([Math.min(1, at(now)), U.dist(day.km) / top]);
        const total = X.dist(day.km, 1);
        p.text(say(day.n === 1 ? 'Today: {0} drive, {1}, {2}' : 'Today: {0} drives, {1}, {2}', day.n, total, X.hm(day.min)), x, 150 + dy, 28, p.c.mute, { raw: true });
        p.graph(x, y + dy, w, h, { runs: [run], levels: [{ at: 0, text: '' }, { at: U.dist(day.km) / top, text: f0(U.dist(day.km)) + ' ' + U.distU }], foot: [0, 0.5, 1].map((q) => [q, time(t0 + (t1 - t0) * q)]) });
        p.ring('today', x - 20, 112, 960, h + 110, 30); p.press(x - 20, 112, 960, h + 110, 'today', () => face.explain(INFO.today), 30);
    });
    p.pills(x, foot + 14, [{ key: 'trips', text: 'Trip book', icon: 'list', run: () => f.act.tab(TRIPS) }]);
}
function trips(p, f, face) {
    const v = f.v, st = f.st, c = p.c, b = v.book, now = st.now, time = (ms) => M.shortTime(ms, st.settings.clock), dst = (km, d) => U.dist(km).toFixed(d) + ' ' + tr(U.distU);
    const cur = v.drives && v.drives.cur && v.drives.cur.km >= 0.05 ? v.drives.cur : null, liveKm = cur ? cur.km : 0, off = st.settings.trips === false, lw = 1100;
    const rows = (cur && !off ? [{ s: cur.start, e: Math.max(cur.end, cur.start), km: cur.km, l: null, live: true }] : []).concat(b ? b.list.slice().reverse() : []);
    face.room(p, 'g');
    face.sub(p, 'Trip book', { right: [{ key: 'why', icon: 'help', run: () => face.explain(INFO.trips) }] });
    if (!rows.length) face.one(p, { big: { text: off ? 'The trip book is off' : 'No trips yet', size: 130, lines: 2 }, says: off ? 'Settings: Trip book' : 'Every drive is written down by itself.', w: 900 });
    else {
        const today = UI.T.carTime(now), same = (a, q) => a.getFullYear() === q.getFullYear() && a.getMonth() === q.getMonth() && a.getDate() === q.getDate(), raw = { raw: true };
        face.list(p, 'trips', rows.map((q, i) => ({ high: 84, gap: 0, keys: ['trip' + i], draw: (x, y) => {
            p.press(x, y, lw, 84, 'trip' + i, () => {}, 20);
            if (y > p.h || y < 20) return;
            const d = UI.T.carTime(q.s), ink = { w: q.live ? 900 : 600, raw: true }, ty = y + 53;
            if (p.on('trip' + i)) p.cv.roundRect(x - 16, y + 12, 5, 60, 2.5, c.ink);
            // whole litres only, and only from 2 on: one litre up or down is the slope the car stands on
            p.text(tr(same(d, today) ? 'Today' : DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()]), x, ty, 30, c.mute, raw);
            p.text(tr(time(q.s) + (q.live ? ', driving' : ' to ' + time(q.e))), x + 210, ty, 30, c.ink, ink);
            p.text(dst(q.km, q.km < 100 ? 1 : 0), x + 690, ty + 2, 36, c.ink, { w: 900, sp: -0.03, align: 'right', raw: true });
            p.text(tr(X.hm((q.e - q.s) / 60000)), x + 890, ty, 30, c.ink, { align: 'right', raw: true });
            if (q.l !== null && q.l >= 2) p.text(tr('about ' + Math.round(q.l) + ' l'), x + lw, ty, 30, c.mute, { align: 'right', raw: true });
            p.cv.fillRect(x, y + 82.5, lw, 1.5, c.line);
        } })), { w: lw, gap: 0 });
    }
    // the months, and under them what this tank has given
    const x = 1260, w = 588, tank = !!(b && b.tank), ms = b ? b.months(now, 6) : [], m = ms[ms.length - 1], since = tank ? b.since(liveKm) : null;
    if (!m) return;
    p.rise(face.t0 + 80, (dy) => {
        const end = tank ? p.h - 240 : p.h - 20, note = p.lines('This month: ' + m.n + (m.n === 1 ? ' drive, ' : ' drives, ') + X.hm(m.min) + (m.per100 !== null ? ', about ' + m.per100.toFixed(1) + ' l/100 km' : ''), 27, w), base = end - 46 - note.length * 34, vals = ms.map((q, i) => U.dist(q.km + (i === ms.length - 1 ? liveKm : 0))), top = Math.max.apply(null, vals.concat([1])), slot = w / vals.length, ph = base - 196;
        p.ring('months', x - 20, 104, w + 40, end - 104, 30); p.press(x - 20, 104, w + 40, end - 104, 'months', () => face.explain(INFO.months), 30);
        p.text(tr('By month') + ', ' + tr(U.distU), x, 138 + dy, 28, c.mute, { raw: true });
        vals.forEach((q, i) => {
            const cx = x + slot * (i + 0.5), bh = q > 0 ? Math.max(8, q / top * ph) : 0, on = i === vals.length - 1;
            if (bh) p.cv.roundRect(cx - 24, base - bh + dy, 48, bh, Math.min(14, bh / 2), on ? c.pill : c.faint);
            p.text(q > 0 ? String(Math.round(q)) : '0', cx, base - bh - 12 + dy, 28, on ? c.ink : c.mute, { w: 800, align: 'center', raw: true });
            p.text(MON[ms[i].key % 100 - 1], cx, base + 36 + dy, 26, on ? c.ink : c.mute, { align: 'center' });
        });
        p.block(note, x, base + 48 + dy, 27, 34 / 27, c.ink);
        if (!tank) return;
        const y = p.h - 200 + dy;
        p.cv.fillRect(x, y - 12, w, 1.5, c.line);
        p.ring('tank', x - 20, y - 4, w + 40, 196, 30); p.press(x - 20, y - 4, w + 40, 196, 'tank', () => face.explain(INFO.refuel), 30);
        p.text('Since refuelling', x, y + 34, 28, c.mute);
        if (!since) { p.block(p.lines('Counts from the next time you refuel', 30, w), x, y + 54, 30, 1.3, c.ink); return; }
        const d = UI.T.carTime(since.t), nw = p.text(f0(U.dist(since.km)), x, y + 96, 64, c.ink, { w: 900, sp: -0.045, raw: true }), uw = p.text(U.distU, x + nw + 8, y + 96, 30, c.ink, heavy);
        p.text(since.per100 !== null ? 'about ' + since.per100.toFixed(1) + ' l/100 km' : 'l/100 km from 5 litres on', x + nw + uw + 36, y + 96, 30, since.per100 !== null ? c.ink : c.mute, { most: w - nw - uw - 36 });
        p.block(p.lines('since ' + DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()] + ', ' + Math.round(since.l) + ' l used, ' + since.filled + ' l filled', 26, w), x, y + 110, 26, 1.25, c.mute);
    });
}
const X0 = 72;

/* ---------- Now playing ---------- */
let made = { key: '', im: null };
/** A song without a cover: a sleeve in its album's two colours, as a picture. */
function sleeve(cols) {
    const key = cols.join('');
    if (made.key === key) return made.im;
    const n = 200, a = rgb(cols[0]), b = rgb(cols[1]), d = Buffer.alloc(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const k = (y * n + x) * 4, q = Math.sqrt((x - n * 0.2) * (x - n * 0.2) + (y - n * 0.95) * (y - n * 0.95)) / n, e = Math.max(0, Math.min(1, ((q * 4.2) % 1) * 40)) * (Math.floor(q * 4.2) % 2 ? 0.16 : 0), m = Math.max(0, Math.min(1, (x + y) / (2 * n)));
        for (let i = 0; i < 3; i++) { const c = a[i] + (b[i] - a[i]) * m; d[k + i] = Math.round(c + (255 - c) * e); }
        d[k + 3] = 255;
    }
    made = { key: key, im: { w: n, h: n, data: d } };
    return made.im;
}
function playing(p, f, face) {
    const q = f.v.playing, c = p.c;
    if (!q) { face.room(p, 't'); face.thing(p, 'standby', 1270, 556, 430); face.head(p); face.one(p, { big: { text: 'Quiet', size: 250, c: c.mute }, says: 'Nothing playing. A song from a phone, CarPlay, Android Auto or USB shows here.', about: () => face.explain(INFO.playing) }); return; }
    // the room's panel takes the cover's own light; without a cover a sleeve in the album's two colours stands there
    const im = q.coverImg && q.coverImg.w > 0 && q.coverImg.h > 0 ? q.coverImg : null, cols = im && im.colours ? im.colours : q.colours, side = Math.min(410, p.h - 200), k = im ? Math.min(side / im.w, side / im.h) : 0, w = im ? im.w * k : side, h = im ? im.h * k : side, foot = p.h - 76;
    p.stage.room('t', rgb(cols[0]));
    if (im) p.stage.cover('cover' + (im.ver || 0), im, 1290 - w / 2, foot - h, w, h);
    else {                                                       // the record looks out of its sleeve
        const r = side * 0.46, cx = 1230 + side * 0.34, cy = foot - side / 2;
        p.cv.circle(cx, cy, r, [14, 15, 20]); [0.86, 0.72, 0.58].forEach((k) => p.cv.arc(cx, cy, r * k - 1.5, r * k, 0, 360, [255, 255, 255, 26]));
        p.stage.cover('sleeve' + cols.join(''), sleeve(cols), 1230 - side / 2, foot - side, side, side);
    }
    face.head(p);
    const tw = 690, time = isNum(q.elapsed), by = p.h - 92, name = q.title || q.album, src = q.source + (q.playing ? '' : q.state === 'pause' ? ', paused' : q.state === 'stop' ? ', stopped' : ''), big = { w: 900, sp: -0.04, raw: true };
    let size = 104, l = null;
    const art = q.artist ? p.lines(q.artist, 44, tw, { w: 800, sp: -0.02, raw: true }, 3) : [], alb = q.album && q.title ? p.lines(q.album, 32, tw, { raw: true }, 2) : [], room = (time ? by - 40 : p.h - 40) - 168 - art.length * 54 - alb.length * 42 - 24;
    for (; size > 40; size -= 6) { l = p.even(name, size, tw, big); if (l.length <= 3 && l.length * size <= room && l.every((t) => p.width(t, size, big) <= tw)) break; }
    p.rise(face.t0, (dy) => {
        p.text(src, 74, 144 + dy, 28, q.playing ? c.mute : c.warn, { w: 800 });
        let y = 168 + Math.max(0, (room - l.length * size) * 0.4) + dy;
        y = p.block(l, 74 - size * 0.04, y, size, 1, c.ink, big) + 20;
        y = p.block(art, 74, y, 44, 54 / 44, c.ink, { w: 800, sp: -0.02 });
        p.block(alb, 74, y + 2, 32, 42 / 32, c.mute);
        p.ring('about', 52, 112, tw + 44, by - 140, 30); p.press(52, 112, tw + 44, by - 140, 'about', () => face.explain(INFO.playing), 30);
    });
    if (!time) return;
    p.text(NP.clock(q.elapsed), 74, by + 54, 30, c.ink, { w: 800, raw: true });
    if (!isNum(q.total)) return;
    const at = Math.max(0, Math.min(1, q.elapsed / q.total));
    p.cv.roundRect(74, by, tw, 10, 5, c.line); p.cv.roundRect(74, by, Math.max(10, tw * at), 10, 5, c.ink);
    p.text(NP.clock(q.total), 74 + tw, by + 54, 30, c.mute, { w: 800, raw: true, align: 'right' });
}

/* ---------- More: Weather, Charging, the valet log ---------- */
const MORE = {};
MORE[P.WEATHER_TAB] = { icon: 'some', sub: (f) => { const w = f.v.weather || {}; return w.now ? X.whole(w.now.t) + ', ' + tr(WX.sky(w.now.code).text) : tr(w.place ? 'No forecast yet' : 'Pick a place'); } };
MORE[P.CHARGING_TAB] = { icon: 'bolt', sub: (f) => { const el = f.v.electric; return el && isNum(el.soc) ? f0(el.soc) + ' %, ' + tr(el.charging ? 'charging' : 'not charging') : tr('Waiting for the Electric app'); } };
MORE.Valet = { icon: 'lock', name: 'Valet log', sub: (f) => { const r = f.v.valet; return r && r.on ? tr('On since ' + M.shortTime(r.since, f.st.settings.clock)) : tr('Off'); } };
function more(list) {
    return (p, f, face) => {
        face.room(p, 'g');
        face.head(p);
        face.list(p, 'more', list.map((q) => { const m = MORE[q.name]; return face.row(p, { key: 'more|' + q.name, text: m.name || q.name, icon: m.icon, subs: p.lines(m.sub(f), 26, 1400, { raw: true }), end: { icon: 'right' }, run: () => f.act.tab(q.tab) }); }));
    };
}
function charging(p, f, face) {
    const v = f.v, st = f.st, el = v.has('electric') && v.electric && isNum(v.electric.soc) ? v.electric : null, s = v.charging, c = s && s.cur, add = c ? s.added() : null, on = !!(el && el.charging), time = (ms) => M.shortTime(ms, st.settings.clock);
    face.room(p, 't');
    p.stage.put(S.Salon.thing('electric'), 1270, 560, 430, { since: face.t0, part: el ? el.soc / 100 : 0 });
    face.head(p);
    const live = () => (!c ? [] : [['Added', '+' + f0(add.soc) + ' %']].concat(isNum(add.range) ? [['Range added', '+' + X.dist(add.range)]] : [], [['From', f0(c.soc0) + ' %'], ['Began', time(c.t0)]], on ? [] : [['Ended', time(c.t)]], [['Time', X.hm(add.ms / 60000)]], el && isNum(el.range) ? [[el.kind === 'phev' ? 'Electric range' : 'Range', X.dist(el.range)]] : []));
    const values = !c ? [] : [{ key: 'added', value: '+' + f0(add.soc), unit: '%', text: on ? 'This charge' : 'Last charge' }].concat(isNum(add.range) ? [Object.assign({ key: 'addrange', text: 'Range added' }, { value: '+' + quoted(add.range).value, unit: U.distU })] : [], [{ key: 'ctime', value: X.hm(add.ms / 60000), text: 'Time' }]);
    values.forEach((q) => { q.run = () => face.explain(INFO.charging, live); });
    if (!el) { face.one(p, { big: { text: 'Waiting', size: 210, c: p.c.mute }, says: 'Waiting for the Electric app', values: values, about: () => face.explain(INFO.charging, live) }); return; }
    const l = on ? [isNum(el.kw) ? say('{0} kW.', f0(Math.abs(el.kw), 1)) : tr('Charging') + '.', isNum(el.eta) ? say('{0} to {1} %, ready at {2}.', X.hm(el.eta), isNum(el.target) ? el.target : 80, time(st.now + el.eta * 60000)) : '']
        : [tr('Not charging') + '.', isNum(el.range) ? say(el.kind === 'phev' ? 'Electric range {0}.' : 'Range {0}.', X.dist(el.range)) : '', c ? '' : tr('No charge seen yet.')];
    face.one(p, { big: { text: f0(el.soc), unit: '%', c: !on && el.soc < 20 ? p.c.warn : p.c.ink }, says: l.filter(Boolean).join(' '), w: 700, values: values, about: () => face.explain(INFO.charging, live) });
}
function weather(p, f, face) {
    const v = f.v, st = f.st, w = v.weather || {}, c = p.c, act = f.act;
    if (!w.place) {
        face.room(p, 'g'); face.head(p);
        p.rise(face.t0, (dy) => A.sky(p.cv, 'partly', 1490, 340 + dy, 400, false));
        face.one(p, { big: { text: !w.auto ? 'Pick a place' : w.lost ? 'Where you are is not known' : 'Looking for where you are', size: 120, lines: 2 }, w: 1080, size: 34, top: 140,
            says: w.auto && w.lost ? 'Our Datalog app tells Standby where the car is: install it and open it once. Or choose a place yourself.' : 'The weather shows here, over your phone\'s internet. Where you are is sent only to about a kilometre.',
            about: () => face.explain(INFO.weather), values: [], foot: 110 });
        p.pills(74, p.h - 106, [{ key: 'place', text: 'Choose a place', icon: 'find', run: act.wxOpen }]);
        return;
    }
    face.room(p, 'g'); face.head(p);
    const day = w.at ? M.dayKey(w.at) : '', now = M.dayKey(st.now), when = w.at ? tr('Updated ' + (day === now ? '' : tr(X.dayName(day)) + ' ') + M.shortTime(w.at, st.settings.clock)) : '', off = w.step === 'offline', bad = off || w.step === 'error', today = w.days[0] && w.days[0].date === now ? w.days[0] : null;
    const place = w.auto ? tr(w.lost ? 'Where you were last' : 'Where you are') : w.place.name + (w.place.area ? ', ' + w.place.area : ''), values = [], x = 940, rw = 908;
    if (w.now && isNum(w.now.wind)) values.push({ key: 'wind', value: f0(U.speed(w.now.wind)), unit: U.speedU, text: 'Wind' });
    if (today) values.push({ key: 'span', value: X.whole(today.lo) + ' / ' + X.whole(today.hi), text: 'Today' });
    if (today && isNum(today.rain)) values.push({ key: 'rain', value: f0(today.rain), unit: '%', text: 'Rain or snow' });
    const pl = p.lines(place, 30, 760, Object.assign({ raw: true }, heavy)), s = w.now ? WX.sky(w.now.code) : null;
    p.rise(face.t0, (dy) => { const y = p.block(pl, 74, 112 + dy, 30, 1.25, c.ink, heavy); if (when) p.text(when, 74, y + 30, 27, c.mute, { raw: true }); });
    const top = 112 + pl.length * 38 + (when ? 44 : 10);
    if (w.now) {
        face.one(p, { big: { text: X.whole(w.now.t), size: 210 }, w: 760, vw: 780, top: top, says: [tr(s.text) + '.', isNum(w.now.feels) ? say('Feels like {0}.', X.whole(w.now.feels)) : ''].join(' ').trim(), values: values, about: () => face.explain(INFO.weather) });
        p.rise(face.t0 + 60, (dy) => A.sky(p.cv, s.art, 680, top + 130 + dy, 230, !w.now.day));
    } else face.one(p, { big: { text: w.busy ? 'Fetching the weather' : 'No forecast yet', size: 110, lines: 2, c: c.mute }, w: 760, top: top, values: [], about: () => face.explain(INFO.weather) });
    // the six days after today: the day, its sky, how likely rain or snow is, and its span on the week's scale
    const days = w.days.filter((d) => d.date > now).slice(0, 6), foot = p.h - 98, pills = [{ key: 'place', text: 'Another place', icon: 'find', small: true, quiet: true, run: act.wxOpen }, off ? { key: 'net', text: 'Get online', small: true, run: act.wxNet } : { key: 'fresh', text: 'Refresh', icon: 'turn', small: true, quiet: true, off: !w.canRefresh, run: act.wxRefresh }];
    p.rise(face.t0 + 80, (dy) => {
        if (!days.length) { p.text(w.now ? 'This forecast is over' : 'Nothing to show yet', x, 200 + dy, 34, c.mute, heavy); return; }
        const lo = Math.min.apply(null, days.map((d) => d.lo)), hi = Math.max.apply(null, days.map((d) => d.hi)), span = Math.max(4, hi - lo), rh = (foot - 116) / 6, b0 = x + 520, b1 = x + rw - 90;
        days.forEach((d, i) => {
            const y = 108 + i * rh + dy, m = y + rh / 2, wet = d.rain >= 30;
            if (i) p.cv.fillRect(x, y, rw, 1.5, c.line);
            p.text(X.dayName(d.date), x, m + 11, 31, c.ink, heavy);
            p.icon(SKY[WX.sky(d.code).art], x + 228, m - 23, 46, c.ink);
            if (isNum(d.rain)) p.text(f0(d.rain) + ' %', x + 375, m + 10, 29, wet ? c.ink : c.mute, { w: wet ? 800 : 600, align: 'right', raw: true });
            p.text(X.whole(d.lo), b0 - 20, m + 11, 31, c.mute, { w: 800, align: 'right', raw: true });
            const a = b0 + (b1 - b0) * (d.lo - lo) / span, b = Math.max(12, (b1 - b0) * (d.hi - d.lo) / span);
            p.cv.roundRect(b0, m - 6, b1 - b0, 12, 6, c.line);
            p.cv.rampRect(a, m - 6, b, 12, 6, [0, 0.25, 0.5, 0.75, 1].map((q) => X.heatColour(d.lo + (d.hi - d.lo) * q)), a, b);
            p.text(X.whole(d.hi), x + rw, m + 11, 31, c.ink, { w: 800, align: 'right', raw: true });
        });
    });
    const px = p.pills(x, foot + 16, pills), note = bad ? w.text : w.busy && w.now ? 'Fetching the weather' : 'Weather data by Open-Meteo.com', nl = p.lines(note, 25, x + rw - px - 8);
    p.block(nl, px + 8, foot + 16 + 32 - nl.length * 16, 25, 32 / 25, bad ? c.warn : c.mute);
}
function valet(p, f, face) {
    const v = f.v, st = f.st, c = p.c, r = v.valet, act = f.act, time = (ms) => M.shortTime(ms, st.settings.clock), rows = P.APP_ROWS, row = (k) => rows.filter((q) => q.key === k)[0];
    if (!r) return;
    const lim = r.on || isNum(r.since) ? r.limits : { speed: st.settings.valetSpeed, rpm: st.settings.valetRpm, dist: st.settings.valetDist }, d = X.distWord(lim.dist).split(' ');
    if (r.on || !isNum(r.since)) {
        face.room(p, 't');
        face.thing(p, 'park', 1270, 530, 360);
        face.head(p);
        const pick = (k) => (r.on ? null : () => face.change(row(k)));
        face.one(p, { big: { text: r.on ? 'On' : 'Off', size: 250 }, w: 690, size: 33,
            says: r.on ? said([tr('On since ' + time(r.since)) + '.', 'The log shows when your PIN is typed again; that also switches it off.']) : 'Before you hand the car over, switch it on with a 4 digit PIN of your choice.',
            values: [{ key: 'lspeed', value: f0(U.speed(lim.speed)), unit: U.speedU, text: 'Speed limit', run: pick('valetSpeed') }, { key: 'lrpm', value: String(lim.rpm), unit: 'rpm', text: 'Engine limit', run: pick('valetRpm') }, { key: 'ldist', value: d[0], unit: d[1], text: 'Distance limit', run: pick('valetDist') }],
            about: () => face.explain(INFO.valet) });
        const b = { key: 'valet', text: r.on ? 'Valet off' : 'Valet on', icon: 'lock', run: r.on ? act.valetOff : act.valetOn };
        p.pill(1500, p.h - 112, b);
        return;
    }
    // the log, after the PIN: what happened, then each limit passed
    const over = (q) => (q ? c.bad : c.ink), list = r.events.slice().reverse(), x = 940, w = 880;
    face.room(p, 'g');
    face.head(p);
    face.one(p, { big: { text: r.top.speed === null ? '--' : f0(U.speed(r.top.speed)), unit: U.speedU, size: 250, c: over(r.top.speed > lim.speed) }, w: 760, says: say('Top speed, {0} to {1}.', time(r.since), time(r.until)),
        values: [{ key: 'rpm', value: r.top.rpm === null ? '--' : f0(r.top.rpm), unit: 'rpm', text: 'Top engine speed', c: over(r.top.rpm > lim.rpm) }, Object.assign({ key: 'km', text: 'Driven', c: over(r.km * 1000 > lim.dist) }, quoted(r.km, 1))], about: () => face.explain(INFO.valet) });
    p.text('While you were away', x, 140, 28, c.mute);
    if (!list.length) p.rise(face.t0 + 80, (dy) => { p.icon('check', x, 190 + dy, 60, c.ok); p.text('No limit passed', x + 84, 236 + dy, 46, c.ink, { w: 900, sp: -0.03 }); p.block(p.lines('Limits: ' + X.limitsWord(lim), 30, w - 84), x + 84, 260 + dy, 30, 1.3, c.mute); });
    else face.list(p, 'events', list.map((e, i) => { const q = X.valetEvent(e, lim, time); const t = q[0].split('  '); return line(p, { key: 'event' + i, name: t[0] + ' ' + tr(t[1]), raw: true, sub: q[1], run: () => {} }, w); }), { x: x, w: w, top: 164, bottom: p.h - 124 });
    p.pills(x, p.h - 104, [{ key: 'valet', text: 'Valet on', icon: 'lock', run: act.valetOn }, { key: 'clear', text: 'Clear the log', quiet: true, run: act.valetClear }]);
}

/* ---------- what is answered or typed ---------- */
function pin(p, f, face) {
    const q = f.st.pin, c = p.c, act = f.act, title = X.PIN_TITLE[q.mode] || '', msg = q.wait ? 'Wait ' + q.wait + ' s' : q.msg || '', x = 1030, gap = 14, kw = (818 - 2 * gap) / 3, kh = (p.h - 22 - 108 + gap) / 4 - gap;
    p.stage.room('g');
    face.sub(p, 'Valet log');
    p.rise(face.t0, (dy) => p.title(title, 74, 130 + dy, 860, 2, 80));
    for (let i = 0; i < 4; i++) { const cx = 124 + i * 120; p.cv.circle(cx, 380, 44, c.night ? c.soft : [255, 255, 255, 225]); p.cv.circle(cx, 380, i < q.text.length ? 20 : 6, i < q.text.length ? c.ink : c.faint); }
    if (msg) p.text(msg, 82, 482, 34, c.warn, Object.assign({ most: 860 }, heavy));
    p.pills(72, p.h - 110, [{ key: 'ok', text: q.mode === 'stop' ? 'Show the log' : 'OK', run: act.pinOk }, { key: 'no', text: 'Cancel', quiet: true, run: act.pinCancel }]);
    [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', 'delete']].forEach((r, i) => r.forEach((k, j) => {
        if (!k) return;
        const kx = x + j * (kw + gap), ky = 108 + i * (kh + gap), del = k === 'delete';
        p.cv.roundRect(kx, ky, kw, kh, 34, c.night ? c.soft : [255, 255, 255, 215]);
        p.text(k, kx + kw / 2, ky + kh / 2 + (del ? 11 : 18), del ? 32 : 52, c.ink, { w: del ? 800 : 900, align: 'center', raw: !del });
        p.ring('pin|' + k, kx, ky, kw, kh, 34); p.press(kx, ky, kw, kh, 'pin|' + k, () => act.pinKey(k), 34);
    }));
}
function place(p, f, face) {
    const e = f.st.wxEdit, w = f.st.wxFind || {}, act = f.act, moving = !!f.st.moving;
    if (w.found && w.found.length) {
        p.stage.room('g');
        face.sub(p, 'Which one?', { right: [{ key: 'again', text: 'Search again', icon: 'find', run: act.wxBack }] });
        face.list(p, 'found', w.found.map((q, i) => line(p, { key: 'place' + i, name: q.name, raw: true, sub: null, run: () => act.wxPick(i), area: q.area }, 1776)).map((it, i) => areaOf(p, it, w.found[i].area)));
        return;
    }
    const right = [{ key: 'go', text: 'Search', icon: 'find', chip: true, on: true, run: w.searching || moving || e.text.trim().length < 2 ? () => {} : act.wxSearch }];
    if (w.offline && w.searchErr) right.unshift({ key: 'net', text: 'Get online', chip: true, run: act.wxNet });
    if (!w.auto) right.unshift({ key: 'here', text: 'Where you are', chip: true, run: act.wxHere });
    face.typing(p, { title: 'Weather', text: e.text, max: X.NAME_MAX, hint: 'A town, a village, a post code', onKey: act.wxKey, moving: moving, right: right, says: w.searching ? 'Searching' : w.searchErr || (w.found ? 'Nothing found. Try another spelling.' : ''), bad: !w.searching });
}
/** Where a place lies, at the right of its row: a name of its own, as it came. */
function areaOf(p, it, area) { const draw = it.draw; return Object.assign(it, { draw: (x, y, w) => { draw(x, y, w); p.text(area || '', x + w - 30, y + it.high / 2 + 10, 29, p.c.mute, { align: 'right', raw: true, most: 1000 }); } }); }
const DIALOGS = {
    note: (p, f, face) => face.typing(p, { title: 'Parked here', text: f.st.noteEdit.text, max: PK.MAX, hint: 'The level, the spot, the street', onKey: f.act.noteKey, right: [{ key: 'gone', text: 'Remove the note', icon: 'bin', chip: true, run: f.act.noteRemove }, { key: 'save', text: 'Save', icon: 'check', chip: true, on: true, run: f.act.noteSave }] }),
    place: place, pin: pin,
    net: (p, f, face) => { const n = f.st.wxNet, act = f.act; face.message(p, { name: 'Internet uplink', title: n.title, text: n.text, buttons: n.busy ? [] : (n.install ? [{ key: 'install', text: 'Install Internet uplink', run: act.wxInstall }] : []).concat([{ key: 'close', text: n.install ? 'Cancel' : 'OK', quiet: !!n.install, run: act.wxNetClose }]) }); },
};
const dialogOf = (st) => (st.noteEdit ? 'note' : st.wxNet ? 'net' : st.wxEdit ? 'place' : st.pin ? 'pin' : null);

/* ---------- the pages ---------- */
/** What stands behind the last word of the head row: [{ name, tab }]. */
const restOf = (st) => (st.tabs || P.TABS).map((n, i) => ({ name: n, tab: i })).filter((q) => q.tab === VALET || q.tab > PLAYING).sort((a, b) => (a.tab === VALET) - (b.tab === VALET));
const DRAW = {}; DRAW[P.WEATHER_TAB] = weather; DRAW[P.CHARGING_TAB] = charging; DRAW.Valet = valet;
module.exports = (o) => {
    let open = false, was = null;                                // the list behind More is open
    const face = new S.Face(Object.assign({ title: P.TITLE, name: 'Standby', hue: '#4B35C4', rows: (f) => P.rowsFor(f.st).concat([S.PANEL_ROW]), topics: P.TOPICS, words: WORDS,
        pages: (f) => {
            const st = f.st, act = f.act, dialog = dialogOf(st), rest = restOf(st), tab = st.tab || 0, inRest = rest.filter((q) => q.tab === tab)[0];
            U = X.units(st.settings);
            if (tab !== was) { was = tab; open = false; }
            if (dialog) return [{ text: '', on: true, draw: DIALOGS[dialog] }];
            const go = (i) => () => { open = false; act.tab(i); }, at = (i) => !open && tab === i;
            return [{ text: 'Clock', draw: clock, on: at(CLOCK), run: go(CLOCK) }, { text: 'Car', draw: car, on: at(CAR), run: go(CAR) }, { text: 'Drives', draw: tab === TRIPS ? trips : drives, on: at(DRIVES) || at(TRIPS), run: go(DRIVES) },
                { text: 'Playing', draw: playing, on: at(PLAYING), run: go(PLAYING) },
                rest.length > 1 ? { text: 'More', draw: open ? more(rest) : inRest ? DRAW[inRest.name] : null, on: open || !!inRest, run: () => { open = true; act.wake(); } } : { text: 'Valet', draw: valet, on: !!inRest, run: go(VALET) }];
        },
        where: (f) => [dialogOf(f.st), f.st.pin && f.st.pin.mode, !!(f.st.wxFind && f.st.wxFind.found && f.st.wxFind.found.length), open].join('|'),
        up: (f) => {
            const st = f.st, act = f.act, d = dialogOf(st), rest = restOf(st);
            if (d === 'note') act.noteCancel(); else if (d === 'net') act.wxNetClose(); else if (d === 'pin') act.pinCancel();
            else if (d === 'place') { if (st.wxFind && st.wxFind.found && st.wxFind.found.length) act.wxBack(); else act.wxCancel(); }
            else if (st.tab === TRIPS) act.tab(DRIVES);
            else if (!open && rest.length > 1 && rest.some((q) => q.tab === st.tab)) open = true;
            else return false;
            return true;
        },
        woken: (f) => { if (f) f.act.wake(); },
        // what a favourite button or a held wheel key did to the wheel heating, for a few seconds over the page
        over: (p, f) => {
            const m = f.st.wheelMsg;
            if (!m) return;
            const t = p.width(m.text, 31, heavy), w = t + 120, x = 960 - w / 2, y = p.h - 112;
            p.faded(f.st.wheelMsgA === undefined ? 1 : f.st.wheelMsgA, () => { p.lie(x, y, w, 84, 42, 2); p.cv.roundRect(x, y, w, 84, 42, p.c.solid); p.cv.circle(x + 44, y + 42, 11, m.ok ? p.c.ok : p.c.warn); p.text(m.text, x + 76, y + 53, 31, p.c.ink, heavy); });
        },
    }, o));
    return face;
};
