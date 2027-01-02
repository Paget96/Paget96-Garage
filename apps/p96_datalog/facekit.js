// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * What Datalog's pages in the Salon look share (face.js and the face*.js beside it): the units as a value and its unit, an
 * explanation of info.js, and a graph of several real recordings. Every value, word and action is the one of pages.js and model.js.
 */
const lib = (built, repo) => { try { return require(built); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require(repo); } };
const S = lib('./garage_salon', '../../lib/salonapp');
const UI = lib('./garage_ui', '../../lib/ui');
const Steady = lib('./kit/steady', '../../kit/runtime/steady');
const P = require('./pages');
const M = require('./maths');
const { INFO } = require('./info');
const QR = lib('./garage_qr', '../../lib/qr');
const X = P.shared, tr = UI.shared.tr;
const isNum = (n) => typeof n === 'number' && isFinite(n), heavy = { w: 800, sp: -0.01 }, W = 908, LEFT = 740;

/** A text that stands in the middle of a line in the other look, as a sentence. */
const sentence = (t) => { const q = S.cap(t); return !q || /[.!?]$/.test(q) ? q : q + '.'; };
/** Values as the large number and its unit. U: pages.js units(). */
const temp = (U, c) => ({ value: isNum(c) ? String(Math.round(U.temp(c))) : '--', unit: U.tempU });
const press = (U, b) => ({ value: isNum(b) ? U.press(b).toFixed(U.pressD) : '--', unit: U.pressU });
const baro = (U, k) => ({ value: isNum(k) ? U.baro(k).toFixed(U.baroD) : '--', unit: U.baroU });
const speed = (U, v) => ({ value: isNum(v) ? String(Math.round(U.speed(v))) : '--', unit: U.speedU });
/** The same in one piece: 104 °C. */
const text = (q) => q.value + ' ' + tr(q.unit);
const pct = (n) => (isNum(n) ? Math.round(n) + ' %' : '--');
const thousands = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** A day and its time; inside a sentence only Today gets a small letter. */
const day = (at, now, inside) => { const t = tr(X.dayName(at, now)); return inside && X.dayName(at, now) === 'Today' ? t.toLowerCase() : t; };

/** What a card of the other look explains, with what it is right now. */
const ex = (face, key, live, lead) => () => face.explain(INFO[key], live, lead);
/** The big value while there is nothing to say yet. */
const waiting = (p, t, size) => ({ text: t || 'Waiting', size: size || 190, lines: 2, c: p.c.mute });
/** The big value from { value, unit }: a value the car has not sent yet is said in a word. */
const big = (p, q, o) => (q.value === '--' ? waiting(p) : Object.assign({ text: q.value, unit: q.unit, size: 270 }, o));
/** A colour for the word of the other look. */
const tint = (p, w) => ({ ok: p.c.ok, warm: p.c.warn, amber: p.c.warn, bad: p.c.bad, red: p.c.bad, green: p.c.ok }[w] || null);
/** Only what asks for attention gets a colour. */
const alarm = (p, w) => (w === 'warm' || w === 'amber' ? p.c.warn : w === 'bad' || w === 'red' ? p.c.bad : null);

/**
 * Several real recordings in one graph, as something for face.list. o: { key, title, high, series: [{ name, l (values in the units
 * shown, null where nothing was read), c, pct (on a scale of its own, 0 to 100 %) }], unit, d, least, slots, foot: [[at, text]],
 * marks: [{ v, text, c }], ticks: [[at, a word over the lines at that moment]], at: where it is played now, empty, run }
 */
function chart(p, face, o) {
    const c = p.c, tones = [c.ink, face.colour, c.mute, c.faint], own = o.series.filter((q) => !q.pct), real = own.reduce((a, q) => a.concat((q.l || []).filter(isNum)), []), high = o.high || 420;
    const shown = o.series.map((q, i) => Object.assign({ c: tones[i % 4] }, q)).filter((q) => (q.l || []).filter(isNum).length > 1);
    return { high: high, keys: [o.key], draw: (x, y, w) => {
        p.text(o.title, x, y + 32, 30, c.ink, Object.assign({ most: w }, heavy));
        if (!shown.length) { p.block(p.lines(o.empty || 'Nothing recorded yet.', 30, w - 60), x, y + 84, 30, 1.3, c.mute); return; }
        const lo0 = Math.min.apply(null, real.concat((o.marks || []).map((q) => q.v))), hi0 = Math.max.apply(null, real.concat((o.marks || []).map((q) => q.v))), more = Math.max(0, (o.least || 2) - (hi0 - lo0)) / 2, lo = lo0 - more, hi = hi0 + more, at = (n) => (n - lo) / (hi - lo);
        const num = (n) => n.toFixed(o.d || 0) + (o.unit ? ' ' + o.unit : ''), levels = !real.length ? [{ at: 1, text: '100 %' }, { at: 0, text: '0 %' }] : [{ at: 1, text: num(hi) }, { at: 0, text: num(lo) }].concat((o.marks || []).map((q) => ({ at: at(q.v), text: q.text, c: q.c })));
        let ky = y + 72;
        if (shown.length > 1) {
            let kx = x;
            shown.forEach((q) => { const tw = p.width(q.name, 26) + 62; if (kx > x && kx + tw - 34 > x + w) { kx = x; ky += 34; } p.cv.circle(kx + 9, ky - 9, 8, q.c); p.text(q.name, kx + 27, ky, 26, c.mute); kx += tw; });
        } else ky -= 30;
        const gy = ky + 30, gh = y + high - 48 - gy, lw = Math.max.apply(null, levels.map((q) => p.width(q.text, 26, { w: 600 }))), gw = w - lw - 26;
        // (the scale and its words once, under the last line)
        shown.forEach((q, i) => {
            const n = Math.max(o.slots || 0, q.l.length), runs = [[]];
            q.l.forEach((v, k) => { if (!isNum(v)) runs.push([]); else runs[runs.length - 1].push([(n - q.l.length + k) / Math.max(1, n - 1), Math.max(0, Math.min(1, q.pct ? v / 100 : at(v)))]); });
            p.graph(x, gy, gw, gh, Object.assign({ runs: runs.filter((r) => r.length), c: q.c }, i === 0 ? { levels: levels, foot: o.foot || [[0, '1 min ago'], [1, 'now']] } : {}));
        });
        if (isNum(o.at)) p.cv.roundRect(x + o.at * gw - 2, gy - 6, 5, gh + 12, 2.5, face.colour);
        (o.ticks || []).forEach((q) => { p.cv.fillRect(x + q[0] * gw - 1, gy, 2, gh, c.line); p.text(q[1], x + q[0] * gw + 8, gy + gh - 10, 24, c.mute, { w: 800, raw: true }); });
        if (o.run) { p.press(x - 14, y - 6, w + 20, high, o.key, o.run, 26); p.ring(o.key, x - 14, y - 6, w + 20, high, 26); }
    } };
}
/** The views of one page side by side, at the top of its right half: [value, text]. Returns where the list under it starts. */
function views(p, id, v, list, set) {
    const cells = list.map((q) => ({ key: id + '|' + q[0], text: q[1], on: q[0] === v, run: () => set(q[0]) })), o = { id: id, high: 80, w: W };
    p.choice(920, 108, cells, Object.assign({ most: W }, o));
    return 212;
}
/**
 * Names and values under each other without frames, as something for face.list. o: { key, title, head: [a name over each value's
 * column], rows: [[name, value, ...]], c(row, column) a value's colour, run }. A value may be as long as half of the width.
 */
function table(p, o) {
    const c = p.c, size = 30, step = 54, top = (o.title ? 56 : 8) + (o.head ? 40 : 0), n = Math.max.apply(null, o.rows.map((r) => r.length - 1).concat([1])), bold = { w: 800, sp: -0.02 };
    return { high: top + o.rows.length * step + 6, keys: o.run ? [o.key] : [], draw: (x, y, w) => {
        if (o.title) p.text(o.title, x, y + 32, 30, c.ink, Object.assign({ most: w }, heavy));
        const cw = n > 1 ? Math.min(190, (w * 0.62) / n) : 0;
        if (o.head) o.head.forEach((h, i) => p.text(h, x + w - (n - 1 - i) * cw, y + top - 14, 26, c.mute, { align: 'right', most: cw - 16 }));
        o.rows.forEach((r, i) => {
            const ry = y + top + i * step + 36, vw = n > 1 ? n * cw : Math.min(w * 0.66, p.width(String(r[1]), size, bold));
            if (i) p.cv.fillRect(x, ry - 37, w, 2, c.line);
            p.text(r[0], x, ry, size, c.mute, { most: w - vw - 24 });
            r.slice(1).forEach((v, k) => p.text(String(v), x + w - (n - 1 - k) * cw, ry, size, (o.c && o.c(r, k)) || c.ink, Object.assign({ align: 'right', most: n > 1 ? cw - 16 : w * 0.66 }, bold)));
        });
        if (o.run) { p.press(x - 14, y - 6, w + 28, top + o.rows.length * step + 10, o.key, o.run, 26); p.ring(o.key, x - 14, y - 6, w + 28, top + o.rows.length * step + 10, 26); }
    } };
}
/** A result as text in a QR code, in the right half of a page. */
let coded = { text: null, q: null };
function code(p, face, t) {
    if (coded.text !== t) { let q = null; try { q = QR.encode(Buffer.from(t, 'utf8'), { ecl: 'L', maxVersion: 20 }); } catch (e) { /* too long: said below */ } coded = { text: t, q: q }; }
    const side = Math.min(W, p.h - 212 - 110), words = coded.q ? 'Scan it with your phone\'s camera: the result as text. Nothing is sent.' : 'Too much text for a code here.';
    if (coded.q) p.code(coded.q, 920 + side / 2, 212 + side / 2, side);
    p.block(p.lines(words, 32, W - side - 48), 920 + side + 44, 250, 32, 1.3, p.c.ink);
}
/** The last run where it has a trace, else the last minute: { title, get(name) values in metric, foot, run: whether it is a run }. */
function recorded(m, runTitle, minuteTitle) {
    const last = m.log().last, run = !!(last && last.trace && last.trace.length > 2);
    if (run) { const end = X.runLabels(last.trace[last.trace.length - 1][0]).end; return { run: last, title: runTitle, slots: 0, foot: [[0, 'start'], [1, Math.round(end) + ' s']], get: (k) => X.traceOver(last, k, end) }; }
    return { run: null, title: minuteTitle, slots: 60, foot: [[0, '1 min ago'], [1, 'now']], get: (k) => m.h1[k] || [] };
}
/** Its own recording of the last minute, on the page that explains a value. */
const minute = (face, m, key, info, name, conv, o) => () => face.recent(INFO[info], o.live, Object.assign({ name: name, list: (m.h1[key] || []).map(conv), from: '1 min ago' }, o));

module.exports = Object.assign({ day, lib, S, UI, Steady, P, M, INFO, X, tr, isNum, heavy, W, LEFT, sentence, temp, press, baro, speed, text, pct, thousands, ex, waiting, big, tint, alarm, chart, recorded, minute, views, table, code }, { say: S.say, cap: S.cap, line: S.line, sense: S.sense });
