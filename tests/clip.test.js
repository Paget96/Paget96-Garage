// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';

// lib/clip.js (T58, I48): the last minute in a fixed ring that wraps, nothing allocated per sample, nothing kept
// while off, a hard event saves the minute (with the seconds after it), at most KEEP clips; Datalog's Clips page.
//   node tests/clip.test.js

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Clip = require(path.join(__dirname, '..', 'lib', 'clip'));

let failed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('the ring wraps: the newest minute, oldest first', () => {
    const r = new Clip.Ring(['speed'], 10, 2);          // 20 slots
    assert.strictEqual(r.cap, 20);
    for (let i = 0; i < 35; i++) r.push(i * 100, { speed: i });
    assert.strictEqual(r.n, 20);
    const s = r.snapshot();
    assert.strictEqual(s.t.length, 20);
    assert.strictEqual(s.ch.speed[0], 15, 'the oldest kept');
    assert.strictEqual(s.ch.speed[19], 34, 'the newest');
    assert.strictEqual(s.start, 1500);
    assert.strictEqual(s.t[19], 1900);
    for (let i = 1; i < 20; i++) assert.strictEqual(s.ch.speed[i], s.ch.speed[i - 1] + 1, 'in order across the wrap');
});

test('at most hz samples a second; a missing value is null in the clip', () => {
    const r = new Clip.Ring(['speed', 'boost'], 10, 1);
    assert.strictEqual(r.push(0, { speed: 1 }), true);
    assert.strictEqual(r.push(50, { speed: 2 }), false, 'a 20 Hz sample in between is skipped');
    assert.strictEqual(r.push(100, { speed: 3, boost: NaN }), true);
    const s = r.snapshot();
    assert.deepStrictEqual(s.ch.speed, [1, 3]);
    assert.deepStrictEqual(s.ch.boost, [null, null]);
});

test('nothing allocated per sample: the same arrays, written in place', () => {
    const r = new Clip.Ring(null, 10, 60);
    const t = r.t, ch = r.ch, c0 = r.ch[0];
    const v = { speed: 50, rpm: 3000, gLong: 0.1, gLat: 0.2, boost: 1.1 };
    for (let i = 0; i < 5000; i++) { v.speed = i % 200; r.push(i * 100, v); }
    assert.strictEqual(r.t, t); assert.strictEqual(r.ch, ch); assert.strictEqual(r.ch[0], c0);
    assert.ok(r.t instanceof Float64Array && r.ch.every((a) => a instanceof Float32Array && a.length === 600));
    assert.deepStrictEqual(Object.keys(r).sort(), ['cap', 'ch', 'head', 'hz', 'lastT', 'n', 'names', 'stepMs', 't'], 'no fields added');
    // the heap does not grow with the samples (garbage would show over a million pushes)
    if (global.gc) global.gc();
    const h0 = process.memoryUsage().heapUsed;
    for (let i = 0; i < 1000000; i++) { v.speed = i % 200; r.push(600000 + i * 100, v); }
    const grew = process.memoryUsage().heapUsed - h0;
    assert.ok(grew < 4 * 1024 * 1024, 'heap grew ' + grew + ' bytes');
});

test('nothing recorded while off; switching off drops what was kept', () => {
    let on = false;
    const rec = new Clip.Recorder({ on: () => on, postMs: 1000 });
    for (let i = 0; i < 100; i++) rec.feed(i * 100, { speed: 80, gLong: -1.2 });
    assert.strictEqual(rec.ring.n, 0, 'off: nothing kept');
    assert.strictEqual(rec.pending, null, 'off: no event');
    assert.strictEqual(rec.store.clips.length, 0);
    assert.strictEqual(rec.event(10000, 'fault'), false, 'off: an outside event saves nothing');
    on = true;
    for (let i = 0; i < 50; i++) rec.feed(20000 + i * 100, { speed: 80, gLong: 0 });
    assert.strictEqual(rec.ring.n, 50);
    on = false;
    rec.feed(30000, { speed: 80 });
    assert.strictEqual(rec.ring.n, 0, 'switched off: cleared');
});

test('a hard brake saves the last minute with the seconds after it, once', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-'));
    const file = path.join(dir, 'clips.json');
    const store = new Clip.Store({ file });
    const rec = new Clip.Recorder({ store, on: () => true });
    let t = 0;
    const drive = (secs, v) => { for (let i = 0; i < secs * 20; i++) { t += 50; rec.feed(t, v); } };
    drive(70, { speed: 120, rpm: 3000, gLong: 0.05, gLat: 0.1, boost: 0.8 });
    assert.strictEqual(store.clips.length, 0, 'normal driving saves nothing');
    drive(1, { speed: 100, rpm: 2500, gLong: -0.95, gLat: 0 });
    assert.ok(rec.pending && rec.pending.reason === 'hard brake');
    drive(6, { speed: 0, rpm: 800, gLong: 0, gLat: 0 });
    assert.strictEqual(store.clips.length, 1, 'one clip for one stop');
    const c = store.clips[0];
    assert.strictEqual(c.reason, 'hard brake');
    assert.ok(Math.abs(Clip.length(c) - 59.9) < 0.2, 'a minute: ' + Clip.length(c));
    assert.ok((c.at - c.start) / 1000 > 50, 'the event near the end, the seconds after it kept');
    assert.strictEqual(c.peaks.speed, 120);
    assert.ok(Math.abs(c.peaks.brake - 0.95) < 1e-3);
    assert.strictEqual(Clip.at(c, 'speed', 0), 120);
    assert.strictEqual(Clip.at(c, 'speed', Clip.length(c)), 0);
    const again = new Clip.Store({ file });
    assert.strictEqual(again.clips.length, 1, 'kept in the file');
});

test('a large g; the cool-down; at most KEEP clips', () => {
    const store = new Clip.Store({ keep: 3 });
    const rec = new Clip.Recorder({ store, on: () => true, postMs: 0 });
    let t = 0;
    for (let k = 0; k < 6; k++) {
        for (let i = 0; i < 20; i++) { t += 50; rec.feed(t, { speed: 60, gLat: 1.1, gLong: 0.2 }); }
        t += 40000;
    }
    assert.strictEqual(store.clips.length, 3);
    assert.ok(store.clips.every((c) => c.reason === 'high g'));
    assert.ok(store.clips[2].at > store.clips[0].at, 'oldest first, the newest kept');
});

test('F371: one bump saves nothing, two samples in a row do; no hard brake under 30 km/h', () => {
    const tr = new Clip.Trigger();
    assert.strictEqual(tr.check(1000, { speed: 80, gLong: -1.1 }), null, 'one sample alone');
    assert.strictEqual(tr.check(1100, { speed: 80, gLong: 0 }), null);
    assert.strictEqual(tr.check(1200, { speed: 80, gLong: -1.1 }), null, 'a bump again, alone');
    assert.strictEqual(tr.check(1300, { speed: 80, gLong: -0.9 }), 'hard brake', 'two in a row');
    const slow = new Clip.Trigger();
    assert.strictEqual(slow.check(0, { speed: 20, gLong: -1 }), null);
    assert.strictEqual(slow.check(100, { speed: 20, gLong: -1 }), null, 'under 30 km/h no hard brake');
    const late = new Clip.Trigger();
    late.check(0, { speed: 60, gLat: 1.2 });
    assert.strictEqual(late.check(900, { speed: 60, gLat: 1.2 }), null, 'the sample before too old');
    assert.strictEqual(late.check(1000, { speed: 60, gLat: 1.2 }), 'high g');
});

test('Datalog: Off by default, the Clips page draws a saved clip', () => {
    const APP = path.join(__dirname, '..', 'apps', 'p96_datalog');
    const { Model, DEFAULTS } = require(path.join(APP, 'model'));
    const P = require(path.join(APP, 'pages'));
    assert.strictEqual(DEFAULTS.clipRec, 'off');
    const spec = JSON.parse(fs.readFileSync(path.join(APP, 'app.json'), 'utf8'));
    assert.strictEqual(spec.settings.filter((s) => s.key === 'clipRec')[0].default, 'off');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clipdl-'));
    const vals = {}, settings = { get: (k) => vals[k], set: (k, v) => { vals[k] = v; } };
    const m = new Model({ settings, dataDir: dir, demo: () => false });
    m.live.speed = 90; m.live.gLong = -1.0;
    for (let i = 0; i < 200; i++) m.tick(1000 + i * 50);
    assert.strictEqual(m.clipRec.ring.n, 0, 'off: Datalog keeps nothing');
    assert.strictEqual(P.tabsFor(m).indexOf('Clips'), -1);
    vals.clipRec = 'on';
    m.live.gLong = 0;
    for (let i = 0; i < 400; i++) m.tick(20000 + i * 50);
    m.live.gLong = -1.0;
    for (let i = 0; i < 200; i++) m.tick(40000 + i * 50);
    assert.strictEqual(m.clips().length, 1);
    assert.ok(fs.existsSync(path.join(dir, 'datalog_clips.json')));
    assert.ok(P.tabsFor(m).indexOf('Clips') >= 0);
    // the page draws the clip, picks it, and Play starts the replay
    const { Recorder } = require(path.join(__dirname, '..', 'kit', 'runtime', 'record'));
    const draw = () => { const r = new Recorder(1600, 520); m.ui.page = 'Clips'; P.draw(r, m, 1); return r; };
    let r = draw();
    const keys = r.targets.map((q) => q.key);
    assert.ok(keys.some((k) => /^dlclip\|/.test(k)), 'the clip in the list');
    const play = r.targets.filter((q) => /dlclipplay$/.test(q.key))[0];
    assert.ok(play, 'a Play button');
    play.run();
    assert.ok(m.ui.clipPlay && m.ui.clipPlay.run === true, 'Play starts the replay');
    r = draw();
    assert.ok(r.targets.some((q) => /dlclipplay$/.test(q.key)), 'Pause while it plays');
    vals.clipRec = 'off';
    m.live.gLong = -1.0;
    for (let i = 0; i < 100; i++) m.tick(60000 + i * 50);
    assert.strictEqual(m.clipRec.ring.n, 0, 'switched off: the minute in memory goes');
    assert.ok(P.tabsFor(m).indexOf('Clips') >= 0, 'saved clips stay reachable');
});

(async () => {
    for (const [name, fn] of tests) {
        try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e.message).split('\n')[0]); }
    }
    console.log(failed ? failed + ' failed' : 'all ' + tests.length + ' passed');
    process.exit(failed ? 1 : 0);
})();
