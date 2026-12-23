// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The cluster pictures (apps/p96_hud/panel-draw.js) put together as the cluster shows them, on example values:
 * node tools/hud_panel_shots.js [out] [only]. The cut-out places (BMW's gear and Check Control) and the hood's corners are
 * drawn as BMW would leave them: empty here.
 */
const fs = require('fs');
const path = require('path');
const { Canvas } = require('../kit/runtime/canvas');
const D = require('../apps/p96_hud/panel-draw');
const WIDE = require('../apps/p96_hud/cluster-wide');
const out = process.argv[2] || path.join(__dirname, '..', 'docs', 'media', 'p96_hud');
fs.mkdirSync(out, { recursive: true });

const base = { speed: 87, speedUnit: 'km/h', limit: { value: 90 }, rpm: 2900, max: 7000, redline: 6500, cold: { rpm: 4200 },
    oil: 62, coolant: 89, outside: 7, tempUnit: '°C', mode: 'Sport', modeClass: 'sport' };
// the values of the sets as main.js gives them, after a drive that went higher (valuesets.js)
const VS = require('../apps/p96_hud/valuesets'), UM = require('../lib/units').of('metric');
const NOW = { oil: 104, coolant: 96, gearbox: 71, torque: 312, rpm: 2200, boost: 0.8, gLat: 0.42, gLong: 0.1, outside: 7 }, peaks = new VS.Peaks();
[0, 1].forEach(() => peaks.feed({ oil: 112, coolant: 99, gearbox: 84, torque: 391, rpm: 6300, boost: 1.3, gLat: 0.83, gLong: 0.44, outside: 7 }));
peaks.feed({}); [0, 1].forEach(() => peaks.feed({ gLong: -0.9 }));
const tilesOf = (ids, now) => VS.tilesOf({ ids: ids }, Object.assign({}, NOW, now), peaks, UM).map((q) => ({ label: q.label, value: q.n, decimals: q.decimals, unit: q.unit, k: q.k, max: q.max, warn: q.warn, warm: q.tone === 'warm', kind: ['oil', 'coolant', 'gearbox'].indexOf(q.id) >= 0 ? 'arc' : q.k === null ? 'num' : 'bar' }));
const dials = Object.assign({}, base, { rpm: 4100, cold: null, oil: 102, coolant: 91 });
const SONG = { title: 'Northern Lights', artist: 'The Quiet Hours', elapsed: 96000, total: 247000, levels: [2, 3, 5, 4, 2, 3, 4, 5, 3, 2, 4, 3, 1, 2, 3, 1] };
const only = process.argv[3];
const shots = {
    'panel-theme': base,
    'panel-tiles': Object.assign({}, base, { look: 'tiles', speed: 64, rpm: 2200, cold: null, limit: null, tiles: tilesOf(VS.FIRST[1].ids),
        tyres: { p: { FL: 2.4, FR: 2.4, RL: 2.1, RR: 2.4 }, target: { FL: 2.4, FR: 2.4, RL: 2.4, RR: 2.4 }, unit: 'bar' } }),
    // the gearbox tile, and the tyres' temperatures (shown 4 s in turn with the pressures)
    'panel-tiles-temps': Object.assign({}, base, { look: 'tiles', speed: 64, rpm: 2200, cold: null, limit: null,
        tiles: tilesOf(VS.FIRST[0].ids),
        tyres: { p: { FL: 2.4, FR: 2.4, RL: 2.1, RR: 2.4 }, target: { FL: 2.4, FR: 2.4, RL: 2.4, RR: 2.4 }, unit: 'bar',
            temps: { FL: 31, FR: 32, RL: 29, RR: 30, unit: '°C' } } }),
    'panel-tiles-night': Object.assign({}, base, { look: 'tiles', night: true, rpm: 2200, cold: null, limit: null, tiles: tilesOf(VS.FIRST[2].ids, { oil: 127, gearbox: 126 }) }),
    'panel-night': Object.assign({}, base, { night: true, modeClass: 'sport' }),
    // the three dial looks (cluster-dials.js), by day and by night
    'panel-steel': Object.assign({}, dials, { look: 'steel' }), 'panel-steel-night': Object.assign({}, dials, { look: 'steel', night: true }),
    'panel-classic': Object.assign({}, dials, { look: 'classic' }), 'panel-classic-night': Object.assign({}, dials, { look: 'classic', night: true }),
    'panel-modern': Object.assign({}, dials, { look: 'modern' }), 'panel-modern-night': Object.assign({}, dials, { look: 'modern', night: true }),
    // the equalizer between the dials while music plays, and the phone's map across the whole display (cluster-wide.js)
    'panel-eq-steel': Object.assign({}, dials, { look: 'steel', music: SONG }), 'panel-eq-steel-night': Object.assign({}, dials, { look: 'steel', night: true, music: SONG }),
    'panel-eq-classic': Object.assign({}, dials, { look: 'classic', music: SONG }), 'panel-eq-classic-night': Object.assign({}, dials, { look: 'classic', night: true, music: SONG }),
    'panel-eq-modern': Object.assign({}, dials, { look: 'modern', music: SONG }), 'panel-eq-modern-night': Object.assign({}, dials, { look: 'modern', night: true, music: SONG }),
    'panel-map-edge': Object.assign({}, dials, { look: 'steel', shape: 'edge' }), 'panel-map-edge-night': Object.assign({}, dials, { look: 'steel', shape: 'edge', night: true }),
    'panel-map-edge-music': Object.assign({}, dials, { look: 'steel', shape: 'edge', music: SONG }), 'panel-map-behind': Object.assign({}, dials, { look: 'steel', shape: 'behind' }),
    'panel-map-behind-night': Object.assign({}, dials, { look: 'steel', shape: 'behind', night: true, music: SONG }),
    'panel-map-edge-classic': Object.assign({}, dials, { look: 'classic', shape: 'edge', attack: true, rpm: 6600 }), 'panel-map-edge-classic-night': Object.assign({}, dials, { look: 'classic', shape: 'edge', night: true }),
    'panel-map-edge-modern': Object.assign({}, dials, { look: 'modern', shape: 'edge', cold: { rpm: 4200 }, oil: 62, music: SONG }), 'panel-map-edge-modern-night': Object.assign({}, dials, { look: 'modern', shape: 'edge', night: true }),
    'panel-map-behind-classic': Object.assign({}, dials, { look: 'classic', shape: 'behind', music: SONG }), 'panel-map-behind-modern': Object.assign({}, dials, { look: 'modern', shape: 'behind' }),
    // the phone's map between the dials (T784); the map itself is Maps on cluster's: an example drawn here
    'panel-map': Object.assign({}, base, { window: true, cold: null, oil: 96 }),
};
/** An example map in the map's place, as the picture under ours: streets, a park, water, the route and the car. */
function exampleMap(all) {
    const m = D.MAP.at, cv = new Canvas(m.w, m.h), road = [58, 70, 88, 255], big = [84, 98, 120, 255], route = [76, 156, 255, 255];
    cv.clear([24, 31, 42, 255]);
    cv.convex([[0, 0], [150, 0], [96, 118], [0, 150]], [26, 52, 44, 255]);
    cv.convex([[360, 384], [512, 300], [512, 384]], [22, 48, 78, 255]);
    [[-20, 60, 540, 120], [-20, 190, 540, 236], [-20, 322, 540, 330], [70, -20, 40, 400], [180, -20, 170, 400], [400, -20, 430, 400], [330, -20, 344, 400]].forEach((l) => cv.line(l[0], l[1], l[2], l[3], 9, road));
    cv.line(256, 400, 262, 212, 20, big); cv.line(262, 212, 540, 236, 20, big);
    cv.line(257, 300, 262, 212, 12, route); cv.line(262, 212, 415, 225, 12, route); cv.line(415, 225, 405, -10, 12, route);
    cv.circle(257, 300, 22, [255, 255, 255, 255]); cv.convex([[257, 282], [271, 313], [257, 305], [243, 313]], [38, 120, 240, 255]);
    all.blit({ d: cv.d, w: m.w, h: m.h }, m.x, m.y);
}
/** The whole display's: the example town of example_map.js, and over it the dark round the map as the renderer stretches it. */
const towns = {};
function wideMap(all, shape, night) {
    if (!towns[night]) towns[night] = require('./example_map').make(night, Canvas);
    const p = WIDE.PLACE, v = WIDE.veil(shape, night), at = (i, j) => v[(Math.max(0, Math.min(WIDE.VEIL.h - 1, j)) * WIDE.VEIL.w + Math.max(0, Math.min(WIDE.VEIL.w - 1, i))) * 4 + 3];
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
        const u = (x + 0.5) * WIDE.VEIL.w / p.w - 0.5, w = (y + 0.5) * WIDE.VEIL.h / p.h - 0.5, i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j;
        const k = 1 - ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b) / 255, o = ((p.y + y) * all.w + p.x + x) * 4;
        for (let q = 0; q < 3; q++) all.d[o + q] = towns[night].d[o + q] * k;
    }
}
// the display's shape under the hood (the corners are hidden)
const hood = (x, y) => (y < 273 - x * 273 / 340) || (y < (x - 1580) * 240 / 340);
Object.keys(shots).filter((n) => !only || n.indexOf(only) >= 0).forEach((n) => {
    const all = new Canvas(D.PANEL.w, D.PANEL.h);
    all.clear([0, 0, 0, 255]);
    if (shots[n].window) exampleMap(all);
    if (shots[n].shape) wideMap(all, shots[n].shape, !!shots[n].night);
    const regions = D.regionsOf(shots[n].shape);
    Object.keys(regions).forEach((k) => {
        const r = regions[k], cv = new Canvas(r.w, r.h);
        D.draw(k, cv, shots[n]);
        all.blit({ d: cv.d, w: r.w, h: r.h }, r.x, r.y);
    });
    D.CUTS.forEach((c) => all.fillRect(c.x, c.y, c.w, c.h, [0, 0, 0, 255]));
    // BMW's gear as the cluster draws it in its cut-out
    all.text('D', 1536, 410, 150, shots[n].night ? [150, 142, 128, 255] : [244, 247, 251, 255], { align: 'center', font: 'num', literal: true });
    for (let y = 0; y < 280; y++) for (let x = 0; x < D.PANEL.w; x++) if (hood(x, y)) { const i = (y * D.PANEL.w + x) * 4; all.d[i] = all.d[i + 1] = all.d[i + 2] = 0; }
    fs.writeFileSync(path.join(out, n + '.png'), all.png());
});
console.log(Object.keys(shots).length + ' pictures in ' + out);
