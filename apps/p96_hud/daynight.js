// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Day or night for every picture of ours, the HUD's layouts and the cluster (setting Day and night look): the car's own word (statusDayNightChangeOver, the one
 * iDrive changes its colours by), or with the sun while the car has not said. A change counts after HOLD_MS, so a bridge
 * or a short tunnel does not switch the picture.
 *
 *   const d = new DayNight(sunNight);   sunNight() -> true after sunset
 *   d.feed(value, t)   d.night(setting, t) -> true | false      setting: 'auto' | 'day' | 'night'
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const HOLD_MS = 5000, SUN_MS = 60000;
/** 'day' | 'night' | null from the car's value: its number (1, 2), its name, or the struct with either. */
function sideOf(v) {
    const x = v && typeof v === 'object' ? v.dayNightChangeOver : v, n = typeof x === 'string' ? { TAG: 1, NACHT: 2 }[x] : x;
    return n === 1 ? 'day' : n === 2 ? 'night' : null;
}
class DayNight {
    constructor(sun) { this.sun = sun; this.is = null; this.next = null; this.since = 0; this.sunAt = null; this.dark = false; }
    feed(v, t) {
        const s = sideOf(v);
        if (!s) return;
        if (!this.is) this.is = s;
        else if (s === this.is) this.next = null;
        else if (this.next !== s) { this.next = s; this.since = t; }
    }
    night(setting, t) {
        if (setting === 'day' || setting === 'night') return setting === 'night';
        if (this.next && t - this.since >= HOLD_MS) { this.is = this.next; this.next = null; }
        if (this.is) return this.is === 'night';
        if (this.sunAt === null || t - this.sunAt >= SUN_MS || t < this.sunAt) { this.sunAt = t; this.dark = !!this.sun(); }
        return this.dark;
    }
}

module.exports = { DayNight, sideOf, HOLD_MS, SUN_MS };
