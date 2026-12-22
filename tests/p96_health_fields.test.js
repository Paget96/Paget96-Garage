// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health's car fields (F230, T675): every broadcast field Health maps lands on its known value, a no value code is
 * never a number and a field the car never sent is null, never 0. BasicDataSet's gearbox oil hides a 0, 255 or 65535
 * (F277, T668), and every interface in the manifest is optional. Plain node, Node 8 compatible:
 *
 *   node tests/p96_health_fields.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_health');
const FD = require(path.join(APP, 'fields'));
const E = require(path.join(__dirname, '..', 'lib', 'engine'));
const { GearOil } = require(path.join(__dirname, '..', 'lib', 'gearoil'));

let n = 0, failed = 0;
function t(name, fn) {
    n++;
    try { fn(); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); }
}
const NONE = [undefined, null, 'x', NaN, Infinity, -1, {}];

t('engine speed: 3200 raw is 800 rpm, a stopped engine 0, 65535 and odd values none', () => {
    assert.strictEqual(FD.rpm({ actualValueRPMEngineCrankshaft: 3200 }), 800);
    assert.strictEqual(FD.rpm({ actualValueRPMEngineCrankshaft: 1000 }), 0, 'below 400 rpm is stopped');
    assert.strictEqual(FD.rpm({ actualValueRPMEngineCrankshaft: 0 }), 0);
    assert.strictEqual(FD.rpm({ actualValueRPMEngineCrankshaft: 65535 }), null);
    NONE.forEach((x) => assert.strictEqual(FD.rpm({ actualValueRPMEngineCrankshaft: x }), null, String(x)));
    assert.strictEqual(FD.rpm(undefined), null);
    assert.strictEqual(FD.rpm({}), null, 'a field never sent is no value');
    assert.strictEqual(FD.rpm({ actualValueRPMEngineSpeed: 3200 }), null, 'only its own name');
});
t('speed: 6400 raw is 100 km/h, 65534 and 65535 none', () => {
    assert.strictEqual(FD.speed({ speedVehicleCentreOfGravity: 6400 }), 100);
    assert.strictEqual(FD.speed({ speedVehicleCentreOfGravity: 0 }), 0);
    assert.strictEqual(FD.speed({ speedVehicleCentreOfGravity: 65534 }), null);
    assert.strictEqual(FD.speed({ speedVehicleCentreOfGravity: 65535 }), null);
    NONE.forEach((x) => assert.strictEqual(FD.speed({ speedVehicleCentreOfGravity: x }), null, String(x)));
    assert.strictEqual(FD.speed({}), null);
});
t('12 V charge: 0 to 100 %, 101, 255 and odd values none', () => {
    assert.strictEqual(FD.soc({ conditionBatteryChargingCondition: 82 }), 82);
    assert.strictEqual(FD.soc({ conditionBatteryChargingCondition: 0 }), 0);
    assert.strictEqual(FD.soc({ conditionBatteryChargingCondition: 100 }), 100);
    [101, 255].concat(NONE).forEach((x) => assert.strictEqual(FD.soc({ conditionBatteryChargingCondition: x }), null, String(x)));
    assert.strictEqual(FD.soc({}), null);
});
t('outside: 100 raw is 10 °C, 0 is -40 °C, 255 none', () => {
    assert.strictEqual(FD.outside({ temperatureExterior: 100 }), 10);
    assert.strictEqual(FD.outside({ temperatureExterior: 0 }), -40);
    assert.strictEqual(FD.outside({ temperatureExterior: 255 }), null);
    NONE.forEach((x) => assert.strictEqual(FD.outside({ temperatureExterior: x }), null, String(x)));
    assert.strictEqual(FD.outside({}), null);
});
t('engine oil and coolant: 138 raw is 90 °C, 255 none (lib/engine.js)', () => {
    assert.strictEqual(E.engineTemp(138, 'oil'), 90);
    assert.strictEqual(E.engineTemp(138, 'coolant'), 90);
    assert.strictEqual(E.engineTemp(255, 'oil'), null);
    assert.strictEqual(E.engineTemp(undefined, 'coolant'), null);
    assert.strictEqual(E.engineTemp(null, 'oil'), null);
});
t('gearbox oil (BasicDataSet): 128 raw passes as 80 °C, 0, 255, 65535 and odd values hide (T668)', () => {
    assert.strictEqual(FD.gearboxRaw({ valueTemperatureTransmissionOil: 128 }), 128);
    [0, 255, 65535, 7, 209].concat(NONE).forEach((x) => assert.strictEqual(FD.gearboxRaw({ valueTemperatureTransmissionOil: x }), null, String(x)));
    assert.strictEqual(FD.gearboxRaw({}), null);
    // through lib/gearoil.js as main.js feeds it: a car that only ever sends 0 never shows a number
    const g = new GearOil();
    [0, 0, 0].forEach((raw, i) => { const r = FD.gearboxRaw({ valueTemperatureTransmissionOil: raw }); if (r !== null) g.broadcast(r, 60 + i * 20, 1000 + i); });
    assert.strictEqual(g.value(2000), undefined);
    const h = new GearOil();
    [120, 128].forEach((raw, i) => h.broadcast(FD.gearboxRaw({ valueTemperatureTransmissionOil: raw }), 70, 1000 + i));
    assert.strictEqual(h.sure(1500), 80);
});
t('gear: numbers and names to 1..10, -1 reverse, 0 neutral or park, the rest unknown', () => {
    assert.strictEqual(FD.gear(3), 1);
    assert.strictEqual(FD.gear(12), 10);
    assert.strictEqual(FD.gear(1), -1);
    assert.strictEqual(FD.gear(2), 0);
    assert.strictEqual(FD.gear('G6'), 6);
    assert.strictEqual(FD.gear('R'), -1);
    assert.strictEqual(FD.gear('N_OR_P'), 0);
    [0, 13, 255, 'G11', 'toString', 'constructor', null, undefined, NaN].forEach((x) => assert.strictEqual(FD.gear(x), undefined, String(x)));
});
// a 62 DC xx reply with 24 bytes: the wheel at 4, pressure mbar at 5, °C + 50 at 7, target mbar at 8, battery at 15
const rdc = (did, mbar, raw, tgt, wheel, life) => {
    const d = new Array(24).fill(0);
    d[4] = wheel === undefined ? 0xD0 : wheel; d[5] = mbar >> 8; d[6] = mbar & 0xFF; d[7] = raw; d[8] = tgt >> 8; d[9] = tgt & 0xFF; d[16] = life === undefined ? 60 : life;
    return [0x62, did >> 8, did & 0xFF].concat(d);
};
t('tyres by a read: 2300 mbar is 2.3 bar, 70 is 20 °C (not 70 °F), 2500 mbar target is 2.5 bar (T380)', () => {
    assert.deepStrictEqual(FD.rdcWheel(rdc(0xDC98, 2300, 70, 2500), 0xDC98), { wheel: 'FL', bar: 2.3, target: 2.5, temp: 20, life: 60 });
    assert.deepStrictEqual(FD.rdcWheel(rdc(0xDC98, 2300, 255, 0), 0xDC98), { wheel: 'FL', bar: 2.3, target: null, temp: null, life: 60 }, 'only that value');
    assert.strictEqual(FD.rdcWheel(rdc(0xDC98, 2300, 40, 2500), 0xDC98).temp, -10, 'a cold tyre');
    assert.strictEqual(FD.rdcWheel(rdc(0xDC98, 2300, 0, 2500), 0xDC98).temp, null, '-50 °C is no reading');
    [0, 6301, 65535].forEach((p) => assert.strictEqual(FD.rdcWheel(rdc(0xDC98, p, 68, 2500), 0xDC98), null, 'pressure ' + p));
    assert.strictEqual(FD.rdcWheel(rdc(0xDC99, 2300, 68, 2500), 0xDC98), null, 'another sensor\'s reply');
    assert.strictEqual(FD.rdcWheel(rdc(0xDC98, 2300, 68, 2500).slice(0, 26), 0xDC98), null, 'short');
    assert.strictEqual(FD.rdcWheel([0x7F, 0x22, 0x31], 0xDC98), null, 'refused');
    assert.strictEqual(FD.rdcWheel(undefined, 0xDC98), null);
});
t('tyres by a read: the sensor\'s battery as a percentage, in tenths on older units, else nothing', () => {
    [[60, 60], [100, 100], [9, 90], [10, 100], [1, 10], [0, null], [101, null], [64537, null], [undefined, null]].forEach((q) => assert.strictEqual(FD.rdcLife(q[0]), q[1], String(q[0])));
});
t('tyres by a read: each sensor goes to the wheel it names, in any order; none unless all four are there', () => {
    // a 2020 car's order: DC98 front right, DC99 rear left, DC9A front left, DC9B rear right
    const got = {}, all = (ps) => FD.RDC_DIDS.forEach((d, i) => { got[d] = rdc(d, [2350, 2700, 2300, 2750][i], [70, 75, 70, 75][i], [2500, 2900, 2500, 2900][i], ps[i]); });
    all([0xD1, 0xD2, 0xD0, 0xD3]);
    const t4 = FD.rdcTyres(got);
    assert.deepStrictEqual(t4.pressures, { FL: 2.3, FR: 2.35, RL: 2.7, RR: 2.75 });
    assert.deepStrictEqual(t4.targets, { FL: 2.5, FR: 2.5, RL: 2.9, RR: 2.9 });
    assert.strictEqual(t4.temps.RR, 25);
    assert.deepStrictEqual(t4.life, { FL: 60, FR: 60, RL: 60, RR: 60 });
    all([1, 2, 0, 3]); assert.deepStrictEqual(FD.rdcTyres(got).pressures, t4.pressures, 'written as 0 to 3');
    all([0x21, 0x42, 0x10, 0x33]); assert.deepStrictEqual(FD.rdcTyres(got).pressures, t4.pressures, 'as a 2026 car writes them');
    all([0xD1, 0xD2, 0xD1, 0xD3]); assert.strictEqual(FD.rdcTyres(got), null, 'two sensors in one place');
    all([0xD1, 0xD2, 0xFF, 0xD3]); assert.strictEqual(FD.rdcTyres(got), null, 'a sensor that does not know its place');
    all([0xD1, 0xD2, 0xD0, 0xD3]); delete got[0xDC9B];
    assert.strictEqual(FD.rdcTyres(got), null);
    assert.strictEqual(FD.rdcTyres(undefined), null);
    assert.strictEqual(FD.RDC, 0x29);
});
t('the sensor nearest its end is named at 20 % or less', () => {
    const M = require(path.join(APP, 'model.js'));
    assert.strictEqual(M.weakSensor({ FL: 60, FR: 20, RL: 10, RR: 50 }), 'RL');
    assert.strictEqual(M.weakSensor({ FL: 60, FR: 30, RL: null, RR: 50 }), null);
    assert.strictEqual(M.weakSensor(null), null);
});
t('the tyre read is a 22 read only, while shown, after 150 s without the car\'s own pressures', () => {
    const src = fs.readFileSync(path.join(APP, 'main.js'), 'utf8');
    const fn = src.slice(src.indexOf('async function readRdc'), src.indexOf('async function readEngine'));
    assert.ok(/reader\.read\(FD\.RDC, dids\)/.test(fn) && !/physical|write|0x2E|0x31/.test(fn), 'only reader.read');
    assert.ok(/RDC_STALE_MS = 150000, RDC_EVERY_MS = 120000/.test(src));
    assert.ok(/caps\(\)\.rdc === false/.test(fn), 'not asked again after a confirmed refusal');
    const M = require(path.join(APP, 'model'));
    assert.ok(M.pagesFor({ rdc: true }).indexOf(4) >= 0, 'the Tyres page for a car read by DSC');
});
t('main.js reads these fields only through fields.js', () => {
    const src = fs.readFileSync(path.join(APP, 'main.js'), 'utf8');
    ['actualValueRPMEngineCrankshaft', 'speedVehicleCentreOfGravity', 'conditionBatteryChargingCondition', 'temperatureExterior',
        'valueTemperatureTransmissionOil'].forEach((f) => assert.ok(src.indexOf(f) < 0, f + ' read in main.js'));
});
t('every interface in the manifest is optional, none mandatory (F277, T668)', () => {
    const app = JSON.parse(fs.readFileSync(path.join(APP, 'app.json'), 'utf8'));
    Object.keys(app.signals).forEach((i) => assert.ok(String(app.signals[i]._optional || '').length > 5, i + ' not optional'));
    ['mandatory', 'required', 'requiredSignals'].forEach((k) => assert.ok(!(k in app), 'a ' + k + ' list'));
    assert.ok(!app.requires || Object.keys(app.requires).every((k) => !/^de\.bmw|^com\.harman/.test(k)), 'an interface in requires');
});

console.log(n - failed + ' of ' + n + ' passed');
if (failed) process.exit(1);
