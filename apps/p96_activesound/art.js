// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Active Sound's drawings: an engine cut open, its pistons moving and each cylinder lighting up as it fires, in the
 * firing order the sound is made from (model.js ENGINES).
 *
 *   engine(cv, x, y, w, h, spec, phase, o)   phase: turns of the whole cycle (two of the crank), 0..1 and on;
 *                                            o = { heat 0..1 how bright the firing is, quiet: drawn at rest }
 */
const UI = (function () { try { return require('./garage_ui'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require('../../lib/ui'); } })();
const C = UI.C, A = UI.withAlpha;
const frac = (v) => v - Math.floor(v);
const STEEL0 = [190, 205, 222], RING0 = [20, 34, 54];
// (the steel and the piston ring's line: the page's own on a light page, engine(..., { steel, ring }))
let STEEL = STEEL0, RING = RING0;
const FIRE = [255, 150, 60], CORE = [255, 226, 170];

/** How far up its piston is (0..1) and how much it still glows, for a cylinder that fires at `at`. */
function cylinder(phase, at) {
    const p = frac(phase - at);
    return { up: 0.5 + 0.5 * Math.cos(p * 4 * Math.PI), glow: Math.exp(-p * 9) };
}
/**
 * One cylinder along the line from (x0, y0), its crank end, to (x1, y1), its head, `r` half as wide: walls, the piston
 * with its rod, and the fire over it.
 */
function bore(cv, x0, y0, x1, y1, r, c, heat) {
    const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L, nx = -uy, ny = ux;
    const P = (d, s) => [x0 + ux * d + nx * s, y0 + uy * d + ny * s];
    const top = L - 4, th = Math.min(r * 1.15, L * 0.3), mid = L * 0.36 + (L * 0.96 - th - L * 0.36) * c.up;     // the piston's lower edge
    const g = c.glow * heat;
    cv.fill([P(L * 0.24, -r), P(top, -r), P(top, r), P(L * 0.24, r)], A(STEEL, 0.07));
    if (g > 0.03) {
        cv.fill([P(mid + th, -r + 2), P(top, -r + 2), P(top, r - 2), P(mid + th, r - 2)], A(FIRE, Math.round(g * 24) / 24 * 0.95));
        const e = top - Math.min(r * 0.35, (top - mid - th) * 0.6);
        cv.fill([P(e, -r * 0.6), P(top - 1, -r * 0.75), P(top - 1, r * 0.75), P(e, r * 0.6)], A(CORE, Math.round(g * 24) / 24 * 0.85));
    }
    // the rod to the crank, the piston with a ring
    const a = P(0, 0), b = P(mid + th * 0.4, 0);
    cv.line(a[0], a[1], b[0], b[1], Math.max(2, r * 0.26), A(STEEL, 0.45));
    cv.fill([P(mid, -r + 3), P(mid + th, -r + 3), P(mid + th, r - 3), P(mid, r - 3)], A(STEEL, 0.88));
    const q0 = P(mid + th * 0.7, -r + 3), q1 = P(mid + th * 0.7, r - 3);
    cv.line(q0[0], q0[1], q1[0], q1[1], 1.5, A(RING, 0.8));
    // the walls and the head
    [[P(L * 0.24, -r), P(top, -r)], [P(top, -r), P(top, r)], [P(top, r), P(L * 0.24, r)]].forEach((s) => cv.line(s[0][0], s[0][1], s[1][0], s[1][1], 2, A(STEEL, 0.6)));
}
function engine(cv, x, y, w, h, spec, phase, o) {
    o = o || {};
    STEEL = o.steel || STEEL0; RING = o.ring || RING0;
    const heat = o.quiet ? 0 : o.heat == null ? 0.7 : o.heat, n = spec.at.length, fired = spec.at.map((at) => cylinder(phase, at)), banks = [[], []];
    fired.forEach((c, i) => { banks[spec.bank[i]][spec.place[i]] = c; });
    const shaft = (x0, x1, cy, t) => cv.roundRect(x0, cy - t / 2, x1 - x0, t, t / 2, A(STEEL, 0.4));
    if (spec.shape === 'line') {
        const pitch = Math.min(w / n, h * 0.62), r = pitch * 0.36, x0 = x + (w - pitch * n) / 2, by = y + h - Math.max(6, h * 0.05);
        shaft(x0 + pitch * 0.1, x0 + pitch * (n - 0.1), by, Math.max(5, h * 0.05));
        banks[0].forEach((c, i) => { const cx = x0 + pitch * (i + 0.5); bore(cv, cx, by, cx, y + 2, r, c, heat); });
        return;
    }
    const m = n / 2;
    if (spec.shape === 'flat') {
        const pitch = h / m, r = Math.min(pitch * 0.34, w * 0.1), cx = x + w / 2, len = Math.min(w / 2 - 4, h * 1.25);
        cv.roundRect(cx - Math.max(3, h * 0.03), y + pitch * 0.12, Math.max(6, h * 0.06), h - pitch * 0.24, 4, A(STEEL, 0.4));
        banks.forEach((b, k) => b.forEach((c, i) => { const cy = y + pitch * (i + 0.5); bore(cv, cx, cy, cx + (k ? len : -len), cy, r, c, heat); }));
        return;
    }
    // a V, looked at from the front quarter: one bank leans left, the other right
    const lean = Math.min(h * 0.32, w * 0.09), gap = w * 0.04, half = (w - gap) / 2 - lean, pitch = Math.min(half / m, h * 0.55), r = pitch * 0.35;
    const by = y + h - Math.max(6, h * 0.05), cx = x + w / 2;
    shaft(cx - gap / 2 - pitch * m, cx + gap / 2 + pitch * m, by, Math.max(5, h * 0.05));
    banks.forEach((b, k) => b.forEach((c, i) => {
        const bx = k ? cx + gap / 2 + pitch * (i + 0.5) : cx - gap / 2 - pitch * (m - i - 0.5);
        bore(cv, bx, by, bx + (k ? lean : -lean), y + 4, r, c, heat);
    }));
}
/** The switch: a ring with the power sign, lit in the accent while on, its rim moving with the loudness (0..1). */
function power(cv, cx, cy, r, on, level) {
    const col = on ? C.accent : A(C.text, 0.75);
    if (on) for (let k = 0; k < 4; k++) cv.circle(cx, cy, r + 5 + k * 6 + 16 * Math.round(level * 20) / 20, A(C.accent, 0.10 - k * 0.02));
    cv.circle(cx, cy, r, on ? A(C.accent, 0.22) : A(C.text, 0.06));
    cv.arc(cx, cy, r - 4, r, 0, 360, col);
    const s = r * 0.4;
    cv.arc(cx, cy, s - 5, s + 1, 35, 325, col, { round: true });
    cv.line(cx, cy - s * 1.25, cx, cy - s * 0.25, 6, col);
}
module.exports = { engine, power, cylinder };
