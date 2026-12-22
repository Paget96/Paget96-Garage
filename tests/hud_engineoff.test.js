// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** The HUD of a hybrid driving with its engine off (apps/p96_hud/engineoff.js). node tests/hud_engineoff.test.js */
const assert = require('assert');
const { EngineOff } = require('../apps/p96_hud/engineoff');
const HD = require('../apps/p96_hud/hud-draw');

const e = new EngineOff();
assert.deepStrictEqual(e.step(0, 0, 60), { off: false, quiet: false });
assert.strictEqual(e.step(2900, 0, 60).off, false, 'a moment at 0 is not yet off');
assert.deepStrictEqual(e.step(3000, 0, 60), { off: true, quiet: false });
assert.strictEqual(e.step(8000, 0, 0).off, true, 'stopped at the lights after driving electric: still off');
assert.strictEqual(e.step(20000, 0, 50).quiet, true);
assert.deepStrictEqual(e.step(20050, 900, 50), { off: false, quiet: false }, 'the engine started');
assert.strictEqual(e.step(21000, 0, 0).off, false);
assert.strictEqual(e.step(90000, 0, 0).off, false, 'start/stop at the lights only: as before');
e.reset();
e.step(0, 0, 60);
assert.strictEqual(e.step(30000, null, 60).off, false, 'no value is not an engine that is off');

const rows = [{ label: 'Oil', tone: 'cold' }, { label: 'Water', tone: 'hot' }, { label: 'Speed' }];
assert.deepStrictEqual(EngineOff.trim(rows).map((r) => r.label), ['Water', 'Speed'], 'a hot one stays');

// drawn: OFF in place of the revs where a layout has them as a number, all else as it is
const { Canvas } = require('../kit/runtime/canvas.js'), D = require('../apps/p96_hud/demo');
const pic = (layout, off) => { const c = new Canvas(HD.IW, HD.IH), f = D.frameAt(3600, { redline: 6500, max: 7000, shift: 6200 }); f.layout = layout; f.rpm = 0; f.rpmDigits = 0; f.engineOff = off; HD.draw(c, f); return Buffer.from(c.d); };
const changed = HD.LAYOUTS.filter((l) => !pic(l, true).equals(pic(l, false)));
assert.ok(changed.length >= 1, 'no layout shows it');
console.log('hud_engineoff ok');
