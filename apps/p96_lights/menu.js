// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * menu.js - what each of the twelve places of the car's own Ambient light menu shows, and where.
 *
 * A place is not always one colour: on a G20 (the owner, in the car, 2026-12-23) four of the twelve are two-tone, the
 * dash white with the floor and the roof orange (4 and 6), blue (9) or green (11). The roof goes with the floor, never
 * with the dash. So both are kept: front (the dash and the door lines, what the apps follow) and floor.
 *
 * Learned from what Lights reads anyway while the car shows its own colours, for each drive mode; nothing is asked here.
 * A place not read yet has the colour seen on that G20 (sure: false): good enough for the look of the apps while the
 * driver picks BMW colours, never shown as this car's own.
 *
 *   const m = new Menu({ saved, keep: (o) => {} });
 *   m.saw(n, mode, front | null, floor | null) -> true when it is news        m.of(n, mode) -> { front, floor, sure } | null
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const PLACES = 12;
const FLOOR = [0x01, 0x03, 0x02, 0x04, 0x08, 0x0f, 0x0b, 0x12];      // footwells, then door pockets (lin.js PLACES)
const WHITE = [255, 250, 245], ORANGE = [255, 95, 0], BLUE = [0, 70, 255], GREEN = [0, 255, 40], LILAC = [205, 185, 255], LIGHT_GREEN = [110, 255, 110], PURPLE = [150, 40, 255];
const SEEN = [[LILAC, WHITE], [LILAC, WHITE], [ORANGE, ORANGE], [WHITE, ORANGE], [ORANGE, ORANGE], [WHITE, ORANGE],
    [WHITE, WHITE], [BLUE, BLUE], [WHITE, BLUE], [LIGHT_GREEN, LIGHT_GREEN], [WHITE, GREEN], [PURPLE, PURPLE]];
const isRgb = (c) => Array.isArray(c) && c.length === 3 && c.every((n) => typeof n === 'number' && n >= 0 && n <= 255);
const isPlace = (n) => n >= 1 && n <= PLACES && Math.floor(n) === n;

/** The floor's colour among the lights read ([{ loc, rgb }]), or null. */
function floorOf(lights) {
    const lit = (lights || []).filter((l) => l && !l.blind && isRgb(l.rgb) && Math.max(l.rgb[0], l.rgb[1], l.rgb[2]) >= 8 && l.rgb.some((n) => n !== 255));
    for (const p of FLOOR) { const l = lit.filter((x) => x.loc === p)[0]; if (l) return l.rgb; }
    return null;
}

class Menu {
    constructor(o) {
        this._keep = o.keep || (() => {});
        this.known = {};                    // '<place>|<drive mode>' -> { front, floor }
        const s = o.saved && typeof o.saved === 'object' ? o.saved : {};
        Object.keys(s).slice(0, 120).forEach((k) => {
            const x = s[k];
            if (isPlace(Number(k.split('|')[0])) && x && (isRgb(x.front) || isRgb(x.floor))) this.known[k] = { front: isRgb(x.front) ? x.front : null, floor: isRgb(x.floor) ? x.floor : null };
        });
    }

    saw(n, mode, front, floor) {
        if (!isPlace(n) || (!isRgb(front) && !isRgb(floor))) return false;
        const k = n + '|' + (mode || ''), was = this.known[k] || { front: null, floor: null };
        const x = { front: isRgb(front) ? front.slice() : was.front, floor: isRgb(floor) ? floor.slice() : was.floor };
        if (String(x.front) === String(was.front) && String(x.floor) === String(was.floor)) return false;
        this.known[k] = x;
        this._keep(this.known);
        return true;
    }

    /** In this drive mode; else as another mode had it; else as seen on the G20. */
    of(n, mode) {
        if (!isPlace(n)) return null;
        const mine = this.known[n + '|' + (mode || '')], rest = Object.keys(this.known).filter((k) => Number(k.split('|')[0]) === n).map((k) => this.known[k]);
        const pick = (part) => (mine && mine[part]) || rest.map((x) => x[part]).filter(Boolean)[0] || null;
        const front = pick('front'), floor = pick('floor');
        return { front: front || SEEN[n - 1][0], floor: floor || (front ? front : SEEN[n - 1][1]), sure: !!front, both: !!front && !!floor };
    }
}

module.exports = { Menu, floorOf, FLOOR, SEEN, PLACES };
