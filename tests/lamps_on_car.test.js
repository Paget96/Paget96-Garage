// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The lamps turn with the car (owner 2026-12-10 08:22, video from the car, Lights Shows: "svetla se posebno okrecu
 * posebno auto i sve laguje"). The car on a page as small as Shows' had only its one sharp picture: every new angle
 * waited for it to be made again, the car stood at the angle before, and its lamps, put on the angle asked for, went on
 * round with the finger. Here Lights' own pages are drawn while a finger turns the car, the pictures made beside the
 * frames as on the car (a few ms between two frames), and every frame the lamps must sit on the picture on show.
 *
 * Then the same where the renderer colours the paint itself (OP_P9_CARPAINT): the turning car is drawn with that op, each
 * angle's picture made once whatever is lit, and the lamps still stay on it.
 *
 * The black look has no car turned by the finger there: a tap takes it to the next of its still views. The lamps must be
 * on the view on show through every one of those changes, so both looks are drawn.
 *
 *   node tests/lamps_on_car.test.js
 */
const assert = require('assert');
const UI = require('../lib/ui');
const car3d = require('../lib/car3d');
const REC = require('../kit/runtime/record');
const P = require('../apps/p96_lights/pages');
const PF = require('../apps/p96_lights/profiles');

const now = () => { const t = process.hrtime(); return t[0] * 1e3 + t[1] / 1e6; };
const rest = (ms) => new Promise((done) => { const until = now() + ms; (function on() { if (now() >= until) done(); else setImmediate(on); })(); });
let last = null;
const draw0 = car3d.drawCar;
car3d.drawCar = function () { last = draw0.apply(this, arguments); return last; };
// a picture is known by where it lies in the pack and by its points: a set of still views has one entry for each of 144
// angles over its few pictures, so two entries can be the same picture
const pic = (fr) => fr.b[0] + '|' + JSON.stringify(fr.p);
const act = new Proxy({}, { get: () => () => {} });

async function turn(tab, name, gpu, black) {
    UI.setBlack(!!black);
    const st = { page: 'main', tab: tab, topic: 0, settings: Object.assign({}, P.DEFAULTS), status: 'LIVE', statusColor: 'ok', demo: false, now: Date.now() };
    const v = { armed: true, moving: false, presets: PF.inGroup('Party', { mine: [] }), preset: 0, group: 'Party', mineCount: 0, view: { yaw: 100, pitch: 0, roll: 0 },
        outView: { yaw: 100, pitch: 72 }, beat: 0, flash: { pattern: 'both', rate: 'normal' },
        ambient: { scene: { kind: 'solid', upper: { rgb: P.COLOURS[5][1], bright: 80 }, lower: { rgb: P.COLOURS[5][1], bright: 80 } } }, lamps: { running: null } };
    let apart = 0, cars = 0, gpuOps = 0, taps = 0;
    const views = new Set();
    for (let i = 0; i < 700; i++) {
        // still for a second, then round one way, then fast back the other
        const dy = i < 60 ? 0 : i < 400 ? 3 : i < 600 ? -5 : 0;
        v.view.yaw = (v.view.yaw + dy + 360) % 360; v.outView = { yaw: v.view.yaw, pitch: 72 };
        v.beat = Math.floor(i / 10) % 16; v.beatF = (i / 10) % 16;
        last = null;
        const rec = new REC.Recorder(UI.RW, UI.RH);
        if (gpu) rec.p96 = 1 | 2 | 4 | 8 | 16;
        P.draw(UI.zoom(rec), v, st, i / 60, act);
        if (black && i % 40 === 20) { const t = rec.targets.filter((q) => q.key === 'lcarturn|car')[0]; if (t) { t.run(); taps++; } }
        if (black && last && last.picFr) views.add(pic(last.picFr));
        if (gpu) for (let k = 0; k < rec.n; k++) if (rec.u[k] === 0x50390013) { gpuOps++; break; }
        if (last) { cars++; if (last.picFr && last.lampFr && pic(last.picFr) !== pic(last.lampFr)) apart++; }
        await rest(2);
    }
    assert(cars > 600, name + ': the car was drawn ' + cars + ' times');
    assert.strictEqual(apart, 0, name + ': ' + apart + ' frames the lamps were on another angle than the car');
    if (black && tab) assert(taps > 10 && views.size > 2, name + ', black look: ' + taps + ' taps showed ' + views.size + ' views');
    if (gpu && !black) assert(gpuOps > 300, name + ': the renderer coloured the car in ' + gpuOps + ' frames');
    console.log('ok   ' + name + (black ? ', black look: the lamps stay on the car, ' + views.size + ' views' : ': the lamps stay on the car while a finger turns it') + (gpu ? ' (paint on the GPU, ' + gpuOps + ' frames)' : ''));
}

(async function () {
    if (!car3d.hasSet || !car3d.hasSet('side')) { console.log('skip the car pictures are not here'); process.exit(0); }
    UI.look.live = true;
    await turn(1, 'Shows');
    await turn(0, 'Ambient');
    await turn(2, 'Outside');
    await turn(1, 'Shows', true);
    await turn(2, 'Outside', true);
    await turn(0, 'Ambient', false, true);
    await turn(1, 'Shows', false, true);
    await turn(2, 'Outside', false, true);
    await turn(1, 'Shows', true, true);
    await turn(2, 'Outside', true, true);
    process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
