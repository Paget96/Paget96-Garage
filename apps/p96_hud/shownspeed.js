// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The speed as the car's own speedometer and head-up display show it. The car sends that figure in whole km/h
 * (DisplayDataServer functionalLibraryData, speed.kmH), a little above the true speed (Vehicle2 statusCarSpeed2), as a
 * speedometer has to read. The difference is kept and added to the true speed, so the number moves on before the car's next
 * figure; as long as the two are the same whole number or on its way to the next, the car's own figure is shown, so ours
 * and BMW's never differ by the rounding (owner 2026-12-23: 32 beside BMW's 33). Read only. Not tried on a car yet.
 */
const NONE = 1000;              // from here up it is no speed
const STALE_MS = 10000;         // the car's figure and the true speed are only compared when both are this fresh

const FRESH_MS = 1500;          // the car's own figure is shown itself this long, then the true speed plus the difference
const MI = 1.609344;

const isNum = (x) => typeof x === 'number' && isFinite(x);

/** The most a speedometer may read over at this true speed, km/h: 10 % and 4 km/h (UN R39), with 1 for the rounding. */
const most = (kmh) => kmh * 0.1 + 5;

class ShownSpeed {
    constructor() { this.over = null; this.at = 0; this.whole = null; }
    /** One functionalLibraryData value while the car drives at `kmh` (true speed). A pair that cannot belong together is left out. */
    feed(msg, kmh, now) {
        const s = msg && msg.speed, v = s && s.kmH;
        if (!isNum(v) || v < 0 || v >= NONE || !isNum(kmh) || kmh < 1) return;
        const d = v - kmh;
        if (d < -1 || d > most(kmh)) return;
        this.over = Math.max(0, d);
        this.at = now;
        // the figure in mph as the car rounds it, when it sends one that fits the km/h
        this.whole = { kmh: v, mph: isNum(s.mlsH) && s.mlsH > 0 && Math.abs(s.mlsH * MI - v) < 2 ? s.mlsH : null };
    }
    /** The speed to show for this true speed, km/h: the true speed itself while the car has not sent its figure, and at rest.
     * miles: shown in mph, so the car's own mph figure counts. */
    of(kmh, now, miles) {
        if (!isNum(kmh) || this.over === null || kmh < 1) return kmh;
        // an old difference still fits the speed it was seen at, not a much lower one
        const over = now - this.at > STALE_MS ? Math.min(this.over, most(kmh) - 1) : this.over;
        const est = kmh + Math.min(over, most(kmh)), w = this.whole, own = !w || now - this.at > FRESH_MS ? null : miles ? (w.mph === null ? null : w.mph * MI) : w.kmh;
        return own !== null && Math.abs(est - own) < (miles ? MI : 1) - 0.05 ? own : est;
    }
}

module.exports = { ShownSpeed, most, NONE };
