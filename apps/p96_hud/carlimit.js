// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The speed limit the car's own camera and navigation say (setting carLimit, off by default), the source of BMW's sign:
 * the event TrafficSignRecognition of de.bmw.dass.TrafficSignRecognition. presentClassLimitSpeed counts in steps of 5
 * (10 = 50) in km/h; 0, 254 and 255 are no limit known, and a value in another unit is not shown until one is seen. Listened to only. Not yet seen on a car of ours: carsign.js logs each
 * value beside it, so one drive shows whether it is BMW's sign to the number.
 *
 *   l.feed(v, now)       one event, or { presentClassLimitSpeed }     l.reset()   the car is off
 *   l.view(kmh, now) ->  { limit (km/h), over } for hud-draw.js's sign, or null
 */
const { find } = require('./carsign');
const NONE = [0, 254, 255], MAX = 32, REPEAT_MS = 15000, HOLD_MS = 600000;
const num = (x) => { const v = x && typeof x === 'object' ? x.value : x; return typeof v === 'number' && isFinite(v) ? v : null; };

class CarLimit {
    constructor() { this.reset(); }
    reset() { this.kmh = null; this.at = null; this.repeats = false; this.raw = null; }
    feed(v, now) {
        const n = num(typeof v === 'number' ? v : find(v, 'presentClassLimitSpeed'));
        if (n === null) return;
        // a car that repeats an unchanged value goes quiet only when it has lost the sign
        if (this.at !== null && n === this.raw && now - this.at < REPEAT_MS) this.repeats = true;
        this.raw = n; this.at = now;
        const u = num(find(v, 'unitOfMeasurementSpeedLimit'));
        this.kmh = NONE.indexOf(n) >= 0 || n < 0 || n > MAX || n % 1 !== 0 || (u !== null && u !== 0) ? null : n * 5;
    }
    view(kmh, now) {
        if (this.kmh === null || now - this.at > (this.repeats ? REPEAT_MS : HOLD_MS)) return null;
        return { limit: this.kmh, over: typeof kmh === 'number' && Math.round(kmh) > this.kmh };
    }
}
module.exports = { CarLimit, REPEAT_MS, HOLD_MS };
