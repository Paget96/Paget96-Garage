// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';

// Datalog's Drift page: the car's pictures (driftcar.js), the scene and the page in every state, also without the pack:
//   node tests/drift.test.js

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..'), APP = path.join(ROOT, 'apps', 'p96_datalog');
const { Recorder } = require(path.join(ROOT, 'kit', 'runtime', 'record'));
let VT = new Date(2026, 10, 26, 18, 40).getTime();
const START = VT;
Date.now = () => VT;
const UI = require('../lib/ui');
const DC = require(path.join(APP, 'driftcar'));
const { Model } = require(path.join(APP, 'model'));
const P = require(path.join(APP, 'pages'));
let failed = 0;
const test = (name, fn) => { try { fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack)); } };

test('the pack is whole: every angle of half a turn, every wheel picture, each inside the picture and the file', () => {
    const file = path.join(ROOT, 'renderer', 'prebuilt', 'garage_drift.bin'), size = fs.statSync(file).size, ix = DC.cam();
    assert(DC.ready()); assert(size < 16 * 1024 * 1024, 'size ' + size);
    assert.strictEqual((ix.frames.length - 1) * ix.step, 180); assert.strictEqual(ix.steers.length, 9);
    const fd = fs.openSync(file, 'r'), head = Buffer.alloc(12);
    fs.readSync(fd, head, 0, 12, 0); fs.closeSync(fd);
    const base = 12 + head.readUInt32LE(8), all = fs.readFileSync(file), seen = new Set();
    ix.frames.forEach((f, i) => {
        [f.b, f.m, f.t, f.k, f.r].concat(f.w).filter(Boolean).forEach((q) => {
            assert(q[2] >= 0 && q[3] >= 0 && q[2] + q[4] <= ix.w && q[3] + q[5] <= ix.h, 'frame ' + i);
            assert(base + q[0] + q[1] <= size, 'frame ' + i + ' is cut off');
        });
        assert(f.b && f.m, 'frame ' + i); seen.add(all.toString('latin1', base + f.b[0], base + f.b[0] + f.b[1]));
    });
    assert.strictEqual(seen.size, ix.frames.length, 'each angle has a picture of its own');
});

/** The pictures one drawing put on the page. */
function pics(yaw, o) {
    const cv = new Recorder(), out = [], image = cv.image;
    cv.image = function (id, x, y, w, h) { out.push({ id, x, y, w, h }); return image.call(cv, id, x, y, w, h); };
    assert(DC.draw(cv, 600, 300, yaw, Object.assign({ steer: 0, brake: 0, paint: [40, 90, 200] }, o)));
    return out;
}
test('left is the mirror of right, the wheels steer, the brake lamps come on, a whole turn is the same picture', () => {
    const l = pics(40)[0], r = pics(-40)[0];
    assert.strictEqual(l.w, r.w); assert(Math.abs(l.x + l.w - 600 + (r.x - 600)) <= 1, 'mirrored about the middle');
    assert.notStrictEqual(l.id, r.id);
    assert.strictEqual(pics(400)[0].id, l.id); assert.strictEqual(pics(-320)[0].id, l.id);
    assert.notStrictEqual(pics(40, { steer: -30 }).slice(-1)[0].id, pics(40, { steer: 30 }).slice(-1)[0].id);
    assert.strictEqual(pics(0, { brake: 1 }).length, pics(0).length + 1);
});

test('the wheels roll: the spokes move forwards, blur with speed, and an older pack without them still draws', () => {
    const { imageById } = require(path.join(ROOT, 'kit', 'runtime', 'record'));
    const face = (deg, blur, o) => { const q = pics(80, Object.assign({ turn: { front: [0, 2], rear: [deg, blur] } }, o)); return imageById.get(q[2].id); };
    // seen from the left at 80 degrees: how much brighter each direction round the rear hub is than the blurred wheel
    const contrast = (im) => { let n = 0, a = 0, b = 0; for (let i = 0; i < im.data.length; i += 4) if (im.data[i + 3] > 200) { n++; a += im.data[i + 1]; b += im.data[i + 1] * im.data[i + 1]; } return Math.sqrt(b / n - a / n * (a / n)); };
    const diff = (a, b) => { let d = 0; for (let i = 0; i < a.data.length; i++) d += Math.abs(a.data[i] - b.data[i]); return d; };
    const at0 = face(0, 2), at30 = face(30, 2), once = face(72, 2);
    assert(diff(at0, at30) > 5000, 'the spokes moved'); assert.strictEqual(diff(at0, once), 0, 'a spoke further it looks the same');
    assert(contrast(at0) > 1.2 * contrast(face(0, 50)), 'fast: blurred');
    const ix = DC.cam(), rim = ix.rim; ix.rim = undefined;
    try { assert.strictEqual(pics(80).length, 3); } finally { ix.rim = rim; }
    assert(pics(80).length > 3);
    // a wheel: at walking pace as it really turns, never backwards at speed, a spinning axle further than the other
    const { Scene } = require(path.join(APP, 'driftscene')), go = (kmh, wheels, dt) => { const sc = new Scene(), d = { angle: 0, heading: 0, road: 0, kmh: kmh, rear: 0, brake: false, wheels: wheels }; for (let i = 0; i < 200; i++) sc.advance(dt, d); const f = sc.front.deg, b = sc.back.deg; sc.advance(dt, d); return [(sc.front.deg - f + 360) % 360, (sc.back.deg - b + 360) % 360]; };
    assert(Math.abs(go(5, null, 1 / 60)[0] - 5 / 3.6 / 0.336 * 57.2958 / 60) < 0.05);
    [20, 50, 120, 250].forEach((v) => [1 / 60, 1 / 30, 1 / 15].forEach((dt) => { const q = go(v, null, dt)[0]; assert(q > 0 && q <= 24.01, v + ' km/h: ' + q); }));
    const spin = go(30, { FL: 30, FR: 30, RL: 70, RR: 70 }, 1 / 60); assert(spin[1] > spin[0]);
    assert.strictEqual(go(0, null, 1 / 60)[0], 0);
});

const values = { demo: 'on', demoCar: 'b48' };
const m = new Model({ settings: { get: (k) => values[k], set: (k, v) => { values[k] = v; } }, demo: () => true });
const frame = () => { const rec = UI.shotRec(Recorder); P.draw(rec, m, (VT - START) / 1000); return rec; };
const run = (ms, draw) => { const end = VT + ms; while (VT < end) { VT += 50; m.tick(VT); if (draw) frame(); } };
const press = (key) => { const t = frame().targets.filter((q) => String(q.key).indexOf(key) >= 0)[0]; assert(t, 'no ' + key); t.run(); };
const texts = () => { const out = [], rec = UI.shotRec(Recorder), raw = rec.__raw || rec, text = raw.text; raw.text = function (s) { out.push(String(s)); return text.apply(raw, arguments); }; P.draw(rec, m, (VT - START) / 1000); return out.join('|'); };

test('the demo slide on the page: points while it goes on, the result after it, the list, and played again', () => {
    m.ui.page = 'Drift';
    run(60000);
    while (m.demo.phase === 'skid') run(50);
    while (m.demo.phase !== 'skid' || m.demo.phaseT < 5) run(50, m.demo.phase === 'skid');
    assert(m.slide().live, 'a slide goes on'); assert(/points/.test(texts()));
    for (let i = 0; m.slide().live && i < 400; i++) run(50, true);
    run(1500, true);
    const done = m.slide().list.slice(-1)[0];
    assert(done.points > 5000 && done.links === 2 && !done.spin, JSON.stringify(done));
    press('dldslides'); assert.strictEqual(m.ui.drift, 'list');
    frame(); press('dldplay0'); assert.strictEqual(typeof m.ui.drift, 'number');
    for (let i = 0; i < 4; i++) { run(600, true); press('dldview'); press('dldspeed'); }
    press('dldseek20'); run(8000, true); press('dldrun'); run(200, true); press('dldslides'); press('dldlive');
    assert.strictEqual(m.ui.drift, null); frame();
});

test('before the first corners are learned the page shows what the car sends, and names what it does not', () => {
    const was = [m.slide, m.v], S2 = new (require(path.join(APP, 'slide')).Slide)({});
    m.slide = () => S2; m.ui.drift = null;
    m.v = { speed: 47, yaw: 12, gLat: 0.31, steer: -64, tyres: {} };
    let t = texts(); ['47', '0.31', '64°', 'not known yet', 'Drive a few'].forEach((q) => assert(t.indexOf(q) >= 0, q + ' is not there: ' + t));
    m.v = { speed: 47, yaw: 12, gLat: 0.31, tyres: {} };
    t = texts(); assert(/steering wheel angle/.test(t) && t.indexOf('47') >= 0, t);
    m.slide = was[0]; m.v = was[1]; delete m.slide;
});

test('light theme, miles, and a slide that is no longer kept: every state draws', () => {
    const was = UI.look.theme;
    UI.setTheme('light');
    try { frame(); m.ui.drift = 'list'; frame(); m.ui.drift = 12345; frame(); assert.strictEqual(m.ui.drift, 'list'); m.ui.drift = null; } finally { UI.setTheme(was); }
    frame();
});

test('without the pack, or with one cut off, the page still draws', () => {
    const open = fs.openSync, read = fs.readSync, key = require.resolve(path.join(APP, 'driftcar'));
    const fresh = () => { delete require.cache[key]; return require(key); };
    try {
        fs.openSync = function (f) { if (/garage_drift/.test(f)) throw new Error('not there'); return open.apply(fs, arguments); };
        const none = fresh(); assert.strictEqual(none.ready(), false);
        assert.strictEqual(none.draw(new Recorder(), 600, 300, 0, { paint: [1, 2, 3] }), null);
        fs.openSync = open;
        const cut = fresh(); assert(cut.ready());
        fs.readSync = () => 0;
        assert.strictEqual(cut.draw(new Recorder(), 600, 300, 0, { paint: [1, 2, 3] }), null); assert.strictEqual(cut.ready(), false);
    } finally { fs.openSync = open; fs.readSync = read; fresh(); }
    // the scene itself with no pack: the car every app has is drawn instead
    const sk = require.resolve(path.join(APP, 'driftscene'));
    delete require.cache[sk]; delete require.cache[key];
    require.cache[key] = { id: key, filename: key, loaded: true, exports: { ready: () => false, cam: () => undefined, draw: () => null } };
    const { Scene } = require(sk), sc = new Scene(), cv = UI.shotRec(Recorder);
    for (let i = 0; i < 40; i++) sc.step(VT + i * 50, { angle: 30, heading: i, road: -20, kmh: 50, rear: 30, brake: false });
    sc.draw(cv, 660, 300, { left: 250, right: 1080, top: 100, bottom: 560, paint: [40, 90, 200], colour: () => [255, 171, 31] });
    assert(cv.words().length > 100);
});

test('F229: at 4 pictures a second the car turns into the slide about as fast as at 20, a gap of a second starts again', () => {
    const { Scene } = require(path.join(APP, 'driftscene'));
    const after = (ms, steps) => { const sc = new Scene(); for (let i = 0; i <= steps; i++) sc.step(1000 + i * ms, { angle: 30, heading: 0, road: 0, kmh: 50, rear: 30, brake: false }); return sc; };
    const fast = after(50, 6), slow = after(250, 1);           // 0.3 s each way
    assert(fast.beta > 20, 'at 20 a second ' + fast.beta);
    assert(Math.abs(slow.beta - fast.beta) < 3, 'at 4 a second ' + slow.beta + ' against ' + fast.beta);
    const gap = after(50, 20);
    assert(gap.marks[0].length > 0);
    gap.step(1000 + 20 * 50 + 1500, { angle: 30, heading: 0, road: 0, kmh: 50, rear: 30, brake: false });
    assert(gap.marks[0].length <= 1, 'a gap of 1.5 s starts the marks again');
});

process.exit(failed ? 1 : 0);
