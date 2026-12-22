// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Auto Hold and the blind spot warning for the HUD (T785), listened to only. Both come from the car as events; no drive
 * of ours has shown them yet, so every new raw value is logged once a run.
 *   Auto Hold: VehicleStabilizationManagement StandStillFunction, statusAutoH: 2 holds the car, 1 is only switched on
 *   the blind spot: LateralCollisionAvoidance lateralCollisionAvoidanceQualifiers, statusLaneChangeWarning Left / Right:
 *   1 a car beside (the mirror's light), 2 and 3 urgent (the indicator is on towards it)
 * A car without them sends nothing, and nothing is shown. A lost last event never leaves a mark lit: Auto Hold is not
 * shown once the car rolls, the blind spot not at walking pace nor longer than BLIND_MS without news.
 *
 *   const m = new Marks(log);  m.hold(value, now)  m.blind(value, now)
 *   m.view(now, kmh) -> { hold: bool, blind: null | { left, right: 'warn' | 'acute' | null } }     kmh: null unknown
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const ROLLING_KMH = 3, SLOW_KMH = 10, BLIND_MS = 3 * 60 * 1000, MAX_LINES = 40;

function holding(v) {
    const x = v && typeof v === 'object' ? v.statusAutoH : v;
    return x === 2 || (typeof x === 'string' && /HAELT/.test(x) && !/NICHT/.test(x));
}
function level(x) {
    if (typeof x === 'number') return x === 1 ? 'warn' : x === 2 || x === 3 ? 'acute' : null;
    if (typeof x !== 'string' || /^NO_|INVALID/.test(x)) return null;
    return /ACUTE/.test(x) ? 'acute' : /^WARNING/.test(x) ? 'warn' : null;
}
function sidesOf(v) {
    const w = v && typeof v === 'object' ? v.statusLaneChangeWarning : null;
    if (!w || typeof w !== 'object') return null;
    const left = level(w.statusLaneChangeWarningLeft), right = level(w.statusLaneChangeWarningRight);
    return left || right ? { left: left, right: right } : null;
}

class Marks {
    constructor(log) { this.log = log; this.said = {}; this.lines = 0; this.held = false; this.sides = null; this.at = 0; }
    hold(v, now) { this._log('Auto Hold', v && typeof v === 'object' ? v.statusAutoH : v); this.held = holding(v); }
    blind(v, now) {
        this._log('blind spot', v && typeof v === 'object' ? [v.qualifierLaneChangeWarning, v.statusLaneChangeWarning] : v);
        this.sides = sidesOf(v); this.at = now;
    }
    view(now, kmh) {
        const known = typeof kmh === 'number' && isFinite(kmh);
        const blind = this.sides && !(known && kmh < SLOW_KMH) && now - this.at <= BLIND_MS ? this.sides : null;
        return { hold: this.held && !(known && kmh > ROLLING_KMH), blind: blind };
    }
    _log(what, v) {
        let text;
        try { text = JSON.stringify(v); } catch (e) { return; }
        const key = what + text;
        if (text === undefined || this.said[key] || this.lines >= MAX_LINES || !this.log) return;
        this.said[key] = true; this.lines++;
        this.log.info(what + ': ' + text.slice(0, 200));
    }
}
module.exports = { Marks, holding, sidesOf, ROLLING_KMH, SLOW_KMH, BLIND_MS };
