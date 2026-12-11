// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The yellow shift band, one rule for every app that draws revs (lib/shiftband.js, I451, T543): from the shift point or
 * lead rpm before it up to the red zone, none when off, cold or without a shift point or red line. It answers as the
 * HUD's own bandOf did (apps/p96_hud/hud-draw.js), and the build ships it into every app. Plain node:
 *
 *   node tests/shiftband.test.js
 */
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const SB = require(path.join(__dirname, '..', 'lib', 'shiftband'));

const tests = [];
function test(name, fn) { tests.push([name, fn]); }

const F = { shift: 6500, redline: 7000 };

test('at the shift point, or lead rpm before it', () => {
    assert.strictEqual(SB.bandOf(F, 0), 6500);
    assert.strictEqual(SB.bandOf(F, 500), 6000);
    assert.strictEqual(SB.bandOf(F, '1000'), 5500, 'a saved number as text');
    assert.strictEqual(SB.bandOf({ shift: 1000, redline: 7000 }, 1500), 0, 'never below 0');
});

test('none: off, cold oil, no shift point or red line, or at the red line already', () => {
    assert.strictEqual(SB.bandOf(F, 'off'), null);
    assert.strictEqual(SB.bandOf(Object.assign({ cold: true }, F), 0), null);
    assert.strictEqual(SB.bandOf({ redline: 7000 }, 0), null);
    assert.strictEqual(SB.bandOf({ shift: 6500 }, 0), null);
    assert.strictEqual(SB.bandOf({ shift: 7000, redline: 7000 }, 0), null);
    assert.strictEqual(SB.bandOf(null, 0), null);
});

test('an odd setting counts as at the shift point', () => {
    assert.strictEqual(SB.bandOf(F, undefined), 6500);
    assert.strictEqual(SB.bandOf(F, 'x'), 6500);
});

test('the row: Off and the four leads, at the shift point by default', () => {
    assert.strictEqual(SB.ROW.key, 'shiftBand');
    assert.strictEqual(SB.ROW.default, 0);
    assert.deepStrictEqual(SB.ROW.options.map((o) => o[0]), ['off', 0, 500, 1000, 1500]);
});

test('the same answers as the HUD\'s own bandOf', () => {
    const H = require(path.join(__dirname, '..', 'apps', 'p96_hud', 'hud-draw.js'));
    const frames = [F, { shift: 5200, redline: 6800 }, { shift: 1000, redline: 7000 }, { shift: 7000, redline: 7000 }, Object.assign({ cold: true }, F), {}];
    frames.forEach((f) => ['off', 0, 500, 1000, 1500, '500'].forEach((lead) => assert.strictEqual(SB.bandOf(f, lead), H.bandOf(f, lead), JSON.stringify(f) + ' ' + lead)));
});

test('the build ships it into every app', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'tools', 'build.py'), 'utf8');
    assert.ok(/'shiftband\.js': 'garage_shiftband\.js'/.test(src));
});

let failed = 0;
for (const t of tests) {
    try { t[1](); console.log('ok   ' + t[0]); }
    catch (e) { failed++; console.log('FAIL ' + t[0] + '\n     ' + (e && e.stack || e)); }
}
console.log(tests.length + ' tests, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
