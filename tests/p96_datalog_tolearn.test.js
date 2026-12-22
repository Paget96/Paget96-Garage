// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// Datalog's values still to be understood (apps/p96_datalog/tolearn.js, T119, T268, T247): a few raw answers at idle and at
// full throttle for the log and the report, never more, never in another state; the rate of the speed signal.
//   node tests/p96_datalog_tolearn.test.js
const assert = require('assert');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_datalog');
const TL = require(path.join(APP, 'tolearn')), D = require(path.join(APP, 'dme')), ST = require(path.join(APP, 'selftest'));
const N = Object.keys(TL.TO_LEARN).length;
const IDLE = { pedal: 0, rpm: 700, manifold: 0.35, kPa: 99 }, FULL = { pedal: 100, rpm: 4000, manifold: 2.31, boostTargetAbs: 2.4, kPa: 99 };

(async () => {
    {
        const log = [], t = new TL.ToLearn({ log: { info: (x) => log.push(x) } }), sent = [];
        const ask = (d) => { sent.push(d); return Promise.resolve(d === 0x5813 ? [0x7F, 0x22, 0x31] : d === 0x480C ? null : [0x62, d >> 8, d & 255, 1, 0xAB]); };
        let now = 0;
        const go = async (v, n) => { for (let i = 0; i < n; i++) { await t.step(ask, v, now); now += TL.GAP_MS; } };
        await go({ pedal: 40, rpm: 2500 }, 20); await go({ pedal: 0, rpm: 3000 }, 20); await go({ rpm: 700 }, 5);
        assert.strictEqual(sent.length, 0, 'only at idle and at full throttle');
        await go(IDLE, 60); await go(FULL, 60);
        const count = (d) => sent.filter((x) => x === d).length;
        assert.strictEqual(count(0xF470), 2 * TL.SAMPLES, 'then never again');
        assert.strictEqual(count(0x5813), TL.TRIES, 'refused: given up');
        assert.strictEqual(log.length, 4 * 2 * TL.SAMPLES);
        assert(log.indexOf('to learn: F470 full 01 AB, 4000 rpm, 2.31 bar, target 2.40, outside 99.0 kPa') >= 0, log.join('\n'));
        const l = t.lines();
        assert.strictEqual(l.length, 4); assert(l.every((x) => x.length <= 90), l.join('\n'));
        assert(l.indexOf('Raw F470: idle 01 AB, full 01 AB (2.31 bar, target 2.40)') >= 0, l.join('\n'));
        const n = sent.length; await t.step(ask, IDLE, now); await t.step(ask, IDLE, now + 1);
        assert(sent.length <= n + 1, 'paced');
        console.log('ok   raw answers at idle and at full throttle, a few of each, then no more');
    }
    {
        const t = new TL.ToLearn({}), sent = [];
        const lk = { readMany: () => Promise.resolve([0x62, 0x58, 0x14, 0, 0, 0x4A, 0x2D, 0x10, 0x00]), read: (e, d) => { sent.push([e, d]); return Promise.resolve([0x7F, 0x22, 0x31]); } };
        const dme = new D.DmeReader(lk, { gapMs: 1, toLearn: t, rpm: () => 700 });
        dme.start(); await new Promise((r) => setTimeout(r, 150)); dme.stop();
        const mine = sent.filter((s) => TL.TO_LEARN[('0' + s[1].toString(16)).slice(-4).toUpperCase()]);
        assert(mine.length >= 1 && mine.length <= 2 && mine.every((s) => s[0] === D.ECU), JSON.stringify(mine));
        const dme2 = new D.DmeReader(lk, { gapMs: 1, toLearn: new TL.ToLearn({}), rpm: () => null });
        sent.length = 0; dme2.start(); await new Promise((r) => setTimeout(r, 80)); dme2.stop();
        assert(!sent.some((s) => s[1] === 0xF470), 'revs not known: not asked');
        console.log('ok   the engine unit\'s reader asks them one at a time, on their own');
    }
    {
        const s = new TL.SpeedRate();
        for (let i = 0; i < 30; i++) s.feed(i * 50, 20 + i);
        assert.strictEqual(s.text(), null, 'too few');
        for (let i = 30; i < 80; i++) { s.feed(i * 50, 20 + i); s.feed(i * 50 + 10, 20 + i); }
        s.feed(90000, 5);
        assert.strictEqual(s.text(), 'Speed: every 50 ms (20 a second), quickest 50 ms');
        const l = ST.lines({ live: {}, speedRate: s, toLearn: { lines: () => ['Raw F470: idle 01'] } });
        assert(l.indexOf('Raw F470: idle 01') > 0 && l.some((x) => /^Speed: every 50 ms/.test(x)));
        assert.strictEqual(ST.lines({ demo: true, speedRate: s, toLearn: { lines: () => ['x'] } }).length, 1, 'nothing of it in the demo');
        console.log('ok   how often the speed comes, and both in Send a report');
    }
    console.log('all passed'); process.exit(0);
})().catch((e) => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
