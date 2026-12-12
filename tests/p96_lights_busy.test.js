// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// The head unit's link turns writes away while it is busy (APP_REQUEST_TEMPORARILY_NOT_ACCEPTED): the colour is asked
// again every second until it is in, and a new colour (the drive mode changed) asked while it is busy is the one that
// lands (owner 2026-12-12: the drive mode colours did not follow the mode, "postoji sansa da nece raditi opet").
//   node tests/p96_lights_busy.test.js
const assert = require('assert');
const { Lights } = require('../apps/p96_lights/lights');

let busyTill = 0;
const diag = { physical: (a, sid, data) => {
    if (Date.now() < busyTill) return Promise.reject(new Error('transport refused: APP_REQUEST_TEMPORARILY_NOT_ACCEPTED'));
    return Promise.resolve([sid + 0x40].concat(data.slice(0, 2)));
} };
const known = [{ bus: 0, nad: 5, name: 'Driver front door line', part: 'upper', x: 0.1, y: 0.3 }];
const rest = (ms) => new Promise((r) => setTimeout(r, ms));
const colour = (rgb) => ({ kind: 'solid', upper: { rgb: rgb, bright: 80 }, lower: { rgb: rgb, bright: 80 } });
(async () => {
    const l = new Lights({ diag: diag, log: { info() {}, warn() {} }, known: known });
    const line = l.lights[0];
    // busy at the start: the colour lands once the link is free, within a second or two, not after 10 s
    busyTill = Date.now() + 1500;
    l.show(colour([255, 0, 0]));
    await rest(300);
    assert.ok(!l._last.has(line), 'nothing taken while busy');
    assert.ok(/TEMPORARILY/.test(l.error || ''), 'says why: ' + l.error);
    await rest(2700);
    assert.deepStrictEqual(l._last.get(line) && l._last.get(line).rgb, [255, 0, 0], 'the colour is in after the link frees');
    assert.strictEqual(l.error, null);
    // the mode changes later while another app is busy on the link: the new colour lands, not the old one
    busyTill = Date.now() + 2500;
    l.show(colour([0, 0, 255]));
    await rest(500);
    l.show(colour([0, 255, 0]));
    await rest(3500);
    assert.deepStrictEqual(l._last.get(line).rgb, [0, 255, 0], 'the last mode\'s colour is in');
    l.stop();
    console.log('ok   a busy link: asked again every second until the colour is in, the newest colour wins');
    process.exit(0);
})().catch((e) => { console.log('FAIL ' + (e.stack || e)); process.exit(1); });
