// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// A car that blinks the open door's line red by itself is told apart from an ambient colour set to red (owner
// 2026-12-15: "Mozemo li da nam ts opcija bude gray out ukoliko auto to ima?"). apps/p96_lights/door.js nativeRed(),
// and the Settings rows on such a car (pages.js): Open door red has the one choice, the car's own.
//   node tests/p96_lights_door_native.test.js
const assert = require('assert');
const DR = require('../apps/p96_lights/door');

const door = [{ bus: 0, nad: 7, name: 'Driver front door line' }];
const g = (nad, rgb, bright) => ({ bus: 0, nad: nad, rgb: rgb, bright: bright });
const RED = [255, 0, 0], BLUE = [0, 80, 255];
assert.strictEqual(DR.nativeRed([g(7, RED, 100), g(3, BLUE, 60)], door), true, 'the door red, the rest blue: the car warns');
assert.strictEqual(DR.nativeRed([g(7, RED, 100), g(3, RED, 60)], door), false, 'everything red: an ambient colour, says nothing');
assert.strictEqual(DR.nativeRed([g(7, RED, 100), g(3, BLUE, 0)], door), true, 'the rest off: the door red alone');
assert.strictEqual(DR.nativeRed([g(7, RED, 0), g(3, BLUE, 60)], door), false, 'read in the blink\'s dark half: not yet');
assert.strictEqual(DR.nativeRed([g(7, BLUE, 60), g(3, BLUE, 60)], door), false, 'no warning');
assert.strictEqual(DR.nativeRed(null, door), false);

// the car's own warning: every light of the open door is the car's, and of no other door (F584)
const cabin = ['Driver front door top', 'Driver front door middle', 'Driver front door bottom', 'Driver rear door top', 'Dash top driver'].map((n, i) => ({ bus: 0, nad: i + 1, name: n }));
assert.deepStrictEqual(DR.carsOf(cabin, 'statusDoorSwitchDRD').map((l) => l.nad), [1, 2, 3]);
assert.deepStrictEqual(DR.lightsOf(cabin, 'statusDoorSwitchDRD', false).map((l) => l.nad), [1], 'ours still blinks the line alone');

let P = null;
try { P = require('../apps/p96_lights/pages'); } catch (e) { P = null; }
if (P && P.APP_ROWS) {
    const row = P.APP_ROWS.find((r) => r.key === 'doorRed');
    assert.strictEqual(row.default, 'car', 'the car\'s own by default');
    assert.deepStrictEqual(row.options.map((o) => o[0]), ['car', 'on', 'off']);
    // the kit takes the default from app.json, not from the page: it stayed on ours there, so no car got the car's own
    const rows = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'apps', 'p96_lights', 'app.json'), 'utf8')).settings;
    P.APP_ROWS.forEach((r) => {
        const q = rows.find((x) => x.key === r.key);
        // the PIN lock is kept by lib/pin.js in its own file: a row in app.json would be a switch that does nothing, or a way past the PIN
        if (r === require('../lib/pin').ROW) { assert.ok(!q, 'the PIN lock is not a setting of the kit'); return; }
        // The key opens the page that picks the wheel key; the key itself is saved by that page (nightkey.js)
        if (r.key === 'nightKey') { assert.ok(!q, 'The key is a button, not a setting of the kit'); return; }
        assert.ok(q, r.key + ' is in app.json');
        assert.strictEqual(q.default, r.default, r.key + ': one default in app.json and on the page');
        if (r.options && q.options) assert.deepStrictEqual(q.options.map((o) => o[0]), r.options.map((o) => o[0]), r.key + ': the same choices');
    });
}
console.log('ok   the car\'s own open door warning is told apart from a red ambient colour');
