// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * bench_pushed.js - how late a value the car sends by itself (revs, speed, g, torque) is on Datalog's screen.
 *
 *   node tools/bench_pushed.js [root of another copy, to compare]
 *
 * A pretend car sends its revs every 40, 70, 100 and 150 ms while they swing as on a pull. They go through the app's own
 * parts: the model's 50 ms clock where the copy still waits for it, the glide (glide.js) and the ring's spring (lib/ui.js), drawn
 * 30 times a second. Late = the shift in time at which the drawn curve fits the true one best; step = the largest jump
 * between two frames against the curve's own steepest (1 = perfectly even). The clock is pretended too, so the numbers are
 * the same on every computer. What the car takes before it sends, and the renderer after, is not in it.
 */
const path = require('path'), fs = require('fs');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const Steady = require(path.join(ROOT, 'kit', 'runtime', 'steady'));
let T = 1e6;
Steady.now = () => T;
const { Glide } = require(path.join(ROOT, 'apps', 'p96_datalog', 'glide')), G = require(path.join(ROOT, 'kit', 'runtime', 'gauges'));
const ui = fs.readFileSync(path.join(ROOT, 'lib', 'ui.js'), 'utf8'), LIVE_W = Number(ui.match(/const LIVE_W = (\d+)/)[1]);
const own = (ui.match(/G\.smooth\('fg\|'[^\n]*?f\(o\.value\), ([A-Z_0-9.]+)\)/) || [])[1], RING_W = Number(own) || LIVE_W;
const direct = /m\.fresh\(/.test(fs.readFileSync(path.join(ROOT, 'apps', 'p96_datalog', 'main.js'), 'utf8'));
const TOP = 2600, PERIOD = 3000, rpm = (t) => 3500 + TOP * Math.sin((t / PERIOD) * 2 * Math.PI);
function run(gap, w) {
    const g = new Glide(['rpm']), rows = [];
    let sent = null, model = null, nextCar = T, nextTick = T, nextFrame = T;
    const t0 = T, key = 'b' + gap + '|' + w;
    for (; T < t0 + 15000; T++) {
        if (T >= nextCar) { sent = rpm(T); nextCar += gap; }
        if (T >= nextTick) { model = sent; nextTick += 50; }
        if (T >= nextFrame) { nextFrame += 100 / 3; const x = G.smooth(key, g.step('rpm', direct ? sent : model, T), w); if (T > t0 + 1000) rows.push({ t: T, x }); }
    }
    let best = null, step = 0;
    for (let d = 0; d <= 1000; d += 5) { const e = rows.reduce((s, r) => s + Math.pow(rpm(r.t - d) - r.x, 2), 0); if (!best || e < best.e) best = { e, d }; }
    for (let i = 1; i < rows.length; i++) step = Math.max(step, Math.abs(rows[i].x - rows[i - 1].x) / (rows[i].t - rows[i - 1].t));
    return best.d + ' ms (step ' + (step / (TOP * 2 * Math.PI / PERIOD)).toFixed(2) + ')';
}
console.log((direct ? 'the newest value in every frame' : 'through the 50 ms clock') + ', ring ' + RING_W + ', bars and numbers ' + LIVE_W);
[40, 70, 100, 150].forEach((gap) => console.log('  the car sends every ' + gap + ' ms: ring late ' + run(gap, RING_W) + ', bar and number ' + run(gap, LIVE_W)));
