// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
process.env.GARAGE_MENU = 'off';
// The volume level on our full screen pages (lib/sound.js Volume, T495): it listens only, never sets a volume (F258), and shows
// a level only from the 0 to 100 property. Plain node, Node 8 compatible: node tests/volume.test.js
const assert = require('assert');
const path = require('path');
const { Volume, mainSinkOf, VOLUME_SIGNALS: SIGNALS } = require(path.join(__dirname, '..', 'lib', 'sound'));
const UI = require(path.join(__dirname, '..', 'lib', 'ui'));
const { Recorder } = require(path.join(__dirname, '..', 'kit', 'runtime', 'record'));

const tests = [];
function test(name, fn) { tests.push([name, fn]); }

function car(sinks) {
    const subs = {}, calls = [], logs = [];
    const signals = {
        proxy: async (iface, inst) => ({ iface, inst }),
        call: async (p, method) => {
            calls.push(method);
            if (/^set|[Vv]olume$|connect/.test(method)) throw new Error('not read only: ' + method);
            if (method === 'getListMainSinks') return { listMainSinks: sinks || [{ sinkID: 1024, name: 'MainSink' }, { sinkID: 7, name: 'Phone' }] };
            return {};
        },
        on: async (p, name, fn) => { subs[name] = fn; },
    };
    return { signals, subs, calls, logs, log: { info: (s) => logs.push(s) } };
}

test('the cabin sink is the one named MainSink, else 1', () => {
    assert.strictEqual(mainSinkOf({ l: [{ sinkID: 3, name: 'Rear' }, { sinkID: 1024, name: 'MainSink' }] }), 1024);
    assert.strictEqual(mainSinkOf([{ sinkID: 3, name: 'Rear' }]), 1);
    assert.strictEqual(mainSinkOf(null), 1);
});

test('a level only from property 44 in 0 to 100, for 2 s; muted from the mute state; read only', async () => {
    const c = car();
    let now = 0;
    const v = new Volume({ signals: c.signals, log: c.log, clock: () => now });
    assert.strictEqual(await v.start(), true);
    await new Promise((r) => setImmediate(r));
    assert.strictEqual(v.sink, 1024);
    assert.deepStrictEqual(Object.keys(c.subs).sort(), ['mainSinkSoundPropertyChanged', 'sinkMuteStateChanged', 'volumeChanged']);
    assert.strictEqual(v.shown(), null);
    c.subs.mainSinkSoundPropertyChanged({ sinkID: 1024, soundProperty: { type: 44, value: 23 } });
    assert.deepStrictEqual(v.shown(), { level: 23, part: null, muted: false });
    now = 1999; assert.ok(v.shown());
    now = 2000; assert.strictEqual(v.shown(), null, 'gone after 2 s');
    c.subs.mainSinkSoundPropertyChanged({ sinkID: 7, soundProperty: { type: 44, value: 80 } });
    assert.strictEqual(v.shown(), null, 'another sink: not ours');
    c.subs.mainSinkSoundPropertyChanged({ sinkID: 1024, soundProperty: { type: 3, value: 5 } });
    c.subs.mainSinkSoundPropertyChanged({ sinkID: 1024, soundProperty: { type: 44, value: 140 } });
    assert.strictEqual(v.shown(), null, 'another property or out of range: nothing');
    c.subs.sinkMuteStateChanged({ sinkID: 1024, muteState: 'MS_MUTED' });
    assert.deepStrictEqual(v.shown(), { level: 23, part: null, muted: true });
    c.subs.sinkMuteStateChanged({ sinkID: 1024, muteState: 2 });
    assert.strictEqual(v.shown().muted, false);
    for (let i = 0; i < 10; i++) c.subs.volumeChanged({ sinkID: 1024, volume: 50 + i });
    assert.strictEqual(c.logs.filter((s) => /raw volumeChanged/.test(s)).length, 6, 'raw values only logged, six');
    assert.deepStrictEqual(c.calls, ['getListMainSinks']);
});

test('no 0 to 100 from the car: a turn shows as a bar without a number, until the number comes (F589)', async () => {
    const c = car([{ sinkID: 1, name: 'MainSink', volume: 20 }]);
    let now = 0;
    const v = new Volume({ signals: c.signals, log: c.log, clock: () => now });
    await v.start(); await new Promise((r) => setImmediate(r));
    const turn = (n, id) => c.subs.volumeChanged({ sinkID: id || 1, volume: n });
    turn(20); assert.strictEqual(v.shown(), null, 'the same as at the start: no turn');
    turn(40, 7); assert.strictEqual(v.shown(), null, 'another sink');
    turn(31); assert.deepStrictEqual(v.shown(), { level: null, part: 0.5, muted: false });
    turn(80); assert.strictEqual(v.shown().part, 1, 'a higher top is learned');
    turn(40); assert.strictEqual(v.shown().part, 0.5);
    c.subs.mainSinkSoundPropertyChanged({ sinkID: 1, soundProperty: { type: 44, value: 33 } });
    turn(41); assert.deepStrictEqual(v.shown(), { level: 33, part: null, muted: false });
});

test('the audio manager comes up after the app: asked again until it is there (F589)', async () => {
    const c = car([{ sinkID: 1, name: 'MainSink', volume: 20 }]), proxy = c.signals.proxy, call = c.signals.call;
    let no = 2, noList = 1;
    c.signals.proxy = (i, n) => (no-- > 0 ? Promise.reject(new Error('not up')) : proxy(i, n));
    c.signals.call = (p, m) => (noList-- > 0 ? Promise.reject(new Error('timeout')) : call(p, m));
    const v = new Volume({ signals: c.signals, log: c.log, waitMs: 5 });
    assert.strictEqual(await v.start(), false);
    const keep = setInterval(() => {}, 5), t0 = Date.now();
    while (v.rawNow === null && Date.now() - t0 < 2000) await new Promise((r) => setTimeout(r, 5));
    clearInterval(keep);
    assert.ok(v.on); assert.strictEqual(v.rawNow, 20);
    c.subs.volumeChanged({ sinkID: 1, volume: 31 });
    assert.strictEqual(v.shown().part, 0.5);
});

test('the report says whether an app hears the volume', async () => {
    const fs = require('fs'), dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'p96-vol-')), { volumeLine } = require(path.join(__dirname, '..', 'lib', 'sound'));
    assert.strictEqual(volumeLine(dir), 'no app listens');
    const c = car([{ sinkID: 1, name: 'MainSink', volume: 20 }]), v = new Volume({ signals: c.signals, log: c.log, id: 'p96_datalog', tmp: dir });
    await v.start(); await new Promise((r) => setImmediate(r));
    assert.strictEqual(volumeLine(dir), 'datalog listens, nothing heard');
    c.subs.volumeChanged({ sinkID: 1, volume: 31 });
    assert.strictEqual(volumeLine(dir), 'datalog heard raw 50 %');
    c.subs.mainSinkSoundPropertyChanged({ sinkID: 1, soundProperty: { type: 44, value: 33 } });
    assert.strictEqual(volumeLine(dir), 'datalog heard level 33');
});

test('no kit or no audio manager: nothing, no throw', async () => {
    assert.strictEqual(await new Volume({ signals: {} }).start(), false);
    const v = new Volume({ signals: { proxy: () => Promise.reject(new Error('no')), on: () => {} } });
    assert.strictEqual(await v.start(), false);
    assert.strictEqual(v.shown(), null);
});

test('the declaration has no method that sets anything', () => {
    Object.keys(SIGNALS).forEach((k) => (SIGNALS[k]._methods || []).forEach((m) => assert.ok(!/^set|connect|[Vv]olume/.test(m), m)));
});

test('the pill shows the level, or Muted', () => {
    const draw = (s) => {
        const rec = new Recorder(1600, 520), texts = [], t0 = rec.text.bind(rec);
        rec.text = (str, x, y, z, col, o) => { texts.push(String(str)); return t0(str, x, y, z, col, o); };
        for (let i = 0; i < 40; i++) UI.volumePill(rec, s);
        return texts;
    };
    const e = Date.now() + 250; while (Date.now() < e) { /* the fade in */ }
    assert.ok(draw({ level: 37, muted: false }).indexOf('37') >= 0);
    assert.ok(draw({ level: 37, muted: true }).indexOf('Muted') >= 0);
    assert.deepStrictEqual(draw({ level: null, part: 0.5, muted: false }), [], 'a bar, no number');
});

test('the app in front shows the level another app heard, only while it lies over the car\'s page', async () => {
    const fs = require('fs'), dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'p96-vol-')), was = process.env.P96_TMP;
    process.env.P96_TMP = dir;
    try {
        const c = car(), v = new Volume({ signals: c.signals, log: c.log, id: 'p96_datalog' });
        await v.start(); await new Promise((r) => setImmediate(r));
        const say = (n) => c.subs.mainSinkSoundPropertyChanged({ sinkID: 1024, soundProperty: { type: 44, value: n } });
        let now = 1e6;
        const page = () => {
            const rec = new Recorder(1600, 520), texts = [], t0 = rec.text.bind(rec);
            rec.text = (str, x, y, z, col, o) => { texts.push(String(str)); return t0(str, x, y, z, col, o); };
            now += 100; UI.frameDrawn(rec, 'x', now); return texts;
        };
        const settle = async () => { page(); await new Promise((r) => setTimeout(r, 250)); return page(); };
        UI.look.disp = { gpu: { ready: true, mode: 'layer' } };
        say(11);
        assert.deepStrictEqual(await settle(), [], 'a level from before this page: nothing');
        c.subs.volumeChanged({ sinkID: 1024, volume: 9 });
        say(42);
        assert.ok((await settle()).indexOf('42') >= 0, 'the level');
        now += 2100;
        await settle();
        assert.deepStrictEqual(page(), [], 'gone after 2 s');
        UI.look.disp = { gpu: { ready: true, mode: 'full' } };
        say(43);
        assert.deepStrictEqual(await settle(), [], 'inside the car\'s page the car shows its own');
    } finally { UI.look.disp = null; if (was === undefined) delete process.env.P96_TMP; else process.env.P96_TMP = was; }
});

test('only the apps that use the audio manager anyway ask for the level', () => {
    const apps = path.join(__dirname, '..', 'apps'), want = SIGNALS['org.genivi.am.commandinterface.CommandControl'];
    const has = require('fs').readdirSync(apps).filter((a) => {
        let d = null;
        try { d = (JSON.parse(require('fs').readFileSync(path.join(apps, a, 'app.json'), 'utf8')).signals || {})['org.genivi.am.commandinterface.CommandControl']; } catch (e) { return false; }
        if (!d) return false;
        if (a === 'p96_activesound') { assert.ok(!d._broadcasts, a); return false; }     // only its own sound's way to the speakers, no level
        want._broadcasts.forEach((b) => assert.ok(d._broadcasts.indexOf(b) >= 0, a + ': ' + b));
        assert.ok(d._optional && d._methods.indexOf('getListMainSinks') >= 0, a);
        return true;
    });
    assert.deepStrictEqual(has.sort(), ['p96_datalog', 'p96_video']);
});

(async () => {
    let bad = 0;
    for (const t of tests) {
        try { await t[1](); console.log('ok   ' + t[0]); } catch (e) { bad++; console.log('FAIL ' + t[0] + ': ' + (e && e.stack || e)); }
    }
    console.log(tests.length + ' tests, ' + bad + ' failed');
    if (bad) process.exitCode = 1;
})();
