// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** The car on the page is drawn in the colour that is in the cabin, whoever put it there (owner 2026-12-23: it stood in purple). */
const assert = require('assert');
const path = require('path');
const { carColours, cabinLit } = require(path.join(__dirname, '..', 'apps', 'p96_lights', 'pages'));
const PURPLE = [150, 40, 255], RED = [255, 0, 0], BLUE = [0, 60, 255], ORANGE = [255, 95, 0], WHITE = [255, 250, 245];
const scene = (rgb, own) => ({ own: !!own, kind: 'solid', upper: { rgb, bright: 60 }, lower: { rgb, bright: 60 } });
const v = (o) => Object.assign({ armed: true, regionColours: {}, ambient: { ours: true, scene: scene(RED) }, carMenu: null }, o);
const all = (o) => Object.keys(o).map((k) => o[k].slice(0, 3).join());

// a colour of ours (picked, or the drive mode's): that one on every region
assert.strictEqual(carColours(v({})), false);
const red = cabinLit(v({}), 0);
assert.ok(all(red).length >= 5 && all(red).every((c) => c === RED.join()));
// a region of its own colour
assert.ok(all(cabinLit(v({ regionColours: { dash: { rgb: BLUE, bright: 60 } } }), 0)).indexOf(BLUE.join()) >= 0);
// nothing of ours on: the scene kept for later (purple) is not in the cabin; the car's own colour is, two-tone where it is
const car = v({ ambient: { ours: false, scene: scene(PURPLE) }, carMenu: { front: WHITE, floor: ORANGE } }), lit = cabinLit(car, 0);
assert.strictEqual(carColours(car), true);
assert.ok(all(lit).indexOf(PURPLE.join()) < 0 && all(lit).indexOf(WHITE.join()) >= 0);
assert.strictEqual(lit.pockets ? lit.pockets.slice(0, 3).join() : ORANGE.join(), ORANGE.join());
// the car's own colour not known: no colour rather than a wrong one; the lights off for the night: none
assert.deepStrictEqual(cabinLit(v({ ambient: { ours: false, scene: scene(PURPLE) } }), 0), {});
assert.deepStrictEqual(cabinLit(v({ night: true }), 0), {});
// the demo keeps drawing the picked scene
assert.strictEqual(carColours({ armed: false, ambient: { ours: false, scene: scene(PURPLE) } }), false);
console.log('ok p96_lights_drawn');
