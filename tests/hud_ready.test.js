// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// T387 (I338, I340): READY on the HUD for a few seconds once the warm-up limit lifts in a drive, and the position asked
// by events only, never with a getter read.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_hud');
const Cold = require(path.join(APP, 'cold'));

{
    const r = new Cold.ReadyFlash();
    assert.strictEqual(r.step(false, 0), false, 'warm from the start: no READY');
    assert.strictEqual(r.step(true, 1000), false, 'cold: no READY');
    assert.strictEqual(r.step(true, 60000), false);
    assert.strictEqual(r.step(false, 61000), true, 'the limit lifted: READY');
    assert.strictEqual(r.step(false, 61000), true, 'asked twice in a frame: the same answer');
    assert.strictEqual(r.step(false, 61000 + Cold.READY_MS - 1), true);
    assert.strictEqual(r.step(false, 61000 + Cold.READY_MS), false, 'gone after its seconds');
    assert.strictEqual(r.step(false, 200000), false, 'once a drive, not again while warm');
    r.step(true, 300000);
    assert.strictEqual(r.step(true, 300100), false);
    r.reset();
    assert.strictEqual(r.step(false, 300200), false, 'a new drive starts warm: nothing');
    console.log('ok   hud ready: READY once the warm-up limit lifts');
}
{
    const src = fs.readFileSync(path.join(APP, 'main.js'), 'utf8');
    assert.ok(src.indexOf('ready: readyFlash.step(!!g.cold, t)') >= 0 && src.indexOf('readyFlash.reset()') >= 0);
    // on the picture: READY where the cold word was, and never over it or over LESS POWER
    const H = require(path.join(APP, 'hud-draw')), { Canvas } = require('../kit/runtime/canvas');
    const words = (o) => { const cv = new Canvas(H.IW, H.IH), out = [], text = cv.text; cv.text = function (s, x, y) { out.push([String(s), x, y]); return text.apply(this, arguments); }; H.draw(cv, Object.assign({ layout: 'drive', gear: 4, rpm: 2000, shift: 6000, redline: 6500, max: 7500, readouts: [] }, o)); return out; };
    const at = (l, re) => l.filter((q) => re.test(q[0]))[0], cold = at(words({ cold: { rpm: 4000, by: 'oil', word: 'COLD OIL', redline: 6500 } }), /^COLD OIL$/), ready = at(words({ ready: true }), /^READY$/);
    assert.ok(cold && ready, 'both are drawn'); assert.deepStrictEqual(ready.slice(1), cold.slice(1), 'drawn in the cold word\'s place');
    assert.ok(!at(words({ ready: true, power: { pct: 12 } }), /^READY$/), 'less power comes first');
    console.log('ok   hud ready: in the frame, drawn where the cold word was');
}
{
    const app = JSON.parse(fs.readFileSync(path.join(APP, 'app.json'), 'utf8'));
    assert.ok(!Object.keys(app.signals).some((k) => /position/i.test(k)) && app.internet === undefined, 'no position and no internet (no maps of our own, owner 2026-12-22)');
    console.log('ok   hud ready: the position and the internet not asked for');
}
