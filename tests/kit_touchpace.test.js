// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// The report's Touch line (kit/runtime/touchpace.js): how fast the screen follows a finger, measured on the car.
const assert = require('assert');
const TP = require('../kit/runtime/touchpace');

assert.strictEqual(TP.line(1000), null, 'no finger yet: no line');
let t = 1000;
TP.touch(1, t);
for (let i = 0; i < 100; i++) {
    t += 8; TP.touch(2, t);
    if (i % 2) { t += 2; TP.js(4); TP.frame(t); TP.upload(1 << 20); t += 10; TP.tick(t); TP.behind(i % 5); }
}
TP.touch(3, t);
const L = TP.line(t);
console.log(L);
assert(/^1 drag 1 s, moves \d+\/s, frames \d+\/s, to frame [\d.]+\/[\d.]+\/[\d.]+ ms, to screen [\d./]+, JS 4\/4\/4, renderer 10\/10\/10, pics [\d.]+ MB\/s, loop late \d+, behind [\d./]+ deg \(avg\/p95\/max\)$/.test(L), L);
// what comes while no finger is down is not counted
TP.js(500); TP.behind(90);
assert.strictEqual(TP.line(t + 5000), L, 'no finger: nothing added');
TP.reset();
assert.strictEqual(TP.line(t), null);
console.log('ok   the Touch line');
process.exit(0);
