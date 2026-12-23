// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Active Sound's way to the speakers (apps/p96_activesound/route.js) against a stand-in audio manager: nothing asked
 * while off, joined over the music while wanted, only our own join closed, what speaks is seen, another app's chime
 * waited for, a join a crash left closed at the next start, no volume touched. Plain node, Node 8 compatible:
 *
 *   node tests/p96_activesound_route.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Route, AM } = require('../apps/p96_activesound/route');
const { isPrompt } = require('../apps/p96_activesound/model');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, what) => { for (let k = 0; k < 400; k++) { if (fn()) return; await sleep(10); } throw new Error('never: ' + what); };
/** The audio manager: the radio plays, ours comes beside it. */
function car(o) {
    o = o || {};
    const c = { calls: [], joins: [{ mainConnectionID: 5, sourceID: 10, sinkID: 1024, connectionState: 2 }], next: 40, said: [], answer: null };
    c.signals = {
        proxy: (i, inst) => (o.none ? Promise.reject(new Error(o.none)) : Promise.resolve({ i: i, inst: inst })),
        call: (p, m, a) => {
            assert.strictEqual(p.i, AM); assert.strictEqual(p.inst, '1');
            c.calls.push([m, a]);
            if (m === 'getListMainConnections') return Promise.resolve({ listConnections: c.joins.map((j) => Object.assign({}, j)) });
            if (m === 'getListMainSources') return o.noNames ? Promise.reject(new Error('timeout')) : Promise.resolve([{ sourceID: 10, name: 'FM' }, { sourceID: 60, name: 'NavigationGuidance' }, { sourceID: 1048, name: 'OAPGenericOverlay' }]);
            if (m === 'connect') {
                if (c.answer) { const q = c.answer(); if (q) return Promise.resolve(q); }
                const j = { mainConnectionID: c.next++, sourceID: a.sourceID, sinkID: a.sinkID, connectionState: 1 };
                c.joins.push(j); setTimeout(() => { if (!o.slow) j.connectionState = 2; }, 20);
                return Promise.resolve({ amError: 0, mainConnectionID: j.mainConnectionID });
            }
            if (m === 'disconnect') { const n = c.joins.length; c.joins = c.joins.filter((j) => j.mainConnectionID !== a.mainConnectionID); return Promise.resolve(c.joins.length < n ? 0 : 8); }
            throw new Error('not allowed: ' + m);
        },
    };
    c.did = (m) => c.calls.filter((x) => x[0] === m).map((x) => x[1]);
    return c;
}
function rig(c, more) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p96as-')), r = { dir: dir, taken: 0, note: path.join(dir, 'route-open.json'), on: false, want: false };
    if (more && more.left) fs.writeFileSync(r.note, JSON.stringify({ id: more.left }));
    r.route = new Route(Object.assign({ signals: c.signals, log: { info: (t) => c.said.push(t), warn: (t) => c.said.push(t) }, dir: dir, isPrompt: isPrompt, onTaken: () => { r.taken++; }, findMs: 20, lookMs: 20, againMs: 80 }, more || {}));
    r.timer = setInterval(() => { r.route.watch(r.on); r.route.want(r.want); }, 10);
    r.set = (on, want) => { r.on = on; r.want = want === undefined ? on : want; r.route.watch(r.on); r.route.want(r.want); };
    r.end = () => { clearInterval(r.timer); r.route.stop(); try { fs.unlinkSync(r.note); } catch (e) { /* gone */ } fs.rmdirSync(dir); };
    return r;
}
const tests = [], test = (n, f) => tests.push([n, f]);
const left = (r) => until(() => r.route.id === null && !r.route.working && r.route.state === 'idle', 'left');

test('off: the audio manager is not even asked; on: 1048 to the front speakers; off again: only ours closed', async () => {
    const c = car(), r = rig(c);
    await sleep(60); assert.deepStrictEqual(c.calls, []);
    r.set(true); await until(() => r.route.state === 'joined', 'joined');
    assert.deepStrictEqual(c.did('connect'), [{ sourceID: 1048, sinkID: 1024 }]);
    assert.strictEqual(JSON.parse(fs.readFileSync(r.note, 'utf8')).id, 40);
    r.set(false); await left(r);
    assert.deepStrictEqual(c.did('disconnect'), [{ mainConnectionID: 40 }]);
    assert.deepStrictEqual(c.joins.map((j) => j.mainConnectionID), [5]);
    assert.ok(!fs.existsSync(r.note));
    const n = c.calls.length; await sleep(80); assert.strictEqual(c.calls.length, n, 'quiet when off');
    r.end();
});
test('a spoken direction is seen, also while our join is given up; the radio is not one', async () => {
    const c = car(), r = rig(c);
    r.set(true); await until(() => r.route.state === 'joined', 'joined');
    assert.strictEqual(r.route.prompt(), null);
    c.joins.push({ mainConnectionID: 90, sourceID: 60, sinkID: 1024, connectionState: 1 });
    await until(() => r.route.prompt() === 'NavigationGuidance', 'prompt seen');
    r.set(true, false); await left(r);
    assert.strictEqual(r.route.prompt(), 'NavigationGuidance', 'still looked at');
    // wanted while it still speaks: not joined over it
    r.set(true, true); await sleep(80); assert.strictEqual(c.did('connect').length, 1);
    c.joins = c.joins.filter((j) => j.sourceID !== 60);
    await until(() => r.route.state === 'joined', 'joined again');
    assert.ok(c.said.some((t) => /also plays: 60 NavigationGuidance \(quiet for it\)/.test(t)) && c.said.some((t) => /sources .*10 FM/.test(t)));
    r.end();
});
test('the car ends our join: told once, closed, joined again while wanted', async () => {
    const c = car(), r = rig(c);
    r.set(true); await until(() => r.route.state === 'joined', 'joined');
    c.joins.filter((j) => j.sourceID === 1048)[0].connectionState = 4;
    await until(() => r.taken === 1, 'taken');
    await until(() => r.route.state === 'joined' && r.route.id === 41, 'again');
    assert.strictEqual(r.taken, 1); r.end();
});
test('another app\'s chime has the source: waited for, never taken for ours', async () => {
    const c = car(), r = rig(c); let k = 0;
    c.answer = () => (k++ < 3 ? { amError: 'E_ALREADY_EXISTS', mainConnectionID: 77 } : null);
    r.set(true); await until(() => r.route.state === 'joined', 'joined');
    assert.strictEqual(r.route.id, 40); assert.ok(!c.did('disconnect').some((a) => a.mainConnectionID === 77)); r.end();
});
test('a join a crash left is closed at the start with the sound off; somebody else\'s with that number is not', async () => {
    for (const ours of [true, false]) {
        const c = car(); c.joins.push({ mainConnectionID: 33, sourceID: ours ? 1048 : 12, sinkID: 1024, connectionState: 2 });
        const r = rig(c, { left: 33 });
        await until(() => r.route.state === 'idle' && !fs.existsSync(r.note), 'looked');
        assert.deepStrictEqual(c.did('disconnect'), ours ? [{ mainConnectionID: 33 }] : []); r.end();
    }
});
test('a refusal in words, tried again later; a join that never comes up is closed', async () => {
    const c = car(), r = rig(c);
    c.answer = () => ({ amError: 'E_NOT_POSSIBLE' });
    r.set(true); await until(() => r.route.state === 'refused', 'refused');
    assert.ok(/error 7/.test(r.route.why)); c.answer = null;
    await until(() => r.route.state === 'joined', 'joined later'); assert.strictEqual(r.route.why, null); r.end();
    const d = car({ slow: true }), q = rig(d, { joinMs: 150 });
    q.set(true); await until(() => q.route.state === 'refused', 'refused'); assert.deepStrictEqual(d.joins.map((j) => j.mainConnectionID), [5]); q.end();
});
test('no audio manager: off here; no list of names: it still plays; the end of the app closes the join', async () => {
    const c = car({ none: 'no SOME/IP config' }), r = rig(c);
    r.set(true); await until(() => r.route.state === 'off here', 'off here'); r.end();
    const d = car({ noNames: true }), q = rig(d);
    q.set(true); await until(() => q.route.state === 'joined', 'joined'); assert.strictEqual(q.route.prompt(), null);
    q.end(); assert.deepStrictEqual(d.did('disconnect'), [{ mainConnectionID: 40 }]);
});
(async () => {
    let failed = 0;
    for (const [name, fn] of tests) { try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack || e)); } }
    console.log(tests.length + ' tests, ' + failed + ' failed');
    process.exit(failed ? 1 : 0);
})();
