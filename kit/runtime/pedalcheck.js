// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * pedalcheck.js - is the accelerator the car broadcasts (AngleAcceleratorPedal, raw x 0.025 %) a pedal at all on this car?
 *
 * On a car of ours the number ran 71, 8, 84, 3, 56 with the foot held still, and other projects saw the same on theirs:
 * what the raw number holds there is not known. So it counts as the pedal only once it has moved like one, and not while
 * it jumps. Used by kit/runtime/car.js and lib/bus.js, the only two places that read it, so every app agrees.
 *
 *   const p = new PedalCheck(log)
 *   p.feed(percent or null, struct, now) -> the percent, or null while it is not to be trusted
 *   p.state      'new' (not judged yet), 'good', 'jumps'
 *   p.lines()    for Send a report: the verdict and the raw numbers as they came, to find out what they hold
 *
 * SWINGS turns of 30 points or more, up and down in turn, within WINDOW_MS are no foot. Good after NEED pressed readings
 * over CALM_MS without that; after a jump RECOVER_MS of it, so a wrong verdict does not last. Released (under 2 %) proves nothing.
 */
const SWING = 30, SWINGS = 6, WINDOW_MS = 6000, NEED = 20, CALM_MS = 3000, RECOVER_MS = 60000, GAP_MS = 500, KEEP = 14;
const RAW = 'actualValueAngleAcceleratorPedal';
const isNum = (x) => typeof x === 'number' && isFinite(x);

class PedalCheck {
    constructor(log) {
        this.log = log || null; this.state = 'new';
        this.turns = [];                   // when each swing came
        this.end = null; this.dir = 0;     // the extreme since the last swing, and which way it went
        this.calm = 0; this.n = 0; this.last = null;
        this.count = 0; this.first = null; this.raw = []; this.jumped = null; this.rest = null;
    }
    feed(v, struct, now) {
        this._keep(struct, now);
        const dt = this.last === null ? 0 : Math.max(0, Math.min(GAP_MS, now - this.last));
        this.last = now;
        if (!isNum(v)) return null;
        this._swing(v, now);
        while (this.turns.length && now - this.turns[0] > WINDOW_MS) this.turns.shift();
        if (this.turns.length >= SWINGS) {
            this.calm = 0; this.n = 0;
            if (this.state !== 'jumps') {
                this.state = 'jumps'; this.jumped = this.raw.slice();
                if (this.log) this.log.warn('pedal: the car\'s value jumps, not shown. ' + this.lines().join('; '));
            }
        } else if (this.turns.length >= SWINGS / 2) { this.calm = 0; this.n = 0; } else if (v >= 2) { this.calm += dt; this.n++; }
        if (this.state !== 'good' && this.n >= NEED && this.calm >= (this.state === 'jumps' ? RECOVER_MS : CALM_MS)) {
            this.state = 'good';
            if (this.log) this.log.info('pedal: the car\'s value moves like a pedal, shown');
        }
        return this.state === 'good' ? v : null;
    }
    _swing(v, now) {
        if (this.end === null) { this.end = v; return; }
        if (this.dir >= 0 && v > this.end || this.dir <= 0 && v < this.end) {
            if (this.dir === 0) { if (Math.abs(v - this.end) < SWING) return; this.dir = v > this.end ? 1 : -1; }
            this.end = v;
        } else if (Math.abs(v - this.end) >= SWING) { this.dir = -this.dir; this.end = v; this.turns.push(now); }
    }
    _keep(struct, now) {
        const s = struct || {}, r = s[RAW];
        this.count++;
        if (this.first === null) this.first = now;
        if (r !== 0) { this.raw.push(isNum(r) ? r : typeof r); if (this.raw.length > KEEP) this.raw.shift(); }
        // whatever else the car sends with it (a qualifier may say when the number counts)
        const o = Object.keys(s).filter((k) => k !== RAW).slice(0, 4).map((k) => k.slice(0, 24) + ' ' + String(s[k]).slice(0, 12)).join(', ');
        if (o) this.rest = o;
    }
    lines() {
        if (!this.count) return [];
        const every = this.count > 1 ? Math.round((this.last - this.first) / (this.count - 1)) : null;
        const out = ['Pedal ' + this.state + ', ' + this.count + ' readings' + (every === null ? '' : ', every ' + every + ' ms') + (this.rest ? ', ' + this.rest : '')];
        if (this.jumped) out.push('Pedal jumped: ' + this.jumped.join(' '));
        if (this.raw.length) out.push('Pedal raw: ' + this.raw.join(' '));
        return out;
    }
}

module.exports = { PedalCheck, SWING, SWINGS, WINDOW_MS, NEED, CALM_MS, RECOVER_MS };
