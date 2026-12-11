// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health's per-unit check (T55): late answers, missed answers, values that cannot be right, stuck values.
 *
 *   node tests/plausible.test.js
 */
const assert = require('assert');
const { Plausible, oddValues } = require('../apps/p96_health/plausible');

let n = 0, failed = 0;
function test(name, fn) {
    try { fn(); n++; } catch (e) { failed++; console.log('FAIL ' + name + '\n  ' + (e.stack || e)); }
}
const name = (a) => (a === 0x12 ? 'the engine unit (DME)' : 'the second engine unit (DME 2, bank 2)');
const warm = (t, o) => Object.assign({ t: t, rpm: 2500, load: 50, coolant: 90, oil: 95, lambda: 1.0, outside: 10, intakeAir: 20 }, o || {});

test('a unit answering quickly: one green sentence with its time', () => {
    const pc = new Plausible();
    for (let i = 0; i < 12; i++) pc.asked(0x12, i * 100, 150, [0x62]);
    const l = pc.lines(2000, { name: name });
    assert.strictEqual(l.length, 1);
    assert.strictEqual(l[0].state, 'ok');
    assert.ok(/^The engine unit \(DME\) answers in 0\.2 s/.test(l[0].words), l[0].words);
});
test('too few questions: not judged yet', () => {
    const pc = new Plausible();
    pc.asked(0x12, 0, 150, [0x62]);
    assert.ok(/not enough questions/.test(pc.lines(0, { name: name })[0].words));
});
test('a slow unit is late, a unit missing answers says how many', () => {
    const pc = new Plausible();
    for (let i = 0; i < 20; i++) pc.asked(0x12, i, 1200, [0x62]);
    for (let i = 0; i < 20; i++) pc.asked(0x13, i, 100, i % 3 ? [0x62] : null);
    const l = pc.lines(100, { name: name });
    const a = l.filter((x) => x.unit === 0x12), b = l.filter((x) => x.unit === 0x13);
    assert.ok(/answers late: 1\.2 s/.test(a[0].words), a[0].words);
    assert.strictEqual(a[0].state, 'watch');
    assert.ok(/left 7 of the last 20 questions unanswered/.test(b[0].words), b[0].words);
    assert.strictEqual(l[0].unit, 0x12, 'the engine unit first');
});
test('a quiet unit is red and said once', () => {
    const pc = new Plausible();
    for (let i = 0; i < 20; i++) pc.asked(0x12, i, 1200, null);
    const l = pc.lines(100, { name: name, quiet: () => true });
    assert.strictEqual(l.length, 1);
    assert.strictEqual(l[0].state, 'out');
    assert.ok(/stopped answering/.test(l[0].words));
});
test('values that fit give nothing', () => {
    assert.deepStrictEqual(oddValues(warm(0), {}), []);
    assert.deepStrictEqual(oddValues(warm(0, { rpm: 0, lambda: 0.3 }), {}), [], 'engine off: nothing judged');
});
test('values that cannot be right', () => {
    const k = (x, p) => oddValues(x, p || {}).map((o) => o.key);
    assert.deepStrictEqual(k(warm(0, { lambda: 0.42 })), ['lambda']);
    assert.deepStrictEqual(k(warm(0, { lambda: 0.42 }), { diesel: true }), [], 'a diesel runs lean');
    assert.deepStrictEqual(k(warm(0, { lambda: 2, load: 5 })), [], 'fuel cut on a closed throttle');
    assert.deepStrictEqual(k(warm(0, { rpm: 800, load: 15, boost: 0.7 })), ['boost']);
    assert.deepStrictEqual(k(warm(0, { oil: 20 })), ['oilTemp']);
    assert.deepStrictEqual(k(warm(0, { coolant: 10, lambda: null })), ['coolantTemp']);
    assert.deepStrictEqual(k(warm(0, { intakeAir: -10 })), ['intakeAir']);
    assert.deepStrictEqual(k(warm(0, { rail: 10 })), ['rail']);
    assert.deepStrictEqual(k(warm(0, { rail: 100 }), { diesel: true }), ['rail']);
    assert.deepStrictEqual(k(warm(0, { rail: 200 }), { diesel: true }), [], 'a diesel at 200 bar is above half its 250 bar floor');
    assert.deepStrictEqual(k(warm(0, { rail: 200 })), [], 'petrol at 200 bar is fine');
});
test('an odd value needs three moments 8 s apart before it is said', () => {
    const pc = new Plausible();
    for (let i = 0; i < 12; i++) pc.asked(0x12, i, 150, [0x62]);
    pc.feed(warm(0, { lambda: 0.42 }), {}); pc.feed(warm(3000, { lambda: 0.42 }), {}); pc.feed(warm(9000, { lambda: 0.42 }), {});
    assert.strictEqual(pc.lines(9000, { name: name })[0].state, 'ok', 'two moments only');
    pc.feed(warm(18000, { lambda: 0.42 }), {});
    const l = pc.lines(18000, { name: name });
    assert.strictEqual(l[0].state, 'watch');
    assert.ok(/^The engine unit \(DME\) gave a mixture of lambda 0\.42/.test(l[0].words), l[0].words);
});
test('temperatures follow the units given', () => {
    const o = oddValues(warm(0, { oil: 20 }), {}, { temp: (c) => Math.round(c * 9 / 5 + 32) + ' °F' });
    assert.ok(/68 °F with the coolant at 194 °F/.test(o[0].words), o[0].words);
});
test('pressures follow the units given: the fuel rail, boost, a stuck rail (T524)', () => {
    const psi = { press: (b) => (b * 14.5038).toFixed(1) + ' psi', pressN: (b, d) => (b * 14.5038).toFixed(d) + ' psi', temp: (c) => Math.round(c) + ' °C' };
    const r = oddValues(warm(0, { rail: 10 }), {}, psi)[0].words;
    assert.ok(/fuel pressure of 145 psi .* half of the 580 psi/.test(r) && !/bar/.test(r), r);
    assert.ok(/fuel pressure of 10 bar .* half of the 40 bar/.test(oddValues(warm(0, { rail: 10 }), {})[0].words), 'metric without units');
    assert.ok(/gave 10\.2 psi of boost/.test(oddValues(warm(0, { rpm: 800, load: 15, boost: 0.7 }), {}, psi)[0].words));
    const pc = new Plausible();
    for (let i = 0; i < 50; i++) pc.feed(warm(i * 3000, { rpm: 1000 + (i % 10) * 250, lambda: null, rail: 120 }), {}, psi);
    const s = pc.found(150000).filter((x) => x.key === 'stuck|rail')[0];
    assert.ok(s && /at exactly 1740 psi for/.test(s.words), s && s.words);
});
test('a value stuck while the revs move', () => {
    const pc = new Plausible();
    for (let i = 0; i < 50; i++) pc.feed(warm(i * 3000, { rpm: 1000 + (i % 10) * 250, lambda: 0.998, intakeAir: 20 + (i % 3) }), {});
    const f = pc.found(150000).map((x) => x.key);
    assert.deepStrictEqual(f, ['stuck|lambda']);
    const pc2 = new Plausible();
    for (let i = 0; i < 50; i++) pc2.feed(warm(i * 3000, { rpm: 800, lambda: 0.998 }), {});
    assert.deepStrictEqual(pc2.found(150000), [], 'at steady idle a value may stay put');
});
test('clear forgets', () => {
    const pc = new Plausible();
    for (let i = 0; i < 12; i++) pc.asked(0x12, i, 150, [0x62]);
    pc.clear();
    assert.deepStrictEqual(pc.lines(0, { name: name }), []);
});

console.log(failed ? failed + ' failed, ' + n + ' passed' : 'plausible: ' + n + ' passed');
if (failed) process.exit(1);
