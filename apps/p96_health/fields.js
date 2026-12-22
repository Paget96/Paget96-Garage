// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The car's own broadcast fields Health maps in main.js, each to its value or null (F230: every mapped field is tested
 * against a known value in tests/p96_health_fields.test.js, a no value code is never a number, a field the car never
 * sent is null, never 0). The engine temperatures go through lib/engine.js engineTemp, the tyres through lib/bus.js.
 *
 *   rpm(v)        CDS statusEngineSpeed2: rpm, 0.25 a step, 65535 = no value; below 400 rpm a stopped engine (0)
 *   speed(v)      Vehicle2 statusCarSpeed2: km/h, 1/64 a step, 65534 and up = no value
 *   soc(v)        CDS statusBattery2: the 12 V battery's charge in %, 0 to 100, anything else no value
 *   outside(v)    EnvironmentalInformation ExteriorTemperature: °C, 0.5 a step from -40, 255 = no value
 *   gearboxRaw(v) BasicDataSet basicDataSet: the gearbox oil's raw number (°C + 48) for lib/gearoil.js, or null for
 *                 255, 65535, a 0 the car never filled (F277, T668) or anything outside -40 to 160 °C
 *   gear(x)       VehicleInformation statusGearboxDrive: 1 to 10, -1 reverse, 0 neutral or park, undefined unknown
 */
const ENGINE_STOPPED_RPM = 400;       // a hybrid's stopped engine leaves its run-down value (kit/car.js)
const GEARS = { G1: 1, G2: 2, G3: 3, G4: 4, G5: 5, G6: 6, G7: 7, G8: 8, G9: 9, G10: 10, R: -1, N_OR_P: 0 };
const isNum = (x) => typeof x === 'number' && isFinite(x);

function rpm(v) {
    const r = v && v.actualValueRPMEngineCrankshaft;
    if (!isNum(r) || r < 0 || r >= 65535) return null;
    return r * 0.25 < ENGINE_STOPPED_RPM ? 0 : r * 0.25;
}
function speed(v) {
    const s = v && v.speedVehicleCentreOfGravity;
    return isNum(s) && s >= 0 && s < 65534 ? s * 0.015625 : null;
}
function soc(v) {
    const c = v && v.conditionBatteryChargingCondition;
    return isNum(c) && c >= 0 && c <= 100 ? c : null;
}
function outside(v) {
    const raw = v && v.temperatureExterior;
    return isNum(raw) && raw >= 0 && raw < 255 ? raw * 0.5 - 40 : null;
}
function gearboxRaw(v) {
    const raw = v && v.valueTemperatureTransmissionOil;
    return isNum(raw) && raw >= 8 && raw <= 208 && raw !== 255 ? raw : null;
}
function gear(x) {
    if (isNum(x)) return x >= 3 && x <= 12 ? x - 2 : x === 1 ? -1 : x === 2 ? 0 : undefined;
    return typeof x === 'string' && Object.prototype.hasOwnProperty.call(GEARS, x) ? GEARS[x] : undefined;
}

/*
 * Tyres by a read when the car sends no TPMS values (I313, T380): the tyre pressure function in the brake unit (0x29),
 * 22 DC98 to DC9B, one sensor each, 24 bytes after 62 DC xx: the sensor's number (4 bytes), where it is (4), actual
 * pressure in mbar (5, 6, big endian), temperature (7), the pressure the car asks for in mbar (8, 9), what is left of
 * the sensor's battery (15, 16). Checked against 370 public replies of 2019 to 2026 cars (OBDb, G20 and i cars):
 *  - The temperature is °C plus 50, not °F: over 30 sensors the pressure rises with it as a gas does per °C (about
 *    0.35 % a step), nearly twice what steps of 1 °F would give. Read as °F, a warm tyre at 43 °C showed 34 °C.
 *  - The four identifiers are not the four wheels in order (on some cars DC98 answers for a rear one). Byte 4 says
 *    which: its low half is 0 front left, 1 front right, 2 rear left, 3 rear right; the front two share one target
 *    pressure and the rear two the other in every reply. Two sensors in one place, or a place out of 0 to 3: no value.
 *  - The battery is a percentage in steps of 10 (50 to 100 seen), on older units 0 to 10 in tenths.
 * A pressure of 0 or over 6300 mbar is no value (the whole wheel then), a target likewise only the target, a
 * temperature of 255 or under -40 °C only the temperature.
 */
const RDC = 0x29;
const RDC_DIDS = [0xDC98, 0xDC99, 0xDC9A, 0xDC9B];
const RDC_LEN = 24, RDC_PLACES = ['FL', 'FR', 'RL', 'RR'];
/** What is left of a sensor's battery in % (10 to 100), or null: raw 1 to 10 in tenths, 11 to 100 as it is. */
function rdcLife(raw) {
    if (!isNum(raw) || raw < 1 || raw > 100) return null;
    return raw <= 10 ? raw * 10 : raw;
}
function rdcWheel(r, did) {
    if (!r || typeof r.length !== 'number' || r.length !== 3 + RDC_LEN || r[0] !== 0x62) return null;
    if (did !== undefined && (r[1] !== (did >> 8) || r[2] !== (did & 0xFF))) return null;
    const d = (i) => r[3 + i], u16 = (i) => (d(i) << 8) | d(i + 1);
    const mbar = (i) => { const x = u16(i); return x > 0 && x <= 6300 ? x / 1000 : null; };
    const bar = mbar(5);
    if (bar === null) return null;
    const c = d(7) - 50;
    return { wheel: RDC_PLACES[d(4) & 0x0F] || null, bar: bar, target: mbar(8), temp: c >= -40 && c < 205 ? c : null, life: rdcLife(u16(15)) };
}
/** The four wheels from the replies by identifier: { pressures, temps, targets, life }, or null unless all four are known. */
function rdcTyres(got) {
    const out = { pressures: {}, temps: {}, targets: {}, life: {} };
    const ok = RDC_DIDS.every((did) => {
        const x = rdcWheel(got && got[did], did);
        if (!x || !x.wheel || x.wheel in out.pressures) return false;
        out.pressures[x.wheel] = x.bar; out.temps[x.wheel] = x.temp; out.targets[x.wheel] = x.target; out.life[x.wheel] = x.life;
        return true;
    });
    return ok ? out : null;
}

module.exports = { rpm, speed, soc, outside, gearboxRaw, gear, rdcWheel, rdcTyres, rdcLife, GEARS, ENGINE_STOPPED_RPM, RDC, RDC_DIDS, RDC_LEN };
