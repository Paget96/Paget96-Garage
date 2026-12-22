// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// The end of a turn signal (lib/turnside.js TurnOver): the colours of Lights go on again once the car's own turn light is
// over, and once more a moment later. The side itself is in tests/p96_hud_extras.test.js.
//   node tests/turnside.test.js
const assert = require('assert');
const TS = require('../lib/turnside');

// timers on a clock of the test
let t = 0, jobs = [];
const real = [global.setTimeout, global.clearTimeout];
global.setTimeout = (fn, ms) => { const j = { fn, at: t + ms }; jobs.push(j); return j; };
global.clearTimeout = (j) => { jobs = jobs.filter((x) => x !== j); };
const to = (ms) => {
    for (;;) {
        const j = jobs.filter((x) => x.at <= ms).sort((a, b) => a.at - b.at)[0];
        if (!j) break;
        jobs = jobs.filter((x) => x !== j); t = j.at; j.fn();
    }
    t = ms;
};
const L = { controlIndicateDirection: 1 }, OFF = { controlIndicateDirection: 0 };
const run = (steps, end) => {
    t = 0; jobs = [];
    const ran = [], o = new TS.TurnOver(() => ran.push(t));
    steps.forEach((s) => { to(s[0]); o.feed(s[1]); });
    to(end);
    return ran;
};
try {
    assert.deepStrictEqual(run([[0, L], [3000, OFF]], 20000), [4300, 5800], 'once over, and once more');
    assert.deepStrictEqual(run([[0, L], [320, OFF], [640, L], [960, OFF], [1280, L], [1600, OFF]], 20000), [2900, 4400], 'off and on at every flash');
    assert.deepStrictEqual(run([[0, L], [3000, OFF], [3080, OFF]], 20000), [4300, 5800], 'the same message again');
    assert.deepStrictEqual(run([[0, L], [3000, OFF], [5000, L], [8000, OFF]], 20000), [4300, 9300, 10800], 'a new signal before the second time');
    assert.deepStrictEqual(run([[0, L]], 30000), [10000, 11500], 'no off ever came');
    assert.deepStrictEqual(run([[0, L], [25000, OFF]], 40000), [10000, 11500, 26300, 27800], 'a long signal said once, then its off');
    assert.deepStrictEqual(run([[0, OFF], [500, { x: 5 }], [900, null]], 20000), [], 'no signal, nothing');
    console.log('ok   the colours go on again after the turn signal, twice, never while it flashes');
} finally { global.setTimeout = real[0]; global.clearTimeout = real[1]; }
