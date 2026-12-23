// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Every angle of a turn is kept (owner 2026-12-23, in the car: "3D modeli i dalje laguju kad se scrolla prstom, jako kasno
 * odreaguju"). Once the renderer coloured the paint (OP_P9_CARPAINT) an angle took twice the bytes, 37 slots held the 72
 * angles of the side, and each turn made, sent and threw away every angle again: 1074 pictures in 6 s for 72 angles, the
 * app's event loop late by up to 1.7 s on the head unit. Here Lights' Outside page is drawn at the renderer's pace (a frame
 * every 16 ms) while a finger turns the car round and round; after the first two turns no turning picture is made again.
 *
 *   node tests/car3d_turn_kept.test.js
 */
const assert = require('assert');
const UI = require('../lib/ui');
const car3d = require('../lib/car3d');
const REC = require('../kit/runtime/record');
const P = require('../apps/p96_lights/pages');
const PF = require('../apps/p96_lights/profiles');

const now = () => { const t = process.hrtime(); return t[0] * 1e3 + t[1] / 1e6; };
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const act = new Proxy({}, { get: () => () => {} });
let made = 0;
const ask0 = car3d.bake.ask;
car3d.bake.ask = function (key, make, done) {
    const a = [].slice.call(arguments);
    if (/\|s/.test(key)) a[2] = function () { made++; return done.apply(this, arguments); };
    return ask0.apply(this, a);
};

(async function () {
    if (!car3d.hasSet || !car3d.hasSet('side')) { console.log('skip the car pictures are not here'); process.exit(0); }
    UI.look.live = true;
    const st = { page: 'main', tab: 2, topic: 0, settings: Object.assign({}, P.DEFAULTS), status: 'LIVE', statusColor: 'ok', demo: false, now: Date.now() };
    const v = { armed: true, moving: false, presets: PF.inGroup('Party', { mine: [] }), preset: 0, group: 'Party', mineCount: 0, view: { yaw: 100, pitch: 0, roll: 0 },
        outView: { yaw: 100, pitch: 72 }, beat: 0, flash: { pattern: 'both', rate: 'normal' },
        ambient: { scene: { kind: 'solid', upper: { rgb: P.COLOURS[5][1], bright: 80 }, lower: { rgb: P.COLOURS[5][1], bright: 80 } } }, lamps: { running: null } };
    let first = 0, later = 0;
    // still for 2 s, then 4 degrees a frame: a whole turn every 90 frames, five of them
    for (let i = 0; i < 570; i++) {
        if (i === 120) first = made;
        if (i === 300) later = made;
        if (i >= 120) { v.view.yaw = (v.view.yaw + 4) % 360; v.outView = { yaw: v.view.yaw, pitch: 72 }; }
        const rec = new REC.Recorder(UI.RW, UI.RH);
        rec.p96 = 1 | 2 | 4 | 8 | 16;
        const t0 = now();
        P.draw(UI.zoom(rec), v, st, i / 60, act);
        await wait(Math.max(1, 16 - (now() - t0)));
    }
    later = made - later;
    console.log('turning pictures: ' + first + ' before the finger, ' + made + ' in all, ' + later + ' in the last three turns');
    assert(made > 0, 'the turn made its pictures');
    assert(later <= 4, later + ' turning pictures made again in the last three turns (every angle should be kept)');
    console.log('ok   every angle of the turn is kept: turning again makes and sends nothing');
    process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
