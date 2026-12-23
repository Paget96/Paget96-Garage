// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * centre.js - Cluster Centre (T280, I211): a page of facts in the middle of BMW's own instrument cluster, where the map
 * is when the driver sets the cluster's middle to Map view. Two or four values (the setting Cluster Centre) as large
 * numbers, each with a line of its last two minutes under it, red when too hot: oil, coolant, the gearbox oil and the
 * outside temperature, the ones the car sends, in that order. An unknown value is left out, never a made-up number.
 *
 * One picture layer (coldmark.js Mark): only the shown values, sent again only when a shown number or the line changes;
 * nothing until the car's display has been up two minutes; the HUD comes first (F214); not with our own cluster picture.
 * The idea's 64 layer form is not taken.
 *
 * Its place: the map slot's upper middle, under BMW's top lamps (to y 128), over the turn card (from y 440), left of BMW's
 * gear (from x 1410). Text 24 px and lines 3 px at least (D71).
 *
 *   const c = new Centre(log);
 *   c.show(on, { cells, night }, now)   cells: cellsOf(...)
 *   const tr = new Trend(); tr.feed(label, value, nowMs); tr.line(label) -> [values] (oldest first, 24 at most)
 *   cellsOf(tiles, n, trend) -> [{ label, value, unit, warn, line }]   tiles as main.js panelFrame builds them
 *   wanted({ setting, panel, held, cells }) -> true | false
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const { Mark } = require('./coldmark');
const C = require('./cluster-look');

const BOX = { x: 706, y: 132, w: 508, h: 296 };
const STEP_MS = 5000, KEEP = 24;                 // a point every 5 s, two minutes of them
const LABELS = ['Oil', 'Coolant', 'Gearbox', 'Outside'];
const num = (x) => typeof x === 'number' && isFinite(x);

/** The last two minutes of each value, one point every STEP_MS. */
class Trend {
    constructor() { this.s = {}; }
    feed(label, v, now) {
        const q = this.s[label] || (this.s[label] = { at: -Infinity, pts: [] });
        if (!num(v)) return;
        if (now - q.at < STEP_MS) return;
        q.at = now; q.pts.push(v);
        if (q.pts.length > KEEP) q.pts.shift();
    }
    line(label) { const q = this.s[label]; return q ? q.pts.slice() : []; }
    clear() { this.s = {}; }
}

/** The shown values: the first n of LABELS the car sends now. */
function cellsOf(tiles, n, trend) {
    const by = {};
    (tiles || []).forEach((t) => { if (t && LABELS.indexOf(t.label) >= 0) by[t.label] = t; });
    const out = [];
    LABELS.forEach((l) => {
        const t = by[l];
        if (out.length >= n || !t || !num(t.value)) return;
        out.push({ label: l, value: Math.round(t.value), unit: t.unit || '', warn: !!t.warn, line: trend ? trend.line(l) : [] });
    });
    return out;
}

function wanted(s) {
    return !!s && s.setting > 0 && !s.panel && !s.held && Array.isArray(s.cells) && s.cells.length > 0;
}

/** A value's last two minutes as a line in (x, y, w, h), at least 4 degrees high so a steady value lies flat. */
function trendLine(cv, x, y, w, h, pts, c, P) {
    if (pts.length < 2) { cv.line(x, y + h / 2, x + w, y + h / 2, 3, P.faint); return; }
    let lo = Math.min.apply(null, pts), hi = Math.max.apply(null, pts);
    if (hi - lo < 4) { const m = (hi + lo) / 2; lo = m - 2; hi = m + 2; }
    // the newest point at the right end, the line growing from there over the first two minutes
    const Q = pts.map(function (v, i) { return [x + w - (pts.length - 1 - i) / (KEEP - 1) * w, y + h - (v - lo) / (hi - lo) * h]; });
    cv.polyline(Q, 3, c);
    // where it is now
    if (!P.night) cv.circle(Q[Q.length - 1][0], Q[Q.length - 1][1], 5, P.text);
}

/** One, two or four values in a grid on the dark ground; m: { cells, night }. */
function draw(cv, m) {
    const P = C.of(m), BW = cv.w, BH = cv.h, cells = (m && m.cells) || [];
    cv.clear(C.GROUND);
    const cols = cells.length > 1 ? 2 : 1, rows = cells.length > 2 ? 2 : 1, cw = BW / cols, ch = BH / rows;
    cells.forEach(function (c, i) {
        const x = (i % cols) * cw + 28, y = Math.floor(i / cols) * ch, big = rows === 1 ? 76 : 54;
        C.text(cv, c.label, x, y + 40, 26, c.warn ? P.red : P.cap);
        const v = String(c.value), vw = C.width(cv, v, big, 'bold');
        C.text(cv, v, x, y + 40 + big + 2, big, c.warn ? P.red : P.text, 'bold');
        if (c.unit) C.text(cv, c.unit, x + vw + 8, y + 40 + big + 2, rows === 1 ? 32 : 26, c.warn ? P.red : P.cap);
        const lh = rows === 1 ? 60 : 22;
        trendLine(cv, x, y + ch - lh - 14, cw - 56, lh, c.line || [], c.warn ? P.red : P.acc, P);
    });
    if (rows === 2) cv.fillRect(20, BH / 2 - 1.5, BW - 40, 3, P.faint);
    if (cols === 2) cv.fillRect(BW / 2 - 1.5, 20, 3, BH - 40, P.faint);
    return cv;
}

class Centre extends Mark {
    constructor(log) {
        super(log, { name: 'cluster centre', client: 'p96_hud_centre', box: BOX, paint: draw,
            key: (m) => JSON.stringify([!!(m && m.night), ((m && m.cells) || []).map((c) => [c.label, c.value, c.unit, c.warn, c.line.map(Math.round)])]) });
    }
}

module.exports = { Centre, Trend, cellsOf, wanted, draw, BOX, LABELS, STEP_MS, KEEP };
