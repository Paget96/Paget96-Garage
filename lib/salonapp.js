// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * salonapp.js - a Garage app in the Salon look (salon/, docs/DESIGN.md "Salon"): what every app has in common around its own
 * pages. The head row, Settings, How to use, What's new, About, Send a report, the log, a value's explanation, a list to pick
 * from, the one back arrow, and the wiring to the kit. What the pages say and what a setting does is lib/ui.js's, asked here,
 * never copied: the look without the whole screen (Software, a car without our renderer) is still drawn there.
 *
 *   const S = require('./garage_salon');
 *   const face = new S.Face({ title, name, hue, rows, topics, pages: (f) => [{ text, draw(p, f, face) }], up(f) });
 *   face.attach(ctx);                                     // instead of UI.attach(ctx)
 *   if (await face.render({ v, st, act, t, sig, moving })) return;      // false: the screen is not wholly ours, draw the other look
 *
 * f is that object all the way through: st is the app's own state (page 'main' | 'help' | 'settings', tab, settings, report,
 * demo; keys: a lib/keypage.js page; lock: a lib/pin.js lock), act what it can do. face.paint() draws one picture without a car (tools/salon_shots.js).
 */
const path = require('path');
const lib = (built, repo) => { try { return require(built); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require(repo); } };
const UI = lib('./garage_ui', './ui');
const Salon = lib('./salon', '../salon');
const K = UI.shared;
const IN_APP = (() => { try { require.resolve('./kit/record'); return true; } catch (e) { return false; } })();
const KIT = path.join(__dirname, IN_APP ? 'kit' : '../kit/runtime');
const Steady = require(path.join(KIT, 'steady')), I18N = require(path.join(KIT, 'i18n'));

/** A text in the language shown. This look has no words in capitals: one that only the other look's capitals hold ("GOOD") is said softly. */
const tr = (s) => { const t = K.tr(s); return /[^\x00-\x7f]{4}/.test(t) && t === t.toUpperCase() && t !== t.toLowerCase() && s !== s.toUpperCase() ? (/^[a-z]/.test(s) ? t.charAt(0).toLowerCase() : t.charAt(0)) + t.slice(1).toLowerCase() : t; };

const PLACES = { room: [3, 4], light: [2, 6], big: [4, 3], small: 4, shot: 1, word: 6 };      // pictures held at once, of the 64 the renderer has
/** What a row, a tile or a quiet button lies on: one place for every page of every app, the same as salon/page.js's row. */
const plate = (c) => (c.night ? c.soft : [255, 255, 255, 200]);
/** What of the whole-screen page's left edge the car draws its own, larger < over (kit/runtime/display.js FULL_EMBED), of 1920. */
const CAR_BACK = 104;
/** The place without that edge: no word or button under the car's <, the picture behind them still to the screen's edge. iDrive 8 has no such <. */
function clear(pl) {
    if (!pl.fullEmbed || pl.page || pl.w > pl.h * 3) return pl;
    const a = pl.w / 1920, x = (CAR_BACK - X + 24) * a, y = pl.oy > 6 ? pl.oy - 6 : pl.oy;
    return Object.assign({}, pl, { page: { x: x, y: y, w: pl.w - x, h: pl.h - y } });
}
const TOP = 108, X = 72, W = 1776;                                // a page's lists: from here down, from here to the right
const COMING_MS = 1500;                                          // so long the renderer may take to come before the other look is drawn
const TICK_MS = 250;                                              // values are looked at so often; what moves, in every picture
const name8 = { w: 800, sp: -0.01 }, soft6 = { w: 600, sp: -0.005 }, RAW = { raw: true };
/** A page's one word in the language shown: 'Clear (word)' in a catalog where the plain text is another thing ("Clear" on a button is to empty). */
const sense = (s) => I18N.dict[s + ' (word)'] || tr(s);
const two = (n) => (n < 10 ? '0' : '') + n;
/** A text whose figures are put in after it is turned: say('{0} to {1}', a, b). Each figure is turned by itself. */
function say(t) { const a = arguments; return tr(t).replace(/\{(\d)\}/g, (m, i) => tr(String(a[+i + 1]))); }
/** Words that are turned one by one and then put together. */
const said = (l) => l.filter(Boolean).map((t) => tr(t)).join(' ');
const cap = (s) => { const t = tr(s); return t.charAt(0).toUpperCase() + t.slice(1); };
/** Settings of ours alone, shown with the app's own rows: what the round panel's colour is. */
const PANEL_ROW = { key: 'panel', label: 'Colour of the room', type: 'choice', default: 'app', options: [['app', 'The app\'s own'], ['light', 'Cabin light']],
    hint: 'Cabin light: the colour of the front ambient light, or the one chosen in All apps' };

function Face(o) {
    this.o = o;
    this.hue = typeof o.hue === 'string' ? Salon.hex(o.hue) : o.hue;
    this.sec = 0; this.pick = null; this.topic = null; this.info = null; this.link = null;
    this.id = null; this.t0 = -1e9; this.was = {};
    this.salon = new Salon({ record: require(path.join(KIT, 'record')), fonts: path.join(KIT, 'fonts'), places: Object.assign({}, PLACES, o.places), sync: o.sync, say: tr, repaint: () => this.wake(),
        failed: (n, e) => { if (this.ctx) this.ctx.log.warn('picture ' + n + ': ' + (e && e.stack || e)); } });
}
Face.prototype.wake = function () { this.dirty = true; };

/* ---------- where we are ---------- */
/** One level up; false on the app's first pages, where the next one is out of the app. */
Face.prototype.up = function () {
    const f = this.f, st = f && f.st;
    if (!st) return false;
    if (this.pick) this.pick = null;
    else if (this.info) this.info = null;
    else if (this.locked(f)) st.lock.cancel();
    else if (this.keysOpen(f)) st.keys.close();
    else if (st.page === 'settings' && st.report && st.report.active()) { const r = st.report; if (r.step === 'phone') r.closePhone(); else if (r.step === 'qr') r.back(); else r.close(); }
    else if (st.page === 'settings' && this.check) this.check = false;
    else if (st.page === 'help' && this.topic !== null) this.topic = null;
    else if (st.page === 'help' || st.page === 'settings') f.act.back();
    else if (this.o.up && this.o.up(f)) { /* the app's own level */ }
    else return false;
    this.wake();
    return true;
};
Face.prototype.back = function () { if (!this.up()) K.leaveApp(); };
/** A value's explanation: one of the app's INFO entries; live: () => rows of what it is right now, [[name, value]]; lead: () => a text of right now. */
Face.prototype.explain = function (info, live, lead) { this.info = Object.assign({}, info, { live: live, says: lead }); this.wake(); };
/**
 * A value's explanation with what it was lately, from real readings only. h: { name, list (in the units shown, null where nothing
 * was read), unit, d (decimals), from ('10 min ago'), full (how many readings the whole width is), least (the least span shown) }
 */
Face.prototype.recent = function (info, live, h, lead) {
    const l = h && h.list ? h.list : [], real = l.filter((n) => typeof n === 'number' && isFinite(n));
    if (real.length < 2) { this.explain(info, live, lead); return; }
    this.explain(Object.assign({}, info, { chart: (p, x, y, w, hh) => {
        const lo0 = Math.min.apply(null, real), hi0 = Math.max.apply(null, real), more = Math.max(0, (h.least || 2) - (hi0 - lo0)) / 2, lo = lo0 - more, hi = hi0 + more, at = (n) => (n - lo) / (hi - lo), runs = [[]], n0 = Math.max(h.full || 60, l.length);
        l.forEach((n, i) => { if (typeof n !== 'number') runs.push([]); else runs[runs.length - 1].push([(n0 - l.length + i) / (n0 - 1), at(n)]); });
        p.text(h.name, x, y - 26, 28, p.c.mute);
        p.graph(x, y, w, hh, { runs: runs.filter((r) => r.length), levels: [lo, hi].map((n) => ({ at: at(n), text: n.toFixed(h.d || 0) + (h.unit ? ' ' + h.unit : '') })), foot: [[0, h.from], [1, 'now']] });
    } }), live, lead);
};
/** A page of things to pick one of. o: { title, hint, options: [[value, text, colour]], v, set(value), tiles } */
Face.prototype.ask = function (o) { if (o.tiles === undefined) o.tiles = o.options.every((q) => String(q[1]).length < 9 && !q[2] && !q[3]); this.pick = o; this.wake(); };
/** The page where one setting with its choices is picked, from the value it is about. */
Face.prototype.change = function (r) {
    const f = this.f, s = f.st.settings || {}, mu = UI.measureRow(r, s), q = mu ? mu.row : r, v = s[r.key] !== undefined ? s[r.key] : r.default;
    this.ask({ title: q.label, hint: q.hint, options: q.options, v: mu ? mu.show(v) : v, set: (nv) => f.act.set(r.key, mu ? mu.store(nv) : nv) });
};
/** The window of lib/keypage.js, where the wheel key is tried or picked, is open. */
Face.prototype.keysOpen = (f) => !!(f.st.page === 'settings' && f.st.keys && f.st.keys.mode);
/** The pad of lib/pin.js is open: something that changes the car waits for the driver's PIN. */
Face.prototype.locked = (f) => !!(f.st.lock && f.st.lock.pad);
/** What this page is called, so that a new one comes in anew. */
Face.prototype.where = function (f) {
    const st = f.st;
    if (this.pick) return 'pick';
    if (this.locked(f)) return 'pin|' + st.lock.pad.mode;
    if (this.info) return 'info|' + this.info.title;
    if (this.keysOpen(f)) return 'keys|' + st.keys.mode;
    if (st.page === 'help') return 'help|' + this.topic;
    if (st.page === 'settings') return st.report && st.report.active() ? 'report|' + st.report.step : 'settings|' + (this.check ? 'check' : this.sec);
    return 'main|' + st.tab + (this.o.where ? '|' + this.o.where(f) : '');
};

/* ---------- one picture ---------- */
/** f: { v, st, act, t (seconds), night, still, focus, pressed, pressedAt, now }; true: something still moves. */
Face.prototype.paint = function (cv, pl, f) {
    void cv.extra;                                               // the page goes down to the screen's edge
    const st = f.st, s = st.settings || {}, p = this.salon.begin(cv, clear(pl), Object.assign({ above: !!pl.fullEmbed }, f));
    this.f = f; this.p = p;
    if (st.page !== this.page) { this.page = st.page; this.topic = null; this.pick = null; this.info = null; this.check = false; }
    if (this.where(f) !== this.id) { this.id = this.where(f); this.t0 = p.m.now; }
    this.colour = s.panel === 'light' ? UI.rgbaOf(UI.C.accent).slice(0, 3) : this.hue;
    if (this.pick) this.picking(p);
    else if (this.locked(f)) this.pin(p, st.lock);
    else if (this.info) this.reading(p, this.info, { text: 'Back' });
    else if (st.page === 'help') this.help(p, f);
    else if (st.page === 'settings') this.settings(p, f);
    else this.main(p, f);
    if (this.o.over) this.o.over(p, f, this);
    if (f.volume) this.volume(p, f.volume);
    const moves = this.salon.end();
    cv.targets.forEach((t) => { if (t.key === 'up') t.long = () => K.leaveApp(); });
    return moves;
};
Face.prototype.main = function (p, f) {
    // a page says itself that it is the open one (on) and what opens it (run) where that is not simply the app's own number
    const st = f.st, all = this.o.pages(f), own = all.findIndex((q) => q.on), at = own >= 0 ? own : Math.max(0, Math.min(all.length - 1, st.tab || 0)), page = all[at];
    this.tabs = all.map((q, i) => ({ key: 'tab' + i, text: q.text, on: i === at, run: q.run || (() => f.act.tab(q.tab === undefined ? i : q.tab)) }));
    page.draw(p, f, this);
};
/**
 * The head row of the app's own pages. o.a: how much of it is there (the clock fades it out at night); o.name and o.tabs: another
 * name and other words, for pages that stand together one level down; o.marks: what is on now, before the buttons.
 */
Face.prototype.head = function (p, o) {
    const f = this.f, st = f.st, a = o && o.a !== undefined ? o.a : 1;
    const right = [{ key: 'help', icon: 'help', run: f.act.help }, { key: 'set', text: 'Settings', icon: 'cog', run: f.act.settings }];
    if (st.demo) right.unshift({ key: 'demo', text: UI.DEMO_MARK, c: p.c.warn, run: f.act.demoOff });
    const n = p.hits.length;
    p.faded(a, () => p.head({ name: o && o.name || this.o.name, back: { run: () => this.back() }, tabs: o && o.tabs || this.tabs, right: (o && o.marks || []).concat(right) }));
    if (a <= 0.5) p.hits.length = n;                             // what is not seen is not pressed
};
/** The head row of everything that is a level down. */
Face.prototype.sub = function (p, name, o) { p.head(Object.assign({ name: name, back: { run: () => this.back() } }, o)); };
/** A page with one thing in the light: the room with the round panel. */
Face.prototype.room = function (p, id) { p.stage.room(id || 't', this.colour); };
Face.prototype.thing = function (p, id, x, y, h) { p.stage.put(Salon.thing(id), x, y, h, { since: this.t0 }); };

/**
 * The page with the one big value. o: { big: {text, unit, c, size, lines}, says, values, about (the run of the big value), w (the
 * text's room, 700), top }. Everything stands at the left; what stands at the right is the page's own affair.
 */
Face.prototype.one = function (p, o) {
    const w = o.w || 700, vt = p.values(o.values || [], 74, o.vw || w, true), from = o.top || 104, sz = o.size || 36, l = o.says ? p.lines(o.says, sz, w, { w: 600, sp: -0.01 }) : [];
    const sh = l.length ? l.length * sz * 1.22 + 20 : 0, room = vt - (o.values && o.values.length ? 30 : 0) - from - sh;
    // measured first: where the whole of it stands in the middle of its room
    const t = p.turned(o.big.text, o.big), y0 = from + Math.max(0, (room - p.big(Object.assign({}, o.big, { text: t, raw: true, dry: true }), 74, 0, w, room).y) * 0.42);
    p.rise(this.t0, (dy) => {
        const b = p.big(Object.assign({}, o.big, { text: t, raw: true, lines: o.big.lines }), 74, y0 + dy, w, room);
        if (l.length) p.block(l, 74, b.y + 20, sz, 1.22, p.c.ink, { w: 600, sp: -0.01 });
        if (o.about) { const bh = b.y + sh - y0 + 12, bw = Math.min(w, Math.max(b.w, l.length ? Math.max.apply(null, l.map((q) => p.width(q, sz, { w: 600, sp: -0.01, raw: true }))) : 0)) + 36; p.ring('about', 56, y0 - 6, bw, bh, 30); p.press(56, y0 - 6, bw, bh, 'about', o.about, 30); }
    });
    p.rise(this.t0 + 60, (dy) => { if (!dy) p.values(o.values || [], 74, o.vw || w); else { p.h += dy; p.values(o.values || [], 74, o.vw || w); p.h -= dy; } });
};

/* ---------- lists ---------- */
/**
 * Things under each other that roll. items: [{ high, keys: [what can be pressed in it], draw(x, y, w) }]. The controller's place
 * is brought into sight.
 */
Face.prototype.list = function (p, key, items, o) {
    o = o || {};
    const x = o.x === undefined ? X : o.x, w = o.w || W, top = o.top || TOP, h = (o.bottom || p.h) - top, gap = o.gap === undefined ? 12 : o.gap, at = [];
    let all = 0;
    items.forEach((q) => { at.push(all); all += q.high + (q.gap === undefined ? gap : q.gap); });
    const on = items.findIndex((q) => q.keys && q.keys.indexOf(p.focus) >= 0), max = Math.max(0, all + 14 - h);
    const d = this.salon.roll({ key: key, x: x - 16, y: top - 8, w: w + 32, h: h + 8, down: true, max: max }, on >= 0 ? [at[on], at[on] + items[on].high, p.focus] : null);
    // (a list shows where it was left only while it is the same page)
    if (this.rolled !== this.id) { this.rolled = this.id; this.salon.rollTo(key, 0); }
    p.rise(this.t0, (dy) => p.within(x - 16, top - 12, w + 32, (o.bottom || p.h) - top + 12, () => items.forEach((q, i) => {
        const y = top + at[i] - d + dy;
        if (y < p.h + h / 2 && y + q.high > top - h / 2) q.draw(x, y, w);
    })));
    if (max > 0) { const k = Math.max(50, h * h / (h + max)), bx = Math.min(1896, x + w + 20); p.cv.roundRect(bx, top, 6, h - 16, 3, p.c.line); p.cv.roundRect(bx, top + (h - 16 - k) * Math.max(0, Math.min(1, d / max)), 6, k, 3, p.c.mute); }
};
/**
 * A panel over whatever page is open, for something that lasts seconds: o { key, title, text (both may be turned already), run, dot (a
 * lamp's colour), mid: in the middle of the page, larger, the page behind it stepped back }. Only it can be pressed, all over the screen.
 */
Face.prototype.sheet = function (p, o) {
    const c = p.c, big = !!o.mid, w = big ? 980 : 1840, t1 = big ? 56 : 36, t2 = big ? 34 : 30, heavy = { w: 900, sp: -0.03 }, a = p.lines(o.title, t1, w - 130, heavy), b = o.text ? p.lines(o.text, t2, w - 130) : [];
    const h = 50 + a.length * t1 * 1.08 + b.length * t2 * 1.22 + (b.length ? 6 : 0), x = 960 - w / 2, y = big ? Math.max(TOP + 20, (p.h - h) / 2) : p.h - h - 20, all = [-p.sides[0], -p.above, p.w + p.sides[0] + p.sides[1], p.h + p.above + 2];
    if (big) p.cv.fillRect(all[0], all[1], all[2], all[3], c.night ? [0, 0, 0, 150] : [255, 255, 255, 150]);
    p.lie(x, y, w, h, 40, 2);
    p.cv.roundRect(x, y, w, h, 40, c.solid);
    if (p.covered) p.covered(x, y, w, h);                       // (tools/salon_shots.js: what it lies on is meant to be under it)
    p.cv.circle(x + 50, y + 24 + t1 * 0.54, big ? 15 : 12, o.dot);
    const ty = p.block(a, x + 92, y + 23, t1, 1.08, c.ink, heavy);
    if (b.length) p.block(b, x + 92, ty + 5, t2, 1.22, c.mute);
    p.hits.length = 0;
    p.press(all[0], all[1], all[2], all[3], o.key, o.run, 0);
};
/** A row as the look has it (page.js row) for list(). */
Face.prototype.row = function (p, r, w) { w = w || W; return { high: p.row(0, 0, w, r, true), keys: [r.key], draw: (x, y) => p.row(x, y, w, r) }; };
/** Several beside each other as one item. */
function beside(cells, w, n, gap) {
    const cw = (w - (n - 1) * gap) / n;
    return { high: Math.max.apply(null, cells.map((c) => c.high)), keys: cells.reduce((a, c) => a.concat(c.keys || []), []), draw: (x, y) => cells.forEach((c, i) => c.draw(x + i * (cw + gap), y, cw)) };
}
/**
 * One thing the car says, for list(): its name with what belongs to it, and the value large at the right. r: { key, name, raw (a
 * name as it came), sub, big, c, thing (an object of the look before it), pen, run }
 */
function line(p, r, w) {
    const c = p.c, lead = r.thing ? 104 : 0, bw = r.big ? p.width(r.big, 46, { w: 900, sp: -0.035 }) : r.pen ? 60 : 0, room = w - 60 - lead - bw - 30, a = p.lines(r.name, 32, room, Object.assign({ raw: r.raw }, name8)), b = r.sub ? p.lines(r.sub, 27, room) : [], inner = a.length * 38 + (b.length ? 4 + b.length * 32 : 0), h = Math.max(108, inner + 34);
    return { high: h, keys: [r.key], draw: (x, y) => {
        p.cv.roundRect(x, y, w, h, 30, plate(c));
        if (r.thing) p.stage.put(Salon.thing(r.thing), x + 66, y + h / 2 + 36, 72, { still: true });
        const ty = p.block(a, x + 30 + lead, y + (h - inner) / 2, 32, 38 / 32, c.ink, name8);
        if (b.length) p.block(b, x + 30 + lead, ty + 4, 27, 32 / 27, c.mute);
        if (r.big) p.text(r.big, x + w - 30, y + h / 2 + 16, 46, r.c || c.ink, { w: 900, sp: -0.035, align: 'right' });
        if (r.pen) p.icon('pen', x + w - 66, y + h / 2 - 18, 36);
        p.ring(r.key, x, y, w, h, 30); p.press(x, y, w, h, r.key, r.run, 30);
    } };
}
/** A small title over what follows. */
Face.prototype.heading = function (p, t) { return { high: 52, gap: 6, draw: (x, y) => p.text(t, x + 4, y + 38, 30, p.c.mute, name8) }; };
/** Words in a list: as large as they are read from the seat; the controller walks through them. */
Face.prototype.words = function (p, key, t, w, o) {
    o = o || {};
    const size = o.size || 30, font = { w: o.w || 600, sp: -0.005 }, l = p.lines(t, size, w, Object.assign({}, font, { raw: o.raw }));
    return { high: l.length * size * 1.32, gap: o.gap === undefined ? 20 : o.gap, keys: [key], draw: (x, y) => {
        const h = l.length * size * 1.32;
        if (p.on(key)) p.cv.roundRect(x - 16, y + 4, 5, h - 8, 2.5, p.c.ink);
        p.press(x, y, w, h, key, () => {}, 12);
        p.block(l, x, y, size, 1.32, o.c || p.c.ink, font);
    } };
};

/* ---------- Settings ---------- */
Face.prototype.sections = function () {
    const o = this.o, disp = UI.DISPLAY_SETTINGS, secs = UI.settingsSections(typeof o.rows === 'function' ? o.rows(this.f) : o.rows, disp, { title: o.title, appLabel: o.name, car: o.car, dataCheck: o.dataCheck }), by = (n) => secs.filter((q) => q.n === n)[0];
    const fixed = [UI.SHARED_SECTION, 'Display', 'Demo', 'Time', 'Statistics', 'Data check', K.NEWS_SECTION, 'About'], own = secs.filter((q) => fixed.indexOf(q.n) < 0);
    const out = [];
    if (own.length) out.push({ n: 'This app', parts: own });
    out.push({ n: UI.SHARED_SECTION, parts: [by(UI.SHARED_SECTION)] });
    out.push({ n: 'Display', parts: ['Display', 'Demo', 'Time', 'Statistics', 'Data check'].map(by).filter(Boolean) });
    if (by(K.NEWS_SECTION)) out.push({ n: K.NEWS_SECTION, news: true });
    out.push({ n: 'About', about: true });
    return out;
};
Face.prototype.settings = function (p, f) {
    const st = f.st, secs = this.sections();
    this.sec = Math.min(this.sec, secs.length - 1);
    p.stage.room('g');
    if (st.report && st.report.active()) { this.report(p, f); return; }
    if (this.check) { this.checking(p); return; }
    if (this.keysOpen(f)) { this.wheelKey(p, st.keys); return; }
    const sec = secs[this.sec];
    this.sub(p, 'Settings', { tabs: secs.map((s, i) => ({ key: 'sec' + i, text: s.n, on: i === this.sec, run: () => { this.sec = i; } })) });
    if (sec.about) { this.about(p, f); return; }
    if (sec.news) { this.news(p); return; }
    const items = [];
    sec.parts.forEach((part, k) => {
        if (sec.parts.length > 1 && (k || part.n !== sec.n) && (this.sec || part.n !== this.o.name)) items.push(this.heading(p, part.n));
        part.rows.forEach((r) => items.push(this.setting(p, r, st.settings || {}, f.act.set)));
        if (part.note) items.push(this.words(p, 'note' + k, part.note, W - 40, { size: 27, c: p.c.mute, gap: 30 }));
        if (part.check) items.push(this.row(p, { key: 'check', text: 'Data check', sub: 'Which signals of this car answer', end: { icon: 'right' }, run: () => { this.check = true; } }));
    });
    this.list(p, 'set' + this.sec, items);
};
/** One setting: its name, what it does, and its control at the right. */
Face.prototype.setting = function (p, r, values, onChange) {
    let v = values[r.key] !== undefined ? values[r.key] : r.default;
    if (r.key === 'demo') v = UI.demoValue(v);
    const key = 'set|' + r.key, put = (k, nv) => { onChange(k, nv); this.wake(); };
    let set = (nv) => put(r.key, nv);
    if (r.key === 'followAmbient') r = Object.assign({}, r, { hint: 'The accent colour from the front ambient light; a car without one uses the colour below' });
    const mu = UI.measureRow(r, values);
    if (mu) { r = mu.row; v = mu.show(v); set = (nv) => put(r.key, mu.store(nv)); }
    let wide = 92, run = null, keys = [key], control = null;
    const c = p.c, right = X + W - 30;
    if (r.type === 'bool') {
        run = () => set(!v);
        control = (cy) => { const k = p.m.to('sw-' + key, v ? 1 : 0, 220), sx = right - 92; p.cv.roundRect(sx, cy - 27, 92, 54, 27, v ? c.pill : c.line); p.cv.circle(sx + 27 + 38 * k, cy, 21, v ? c.onPill : [255, 255, 255]); };
    } else if (r.swatch) {
        const spots = this.colours(r, v, values, put, set);
        wide = spots.length * 86 - 6; keys = spots.map((q) => q.key);
        control = (cy) => p.spots(right - wide, cy - 40, spots, 80, 6);
    } else if (r.type === 'number') {
        const text = r.zero && (v === 0 || v === 'auto') ? tr(r.zero) : (typeof v === 'number' ? v.toFixed(r.decimals === undefined ? Math.max(0, -Math.floor(Math.log10(r.step || 1) + 1e-9)) : r.decimals) : String(v)) + (r.unit ? ' ' + tr(r.unit) : '');
        const all = this.steps(r), vw = Math.max(170, p.width(text, 34, Object.assign({}, name8, RAW)) + 50), less = K.stepValue(r, v, -1), more = K.stepValue(r, v, 1);
        wide = vw + 160; keys = [key + '|-', key + '|v', key + '|+'];
        control = (cy) => {
            const x = right - wide, round = (bx, icon, nv, k) => { const dead = nv === v; p.faded(dead ? 0.35 : 1, () => { p.cv.circle(bx + 40, cy, 36, c.line); p.icon(icon, bx + 23, cy - 17, 34); }); p.ring(k, bx + 4, cy - 36, 72, 72, 36); p.press(bx, cy - 40, 80, 80, k, () => { if (!dead) set(nv); }, 40); };
            round(x, 'minus', less, keys[0]); round(x + wide - 80, 'plus', more, keys[2]);
            p.text(text, x + 80 + vw / 2, cy + 12, 34, c.ink, { w: 800, sp: -0.01, raw: true, align: 'center' });
            if (all) { p.ring(keys[1], x + 82, cy - 36, vw - 4, 72, 24); p.press(x + 80, cy - 40, vw, 80, keys[1], () => this.ask({ title: r.label, options: all, v: v, set: set, tiles: true }), 24); }
        };
        if (!all) keys.splice(1, 1);
    } else {
        const opts = r.options || [], paint = r.key === 'carColour', cells = opts.map((q) => ({ key: key + '|' + q[0], text: String(q[1]), on: String(q[0]) === String(v), run: () => set(q[0]) }));
        const bar = opts.length <= 7 && !r.list && !r.dialog ? p.choice(0, 0, cells, { id: key }, true) : Infinity;
        if (bar <= W * 0.56) { wide = bar; keys = cells.map((q) => q.key); control = (cy) => p.choice(right - bar, cy - 40, cells, { id: key, flat: true }); } else {
            const cur = opts.filter((q) => String(q[0]) === String(v))[0], label = paint ? this.paintName(v) : cur ? cur[1] : '--', rgb = paint ? this.paintRgb(v) : null;
            const tw = Math.min(620, p.width(label, 30, soft6)) + (rgb ? 52 : 0);
            wide = tw + 46;
            run = () => this.ask({ title: r.label, hint: r.hint, v: v, set: set, options: opts.map((q) => [q[0], paint ? this.paintName(q[0]) : q[1], paint ? this.paintRgb(q[0]) : null]) });
            control = (cy) => { if (rgb) p.cv.circle(right - wide + 18, cy, 17, rgb); p.text(label, right - 42, cy + 10, 30, c.ink, { w: 600, align: 'right', most: 620 }); p.icon('right', right - 30, cy - 15, 30, c.mute); };
        }
    }
    const room = W - 60 - wide - 34, a = p.lines(r.label, 30, room, name8), b = r.hint || r.help ? p.lines(this.said(r.help || r.hint), 26, room, RAW) : [], inner = a.length * 35 + (b.length ? 4 + b.length * 31 : 0), h = Math.max(104, inner + 34);
    return { high: h, keys: keys, draw: (x, y, w) => {
        p.cv.roundRect(x, y, w, h, 30, plate(c));
        const ty = p.block(a, x + 30, y + (h - inner) / 2, 30, 35 / 30, c.ink, name8);
        if (b.length) p.block(b, x + 30, ty + 4, 26, 31 / 26, c.mute);
        control(y + h / 2);
        if (run) { p.ring(key, x, y, w, h, 30); p.press(x, y, w, h, key, run, 30); }
    } };
};
/** The numbers a row can have, for a page of them; null where they are too many for one. */
Face.prototype.steps = function (r) {
    if (r.steps && r.steps.length) return r.steps.map((n) => [n, n + (r.unit ? ' ' + r.unit : '')]);
    if (r.min === undefined || r.max === undefined) return null;
    const st = r.step || 1, n = Math.round((r.max - r.min) / st), d = Math.max(0, -Math.floor(Math.log10(st) + 1e-9));
    if (!(n > 1 && n <= 200)) return null;
    const out = [];
    for (let i = 0; i <= n; i++) { const q = Math.round((r.min + i * st) * Math.pow(10, d)) / Math.pow(10, d); out.push([q, r.zero && !q ? r.zero : q.toFixed(d) + (r.unit ? ' ' + r.unit : '')]); }
    return out;
};
/** The colours of the apps; in a car that only names a place in its own menu a tap tells which colour that is (lib/ambient.js). */
Face.prototype.colours = function (r, v, values, put, set) {
    const look = UI.look, A = look.ambient, follow = values.followAmbient !== false, teach = !!A && follow && A.place(), taught = teach && A.known(), follows = look.ambientLive && follow && !teach;
    return (r.options || []).map((q) => {
        const deg = UI.APP_HUES[q[0]], rgb = K.wheelRgb(K.hueOf(deg));
        const on = taught ? (deg == null ? look.tintDeg == null : look.tintDeg === (deg === K.WHITE_DEG ? deg : Math.round(deg / 5) * 5 % 360)) : q[0] === v && !follows;
        return { key: 'set|' + r.key + '|' + q[0], c: rgb.concat([follows ? 130 : 255]), on: on, run: () => { if (teach) { A.teach(deg == null ? [0, 0, 0] : rgb); return; } if (follows) put('followAmbient', false); set(q[0]); } };
    });
};
Face.prototype.paintRgb = (v) => { const L = UI.look, s = String(v); return (s === 'theme' ? null : s === 'auto' ? L.carPaint : K.PAINT.rgbOf(v)) || UI.rgbaOf(UI.C.accent).slice(0, 3); };
Face.prototype.paintName = function (v) {
    const L = UI.look, code = L.carPaintCode, n = code && K.PAINT.nameOf(code);
    if (String(v) !== 'auto') return ((K.PAINT.ROW.options || []).filter((q) => String(q[0]) === String(v))[0] || [v, String(v)])[1];
    return tr('Auto detect') + (code ? ': ' + code + (n ? ' ' + n : '') : L.carPaintTried ? ': ' + tr('not read from this car') : '');
};

/* ---------- a list to pick from ---------- */
Face.prototype.picking = function (p) {
    const k = this.pick, n = k.tiles ? 6 : k.options.length > 6 ? 2 : 1, c = p.c, items = [], done = (v) => () => { this.pick = null; k.set(v); this.wake(); };
    p.stage.room('g');
    this.sub(p, k.title);
    if (k.hint) items.push(this.words(p, 'hint', this.said(k.hint), W - 40, { size: 27, c: c.mute, raw: true }));
    const cw = (W - (n - 1) * 12) / n;
    const cells = k.options.map((q, i) => {
        const on = String(q[0]) === String(k.v), key = 'pick' + i;
        if (!k.tiles) return this.row(p, { key: key, text: q[1], sub: q[3], picture: q[2] ? (x, y) => p.cv.circle(x, y - 36, 26, q[2]) : null, end: on ? { icon: 'check' } : null, run: done(q[0]) }, cw);
        return { high: 84, keys: [key], draw: (x, y, w) => { p.cv.roundRect(x, y, w, 84, 42, on ? c.pill : plate(c)); p.text(String(q[1]), x + w / 2, y + 53, 31, on ? c.onPill : c.ink, { w: 800, sp: -0.01, align: 'center', most: w - 30 }); p.ring(key, x, y, w, 84, 42); p.press(x, y, w, 84, key, done(q[0]), 42); } };
    });
    for (let i = 0; i < cells.length; i += n) items.push(beside(cells.slice(i, i + n), W, n, 12));
    // the one that is chosen is in sight at once
    const at = Math.floor(k.options.findIndex((q) => String(q[0]) === String(k.v)) / n);
    if (!k.seen) { k.seen = true; this.rolled = this.id; this.salon.rollTo('pick', Math.max(0, (at - 1) * (k.tiles ? 96 : 108))); }
    this.list(p, 'pick', items);
};

/* ---------- to type, and the wheel key ---------- */
/**
 * A page with the keys to type on. o: { title, text, hint, max, onKey(key), moving (the car drives: the keys wait), says, bad (it
 * is a warning), right: the head row's buttons }. The keys and what they give are lib/ui.js keyPress's.
 */
Face.prototype.typing = function (p, o) {
    const c = p.c, fh = 88, rows = K.KEYS, gap = 10, top = TOP + fh + 16, ph = (p.h - 22 - top + gap) / rows.length, kh = ph - gap, kw = (W - 9 * gap) / 10, text = String(o.text || '');
    p.stage.room('g');
    this.sub(p, o.title, { right: o.right });
    p.cv.roundRect(X, TOP, W, fh, 30, c.night ? c.soft : [255, 255, 255, 225]);
    const count = text.length + ' / ' + o.max, cw = p.width(count, 27, RAW), say = o.says ? p.width(o.says, 27, soft6) + 40 : 0, room = W - 90 - cw - say;
    let size = 38;
    while (size > 18 && p.width(text, size, Object.assign({}, name8, RAW)) > room) size--;
    const tw = text ? p.text(text, X + 30, TOP + fh / 2 + size * 0.35, size, c.ink, Object.assign({}, name8, RAW)) : 0;
    if (!text && o.hint) p.text(o.hint, X + 46, TOP + fh / 2 + 11, 30, c.mute);
    p.cv.roundRect(X + 32 + tw + (text ? 3 : 0), TOP + 22, 4, fh - 44, 2, c.ink);
    p.text(count, X + W - 30, TOP + fh / 2 + 10, 27, c.mute, { raw: true, align: 'right' });
    if (o.says) p.text(o.says, X + W - 30 - cw - 40, TOP + fh / 2 + 10, 27, o.bad ? c.warn : c.ink, { w: 600, align: 'right' });
    const key = (x, y, w, k, word) => {
        const id = 'key|' + k, r = 26;
        p.cv.roundRect(x, y, w, kh, r, c.night ? c.soft : [255, 255, 255, 215]);
        p.text(word || k, x + w / 2, y + kh / 2 + (word ? 10 : 13), word ? 30 : 38, c.ink, { w: 800, align: 'center', raw: !word });
        p.ring(id, x, y, w, kh, r);
        if (!o.moving) p.press(x - gap / 2, y - gap / 2, w + gap, kh + gap, id, () => o.onKey(k), r);
    };
    p.faded(o.moving ? 0.35 : 1, () => rows.forEach((row, i) => {
        const y = top + i * ph, w = row.length * (kw + gap) - gap, x = X + (W - w) / 2, last = i === rows.length - 1;
        if (last) key(X, y, x - X - gap, 'space', 'space');
        row.split('').forEach((ch, k) => key(x + k * (kw + gap), y, kw, ch));
        if (last) key(x + w + gap, y, X + W - x - w - gap, 'delete', 'delete');
    }));
    if (o.moving) { const t = 'Typing waits until the car stands', w = p.width(t, 32, name8) + 80, y = top + (p.h - 22 - top) / 2 - 42; p.lie(960 - w / 2, y, w, 84, 42, 2); p.cv.roundRect(960 - w / 2, y, w, 84, 42, c.solid); p.text(t, 960, y + 53, 32, c.ink, { w: 800, sp: -0.01, align: 'center' }); }
};
/** A few words to answer: a title, its text and the buttons. o: { title, name, text, c, draw(p, x, y) (a lamp before the title), more: [[text, colour]] } */
Face.prototype.message = function (p, o) {
    const c = p.c, x = X + (o.lamp ? 130 : 0), w = 1400 - (o.lamp ? 130 : 0), tl = p.even(o.title || '', 76, w, { w: 900, sp: -0.045 }), items = [];
    p.stage.room(o.room || 'g');
    this.sub(p, o.name);
    items.push({ high: tl.length * 76, gap: 30, draw: (ix, y) => p.block(tl, ix - 3, y, 76, 1, o.c || c.ink, { w: 900, sp: -0.045 }) });
    [[o.text, c.ink, 36]].concat(o.more || []).forEach((q, i) => { if (q[0]) items.push(this.words(p, 'say' + i, q[0], w, { size: q[2] || 30, c: q[1] || c.ink, w: q[3] })); });
    if (o.lamp) p.rise(this.t0, (dy) => { p.cv.circle(X + 46, TOP + 74 + dy, 46, c.line); p.cv.circle(X + 46, TOP + 74 + dy, o.lamp.on ? 30 : 14, o.lamp.c); });
    this.list(p, 'message', items, { x: x, w: w, top: TOP + 34, bottom: p.h - 130 });
    p.pills(X, p.h - 110, o.buttons);
};
/** The wheel key tried or picked (lib/keypage.js: what it says and what its buttons do is that page's own). */
Face.prototype.wheelKey = function (p, keys) {
    const c = p.c, v = keys.view(), d = keys.dialog(UI), col = { on: c.pill, ok: c.ok, bad: c.warn }[v.lamp] || c.faint, l = d.buttons.slice().reverse();
    this.message(p, { name: d.label, title: v.title, text: v.text, lamp: { on: v.lamp !== 'off', c: col }, more: [[v.app, c.ink, 36, 800], [v.job, c.ink], [v.warn, c.warn]],
        buttons: l.map((b, i) => ({ key: 'do' + i, text: b.label, quiet: i > 0, run: () => { b.run(); this.wake(); } })) });
};

/* ---------- pages to read ---------- */
/** o.words: { 'ICE RISK': 'Ice' }: what the other look calls something, and what it is called here; a text then says it so too. */
Face.prototype.wordOf = function (t) {
    const q = this.o.words, put = (say) => Object.keys(q).reduce((s, k) => s.split(k).join(say(q[k])), t);
    if (!q || typeof t !== 'string') return t;
    if (q[t]) return sense(q[t]);
    const plain = put((w) => w), whole = tr(plain);              // the sentence as the catalog has it, else only its word turned
    return whole === plain ? put(sense) : whole;
};
Face.prototype.said = function (t) {
    const q = this.o.words || {}, text = t || '', whole = tr(text);
    // a catalog holds a long text whole, or paragraph by paragraph where an app says some of it in this look's own words
    const turned = whole === text && text.indexOf('\n\n') > 0 ? text.split('\n\n').map((s) => tr(s)).join('\n\n') : whole;
    const put = (s, k, as) => s.split(k).join('\u00ab' + as + '\u00bb');
    // a name in capitals that the catalog holds only in small letters is a plain word there: left alone in a text
    return Object.keys(q).reduce((s, k) => { const there = tr(k), as = sense(q[k]); return k === k.toUpperCase() && there !== there.toUpperCase() ? put(s, k, as) : put(put(s, k, as), there, as); }, turned).replace(/\u00ab|\u00bb/g, '"');
};
/** A heading: where it is only the name of a page of the other look, the name that page has here. */
Face.prototype.named = function (t) { const q = this.o.words || {}; return q[t] ? sense(q[t]) : t || ''; };
/** One of the drawings made for the other look, as large as its words need to be read, in this look's letters. */
Face.prototype.art = function (p, draw, x, y, w, h, t, size) {
    const k = size || Math.max(1.3, Math.min(1.75, h / 300)), map = (o) => Object.assign({}, o, { font: p.fonts + (o && /num|bold/.test(o.font || '') ? 'rh800' : 'rh600') });
    const inked = new Proxy(p.cv, { get: (cv, key) => (key === 'text' ? (s, tx, ty, size, c, o) => cv.text(this.wordOf(s), tx, ty, size, c, map(o)) : key === 'textWidth' ? (s, size, o) => cv.textWidth(this.wordOf(s), size, map(o)) : typeof cv[key] === 'function' ? cv[key].bind(cv) : cv[key]) });
    p.cv.clip(x - 20, y - 10, w + 40, h + 20);
    draw(UI.boxed(UI.magnify(inked, k, x, y), x, y, w / k, h / k), x, y, w / k, h / k, t || 0);
    p.cv.noclip();
};
/** A text with its picture. q: { title, text, note, draw, salon (what this look says or draws instead), live } */
Face.prototype.reading = function (p, q, o) {
    if (q.black) q = Object.assign({}, q, q.black);
    if (q.salon) q = Object.assign({}, q, q.salon);
    const w = q.draw || q.chart ? 860 : 1300, items = [], tl = p.even(this.named(q.title), 56, w, { w: 900, sp: -0.045 });
    p.stage.room('g');
    this.sub(p, o.name || q.label || this.o.name, o);
    items.push({ high: tl.length * 56, gap: 26, draw: (x, y) => p.block(tl, x - 2, y, 56, 1, p.c.ink, { w: 900, sp: -0.045 }) });
    const live = q.live ? q.live() : [];
    live.forEach((r, i) => items.push({ high: 54, gap: i === live.length - 1 ? 24 : 2, draw: (x, y) => { p.text(r[0], x, y + 38, 30, p.c.mute); p.text(r[1], x + w, y + 38, 32, p.c.ink, { w: 800, sp: -0.01, align: 'right' }); p.cv.fillRect(x, y + 53, w, 1.5, p.c.line); } }));
    if (q.says) items.push(this.words(p, 'lead', q.says(), w, { w: 800 }));
    String(this.said(q.text)).split(/\n\s*\n/).forEach((t, i) => items.push(this.words(p, 'par' + i, t.replace(/\n/g, ' '), w, RAW)));
    if (q.note) items.push(this.words(p, 'parN', q.note, w, { w: 800 }));
    this.list(p, 'read', items, { w: w, top: TOP + 8 });
    if (q.chart) p.rise(this.t0 + 80, (dy) => q.chart(p, 1010, 176 + dy, 700, p.h - 176 - 92));        // what was really recorded, instead of the drawing
    else if (q.draw) p.rise(this.t0 + 80, () => this.art(p, q.draw, 1010, 120, 838, p.h - 160, this.f.t));
};
/** Demo data, where this look says it: amber at the right of the head row; a tap turns it off. */
const DEMO = { text: 'Demo data shows sample values, so every page can be seen without a car. It is Off unless you turn it on in Settings, Display: Paget96 Garage never turns it on by itself.\n\n' +
    'While it is on, the word DEMO stands in amber at the top right. Tap it (or press the knob on it) and the car\'s own values are back at once.',
    draw: (cv, x, y, w, h, t) => {
        const C = UI.C, on = t % 5 < 3.2, tap = t % 5 > 2.7 && on, L = { literal: true };
        cv.roundRect(x + 20, y + 30, w - 40, h - 100, 18, UI.withAlpha(C.text, 0.07));
        [60, 44, 52].reduce((at, q) => { cv.roundRect(at, y + 52, q, 8, 4, UI.withAlpha(C.text, 0.35)); return at + q + 18; }, x + 44);
        if (on) cv.text(UI.DEMO_MARK, x + w - 44, y + 63, 19, C.amber, { font: 'bold', align: 'right', literal: true });
        if (tap) cv.circle(x + w - 74, y + 56, 24, UI.withAlpha(C.text, 0.18));
        cv.text('Oil', x + 46, y + 120, 18, C.dim, L);
        cv.text(on ? '104' : '92', x + 46, y + 182, 60, C.text, { font: 'num', literal: true });
        cv.text(on ? 'sample value' : 'from the car', x + w / 2, y + h - 30, 18, on ? C.amber : C.dim, { align: 'center', literal: true });
    } };
Face.prototype.topics = function () { return (typeof this.o.topics === 'function' ? this.o.topics(this.f) : this.o.topics).map((q) => (q.title === 'Demo data' && !q.salon ? Object.assign({}, q, { salon: DEMO }) : q)).concat([UI.REPORT_TOPIC, UI.DATA_TOPIC]); };
Face.prototype.help = function (p, f) {
    const all = this.topics(), i = this.topic;
    if (i !== null && all[i]) {
        const go = (n) => () => { this.topic = (n + all.length) % all.length; };
        this.reading(p, all[i], { name: 'How to use', right: [{ key: 'before', icon: 'back', run: go(i - 1) }, { key: 'nth', text: (i + 1) + ' / ' + all.length, c: p.c.mute }, { key: 'after', icon: 'right', run: go(i + 1) }] });
        return;
    }
    p.stage.room('g');
    this.sub(p, 'How to use', { right: [{ key: 'set', text: 'Settings', icon: 'cog', run: f.act.settings }] });
    const cw = (W - 12) / 2, items = [], cells = all.map((q, k) => this.row(p, { key: 'topic' + k, text: this.named(q.title), end: { icon: 'right' }, run: () => { this.topic = k; } }, cw));
    for (let k = 0; k < cells.length; k += 2) items.push(beside(cells.slice(k, k + 2), W, 2, 12));
    this.list(p, 'help', items);
};
Face.prototype.news = function (p) {
    const items = K.news(this.o.title).map((e, i) => {
        const l = p.lines(e[1], 30, W - 250), h = Math.max(96, l.length * 39 + 42), key = 'new' + i;
        return { high: h, keys: [key], draw: (x, y, w) => { p.cv.roundRect(x, y, w, h, 30, plate(p.c)); p.text(e[0], x + 30, y + 53, 30, p.c.mute, { w: 800, raw: true }); p.block(l, x + 190, y + (h - l.length * 39) / 2, 30, 1.3, p.c.ink); p.ring(key, x, y, w, h, 30); p.press(x, y, w, h, key, () => {}, 30); } };
    });
    this.list(p, 'news', items);
};
Face.prototype.code = function (p, url, cx, cy, side) { const c = this.codes || (this.codes = {}); p.code(c[url] || (c[url] = K.QR().encode(url, { ecl: 'M' })), cx, cy, side); };
Face.prototype.about = function (p, f) {
    const rep = f.st.report, w = 1180, items = [], link = UI.LINKS[this.link] || K.DONATE, give = link === K.DONATE, sp = UI.headUnitSpace();
    items.push({ high: 112, gap: 10, draw: (x, y) => { p.text(this.o.name, x, y + 52, 56, p.c.ink, { w: 900, sp: -0.045 }); p.text(UI.CREDIT, x + 2, y + 96, 28, p.c.mute, { most: w }); } });
    const half = (w - 12) / 2, pair = [];
    if (rep) { pair.push(this.row(p, { key: 'report', text: 'Send a report', end: { icon: 'right' }, run: () => rep.open() }, half)); pair.push(this.row(p, { key: 'log', text: 'Log', end: { icon: 'right' }, run: () => rep.openLog() }, half)); items.push(beside(pair, w, 2, 12)); }
    UI.LINKS.forEach((l, i) => items.push(this.row(p, { key: 'link' + i, text: l[0], sub: l[1], end: this.link === i ? { icon: 'check' } : null, run: () => { this.link = this.link === i ? null : i; } }, w)));
    if (sp) items.push(this.words(p, 'space', tr('Head unit storage') + ': ' + K.gb(sp.free) + ' GB ' + tr('free of') + ' ' + K.gb(sp.total) + ' GB', w, { size: 28, c: p.c.mute, raw: true }));
    this.list(p, 'about', items, { w: w });
    p.rise(this.t0 + 80, (dy) => {
        const cx = 1590, side = Math.min(330, p.h - 290);
        this.code(p, link[2], cx, 124 + side / 2 + dy, side);
        let y = 124 + side + 26 + dy;
        [[link[0], 32, 900, p.c.ink], [give ? 'Scan to donate' : 'Scan with your phone', 27, 600, p.c.mute], [give ? 'Tap a line for its code' : 'Tap it again to go back', 27, 600, p.c.mute]].forEach((q) => p.lines(q[0], q[1], 480, { w: q[2] }).forEach((l) => { p.text(l, cx, y + q[1], q[1], q[3], { w: q[2], align: 'center', raw: true }); y += q[1] * 1.3; }));
    });
};
/** Which groups of signals answer, and the fields of this head unit's catalog that may hold a limit (read only). */
Face.prototype.checking = function (p) {
    this.sub(p, 'Data check');
    let rows = [];
    try { rows = this.o.dataCheck(this.f) || []; } catch (e) { rows = []; }
    const items = [this.heading(p, 'Signals that answer')], c = p.c, list = UI.revCandidates();
    rows.forEach((r, i) => items.push({ high: 62, gap: 2, keys: ['sig' + i], draw: (x, y, w) => { p.cv.circle(x + 14, y + 31, 9, r.ok === true ? c.ok : r.ok === false ? c.bad : c.faint); p.text(String(r.name), x + 40, y + 41, 30, c.ink, name8); p.text(r.note ? String(r.note) : r.ok === true ? 'answers' : r.ok === false ? 'no answer' : 'not asked yet', x + w, y + 41, 28, c.mute, { align: 'right' }); if (p.on('sig' + i)) p.cv.roundRect(x - 16, y + 6, 5, 50, 2.5, c.ink); p.press(x, y, w, 62, 'sig' + i, () => {}, 12); } }));
    items.push(this.heading(p, 'Rev limit fields on this head unit'));
    if (!list) items.push(this.words(p, 'none', K.catalogNone() ? 'This head unit has no signal catalog to look in.' : 'Reading the signal catalog...', W - 40));
    else if (!list.length) items.push(this.words(p, 'none', 'No field name looks like a rev limit, warm-up or shift light.', W - 40));
    else { list.forEach((s, i) => items.push(this.words(p, 'f' + i, s, W - 40, { size: 26, raw: true, gap: 6 }))); items.push(this.words(p, 'photo', list.length + (list.length >= 40 ? '+' : '') + ' found; a photo of this page names them for a car log', W - 40, { size: 27, c: c.mute })); }
    this.list(p, 'check', items);
};

/* ---------- Send a report, the log, the log to the phone (lib/report.js Flow) ---------- */
function steps(face, p, list, w) {
    return list.map((t, i) => { const l = p.lines(t, 30, w - 76), h = Math.max(54, l.length * 39); return { high: h, gap: 18, keys: ['step' + i], draw: (x, y) => { p.cv.circle(x + 27, y + 27, 27, p.c.pill); p.text(String(i + 1), x + 27, y + 38, 31, p.c.onPill, { w: 800, align: 'center' }); if (p.on('step' + i)) p.cv.roundRect(x - 16, y + 4, 5, h - 8, 2.5, p.c.ink); p.press(x, y, w, h, 'step' + i, () => {}, 12); p.block(l, x + 76, y + (l.length < 2 ? 7 : 0), 30, 1.3, p.c.ink); } }; });
}
Face.prototype.report = function (p, f) {
    const flow = f.st.report, b = flow.built || { lines: [] }, c = p.c, foot = p.h - 104;
    if (flow.drawn) flow.drawn();
    if (flow.step === 'log') { this.log(p, flow); return; }
    if (flow.step === 'phone') { this.phone(p, flow); return; }
    this.sub(p, 'Send a report');
    if (flow.step !== 'qr') {
        const w = 800, items = steps(this, p, ['The car needs no internet and no account.', 'Your phone sends it, from your own GitHub account.', 'It helps us fix things faster.'], w);
        items.push(this.words(p, 'why', 'Nothing leaves the car here: the next step shows a QR code, and only your phone sends it, after you check it.', w, { size: 27, c: c.mute }));
        if (flow.facts && flow.facts.vin) items.push(this.row(p, { key: 'vin', text: 'Add the VIN', sub: 'Off: the VIN is never sent', end: { on: !!flow.vin }, run: () => flow.toggleVin() }, w));
        this.list(p, 'rep', items, { w: w, bottom: foot - 10 });
        p.pills(X, foot, [{ key: 'make', text: 'Make QR code', run: () => flow.makeQr() }, { key: 'not', text: 'Cancel', quiet: true, run: () => flow.close() }]);
        const rx = 960, rw = 888, l = [this.words(p, 'rt', tr('Title:') + ' ' + (b.title || ''), rw, { size: 28, w: 800, raw: true, gap: 10 })];
        b.lines.forEach((t, i) => l.push(t ? this.words(p, 'rl' + i, t, rw, { size: 26, raw: true, gap: 4 }) : { high: 8, gap: 0, draw: () => {} }));
        if (b.qr) l.push(this.words(p, 'rq', 'QR code: version ' + b.qr.version + ', level ' + b.ecl + ', ' + b.qr.bytes + ' bytes', rw, { size: 26, c: c.mute }));
        p.text('What will be sent', rx, TOP + 30, 32, c.ink, { w: 900, sp: -0.02 });
        this.list(p, 'sent', l, { x: rx, w: rw, top: TOP + 60 });
        return;
    }
    const side = Math.min(500, p.h - 140);
    if (b.qr) p.code(b.qr, X + side / 2, TOP + 8 + side / 2, side);
    const rx = X + side + 70, rw = 1848 - rx, l = steps(this, p, ['Scan the code with your phone camera. Our page opens with the report in it.', 'Tap Open GitHub there, and sign in if it asks. An account is free: an email, a password and a user name.', 'Write what happened and send it. Is the report not in the text? Paste it: it is copied already.',
        'Open Settings, About, Log in this app, show Warnings and errors and add photos of its pages to the issue. Where To the phone shows there, send that file instead.'], rw);
    if (b.trimmed) l.push(this.words(p, 'cut', 'Shortened to fit the code: the Log page has it all.', rw, { c: c.warn, w: 800 }));
    if (b.qr) l.push(this.words(p, 'rq', 'version ' + b.qr.version + ', level ' + b.ecl, rw, { size: 26, c: c.mute }));
    this.list(p, 'send', l, { x: rx, w: rw, bottom: foot - 10 });
    p.pills(rx, foot, [{ key: 'done', text: 'Done', run: () => flow.close() }, { key: 'again', text: 'Back', quiet: true, run: () => flow.back() }]);
};
Face.prototype.log = function (p, flow) {
    const lg = flow.log || { entries: [], only: 'all' }, all = lg.only === 'problems' ? lg.entries.filter((e) => e.level !== 'info') : lg.entries, c = p.c, T = UI.T, today = T.carTime(Date.now()).getDate(), right = [];
    if (flow.phone && flow.phone.available()) right.push({ key: 'phone', text: 'To the phone', chip: true, on: true, run: () => flow.openPhone(K.phoneWords(this.o.title)) });
    right.push({ key: 'clear', text: 'Clear', chip: true, icon: 'bin', run: () => flow.clearLog() });
    const only = (k) => () => { lg.only = k; this.rolled = null; };
    this.sub(p, 'Log', { tabs: [{ key: 'all', text: 'All', on: lg.only !== 'problems', run: only('all') }, { key: 'bad', text: 'Warnings and errors', on: lg.only === 'problems', run: only('problems') }], right: right });
    const items = [this.words(p, 'n', tr(lg.only === 'problems' ? 'Log: {0} warnings and errors, newest first' : 'Log: {0} entries, newest first').replace('{0}', all.length), W - 40, { size: 27, c: c.mute, raw: true, gap: 10 })];
    if (!all.length) items.push(this.words(p, 'none', lg.only === 'problems' ? 'No warnings or errors' : 'The log is empty', W - 40));
    all.forEach((e, i) => {
        // measured only where it is seen: a log has hundreds of lines
        let l = null;
        const key = 'e' + i, n = Math.max(1, Math.ceil(e.text.length * 12.6 / (W - 250)));
        items.push({ high: n * 32 + 10, gap: 0, keys: [key], draw: (x, y, w) => {
            if (y > p.h || y + n * 32 + 10 < TOP - 20) { p.press(x, y, w, n * 32, key, () => {}, 8); return; }
            const d = T.carTime(e.ms), col = e.level === 'error' ? c.bad : e.level === 'warn' ? c.warn : c.ink;
            l = l || p.lines(e.text, 25, w - 250, RAW, n);
            p.text((today === d.getDate() ? '' : two(d.getDate()) + '.' + two(d.getMonth() + 1) + '. ') + two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()), x, y + 28, 25, c.mute, RAW);
            p.block(l, x + 230, y + 2, 25, 1.28, col, e.level === 'info' ? null : { w: 800 });
            if (p.on(key)) p.cv.roundRect(x - 16, y + 4, 5, n * 32, 2.5, c.ink);
            p.press(x, y, w, n * 32, key, () => {}, 8);
        } });
    });
    this.list(p, 'log', items);
};
Face.prototype.phone = function (p, flow) {
    const ph = flow.phone, c = p.c, side = Math.min(500, p.h - 140), live = ph.live() && ph.url, st = K.PHONE_SAYS[ph.state] || K.PHONE_SAYS.failed, foot = p.h - 104;
    ph.onChange = () => this.wake();
    this.sub(p, 'Log to the phone');
    if (live) this.code(p, ph.url, X + side / 2, TOP + 8 + side / 2, side);
    else { p.cv.roundRect(X, TOP + 8, side, side, 34, plate(c)); p.icon(ph.state === 'sent' ? 'check' : ph.state === 'wait' ? 'grid' : 'warn', X + side / 2 - 60, TOP + 8 + side / 2 - 60, 120, ph.state === 'sent' ? c.ok : c.mute); }
    const rx = X + side + 70, rw = 1848 - rx, col = { green: c.ok, amber: c.warn, dim: c.mute, soft: c.ink }[st[1]] || c.ink, until = UI.T.carTime(ph.until || 0);
    const l = [this.words(p, 'state', st[0], rw, { size: 34, w: 900, c: col })].concat(steps(this, p, ['Connect your phone to the car\'s Wi-Fi: its hotspot, or the one wireless CarPlay already uses.', 'Scan the code with your phone camera and open the page.', 'Tap Save the log. You can then add the file to your report.'], rw));
    l.push(this.words(p, 'safe', 'Nothing goes to the internet and the VIN is masked. The code works once, for 10 minutes at most.', rw, { size: 27, c: c.mute }));
    if (live) l.push(this.words(p, 'until', tr('The code works until {0}').replace('{0}', two(until.getHours()) + ':' + two(until.getMinutes())), rw, { size: 27, c: c.mute, raw: true }));
    this.list(p, 'phone', l, { x: rx, w: rw, bottom: foot - 10 });
    const list = [{ key: 'done', text: 'Done', run: () => flow.closePhone() }];
    if (!live && ph.state !== 'wait') list.push({ key: 'new', text: 'New code', quiet: true, run: () => ph.start(K.phoneWords(this.o.title)) });
    p.pills(rx, foot, list);
};
/**
 * Four digits to type: a place for each, and the digits at the right. o: { name, title, count (how many are typed), msg, key(k: '0' to
 * '9' or 'delete'), buttons: pills }
 */
Face.prototype.pad = function (p, o) {
    const c = p.c, x = 1030, gap = 14, kw = (818 - 2 * gap) / 3, kh = (p.h - 22 - 108 + gap) / 4 - gap;
    p.stage.room('g');
    this.sub(p, o.name);
    p.rise(this.t0, (dy) => p.title(o.title, 74, 130 + dy, 860, 2, 80));
    for (let i = 0; i < 4; i++) { const cx = 124 + i * 120; p.cv.circle(cx, 380, 44, c.night ? c.soft : [255, 255, 255, 225]); p.cv.circle(cx, 380, i < o.count ? 20 : 6, i < o.count ? c.ink : c.faint); }
    if (o.msg) p.text(o.msg, 82, 482, 34, c.warn, Object.assign({ most: 860 }, name8));
    p.pills(72, p.h - 110, o.buttons);
    [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', 'delete']].forEach((r, i) => r.forEach((k, j) => {
        if (!k) return;
        const kx = x + j * (kw + gap), ky = 108 + i * (kh + gap), del = k === 'delete';
        p.cv.roundRect(kx, ky, kw, kh, 34, c.night ? c.soft : [255, 255, 255, 215]);
        p.text(k, kx + kw / 2, ky + kh / 2 + (del ? 11 : 18), del ? 32 : 52, c.ink, { w: del ? 800 : 900, align: 'center', raw: !del });
        p.ring('pin|' + k, kx, ky, kw, kh, 34); p.press(kx, ky, kw, kh, 'pin|' + k, () => o.key(k), 34);
    }));
};
/** The pad of an app's PIN lock: st.lock is its lib/pin.js lock, which says and does what its own dialog does. */
Face.prototype.pin = function (p, lock) {
    const q = lock.pad, d = lock.dialog(UI), asks = q.mode === 'open' || q.mode === 'off', wait = asks ? lock.waitS() : 0, min = asks ? lock.forgotMin() : null;
    this.pad(p, { name: d.label, title: d.title, count: q.text.length, key: (k) => lock.key(k), msg: wait ? 'Wait ' + wait + ' s' : q.msg || (min !== null ? 'Off in ' + min + ' min' : ''),
        buttons: d.buttons.slice().reverse().map((b, i) => ({ key: 'do' + i, text: b.label, quiet: i > 0, run: () => { b.run(); this.wake(); } })) });
};
/** The level the car's volume knob sets, where our picture lies over the car's own bar (lib/ui.js volumeNow). */
Face.prototype.volume = function (p, s) {
    const w = 440, x = 960 - w / 2, y = 96, c = p.c, bar = s.level !== null && s.level !== undefined ? s.level / 100 : s.part;
    p.lie(x, y, w, 80, 40, 2); p.cv.roundRect(x, y, w, 80, 40, c.solid);
    const word = s.muted ? 'Muted' : s.level === null || s.level === undefined ? 'Volume' : String(s.level), ww = p.text(word, x + 36, y + 51, 31, s.muted ? c.mute : c.ink, name8);
    if (!s.muted && bar !== null && bar !== undefined) { const bx = x + 36 + ww + 24, bw = x + w - 36 - bx; p.cv.roundRect(bx, y + 36, bw, 8, 4, c.line); p.cv.roundRect(bx, y + 36, Math.max(8, bw * Math.min(1, bar)), 8, 4, c.ink); }
};

/* ---------- the car ---------- */
/** Instead of UI.attach(ctx): that one, and what this look does where the whole screen is ours. */
Face.prototype.attach = function (ctx) {
    const d = ctx.display, image = ctx.ui && ctx.ui.image ? ctx.ui.image.bind(ctx.ui) : null;
    UI.attach(ctx);
    this.ctx = ctx; this.d = d;
    if (!d || !image) return;
    try { const D = require(path.join(KIT, 'display')); if (D.FULL && 'bare' in D.FULL) D.FULL.bare = { rail: 0, top: 0, column: true }; } catch (e) { /* a kit without it: never the whole screen */ }
    UI.setBare(null);
    this.image = image;
    const full = () => !!this.full, up = d.onUp, touch = d.onTouch, bare = d._drawBare;
    d.onUp = function () { return full() ? self.up() : up ? up.apply(this, arguments) : false; };
    d.onTouch = function (phase, x, y) {
        if (!full()) return touch ? touch.apply(this, arguments) : false;
        self.touched = Steady.now();
        if (phase === 1) { if (self.o.woken) self.o.woken(self.f); if (d.focusKey) { d.focusKey = null; } self.wake(); }
        return self.salon.touch(phase, x, y);
    };
    // the page marks what the controller is on by itself
    if (bare) d._drawBare = function () { const k = this.focusKey; if (full()) this.focusKey = null; try { return bare.apply(this, arguments); } finally { this.focusKey = k; } };
    if (ctx.onLayout) ctx.onLayout(() => this.wake());
    this.shownAt = Steady.now();
    if (ctx.ui.onVisible) ctx.ui.onVisible((n, on) => { if (on) { this.shownAt = Steady.now(); this.wake(); } });
    if (ctx.settings && ctx.settings.onChange) ctx.settings.onChange(() => this.wake());
    const self = this;
};
const key = (k) => (/^tgt:/.test(k || '') ? k.slice(4) : null);
/** Just opened, and the renderer is about to take the whole screen: the other look is not drawn for that moment. */
Face.prototype.coming = function () {
    const d = this.d, g = d && d.gpu;
    return !!(g && d.active && d.ownable && !d.active('MAIN') && d.layout() === 'full' && (!g.ready || d.ownable()) && Steady.now() - this.shownAt < COMING_MS);
};
/**
 * One turn of the app's loop. q: { v, st, act, t, sig (what the page shows, besides the values), moving (the car drives) }; v may be
 * a function, asked only when a picture is drawn. False: the screen is not wholly ours, the app draws its other look.
 */
Face.prototype.render = async function (q) {
    const d = this.d, pl = d && d.active && d.active('MAIN') ? d.place : d && !d.active ? d.place : null, was = this.full;
    this.full = !!(pl && pl.full && (!d.own || d.own()));        // (without a finger of its own the HMI's buttons stand on the screen: the other look knows them)
    if (this.full !== !!was) this.wake();
    if (!this.full) return this.coming();
    K.coloursNow();                                              // (the room fades by itself, the drawings have the new colours at once)
    const now = Steady.now(), set = (q.st.settings || {}).fps, fps = (set === 'auto' || set == null) && (this.moves || now - (this.touched || -1e9) < 1500) ? 60 : UI.frameFps(set, now), night = UI.look.theme !== 'light';
    if (this.at && now - this.at < 1000 / fps - 4) return true;
    const look = [d.focusKey, d.pressedT, night, UI.look.tintDeg, q.sig, q.st.page, q.st.tab].join('|'), vol = K.overCarPage() ? K.volumeNow(now) : null;
    const due = this.dirty || this.moves || look !== this.look || !!vol !== !!this.vol || !!vol || now - this.at >= (q.every || TICK_MS);
    if (!due) return true;
    this.dirty = false; this.look = look; this.vol = vol; this.at = now;
    const cv = this.ctx.canvas(UI.RW, UI.RH);
    this.moves = this.paint(cv, pl, { v: typeof q.v === 'function' ? q.v() : q.v, st: q.st, act: q.act, t: q.t, still: !!q.moving, night: night, focus: key(d.focusKey), pressed: key(d.pressed), pressedAt: Date.now() - (now - d.pressedT), volume: vol });
    if (this.pictureMoves) this.moves = true;
    // the controller comes back to where it was on a page, or to the first thing of a new one
    const fk = key(d.focusKey), has = (k) => cv.targets.some((t) => t.key === k);
    // (the first turn of the knob lands on the page shown, or on what comes after the <: never on the way out)
    const home = cv.targets.find((t) => t.key === this.p.home) || cv.targets.find((t) => t.key !== 'up') || cv.targets[0];
    if (home) home.home = true;
    if (fk && !has(fk) && home) { d.focusKey = 'tgt:' + (has(this.was[this.id]) ? this.was[this.id] : home.key); this.dirty = true; } else if (fk) this.was[this.id] = fk;
    cv.targets.forEach((t) => { const run = t.run; t.run = () => { run(); this.wake(); }; });
    // the same picture once more is not sent
    const w = cv.words(), same = this.sent && this.sent.length === w.length && this.targets === cv.targets.length && w.every((x, i) => x === this.sent[i]);
    if (same) return true;
    this.sent = w.slice(); this.targets = cv.targets.length;
    await this.image('MAIN_GFX', cv);
    return true;
};

module.exports = { plate, sense, Face, PANEL_ROW, Salon, beside, line, say, said, cap };
