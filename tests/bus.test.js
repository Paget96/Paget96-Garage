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
// F597: the steering wheel counts up from the middle (32767) and comes twice: plain, and with a checksum, where its two
// bytes come the wrong way round. The same moments in both fields, as a car sent them:
const S = 'de.bmw.chassis.SteeringAngle', K = 0.04395;
const PAIRS = [[7296, 32796], [54143, 32723], [26239, 32614], [2944, 32779]];
const near = (a, b, why) => assert.ok(typeof a === 'number' && Math.abs(a - b) < 1e-6, a + ', want ' + b + (why ? ': ' + why : ''));
PAIRS.forEach((p) => { assert.strictEqual(Bus.swapBytes(p[0]), p[1]); near(Bus.steerDeg(p[1]), (p[1] - 32767) * K); });
near(Bus.steerDeg(32767), 0, 'straight ahead'); near(Bus.steerDeg(32767 - 15000), -15000 * K);
assert.strictEqual(Bus.steerDeg(65535), null, 'no value'); assert.strictEqual(Bus.steerDeg(0), null, 'no wheel turns 1440 degrees');
assert.strictEqual(Bus.steerDeg(Bus.swapBytes(65535)), null, 'no value in both fields');
function steerBus() {
    const hs = {}, log = [], b = Bus.start({ signals: { watch: (i, inst, handlers) => { hs[i] = Object.assign(hs[i] || {}, handlers); return Promise.resolve({}); } } },
        { info: (x) => log.push(x), warn: (x) => log.push(x) }, ['steer']);
    return { b: b, log: log, plain: (r) => hs[S].actualSteeringAngleDriverNoCRC({ actualValueSteeringAngleDriver: r }), crc: (r) => hs[S].ActualSteeringAngleDriver({ actualValueSteeringAngleDriver: r }) };
}
{
    // the wheel turned 2 mm (0.6 degrees), step by step, in both fields: the number moves 0.6 degrees and never jumps
    const q = steerBus(), seen = [];
    q.b.onChange((id, x) => seen.push(x));
    for (let r = 32760; r < 32775; r++) { q.crc(Bus.swapBytes(r)); near(q.b.get('steer'), (Math.max(32760, r - (r > 32760 ? 1 : 0)) - 32767) * K); q.plain(r); near(q.b.get('steer'), (r - 32767) * K); }
    for (let i = 1; i < seen.length; i++) assert.ok(Math.abs(seen[i] - seen[i - 1]) < 0.05, 'a jump of ' + (seen[i] - seen[i - 1]));
    assert.ok(q.log.some((l) => /steer from actualSteeringAngleDriverNoCRC/.test(l)));
    const l = q.b.steerLines();
    assert.ok(/^Steering plain \(shown\), 15 readings, raw: .* 32773 32774$/.test(l[0]), l[0]);
    l.forEach((x) => assert.ok(x.length <= 84, 'fits a report line (90) with six figures of readings: ' + x));
    assert.ok(/^Steering checksum, 15 readings, raw: .* 1408 1664$/.test(l[1]), l[1]);
}
{
    // a car that sends only the field with the checksum: its bytes are turned, a small move stays small
    const q = steerBus();
    PAIRS.forEach((p) => { q.crc(p[0]); near(q.b.get('steer'), (p[1] - 32767) * K); });
    q.crc(65535); assert.strictEqual(q.b.get('steer'), null, 'no value there either');
    q.plain(65535); q.crc(7296); near(q.b.get('steer'), 29 * K, 'a plain field with no value does not hold it back');
}
{
    // the plain field falls silent: the other takes over after 3 s, and hands back at once
    const q = steerBus(), real2 = Date.now; let add = 0; Date.now = () => real2() + add;
    q.plain(33000); q.crc(Bus.swapBytes(34000)); near(q.b.get('steer'), 233 * K, 'never the two mixed');
    add = 2500; q.crc(Bus.swapBytes(34000)); assert.strictEqual(q.b.get('steer'), null, 'old by now, the other still waits');
    add = 3500; q.crc(Bus.swapBytes(34000)); near(q.b.get('steer'), 1233 * K);
    q.plain(34001); near(q.b.get('steer'), 1234 * K); q.crc(Bus.swapBytes(33000)); near(q.b.get('steer'), 1234 * K);
    q.plain(65535); assert.strictEqual(q.b.get('steer'), null, '65535 is no value');
    Date.now = real2;
}
assert.deepStrictEqual(Bus.start({}, null, ['steer']).steerLines(), [], 'nothing to say before the car sent it');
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
