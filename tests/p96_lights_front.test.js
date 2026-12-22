// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** Lights' read of the front light: a module that says FF FF FF gives no colour, it does not shine white (F268). */
const assert = require('assert');
const { Lights } = require('../apps/p96_lights/lights');
const { BUSES } = require('../apps/p96_lights/lin');

const reply = (recs) => { const b = [0x62].concat(BUSES[1].read);
    for (let i = 0; i < 32; i++) b.push.apply(b, recs[i] || [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0, 0, 0, 0]);
    return b; };
const front = (bytes) => Lights.prototype.readFront.call({ blind: false, _stopped: false, bdc: 0x40, kind: undefined, lights: [{ loc: 0x15, bus: 1 }], sleep: () => Promise.resolve(),
    diag: { physical: () => Promise.resolve(reply(bytes)) } }, [0x15]);
const rec = (loc, b, g, r) => [loc, b, g, r, 80, 0, 0, 0, 0, 0];
(async () => {
    const both = await front([rec(0x15, 0x10, 0x20, 0xfe), rec(0x17, 0xff, 0xff, 0xff)]);
    assert.deepStrictEqual(both.lights.map((l) => [l.loc, l.rgb]), [[0x15, [0xfe, 0x20, 0x10]]]);
    assert.strictEqual(await front([rec(0x15, 0xff, 0xff, 0xff)]), null, 'no colour said: nothing is told to the other apps');
    assert.strictEqual((await front([rec(0x15, 0xfe, 0xfe, 0xfe)])).lights.length, 1, 'white is FE FE FE');
    console.log('ok   FF FF FF from a light is no colour');
})().catch((e) => { console.log('FAIL ' + (e.stack || e)); process.exit(1); });
