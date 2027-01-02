// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
process.env.GARAGE_MENU = 'off';
/**
 * Active Sound run whole: main.js started with the kit's own modules, a fake head unit (engine speed, torque, gear,
 * speed, phone, the audio manager) and a stand-in for the sound service (sound/src/service.c) on its socket. Checks:
 *
 *   - off at the start: nothing asked of the audio manager, no socket open, every page draws
 *   - one tap: our source over the music, the service told the car's engine speed and load; one tap off: silent within
 *     a moment, the speakers given back
 *   - quiet for a call, for reverse and until the car drives on, for a spoken direction, and back by itself
 *   - the test run plays while the car stands and never while it drives; the demo plays nothing
 *   - another engine and volume reach the service while it plays; a missing service is said on the page
 *   - nothing but the four calls of the audio manager goes out (the car's colour, which lib/ui.js reads once, is known here), the switch is saved nowhere
 *
 *   node tests/p96_activesound.smoke.js       (about 30 s)
 */
const assert = require('assert');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const RT = path.join(ROOT, 'kit', 'runtime');
const { Recorder } = require(path.join(RT, 'record'));

// <apps>/<app> as on the head unit: lib/units.js looks into every folder beside the app's, which must not be all of Temp
const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'p96as-')), 'p96_activesound');
fs.mkdirSync(dir);
const APP = path.join(ROOT, 'apps', 'p96_activesound');
fs.readdirSync(APP).filter((f) => /\.js(on)?$/.test(f)).forEach((f) => fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(APP, f))));
// the shared files under the names the build gives them (tools/build.py LIB), so a file missing there fails here
const map = /^LIB = \{([^}]*)\}/m.exec(fs.readFileSync(path.join(ROOT, 'tools', 'build.py'), 'utf8'))[1], re = /'([^']+)': '([^']+)'/g;
let m;
while ((m = re.exec(map))) fs.writeFileSync(path.join(dir, m[2]), fs.readFileSync(path.join(ROOT, 'lib', m[1])));
fs.mkdirSync(path.join(dir, 'kit'));
fs.symlinkSync(path.join(ROOT, 'salon'), path.join(dir, 'salon'), 'junction');      // the look library, as tools/build.py with_salon puts it
fs.readdirSync(RT).forEach((f) => { if (f !== 'mgu.js') fs.symlinkSync(path.join(RT, f), path.join(dir, 'kit', f)); });
fs.writeFileSync(path.join(dir, 'kit', 'mgu.js'), 'module.exports = { run: (a) => { global.__p96app = a; } };');
const SOCK = path.join(dir, 's.sock'), synthJs = path.join(dir, 'synth.js');
fs.writeFileSync(synthJs, fs.readFileSync(synthJs, 'utf8').replace("'/run/p96-sound/engine.sock'", JSON.stringify(SOCK)));
fs.mkdirSync(path.join(dir, 'data'));

/* ---------- the pretend car ---------- */
const sent = [], warned = [], watchers = {}, latest = {};
let joins = [{ mainConnectionID: 5, sourceID: 10, sinkID: 1024, connectionState: 2 }], nextId = 40;
const ours = () => joins.filter((j) => j.sourceID === 1048).length;
const signals = {
    watch(iface, inst, handlers) {
        const w = watchers[iface] = watchers[iface] || {};
        Object.keys(handlers).forEach((f) => { (w[f] = w[f] || []).push(handlers[f]); });
        return Promise.resolve({ iface: iface, available: true });
    },
    proxy(i) { sent.push('proxy ' + i.split('.').pop()); return Promise.resolve({ i: i }); },
    on() { return Promise.resolve(); },
    onAvailable(p, fn) { setTimeout(() => fn(true), 10); return Promise.resolve(); },
    call(p, m, a) {
        sent.push(m);
        if (m === 'getListMainConnections') return Promise.resolve({ list: joins.map((j) => Object.assign({}, j)) });
        if (m === 'getListMainSources') return Promise.resolve([{ sourceID: 10, name: 'FM' }, { sourceID: 60, name: 'NavigationGuidance' }]);
        if (m === 'connect') { const j = { mainConnectionID: nextId++, sourceID: a.sourceID, sinkID: a.sinkID, connectionState: 2 }; joins.push(j); return Promise.resolve({ amError: 0, mainConnectionID: j.mainConnectionID }); }
        if (m === 'disconnect') { joins = joins.filter((j) => j.mainConnectionID !== a.mainConnectionID); return Promise.resolve(0); }
        return Promise.reject(new Error('unknown ' + m));
    },
};
const store = { carPaintCode: '475' }, changes = [];
const settings = { get: (k) => store[k], set: (k, v) => { store[k] = v; changes.forEach((f) => f(k)); }, onChange: (f) => changes.push(f) };
let lastCv = null, visible = null, renderFn = null;
const bad = (s) => { if (!/^3D car: .*ENOENT/.test(String(s))) warned.push(String(s)); };
const ctx = {
    log: { info() {}, warn: bad, error: bad }, settings: settings, signals: signals, dataDir: path.join(dir, 'data'),
    spec: JSON.parse(fs.readFileSync(path.join(APP, 'app.json'), 'utf8')),
    ui: { image: (n, cv) => { lastCv = cv; return Promise.resolve(); }, onClick() {}, onVisible: (f) => { visible = f; }, isVisible: () => false },
    canvas(w, h) {
        const r = new Recorder(w, h), text = r.text;
        r.words_ = [];
        r.text = function (s) { r.words_.push(String(s)); return text.apply(this, arguments); };
        return r;
    },
    loop: (name, fps, fn) => { renderFn = fn; return { kick() {} }; },
    onTab() {}, hideButton() {},
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const send = (iface, field, v) => { const w = watchers[iface]; if (w && w[field]) w[field].forEach((f) => f(v)); };
const drive = { rpm: 3000, nm: 200, kmh: 60, gear: 'G4' };
function car() {
    const F = ctx.busFields;
    send('de.bmw.infotainment.vehicle.CDS', 'statusEngineSpeed2', F.rpm(drive.rpm + (Date.now() % 7)));
    send('de.bmw.infotainment.drivingexcitement.FES', 'statusActualValueTorque2', F.nm(drive.nm));
    send('de.bmw.infotainment.vehicle.Vehicle2', 'statusCarSpeed2', { speedVehicleCentreOfGravity: drive.kmh / 0.015625 });
    send('de.bmw.infrastructure.VehicleInformation', 'statusGearboxDrive', { statusActualGearDrive: drive.gear });
}
/* ---------- the pretend sound service ---------- */
let conn = null, ask = null, values = 0;
function service() {
    const srv = net.createServer((c) => {
        conn = c; let b = Buffer.alloc(0);
        const say = setInterval(() => { const a = Buffer.alloc(20); a.writeUInt32LE(0x32533950, 0); a.writeUInt8(ask && ask.on ? 2 : 0, 4); a.writeUInt8(50, 7); c.write(a); }, 50);
        c.on('error', () => {}); c.on('close', () => { clearInterval(say); if (conn === c) conn = null; });
        c.on('data', (d) => { b = Buffer.concat([b, d]); while (b.length >= 32) { ask = { rpm: b.readFloatLE(4), load: b.readFloatLE(8), on: b[16], fresh: b[17], engine: b[18], volume: b[19] }; if (ask.fresh) { values++; ask.last = b.readFloatLE(4); } b = b.slice(32); } });
    });
    return new Promise((r) => srv.listen(SOCK, () => r(srv)));
}
async function frame() {
    for (let i = 0; i < 60; i++) { lastCv = null; await sleep(20); await renderFn(); if (lastCv) return lastCv; }
    throw new Error('no frame drawn');
}
async function tap(key) {
    const cv = await frame(), t = cv.targets.filter((q) => q.key === key)[0];
    assert.ok(t, 'no target ' + key + ' (' + cv.targets.map((q) => q.key).join(',') + ')');
    t.run();
}
const read = async () => (await frame()).words_.join(' | ');
const until = async (fn, what, ms) => { for (const e = Date.now() + (ms || 5000); Date.now() < e;) { if (fn()) return; await sleep(20); } throw new Error('never: ' + what + ' ' + JSON.stringify(ask) + ' joins ' + joins.length); };
const plays = () => ask && ask.on && ours() === 1 && conn;
const quiet = () => (!ask || !ask.on) && ours() === 0;

(async function () {
    ctx.busFields = { rpm: (v) => ({ actualValueRPMEngineCrankshaft: v / 0.25 }), nm: (v) => ({ actualValueTorqueCrankshaft: (v + 1023.5) / 0.5 }) };
    let srv = await service();
    require(path.join(dir, 'main.js'));
    await global.__p96app.start(ctx);
    if (visible) visible('MAIN', true);
    const keep = setInterval(car, 60);
    await sleep(500);
    assert.strictEqual(conn, null, 'no socket while off'); assert.deepStrictEqual(sent, [], 'nothing asked while off');
    for (let p = 0; p < 3; p++) { await tap('p96tab' + p); assert.ok(!/NaN|undefined/.test(await read())); }
    await tap('p96tab0');
    const first = await read(); assert.ok(/OFF/.test(first) && /30[01]0/.test(first), first);

    await tap('aspower'); await until(plays, 'plays');
    await sleep(600); assert.ok(values > 5, 'values ' + values);
    assert.ok(/ \| ON \| /.test(await read()), await read());
    const v0 = ask; await until(() => ask.fresh, 'a fresh one'); assert.ok(ask.rpm >= 2990 && ask.rpm <= 3010, 'rpm ' + v0.rpm); assert.ok(Math.abs(ask.load - 0.5) < 0.02, 'load ' + ask.load);
    settings.set('engine', 'v12'); settings.set('volume', 65); await until(() => ask.engine === 5 && ask.volume === 65, 'the new engine');

    // a call: silent at once, the speakers given back, back after it
    let t = Date.now(); send('de.bmw.infotainment.connectivity.telephony.ConnectivityAggregator', 'aggregatedCallState', { callState: 1 });
    await until(() => !ask.on, 'off for a call'); assert.ok(Date.now() - t < 300, 'took ' + (Date.now() - t)); await until(quiet, 'given back');
    assert.ok(/phone rings/.test(await read()));
    send('de.bmw.infotainment.connectivity.telephony.ConnectivityAggregator', 'aggregatedCallState', { callState: 0 });
    await until(plays, 'back after the call');
    // reverse, and until the car drives on
    drive.gear = 'R'; drive.kmh = 3; await until(quiet, 'quiet in reverse'); assert.ok(/parking beeps/.test(await read()));
    drive.gear = 'G1'; await sleep(1500); assert.ok(quiet(), 'still parking');
    drive.kmh = 30; await until(plays, 'back on the road');
    // a spoken direction
    joins.push({ mainConnectionID: 90, sourceID: 60, sinkID: 1024, connectionState: 2 });
    await until(quiet, 'quiet for the voice'); joins = joins.filter((j) => j.sourceID !== 60); await until(plays, 'back after the voice');
    // off
    t = Date.now(); await tap('aspower'); await until(() => !ask.on, 'off'); await until(quiet, 'speakers given back');
    assert.deepStrictEqual(joins.map((j) => j.mainConnectionID), [5]);

    // the test run: not while driving, plays while standing with the engine off, ends by itself
    await tap('p96tab1'); assert.ok(!(await frame()).targets.some((q) => /aslisten/.test(q.key)), 'no test run while driving');
    clearInterval(keep); drive.kmh = 0; drive.rpm = 0; drive.nm = 0; car(); await sleep(2300);
    await tap('p96button|aslisten'); await until(plays, 'the test run plays');
    let top = 0; for (const e = Date.now() + 7000; Date.now() < e;) { if (ask.fresh) top = Math.max(top, ask.rpm); await sleep(20); }
    assert.ok(top > 5500, 'top ' + top); await until(quiet, 'the test run ends', 4000);

    // the demo shows numbers, plays nothing
    settings.set('demo', 'on'); await tap('p96tab0'); await tap('aspower'); await sleep(700);
    assert.ok(quiet(), 'the demo plays'); assert.ok(/plays nothing/.test(await read()));
    settings.set('demo', 'off');
    // the service gone: said on the page
    srv.close(); if (conn) conn.destroy();
    const keep2 = setInterval(() => { drive.rpm = 2000; car(); }, 60);
    let said = ''; for (const e = Date.now() + 11000; Date.now() < e && !/does not answer/.test(said);) { await sleep(300); said = await read(); }
    assert.ok(/NO SOUND/.test(said) && /does not answer/.test(said), said);
    try { fs.unlinkSync(SOCK); } catch (e) { /* gone */ }
    srv = await service(); await until(plays, 'plays when the service is back', 6000);
    clearInterval(keep2);

    const other = sent.filter((m) => ['proxy CommandControl', 'getListMainConnections', 'getListMainSources', 'connect', 'disconnect'].indexOf(m) < 0);
    assert.deepStrictEqual(other, [], 'something else went out');
    assert.deepStrictEqual(warned, [], 'the log has warnings');
    assert.ok(!Object.keys(store).some((k) => /^on$|sound|switch|enabled/i.test(k)), 'saved: ' + Object.keys(store));
    console.log('ok   smoke: plays, quiet for a call, reverse, the voice and off, the test run, the demo, a missing service');
    process.exit(0);
})().catch((e) => { console.log('FAIL smoke\n     ' + (e && e.stack || e)); process.exit(1); });
