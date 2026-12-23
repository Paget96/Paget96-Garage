// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// Datalog Engine page (T321, I245): every value the engine unit answers with its identifier, the value it makes and
// the bytes that came back, or why none came (no answer, busy, refused with its code, left out, out of range, not on
// this car); an OBD stand-in names its PID; the link chip; every text fits the screen.
const assert = require('assert');
const path = require('path');
const ROOT = path.join(__dirname, '..'), APP = path.join(ROOT, 'apps', 'p96_datalog');
const M = require(path.join(APP, 'maths'));
const D = require(path.join(APP, 'dme'));
const UI = require(path.join(ROOT, 'lib', 'ui'));
const { Model } = require(path.join(APP, 'model'));
const P = require(path.join(APP, 'pages'));
const { Recorder } = require(path.join(ROOT, 'kit', 'runtime', 'record'));

// parseMulti hands out each identifier's bytes as they came, also a no value code
const raws = {};
const got = M.parseMulti([0x62, 0x58, 0x0F, 0x58, 0x59, 0x27, 0xFF], D.DIDS, raws);
assert.deepStrictEqual(raws, { '580F': [0x58], '5927': [0xFF] });
assert.strictEqual(got['580F'], 0x58 * 0.75 - 48);
assert.ok(!('5927' in got), 'FF is the wastegate\'s no value code');

// note: bytes and value, or the reason
const r = new D.DmeReader({}, {});
r.note(['580F', '5927', '4A2D'], [0x62, 0x58, 0x0F, 0x58, 0x59, 0x27, 0xFF], got, raws);
let rows = r.details(), by = (id) => rows.filter((x) => x.id === id)[0];
assert.deepStrictEqual(by('580F').raw, [0x58]);
assert.strictEqual(by('580F').value, 18);
assert.strictEqual(by('580F').why, null);
assert.deepStrictEqual(by('5927').raw, [0xFF]);
assert.strictEqual(by('5927').value, null);
assert.strictEqual(by('5927').why, 'out of range');
assert.strictEqual(by('4A2D').why, 'left out');
assert.strictEqual(by('5891').why, 'reading', 'never asked');
r.note(['5891'], [0x7F, 0x22, 0x31], {}, {});
r.note(['5814'], [0x7F, 0x22, 0x21], {}, {});
r.note(['5896'], null, {}, {});
rows = r.details();
assert.strictEqual(by('5891').why, 'refused');
assert.strictEqual(by('5891').code, 0x31);
assert.strictEqual(by('5814').why, 'busy');
assert.strictEqual(by('5896').why, 'no answer');
// asked on its own three times while the unit answered, never given: not on this car
r.tries.torque = D.SINGLE_TRIES;
assert.strictEqual(r.details().filter((x) => x.id === '5891')[0].why, 'not on this car');
// one that once gave a value is never called not on this car
r.seen.pedal = true; r.tries.pedal = 9;
assert.strictEqual(r.details().filter((x) => x.id === '5814')[0].why, 'busy');
assert.strictEqual(rows.length, Object.keys(D.DIDS).length, 'every identifier, in order');

// single(): the OBD stand-in names its PID and keeps its own bytes
(async () => {
    // (T723, F268) a single read counts toward "not on this car" only when its own read was answered: a reply or a
    // refusal, never busy (7F 21, 7F 78) or no reply
    for (const [reply, answered] of [[[0x7F, 0x22, 0x31], true], [[0x7F, 0x22, 0x21], false], [[0x7F, 0x22, 0x78], false], [null, false], [[0x62, 0x58, 0x91], true]]) {
        const q = new D.DmeReader({ read: async () => reply }, {});
        await q.single('lambda');
        assert.strictEqual(q.singleAnswered, answered, 'answered for ' + JSON.stringify(reply));
    }
    const link = { read: async () => [0x7F, 0x22, 0x31], physical: async () => [0x41, 0x0B, 0x96] };
    const s = new D.DmeReader(link, {});
    const v = await s.single('manifold');
    assert.strictEqual(v, 1.5);
    const e = s.details().filter((x) => x.id === '4A2D')[0];
    assert.deepStrictEqual(e.raw, [0x96]);
    assert.strictEqual(e.via, 'OBD 0B');
    assert.strictEqual(e.value, 1.5);

    // F223: once its own identifier answered, a miss is no value for PIN_MS, never its OBD form; after that, the OBD form again
    let didUp = true, obdAsked = 0;
    const pinned = new D.DmeReader({ read: async () => (didUp ? [0x62, 0x4A, 0x2D, 0x0B, 0xB8] : [0x7F, 0x22, 0x31]),
        physical: async () => { obdAsked++; return [0x41, 0x0B, 0x96]; } }, {});
    const fromDid = await pinned.single('manifold');
    assert.ok(typeof fromDid === 'number' && fromDid !== 1.5, 'the identifier\'s own value');
    didUp = false;
    assert.strictEqual(await pinned.single('manifold'), null, 'a miss right after stays a miss');
    assert.strictEqual(obdAsked, 0, 'the OBD form is not even asked');
    pinned.didAt.manifold -= D.PIN_MS;
    assert.strictEqual(await pinned.single('manifold'), 1.5, 'long after: the OBD form stands in');
    assert.strictEqual(obdAsked, 1);
    console.log('ok   F223: a value whose identifier answered is not swapped to its OBD form on one miss');

    // the page: in the tabs once the unit gave a value or in the demo; every text fits
    const vals = { demo: 'off', units: 'metric' };
    const m = new Model({ settings: { get: (k) => vals[k], set: (k, x) => { vals[k] = x; } }, demo: () => false });
    m.has = () => false;
    assert.ok(P.tabsFor(m).indexOf('Engine') < 0, 'no engine unit: no page');
    const wide = Object.keys(D.DIDS).map((k, i) => ({ id: k, name: D.DIDS[k].name, raw: i % 3 ? [0xFF, 0xFF] : null, value: i % 3 === 1 ? 1234.5 : null,
        via: i === 4 ? 'OBD 70' : null, why: i % 3 === 1 ? null : i % 3 === 2 ? 'out of range' : 'refused', code: 0x31 }));
    m.engineView = () => ({ state: 'NO ANSWER', rows: wide });
    assert.ok(P.tabsFor(m).indexOf('Engine') >= 0, 'a value came: the page');
    const bad = [], all = [];
    ['metric', 'imperial'].forEach((u) => [[1920, 720], [1440, 540]].forEach(([W, H]) => {
        vals.units = u; m.ui.page = 'Engine';
        const cv = new Recorder(W, H), text = cv.text;
        cv.text = function (s, x, y, size, c, o) {
            const w = text.apply(this, arguments), a = o && o.align, x0 = a === 'center' ? x - w / 2 : a === 'right' ? x - w : x;
            all.push(String(s));
            if (x0 < -2 || x0 + w > W + 2) bad.push(u + ' ' + W + ': "' + s + '"');
            return w;
        };
        P.draw(cv, m, 1);
    }));
    assert.strictEqual(bad.length, 0, bad.join('\n'));
    const s2 = all.join(' ');
    ['NO ANSWER', 'refused, code 31', 'FF FF, no value', '(OBD 70)', '580F', 'Fuel rail'].forEach((x) => assert.ok(s2.indexOf(x) >= 0, 'drawn: ' + x));
    // every value at once, no button to page (his photo of 2026-12-23 showed 12 of the 13 and a More button)
    const page = (view) => { m.engineView = () => view; const cv = new Recorder(1920, 720), out = [], text = cv.text; cv.text = function (s) { out.push(String(s)); return text.apply(this, arguments); }; P.draw(cv, m, 1); return { s: out, keys: cv.targets.map((q) => q.key).join(' ') }; };
    const whole = page({ state: 'LIVE', rows: wide });
    Object.keys(D.DIDS).forEach((k) => assert.ok(whole.s.indexOf(k) >= 0, 'on the page: ' + k));
    assert.ok(!/dlengmore|dlengup/.test(whole.keys));
    // that photo: the bytes make the numbers it showed, and FFFF is the unit's no value code, which the engine being off explains
    const shown = { '4201': [[0x64, 0xC6], 100.8], '5896': [[0x20, 0x81], 559], '580F': [[0xA0], 72], '59D4': [[0x38, 0x9A], 66.5], '4A2D': [[0x32, 0x91], 1.011], '4AB0': [[0x6A, 0x10], 1.061], '5889': [[0xFF, 0xFF], null], '4AAB': [[0xFF, 0xFF], null] };
    const his = Object.keys(shown).map((k) => {
        const got = require('../apps/p96_datalog/maths').parseMulti([0x62, parseInt(k.slice(0, 2), 16), parseInt(k.slice(2), 16)].concat(shown[k][0]), { [k]: D.DIDS[k] })[k], v = shown[k][1];
        if (v !== null) assert.ok(Math.abs(got - v) < 0.06, k + ' ' + got);
        return { id: k, name: D.DIDS[k].name, raw: shown[k][0], value: v, why: v === null ? 'out of range' : null };
    });
    const still = page({ state: 'LIVE', rows: his, engineOff: true }).s, runs = page({ state: 'LIVE', rows: his, engineOff: false }).s;
    assert.strictEqual(still.filter((x) => x === 'FF FF, engine off').length, 2);
    assert.ok(still.some((x) => /^The engine is off/.test(x)) && !runs.some((x) => /engine off|engine is off/.test(x)));
    assert.strictEqual(runs.filter((x) => x === 'FF FF, no value').length, 2);
    // off only when certain: the car's state 7 (ignition on), or a fresh rpm of 0 while the car never said its state
    assert.strictEqual(P.engineOff(0, 100, 7), true);
    assert.strictEqual(P.engineOff(null, Infinity, 7), true);
    assert.strictEqual(P.engineOff(0, 100, null), true);
    assert.strictEqual(P.engineOff(0, 9000, null), false, 'an old rpm says nothing');
    assert.strictEqual(P.engineOff(800, 100, 7), false, 'it turns');
    assert.strictEqual(P.engineOff(0, 100, 10), false, 'ready to drive: a stop at a light, a hybrid');
    assert.strictEqual(P.engineOff(null, Infinity, null), false);
    // the link that never opens: NO LINK after a failed open or OPEN_MS pending, WAITING before (T758)
    assert.strictEqual(P.engineLinkState(0, 0, 50000), 'WAITING');
    assert.strictEqual(P.engineLinkState(0, 1000, 1000 + P.OPEN_MS - 1), 'WAITING');
    assert.strictEqual(P.engineLinkState(0, 1000, 1000 + P.OPEN_MS), 'NO LINK');
    assert.strictEqual(P.engineLinkState(900, 0, 1000), 'NO LINK');
    console.log('ok   Datalog Engine page: bytes, value or why none, OBD stand-in, link chip, fits (T321)');
    process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
