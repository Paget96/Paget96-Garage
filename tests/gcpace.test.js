// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The widget loop's garbage collections (kit/runtime/gcpace.js, F318): after every third picture really sent, none
 * while the GPU renderer shows our screen, none for rounds that sent nothing. Plain node, Node 8 compatible:
 *
 *   node tests/gcpace.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { gcPacer } = require(path.join(__dirname, '..', 'kit', 'runtime', 'gcpace'));

let gcs = 0, shown = false;
const pace = gcPacer({ gc: () => { gcs++; }, shown: () => shown });

// 30 rounds of the loop with an unchanged picture (nothing sent): the old loop collected 10 times
for (let i = 0; i < 30; i++) pace(0);
assert.strictEqual(gcs, 0, 'collected while nothing was sent');

// a picture each round: one collection every third
let pushed = 0;
for (let i = 0; i < 9; i++) pace(++pushed);
assert.strictEqual(gcs, 3);

// our screen on the GPU renderer: none at all, however many are sent
shown = true;
for (let i = 0; i < 30; i++) pace(++pushed);
assert.strictEqual(gcs, 3, 'collected while our GPU screen shows');

// back on the home screen: the next round collects
shown = false;
pace(pushed);
assert.strictEqual(gcs, 4);

// no gc exposed (node without --expose-gc), or shown() throws: no crash
assert.strictEqual(gcPacer({ gc: null })(100), false);
assert.strictEqual(gcPacer({ gc: () => {}, shown: () => { throw new Error('x'); } })(100), true);

// the widget loop uses it, counts only pictures really sent, and asks the display
const src = fs.readFileSync(path.join(__dirname, '..', 'kit', 'runtime', 'mgu.js'), 'utf8');
assert.ok(!/\+\+frames % 3 === 0 && typeof global\.gc/.test(src), 'the old every third round collection is back');
assert.ok(/pace\(this\.pushed\)/.test(src) && /st\.lastPush = Steady\.now\(\); this\.pushed\+\+;/.test(src));
assert.ok(/widget\.gpuShown = \(\) => display\.active\(\);/.test(src));
console.log('ok   gcpace: widget collections after sent pictures only, none over our GPU screen');
