// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
process.env.GARAGE_MENU = 'off';   // these tests check the page's own tab bar and buttons (the header menu is off)
/**
 * Exhaust run whole, on a pretend car: main.js started with the kit's own modules and a fake head unit (signals and a
 * diagnostic link with an engine unit that answers like a B48 with a filter and an electric flap). Checks the safety
 * model end to end:
 *
 *   - opening the app sends no flap command; with the control simulated, pressing buttons sends none either
 *   - armed: AUTO and a rule that holds send BMW's 2F 60 FD open, the hand back follows when it stops holding
 *   - the exhaust values are read only while the screen is shown; with it closed and the engine running only the filter,
 *     every 5 s, so a regeneration on the road is seen, and nothing once the engine is off
 *   - every page draws without an error, live and in demo
 *
 *   node tests/p96_exhaust.smoke.js        (Node 8 or newer; takes about 15 s)
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.MGU_LINK_CLAIMS = require('fs').mkdtempSync(path.join(require('os').tmpdir(), 'mgu-link-'));      // not the claims of a test beside it
const TMP = process.env.P96_TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'p96-share-'));                                          // nor its shared notes
const ROOT = path.join(__dirname, '..');
const RT = path.join(ROOT, 'kit', 'runtime');
const { Recorder } = require(path.join(RT, 'record'));

/* ---------- the app in a folder as the build lays it out, with a stand-in for kit/mgu.js ---------- */
// in a folder of its own: an app looks for the others beside it, and the temp folder has thousands of entries
const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'p96ex-')), 'p96_exhaust');
fs.mkdirSync(dir);
const APP = path.join(ROOT, 'apps', 'p96_exhaust');
fs.readdirSync(APP).filter((f) => /\.js(on)?$/.test(f)).forEach((f) => fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(APP, f))));
fs.writeFileSync(path.join(dir, 'garage_ui.js'), fs.readFileSync(path.join(ROOT, 'lib', 'ui.js')));
fs.writeFileSync(path.join(dir, 'garage_engine.js'), fs.readFileSync(path.join(ROOT, 'lib', 'engine.js')));
fs.writeFileSync(path.join(dir, 'garage_render.js'), fs.readFileSync(path.join(ROOT, 'lib', 'render.js')));
fs.writeFileSync(path.join(dir, 'garage_qr.js'), fs.readFileSync(path.join(ROOT, 'lib', 'qr.js')));
fs.writeFileSync(path.join(dir, 'garage_news.js'), fs.readFileSync(path.join(ROOT, 'lib', 'news.js')));
fs.writeFileSync(path.join(dir, 'garage_report.js'), fs.readFileSync(path.join(ROOT, 'lib', 'report.js')));
fs.writeFileSync(path.join(dir, 'garage_logshare.js'), fs.readFileSync(path.join(ROOT, 'lib', 'logshare.js')));
fs.writeFileSync(path.join(dir, 'garage_time.js'), fs.readFileSync(path.join(ROOT, 'lib', 'cartime.js')));
fs.writeFileSync(path.join(dir, 'garage_paints.js'), fs.readFileSync(path.join(ROOT, 'lib', 'paints.js')));
fs.writeFileSync(path.join(dir, 'garage_car3d.js'), fs.readFileSync(path.join(ROOT, 'lib', 'car3d.js')));
fs.writeFileSync(path.join(dir, 'garage_warmup.js'), fs.readFileSync(path.join(ROOT, 'lib', 'warmup.js')));
fs.writeFileSync(path.join(dir, 'garage_units.js'), fs.readFileSync(path.join(ROOT, 'lib', 'units.js')));
fs.writeFileSync(path.join(dir, 'garage_live.js'), fs.readFileSync(path.join(ROOT, 'lib', 'live.js')));
fs.writeFileSync(path.join(dir, 'garage_reads.js'), fs.readFileSync(path.join(ROOT, 'lib', 'reads.js')));
fs.writeFileSync(path.join(dir, 'garage_drivemode.js'), fs.readFileSync(path.join(ROOT, 'lib', 'drivemode.js')));
fs.writeFileSync(path.join(dir, 'garage_ambient.js'), fs.readFileSync(path.join(ROOT, 'lib', 'ambient.js')));
fs.writeFileSync(path.join(dir, 'garage_guard.js'), fs.readFileSync(path.join(ROOT, 'lib', 'guard.js')));
fs.writeFileSync(path.join(dir, 'garage_regenshare.js'), fs.readFileSync(path.join(ROOT, 'lib', 'regenshare.js')));
['pin', 'wheelkey', 'buttons', 'keypage', 'flapshare'].forEach((n) => fs.writeFileSync(path.join(dir, 'garage_' + n + '.js'), fs.readFileSync(path.join(ROOT, 'lib', n + '.js'))));
// every string drawn, so a test can look at the words on the page
const drawn = [];
{ const text0 = Recorder.prototype.text; Recorder.prototype.text = function (s) { drawn.push(String(s)); return text0.apply(this, arguments); }; }
['garage_car.bin', 'garage_cabin.bin'].forEach((n) => { if (fs.existsSync(path.join(ROOT, 'renderer', 'prebuilt', n))) fs.copyFileSync(path.join(ROOT, 'renderer', 'prebuilt', n), path.join(dir, n)); });
fs.mkdirSync(path.join(dir, 'kit'));
fs.symlinkSync(path.join(ROOT, 'salon'), path.join(dir, 'salon'), 'junction');      // the look library, as tools/build.py with_salon puts it
fs.readdirSync(RT).forEach((f) => { if (f !== 'mgu.js') fs.symlinkSync(path.join(RT, f), path.join(dir, 'kit', f)); });
let app = null;
fs.writeFileSync(path.join(dir, 'kit', 'mgu.js'), 'module.exports = { run: (a) => { global.__p96app = a; } };');
fs.mkdirSync(path.join(dir, 'data'));

/* ---------- the pretend car ---------- */
const sent = [];              // every UDS request: 'addr sid data...'
const watchers = {};
const tasuHandlers = [];
let flapPct = 50;
let loadRaw = 96;             // 22 58 13, 0.75 % a step: 72 %
let sootG = 9.1;
const infos = [];             // the app's own log
const hx = (n) => (n < 16 ? '0' : '') + n.toString(16).toUpperCase();
const s16 = (v) => { const r = Math.round(v) & 0xFFFF; return [r >> 8, r & 0xFF]; };
const DME_VALUES = {
    0x5774: () => s16(sootG / 0.001), 0x558B: () => s16(14 / 0.001), 0x558C: () => s16(380), 0x579B: () => s16((560 + 273.14) / 0.1),
    0x5896: () => s16((640 + 273.14) / 0.1), 0x452C: () => s16(125), 0x5813: () => [loadRaw], 0x5433: () => s16(4000),
    0xF150: () => [0x0F, 0x26, 0xE8], 0x62FD: () => s16(flapPct * 100), 0x64FD: () => [0x01],
};
let cancelDown = false;       // the wheel's Cancel key, from the body unit
function reply(target, sid, data) {
    if (target === 0x40 && sid === 0x22 && data[0] === 0xE4 && data[1] === 0xB4) return [0x62, 0xE4, 0xB4, 0, 0, 0, 0, 0, cancelDown ? 1 : 0, 0, 0];
    if (target !== 0x12) return null;
    if (sid === 0x22) {
        // one or several identifiers, as the engine units answer them: 62 <did> <data> <did> <data> ...
        const out = [0x62];
        for (let i = 0; i + 1 < data.length; i += 2) { const f = DME_VALUES[(data[i] << 8) | data[i + 1]]; if (f) out.push.apply(out, [data[i], data[i + 1]].concat(f())); }
        return out.length > 1 ? out : [0x7F, 0x22, 0x31];
    }
    if (sid === 0x2F) {
        if (data[2] === 0x03) flapPct = ((data[3] << 8) | data[4]) / 100; else flapPct = 50;
        return [0x6F].concat(data.slice(0, 3));
    }
    return [0x7F, sid, 0x11];
}
const pollOf = {};            // interface -> the re-read the app asked for (kit signals.js opts.pollMs)
const hiddenOf = {};          // interface -> opts.hiddenPoll as the app asked (kit signals.js, 3ba5fbd2)
const signals = {
    // several watchers of one field all hear it, as in the car
    watch(iface, inst, handlers, log, opts) { if (opts && opts.pollMs) { pollOf[iface] = opts.pollMs; hiddenOf[iface] = opts.hiddenPoll; } const w = watchers[iface] || (watchers[iface] = {}); Object.keys(handlers).forEach((f) => { const was = w[f], fn = handlers[f]; w[f] = was ? (v) => { was(v); fn(v); } : fn; }); return Promise.resolve({ iface: iface, available: true }); },
    proxy() { return Promise.resolve({ fake: true }); },
    on(p, name, fn) { tasuHandlers.push(fn); return Promise.resolve(); },
    onAvailable(p, fn) { setTimeout(() => fn(true), 10); return Promise.resolve(); },
    call(p, method, req) {
        const data = Array.prototype.slice.call(req.udsData);
        sent.push(hx(req.targetAddress) + ' ' + hx(req.serviceID) + ' ' + data.map(hx).join(' '));
        const r = reply(req.targetAddress, req.serviceID, data);
        if (r) setTimeout(() => tasuHandlers.forEach((h) => h({ udsResponse: Buffer.from([0, 0, 0, 0, 0, 0, req.targetAddress, 0, 0].concat(r)) })), 5);
        return Promise.resolve('NO_ERROR');
    },
};
const store = {};
const changes = [];
const settings = { get: (k) => store[k], set: (k, v) => { store[k] = v; changes.forEach((f) => f(k)); }, onChange: (f) => changes.push(f) };
let lastCv = null, visible = null, renderFn = null;
const clicks = {};
const ctx = {
    log: { info(s) { infos.push(String(s)); }, warn() {}, error() {} }, settings: settings, signals: signals, dataDir: path.join(dir, 'data'),
    spec: JSON.parse(fs.readFileSync(path.join(APP, 'app.json'), 'utf8')),
    ui: { image: (n, cv) => { lastCv = cv; return Promise.resolve(); }, onClick: (b, f) => { clicks[b] = f; }, onVisible: (f) => { visible = f; }, isVisible: () => false },
    canvas: (w, h) => new Recorder(w, h),
    loop: (name, fps, fn) => { renderFn = fn; return { kick() {} }; },
    onTab() {}, hideButton() {},
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const broadcast = (iface, field, v) => { const w = watchers[iface]; if (w && w[field]) w[field](v); };
const drive = (rpm) => {
    broadcast('de.bmw.infotainment.vehicle.CDS', 'statusEngineSpeed2', { actualValueRPMEngineCrankshaft: rpm * 4 });
    broadcast('de.bmw.infotainment.vehicle.CDS', 'statusEngineTemperature', { temperatureEngineDrive: 90 + 48 });
    broadcast('de.bmw.infotainment.vehicle.Vehicle2', 'statusCarSpeed2', { speedVehicleCentreOfGravity: 80 / 0.015625 });
    broadcast('de.bmw.infotainment.drivingexcitement.FES', 'statusFESVehicleDynamicSwitchHMI', { actualValueModeDrivingExperience: 4 });
};
// the next picture drawn: a page at rest is not drawn again at once (UI.frameDue), so asked until it is, at most 5 s
async function frame() { lastCv = null; for (const end = Date.now() + 5000; !lastCv && Date.now() < end;) { await sleep(20); await renderFn(); } return lastCv; }
/** Frames until the target key is there (a busy computer), at most 5 s. */
async function frameWith(key) { let cv; const end = Date.now() + 5000; do cv = await frame(); while (!(cv && cv.targets.some((q) => q.key === key)) && Date.now() < end); return cv; }
async function tap(key) {
    let cv = await frame();
    // a tab scrolled out of the bar is no target: the bar's right arrow brings it in, as a finger would
    for (let k = 0; k < 12 && /^p96tab\d/.test(key) && !cv.targets.some((q) => q.key === key); k++) {
        const shown = cv.targets.filter((q) => /^p96tab\d/.test(q.key)).map((q) => +q.key.slice(6));
        const left = shown.length && +key.slice(6) < Math.min.apply(null, shown);
        const arrow = cv.targets.filter((q) => q.key === (left ? 'p96tabsl' : 'p96tabsr'))[0];
        if (arrow) arrow.run();
        for (let f = 0; f < 4; f++) cv = await frame();
    }
    const t = cv.targets.filter((q) => q.key === key)[0];
    assert.ok(t, 'no target ' + key + ' (' + cv.targets.map((q) => q.key).join(',') + ')');
    t.run();
}
const flapSent = () => sent.filter((s) => / 2F /.test(s));
// a 22 request to the engine unit that asks for did, alone or among others (lib/reads.js sends up to 8 in one)
const asks = (s, did) => new RegExp('^12 22(?: [0-9A-F]{2} [0-9A-F]{2})* (?:' + did + ')(?: |$)').test(s);

/** The road part (tests/exhaust_road.smoke.js): nothing here ever opens the app. */
async function road() {
    const FS = require('../lib/flapshare'), OPEN = '12 2F 60 FD 03 03 E8', CLOSE = '12 2F 60 FD 03 23 28';
    const cond = (n) => broadcast('de.bmw.infrastructure.VehicleCondition', 'VehicleCondition', { statusConditionVehicle: n });
    // rpm null: the engine speed stops coming; the speed too with kmh null (right after a start it is not known yet)
    const go = async (ms, rpm, kmh) => {
        for (let i = 0; i < ms; i += 100) {
            if (rpm !== null) broadcast('de.bmw.infotainment.vehicle.CDS', 'statusEngineSpeed2', { actualValueRPMEngineCrankshaft: rpm * 4 });
            if (kmh !== null) broadcast('de.bmw.infotainment.vehicle.Vehicle2', 'statusCarSpeed2', { speedVehicleCentreOfGravity: (kmh === undefined ? 60 : kmh) / 0.015625 });
            await sleep(100);
        }
    };
    const keyReads = () => sent.filter((s) => s === '40 22 E4 B4').length, last = () => flapSent()[flapSent().length - 1];
    const note = () => FS.take({ tmp: TMP, ms: 60000 });
    const hold = async (rpm, kmh) => { await go(1500, rpm, kmh); cancelDown = true; await go(3500, rpm, kmh); cancelDown = false; await go(1500, rpm, kmh); };
    settings.set('cancelFlap', 'openclose');
    settings.set('closeLimit', '0');        // once "Never": it counts as 4 000 now
    cond(10);
    await go(1500, 1800, null);
    assert.ok(keyReads() > 0, 'after a start, the speed not known yet: the key is not listened to');
    await hold(1800);
    assert.deepStrictEqual(flapSent(), [OPEN], 'driving, the app never opened: one hold did not open the flap once');
    assert.strictEqual(note().state, 'open', 'no sign for the other apps');
    await hold(2500);
    assert.deepStrictEqual(flapSent(), [OPEN, CLOSE], 'the next hold on the road did not close it once');
    // held closed, the engine goes over the limit: opened, and closed again only 500 rpm below
    await go(1000, 4300); assert.strictEqual(last(), OPEN, 'over the limit the closed flap was not opened');
    let n = flapSent().length;
    await go(1000, 3800); assert.strictEqual(flapSent().length, n, 'the flap flips around the limit');
    // a hold there: OPEN is what stays, whatever the engine does after
    await hold(4500); assert.strictEqual(last(), OPEN);
    n = flapSent().length;
    await hold(4500);
    assert.strictEqual(flapSent().length, n, 'a CLOSE by the key over the limit: ' + flapSent().slice(n).join(' | '));
    assert.strictEqual(note().why, 'high', 'no word why it was not closed: ' + JSON.stringify(note()));
    await go(2500, 1500);
    assert.strictEqual(flapSent().length, n, 'the refused CLOSE went out later by itself');
    // the button that opens the app, and Home's CLOSE: the same rule
    settings.set('openAction', 'close');
    drive(4600); visible('MAIN', true); await go(300, 4600); await frame(); await go(4000, 4600);      // (the sign stands over the page 3.5 s)
    settings.set('openAction', 'none');
    await frameWith('mode|CLOSED'); await go(100, 4600); await tap('mode|CLOSED'); drawn.length = 0; await go(300, 4600);
    assert.strictEqual(flapSent().indexOf(CLOSE, n), -1, 'a CLOSE by a button over the limit');
    for (let i = 0; i < 10 && !drawn.some((s) => /Flap not closed/.test(s)); i++) { drive(4600); await sleep(50); await frame(); }
    assert.ok(drawn.some((s) => /Flap not closed/.test(s)), 'Home does not say why');
    visible('MAIN', false);
    // the engine speed gone while the car drives: no CLOSE
    await go(5600, null); n = flapSent().length;
    await hold(null);
    assert.strictEqual(flapSent().indexOf(CLOSE, n), -1, 'a CLOSE with no engine speed');
    assert.strictEqual(note().why, 'nospeed');
    await hold(2000); assert.strictEqual(last(), CLOSE, 'the engine speed back: the hold does not close');
    // parked and left, then in again: not read while off, and it listens again by itself
    await go(300, 0, 0); cond(1); await go(700, 0, 0);
    const off = keyReads(); await go(2000, 0, 0);
    assert.strictEqual(keyReads(), off, 'the keys read with the ignition off');
    cond(10); await hold(1700);
    assert.strictEqual(last(), OPEN, 'after switching off and on the hold does nothing');
    flapSent().forEach((s) => assert.ok(/^12 2F 60 FD (03 03 E8|03 23 28|00)$/.test(s), 'unexpected request ' + s));
    console.log('ok   road: ' + flapSent().join(' | '));
    process.exit(0);
}

(async function () {
    require(path.join(dir, 'main.js'));
    app = global.__p96app;
    await app.start(ctx);
    if (process.env.P96_ROAD) return road();
    // the car sends its speed only when it changes: without a re-read a steady speed adds no km (F315)
    await sleep(50);
    assert.ok(pollOf['de.bmw.infotainment.vehicle.Vehicle2'] <= 1000, 'speed not re-read every second: ' + pollOf['de.bmw.infotainment.vehicle.Vehicle2']);
    // the speed is the one watch with a re-read, and it is needed while hidden: the km count (F315) and the flap rules
    // run in the background, so it keeps its re-reads there (T704, I364: hiddenPoll false only for fields not needed hidden)
    // (the kit's driver watch and the lib's ambient one keep their own options; only Exhaust's own watches are checked)
    assert.ok(pollOf['de.bmw.infotainment.vehicle.CDS'] === undefined, 'the engine broadcasts are re-read');
    assert.notStrictEqual(hiddenOf['de.bmw.infotainment.vehicle.Vehicle2'], false, 'the speed re-read pauses while hidden: the km would stop');
    // a handler the kit calls that throws is the guard's, never the app's end (T690, F205)
    {
        const get0 = settings.get;
        settings.get = () => { throw new Error('pretend fault'); };
        assert.doesNotThrow(() => changes.forEach((f) => f('arm')), 'a setting change that threw ended the app');
        settings.get = get0;
    }
    // a manual G8x's gear comes from the cluster's display data (kit/cluster-gear.js readDisplay): watched, and any value takes
    {
        const DDS = 'de.bmw.infotainment.displaydataserver.DisplayDataServer';
        assert.ok(watchers[DDS] && watchers[DDS].functionalLibraryData, 'the cluster display data is not watched');
        [{ currentGear: 102 }, { currentGear: 3 }, { currentGear: 0 }, {}, null, 'x'].forEach((x) => broadcast(DDS, 'functionalLibraryData', x));
        broadcast('de.bmw.powertrain.Powertrain', 'dataDisplayGearboxSecure', { dummy1: 4, dummy4: 4 });
        broadcast(DDS, 'functionalLibraryData', { currentGear: 101 });
    }
    // the car is on and driving; the screen is not shown yet
    for (let i = 0; i < 8; i++) { drive(3500); await sleep(100); }
    assert.ok(!sent.some((s) => asks(s, '57 74|55 8C|57 9B')), 'exhaust values read with the screen hidden');
    visible('MAIN', true);
    for (let i = 0; i < 30; i++) { drive(3500); await sleep(100); }
    assert.ok(sent.some((s) => asks(s, '57 74')), 'soot not read while shown');
    // a round of reads that throws does not end the reads while the page shows (F249, T347): the next round goes out
    {
        let thrown = false;
        const get0 = settings.get;
        settings.get = (k) => {
            if (!thrown && k === 'demo' && /readLoop/.test(new Error().stack)) { thrown = true; throw new Error('pretend fault'); }
            return get0(k);
        };
        for (let i = 0; i < 20 && !thrown; i++) { drive(3500); await sleep(100); }
        settings.get = get0;
        assert.ok(thrown, 'the pretend fault never reached the read loop');
        const n0 = sent.filter((s) => asks(s, '57 74')).length;
        for (let i = 0; i < 40; i++) { drive(3500); await sleep(100); }
        assert.ok(sent.filter((s) => asks(s, '57 74')).length > n0, 'one round that threw ended the engine values while the page shows');
    }
    assert.ok(sent.some((s) => /^12 22 62 FD/.test(s)), 'no flap probe');
    assert.deepStrictEqual(flapSent(), [], 'opening the app sent a flap command');
    // every page draws, live
    for (let p = 0; p < 11; p++) { await tap('p96tab' + p); await frame(); }
    let cv = await frame();
    assert.ok(cv.targets.some((q) => q.key === 'p96help'));
    // a finger on each Flap button presses that button, not the card's info under it (owner, 20:18: the kit presses
    // the first target under a finger; UI.attach puts the buttons first, UI.pressOrder)
    {
        const UIx = require(path.join(dir, 'garage_ui.js'));
        await tap('p96tab0');          // Home: the flap's buttons (owner 2026-11-27 22:20)
        const fc = await frame();
        const order = UIx.pressOrder(fc.targets.slice());
        ['mode|AUTO', 'mode|OPEN', 'mode|CLOSED'].forEach((k) => {
            const t = fc.targets.filter((q) => q.key === k)[0];
            assert.ok(t, 'no ' + k + ' (' + fc.targets.map((q) => q.key).join(',') + ')');
            const x = t.x + t.w / 2, y = t.y + t.h / 2;
            const hit = order.filter((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h)[0];
            assert.strictEqual(hit.key, k, 'a tap on ' + k + ' presses ' + hit.key);
        });
        const info = fc.targets.filter((q) => /^p96info/.test(q.key))[0];
        const ix = info.x + info.w - 20, iy = info.y + 20;
        assert.ok(/^p96info/.test(order.filter((q) => ix >= q.x && ix < q.x + q.w && iy >= q.y && iy < q.y + q.h)[0].key), 'the (i) does not open the info');
    }
    // no arming any more (owner 2026-12-02 01:52): the buttons work at once
    await tap('p96tab0');
    // armed: AUTO, the rule "Above 3 000 rpm" holds: OPEN; it stops holding: handed back
    settings.set('arm', 'on');
    await tap('mode|AUTO');
    for (let i = 0; i < 8; i++) { drive(3500); await sleep(100); }
    assert.ok(flapSent().some((s) => s === '12 2F 60 FD 03 03 E8'), 'no OPEN: ' + flapSent().join(' | '));
    for (let i = 0; i < 8; i++) { drive(2400); await sleep(100); }
    assert.strictEqual(flapSent()[flapSent().length - 1], '12 2F 60 FD 00', 'not handed back below 2 500 rpm');
    flapSent().forEach((s) => assert.ok(/^12 2F 60 FD (03 03 E8|03 23 28|00)$/.test(s), 'unexpected request ' + s));
    // nothing but reads and the flap ever went out
    // (and the engine's facts: OBD 01 51 the fuel type, 01 85 the AdBlue tank, 06 A0 the misfire monitors for the cylinder count, lib/engine.js; 01 7A, 7B the filter's
    // pressure, 01 3C, 3D the catalysts' temperatures (T33); reads)
    // (and the car's paint code, once: the vehicle order, read only, lib/paints.js detect())
    sent.forEach((s) => assert.ok(/^12 (22|2F) /.test(s) || /^12 01 (51|85|7A|7B|3C|3D)$/.test(s) || s === '12 06 A0' || /^(40|10|60) 22 3F 1[CD]$/.test(s) || /^(10|40) 22 3F 06$/.test(s), 'unexpected request ' + s));
    // the screen left, the engine running: only the filter is read, about every 5 s, and a regeneration is seen (owner
    // 2026-12-16: not one was detected; before, the filter was read only with the app's screen open)
    visible('MAIN', false);
    await sleep(1200);
    const soots = () => sent.filter((s) => asks(s, '57 74')).length, n = soots(), ashes = sent.filter((s) => asks(s, '55 8B')).length;
    assert.ok(!infos.some((s) => /^regeneration started/.test(s)), 'a regeneration before the soot fell');
    for (let i = 0; i < 130; i++) { drive(2400); if (i === 40) sootG = 8.8; await sleep(100); }
    assert.ok(soots() - n >= 2 && soots() - n <= 4, 'the filter with the screen hidden: ' + (soots() - n) + ' reads in 13 s, not one every 5 s');
    assert.strictEqual(sent.filter((s) => asks(s, '55 8B')).length, ashes, 'the ash read with the screen hidden');
    assert.ok(infos.some((s) => /^regeneration started: soot 9\.1 g.*screen closed/.test(s)), 'the regeneration with the screen hidden was not seen: ' + infos.slice(-5).join(' | '));
    // but AUTO keeps working (D25, F34): the load the "Full throttle" rule needs is still asked, and it opens the flap
    const loads = sent.filter((s) => asks(s, '58 13')).length, sentHidden = flapSent().length;
    loadRaw = 128;                // 96 %
    for (let i = 0; i < 25; i++) { drive(2400); await sleep(100); }
    assert.ok(sent.filter((s) => asks(s, '58 13')).length > loads, 'load not read with the screen hidden');
    assert.ok(flapSent().slice(sentHidden).indexOf('12 2F 60 FD 03 03 E8') >= 0, 'Full throttle did not open the flap with the screen hidden: ' + flapSent().slice(sentHidden).join(' | '));
    loadRaw = 40;                 // 30 %: the rule lets go, the car decides again
    for (let i = 0; i < 25; i++) { drive(2400); await sleep(100); }
    assert.strictEqual(flapSent()[flapSent().length - 1], '12 2F 60 FD 00', 'not handed back once the load fell');
    // an M car (F121): the driving mode stays at Comfort (drive() sends 4), M Drive's engine setting goes to Sport plus and
    // back: the "Sport mode" rule opens the flap and lets it go
    const engine = (n) => broadcast('de.bmw.infotainment.misc.MDrive', 'controlDisplayMSystems', { controlDisplayEngineMode: n });
    const beforeM = flapSent().length;
    engine(1);
    for (let i = 0; i < 8; i++) { drive(2400); await sleep(100); }
    assert.strictEqual(flapSent().length, beforeM, 'M Drive in Comfort moved the flap');
    engine(3);
    for (let i = 0; i < 12; i++) { drive(2400); await sleep(100); }
    assert.strictEqual(flapSent()[flapSent().length - 1], '12 2F 60 FD 03 03 E8', 'Sport plus through M Drive did not open the flap');
    engine(1);
    for (let i = 0; i < 12; i++) { drive(2400); await sleep(100); }
    assert.strictEqual(flapSent()[flapSent().length - 1], '12 2F 60 FD 00', 'not handed back once M Drive left Sport');
    // a favourite button as the flap's button (owner 2026-11-27 22:20): opening the app opens the flap
    settings.set('openAction', 'open');
    const opened = flapSent().length;
    visible('MAIN', true);
    await sleep(300);
    assert.strictEqual(flapSent().slice(opened)[0], '12 2F 60 FD 03 03 E8', 'opening the app did not open the flap: ' + flapSent().slice(opened).join(' | '));
    settings.set('openAction', 'none');
    visible('MAIN', false);
    await sleep(300);
    // the PIN lock (lib/pin.js): off by default; on and locked, CLOSE waits for the PIN, AUTO and the favourite button do not
    {
        const pin = async (d) => { for (const k of d.split('')) { await frameWith('p96pin|' + k); await tap('p96pin|' + k); } };
        const gone = async () => { for (const end = Date.now() + 5000; Date.now() < end;) if (!(await frame()).targets.some((q) => /^p96(pin|dlg)/.test(q.key))) return; };
        const closes = () => flapSent().filter((s) => s === '12 2F 60 FD 03 23 28').length;
        const sentBy = async (want, what) => { for (let i = 0; i < 50 && closes() < want; i++) await sleep(100); assert.strictEqual(closes() >= want, true, what); };
        const lockRow = async (i) => { await tap('p96settings'); await frame(); await tap('p96sec|settings|PIN lock'); await frameWith('p96seg|set|pinLock|' + i); await tap('p96seg|set|pinLock|' + i); };
        visible('MAIN', true); drive(2400); await sleep(300);
        await lockRow(1);
        await pin('1234'); await tap('p96dlg|1'); await pin('1234'); await tap('p96dlg|1'); await gone();
        visible('MAIN', false); await sleep(100);
        settings.set('openAction', 'open');
        const byButton = flapSent().length;
        visible('MAIN', true); await sleep(400);
        assert.strictEqual(flapSent()[byButton], '12 2F 60 FD 03 03 E8', 'locked: the favourite button did not open the flap');
        settings.set('openAction', 'none');
        await frameWith('mode|CLOSED');
        const n = closes();
        await tap('mode|CLOSED'); await sleep(1000);
        assert.strictEqual(closes(), n, 'locked: CLOSE was sent without the PIN');
        await pin('4321'); await tap('p96dlg|2'); await sleep(300);
        assert.strictEqual(closes(), n, 'CLOSE was sent after a wrong PIN');
        await pin('1234'); await tap('p96dlg|2');
        await sentBy(n + 1, 'the CLOSE tapped was not sent after the PIN');
        await gone();
        // locked again by leaving: AUTO does not ask
        visible('MAIN', false); await sleep(100); visible('MAIN', true); await frameWith('mode|AUTO');
        await tap('mode|AUTO');
        assert.ok(!(await frame()).targets.some((q) => /^p96pin/.test(q.key)), 'AUTO asked for the PIN');
        assert.ok(!/1234/.test(JSON.stringify(store)) && !infos.some((s) => /1234|4321/.test(s)), 'the PIN is in the settings or the log');
        // off again, with the PIN; the flap back to OPEN for what follows
        await lockRow(0);
        await pin('1234'); await tap('p96dlg|2'); await gone();
        await tap('p96settings'); await frameWith('mode|OPEN'); await tap('mode|OPEN'); await sleep(300);
        assert.ok(!(await frame()).targets.some((q) => /^p96pin/.test(q.key)), 'off: OPEN asked for the PIN');
        visible('MAIN', false); await sleep(300);
    }
    // the flap by a held key (I505), the app closed: nothing read while it is Off; about 2 s, here standing (on the road: exhaust_road.smoke.js)
    {
        const keyReads = () => sent.filter((s) => s === '40 22 E4 B4').length;
        const stand = (kmh) => broadcast('de.bmw.infotainment.vehicle.Vehicle2', 'statusCarSpeed2', { speedVehicleCentreOfGravity: kmh / 0.015625 });
        const go = async (ms, kmh) => { for (let i = 0; i < ms; i += 100) { drive(800); stand(kmh); await sleep(100); } };
        await go(1000, 0);
        assert.strictEqual(keyReads(), 0, 'the wheel\'s keys read with the setting Off');
        settings.set('cancelFlap', 'openclose');
        await go(1200, 0);
        assert.ok(keyReads() > 0, 'the wheel\'s keys not read while standing');
        // a busy computer can lose a read, and a hold may lose too many: held again, up to 4 times
        const hold = async () => {
            const n = flapSent().length;
            for (let i = 0; i < 4 && flapSent().length === n; i++) {
                cancelDown = true; await go(1000, 0);
                assert.strictEqual(flapSent().length, n, 'the flap moved on a short press');
                await go(2500, 0);
                cancelDown = false; await go(1500, 0);
            }
            return flapSent()[n];
        };
        // the other apps are told: the key is taken, a sign may come
        const FS = require('../lib/flapshare'), WK = require('../lib/wheelkey'), at = { tmp: TMP };
        assert.deepStrictEqual(WK.uses(at).map((u) => u.app + ' ' + WK.nameOf(u.key)), ['p96_exhaust Cancel key'], 'the key is not in the shared table');
        assert.deepStrictEqual(FS.asked(at), { show: true, sound: false });
        assert.strictEqual(await hold(), '12 2F 60 FD 03 23 28', 'Cancel held 2 s did not close the open flap');
        await go(300, 0);
        const note = FS.take({ tmp: TMP, ms: 60000 });
        assert.ok(note && note.state === 'closed', 'no sign for the other apps after the hold: ' + JSON.stringify(note));
        assert.strictEqual(await hold(), '12 2F 60 FD 03 03 E8', 'the next hold did not open it');
        settings.set('cancelFlap', 'off');
        await go(1200, 0);
        assert.deepStrictEqual([WK.uses(at).length, FS.asked(at)], [0, null], 'still told to the other apps with the setting Off');
    }
    // the engine off, the screen closed: the engine unit is not asked, so the car can sleep (F82)
    for (let i = 0; i < 12; i++) { drive(0); await sleep(100); }
    {
        const off = soots();
        for (let i = 0; i < 65; i++) { drive(0); await sleep(100); }
        assert.strictEqual(soots(), off, 'the filter read with the engine off');
    }
    drive(2400);
    // demo: every page draws
    settings.set('demo', 'on');
    for (let p = 0; p < 11; p++) { await tap('p96tab' + p); await frame(); }
    // Units (T52): Imperial shows the exhaust temperature in °F on Home and Now, Metric in °C again
    settings.set('units', 'imperial');
    for (const p of [0, 1]) {
        await tap('p96tab' + p);
        drawn.length = 0;
        for (let i = 0; i < 3; i++) await frame();
        assert.ok(drawn.some((s) => /°F/.test(s)), 'Imperial: no °F on page ' + p);
        assert.ok(!drawn.some((s) => /°C/.test(s)), 'Imperial: °C still on page ' + p + ': ' + drawn.filter((s) => /°C/.test(s)).join(' | '));
    }
    settings.set('units', 'metric');
    drawn.length = 0;
    for (let i = 0; i < 3; i++) await frame();
    assert.ok(drawn.some((s) => /°C/.test(s)) && !drawn.some((s) => /°F/.test(s)), 'Metric: not back to °C');
    await tap('p96tab2');
    await tap('addrule');
    cv = await frame();
    assert.ok(cv.targets.some((q) => q.key === 'kind|gear'));
    // Settings, Send a report: what goes in first, then the code; nothing goes to the car for it
    const before = sent.length;
    await tap('p96dlg|0');
    for (let i = 0; i < 15; i++) await frame();
    await tap('p96settings');
    await tap('p96sec|settings|About');   // Send a report sits in Settings, About (D30)
    // the page's fade ends on a Settings section that is not the app's page index (owner's photo 2026-12-04 03:29:
    // the background lay over the section for good, the fade started again every frame)
    { const UIx = require(path.join(dir, 'garage_ui.js')); const until = Date.now() + 450; while (Date.now() < until) await frame();
      assert.strictEqual(UIx.pageProgress(), 1, 'Settings, About: the page fade never ended (' + UIx.pageProgress() + ')'); }
    await tap('p96button|report');
    cv = await frame();
    assert.ok(cv.targets.some((q) => q.key === 'p96button|repmake'), 'no Make QR code on the report page');
    await tap('p96button|repmake');
    cv = await frameWith('p96button|repdone');
    assert.ok(cv.targets.some((q) => q.key === 'p96button|repdone'), 'no Done on the code page');
    await tap('p96button|repdone');
    cv = await frameWith('p96button|report');
    assert.ok(cv.targets.some((q) => q.key === 'p96button|report'), 'Done did not go back to Settings');
    assert.strictEqual(sent.slice(before).filter((s) => !/^[0-9A-F]{2} 22 /.test(s)).length, 0, 'the report sent something to the car (reads, service 22, are fine)');
    const multi = sent.filter((s) => /^12 22 /.test(s) && s.split(' ').length > 4);
    assert.ok(multi.length > 0, 'the exhaust values never went out several in one request (lib/reads.js)');
    assert.ok(multi.every((s) => s.split(' ').length <= 2 + 16), 'more than 8 identifiers in one request');
    console.log('ok   smoke: ' + sent.length + ' requests, flap: ' + flapSent().join(' | '));
    process.exit(0);
})().catch((e) => { console.log('FAIL smoke\n     ' + (e && e.stack || e)); process.exit(1); });
