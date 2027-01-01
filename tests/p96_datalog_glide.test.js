// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// Datalog: drawn values (T459, T352, apps/p96_datalog/glide.js): a reading that came within SOON_MS shows at once (the
// gauge's own spring moves it evenly), a slower one in a straight line over half the gap, never past it, drawing only.
//   node tests/p96_datalog_glide.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_datalog');
const { Glide, SOON_MS, MAX_MS } = require(path.join(APP, 'glide'));

{
    const g = new Glide(['rpm']);
    assert.strictEqual(g.step('rpm', 1000, 0), 1000, 'the first reading shows as it is');
    [40, 140, 140 + SOON_MS].forEach((t, i) => assert.strictEqual(g.step('rpm', 2000 + i, t), 2000 + i, 'the car sends quickly: at once'));
    console.log('ok   revs, speed and g show as they come');
}
{
    const g = new Glide(['boost']);
    g.step('boost', 1000, 0);
    assert.strictEqual(g.step('boost', 2000, 200), 1000, 'starts where it was');
    assert(Math.abs(g.step('boost', 2000, 250) - 1500) < 1e-9, 'half way at half the time');
    assert.strictEqual(g.step('boost', 2000, 300), 2000, 'there after half the gap');
    assert.strictEqual(g.step('boost', 2000, 450), 2000, 'never past the reading');
    g.step('boost', 3000, 200 + 390);       // a 390 ms gap: capped
    assert(g.step('boost', 3000, 590 + MAX_MS - 1) < 3000 && g.step('boost', 3000, 590 + MAX_MS) === 3000, 'at most ' + MAX_MS + ' ms');
    assert.strictEqual(g.step('boost', 1000, 3000), 1000, 'after a quiet spell at once');
    console.log('ok   a slower value glides over half its gap, at most ' + MAX_MS + ' ms');
}
{
    const g = new Glide(['rpm']);
    g.step('rpm', 1000, 0);
    g.step('rpm', 2000, 200);               // gliding from 1000
    const mid = g.step('rpm', 2000, 250);
    assert(mid > 1000 && mid < 2000);
    assert.strictEqual(g.step('rpm', null, 260), null, 'gone: shown as gone at once');
    assert.strictEqual(g.step('rpm', 3000, 270), 3000, 'back: as it is');
    assert.strictEqual(g.step('rpm', 3000, 100), 3000, 'the clock set back: no glide');
    console.log('ok   a gone value shows at once');
}
{
    const g = new Glide();
    const v = { rpm: 800, boost: 0.1, gear: 3, tyres: {} };
    assert.strictEqual(g.view(v, 0), v, 'nothing glides: the same object');
    const v2 = Object.assign({}, v, { rpm: 1800 });
    const d = g.view(v2, 200);
    assert.notStrictEqual(d, v2, 'a copy while it glides');
    assert.strictEqual(v2.rpm, 1800, 'the live values are never changed');
    assert.strictEqual(d.rpm, 800);
    assert.strictEqual(d.gear, 3);
    assert.strictEqual(d.tyres, v.tyres);
    assert.strictEqual(g.view(v2, 200 + MAX_MS), v2, 'arrived: the same object again');
    console.log('ok   view(): a copy with the glided values, the live object untouched');
}
{
    const src = fs.readFileSync(path.join(APP, 'main.js'), 'utf8');
    assert(/glide\.view\(m\.fresh\(\)/.test(src), 'main.js draws through the glide');
    assert(/finally \{ if \(raw\) m\.v = raw; \}/.test(src), 'and puts the real values back after the frame');
    console.log('ok   main.js draws the glided values and keeps the real ones');
}
process.exit(0);
