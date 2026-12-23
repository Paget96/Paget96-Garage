// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The car group 'pedal' (kit/runtime/car.js, T629): the accelerator angle in % (0.025 a step), held to 0 to 100, a
 * reading outside -2 to 102 % or with no struct is no value; the demo gives it too.
 *
 *   node tests/kit_car_pedal.test.js
 */
const assert = require('assert');
const path = require('path');
const signals = require(path.join(__dirname, '..', 'kit', 'runtime', 'signals'));
const Car = require(path.join(__dirname, '..', 'kit', 'runtime', 'car'));
const Sim = require(path.join(__dirname, '..', 'kit', 'runtime', 'sim'));

const handlers = {};
signals.watch = (iface, ver, fields) => { handlers[iface] = Object.assign(handlers[iface] || {}, fields); return new Promise(() => {}); };
const log = { info() {}, warn() {}, error() {} };
const car = new Car({ log, spec: { config: {} }, signals, settings: { get() {} } }, ['pedal']);
const feed = handlers['de.bmw.powertrain.AcceleratorPedal'] && handlers['de.bmw.powertrain.AcceleratorPedal'].AngleAcceleratorPedal;
assert.ok(feed, 'the pedal is watched');
assert.deepStrictEqual(Car.SIGNALS.pedal, ['de.bmw.powertrain.AcceleratorPedal', 'AngleAcceleratorPedal']);

// nothing until the number has moved like a pedal for 3 s (pedalcheck.js)
const clock = Date.now; let ahead = 0; Date.now = () => clock() + ahead;
const send = (raw) => { ahead += 160; feed({ actualValueAngleAcceleratorPedal: raw, qualifierAngle: 2 }); return car.live.pedal; };
assert.strictEqual(send(2000), undefined, 'one number proves nothing');
for (let i = 0; i < 24; i++) send(2000);
assert.strictEqual(car.live.pedal, 50);
feed({ actualValueAngleAcceleratorPedal: 4060 });
assert.strictEqual(car.live.pedal, 100, '101.5 % is held to 100');
feed({ actualValueAngleAcceleratorPedal: 60000 });
assert.strictEqual(car.live.pedal, 100, 'out of range: no value, the last stays');
feed(null);
assert.strictEqual(car.live.pedal, 100, 'no struct: no value');
feed({ actualValueAngleAcceleratorPedal: 0 });
assert.strictEqual(car.live.pedal, 0);

// Danijel's car, 2026-12-23: the foot held still, the number 71, 8, 84, 3, 56, then 92, 16, 50
const jumps = [71, 8, 84, 3, 56, 4, 92, 16, 50];
for (let k = 0; k < 40; k++) send(jumps[k % jumps.length] * 40);
assert.strictEqual(car.live.pedal, undefined, 'a number that jumps is no pedal, and the last one does not stay');
assert.strictEqual(car.pedal.state, 'jumps');
assert.ok(/qualifierAngle 2/.test(car.pedal.lines()[0]) && /jumped: \d+ \d+ \d+/.test(car.pedal.lines()[1]), car.pedal.lines().join(' | '));
{
    const { PedalCheck } = require(path.join(__dirname, '..', 'kit', 'runtime', 'pedalcheck'));
    const run = (list, every, p, from) => { let t = from || 0, v = null; list.forEach((x) => { v = p.feed(x, { actualValueAngleAcceleratorPedal: x * 40 }, t); t += every; }); return { v, t }; };
    // from the start of a drive nothing of it is ever shown, at any rate the car may send
    [20, 100, 300, 700].forEach((every) => { const p = new PedalCheck(null); let t = 0; for (let k = 0; k < 400; k++) { assert.strictEqual(p.feed(jumps[k % 9], {}, t), null, every + ' ms, reading ' + k); t += every; } });
    // a foot: a slow press, a full stab, blips on the way down the gears, a lift: always shown once good
    const p = new PedalCheck(null), foot = [];
    for (let i = 0; i <= 50; i++) foot.push(i);
    let r = run(foot, 100, p); assert.strictEqual(p.state, 'good');
    r = run([50, 100, 100, 100, 0, 0, 0, 0, 60, 80, 0, 0, 0, 0, 0, 0, 70, 0, 0], 100, p, r.t);
    assert.strictEqual(p.state, 'good', 'a stab and two blips are a foot'); assert.strictEqual(r.v, 0);
    // a wrong verdict does not last: a minute of a steady pedal brings it back; the released pedal alone proves nothing
    const q = new PedalCheck(null); let u = run(jumps.concat(jumps), 100, q); assert.strictEqual(q.state, 'jumps');
    u = run(new Array(800).fill(0), 100, q, u.t); assert.strictEqual(q.state, 'jumps');
    run(new Array(700).fill(30), 100, q, u.t); assert.strictEqual(q.state, 'good');
}
Date.now = clock;

const SimClass = Sim.Sim || Sim;
const s = new SimClass().sample(Date.now());
assert.ok(typeof s.pedal === 'number' && s.pedal >= 0 && s.pedal <= 100, 'the demo gives the pedal: ' + s.pedal);
console.log('ok   pedal group: 0.025 % a step, held to 0 to 100, no value out of range, in the demo');

// T628: the cluster's other gear fields are logged once per new set, so a drive log shows which one says S or M
const said = [];
const car2 = new Car({ log: { info: (m) => said.push(String(m)), warn() {}, error() {} }, spec: { config: {} }, signals, settings: { get() {} } }, ['clusterGear']);
const cg = handlers['de.bmw.powertrain.Powertrain'].dataDisplayGearboxSecure;
cg({ dummy1: 3, dummy2: 0, dummy3: 1, dummy4: 4 });
cg({ dummy1: 4, dummy2: 0, dummy3: 1, dummy4: 4 });
cg({ dummy1: 4, dummy2: 2, dummy3: 1, dummy4: 4 });
const lines = said.filter((m) => m.indexOf('cluster gear fields') === 0);
assert.strictEqual(lines.length, 2, lines.join('\n'));
assert.ok(lines[1].indexOf('"dummy2":2') > 0);
assert.strictEqual(car2.cluster.gear, 4);
console.log('ok   the cluster gear fields other than gear and lever are logged once per new set (T628)');
process.exit(0);
