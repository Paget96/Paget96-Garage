// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Active Sound's decisions (apps/p96_activesound/model.js), its words to the sound service (synth.js) and its pages:
 * the engines are the service's own, the load from the torque, quiet for a call, reverse, parking and prompts, the
 * messages byte by byte, every page drawn. Plain node, Node 8 compatible:
 *
 *   node tests/p96_activesound.test.js
 */
process.env.GARAGE_MENU = 'off';
const assert = require('assert');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..'), APP = path.join(ROOT, 'apps', 'p96_activesound');
const M = require(path.join(APP, 'model')), P = require(path.join(APP, 'pages')), { Synth, pack } = require(path.join(APP, 'synth'));
const { Recorder } = require('../kit/runtime/record');
const UI = require('../lib/ui');
const SPEC = JSON.parse(fs.readFileSync(path.join(APP, 'app.json'), 'utf8'));
const tests = [], test = (n, f) => tests.push([n, f]);
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= (e || 1e-6), (m || '') + ' ' + a + ' is not ' + b);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('the engines are the ones of sound/src/engine.c, in its order: cylinders, firing moments, banks', () => {
    const src = fs.readFileSync(path.join(ROOT, 'sound', 'src', 'engine.c'), 'utf8');
    const rows = src.slice(src.indexOf('Spec SP[]'), src.indexOf('#define NSPEC')).split('\n').map((l) => /\{ (\d+), \{([^}]*)\}, \{([^}]*)\}/.exec(l)).filter(Boolean);
    const num = (t) => t.replace(/E\((\d+),(\d+)\)/g, (q, n, k) => k / n).split(',').map((q) => parseFloat(q));
    assert.strictEqual(rows.length, M.ENGINES.length);
    rows.forEach((r, i) => {
        const e = M.ENGINES[i];
        assert.strictEqual(e.at.length, Number(r[1]), e.id);
        num(r[2]).forEach((x, k) => near(e.at[k], x, 1e-4, e.id + ' fires'));
        if (e.shape === 'v') assert.deepStrictEqual(e.bank, num(r[3]), e.id);
    });
    M.ENGINES.forEach((e) => {
        assert.strictEqual(e.at.length, e.bank.length, e.id); assert.strictEqual(e.at.length, e.place.length, e.id);
        // every cylinder of a bank has a place of its own in the drawing
        [0, 1].forEach((b) => { const p = e.place.filter((x, k) => e.bank[k] === b).sort((x, y) => x - y); assert.deepStrictEqual(p, p.map((x, k) => k), e.id + ' bank ' + b); });
    });
    assert.deepStrictEqual(SPEC.settings.filter((s) => s.key === 'engine')[0].options, M.ENGINES.map((e) => [e.id, e.name]));
    assert.strictEqual(M.indexOf('v12'), 5); assert.strictEqual(M.indexOf('gone'), 1);
});
test('no maker\'s name anywhere in the app', () => {
    fs.readdirSync(APP).filter((f) => /\.(js|json|md)$/.test(f)).forEach((f) => assert.ok(!/ferrari|lamborghini|porsche|audi\b|subaru|mustang|mercedes|lexus/i.test(fs.readFileSync(path.join(APP, f), 'utf8')), f));
});
test('load: from the torque and the full torque set; without torque from how the engine speed moves', () => {
    const l = new M.Load();
    near(l.feed(2000, 200, 400, 0), 0.5); near(l.feed(2000, 900, 400, 60), 1); near(l.feed(2000, -100, 400, 120), -0.25); assert.strictEqual(l.by, 'torque');
    const a = new M.Load();
    for (let i = 0; i < 40; i++) a.feed(2000 + i * 100, null, 400, i * 62);
    assert.ok(a.v > 0.7, 'climbing: ' + a.v); assert.strictEqual(a.by, 'rpm');
    for (let i = 0; i < 40; i++) a.feed(6000 - i * 80, null, 400, 2480 + i * 62);
    assert.ok(a.v < -0.2, 'falling: ' + a.v);
});
test('the car\'s speed and gear, and nothing for a value that says none', () => {
    near(M.speedOf({ speedVehicleCentreOfGravity: 6400 }), 100); assert.strictEqual(M.speedOf({ speedVehicleCentreOfGravity: 65535 }), null); assert.strictEqual(M.speedOf(null), null);
    assert.strictEqual(M.gearOf('R'), -1); assert.strictEqual(M.gearOf(1), -1); assert.strictEqual(M.gearOf(3), 1); assert.strictEqual(M.gearOf('N_OR_P'), 0); assert.strictEqual(M.gearOf('ODD'), undefined);
});
test('when it plays: off, a call, reverse until the car drives on, a prompt, the engine standing', () => {
    const g = new M.Gate(), s = (o) => Object.assign({ on: true, listen: false, call: false, gear: 3, speed: 50, rpm: 2000, prompt: null }, o);
    const why = (o, t) => { const q = g.look(s(o), t); assert.strictEqual(q.play, q.why === 'plays'); return q.why; };
    assert.strictEqual(why({ on: false }, 0), 'off');
    assert.strictEqual(why({}, 100), 'plays');
    assert.strictEqual(why({ call: true }, 200), 'call');
    assert.strictEqual(why({}, 300), 'soon'); assert.strictEqual(why({}, 200 + M.HOLD_MS + 1), 'plays');
    assert.strictEqual(why({ gear: -1, speed: 2 }, 2000), 'reverse');
    assert.strictEqual(why({ gear: 1, speed: 5 }, 9000), 'parking');
    assert.strictEqual(why({ gear: 1, speed: null }, 9100), 'parking', 'a speed not known does not end parking');
    assert.strictEqual(why({ gear: 1, speed: 5, listen: true }, 12000), 'plays', 'the test run may play in a car just parked');
    assert.strictEqual(why({ gear: 1, speed: M.PARK_KMH + 1 }, 13000), 'plays');
    assert.strictEqual(why({ prompt: 'NavPrompt' }, 14000), 'prompt');
    assert.strictEqual(why({ rpm: null }, 20000), 'wait');
    assert.strictEqual(why({}, 21000), 'plays');
    assert.strictEqual(why({ rpm: 0 }, 22000), 'plays', 'a short stop keeps the speakers');
    assert.strictEqual(why({ rpm: 0 }, 21000 + M.IDLE_MS + 1), 'engine');
    // off and in reverse: remembered for the moment it is switched on
    assert.strictEqual(why({ on: false, gear: -1 }, 40000), 'off'); assert.strictEqual(why({ speed: 3 }, 50000), 'parking');
});
test('what speaks or warns, by its name; music never, and nothing that goes on for minutes but warnings', () => {
    ['NavigationGuidance', 'SpeechDialog', 'TTS', 'TrafficAnnouncement', 'PDC', 'WarningGong', 'eCall', 'PhoneRingtone', 'SDS'].forEach((n) => assert.ok(M.isPrompt(n, 0), n));
    ['FM', 'DAB', 'SatelliteRadio', 'USBMedia', 'CarLifeMedia', 'BluetoothAudio', 'OAPGenericOverlay', 'EntertainmentMain', 'String', ''].forEach((n) => assert.ok(!M.isPrompt(n, 0), n));
    assert.ok(!M.isPrompt('SmartphoneAudio', M.SPEAKS_MS + 1)); assert.ok(M.isPrompt('PDC', 1e7));
});
test('the test run: starts and ends at idle, presses and lifts, about eight seconds', () => {
    let top = 0, lift = false;
    for (let s = 0; s < M.RUN_S; s += 0.05) { const r = M.runAt(s); assert.ok(r.rpm >= 800 && r.rpm <= 6500 && Math.abs(r.load) <= 1); top = Math.max(top, r.rpm); if (r.load < -0.3) lift = true; }
    assert.ok(top > 6000 && lift); assert.strictEqual(M.runAt(M.RUN_S), null); assert.ok(M.RUN_S > 6 && M.RUN_S < 9);
});
test('the message, byte by byte as struct ask', () => {
    const b = pack({ on: true, engine: 3, volume: 40, tone: 50, crackle: 130 }, { rpm: 3000, load: -2, dt: 0.1 });
    assert.strictEqual(b.length, 32); assert.strictEqual(b.readUInt32LE(0), 0x31533950);
    near(b.readFloatLE(4), 3000); near(b.readFloatLE(8), -1); near(b.readFloatLE(12), 0.1, 1e-6);
    assert.deepStrictEqual([].slice.call(b, 16), [1, 1, 3, 40, 50, 100].concat(Array(10).fill(0)));
    assert.strictEqual(pack({ on: false, engine: 0 }, null).readUInt8(17), 0, 'settings alone are not a fresh value');
    const h = fs.readFileSync(path.join(ROOT, 'sound', 'src', 'sound.h'), 'utf8').toLowerCase();
    assert.ok(h.indexOf('0x31533950') > 0 && h.indexOf('0x32533950') > 0);
});
test('the service: connected only while wanted, settings sent once, values while on, its state read, let go after', async () => {
    const sock = path.join(os.tmpdir(), 'p96as-' + process.pid + '.sock'), got = [];
    let conn = null, t = 0;
    const srv = net.createServer((c) => { conn = c; let b = Buffer.alloc(0); c.on('error', () => {}); c.on('close', () => { conn = null; }); c.on('data', (d) => { b = Buffer.concat([b, d]); while (b.length >= 32) { got.push(b.slice(0, 32)); b = b.slice(32); } }); });
    await new Promise((r) => srv.listen(sock, r));
    const s = new Synth({ path: sock, now: () => t });
    s.tell({ on: false, engine: 1, volume: 40, tone: 50, crackle: 30 }); await sleep(20);
    assert.strictEqual(conn, null, 'nothing open while off'); assert.strictEqual(s.state, 'closed');
    s.tell({ on: true, engine: 1, volume: 40, tone: 50, crackle: 30 }); await sleep(40);
    assert.ok(conn); assert.strictEqual(got.length, 1);
    s.tell({ on: true, engine: 1, volume: 40, tone: 50, crackle: 30 }); s.feed(3000, 0.5, 0.06); await sleep(20);
    assert.strictEqual(got.length, 2, 'the same settings are not sent again'); assert.strictEqual(got[1].readUInt8(17), 1);
    const a = Buffer.alloc(20); a.writeUInt32LE(0x32533950, 0); a.writeUInt8(2, 4); a.writeUInt8(8, 5); a.writeUInt8(1, 6); a.writeUInt8(44, 7); a.writeUInt32LE(3, 8); a.writeUInt32LE(180, 16);
    conn.write(a.slice(0, 7)); await sleep(10); conn.write(Buffer.concat([a.slice(7), a])); await sleep(20);
    assert.strictEqual(s.state, 'running'); assert.strictEqual(s.level, 44); assert.strictEqual(s.dry, 3); assert.ok(/level 44, ran dry 3/.test(s.line()));
    s.tell({ on: false, engine: 1, volume: 40, tone: 50, crackle: 30 }); await sleep(20);
    assert.strictEqual(got[got.length - 1].readUInt8(16), 0, 'off is told');
    s.feed(3000, 0.5, 0.06); await sleep(20); assert.strictEqual(got.length, 3, 'no value while off');
    t = 5000; s.tick(); await sleep(20); assert.strictEqual(conn, null, 'let go');
    srv.close(); t = 9000;
    s.tell({ on: true, engine: 1, volume: 40, tone: 50, crackle: 30 }); await sleep(30);
    assert.strictEqual(s.state, 'off here'); s.stop();
});
test('app.json: a draft for iDrive 7, off at every start, its settings are the pages\' defaults', () => {
    assert.strictEqual(SPEC.id, 'p96_activesound'); assert.strictEqual(SPEC.draft, true); assert.deepStrictEqual(SPEC.mguHmi, ['ID7']); assert.strictEqual(SPEC.autostart, true);
    SPEC.settings.forEach((s) => assert.strictEqual(P.DEFAULTS[s.key], s.default, s.key));
    ['on', 'sound', 'enabled'].forEach((k) => assert.ok(!SPEC.settings.some((s) => s.key === k), 'the switch is never saved'));
    assert.deepStrictEqual(SPEC.signals['org.genivi.am.commandinterface.CommandControl']._methods, ['getListMainConnections', 'getListMainSources', 'connect', 'disconnect'], 'no volume can be set');
    fs.readdirSync(APP).filter((f) => /\.js$/.test(f)).forEach((f) => { const s = fs.readFileSync(path.join(APP, f), 'utf8'); assert.ok(!/setVolume|setMute|WriteDataBy|\?\.|\u2013|\u2014/.test(s), f); });
});
test('every page, state, topic and popup draws; the switch and the engines can be tapped', () => {
    const said = [], act = { tab() {}, help() {}, settings() {}, back() {}, topic() {}, set() {}, demoOff() {}, toggle: () => said.push('toggle'), listen: () => said.push('listen'), engine: (id) => said.push(id), step: (k, d) => said.push(k + d) };
    const st = { page: 'main', tab: 0, topic: 0, settings: Object.assign({}, P.DEFAULTS), status: 'LIVE', statusColor: 'ok', phase: 0.2, level: 0.5, now: 0 };
    const draw = (o, v) => { const r = new Recorder(UI.RW, UI.RH), w = [], text = r.text.bind(r); r.text = (s, a, b, c, d, e) => { w.push(String(s)); return text(s, a, b, c, d, e); }; P.draw(r, v || M.Demo.values(2000), Object.assign({}, st, o), 1.2, act); r.said = w.join(' | '); assert.ok(!/NaN|undefined|null/.test(r.said), r.said); return r; };
    const none = { rpm: null, load: null, speed: null };
    ['off', 'call', 'reverse', 'parking', 'prompt', 'soon', 'engine', 'wait', 'plays'].forEach((why) => [0, 1, 2].forEach((tab) => { draw({ on: why !== 'off', why: why, plays: why === 'plays', tab: tab }); draw({ on: true, why: why, tab: tab }, none); }));
    Object.keys(P.PROBLEM).forEach((k) => assert.ok(draw({ on: true, problem: k }).said.indexOf('NO SOUND') >= 0, k));
    ['help', 'settings'].forEach((page) => P.TOPICS.forEach((q, i) => draw({ page: page, topic: i })));
    const run = (r, key) => { if (!r.targets.some((q) => q.key === key)) throw new Error(key + ' not in ' + r.targets.map((q) => q.key)); r.targets.filter((q) => q.key === key)[0].run(); };
    run(draw({}), 'aspower'); run(draw({ tab: 1 }), 'aseng|v10'); run(draw({ tab: 1 }, none), 'p96button|aslisten');
    assert.deepStrictEqual(said, ['toggle', 'v10', 'listen']);
    // the volume is a slider (the black look): one step down and one step up from 40 %, each said to the app as the step it is
    const both = draw({ tab: 2 }).targets.filter((q) => /asvolume/.test(q.key)); assert.ok(both.length >= 2);
    if (UI.look.black) ['p96slide|asvolume|7', 'p96slide|asvolume|9'].forEach((k) => run(draw({ tab: 2 }), k)); else both.slice(0, 2).forEach((q) => q.run());
    assert.deepStrictEqual(said.slice(3), ['volume-5', 'volume5']);
    assert.strictEqual(draw({}).targets.filter((q) => q.key === 'aspower')[0].w > 150, true, 'a large switch');
    Object.keys(P.INFO).forEach((k) => { const r = new Recorder(UI.RW, UI.RH); UI.infoPopup(r, P.INFO[k], 1); });
});

(async () => {
    let failed = 0;
    for (const [name, fn] of tests) { try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack || e)); } }
    console.log(tests.length + ' tests, ' + failed + ' failed');
    process.exit(failed ? 1 : 0);
})();
