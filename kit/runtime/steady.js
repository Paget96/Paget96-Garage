// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * steady.js - the clock for how long ago and how long from now, in ms.
 *
 * The head unit's own clock is set while the apps run (GPS or network time), at times by hours and by years. Whatever
 * paces itself on Date.now() then stops when the clock goes back: "not before t + 250" lies hours ahead, so reads,
 * retries and animations stand still until the clock is there again, and an old value counts as a new one for as long.
 *
 *   Steady.now()    reads like Date.now(), but never goes back: a clock set back is made up for, from then on
 *   Steady.date(t) a time of now() as the date to save or show, with a clock set back taken out again
 *   Steady.mono()   the time since the head unit started: neither step is in it, and it is no date
 *
 * Date.now() stays for what is a date: a time that is saved, shown, or compared with another app's or a file's.
 */
let off = 0, last = 0, lastMono = 0;

function mono() { const t = process.hrtime(); return t[0] * 1e3 + t[1] / 1e6; }

function now() {
    const w = Date.now();
    let t = w + off;
    if (t < last) {
        const m = mono();
        t = last + Math.max(0, Math.round(m - lastMono));
        off = t - w;
    }
    if (t > last) { last = t; lastMono = mono(); }
    return t;
}

function date(t) { return Math.round(t - off); }

module.exports = { now, date, mono };
