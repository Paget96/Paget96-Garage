// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// Datalog: the most economical speed (I87), runs beside a GPS meter and the QR text (I91), brake fade (I100, I204), a
// run's verdict (I101) and the gearbox oil not confirmed (I499).   node tests/p96_datalog_economy.test.js
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..'), APP = path.join(ROOT, 'apps', 'p96_datalog');
const UI = require(path.join(ROOT, 'lib', 'ui'));
const { Recorder } = require(path.join(ROOT, 'kit', 'runtime', 'record'));
const EC = require(path.join(APP, 'economy')), MT = require(path.join(APP, 'meter')), BR = require(path.join(APP, 'brakes')), M = require(path.join(APP, 'maths'));
const { Model } = require(path.join(APP, 'model')), P = require(path.join(APP, 'pages'));
const near = (a, b, tol, what) => assert(typeof a === 'number' && Math.abs(a - b) <= tol, what + ': ' + a + ' want ' + b);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dleco'));
const wait = () => { const S = require(path.join(APP, 'saver')).saver; if (S.flush) S.flush(); };

/** Drive steadily: kmh for ms, burning lh, from t; returns the end time. */
function drive(e, t, kmh, lh, ms, more, mode) {
    const v = Object.assign({ speed: kmh, fuelRate: lh, rpm: 1800, gear: 8, gLong: 0, coolant: 92, outside: 12 }, more);
    for (const end = t + ms; t < end; t += 250) e.feed(t, v, mode === undefined ? 'Comfort' : mode);
    return t;
}
const NOW = { temp: 'm', mode: 'Comfort' };

{   // the figures: litres over the kilometres, per band, the lowest is best
    const e = new EC.Economy({});
    let t = drive(e, 0, 65, 65 * 0.055, 150000);
    t = drive(e, t, 85, 85 * 0.049, 150000);
    assert.strictEqual(e.view(NOW).best, null, 'two speeds: still learning');
    assert.strictEqual(e.view(NOW).learning, 1);
    t = drive(e, t, 125, 125 * 0.072, 150000);
    const w = e.view(NOW);
    assert.strictEqual(w.scope, 'now');
    assert.deepStrictEqual(w.bands.map((b) => b.v), [60, 80, 120]);
    near(w.bands[0].per100, 5.5, 0.01, 'at 65'); near(w.best.per100, 4.9, 0.01, 'the best'); assert.strictEqual(w.best.v, 80); assert.strictEqual(w.best.gear, 8);
    // elsewhere the same figures count only as "all"
    assert.strictEqual(e.view({ temp: 'c', mode: 'Comfort' }).scope, 'mode');
    assert.strictEqual(e.view({ temp: 'c', mode: 'Sport' }).scope, 'all');
    console.log('ok   fuel per steady speed, learning until three speeds, the scope said (I87)');
}
{   // what never counts
    const e = new EC.Economy({});
    let t = drive(e, 0, 85, 5, 120000, { coolant: 40 });                   // a cold engine
    t = drive(e, t, 85, undefined, 120000);                                // no fuel rate
    t = drive(e, t, 85, 5, 120000, { rpm: 0 });                            // the engine off
    t = drive(e, t, 20, 2, 120000);                                        // town crawling
    for (let i = 0; i < 480; i++) t = drive(e, t, 60 + (i % 40), 6, 250);  // never steady
    assert.strictEqual(e.view(NOW).km, 0);
    for (let i = 0; i < 200; i++) { e.feed(t, { speed: 85, fuelRate: 5, rpm: 1800, gear: 8, coolant: 90 }, 'Comfort'); t += 5000; }   // gaps
    assert.strictEqual(e.view(NOW).km, 0, 'a gap in the values is no steady driving');
    console.log('ok   cold, engine off, slow, unsteady or missing values never count (I87)');
}
{   // the slope from the sensor: uphill and downhill apart, never in the flat figure
    const e = new EC.Economy({});
    let t = 0;
    [65, 85, 105].forEach((s) => { t = drive(e, t, s, s * 0.05, 120000); });
    t = drive(e, t, 65, 65 * 0.1, 120000, { gLong: 0.04 });
    t = drive(e, t, 65, 65 * 0.02, 120000, { gLong: -0.04 });
    const w = e.view(NOW);
    near(w.bands[0].per100, 5, 0.01, 'flat only');
    // speeding up on the flat is no hill: 60 to 63 km/h over ten seconds feels like 0.0085 g
    const f = new EC.Economy({});
    let v = 60; for (let q = 0; q < 60000; q += 250) { v = 60 + 3 * ((q % 10000) / 10000); f.feed(q, { speed: v, fuelRate: 4, rpm: 1500, gear: 6, gLong: 0.0085, coolant: 90, outside: 12 }, ''); }
    assert(Object.keys(f.cells).every((k) => k.split('|')[2] !== 'h'), 'a gain of speed is not a slope: ' + Object.keys(f.cells));
    console.log('ok   uphill and downhill stand apart (I87)');
}
{   // kept in the file, read back, a broken file starts empty, Start over
    const file = path.join(dir, 'e.json'), e = new EC.Economy({ file: file });
    let t = 0;
    [65, 85, 105].forEach((s) => { t = drive(e, t, s, s * 0.05, 150000); });
    e._save(t, true); wait();
    const b = new EC.Economy({ file: file });
    near(b.view(NOW).km, e.view(NOW).km, 0.01, 'the kilometres back');
    b.clear(); wait();
    assert.strictEqual(new EC.Economy({ file: file }).view(NOW).km, 0);
    fs.writeFileSync(file, '{"cells":{"80|8|f|m|x":[1,"a",2],"bad":[1,2,3]}}');
    assert.strictEqual(new EC.Economy({ file: file }).view(NOW).km, 0);
    fs.writeFileSync(file, 'nonsense');
    assert.strictEqual(new EC.Economy({ file: file }).view(NOW).km, 0);
    console.log('ok   the file: kept, cleared, a broken one is empty (I87)');
}
{   // the meter: three runs, the middle difference, the same length and start only
    const file = path.join(dir, 'm.json'), g = new MT.MeterLog({ file: file });
    const run = (at, s, len, roll) => { const r = { at: at, length: len || 402, rollout: !!roll, result: {} }; r.result[M.finalKey(r.length)] = s; return r; };
    const a = run(1, 13), b = run(2, 13.2), c = run(3, 13.1), d = run(4, 12.9), other = run(5, 9, 201), roll = run(6, 12.7, 402, true);
    g.set(a, 13.1); g.set(b, 13.3);
    assert.strictEqual(g.as(d), null, 'two are not enough');
    g.set(c, 14.6);
    near(g.as(d), 13.0, 1e-9, 'the middle difference, one slip does not matter');
    assert.strictEqual(g.as(other), null); assert.strictEqual(g.as(roll), null, 'rollout apart');
    assert.strictEqual(g.set(d, 20), false, 'too far off: a slip of the finger');
    assert.strictEqual(d.result[M.finalKey(402)], 12.9, 'the run itself never changes');
    wait();
    const again = new MT.MeterLog({ file: file });
    near(again.of(a), 13.1, 1e-9, 'read back');
    again.set(a, null); assert.strictEqual(again.as(d), null, 'left out again');
    assert.strictEqual(MT.runText([['A', '1 s'], ['B', '--'], ['C', '']], 'T'), 'T\nA: 1 s');
    console.log('ok   runs beside a GPS meter, and the text of the code (I91)');
}
{   // brake fade
    const b = new BR.BrakeLog({}), s = (min, dist, g, from) => ({ at: min * 60000, from: from || 100, time: 3, dist: dist, peakG: g === undefined ? 1.1 : g });
    assert.strictEqual(b.fade(), null);
    b.stops = [s(0, 30), s(30, 35), s(32, 35.5)];
    assert.strictEqual(b.fade().stops.length, 2, 'a long rest starts a new row'); assert.strictEqual(b.fade().word, null, 'two are not enough');
    b.stops.push(s(34, 36)); assert.strictEqual(b.fade().word, 'ok');
    b.stops.push(s(36, 37)); assert.strictEqual(b.fade().word, 'warm');
    b.stops.push(s(37, 60, 0.4)); assert.strictEqual(b.fade().word, 'warm', 'a soft stop says nothing');
    b.stops.push(s(38, 140, 1.1, 200)); assert.strictEqual(b.fade().from, 200, 'the last start speed');
    b.stops.pop(); b.stops.push(s(39, 38.5)); assert.strictEqual(b.fade().word, 'fading');
    b.stops[b.stops.length - 1].flatDist = 35; assert.strictEqual(b.fade().word, 'ok', 'as on a flat road');
    console.log('ok   brake fade from hard stops in a row (I100, I204)');
}
{   // the verdict
    const r = (grade, roll) => ({ grade: grade, rollout: !!roll });
    assert.strictEqual(M.verdict(r(0), 0), null); assert.strictEqual(M.verdict(null, 1), null);
    assert.strictEqual(M.verdict(r(0.009), 1).ok, true); assert.strictEqual(M.verdict(r(-0.02), 1).why, 'road too steep'); assert.strictEqual(M.verdict(r(0.02), 1).ok, false);
    assert.strictEqual(M.verdict(r(undefined), 1).why, 'slope not known'); assert.strictEqual(M.verdict(r(0, true), 1).why, 'timed with rollout');
    console.log('ok   valid or not, and why (I101)');
}
{   // the pages
    const mk = (demo) => { const v = { demo: demo ? 'on' : 'off', units: 'metric' }, m = new Model({ settings: { get: (k) => v[k], set: (k, x) => { v[k] = x; } }, demo: () => demo }); m.vals = v; return m; };
    const words = (m) => { const rec = UI.shotRec(Recorder), raw = rec.__raw || rec, out = [], t0 = raw.text; raw.text = function (s) { out.push(String(s)); return t0.apply(raw, arguments); }; P.draw(rec, m, 1); return { out: out, keys: rec.targets.map((q) => q.key), rec: rec }; };
    const tap = (m, key) => { const q = words(m).rec.targets.filter((x) => x.key === key || x.key === 'p96button|' + key)[0]; assert(q, 'a target ' + key); q.run(); };
    // (a card's title is drawn once into a layer of its own, so the texts under it are looked for)
    const has = (m, re) => words(m).out.some((s) => re.test(s));
    const d = mk(true);
    for (let t = 1000; t < 200000; t += 50) d.tick(t);
    d.ui.page = 'Efficiency';
    let w = words(d);
    assert(w.out.indexOf('80 to 90 km/h') >= 0, 'the answer: ' + w.out.join(' | '));
    assert(w.keys.every((k) => !/dlecoclear/.test(k)), 'the demo has nothing to start over');
    d.vals.units = 'imperial';
    assert(words(d).out.some((s) => /mpg/.test(s)), 'miles per gallon');
    d.vals.units = 'metric';
    // brakes: the code and back
    d.ui.page = 'Runs'; d.ui.runsView = 'brakes';
    assert(words(d).out.some((s) => /^Hard stops in a row from 100 km\/h/.test(s)));
    tap(d, 'dlbrqr'); assert(has(d, /^Scan it with/)); tap(d, 'dlbrqr'); assert(has(d, /^Hard stops in a row/));
    // a run in the Log: Charts, Splits, Meter, QR, Charts
    const run = M.sessions(d.log().runs)[0].runs[0];
    d.ui.page = 'Log'; d.ui.logSession = 0; d.ui.logRun = run.at;
    tap(d, 'dlsplits'); assert(has(d, /^Worked out from/));
    tap(d, 'dlsplits'); assert(has(d, /^What your meter showed/));
    const n = d.meter().offset(run).n, had = d.meter().of(run) !== null;
    tap(d, 'dlmtset'); assert.strictEqual(d.meter().offset(run).n, n + (had ? -1 : 1), 'counted, or left out');
    assert.strictEqual(d.realMeter.pairs.length, 0, 'the demo never touches the real ones');
    tap(d, 'dlsplits'); assert(has(d, /^Scan it with/));
    tap(d, 'dlsplits'); assert.strictEqual(!!d.ui.logSplits, false);
    // a real car: no page without a fuel rate; the gearbox oil not confirmed only on Temps and said so
    const r = mk(false);
    Object.assign(r.live, { speed: 0, rpm: 800, oil: 90, coolant: 90, gearboxGuess: 61 });
    for (let t = 1000; t < 3000; t += 50) r.tick(t);
    assert(P.tabsFor(r).indexOf('Efficiency') < 0, 'no fuel rate, no page');
    r.ui.page = 'Temps'; w = words(r);
    assert(w.out.indexOf('Gearbox oil, not confirmed') >= 0 && !r.has('gearbox'), 'marked, and no gearbox value anywhere else');
    r.live.fuelRate = 1.2; for (let t = 3000; t < 5000; t += 50) r.tick(t);
    assert(P.tabsFor(r).indexOf('Efficiency') >= 0);
    r.ui.page = 'Efficiency'; assert(words(r).out.indexOf('Still learning') >= 0);
    console.log('ok   the pages: Efficiency, Brakes and its code, a run\'s meter, Temps');
}
fs.rmSync ? fs.rmSync(dir, { recursive: true, force: true }) : null;
console.log('all passed');
