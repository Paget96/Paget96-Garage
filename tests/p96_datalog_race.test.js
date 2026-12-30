// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// Datalog: the run going on against the best saved one (I528), and the power dial's scale kept over a restart (I525).
//   node tests/p96_datalog_race.test.js
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_datalog'), M = require(path.join(APP, 'maths')), { Model } = require(path.join(APP, 'model')), { RunLog } = require(path.join(APP, 'runs'));
const near = (a, b, e) => assert(typeof a === 'number' && Math.abs(a - b) < e, a + ', want ' + b);

// constant acceleration a: v = a t, d = a t^2 / 2
const saved = (a, step) => { const T = Math.sqrt(2 * 201.168 / a), raw = []; for (let t = step; t <= T + step; t += step) raw.push([t, a * t * 3.6]); return { at: 1, length: 201, result: { d201: T }, raw: raw }; };
{
    const run = saved(4, 0.05), at = (d) => Math.sqrt(2 * d / 4);
    [20, 60, 120, 190].forEach((d) => { near(M.raceGap(run, d, at(d) - 0.3), -0.3, 0.02); near(M.raceGap(run, d, at(d) + 0.5), 0.5, 0.02); });
    assert.strictEqual(M.raceGap(run, 400, 9), null, 'past what the saved run knows'); assert.strictEqual(M.raceGap(null, 10, 1), null); assert.strictEqual(M.raceGap(run, 0, 0), null);
    const gaps = saved(4, 0.05); gaps.raw = gaps.raw.map((q) => [q[0], q[1] / 2]); assert.strictEqual(M.raceGap(gaps, 50, 5), null, 'speeds that do not add up to the length make no race');
    const old = saved(4, 0.2); old.trace = old.raw; delete old.raw; near(M.raceGap(old, 100, at(100)), 0, 0.05);
}
const vals = { runLength: 201 };
const model = (dir) => new Model({ dataDir: dir, settings: { get: (k) => vals[k], set() {} }, demo: () => false, live: () => true });
{
    // through the run log itself: a quicker launch than the saved one is ahead
    const m = model(null), log = m.real = new RunLog({ length: () => 201 });
    log.runs = [saved(3, 0.05)];
    let t = 1000; for (let i = 0; i < 40; i++) { log.sample(t, { speed: 0, speedAt: t }); t += 50; }
    assert.strictEqual(m.raceWords(), '', 'standing: nothing');
    for (let s = 0.05; s < 4; s += 0.05) { log.sample(t, { speed: 4 * s * 3.6, speedAt: t }); t += 50; }
    assert.strictEqual(log.state, 'run');
    const w = m.raceWords(); assert(/^, \d\.\d\d s ahead of your best$/.test(w), w);
    near(Number(w.slice(2, 6)), 4 * Math.sqrt(4 / 3) - 4, 0.12);
    log.runs = []; m._raceT0 = undefined; assert.strictEqual(m.raceWords(), '', 'no saved run: nothing');
}
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p96race-'));
    const a = model(dir), stock = a.powerTop();
    a.v = { power: 900 }; a.powerTop(); a.v = { power: 210 }; a.powerTop();
    a.v = { power: 310 }; a.powerTop(); a.powerTop();
    require(path.join(APP, 'saver')).saver.flush && require(path.join(APP, 'saver')).saver.flush();
    const b = model(dir); b.v = {};
    near(b.powerTop(), 310 * 1.05, 0.6); assert(stock < 310 && a.powerSeen === 310, 'one odd number is not kept');
    fs.readdirSync(dir).forEach((f) => fs.unlinkSync(path.join(dir, f))); fs.rmdirSync(dir);
}
console.log('ok   a live race against the best run, the power scale kept over a restart');
