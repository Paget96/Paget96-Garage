'use strict';
// lib/bus.js: values the car sends on its own, kept as they come, fresh for 2 s (F109)
const assert = require('assert');
const Bus = require('../lib/bus');
const h = {};
const ctx = { signals: { watch: (i, inst, handlers) => { h[i] = Object.assign(h[i] || {}, handlers); return Promise.resolve({ iface: i }); } } };
const bus = Bus.start(ctx, null, ['pedal', 'boost', 'gLat', 'steer']);
assert.strictEqual(bus.get('pedal'), null, 'nothing before the car sends it');
// the pedal counts once its number has moved like a pedal for 3 s (kit/runtime/pedalcheck.js)
const clock = Date.now; let ahead = 0; Date.now = () => clock() + ahead;
const press = (raw) => { ahead += 160; h['de.bmw.powertrain.AcceleratorPedal'].AngleAcceleratorPedal({ actualValueAngleAcceleratorPedal: raw }); };
press(2000);
assert.strictEqual(bus.get('pedal'), null, 'one number proves nothing');
for (let i = 0; i < 24; i++) press(2000);
assert.strictEqual(Math.round(bus.get('pedal')), 50, 'pedal 2000 x 0.025 = 50 %');
h['de.bmw.infotainment.drivingexcitement.FES'].statusSwitchDriveDynamicSport2({ displayBoostPressure: 120 });
assert.ok(Math.abs(bus.get('boost') - 1.2) < 1e-9, 'boost 120 x 0.01 = 1.2 bar');
h['de.bmw.infotainment.drivingexcitement.FES'].statusSwitchDriveDynamicSport2({ displayBoostPressure: 255 });
assert.ok(Math.abs(bus.get('boost') - 1.2) < 1e-9 || bus.get('boost') === null, '255 is no value');
h['de.bmw.infotainment.vehicle.CDS2'].statusLateralAccelerationMassCenter({ lateralAccelerationCentreOfGravity: 32500 });
assert.ok(Math.abs(bus.get('gLat')) < 0.01, 'raw 32500 is 0 g');
[2840, 320, 3360, 120, 2240, 160, 3680, 640, 2000].forEach(press);
assert.strictEqual(bus.get('pedal'), null, 'a number that jumps is no pedal');
assert.ok(bus.pedalLines().some((l) => /jumped: .*2840 320 3360/.test(l)), 'the raw numbers for a report: ' + bus.pedalLines().join(' | '));
const real = Date.now; Date.now = () => real() + 2500;
assert.strictEqual(bus.get('pedal'), null, 'older than 2 s: gone');
Date.now = real;
// F301: the steering wheel under its second name; the first name with a usable value feeds it for the run
const S = 'de.bmw.chassis.SteeringAngle';
assert.ok(h[S].ActualSteeringAngleDriver && h[S].actualSteeringAngleDriverNoCRC, 'both steering names listened to');
h[S].ActualSteeringAngleDriver({ actualValueSteeringAngleDriver: 65535 });
h[S].actualSteeringAngleDriverNoCRC({ actualValueSteeringAngleDriver: 1000 });
assert.ok(Math.abs(bus.get('steer') - 43.95) < 1e-9, 'NoCRC delivers first: 1000 x 0.04395');
h[S].ActualSteeringAngleDriver({ actualValueSteeringAngleDriver: 2000 });
assert.ok(Math.abs(bus.get('steer') - 43.95) < 1e-9, 'the other name is left alone once one feeds it');
h[S].actualSteeringAngleDriverNoCRC({ actualValueSteeringAngleDriver: 65536 - 1000 });
assert.ok(Math.abs(bus.get('steer') + 43.95) < 1e-9, 'signed: 64536 is -1000 steps');
const h2 = {};
const bus2 = Bus.start({ signals: { watch: (i, inst, handlers) => { h2[i] = Object.assign(h2[i] || {}, handlers); return Promise.resolve({}); } } }, null, ['steer']);
h2[S].ActualSteeringAngleDriver({ actualValueSteeringAngleDriver: 500 });
h2[S].actualSteeringAngleDriverNoCRC({ actualValueSteeringAngleDriver: 3000 });
assert.ok(Math.abs(bus2.get('steer') - 500 * 0.04395) < 1e-9, 'the first name keeps it');
h2[S].ActualSteeringAngleDriver({ actualValueSteeringAngleDriver: 65535 });
assert.strictEqual(bus2.get('steer'), null, '65535 is no value');
// F567: some cars count the steering from the middle at 32767 (raw 32696 straight ahead on a G07)
{
    const near = (a, b) => assert.ok(typeof a === 'number' && Math.abs(a - b) < 1e-6, a + ', want ' + b), K = 0.04395;
    const m = Bus.steerReader();
    near(m(32696), -71 * K); near(m(32767 + 3000), 3000 * K); near(m(32767 - 15000), -15000 * K);
    assert.strictEqual(m(65535), null, 'no value');
    const s = Bus.steerReader();
    near(s(0), 0); near(s(65536 - 1000), -1000 * K); near(s(15000), 15000 * K);
    // one odd number is no value and changes nothing; five in a row are the car's form
    assert.strictEqual(s(32700), null); near(s(1000), 1000 * K);
    for (let i = 0; i < 4; i++) assert.strictEqual(s(32700), null);
    near(s(32700), -67 * K); near(s(32767), 0);
    // each start has its own form
    const h4 = {}, b4 = Bus.start({ signals: { watch: (i, inst, handlers) => { h4[i] = Object.assign(h4[i] || {}, handlers); return Promise.resolve({}); } } }, null, ['steer']);
    h4[S].ActualSteeringAngleDriver({ actualValueSteeringAngleDriver: 32696 });
    near(b4.get('steer'), -71 * K);
}
// T637: no engine runs below 400 rpm, as the kit's car.js; a hybrid's run-down value (160 rpm) reads as stopped
const h3 = {};
const bus3 = Bus.start({ signals: { watch: (i, inst, handlers) => { h3[i] = Object.assign(h3[i] || {}, handlers); return Promise.resolve({}); } } }, null, ['rpm']);
const E = h3['de.bmw.infotainment.vehicle.CDS'] || h3[Object.keys(h3).find((k) => h3[k].statusEngineSpeed2)];
E.statusEngineSpeed2({ actualValueRPMEngineCrankshaft: 640 });
assert.strictEqual(bus3.get('rpm'), 0, '160 rpm after a hybrid engine stops is 0');
E.statusEngineSpeed2({ actualValueRPMEngineCrankshaft: 3200 });
assert.strictEqual(bus3.get('rpm'), 800, '800 rpm idle stays');
E.statusEngineSpeed2({ actualValueRPMEngineCrankshaft: 65535 });
assert.strictEqual(bus3.get('rpm'), null, '65535 is no value');
console.log('ok   bus: pedal, boost, g, freshness, steering under both names, rpm floor');
