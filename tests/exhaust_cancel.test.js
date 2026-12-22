// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';

// Exhaust's flap by Cancel hold (I505): Off reads nothing; only a hold of 1 to 3 s, let go, standing with the ignition on,
// sets the flap; a short press, Datalog's 4 s hold, a missed read, a gap or the car moving set nothing.
//   node tests/exhaust_cancel.test.js

const assert = require('assert');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_exhaust');
const CK = require(path.join(APP, 'cancelkey'));
const spec = require(path.join(APP, 'app.json'));
const { check } = require(path.join(__dirname, '..', 'kit', 'runtime', 'readonly-diag'));

const tests = [], test = (name, fn) => tests.push([name, fn]);
const reply = (down) => [0x62, 0xE4, 0xB4, 0, 0, 0, 0, 0, down ? 1 : 0, 0, 0];

function rig(action) {
    const st = { t: 0, action: action === undefined ? 'toggle' : action, speed: 0, cond: 10, awake: true, key: false, reads: 0, held: [], answer: undefined };
    st.k = new CK.CancelKey({ now: () => st.t, log: { info() {} }, action: () => st.action,
        car: () => ({ speed: st.speed, cond: st.cond, awake: st.awake }),
        read: () => { st.reads++; return Promise.resolve(st.answer !== undefined ? st.answer : reply(st.key)); },
        onHold: (a) => st.held.push(a) });
    st.run = async (ms, key) => { if (key !== undefined) st.key = key; for (let i = 0; i < ms; i += CK.TICK_MS) { await st.k.tick(); st.t += CK.TICK_MS; } };
    return st;
}

test('Off, the default, reads nothing and sets nothing', async () => {
    const row = spec.settings.filter((r) => r.key === 'cancelFlap')[0];
    assert.strictEqual(row.default, 'off');
    for (const a of ['off', undefined, null, 'x']) {
        const r = rig('off'); r.action = a;
        await r.run(1000, false); await r.run(2000, true); await r.run(1000, false);
        assert.strictEqual(r.reads, 0); assert.deepStrictEqual(r.held, []);
    }
});
test('the request is a read the kit lets through', () => { check(0x40, 0x22, [0xE4, 0xB4], false); });
test('2 s and let go: once, on the release', async () => {
    const r = rig();
    await r.run(1000, false); await r.run(2000, true);
    assert.deepStrictEqual(r.held, [], 'before the release');
    await r.run(3000, false);
    assert.deepStrictEqual(r.held, ['toggle']);
    await r.run(2000, true); await r.run(1000, false);
    assert.deepStrictEqual(r.held, ['toggle', 'toggle']);
});
test('a short press and a hold as long as Datalog\'s do nothing', async () => {
    for (const ms of [250, 500, 750, 4000, 4500, 8000]) {
        const r = rig();
        await r.run(1000, false); await r.run(ms, true); await r.run(1000, false);
        assert.deepStrictEqual(r.held, [], ms + ' ms');
    }
});
test('a missed read inside a long hold: the rest of it does not count as a new one', async () => {
    const r = rig();
    await r.run(1000, false); await r.run(2000, true);
    r.answer = null; await r.run(250); r.answer = undefined;
    await r.run(2000, true); await r.run(1000, false);
    assert.deepStrictEqual(r.held, []);
});
test('a gap between two reads drops the hold', async () => {
    const r = rig();
    await r.run(1000, false); await r.run(750, true); r.t += CK.GAP_MS + 100; await r.run(500, true); await r.run(500, false);
    assert.deepStrictEqual(r.held, []);
});
test('another app writing, a read a second: 2 s still counts, Datalog\'s 4 s never does', async () => {
    for (const step of [1000, 1200]) for (let off = 0; off < step; off += 100) for (const ms of [2000, 4000, 4600]) {
        const r = rig(), say = (t) => t >= 3000 + off && t < 3000 + off + ms;      // what the finger does
        for (r.t = 0; r.t < 12000; r.t += step) { r.key = say(r.t); await r.k.tick(); }
        if (ms > 3900) assert.deepStrictEqual(r.held, [], step + ' ' + off + ' ' + ms);
        else if (step === 1000) assert.deepStrictEqual(r.held, ['toggle'], step + ' ' + off + ' ' + ms);
    }
});
test('moving, no speed or the ignition off: not read, and a hold is dropped', async () => {
    for (const bad of [{ speed: 1 }, { speed: null }, { cond: 5 }, { cond: 3 }, { cond: null, awake: false }]) {
        const r = rig();
        await r.run(1000, false); await r.run(1500, true);
        const good = { speed: r.speed, cond: r.cond, awake: r.awake };
        Object.assign(r, bad);
        const n = r.reads;
        await r.run(1000, false);
        assert.strictEqual(r.reads, n, JSON.stringify(bad));
        Object.assign(r, good); await r.run(1000, false);
        assert.deepStrictEqual(r.held, [], JSON.stringify(bad));
    }
});
test('started while the key is already down: not a hold', async () => {
    const r = rig();
    await r.run(2000, true); await r.run(1000, false);
    assert.deepStrictEqual(r.held, []);
});
test('a body unit without the list is not asked again; not now is', async () => {
    const r = rig(); r.answer = [0x7F, 0x22, 0x31];
    await r.run(3000); assert.strictEqual(r.reads, 1);
    const q = rig(); q.answer = [0x7F, 0x22, 0x22];
    await q.run(3000); assert.ok(q.reads > 3);
});
test('the next mode', () => {
    assert.deepStrictEqual(['AUTO', 'OPEN', 'CLOSED', 'CAR'].map((m) => CK.nextMode('toggle', m)), ['OPEN', 'AUTO', 'OPEN', 'OPEN']);
    assert.deepStrictEqual(['AUTO', 'OPEN', 'CLOSED', 'CAR'].map((m) => CK.nextMode('openclose', m)), ['OPEN', 'CLOSED', 'OPEN', 'OPEN']);
});

(async () => {
    let failed = 0;
    for (const [name, fn] of tests) {
        try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack || e)); }
    }
    process.exit(failed ? 1 : 0);
})();
