// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** What each place of the car's Ambient light menu shows (apps/p96_lights/menu.js), and the roof that goes with the floor. */
const assert = require('assert');
const path = require('path');
const { Menu, floorOf, SEEN } = require(path.join(__dirname, '..', 'apps', 'p96_lights', 'menu'));
const { Roof } = require(path.join(__dirname, '..', 'apps', 'p96_lights', 'roof'));
const AMB = require(path.join(__dirname, '..', 'lib', 'ambient'));
const WHITE = [255, 250, 245], ORANGE = [147, 26, 1], BLUE = [0, 60, 255];

// the floor, not the dash; a dark light and FF FF FF are no colour
assert.deepStrictEqual(floorOf([{ loc: 0x15, rgb: WHITE }, { loc: 0x08, rgb: BLUE }, { loc: 0x01, rgb: [0, 0, 0] }, { loc: 0x03, rgb: ORANGE }]), ORANGE);
assert.strictEqual(floorOf([{ loc: 0x15, rgb: WHITE }, { loc: 0x01, rgb: [255, 255, 255] }]), null);

// a place not read: as seen on the G20, and said so; read: this car's, for each drive mode
let kept = null, n = 0;
const m = new Menu({ keep: (o) => { kept = JSON.parse(JSON.stringify(o)); n++; } });
assert.strictEqual(m.of(4, '').sure, false); assert.deepStrictEqual([m.of(4, '').front, m.of(4, '').floor], SEEN[3]);
assert.strictEqual(m.saw(4, 'SPORT', WHITE, ORANGE), true); assert.strictEqual(m.saw(4, 'SPORT', WHITE, ORANGE), false); assert.strictEqual(n, 1);
assert.deepStrictEqual(m.of(4, 'COMFORT'), { front: WHITE, floor: ORANGE, sure: true, both: true });
m.saw(4, 'COMFORT', BLUE, null); assert.deepStrictEqual(m.of(4, 'COMFORT').front, BLUE); assert.deepStrictEqual(m.of(4, 'SPORT').front, WHITE);
assert.strictEqual(m.of(13, ''), null); assert.strictEqual(m.saw(null, '', WHITE, null), false); assert.strictEqual(m.saw(3, '', null, null), false);
assert.deepStrictEqual(new Menu({ saved: kept }).of(4, 'SPORT').floor, ORANGE);
assert.deepStrictEqual(new Menu({ saved: { '99|': { front: WHITE }, '2|': { front: 'x' }, '3|': null } }).known, {});

// the owner's G20 (2026-12-23): 3 and 5 orange all over, 4 and 6 with a white dash
const roof = (saved, front) => new Roof({ slots: { slot: 1 }, saved, hueOf: AMB.hueOf, white: AMB.WHITE, front });
const r = roof({});
SEEN.forEach((c, i) => r.saw(i + 1, c[1]));
assert.strictEqual(r.full, true, 'all twelve seen in passing: learned');
r.front = (k) => SEEN[k - 1][0];
[[ORANGE, [3, 5]], [WHITE, [1, 2, 7]], [BLUE, [8]], [[0, 255, 30], [11, 10]], [[150, 30, 255], [12]]].forEach((q) => assert.ok(q[1].indexOf(r.placeFor(q[0]).n) >= 0, q[0] + ' -> ' + r.placeFor(q[0]).n));

// an older version read the dash: the two-tone places are dropped, the others and those picked by hand stay
const old = roof({ on: true, full: true, known: { 4: WHITE, 8: BLUE }, hand: [{ n: 8, rgb: BLUE }] });
assert.deepStrictEqual(old.known, { 8: BLUE }); assert.strictEqual(old.full, true); assert.strictEqual(old.on, true); assert.deepStrictEqual(old.placeFor(BLUE), { n: 8, by: 'hand' });
console.log('ok p96_lights_menu');
