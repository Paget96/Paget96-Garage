// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';

// Exhaust's flap by Cancel hold (I505): Off reads nothing; with the ignition on, a hold sets the flap once, while
// the key is still down (a driver holds until something happens: 330i, 2026-12-23), on the road too; where Datalog's 4 s switch is on the
// same key only a hold of 1 to 3 s, on the release; a short press, a long gap or the ignition off set nothing, and the app
// says what it saw. One late or lost read loses nothing.
//   node tests/exhaust_cancel.test.js

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const TMP = process.env.P96_TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'excancel-'));     // not the keys of a test beside it
const WK = require('../lib/wheelkey');
/** Datalog's xDrive switch on (Cancel held 4 s) or off. */
const xdrive = (on) => WK.publish('p96_datalog', 'Datalog', on ? [{ key: WK.CANCEL, from: 4000 }] : []);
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
test('held: once, while the key is still down, however long it stays down', async () => {
    for (const ms of [2000, 4000, 4500, 8000]) {
        const r = rig();
        await r.run(1000, false); await r.run(1500, true);
        assert.deepStrictEqual(r.held, [], 'too early');
        await r.run(500, true);
        assert.deepStrictEqual(r.held, ['toggle'], 'not while it was held');
        await r.run(ms - 2000, true); await r.run(1000, false);
        assert.deepStrictEqual(r.held, ['toggle'], ms + ' ms: twice');
        assert.ok(/seen and done/.test(r.k.seen()));
        await r.run(2000, true);
        assert.deepStrictEqual(r.held, ['toggle', 'toggle'], 'the next hold');
    }
});
test('let go after a second and a quarter: on the release', async () => {
    const r = rig();
    await r.run(1000, false); await r.run(1250, true);
    assert.deepStrictEqual(r.held, []);
    await r.run(500, false);
    assert.deepStrictEqual(r.held, ['toggle']);
});
test('beside Datalog\'s switch: 2 s and let go, once, on the release', async () => {
    xdrive(true);
    const r = rig();
    await r.run(1000, false); await r.run(2000, true);
    assert.deepStrictEqual(r.held, [], 'before the release');
    await r.run(3000, false);
    assert.deepStrictEqual(r.held, ['toggle']);
    await r.run(2000, true); await r.run(1000, false);
    assert.deepStrictEqual(r.held, ['toggle', 'toggle']);
});
test('a short press does nothing, nor beside Datalog\'s switch a hold as long as Datalog\'s', async () => {
    xdrive(true);
    for (const ms of [250, 500, 750, 4000, 4500, 8000]) {
        const r = rig();
        await r.run(1000, false); await r.run(ms, true); await r.run(1000, false);
        assert.deepStrictEqual(r.held, [], ms + ' ms');
        assert.ok((ms < 1000 ? /let go too soon/ : /held over 3 s/).test(r.k.seen()), ms + ' ms: ' + r.k.seen());
    }
    xdrive(false);
    const q = rig();
    await q.run(1000, false); await q.run(750, true); await q.run(1000, false);
    assert.deepStrictEqual(q.held, []);
});
test('a missed or late read inside a hold, or just before it, loses nothing', async () => {
    for (const lost of [null, undefined]) {
        const r = rig();
        await r.run(1000, false); r.answer = null; await r.run(500); r.answer = undefined;
        await r.run(500, true);
        r.k.o.read = () => Promise.resolve(lost); await r.run(250); r.t += 1500;
        r.k.o.read = () => Promise.resolve(reply(r.key));
        await r.run(500, true);
        assert.deepStrictEqual(r.held, ['toggle']);
    }
});
test('beside Datalog\'s switch, a missed read inside a long hold: the rest of it does not count as a new one', async () => {
    xdrive(true);
    const r = rig();
    await r.run(1000, false); await r.run(2000, true);
    r.answer = null; await r.run(250); r.answer = undefined;
    await r.run(2000, true); await r.run(1000, false);
    assert.deepStrictEqual(r.held, []);
});
test('a gap between two reads drops the hold', async () => {
    const r = rig();
    await r.run(1000, false); await r.run(750, true); r.t += CK.GAP_MS + 100; await r.run(500, true); await r.run(250, true);
    assert.deepStrictEqual(r.held, []);
    assert.ok(/answered too late/.test(r.k.seen()), r.k.seen());
    await r.run(3000, true); await r.run(500, false);
    assert.deepStrictEqual(r.held, [], 'the rest of a dropped hold');
    xdrive(false);
});
test('another app writing, a read a second: 2 s still counts, Datalog\'s 4 s never does', async () => {
    xdrive(true);
    for (const step of [1000, 1200]) for (let off = 0; off < step; off += 100) for (const ms of [2000, 4000, 4600]) {
        const r = rig(), say = (t) => t >= 3000 + off && t < 3000 + off + ms;      // what the finger does
        for (r.t = 0; r.t < 12000; r.t += step) { r.key = say(r.t); await r.k.tick(); }
        if (ms > 3900) assert.deepStrictEqual(r.held, [], step + ' ' + off + ' ' + ms);
        else if (step === 1000) assert.deepStrictEqual(r.held, ['toggle'], step + ' ' + off + ' ' + ms);
    }
});
test('on the road, and with no speed known yet after a start: one hold, one change', async () => {
    for (const speed of [1, 60, 180, null]) for (const ms of [2500, 8000]) {
        const r = rig(); r.speed = speed;
        await r.run(1500, false); await r.run(ms, true); await r.run(1000, false);
        assert.deepStrictEqual(r.held, ['toggle'], speed + ' km/h, ' + ms + ' ms');
        await r.run(750, true); await r.run(1000, false);
        assert.strictEqual(r.held.length, 1, 'a short press on the road');
        assert.ok(!/moves|speed is not known/.test(r.k.seen()), r.k.seen());
    }
    const a = rig(), b = rig(); b.speed = 60;
    await a.run(6000, false); await b.run(6000, false);
    assert.ok(b.reads <= a.reads * 0.7 && b.reads >= 7, 'asked less often on the road: ' + a.reads + ' ' + b.reads);
});
test('driving off or stopping inside a hold does not drop it', async () => {
    for (const s of [[0, 20], [20, 0]]) {
        const r = rig(); r.speed = s[0];
        await r.run(1500, false); await r.run(1000, true); r.speed = s[1]; await r.run(1500, true); await r.run(1000, false);
        assert.deepStrictEqual(r.held, ['toggle']);
    }
});
test('on the road Datalog\'s xDrive switch does not act, so the flap does not wait for the release', async () => {
    xdrive(true);
    const r = rig(); r.speed = 80;
    await r.run(1500, false); await r.run(2500, true);
    assert.deepStrictEqual(r.held, ['toggle']);
    await r.run(4000, true); await r.run(1000, false);
    assert.strictEqual(r.held.length, 1);
});
test('a night asleep, no answers, then on again: the next hold counts, without anything opened', async () => {
    const r = rig(); r.speed = 50;
    await r.run(1500, false); await r.run(2500, true); await r.run(500, false);
    r.cond = 1; r.awake = false; r.answer = null; await r.run(5000); r.t += 9 * 3600000;
    const n = r.reads; await r.run(1000); assert.strictEqual(r.reads, n, 'read while parked');
    r.cond = 10; r.awake = true; r.speed = null; await r.run(1500); r.answer = undefined; r.speed = 30;
    await r.run(1500, false); await r.run(2500, true);
    assert.deepStrictEqual(r.held, ['toggle', 'toggle']);
});
test('picking and trying a key is for a standing car, also here', async () => {
    const r = rig(); r.speed = 50; let fed = 0;
    r.k.watch({ feed() { fed++; } });
    await r.run(2000, true);
    assert.strictEqual(fed, 0); assert.strictEqual(r.k.ready(), false);
    r.speed = 0; await r.run(1000); assert.ok(fed > 0);
    r.k.watch(null); r.speed = 50; assert.ok(r.k.ready());
});
// (the HUD's hold writes nothing to the car)
test('every hold but the flap\'s and the HUD\'s stays for a standing car', () => {
    const own = (f) => fs.readFileSync(path.join(__dirname, '..', 'apps', f), 'utf8');
    ['p96_standby/wheelbutton.js', 'p96_lights/main.js', 'p96_health/main.js', 'p96_video/main.js'].forEach((f) => {
        assert.ok(/WK\.Hold\(/.test(own(f)), f); assert.ok(!/moving: true/.test(own(f)), f + ' holds on the road');
    });
});
test('the ignition off: not read, and a hold is dropped', async () => {
    for (const bad of [{ cond: 5 }, { cond: 3 }, { cond: null, awake: false }]) {
        const r = rig();
        await r.run(1000, false); await r.run(1500, true);
        const good = { speed: r.speed, cond: r.cond, awake: r.awake };
        Object.assign(r, bad);
        const n = r.reads;
        await r.run(1000, false);
        assert.strictEqual(r.reads, n, JSON.stringify(bad));
        Object.assign(r, good); await r.run(1000, false);
        assert.deepStrictEqual(r.held, [], JSON.stringify(bad));
        assert.ok(/the car moved or its ignition went off/.test(r.k.seen()), r.k.seen());
    }
});
test('started while the key is already down: not a hold', async () => {
    const r = rig();
    await r.run(2000, true); await r.run(1000, false);
    assert.deepStrictEqual(r.held, []);
    assert.ok(/down already/.test(r.k.seen()), r.k.seen());
});
test('a body unit without the list is not asked again; not now is', async () => {
    const r = rig(); r.answer = [0x7F, 0x22, 0x31];
    await r.run(4000); assert.strictEqual(r.reads, WK.REFUSALS); assert.ok(/does not list/.test(r.k.seen()));
    // one refusal may be another app's: it names no identifier
    const o = rig(); o.answer = [0x7F, 0x22, 0x31]; await o.run(250); o.answer = undefined;
    await o.run(1000, false); await o.run(2000, true); assert.deepStrictEqual(o.held, ['toggle']);
    const q = rig(); q.answer = [0x7F, 0x22, 0x22];
    await q.run(3000); assert.ok(q.reads > 3);
});
test('what it sees now, and the lines of a report', async () => {
    const r = rig();
    r.cond = 5; assert.ok(/ignition is off/.test(r.k.seen())); r.cond = 10;
    await r.run(1000, false); assert.ok(/no press of this key/.test(r.k.seen()));
    await r.run(500, true); assert.ok(/keep holding/.test(r.k.seen()));
    await r.run(1500, true);
    const L = r.k.lines();
    assert.ok(/^Wheel key 6 \(00 to 01\): ready, reads \d+ ok 0 missed 0 refused/.test(L[0]), L[0]);
    assert.ok(/^Holds: 1\.5 s did \d s ago$/.test(L[1]), L[1]);
    assert.strictEqual(L[2], 'Key list: 00 00 00 00 00 01 00 00'); assert.strictEqual(L[3], 'Keys changed: 6: 00/01');
    r.answer = null; await r.run(3000, false); assert.ok(/does not answer/.test(r.k.seen()));
});
test('the key goes before the values that wait for the engine unit', async () => {
    const { ExLink } = require(path.join(APP, 'exlink')), { ReadOnlyDiag } = require('../kit/runtime/readonly-diag');
    const order = [], real = ReadOnlyDiag.prototype.queue;
    ReadOnlyDiag.prototype.queue = function (fn, target) { return real.call(this, () => new Promise((go) => setTimeout(() => { order.push(target); go(null); }, 5)), target); };
    try {
        const l = new ExLink({ call() {}, on() {}, proxy() {} }, { info() {}, warn() {}, error() {} });
        l.setShown(true);
        await Promise.all([l.value(1), l.value(2), l.value(3), l.readKey()]);
        assert.deepStrictEqual(order, [0x12, 0x40, 0x12, 0x12]);
    } finally { ReadOnlyDiag.prototype.queue = real; }
});
test('the next mode', () => {
    assert.deepStrictEqual(['AUTO', 'OPEN', 'CLOSED', 'CAR'].map((m) => CK.nextMode('toggle', m)), ['OPEN', 'AUTO', 'OPEN', 'OPEN']);
    assert.deepStrictEqual(['AUTO', 'OPEN', 'CLOSED', 'CAR'].map((m) => CK.nextMode('openclose', m)), ['OPEN', 'CLOSED', 'OPEN', 'OPEN']);
});

(async () => {
    let failed = 0;
    for (const [name, fn] of tests) {
        xdrive(false);
        try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack || e)); }
    }
    fs.readdirSync(TMP).forEach((f) => fs.unlinkSync(path.join(TMP, f))); fs.rmdirSync(TMP);
    process.exit(failed ? 1 : 0);
})();
