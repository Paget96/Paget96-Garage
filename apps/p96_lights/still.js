// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * still.js: whether the car stands still, for the things Lights does only then (light show, fog strobe, Stealth).
 *
 * A standing car sends no change of its speed, so main.js re-reads statusCarSpeed2 every 2 s and each answer counts as
 * a fresh reading. A reading older than STALE_MS is no reading (F342): when the re-read and the change events both
 * stop after a 0, the car may be driving by now, so moving() says null (not known) and the gate holds, as it does
 * before the first reading. 65535 is no value.
 *
 *   const g = gate(() => Date.now());
 *   g.take(v)        each statusCarSpeed2 value
 *   g.moving()       true (over 3 km/h), false (3 km/h or less, fresh), null (none, or too old)
 *   g.why()          the words for a null: 'no speed from the car yet' or 'the car\'s speed stopped coming'
 *   g.stopped()      true only while the last value taken is a valid 0 at most STOP_MS old (a BCP_SP21's high beam
 *                    strobe): no reading, an old one, 65535 or any other value, any speed above 0, is false
 */
const STALE_MS = 10000;
const STOP_MS = 5000;   // two 2 s re-reads and some slack

function gate(now) {
    let kmh = null, at = 0, last = null, lastAt = 0;
    const clock = () => (now ? now() : Date.now());
    const fresh = () => kmh !== null && clock() - at <= STALE_MS;
    return {
        take(v) {
            const k = v && v.speedVehicleCentreOfGravity;
            last = k; lastAt = clock();
            if (typeof k === 'number' && isFinite(k) && k !== 65535) { kmh = k * 0.015625; at = clock(); }
        },
        moving() { return fresh() ? kmh > 3 : null; },
        why() { return kmh === null ? 'no speed from the car yet' : 'the car\'s speed stopped coming'; },
        stopped() { return last === 0 && clock() - lastAt <= STOP_MS; },
    };
}

module.exports = { gate, STALE_MS, STOP_MS };
