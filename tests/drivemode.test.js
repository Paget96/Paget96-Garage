// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// The driving mode on cars with M Drive (lib/drivemode.js): the usual mode or M Drive's engine setting, whichever
// changed last, and a car without M Drive is left as it was.
//   node tests/drivemode.test.js
const assert = require('assert');
const { DriveMode, engineOf, modeClass, modeFine } = require('../lib/drivemode');
const R = require('../apps/p96_exhaust/rules');
const M = require('../apps/p96_electric/model');
const mset = (x) => ({ controlDisplayEngineMode: x });
const ok = (name) => console.log('ok   ' + name);

assert.deepStrictEqual([1, 'KOMFORT', 2, 'SPORT', 3, 'SPORT_PLUS', '3'].map((x) => engineOf(mset(x))), [4, 4, 1, 1, 2, 2, 2]);
assert.strictEqual(engineOf(mset({ name: 'SPORT', value: 2 })), 1);
[undefined, null, 0, 7, 255, 'SIGNAL_UNBEFUELLT', 'constructor'].forEach((x) => assert.strictEqual(engineOf(mset(x)), null, String(x)));
[undefined, null, 2, {}].forEach((x) => assert.strictEqual(engineOf(x), null));
assert.deepStrictEqual([1, 2, 3].map((x) => R.modeWords(engineOf(mset(x)))), ['Comfort', 'Sport', 'Sport plus']);
assert.deepStrictEqual([1, 2, 3].map((x) => M.driveModeOf(engineOf(mset(x))).sport), [false, true, true]);
ok('M Drive\'s engine setting on the wire, and as Exhaust and Electric read it');

assert.deepStrictEqual([1, 'SPORT', 'SPORT_DYNAMIC', 15].map(modeFine), ['sport', 'sport', 'sport', 'sport']);
assert.deepStrictEqual([2, '2', 23, 28, 'SPORT_PLUS', 'SPORT_EXPERT', 'BOOST'].map(modeFine), Array(7).fill('plus'));
assert.deepStrictEqual([3, 16, 'SPORT_INDIVIDUAL'].map(modeFine), ['individual', 'individual', 'individual']);
[null, undefined, '', 0, 255, 4, 7, 10, 18, 'COMFORT', 'COMFORT_PLUS', 'ECO_PRO_INDIVIDUAL', 'NEW_MODE'].forEach((x) => assert.strictEqual(modeFine(x), modeClass(x), String(x)));
ok('Sport Plus and Sport Individual apart from Sport; every other mode as before');

{
    const d = new DriveMode();
    assert.strictEqual(d.now(), null);
    d.fromCar(4, true); assert.strictEqual(d.now(), 4);
    d.fromCar('SPORT_EXPERT', true); assert.strictEqual(d.now(), 'SPORT_EXPERT');
    d.fromCar('NEW_MODE', false); assert.strictEqual(d.now(), 'NEW_MODE', 'a mode the app does not know is still handed on');
    ok('no M Drive: the usual mode, as before');
}
// F121: the usual mode stays at Comfort (and is sent again and again) while M Drive's engine setting goes to Sport
[['car', 'm'], ['m', 'car']].forEach((order) => {
    const d = new DriveMode();
    order.forEach((k) => (k === 'car' ? d.fromCar(4, true) : d.fromM(mset(1))));
    assert.strictEqual(R.modeClass(d.now()), 'comfort');
    d.fromM(mset(3)); d.fromCar(4, true); d.fromCar(4, true);
    assert.strictEqual(d.now(), 2, 'Sport plus from M Drive');
    d.fromM(mset(1));
    assert.strictEqual(R.modeClass(d.now()), 'comfort');
    d.fromCar(1, true); d.fromM(mset(1));
    assert.strictEqual(d.now(), 1, 'the usual mode changed last');
});
ok('the one that changed last counts, whichever was heard first');
[['car', 'm'], ['m', 'car']].forEach((order) => {
    const a = new DriveMode(), b = new DriveMode();
    order.forEach((k) => (k === 'car' ? a.fromCar(4, true) : a.fromM(mset(2))));
    assert.strictEqual(a.now(), 1, 'already in Sport through M Drive when the app starts');
    order.forEach((k) => (k === 'car' ? b.fromCar(1, true) : b.fromM(mset(1))));
    assert.strictEqual(b.now(), 1, 'a Comfort that is always there does not hide the usual mode\'s Sport');
});
ok('at the start: M Drive only when it says Sport');
{
    const d = new DriveMode();
    d.fromCar(4, true); d.fromM(mset(1)); d.fromM(mset(2));
    d.fromCar('INITIALISIERUNG', false); d.fromCar(4, true);
    assert.strictEqual(d.fromM(mset('SIGNAL_UNGUELTIG')), false);
    assert.strictEqual(d.now(), 1, 'values in between are no change');
    ok('a value that names no mode changes nothing');
}
