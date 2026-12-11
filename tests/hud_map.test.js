// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// The HUD's Map layout (hudmap.js): roads from a real pack format round a position, heading up, the matched way marked,
// the heading held while standing, the picture drawn with and without roads.
const assert = require('assert');
const S = require('../lib/speedlimit');
const M = require('../apps/p96_hud/hudmap');
const H = require('../apps/p96_hud/hud-draw');
const D = require('../apps/p96_hud/demo');
const { Canvas } = require('../kit/runtime/canvas');

// a tiny pack: a street north from the car (way 7) and one east of it (way 8), in Zrenjanin's latitude
const lat = 45.38, lon = 20.39, c = S.toXY(lat, lon), g = Math.cos(lat * Math.PI / 180) / 10;
const dm = (m) => Math.round(m / g);
const pack = new S.Pack(S.build([
    { pts: [[c[0], c[1] - dm(50)], [c[0], c[1] + dm(200)]], cls: 6, flags: 0, fwd: 50, back: 50, way: 7 },
    { pts: [[c[0] + dm(40), c[1] + dm(100)], [c[0] + dm(400), c[1] + dm(100)]], cls: 6, flags: 0, fwd: 50, back: 50, way: 8 },
    { pts: [[c[0] + dm(3000), c[1]], [c[0] + dm(3100), c[1]]], cls: 6, flags: 0, fwd: 50, back: 50, way: 9 },
], { cell: 5000, country: 'XX' }));

// facing north: the street goes up, the cross street is ahead on the right, the far one is left out
let v = M.view(pack, { lat, lon }, 0, 7);
assert.strictEqual(v.n, 2, 'two roads in the box, the far one left out');
const on = v.roads.filter((r) => r.on), off = v.roads.filter((r) => !r.on);
assert.strictEqual(on.length, 1, 'the matched way is marked');
assert.ok(Math.abs(on[0].pts[0][0]) < 1 && on[0].pts[1][1] > 190, 'heading up: the street runs up the picture');
assert.ok(off[0].pts[0][0] > 35 && Math.abs(off[0].pts[0][1] - 100) < 2, 'the cross street is 100 m ahead, to the right');
assert.strictEqual(v.roads[v.roads.length - 1].on, true, 'the road the car is on is drawn last');
// facing east: the cross street now runs up, the first street lies to the left
v = M.view(pack, { lat, lon }, 90, null);
const st = v.roads.filter((r) => Math.abs(r.pts[0][0]) < 1 || Math.abs(r.pts[1][0]) < 1 || r.pts[1][0] < -100)[0];
assert.ok(st && st.pts[1][0] < -190, 'facing east the street north of the car lies to the left');
assert.ok(v.roads.every((r) => !r.on), 'no way matched: nothing marked');
assert.strictEqual(M.view(null, { lat, lon }, 0, 7), null, 'no pack: no map');
assert.strictEqual(M.view(pack, { lat, lon }, null, 7), null, 'no heading: no map');

// the heading: the source's while moving, the bearing over the metres driven otherwise, held while standing
const h = new M.Heading();
assert.strictEqual(h.feed({ lat, lon }, 0), null, 'nothing known before any movement');
const north = (m) => ({ lat: lat + m / 111320, lon });
assert.ok(Math.abs(h.feed(north(10), 20) - 0) < 1, 'ten metres north: heading north');
assert.strictEqual(h.feed(Object.assign(north(10.5), { heading: 200 }), 0), h.h, 'standing: a source heading is not taken');
assert.ok(Math.abs(h.h) < 1, 'standing: the heading is held');
assert.strictEqual(h.feed(Object.assign(north(11), { heading: 45 }), 30), 45, 'moving: the source heading wins');

// the picture: every pixel of the roads stays inside the map's half, and without roads a line says why
const cv = new Canvas(H.IW, H.IH);
H.draw(cv, Object.assign(D.frameAt(1000), { layout: 'map' }));
let lit = 0;
for (let i = 0; i < cv.d.length; i += 4) if (cv.d[i] + cv.d[i + 1] + cv.d[i + 2] > 60) lit++;
assert.ok(lit > 3000, 'the demo map draws its roads');
const empty = new Canvas(H.IW, H.IH);
H.draw(empty, Object.assign(D.frameAt(1000), { layout: 'map', map: { roads: [], why: 'Waiting for the position' } }));
let lit2 = 0;
for (let i = 0; i < empty.d.length; i += 4) if (empty.d[i] + empty.d[i + 1] + empty.d[i + 2] > 60) lit2++;
assert.ok(lit2 > 500 && lit2 < lit, 'no roads: the reason and the car only');
// limit.js gives the map its pack even while the car stands (the matcher only runs while it moves)
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hudmap-'));
fs.writeFileSync(path.join(dir, 'xx.p96l'), S.build([{ pts: [[c[0], c[1] - dm(50)], [c[0], c[1] + dm(200)]], cls: 6, flags: 0, fwd: 50, back: 50, way: 7 }], { cell: 5000, country: 'XX' }));
const { Limit } = require('../apps/p96_hud/limit');
const L = new Limit({ dirs: [dir] });
assert.strictEqual(L.mapNow(), null, 'no position: no map');
L.fix(lat, lon, 0);
const mn = L.mapNow();
assert.ok(mn && mn.pack && mn.way === null && mn.pos.lat === lat, 'parked: the pack and the position, no way matched yet');
assert.strictEqual(M.view(mn.pack, mn.pos, 0, mn.way).n, 1, 'the map draws from it');
fs.unlinkSync(path.join(dir, 'xx.p96l')); fs.rmdirSync(dir);

// the layout on the glass (I458): Map always, or only while a route runs with Minimal otherwise; Turn never over the Map
const G = M.glassLayout;
assert.strictEqual(G('map', { mapWhen: 'always', route: false }), 'map', 'Always: the map without a route');
assert.strictEqual(G('map', {}), 'map', 'no setting yet: the map always');
assert.strictEqual(G('map', { mapWhen: 'route', route: false }), 'minimal', 'With a route, none runs: the gear and the speed');
assert.strictEqual(G('map', { mapWhen: 'route', route: true, turn: true }), 'map', 'With a route, one runs: the map, with its own turn');
assert.strictEqual(G('drive', { turn: true, mapWhen: 'route', route: false }), 'turn', 'another layout: Turn while a turn can be read');
assert.strictEqual(G('drive', { turn: false }), 'drive', 'another layout, no turn: as chosen');
const P = require('../apps/p96_hud/pages');
const row = P.APP_ROWS.filter((r) => r.key === 'mapWhen')[0];
const app = JSON.parse(fs.readFileSync(path.join(__dirname, '../apps/p96_hud/app.json'), 'utf8'));
const jrow = app.settings.filter((r) => r.key === 'mapWhen')[0];
assert.ok(row && jrow && row.default === 'always' && jrow.default === 'always', 'the setting in Settings and in app.json, Always by default');
assert.deepStrictEqual(jrow.options, row.options, 'the same choices in both');
console.log('ok   hud_map: roads heading up, the way marked, the heading held, the picture, the map only with a route');
