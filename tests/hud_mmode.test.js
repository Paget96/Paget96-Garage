// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** An M car's M MODE on the HUD (apps/p96_hud/mmode.js, T786). node tests/hud_mmode.test.js */
const assert = require('assert');
const { MMode, viewOf, tableView } = require('../apps/p96_hud/mmode');

assert.strictEqual(viewOf({ controlDisplayCID: { name: 'MODE2_INFO' }, controlDisplayDrivingMode: 1 }), 'sport');
assert.strictEqual(viewOf({ controlDisplayCID: 'MODE1_INFO', controlDisplayDrivingMode: 'FAHRMODUS_3_DEFAULT' }), 'road', 'on the way out the view chosen wins');
assert.strictEqual(viewOf({ controlDisplayCID: 0, controlDisplayDrivingMode: { value: 5 } }), 'track');
assert.strictEqual(viewOf({ controlDisplayCID: 'MODE3_INFO' }), null, 'TRACK asked for, not confirmed');
assert.strictEqual(viewOf(null), null);
assert.strictEqual(viewOf({ controlDisplayCID: 'constructor' }), null);

const T = (age, main, drive) => 'dcsm: Dcsm2 available\nlast slot table ' + age + ' s ago\nslot 0x200 status ' + main[0] + ': 0x1000500 class ' + main[1] + ' map ' + main[2]
    + '\nslot 0x220 status ' + drive[0] + ': 0x1000501 class 0 map ' + drive[1] + '\n';
const ROAD = [[2, 256, 1], [0, 0]], SPORT = [[2, 0, 1], [2, 1]], TRACK = [[1, 0, 0], [2, 1]];
assert.strictEqual(tableView(T(0, ROAD[0], ROAD[1])), 'road');
assert.strictEqual(tableView(T(0, SPORT[0], SPORT[1])), 'sport');
assert.strictEqual(tableView(T(0, TRACK[0], TRACK[1])), 'track');
assert.strictEqual(tableView(T(0, [1, 256, 0], [2, 1])), 'track', 'straight from ROAD');
assert.strictEqual(tableView(T(0, [2, 256, 1], [2, 1])), null, 'a mix is no answer');
assert.strictEqual(tableView(T(0, SPORT[0], SPORT[1]).replace('available', 'gone')), null);

// a car without the button is never asked about
const plain = new MMode();
plain.signal({ controlDisplayEngineMode: 2 }, 0);
assert.strictEqual(plain.known(), false);
assert.strictEqual(plain.due(99999), false);

// started in SPORT: only the cleared card is heard, the table says it
const m = new MMode();
m.signal({ controlDisplayCID: 0, controlDisplayDrivingMode: 0 }, 1000);
assert.ok(m.known() && !m.on());
assert.ok(m.due(1000));
assert.strictEqual(m.due(1100), false, 'asked at most every 3 s');
m.table(T(4, SPORT[0], SPORT[1]), 1200);
assert.ok(m.on());
// ROAD chosen; the table from before it does not bring SPORT back
m.signal({ controlDisplayCID: 1 }, 10000);
assert.strictEqual(m.on(), false);
assert.strictEqual(m.due(10500), false, 'the cluster settles first');
assert.ok(m.due(11500));
m.table(T(2, SPORT[0], SPORT[1]), 11600);
assert.strictEqual(m.on(), false);
// a change not heard is found by a fresh table
assert.ok(m.due(20000));
m.table(T(0, TRACK[0], TRACK[1]), 20100);
assert.ok(m.on());
assert.ok(m.due(24000));
m.table(T(0, ROAD[0], ROAD[1]), 25500);
assert.ok(m.on(), 'an answer too late counts for nothing');
m.table(T(0, ROAD[0], ROAD[1]), 25600);
assert.ok(m.on(), 'a table nobody asked for neither');
m.reset();
assert.ok(!m.on() && m.known());

// the settings row: only on a car with the button, or once picked
const P = require('../apps/p96_hud/pages');
assert.strictEqual(P.DEFAULTS.modeM, 'same');
console.log('hud_mmode ok');
