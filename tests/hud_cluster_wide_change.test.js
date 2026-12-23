// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// The change from our usual dials to the phone's map across the cluster and back (apps/p96_hud/panel.js): one whole set of
// dials is up in every picture, nothing is left behind, our own cap holds, an older renderer or a refusal changes nothing.
const assert = require('assert'), EventEmitter = require('events');
const D = require('../apps/p96_hud/panel-draw'), W = require('../apps/p96_hud/cluster-wide');
const PN = require('../apps/p96_hud/panel');
const NAMES = ['left', 'centre', 'right'];
const F = { look: 'steel', speed: 87, speedUnit: 'km/h', limit: { value: 90 }, rpm: 2900, max: 7000, redline: 6500, cold: { rpm: 4200 }, oil: 62, coolant: 89, outside: 7, tempUnit: '°C', mode: 'Sport', modeClass: 'sport' };

/* ---- the change of the two sets ---- */
function rig(flags) {
    const cr = new EventEmitter(), L = new Map(), log = [], sent = []; let ref = 0;
    Object.assign(cr, { ready: false, targets: 'panel:1920x720', cuts: true, hosts: true, layouts: true, hostedNow: false, connect() {}, close() {}, status() {},
        image(o) { L.set(++ref, { o: Object.assign({}, o), have: false }); log.push(['image', ref]); return ref; }, set(r, o) { Object.assign(L.get(r).o, o); }, drop(r) { L.delete(r); },
        pixels(r, rects, px) { const l = L.get(r); assert.ok(l, 'pixels for a layer that is there'); l.have = true; if (!rects) l.first = px[3]; sent.push([cr.t, px.length, !rects, r]); return true; },
        host(at, src, card, layout) { log.push(['host', layout || 'middle']); }, unhost() { cr.hostedNow = false; log.push(['unhost']); }, cutout() {}, uncut() {} }, flags || {});
    const p = new PN.Panel({ info() {}, warn() {} }); p._client = () => cr;
    const shown = () => Array.from(L.values()).filter((l) => l.o.z === 0 && l.o.visible !== false), region = (l) => l.o.x + ',' + l.o.w;
    const state = { t: 0 };
    const dialsUp = (s) => { const R = D.regionsOf(s), want = NAMES.map((n) => R[n].x + ',' + R[n].w).sort(); return JSON.stringify(shown().map(region).sort()) === JSON.stringify(want) && shown().every((l) => l.have); };
    const run = (ms, f, each) => { for (const e = state.t + ms; state.t < e;) { state.t += 70; cr.t = state.t; p.show(true, f(state.t), state.t); if (each) each(); assert.ok(L.size <= 8, 'at most 8 layers: ' + L.size); } };
    p.show(true, F, 0); cr.ready = true; cr.emit('ready'); cr.emit('status', 'dcsm: Dcsm2 available for 300 s');
    return { p, cr, L, log, sent, run, dialsUp, shown };
}
const drive = (map, more) => (t) => Object.assign({}, F, { speed: 60 + (t / 40) % 100, rpm: 2000 + (t % 3000), map: map }, more || {});
const IN = { live: true, inside: true }, OUT = { live: false, inside: false }, sized = (m, s) => Object.assign({ size: s }, m);
['steel', 'theme'].forEach((look) => Object.keys(W.SHAPES).forEach((size) => {
    const r = rig(), more = { look: look }; r.p.faces.now(Object.assign({}, F, more, { speedUnit: 'km/h' }));
    r.run(6000, drive(sized(OUT, size), more)); assert.ok(r.dialsUp('dials'), 'our dials first'); assert.strictEqual(r.log.filter((x) => x[0] === 'host').length, 0); assert.strictEqual(r.p.mapSays(), 'none');
    const one = () => assert.ok(r.dialsUp('dials') || r.dialsUp(size), 'one whole set is up, every picture');
    r.run(3000, drive(sized(IN, size), more), one); assert.deepStrictEqual(r.log.filter((x) => x[0] === 'host').map((x) => x[1]), ['p96_hud/' + size]); assert.ok(r.dialsUp('dials'), 'the place not given yet: our dials stay'); assert.strictEqual(r.p.mapSays(), 'wait');
    r.cr.hostedNow = true; r.p.faces.now(Object.assign({}, F, more, { shape: size }));
    r.run(8000, drive(sized(IN, size), more), one); assert.ok(r.dialsUp(size), size + ' is up'); assert.strictEqual(r.p.mapSays(), 'on'); assert.strictEqual(r.L.size, 5, 'ground, veil, three regions');
    assert.ok(Array.from(r.L.values()).some((l) => l.o.exclusive === true), 'BMW\'s own dials not under it');
    // a moment without the map changes nothing; gone, our dials are back, and it is not tried again at once
    r.run(1500, drive(sized(OUT, size), more), one); assert.ok(r.dialsUp(size)); r.run(500, drive(sized(IN, size), more), one);
    r.run(9000, drive(sized(OUT, size), more), one); assert.ok(r.dialsUp('dials'), 'gone: our dials'); assert.strictEqual(r.L.size, 4, 'nothing left behind'); assert.strictEqual(r.p.asked, false);
    const hosts = r.log.filter((x) => x[0] === 'host').length;
    r.run(5000, drive(sized(IN, size), more), one); assert.strictEqual(r.log.filter((x) => x[0] === 'host').length, hosts, 'not at once'); r.run(16000, drive(sized(IN, size), more), one); assert.strictEqual(r.log.filter((x) => x[0] === 'host').length, hosts + 1);
    // the other size: over our dials
    const other = size === 'edge' ? 'behind' : 'edge'; r.cr.hostedNow = true; r.run(8000, drive(sized(IN, size), more), one); assert.ok(r.dialsUp(size));
    r.p.faces.now(Object.assign({}, F, more, { shape: other }));
    r.run(8000, (t) => { r.cr.hostedNow = !!r.p.asked; return drive(sized(IN, other), more)(t); }, () => assert.ok(r.dialsUp('dials') || r.dialsUp(size) || r.dialsUp(other)));
    r.run(8000, (t) => { r.cr.hostedNow = !!r.p.asked; return drive(sized(IN, other), more)(t); }); assert.ok(r.dialsUp(other), 'the other size is up');
    // our own cap, whole pictures a second apart
    const px = r.sent.filter((s) => s[1] > 300000), wholes = px.filter((s) => s[2]); wholes.reduce((a, s) => { assert.ok(a === null || s[0] - a >= 900, 'whole pictures apart: ' + (s[0] - a)); return s[0]; }, null);
    let most = 0; r.sent.forEach((s, i) => { let sum = 0; for (let j = i; j >= 0 && s[0] - r.sent[j][0] < 1000; j--) if (r.sent[j][1] < W.VEIL.w * W.VEIL.h * 4 || !r.sent[j][2]) sum += r.sent[j][1]; most = Math.max(most, sum); });
    assert.ok(most <= PN.OWN_KBS * 1024 * 1.02, 'under our cap: ' + Math.round(most / 1024) + ' KB/s');
    r.p.show(false); assert.strictEqual(r.L.size, 0);
}));
console.log('ok   cluster map: there and back, one whole set always up, nothing left behind');

// a renderer without layouts, one that refuses a picture or the place: the map between the dials, or none
{
    const old = rig({ layouts: false }); old.p.faces.now(F); old.run(6000, drive(sized(IN, 'edge'))); old.cr.hostedNow = true; old.p.faces.now(Object.assign({}, F, { window: true })); old.run(1000, drive(sized(IN, 'edge')));
    assert.deepStrictEqual(old.log.filter((x) => x[0] === 'host'), [['host', 'middle']]); assert.strictEqual(old.p.mapSays(), 'small'); assert.ok(old.dialsUp('dials'));
    const no = rig(); no.p.faces.now(F); no.run(6000, drive(sized(IN, 'edge'))); no.cr.hostedNow = true; no.p.faces.now(Object.assign({}, F, { shape: 'edge' })); no.run(500, drive(sized(IN, 'edge')));
    assert.ok(no.p.next, 'on its way'); no.cr.emit('refused', 'layer', no.p.next.layers.left, 'the service\'s pixel memory is full');
    assert.strictEqual(no.L.size, 4, 'what was begun is gone'); assert.ok(no.dialsUp('dials')); no.run(2000, drive(sized(IN, 'edge'))); assert.strictEqual(no.log.pop()[1], 'middle', 'between the dials then');
    const h = rig(); h.p.faces.now(F); h.run(6000, drive(sized(IN, 'edge'))); h.cr.emit('refused', 'host', 0, 'no'); h.run(3000, drive(sized(IN, 'edge'))); assert.strictEqual(h.p.mapSays(), 'old'); assert.strictEqual(h.L.size, 4);
}
console.log('ok   cluster map: an older renderer and a refusal leave our dials up');
