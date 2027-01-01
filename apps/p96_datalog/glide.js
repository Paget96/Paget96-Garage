// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/*
 * Gauges that glide (T459, T352). A needle, bar or number already moves evenly to each reading by its own spring
 * (lib/ui.js LIVE_W), so a reading that came within SOON_MS of the one before (revs, speed, g: the car sends them 10 to
 * 25 times a second) is handed on as it is: a second smoothing before the spring made them twice as late for nothing
 * (owner 2027-01-01, tools/bench_pushed.js). Only a value that comes slower (the engine unit's own, as the boost) moves
 * in a straight line from where it is to the new reading over half the gap, at most MAX_MS, so the needle does not go in
 * jerks. No guess past the last reading: the end of a glide is always what the car sent.
 * A value that was quiet for longer than QUIET_MS shows as it is at once (its old gap says nothing about the next).
 * A value the car stopped sending (not a number) shows as it is at once and the next one starts from there.
 *
 * Drawing only: view() gives a copy of the live values with the moving ones glided; runs, logs, peaks and warnings
 * keep using the real values.
 */
const KEYS = ['rpm', 'boost', 'speed', 'pedal', 'gLat', 'gLong', 'steer', 'torque', 'slip', 'power', 'wastegate', 'throttle'];
const SOON_MS = 150, MAX_MS = 150, QUIET_MS = 400, K = 0.5;

const isNum = (x) => typeof x === 'number' && isFinite(x);

class Glide {
    constructor(keys) { this.keys = keys || KEYS; this.s = {}; }
    /** One value at now: where it is drawn. */
    step(k, raw, now) {
        let g = this.s[k];
        if (!isNum(raw)) { delete this.s[k]; return raw; }
        if (!g) { this.s[k] = { from: raw, to: raw, t0: now, dur: 0, at: now }; return raw; }
        if (now < g.t0) { g.from = g.to = raw; g.t0 = g.at = now; g.dur = 0; return raw; }   // the clock was set back
        if (raw !== g.to) {
            const gap = now - g.at;
            g.from = this.at(g, now); g.to = raw; g.t0 = now; g.at = now;
            g.dur = gap <= SOON_MS || gap > QUIET_MS ? 0 : Math.min(MAX_MS, K * gap);
        }
        return this.at(g, now);
    }
    at(g, now) {
        if (!(g.dur > 0) || now - g.t0 >= g.dur) return g.to;
        return g.from + (g.to - g.from) * ((now - g.t0) / g.dur);
    }
    /** The live values to draw: the same object when nothing glides, else a copy with the glided ones. */
    view(v, now) {
        if (!v) return v;
        let out = null;
        for (const k of this.keys) {
            const raw = v[k], shown = this.step(k, raw, now);
            if (shown !== raw) { if (!out) out = Object.assign({}, v); out[k] = shown; }
        }
        return out || v;
    }
}

module.exports = { Glide, KEYS, SOON_MS, MAX_MS, QUIET_MS };
