// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * A hybrid driving with its engine off: the car says 0 rpm while it moves. The revs then say OFF, not a 0 that looks like
 * a lost value, and after TEMPS_MS oil and water leave the HUD too (a coasting mild hybrid stops its engine for seconds
 * only, so they do not come and go there); a hot one stays. A stop at the lights (start/stop) alone is not this.
 *
 *   const e = new EngineOff();
 *   e.step(t, rpm, kmh)  -> { off, quiet }: the engine is off on the move, and long enough to leave the temperatures out
 *                           t: a steady clock, ms; rpm and kmh as the car gives them, null for no value
 *   EngineOff.trim(readouts) -> the readouts without oil and water that are not hot
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const OFF_MS = 3000, TEMPS_MS = 20000, MOVING_KMH = 5;
const isNum = (x) => typeof x === 'number' && isFinite(x);

class EngineOff {
    constructor() { this.reset(); }
    reset() { this.since = null; this.moved = false; }
    step(t, rpm, kmh) {
        // no value is not a stopped engine
        if (!isNum(rpm) || rpm > 0) { this.reset(); return { off: false, quiet: false }; }
        if (this.since === null) this.since = t;
        if (isNum(kmh) && kmh >= MOVING_KMH) this.moved = true;
        const ms = this.moved ? t - this.since : 0;
        return { off: ms >= OFF_MS, quiet: ms >= TEMPS_MS };
    }
    static trim(readouts) {
        return readouts.filter((r) => (r.label !== 'Oil' && r.label !== 'Water') || r.tone === 'hot');
    }
}

module.exports = { EngineOff, OFF_MS, TEMPS_MS, MOVING_KMH };
