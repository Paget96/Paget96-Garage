// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * turnside.js - which turn signal flashes, from the car's light service (de.bmw.body.Light, StatusFunctionsIndicators and,
 * on some cars, StatusFunctionsIndicators2), for every app that goes by it: the HUD's arrows, Lights' colours after a
 * signal. controlIndicateDirection counts first (1, 3 left; 2, 4 right; 8 both), then activeFunctionIndicateDirection,
 * then any name in the value (LEFT, LINKS, RIGHT, RECHTS, RECH, a hazard). A name that ends in AUS is off.
 *
 *   sideOf(value)   -> 'left' | 'right' | 'both' | 'none' | null (not understood)
 *   isTap(value)    -> a tap of the stalk (three flashes)
 *   new TurnOver(run)     run() once the signal is over, and once more a moment later
 *     .feed(value)        a value of either signal          .stop()
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const CONTROL = { 0: 'none', 1: 'left', 2: 'right', 3: 'left', 4: 'right', 8: 'both' };
const ACTIVE = {};
[1, 6, 12, 13, 16, 24, 25].forEach((n) => { ACTIVE[n] = 'both'; });
[7, 9, 18, 20, 22].forEach((n) => { ACTIVE[n] = 'left'; });
[8, 10, 19, 21, 23].forEach((n) => { ACTIVE[n] = 'right'; });

/** Every [key, value] of a value, nested up to a few levels. */
function leaves(v, key, out, depth) {
    if (v === null || v === undefined || depth > 4) return out;
    if (typeof v !== 'object') { out.push([key, v]); return out; }
    Object.keys(v).forEach((k) => leaves(v[k], k, out, depth + 1));
    return out;
}

/** The side a name says, or null. */
function sideOfName(x) {
    const s = x.toUpperCase();
    // off, the lock's confirming flash and the alarm are no turn signal
    if (/(^|_)(OFF|AUS|NONE|INACTIVE|NICHT_AKTIV|IDLE)$/.test(s) || /QUITT|DWA|UEBERFALL/.test(s)) return 'none';
    if (/HAZARD|WARNBLINK|BOTH|BEIDE|BEIDSEIT|EMERGENCY/.test(s)) return 'both';
    // LINKS as a word of its own: BLINKEN holds the letters too
    if (/LEFT|(^|[^A-Z])LINKS?([^A-Z]|$)/.test(s)) return 'left';
    if (/RIGHT|(^|[^A-Z])RECH/.test(s)) return 'right';
    return null;
}

function sideOf(v) {
    const found = [[], [], []];
    leaves(v, '', [], 0).forEach((kv) => {
        const k = String(kv[0]), x = kv[1];
        const rank = /^control/i.test(k) ? 0 : /^activeFunction/i.test(k) ? 1 : 2;
        let s = null;
        if (typeof x === 'string') s = sideOfName(x);
        else if (typeof x === 'number' && rank < 2) s = (rank === 0 ? CONTROL : ACTIVE)[x] || null;
        if (s) found[rank].push(s);
    });
    let none = false;
    for (let i = 0; i < found.length; i++) {
        const f = found[i], left = f.indexOf('left') >= 0, right = f.indexOf('right') >= 0;
        if (f.indexOf('both') >= 0 || (left && right)) return 'both';
        if (left) return 'left';
        if (right) return 'right';
        if (f.length) none = true;
    }
    return none ? 'none' : null;
}

/** A tap of the stalk (three flashes): the names say TIPP, the numbers 3 and 4 may be either, so only the names count. */
function isTap(v) { return leaves(v, '', [], 0).some((kv) => typeof kv[1] === 'string' && /TIPP/i.test(kv[1])); }


/*
 * The signal over. A car can say off and on at every flash, so off counts only after HOLD_MS without another flash; the
 * second time comes AGAIN_MS later, for an effect of the car that runs on. A car that never says off: LOST_MS after the
 * last message.
 */
const HOLD_MS = 1300, AGAIN_MS = 1500, LOST_MS = 10000;
class TurnOver {
    constructor(run) { this._run = run; this._on = false; this._t = null; }
    _after(ms, f) {
        clearTimeout(this._t);
        this._t = setTimeout(() => { try { f(); } catch (e) { /* run() says its own errors; the kit ends the app on one that gets out */ } }, ms);
        if (this._t.unref) this._t.unref();
    }
    feed(v) {
        const s = sideOf(v);
        if (s === null) return;
        const over = () => { this._run(); this._after(AGAIN_MS, this._run); };
        // (after LOST_MS it still counts as on: a long signal said once has its "off" yet to come)
        if (s !== 'none') { this._on = true; this._after(LOST_MS, over); return; }
        if (this._on) { this._on = false; this._after(HOLD_MS, over); }
    }
    stop() { clearTimeout(this._t); this._on = false; }
}

module.exports = { sideOf, isTap, TurnOver, HOLD_MS, AGAIN_MS, LOST_MS };
