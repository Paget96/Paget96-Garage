// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';

// Datalog's self-test in Send a report (apps/p96_datalog/selftest.js, T246): the engine unit's requests counted by what
// came back, the lines short enough for the report, and nothing of the car's in them. No car needed:
//   node tests/p96_datalog_selftest.test.js

const assert = require('assert');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_datalog');
const { DmeReader, Bank2Reader, newStats, countReply } = require(path.join(APP, 'dme'));
const S = require(path.join(APP, 'selftest'));
const R = require(path.join(__dirname, '..', 'lib', 'report'));

let failed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('a reply is counted as answered, refused, busy or silent', () => {
    const s = newStats();
    countReply(s, [0x62, 0x4A, 0x2D, 0x03, 0xE8]);
    countReply(s, [0x7F, 0x22, 0x31]);
    countReply(s, [0x7F, 0x22, 0x21]);
    countReply(s, null);
    countReply(s, []);
    assert.deepStrictEqual([s.sent, s.answered, s.refused, s.busy, s.none], [5, 1, 2, 1, 2]);
});

test('the readers count every request they send, a thrown one as silent', async () => {
    const d = new DmeReader({}, {});
    await d.ask(() => Promise.resolve([0x62, 0x4A, 0x2D, 0, 0]));
    await d.ask(() => Promise.reject(new Error('timeout'))).catch(() => null);
    assert.deepStrictEqual([d.stats.sent, d.stats.answered, d.stats.none], [2, 1, 1]);
    const b = new Bank2Reader({}, {});
    await b.ask(() => Promise.resolve([0x7F, 0x22, 0x21]));
    assert.deepStrictEqual([b.stats.sent, b.stats.refused, b.stats.busy], [1, 1, 1]);
});

test('the demo says only that nothing is read', () => {
    assert.deepStrictEqual(S.lines({ demo: true, dme: { stats: newStats() } }), ['Demo data on: nothing is read from the car']);
});

test('before Datalog was on screen the engine unit is not asked yet', () => {
    const L = S.lines({ now: 1e6, live: {}, tyres: null });
    assert(/not asked yet/.test(L[0]), L[0]);
    assert(L.some((x) => x === 'Signals, last came: speed none, yaw none, wheels none'), L.join('\n'));
    assert(L.some((x) => x === 'Tyre pressures: not subscribed yet'));
});

test('a reading reader: counts, rate, request kind, values given up, signal ages', () => {
    const now = 1000000;
    const d = { stats: { sent: 120, answered: 100, refused: 15, busy: 3, none: 5, since: now - 60000 }, multi: true, on: true,
        tries: { knock: 3, rail: 1 }, givenUp: (n) => n === 'knock', units: { quiet: () => false } };
    const L = S.lines({ now, dme: d, bank2: { stats: { sent: 10, answered: 10, refused: 0, busy: 0, none: 0, since: now - 10000 } },
        live: { speedT: now - 120, yawT: now - 45000, steerT: now + 60000 }, tyres: true });
    assert.strictEqual(L[0], 'Engine unit: 120 asked, 100 ok, 15 refused (3 busy), 5 silent, 2.0/s');
    assert.strictEqual(L[1], 'Engine unit: many values a request');
    assert.strictEqual(L[2], 'Never given: knock');
    assert.strictEqual(L[3], 'Bank 2 unit: 10 asked, 10 ok, 0 refused, 0 silent, 1.0/s');
    assert.strictEqual(L[4], 'Signals, last came: speed 0.1 s, yaw 45 s, wheels none');
    assert.strictEqual(L[5], 'Signals, last came: steering none, boost none, axle split none');
    assert.strictEqual(L[6], 'Tyre pressures: subscribed');
});

test('how fast the engine unit answers and how often the boost comes', () => {
    const d = { stats: newStats(), multi: true, on: true, pace: { n: 100, ms: 19000, max: 371, last: 1 }, units: { quiet: () => false } };
    const L = S.lines({ now: 5000, dme: d, link: { stats: { ms: 8200, timed: 100 } } });
    assert.strictEqual(L[2], 'Engine unit: answers in 82 ms, boost every 190 ms, longest 371 ms');
    const none = S.lines({ now: 5000, dme: Object.assign({}, d, { pace: { n: 0, ms: 0, max: 0, last: null } }), link: { stats: { ms: 0, timed: 0 } } });
    assert(!none.some((x) => /answers in|boost every/.test(x)), 'nothing timed yet: no line');
});

test('a quiet, stopped, one-at-a-time reader says so', () => {
    const L = S.lines({ now: 5000, dme: { stats: newStats(), multi: false, on: false, units: { quiet: () => true } }, tyres: false });
    assert.strictEqual(L[1], 'Engine unit: one value a request, not reading now, quiet now');
    assert(L.indexOf('Tyre pressures: not available') >= 0);
});

test('every line fits the report uncut and carries no position or value', () => {
    const big = { sent: 999999, answered: 999999, refused: 99999, busy: 99999, none: 99999, since: 0 };
    const L = S.lines({ now: 1e9, dme: { stats: big, multi: null, on: false, units: { quiet: () => true } }, bank2: { stats: big },
        live: { speedT: 1, yawT: 1, wheelsT: 1, steerT: 1, busBoostT: 1, rearShareT: 1, lat: 48.1, lon: 11.5, speed: 123 }, tyres: true });
    L.forEach((x) => { assert(x.length <= 90, x); assert.strictEqual(R.clean(x, 90), x); assert(!/48\.1|11\.5|123/.test(x), x); });
    assert.deepStrictEqual(R.detailsOf(L), L);
});

(async () => {
    for (const [name, fn] of tests) {
        try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack || e)); }
    }
    console.log(failed ? failed + ' failed' : tests.length + ' passed');
    process.exit(failed ? 1 : 0);
})();
