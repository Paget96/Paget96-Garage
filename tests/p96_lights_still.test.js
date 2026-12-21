// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Lights' standing still gate (apps/p96_lights/still.js, F342): an old 0 km/h is no standing still, so the light show,
 * fog strobe and Stealth are held when the speed stops coming, and a show that runs stops. Plain node, Node 8
 * compatible:
 *
 *   node tests/p96_lights_still.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ST = require(path.join(__dirname, '..', 'apps', 'p96_lights', 'still'));

const tests = [];
function test(name, fn) { tests.push([name, fn]); }
const kmh = (k) => ({ speedVehicleCentreOfGravity: Math.round(k / 0.015625) });

test('no reading: not known; 0 fresh: standing; over 3 km/h: moving; 65535: no value', () => {
    let t = 0;
    const g = ST.gate(() => t);
    assert.strictEqual(g.moving(), null);
    assert.strictEqual(g.why(), 'no speed from the car yet');
    g.take(kmh(0));
    assert.strictEqual(g.moving(), false);
    g.take(kmh(30));
    assert.strictEqual(g.moving(), true);
    g.take({ speedVehicleCentreOfGravity: 65535 });
    assert.strictEqual(g.moving(), true, '65535 changes nothing');
    g.take(null);
    assert.strictEqual(g.moving(), true);
});

test('a 0 that is not read again for more than 10 s is no standing still (F342)', () => {
    let t = 1000;
    const g = ST.gate(() => t);
    g.take(kmh(0));
    // the 2 s re-read keeps it fresh
    for (let i = 0; i < 30; i++) { t += 2000; g.take(kmh(0)); }
    assert.strictEqual(g.moving(), false);
    // then the re-read and the change events stop
    t += ST.STALE_MS;
    assert.strictEqual(g.moving(), false, 'still fresh at the limit');
    t += 1;
    assert.strictEqual(g.moving(), null, 'an old 0 still counts as standing');
    assert.strictEqual(g.why(), 'the car\'s speed stopped coming');
    g.take(kmh(0));
    assert.strictEqual(g.moving(), false, 'a new reading counts again');
});

test('stopped(): a fresh valid 0 only; stale, invalid, missing or above 0 is no, also after a 0, and back with the next 0', () => {
    let t = 0;
    const g = ST.gate(() => t), seen = [];
    const at = (dt, v) => { t += dt; if (v !== undefined) g.take(v); seen.push(g.stopped()); };
    const raw = (n) => ({ speedVehicleCentreOfGravity: n });
    at(0);                  // nothing read yet
    at(0, raw(0));
    at(ST.STOP_MS);         // as old as allowed
    at(1);                  // older
    at(60000);              // a minute without a reading
    at(0, raw(0));          // the 2 s re-read of the same 0 counts as new
    at(0, raw(65535));      // invalid after a 0
    at(0, raw(0));
    at(0, raw(NaN));
    at(0, raw(0));
    at(0, {});
    at(0, null);
    at(0, raw(128));        // 2 km/h
    at(0, raw(1));          // creeping
    at(0, raw(0));
    assert.deepStrictEqual(seen, [false, true, true, false, false, true, false, true, false, true, false, false, false, false, true]);
    assert.ok(ST.STOP_MS > 2000, 'longer than the 2 s re-read');
});

test('stopped() with two clocks: the wall clock set back or ahead, or a sleep, ends the 0 for good; a new 0 counts', () => {
    const c = { m: 0, w: 0 }, seen = [];
    const g = ST.gate(() => c.w, () => c.m);
    const at = (dm, dw, v) => { c.m += dm; c.w += dw; if (v !== undefined) g.take({ speedVehicleCentreOfGravity: v }); seen.push(g.stopped()); };
    at(0, 0, 0);                    // a 0
    at(1000, 1500);                 // clocks half a second apart: fine
    at(0, -60000);                  // the wall clock set back a minute
    at(0, 60000);                   // and forward again: that 0 stays gone
    at(0, 0, 0);
    at(0, 10000);                   // asleep 10 s (the steady clock stood still)
    at(0, 0, 0);
    at(1000, 3000);                 // the wall clock set 2 s ahead
    at(0, -2000);
    at(0, 0, 0);
    at(0, -500);                    // the wall clock half a second behind the 0: no
    at(0, 500, 0);
    at(ST.STOP_MS + 500, ST.STOP_MS - 200);  // older than allowed by the steady clock, not by the wall clock: no
    at(0, 0, 0);
    at(ST.STOP_MS + 1, ST.STOP_MS + 1);
    assert.deepStrictEqual(seen, [true, true, false, false, true, false, true, false, false, true, false, true, false, true, false]);
    assert.ok(/STILL\.gate\(now, STILL\.steady\)/.test(fs.readFileSync(path.join(__dirname, '..', 'apps', 'p96_lights', 'main.js'), 'utf8')), 'main.js gives the steady clock');
    const s0 = ST.steady(); assert.ok(typeof s0 === 'number' && ST.steady() >= s0);
});

test('main.js gates on the fresh speed and stops a running show when the speed stops coming', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'apps', 'p96_lights', 'main.js'), 'utf8');
    assert.ok(/statusCarSpeed2: \(v\) => still\.take\(v\)/.test(src), 'the speed goes through the gate');
    assert.ok(/const moving = \(\) => still\.moving\(\);/.test(src));
    assert.ok(!/\bspeed = k \* 0\.015625/.test(src), 'a speed kept without its age');
    assert.ok(/V\.run && armed\(\) && moving\(\) !== false\) stopShow/.test(src), 'a running show is not stopped on an old speed');
    // a BCP_SP21: the lamps' 'parked' reaches allowed(), which asks stopped(); a show and the stalk ask for it before they start
    assert.ok(/allowed\(w === 'fogs' \|\| w === 'parked' \? w : 'lamps'\)/.test(src), 'parked passed through');
    assert.ok(/if \(what === 'parked' && !still\.stopped\(\)\) return/.test(src), 'parked asks stopped()');
    assert.strictEqual((src.match(/allowed\((lamps && )?lamps\.only \? 'parked' : 'lamps'\)/g) || []).length, 2, 'show and stalk start');
});

let failed = 0;
for (const [name, fn] of tests) {
    try { fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack || e)); }
}
console.log(tests.length + ' tests, ' + failed + ' failed');
if (failed) process.exit(1);
