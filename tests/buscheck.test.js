// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health's Drive check from the car's own broadcasts (T124): gears, forward g, temperature jumps, a late signal.
 *
 *   node tests/buscheck.test.js
 */
const assert = require('assert');
const { BusCheck } = require('../apps/p96_health/buscheck');

let n = 0, failed = 0;
function test(name, fn) {
    try { fn(); n++; } catch (e) { failed++; console.log('FAIL ' + name + '\n  ' + (e.stack || e)); }
}
const has = (bc, re) => bc.found().some((f) => re.test(f.words));

/** Drives in gear at a speed (km/h, or a function of the time) with revs = ratio x speed, every 500 ms from t0 for ms. */
function drive(bc, t0, ms, gear, ratio, speed, g) {
    bc.feed('gear', gear, t0);
    for (let t = t0; t <= t0 + ms; t += 500) {
        const s = typeof speed === 'function' ? speed(t) : speed;
        bc.feed('speed', s, t);
        bc.feed('gLong', g == null ? 0 : g, t + 100);
        bc.feed('rpm', s * ratio, t + 200);
    }
    return t0 + ms + 500;
}

test('a gear is learned after 20 s steady and kept', () => {
    const bc = new BusCheck();
    drive(bc, 0, 21000, 4, 30, 80);
    const l = bc.learned();
    assert.ok(l.gears['4'], JSON.stringify(l));
    assert.ok(Math.abs(l.gears['4'][0] - 30) < 0.01);
    const again = new BusCheck(JSON.parse(JSON.stringify(l)));
    assert.deepStrictEqual(again.learned().gears, l.gears);
});
test('revs off the learned gear three times: a finding; once: nothing', () => {
    const bc = new BusCheck();
    let t = drive(bc, 0, 21000, 4, 30, 80);
    t = drive(bc, t, 21000, 4, 30, 80);
    assert.strictEqual(bc.learned().gears['4'][1], 2);
    t = drive(bc, t, 4000, 4, 33, 80);                   // 10 % above: a slip
    assert.ok(!has(bc, /gear 4/));
    t = drive(bc, t + 9000, 4000, 4, 33, 80);
    t = drive(bc, t + 9000, 4000, 4, 33, 80);
    assert.ok(has(bc, /In gear 4 the revs ran 10 % above/), JSON.stringify(bc.found()));
    assert.strictEqual(bc.lines(t)[0].state, 'watch');
});
test('a gear learned once, coasting at idle, below 30 km/h or with no gear: never judged', () => {
    const bc = new BusCheck();
    let t = drive(bc, 0, 21000, 4, 30, 80);
    for (let i = 0; i < 4; i++) t = drive(bc, t + 9000, 4000, 4, 36, 80);   // learned once only
    assert.ok(!has(bc, /gear/));
    const b2 = new BusCheck({ gears: { 4: [30, 5] } });
    let u = 0;
    for (let i = 0; i < 4; i++) u = drive(b2, u + 9000, 4000, 4, 10, 80);   // 800 rpm: coasting
    for (let i = 0; i < 4; i++) u = drive(b2, u + 9000, 4000, 4, 36, 25);   // 25 km/h
    for (let i = 0; i < 4; i++) u = drive(b2, u + 9000, 4000, null, 36, 80); // no gear
    assert.ok(!has(b2, /gear/), JSON.stringify(b2.found()));
});
test('forward g against the speed change: learned sign first, then three windows in a row three times', () => {
    const bc = new BusCheck();
    // accelerating 1 m/s² (0.102 g), the car sends it with the same sign: the sign is learned, nothing said
    let t = drive(bc, 0, 30000, 3, 40, (x) => 40 + 3.6 * x / 1000, 0.102);
    assert.ok(!has(bc, /forward g/));
    assert.strictEqual(bc.learned().sign.opp, 0);
    // steady 100 km/h while the car says 0.3 g, three times 8 s apart
    for (let i = 0; i < 3; i++) t = drive(bc, t + 9000, 8000, 5, 25, 100, 0.3);
    assert.ok(has(bc, /forward g the car sends \(0\.30 g\) and its change of speed \(0\.00 g\) disagreed/), JSON.stringify(bc.found()));
});
test('forward g: a car that sends it with the other sign is read the other way, not flagged', () => {
    const bc = new BusCheck();
    drive(bc, 0, 60000, 3, 40, (x) => 40 + 3.6 * x / 1000, -0.102);
    assert.ok(!has(bc, /forward g/), JSON.stringify(bc.found()));
    assert.ok(bc.learned().sign.opp >= 5);
});
test('oil or coolant jumping 15 °C within two readings, three times: a finding', () => {
    const bc = new BusCheck();
    for (let i = 0; i < 3; i++) { bc.feed('oil', 95, i * 10000); bc.feed('oil', 40, i * 10000 + 2000); }
    assert.ok(has(bc, /oil temperature jumped from 95 °C to 40 °C/));
    const b2 = new BusCheck();
    for (let i = 0; i < 3; i++) { b2.feed('coolant', 40, i * 60000); b2.feed('coolant', 90, i * 60000 + 30000); }   // far apart
    assert.ok(!has(b2, /coolant/));
});
test('oil far under a warm coolant after 20 min of running; not before', () => {
    const bc = new BusCheck();
    bc.feed('rpm', 2000, 0);
    for (let t = 1000; t < 19 * 60000; t += 10000) { bc.feed('rpm', 2000, t); bc.feed('coolant', 95, t); bc.feed('oil', 50, t + 100); }
    assert.ok(!has(bc, /oil was at/));
    for (let t = 20 * 60000; t < 21 * 60000; t += 10000) { bc.feed('rpm', 2000, t); bc.feed('coolant', 95, t); bc.feed('oil', 50, t + 100); }
    assert.ok(has(bc, /After 2\d min running the oil was at 50 °C with the coolant at 95 °C/), JSON.stringify(bc.found()));
    assert.ok(bc.found()[0].words.indexOf('°F') < 0);
    assert.ok(/122 °F/.test(bc.found({ temp: (c) => Math.round(c * 9 / 5 + 32) + ' °F' })[0].words));
});
test('outside temperature jumping 5 °C within 2 s', () => {
    const bc = new BusCheck();
    for (let i = 0; i < 3; i++) { bc.feed('outside', 12, i * 10000); bc.feed('outside', 4, i * 10000 + 1000); }
    assert.ok(has(bc, /outside temperature jumped from 12 °C to 4 °C/));
});
test('the forward g late while the speed changed; quiet at a steady speed is not late', () => {
    const bc = new BusCheck();
    let t = 0;
    bc.feed('rpm', 2000, 0);
    for (; t < 5000; t += 100) bc.feed('gLong', 0.05, t);            // every 0.1 s
    for (let i = 0; i < 3; i++) {
        const t0 = t;
        for (let k = 0; k <= 30; k++) { bc.feed('speed', 60 + k * 0.2, t0 + k * 100); bc.feed('rpm', 2000, t0 + k * 100); }
        t = t0 + 3000; bc.feed('gLong', 0.05, t);                    // 3 s quiet while the speed went 60 to 66
        for (let k = 1; k <= 60; k++) bc.feed('gLong', 0.05, t + k * 100);
        t += 6000;
    }
    assert.ok(has(bc, /went quiet for 3\.0 s while the speed changed, where it comes every 0\.1 s/), JSON.stringify(bc.found()));
    const b2 = new BusCheck();
    let u = 0;
    b2.feed('rpm', 2000, 0);
    for (; u < 5000; u += 100) b2.feed('gLong', 0.0, u);
    for (let i = 0; i < 3; i++) {
        const u0 = u;
        for (let k = 0; k <= 30; k++) { b2.feed('speed', 80, u0 + k * 100); b2.feed('rpm', 2000, u0 + k * 100); }
        u = u0 + 3000; b2.feed('gLong', 0.0, u);
        for (let k = 1; k <= 60; k++) b2.feed('gLong', 0.0, u + k * 100);
        u += 6000;
    }
    assert.ok(!has(b2, /quiet/));
});
test('clear keeps what was learned and forgets the drive', () => {
    const bc = new BusCheck({ gears: { 3: [40, 4] }, sign: { same: 9, opp: 0 } });
    for (let i = 0; i < 3; i++) { bc.feed('outside', 12, i * 10000); bc.feed('outside', 4, i * 10000 + 1000); }
    assert.strictEqual(bc.found().length, 1);
    bc.clear();
    assert.strictEqual(bc.found().length, 0);
    assert.deepStrictEqual(bc.learned(), { gears: { 3: [40, 4] }, sign: { same: 9, opp: 0 } });
});
test('nothing fed, bad values: nothing said, nothing thrown', () => {
    const bc = new BusCheck({ gears: 'x', sign: null });
    bc.feed('rpm', NaN, 0); bc.feed('speed', null, 1); bc.feed('oil', '90', 2); bc.feed('gear', 'D', 3);
    assert.deepStrictEqual(bc.lines(10), []);
});

console.log(n + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
