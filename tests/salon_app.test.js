// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The Salon look in a built app (lib/salonapp.js, salon/), run as the head unit runs it: tools/salon_live.js is its
 * renderer. With the whole screen it is drawn in Salon and answers the finger, the knob and the one back arrow; without
 * it the other look is drawn, and a page nobody touches costs no pictures of its own.
 *
 *   node tests/salon_app.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { build, live } = require('../tools/salon_live');

const dist = build('p96_roadconditions');
if (!dist) { console.log('skip salon_app.test.js: no python'); process.exit(0); }
let failed = 0;
/** One run of the app; h.said(text): that text was asked for since h.fresh(). */
async function test(name, o, fn) {                                // (they run side by side: most of a run is waiting)
    const file = path.join(fs.mkdtempSync(path.join(require('os').tmpdir(), 'salonapp-')), 'texts');
    const h = await live(Object.assign({ dist: dist, full: true, env: { GARAGE_I18N_LOG: file } }, o));
    const texts = () => { try { return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { const v = JSON.parse(l); return Array.isArray(v) ? v[1] : v; }); } catch (e) { return []; } };
    h.texts = texts;
    h.sees = (s) => h.until(() => texts().indexOf(s) >= 0, 'the text "' + s + '"', 20000);
    try {
        await h.until(() => h.frames > 2, 'the first pictures');
        await h.sleep(1200);
        await fn(h);
        assert.deepStrictEqual(h.errors, [], 'nothing went wrong in the app');
        console.log('ok   ' + name);
    } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack || e)); } finally { await h.close(); fs.rmSync(path.dirname(file), { recursive: true, force: true }); }
}
const open = (h) => h.screens.length > 0;

(async () => {
    await Promise.all([
    test('the whole screen is drawn in Salon, and its pages open by a finger', {}, async (h) => {
        assert.strictEqual(h.mode, 'full');
        await h.sees('Side wind');
        assert.ok(h.texts().indexOf('Right now') < 0, 'the other look drew');
        await h.tap(601, 132);
        await h.sees('Outside, the last 30 minutes');
        await h.tap(1745, 132);
        await h.sees('Colour of the room');
        await h.tap(149, 132);                                    // one level up: still in the app
        await h.sleep(600);
        assert.ok(open(h), 'the arrow in Settings leaves the app');
        await h.tap(149, 132);
        await h.until(() => !open(h), 'the arrow on the first page leaves the app');
    }),
    test('the arrow held leaves the app from anywhere', {}, async (h) => {
        await h.tap(1745, 132);
        await h.sees('Colour of the room');
        await h.tap(149, 132, 1000);
        await h.until(() => !open(h), 'left');
    }),
    test('the knob goes from the page shown to the next one and opens it', {}, async (h) => {
        h.knob(1); await h.sleep(200); h.knob(1); await h.sleep(200);
        await h.press();
        await h.sleep(200); h.knob(1); await h.sleep(200);
        await h.press();
        await h.sees('Outside, the last 30 minutes');
    }),
    test('a page left alone draws only what changes, and no picture twice', { keep: true, sets: { demo: 'off' } }, async (h) => {
        await h.sleep(1500);
        const from = h.frames; h.sent.length = 0;
        await h.sleep(2000);
        assert.ok(h.frames - from <= 4, (h.frames - from) + ' pictures in 2 s');
        const pics = h.sent.filter((b) => b.readUInt32LE(0) === 7);
        pics.forEach((b, i) => assert.ok(!i || !b.equals(pics[i - 1]), 'the same picture twice'));
    }),
    test('day, night and the language change while it is open', { sets: { theme: 'light' } }, async (h) => {
        const day = h.last;
        h.set('theme', 'dark'); await h.sleep(1200);
        assert.ok(!h.last.equals(day));
        const night = h.last;
        h.set('language', 'ru'); await h.sleep(1200);
        assert.ok(!h.last.equals(night));
    }),
    test('iDrive 8', { id8: true }, async (h) => { assert.strictEqual(h.mode, 'full'); await h.sees('Side wind'); assert.ok(h.texts().indexOf('Right now') < 0); }),
    test('on a renderer without the whole-screen page, over the HMI', { full: false }, async (h) => { assert.strictEqual(h.mode, 'layer'); await h.sees('Side wind'); assert.ok(h.texts().indexOf('Right now') < 0); }),
    test('the other look where the renderer gives no touch', { touch: false }, async (h) => { await h.sees('Right now'); }),
    ]);
    console.log(failed ? failed + ' failed' : 'all ok');
    process.exit(failed ? 1 : 0);
})();
