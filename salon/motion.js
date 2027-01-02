// SPDX-License-Identifier: MIT
// Copyright (c) 2027 Danijel Markov (Paget96).
'use strict';
/**
 * Movement. Nothing here knows a clock of its own: begin(now) once a frame, then ask how far something is. `busy` says after
 * the frame whether another one is needed. With `still` (the car moves, or the owner wants it so) everything is at its end.
 */
function bezier(x1, y1, x2, y2) {
    const at = (a, b, t) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
    return (x) => {
        if (x <= 0) return 0;
        if (x >= 1) return 1;
        let lo = 0, hi = 1, t = x;
        for (let i = 0; i < 20; i++) { const v = at(x1, x2, t); if (Math.abs(v - x) < 1e-4) break; if (v < x) lo = t; else hi = t; t = (lo + hi) / 2; }
        return at(y1, y2, t);
    };
}
const EASE = { out: bezier(0.16, 1, 0.3, 1), pop: bezier(0.3, 1.5, 0.45, 1), slide: bezier(0.2, 0.9, 0.25, 1), css: bezier(0.25, 0.1, 0.25, 1) };

function Motion() { this.now = 0; this.dt = 0; this.still = false; this.busy = false; this.v = {}; }
Motion.prototype.begin = function (now, still) { this.dt = this.now ? Math.max(0, Math.min(0.05, (now - this.now) / 1000)) : 0; this.now = now; this.still = !!still; this.busy = false; };
/** 0 to 1 over `ms` since `t0`, eased. */
Motion.prototype.since = function (t0, ms, ease) {
    if (this.still || this.now - t0 >= ms) return 1;
    this.busy = true;
    return (ease || EASE.out)(Math.max(0, this.now - t0) / ms);
};
/** A number on its way to `to`; each change starts anew from where it is. */
Motion.prototype.to = function (key, to, ms, ease) {
    let s = this.v[key];
    if (!s) s = this.v[key] = { a: to, b: to, t: -1e9, at: to };
    if (s.b !== to) { s.a = s.at; s.b = to; s.t = this.now; }
    s.at = s.a + (s.b - s.a) * this.since(s.t, ms, ease);
    return s.at;
};
Motion.prototype.colour = function (key, c, ms) { return [0, 1, 2].map((i) => this.to(key + i, c[i], ms, EASE.css)); };
/** A spring, for what has weight: it is pushed on by the finger and comes to rest at `to`. */
Motion.prototype.spring = function (key, to, k, damp) {
    let s = this.v[key];
    if (!s) s = this.v[key] = { at: to, v: 0 };
    if (this.still) { s.at = to; s.v = 0; return to; }
    for (let left = this.dt; left > 1e-5;) {
        const d = Math.min(left, 0.004);
        s.v += ((to - s.at) * k - s.v * damp) * d; s.at += s.v * d; left -= d;
    }
    if (Math.abs(to - s.at) < 5e-4 && Math.abs(s.v) < 5e-3) { s.at = to; s.v = 0; } else this.busy = true;
    return s.at;
};
Motion.prototype.put = function (key, at) { this.v[key] = { at: at, v: 0 }; };
Motion.prototype.is = function (key, or) { return this.v[key] ? this.v[key].at : or; };

module.exports = { Motion, EASE };
