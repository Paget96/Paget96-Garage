// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The HUD app run whole on a pretend car: main.js started with the kit's own modules and a fake head unit, the glass
 * replaced by a recorder. Checks that main.js starts without an error, that the turn signal, the blind spot and Auto
 * Hold reach the frames for the glass (T771, T785), that a held wheel key switches the HUD on a parked car that sends
 * nothing new and on the road, without the app ever opened (T806), and that nothing is written to the car.
 *
 *   node tests/p96_hud.smoke.js        (Node 8 or newer; about 40 s)
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..'), RT = path.join(ROOT, 'kit', 'runtime'), APP = path.join(ROOT, 'apps', 'p96_hud');
const { Recorder } = require(path.join(RT, 'record'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'p96hud-')), dir = path.join(tmp, 'p96_hud');
fs.mkdirSync(dir); fs.mkdirSync(path.join(dir, 'data')); fs.mkdirSync(path.join(dir, 'kit'));
fs.symlinkSync(path.join(ROOT, 'salon'), path.join(dir, 'salon'), 'junction');      // the look library, as tools/build.py with_salon puts it
fs.readdirSync(APP).filter((f) => /\.js(on)?$/.test(f)).forEach((f) => fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(APP, f))));
const NAMES = { 'cartime.js': 'garage_time.js', 'tile_art_data.js': 'garage_tile_art.js' };
fs.readdirSync(path.join(ROOT, 'lib')).filter((f) => /\.js$/.test(f)).forEach((f) => fs.writeFileSync(path.join(dir, NAMES[f] || 'garage_' + f), fs.readFileSync(path.join(ROOT, 'lib', f))));
fs.readdirSync(RT).forEach((f) => { if (f !== 'mgu.js') fs.symlinkSync(path.join(RT, f), path.join(dir, 'kit', f)); });
fs.writeFileSync(path.join(dir, 'kit', 'mgu.js'), 'module.exports = { run: (a) => { global.__p96app = a; } };');

const watchers = {}, sent = [], logs = [], tasu = [];
let down = null;      // the place in the body unit's key list that is held now
fs.writeFileSync(path.join(dir, 'data', 'wheelkey.json'), JSON.stringify({ key: { at: 7, down: [1], rest: 0 } }));
const signals = {
    watch(iface, inst, handlers) { (watchers[iface] = watchers[iface] || []).push(handlers); return Promise.resolve({ iface: iface, available: true, refresh() {}, shutdown: () => Promise.resolve() }); },
    proxy() { return Promise.resolve({ fake: true }); }, on(p, n, fn) { tasu.push(fn); return Promise.resolve(); }, onAvailable(p, fn) { setTimeout(() => fn(true), 10); return Promise.resolve(); },
    call(p, method, req) {
        sent.push(req);
        const d = Array.prototype.slice.call(req.udsData || []), keys = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        if (down !== null) keys[down] = 1;
        if (req.targetAddress === 0x40 && d[0] === 0xE4 && d[1] === 0xB4) setTimeout(() => tasu.forEach((h) => h({ udsResponse: Buffer.from([0, 0, 0, 0, 0, 0, 0x40, 0, 0, 0x62, 0xE4, 0xB4].concat(keys)) })), 5);
        return Promise.resolve('NO_ERROR');
    },
};
const send = (iface, field, v) => (watchers[iface] || []).forEach((w) => { if (w[field]) w[field](v); });
const store = { hudOn: 'on', hudLayout: 'drive' }, changes = [];
const settings = { get: (k) => store[k], set: (k, v) => { store[k] = v; changes.forEach((f) => f(k)); }, onChange: (f) => changes.push(f) };
const visible = [];
const say = (s) => logs.push(String(s));
const ctx = {
    log: { info: say, warn: say, error: say }, settings: settings, signals: signals, dataDir: path.join(dir, 'data'),
    spec: JSON.parse(fs.readFileSync(path.join(APP, 'app.json'), 'utf8')),
    ui: { image: () => Promise.resolve(), onClick() {}, onVisible(f) { visible.push(f); }, isVisible: () => false }, canvas: (w, h) => new Recorder(w, h),
    loop: () => ({ kick() {} }), onTab() {}, hideButton() {},
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const G = require(path.join(dir, 'glass.js'));
let last = null;
G.Glass.prototype.show = function (mode, place, f) { this.mode = mode; if (f) last = f; };
const LIGHT = 'de.bmw.body.Light', V2 = 'de.bmw.infotainment.vehicle.Vehicle2', CDS = 'de.bmw.infotainment.vehicle.CDS';
const drive = (kmh) => { send(CDS, 'statusEngineSpeed2', { actualValueRPMEngineCrankshaft: 2000 * 4 }); send(V2, 'statusCarSpeed2', { speedVehicleCentreOfGravity: kmh / 0.015625 }); };
process.on('unhandledRejection', (e) => { console.error(e); process.exit(1); });

(async () => {
    require(path.join(dir, 'main.js'));
    await global.__p96app.start(ctx);
    // the car on for long enough that the HUD's start gate opens
    for (let i = 0; i < 400 && !last; i++) { send('de.bmw.infrastructure.VehicleCondition', 'vehicleCondition', 10); drive(80); await sleep(100); }
    assert.ok(last, 'no frame for the glass:\n' + logs.join('\n'));
    assert.strictEqual(last.arrows, null); assert.strictEqual(last.blind, null); assert.strictEqual(last.hold, false);
    // said once with its repeat 80 ms later, as a G23 does: it flashes on
    const R = { controlIndicateDirection: 'DAUER_BLINKEN_RECHTS_EIN', activeFunctionIndicateDirection: 'DAUERBLINKEN_RECHTS' };
    send(LIGHT, 'StatusFunctionsIndicators', R); await sleep(80); send(LIGHT, 'StatusFunctionsIndicators2', R);
    let on = 0, off = 0;
    for (let i = 0; i < 80; i++) { drive(80); await sleep(50); assert.ok(last.arrows, 'the arrow went out after ' + i * 50 + ' ms'); if (last.arrows.right === 'lit') on++; else off++; }
    assert.ok(on > 25 && off > 25, 'lit ' + on + ', dark ' + off);
    send(LIGHT, 'StatusFunctionsIndicators', { controlIndicateDirection: 'BLINKEN_AUS', activeFunctionIndicateDirection: 'BLINKEN_AUS' });
    send('de.bmw.dass.driverassistanceapplications.LateralCollisionAvoidance', 'lateralCollisionAvoidanceQualifiers', { qualifierLaneChangeWarning: 1, statusLaneChangeWarning: { statusLaneChangeWarningLeft: 1, statusLaneChangeWarningRight: 0 } });
    await sleep(150);
    assert.strictEqual(last.arrows, null); assert.deepStrictEqual(last.blind, { left: 'warn', right: null });
    // a speed bump ahead, then a traffic warning with the car's own distance; nothing at a standstill (T783)
    send('de.bmw.dass.DisplayForesight', 'displayForesight', { dispForesightEvent: 26, dispSpeedForesightDistance: 180 }); await sleep(100);
    assert.deepStrictEqual(last.hazard, { text: 'SPEED BUMP', dist: null, unit: null });
    send('de.bmw.infotainment.navigation.trafficwidget.TrafficWidget', 'trafficWidgetPanel', { trafficSituationAroundPosition: { trafficEvents: [{ isWarning: true, eventTextCause: 'Rough road', formattedDistance: { distance: '200', unit: 'METER' } }] } }); await sleep(100);
    assert.deepStrictEqual(last.hazard, { text: 'Rough road', dist: '200', unit: 'm' });
    for (let i = 0; i < 5; i++) { drive(0); await sleep(50); }
    send('de.bmw.chassis.VehicleStabilizationManagement', 'StandStillFunction', { statusAutoH: 2 });
    await sleep(150);
    assert.strictEqual(last.hold, true); assert.strictEqual(last.blind, null); assert.strictEqual(last.hazard, null);
    settings.set('holdMark', false); await sleep(100); assert.strictEqual(last.hold, false);
    // around BMW's own content: our speed goes, a call's time and the cruise speed come
    assert.ok(!last.around && last.readouts.some((r) => r.label === 'Speed'));
    settings.set('aroundBmw', true);
    send('de.bmw.infotainment.displaydataserver.DisplayDataServer', 'functionalLibraryData', { ldmSymColor: 'LDM_ACTIVE', cruiseCtrlSpeedHUD: 90 });
    send('de.bmw.infotainment.connectivity.telephony.ConnectivityAggregator', 'aggregatedCallState', 'DISCONNECTED');
    send('de.bmw.infotainment.connectivity.telephony.ConnectivityAggregator', 'aggregatedCallState', 'ACTIVE'); drive(0); await sleep(150);
    assert.strictEqual(last.around, true); assert.ok(!last.bare && !last.readouts.some((r) => r.label === 'Speed'));
    assert.deepStrictEqual(last.slots, [{ kind: 'call', text: '0:00', unit: null, dim: false }, { kind: 'cruise', text: '90', unit: 'km/h', dim: false }]);
    settings.set('aroundBmw', false); await sleep(100); assert.ok(!last.around);
    // opened from a favourite button (When the app opens): the HUD goes, comes back, and says so on the glass
    const open = () => { visible.forEach((f) => f('MAIN', true)); visible.forEach((f) => f('MAIN', false)); };
    open(); assert.strictEqual(store.hudOn, 'on', 'off by default');
    settings.set('openAction', 'layout'); open(); assert.strictEqual(store.hudLayout, 'track'); await sleep(500);
    assert.strictEqual(last.flap.title, 'Layout: Track');
    settings.set('openAction', 'onoff'); open(); assert.strictEqual(store.hudOn, 'off'); open(); assert.strictEqual(store.hudOn, 'on');
    // the wheel key picked before this start, the app closed: nothing is asked while the setting is off
    const keyAsks = () => sent.filter((q) => q.targetAddress === 0x40 && q.udsData && q.udsData[0] === 0xE4).length;
    const held = async (ms, kmh) => { for (const q of [[1200, null], [ms, 7], [1200, null]]) { down = q[1]; for (let i = 0; i < q[0]; i += 100) { if (kmh) drive(kmh); await sleep(100); } } };
    settings.set('openAction', 'none'); assert.strictEqual(keyAsks(), 0);
    settings.set('hudKey', 'onoff');
    // parked, ignition on, engine off: the speed was said once and then nothing for longer than any value stays fresh
    send('de.bmw.infrastructure.VehicleCondition', 'VehicleCondition', { statusConditionVehicle: 7 });
    send(V2, 'statusCarSpeed2', { speedVehicleCentreOfGravity: 0 }); await sleep(4000);
    await held(2200, 0); assert.strictEqual(store.hudOn, 'off', 'a silent parked car: the HUD goes\n' + logs.slice(-8).join('\n'));
    await held(2200, 0); assert.strictEqual(store.hudOn, 'on', 'and comes back');
    await held(500, 0); assert.strictEqual(store.hudOn, 'on', 'a tap does nothing');
    // on the road the same
    send('de.bmw.infrastructure.VehicleCondition', 'VehicleCondition', { statusConditionVehicle: 10 });
    await held(2200, 90); assert.strictEqual(store.hudOn, 'off', 'driving: the HUD goes');
    await held(2200, 90); assert.strictEqual(store.hudOn, 'on');
    send('de.bmw.infrastructure.VehicleCondition', 'VehicleCondition', { statusConditionVehicle: 3 }); await sleep(600);
    const asks = keyAsks(); await held(2200, 0); assert.strictEqual(keyAsks(), asks, 'the ignition off: not asked'); assert.strictEqual(store.hudOn, 'on');
    sent.forEach((q) => assert.ok([0x22, 0x01, 0x06, 0x09, 0x19, 0x3E].indexOf(q.serviceID) >= 0, 'not a read: ' + q.serviceID));
    const bad = logs.filter((s) => /TypeError|ReferenceError|is not a function/.test(s));
    assert.deepStrictEqual(bad, []);
    console.log('p96_hud.smoke: ok');
    process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
