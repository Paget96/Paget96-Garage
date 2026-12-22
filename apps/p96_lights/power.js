// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * power.js - how hard the engine works, 0 to 1, for the Power effect (scenes.js 'power'). From two values the car
 * broadcasts, the crankshaft torque and the engine speed; nothing is asked of the car.
 *
 *   const p = new Power(); p.torque(nm, t); p.rpm(rpm, t); p.level(t) -> 0..1      p.seen: the car has sent a torque
 *
 * Full is the most power seen so far, at least FLOOR_KW, so a small engine reaches it too and a strong one is not at full
 * all the time. Up fast, down slower, so a gear change does not flicker. An old value counts as none.
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const FLOOR_KW = 80, MAX_KW = 700, OLD_MS = 3000, UP_MS = 250, DOWN_MS = 900, CURVE = 0.7;
const isNum = (x) => typeof x === 'number' && isFinite(x);
/** FES.statusActualValueTorque2 actualValueTorqueCrankshaft: raw x 0.5 - 1023.5 Nm, 4095 no value (as lib/bus.js). */
function torqueOf(v) { const r = v && typeof v === 'object' ? v.actualValueTorqueCrankshaft : null; return isNum(r) && r >= 0 && r < 4095 ? r * 0.5 - 1023.5 : null; }
/** CDS.statusEngineSpeed2 actualValueRPMEngineCrankshaft: raw x 0.25 rpm, 65535 no value. */
function rpmOf(v) { const r = v && typeof v === 'object' ? v.actualValueRPMEngineCrankshaft : null; return isNum(r) && r >= 0 && r < 65535 ? r * 0.25 : null; }

class Power {
    constructor() { this.nm = null; this.nmT = 0; this.n = null; this.nT = 0; this.peak = FLOOR_KW; this.shown = 0; this.at = null; this.seen = false; }
    torque(nm, t) { this.nm = isNum(nm) ? nm : null; this.nmT = t; if (this.nm !== null) this.seen = true; }
    rpm(n, t) { this.n = isNum(n) ? n : null; this.nT = t; }
    /** The power now in kW, or null without both values or with an old one. */
    kw(t) {
        if (this.nm === null || this.n === null || t - this.nmT > OLD_MS || t - this.nT > OLD_MS) return null;
        const kw = this.nm * this.n / 9549;
        return kw > MAX_KW ? null : Math.max(0, kw);
    }
    level(t) {
        const kw = this.kw(t), want = kw === null ? 0 : Math.pow(Math.min(1, kw / Math.max(this.peak, kw)), CURVE);
        if (kw !== null && kw > this.peak) this.peak = kw;
        const dt = this.at === null ? 0 : Math.max(0, t - this.at);
        this.at = t;
        this.shown += (want - this.shown) * (1 - Math.exp(-dt / (want > this.shown ? UP_MS : DOWN_MS)));
        if (Math.abs(want - this.shown) < 0.005) this.shown = want;
        return this.shown;
    }
}
/** The demo's: a pull through the gears and a lift, every 12 s. */
function demoLevel(t) {
    const s = (t / 1000) % 12;
    return s < 6 ? Math.min(1, 0.15 + s / 6) * (s % 2 < 0.25 && s > 1 ? 0.5 : 1) : Math.max(0.1, 1 - (s - 6) / 1.5);
}

module.exports = { Power, torqueOf, rpmOf, demoLevel, FLOOR_KW, OLD_MS };
