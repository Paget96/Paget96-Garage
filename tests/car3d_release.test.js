// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * An app off the screen lets the car's pictures go (lib/ui.js attach, lib/car3d.js release): the last frame's stay, the
 * memory comes back, and opened again the car turns as before.
 *   node tests/car3d_release.test.js
 */
const path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), KIT = path.join(ROOT, 'kit', 'runtime');
const REC = require(path.join(KIT, 'record')), UI = require('../lib/ui'), car3d = require('../lib/car3d');
const { gpu } = require('../tools/bench_gpu');
const g = gpu(ROOT, KIT, false), cv = new REC.Recorder(1600, 520);
const bytes = () => { let n = 0; REC.imageById.forEach((im) => { n += im.w * im.h * 4; }); return n; };
const rest = (ms) => new Promise((r) => setTimeout(r, ms));
const BOX = { x: 200, y: 40, w: 900, h: 420 };
let yaw = 100, R = null;
const frame = () => { cv.reset(); cv.p96 = 31; R = car3d.drawCar(cv, BOX, { yaw: yaw, pitch: 72 }, {}); g.client.frame(cv); };
// frames for ms, the car turning deg a frame; the angles are made beside them
const settle = async (deg, ms) => { for (const end = Date.now() + ms; Date.now() < end;) { yaw = (yaw + deg + 360) % 360; frame(); await rest(4); } };

(async () => {
    if (!car3d.hasSet || !car3d.hasSet('side')) { console.log('skip the car pictures are not here'); process.exit(0); }
    UI.look.live = true;
    await settle(0, 4000); await settle(5, 1000); await settle(0, 1500);
    const full = bytes(), last = new Set(cv.images);
    assert(full > 20 << 20, 'the turn is held: ' + full);
    assert.strictEqual(car3d.release(last), -1, 'not while the car is on a page');

    // through attach: hidden, a minute later the pictures go; shown before that, they stay
    const timers = [], st = global.setTimeout, ct = global.clearTimeout, log = [];
    let vis = null;
    global.setTimeout = (fn, ms) => { if (ms !== 60000) return st(fn, ms); const t = { fn: fn, off: false, unref() {} }; timers.push(t); return t; };
    global.clearTimeout = (t) => { if (t && t.fn) t.off = true; else ct(t); };
    UI.attach({ ui: { onVisible: (f) => { vis = f; } }, display: { last: { frame: { images: last } } }, log: { info: (t) => log.push(t), warn: (t) => log.push('WARN ' + t) }, spec: { id: 'p96_test' } });
    timers.length = 0;
    vis('MAIN', false); vis('MAIN', true);
    assert.strictEqual(timers.length, 1); assert(timers[0].off, 'shown again: nothing goes');
    vis('MAIN', false);
    timers[1].fn();
    assert.strictEqual(timers.length, 3, 'a car drawn just now: it looks again later');
    global.setTimeout = st; global.clearTimeout = ct;
    await rest(10100);
    const rss0 = process.memoryUsage().rss;
    timers[2].fn();
    await rest(1000);
    const left = bytes(), rss1 = process.memoryUsage().rss;
    console.log('pictures ' + (full / 1048576).toFixed(1) + ' MB -> ' + (left / 1048576).toFixed(1) + ' MB, process ' + (rss0 / 1048576).toFixed(0) + ' -> ' + (rss1 / 1048576).toFixed(0) + ' MB; ' + log.join(' | '));
    assert(!log.some((t) => /^WARN/.test(t)), log.join());
    assert(left < full / 4, 'the pictures went');
    last.forEach((id) => assert(REC.imageById.has(id), 'a picture of the last frame stays'));

    // opened again: the first frame has a car, nothing refused or missing, and the turn is made again
    vis('MAIN', true);
    frame();
    assert(cv.images.size > 0, 'a car at once');
    await settle(0, 5000);
    let worst = 0;
    for (let i = 0; i < 144; i++) { yaw = (yaw + 5) % 360; frame(); worst = Math.max(worst, R.off); await rest(4); }
    assert(worst <= 5, 'the car follows after it was let go: ' + worst + ' degrees off');
    assert.strictEqual(g.refused, 0); assert.strictEqual(g.missing, 0);
    assert(bytes() > full / 2, 'the turn is held again');

    // a picture dropped and made again is a new version, so a connection sends it again
    const v = REC.setImage(77, 2, 2, new Uint8Array(16)).ver;
    REC.dropImage(77);
    assert(REC.setImage(77, 2, 2, new Uint8Array(16)).ver > v);
    console.log('ok   off the screen the car\'s pictures go, opened again the car is there and turns');
    process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
