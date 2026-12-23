// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// What the exhaust flap did after its wheel key (apps/p96_hud/flapmark.js, lib/flapshare.js): on the cluster only while no
// HUD picture is up (F214), there at once because the connection is kept ready, in every sign's words inside the card, and
// on the glass and in our own cluster picture instead when those are up.
const assert = require('assert');
const fs = require('fs'), path = require('path');
const { EventEmitter } = require('events');
const FL = require('../apps/p96_hud/flapmark');
const FS = require('../lib/flapshare');
const RM = require('../apps/p96_hud/regenmark');
const H = require('../apps/p96_hud/hud-draw');
const D = require('../apps/p96_hud/panel-draw');
const PN = require('../apps/p96_hud/panel');
const { Canvas } = require('../kit/runtime/canvas');

const SIGNS = [['open', 'read'], ['open', 'taken'], ['closed', 'read'], ['closed', 'other'], ['auto', 'taken'], ['auto', 'rule'], ['failed', 'answer'], ['failed', 'refused'], ['failed', 'busy'], ['practice', null]]
    .map((x) => FS.words({ state: x[0], why: x[1], mode: 'closed' }))
    .concat(...Object.keys(FS.SIGNS).map((app) => Object.keys(FS.SIGNS[app]).map((k) => FS.words({ app: app, state: k }))));

{
    assert.strictEqual(FL.place('shown', 'on'), 'glass');
    assert.strictEqual(FL.place('off', 'off'), 'cluster', 'the HUD off');
    assert.strictEqual(FL.place('noslot', 'on'), 'cluster', 'a car without a HUD');
    ['wait', 'blocked', 'refused: x', 'dcsm', 'silent', '', 'hidden'].forEach((s) => assert.strictEqual(FL.place(s, 'on'), null, s + ': the HUD may come yet, the cluster stays BMW\'s'));
    console.log('ok   flap sign: the glass, or the cluster only while no HUD picture is up');
}
{
    assert.deepStrictEqual(FL.CARD, RM.CARD, 'on the filter card\'s place, clear of BMW\'s own');
    const cv = new Canvas(FL.CARD.w, FL.CARD.h);
    SIGNS.forEach((w) => {
        [[w.title, 28, 'bold'], [w.sub, 24]].forEach((q) => { const n = cv.textWidth(q[0], q[1], { font: q[2], literal: true }); assert.ok(22 + n <= FL.CARD.w - 8, '"' + q[0] + '" is ' + Math.round(n) + ' wide'); });
        FL.draw(cv, w);
    });
    const a = Buffer.from(FL.draw(cv, SIGNS[0]).d).toString('base64');
    assert.notStrictEqual(a, Buffer.from(FL.draw(cv, SIGNS[2]).d).toString('base64'));
    console.log('ok   flap sign: every sentence fits the card');
}
function fakeRenderer() {
    const cr = new EventEmitter(), live = new Set(), sent = [];
    let ref = 0;
    Object.assign(cr, { ready: false, cuts: true, connect() {}, close() {}, status() {},
        image(o) { live.add(++ref); sent.push(['image', ref, o]); return ref; }, drop(r) { live.delete(r); },
        pixels(r, rects, px) { sent.push(['pixels', r, px.length]); return true; } });
    return { cr, live, sent, come() { cr.ready = true; cr.emit('ready'); } };
}

{
    const m = new FL.FlapMark({ info() {}, warn() {} }), r = fakeRenderer(), up = (s) => r.cr.emit('status', 'dcsm: Dcsm2 available for ' + s + ' s');
    m._client = () => r.cr;
    m.warm(0); r.come(); up(60); m.warm(250);
    m.show(true, SIGNS[0], 500);
    assert.strictEqual(r.live.size, 0, 'the display up 60 s: not yet');
    up(300); m.warm(1000);
    assert.strictEqual(r.live.size, 0, 'ready, and nothing shown');
    m.show(true, SIGNS[0], 1250);
    assert.strictEqual(r.live.size, 1, 'the sign is there on the first ask');
    const img = r.sent.filter((s) => s[0] === 'image').pop()[2];
    assert.ok(img.target === 'panel' && img.z > 5, 'over our other cards');
    const n = r.sent.length;
    m.show(true, SIGNS[0], 1500); assert.strictEqual(r.sent.length, n, 'the same words: nothing sent');
    m.warm(4750); assert.strictEqual(r.live.size, 0, 'gone after its time');
    m.show(true, SIGNS[2], 5000); assert.strictEqual(r.live.size, 1, 'the next one too, without waiting');
    m.show(false, null, 5250); assert.strictEqual(r.live.size, 0); assert.strictEqual(m.says(), 'off', 'the key off: the connection goes');
    console.log('ok   flap sign: the connection kept ready, one layer, only while it is due');
}
{
    const base = { layout: 'drive', speed: 0, unit: 'km/h', gear: 'P', rpm: 800, max: 7000 };
    const pic = (f) => { const cv = new Canvas(H.IW, H.IH); H.draw(cv, f); return Buffer.from(cv.d).toString('base64'); };
    const with0 = pic(Object.assign({ flap: SIGNS[0] }, base));
    assert.notStrictEqual(pic(base), with0, 'on the glass');
    assert.notStrictEqual(pic(Object.assign({ flap: SIGNS[6] }, base)), with0);
    const cv = new Canvas(800, 480);
    SIGNS.forEach((w) => [[w.title, 52, 'bold'], [w.sub, 30]].forEach((q) => assert.ok(cv.textWidth(q[0], q[1], { font: q[2], literal: true }) < 760, q[0])));
    const f = Object.assign({ accent: null }, base);
    assert.notStrictEqual(PN.keyOf('centre', f), PN.keyOf('centre', Object.assign({ flap: SIGNS[0] }, f)), 'our own cluster picture is sent again');
    assert.strictEqual(PN.keyOf('left', f), PN.keyOf('left', Object.assign({ flap: SIGNS[0] }, f)), 'only its middle');
    console.log('ok   flap sign: on the glass and in our own cluster picture');
}
