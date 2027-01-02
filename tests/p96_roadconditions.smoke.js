// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
process.env.GARAGE_MENU = 'off';
/**
 * Road Conditions run whole: main.js started with the kit's own modules and a fake head unit that sends the outside
 * temperature, the speed, the steering angle and the sideways acceleration. The clock and the timers run 20 times
 * faster. Checks:
 *
 *   - before the car sends anything the app waits and draws
 *   - a cold, gusty stretch is seen from the signals: ICE RISK, GUSTY, the charts filled
 *   - no request goes to any control unit, the paint code read of lib/ui.js included
 *   - every page, How to use and Settings draw, live and in demo
 *   - no drive data is saved
 *
 *   node tests/p96_roadconditions.smoke.js       (about 10 s)
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const RT = path.join(ROOT, 'kit', 'runtime');
const { Recorder } = require(path.join(RT, 'record'));

const X = 20, realNow = Date.now.bind(Date), T0 = realNow(), realInterval = setInterval;
Date.now = () => T0 + (realNow() - T0) * X;
global.setInterval = (f, ms) => realInterval(f, ms / X);

// <apps>/<app> as on the head unit: lib/units.js looks into every folder beside the app's, which must not be all of Temp
const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'p96rc-')), 'p96_roadconditions');
fs.mkdirSync(dir);
const APP = path.join(ROOT, 'apps', 'p96_roadconditions');
fs.readdirSync(APP).filter((f) => /\.js(on)?$/.test(f)).forEach((f) => fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(APP, f))));
// the shared files under the names the build gives them (tools/build.py LIB), so a file missing there fails here
const map = /^LIB = \{([^}]*)\}/m.exec(fs.readFileSync(path.join(ROOT, 'tools', 'build.py'), 'utf8'))[1], re = /'([^']+)': '([^']+)'/g;
let m;
while ((m = re.exec(map))) fs.writeFileSync(path.join(dir, m[2]), fs.readFileSync(path.join(ROOT, 'lib', m[1])));
fs.mkdirSync(path.join(dir, 'kit'));
fs.readdirSync(RT).forEach((f) => { if (f !== 'mgu.js') fs.symlinkSync(path.join(RT, f), path.join(dir, 'kit', f)); });
fs.symlinkSync(path.join(ROOT, 'salon'), path.join(dir, 'salon'), 'junction');      // the look library, as tools/build.py with_salon puts it
fs.writeFileSync(path.join(dir, 'kit', 'mgu.js'), 'module.exports = { run: (a) => { global.__p96app = a; } };');
fs.mkdirSync(path.join(dir, 'data'));

/* ---------- the pretend car ---------- */
const sent = [], warned = [], watchers = {};
const signals = {
    watch(iface, inst, handlers) {
        const w = watchers[iface] = watchers[iface] || {};
        Object.keys(handlers).forEach((f) => { (w[f] = w[f] || []).push(handlers[f]); });
        return Promise.resolve({ iface: iface, available: true });
    },
    proxy(i) { sent.push('proxy ' + i); return Promise.resolve({ fake: true }); },
    on() { return Promise.resolve(); },
    onAvailable(p, fn) { setTimeout(() => fn(true), 10); return Promise.resolve(); },
    call(p, method) { sent.push('call ' + method); return Promise.resolve('NO_ERROR'); },
};
const store = {}, changes = [];
const settings = { get: (k) => store[k], set: (k, v) => { store[k] = v; changes.forEach((f) => f(k)); }, onChange: (f) => changes.push(f) };
let lastCv = null, visible = null, renderFn = null;
// (the 3D car's file comes with the renderer, not with the app: its absence here is expected)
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
const swapped = (v) => require('../lib/bus').swapBytes(Math.round(v));   // as the car sends it in the field with a checksum (F597)
let k = 0;
function car(c, kmh, swing) {
    k++;
    send('de.bmw.infrastructure.EnvironmentalInformation', 'ExteriorTemperature', { temperatureExterior: (c + 40) * 2 });
    send('de.bmw.infotainment.vehicle.Vehicle2', 'statusCarSpeed2', { speedVehicleCentreOfGravity: kmh / 0.015625 });
    send('de.bmw.chassis.SteeringAngle', 'ActualSteeringAngleDriver', { actualValueSteeringAngleDriver: swapped(32767 + swing * Math.sin(k * 1.7) / 0.04395) });
    send('de.bmw.infotainment.vehicle.CDS2', 'statusLateralAccelerationMassCenter', { lateralAccelerationCentreOfGravity: Math.round(65 / 0.002) });
    send('de.bmw.infotainment.vehicle.Vehicle', 'statusDayNightChangeOver', { dayNightChangeOver: 2 });
}
async function frame() {
    for (let i = 0; i < 40; i++) { lastCv = null; await sleep(20); await renderFn(); if (lastCv) return lastCv; }
    throw new Error('no frame drawn');
}
async function tap(key) {
    const cv = await frame(), t = cv.targets.filter((q) => q.key === key)[0];
    assert.ok(t, 'no target ' + key + ' (' + cv.targets.map((q) => q.key).join(',') + ')');
    t.run();
}
const read = async () => (await frame()).words_.join(' | ');
async function everyPage() {
    const out = [];
    for (let p = 0; p < 3; p++) { await tap('p96tab' + p); out.push(await read()); }
    await tap('p96tab0');
    return out;
}

(async function () {
    require(path.join(dir, 'main.js'));
    await global.__p96app.start(ctx);
    if (visible) visible('MAIN', true);
    assert.ok(/WAITING/.test(await read()), 'not waiting before the first value');
    // 2.5 °C, 110 km/h, the wheel moving: three minutes of the car's time
    for (let i = 0; i < 300; i++) { car(2.5, 110, 6); await sleep(30); }
    const keep = realInterval(() => car(2.5, 110, 6), 30);
    const live = await everyPage();
    assert.ok(/ICE RISK/.test(live[0]) && /GUSTY/.test(live[0]) && /night/.test(live[0]), live[0]);
    assert.ok(!/Collecting/.test(live[1]), live[1]);
    assert.ok(!/none yet/.test(live[2]), live[2]);
    // long past the 6 s after which lib/ui.js asks for the paint code in the apps that may ask
    assert.ok(realNow() - T0 > 7000);
    assert.deepStrictEqual(sent, [], 'a request went out');
    assert.deepStrictEqual(warned, [], 'the log has warnings');
    // a warm, still stretch long enough to leave the 2 minutes behind
    clearInterval(keep);
    for (let i = 0; i < 300; i++) { car(12, 110, 0.5); await sleep(30); }
    assert.ok(/NO WARNING/.test(await read()));
    settings.set('demo', 'on');
    (await everyPage()).forEach((s) => assert.ok(!/NaN|undefined/.test(s), s));
    await tap('p96help'); await read();
    assert.deepStrictEqual(sent, [], 'a request went out');
    const saved = fs.readdirSync(path.join(dir, 'data'));
    saved.forEach((f) => assert.ok(!/temps|points|steerSd/.test(fs.readFileSync(path.join(dir, 'data', f), 'utf8')), 'drive data in ' + f));
    console.log('ok   smoke: ice and gusts seen, no request sent, files saved: ' + (saved.join(', ') || 'none'));
    process.exit(0);
})().catch((e) => { console.log('FAIL smoke\n     ' + (e && e.stack || e)); process.exit(1); });
