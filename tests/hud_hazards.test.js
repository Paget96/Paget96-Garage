// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** node tests/hud_hazards.test.js: signs and traffic warnings ahead on the HUD (T783) and their line in every layout. */
const assert = require('assert');
const H = require('../apps/p96_hud/hazards.js'), HD = require('../apps/p96_hud/hud-draw.js'), D = require('../apps/p96_hud/demo.js');
const lines = [], h = new H.Hazards({ info: (s) => lines.push(s) });
const ev = (cause, dist, warn, unit) => ({ eventTextCause: cause, isWarning: warn, formattedDistance: { distance: dist, unit: unit || 'METER' } });
const panel = (near, route) => ({ trafficSituationAroundPosition: { trafficEvents: near }, activeGuidedRoute: { trafficLine: { items: (route || []).map((e) => ({ trafficEvent: e })) } } });

// signs: ours by number and by name; BMW's own (a limit, a roundabout), empty and unknown ones show nothing
assert.strictEqual(H.signOf({ dispForesightEvent: 24 }), 'LEVEL CROSSING');
assert.strictEqual(H.signOf({ dispForesightEvent: 'SPEED_BUMB' }), 'SPEED BUMP');
[0, 1, 5, 12, 255, 'KEINE_ANZEIGE', 'constructor', null, undefined].forEach((e) => assert.strictEqual(H.signOf({ dispForesightEvent: e }), null, String(e)));
[null, undefined, 7, 'x', []].forEach((v) => { assert.strictEqual(H.signOf(v), null); assert.strictEqual(H.roadOf(v), null); });
// warnings: only marked ones, near ones, with a distance; the nearest first, also from the route's line
assert.strictEqual(H.roadOf(panel([ev('Traffic jam', '200', false)])), null);
assert.strictEqual(H.roadOf(panel([ev('Accident', '3', true, 'KILOMETER')])), null);
assert.strictEqual(H.roadOf(panel([ev('Accident', '', true, 'NONE')])), null);
assert.strictEqual(H.roadOf(panel([ev('Accident', '800', true)], [ev('Rough\nroad', '300', true), null])).text, 'Rough road');
// times: gone without news, at walking pace, and when the car clears it
h.sign({ dispForesightEvent: 26, dispSpeedForesightDistance: 180 }, 1000);
assert.deepStrictEqual(h.view(1000, 50), { text: 'SPEED BUMP', dist: null, unit: null });
assert.strictEqual(h.view(1000, 0), null); assert.ok(h.view(1000, null));
assert.strictEqual(h.view(1000 + H.SIGN_MS + 1, 50), null);
h.road(panel([ev('Rough road', '200', true)]), 2000);
assert.deepStrictEqual(h.view(2500, 50), { text: 'Rough road', dist: '200', unit: 'm' });
assert.strictEqual(h.view(2000 + H.ROAD_MS + 1, 50), null);
h.road(panel([]), 3000); assert.strictEqual(h.view(3000 + H.SIGN_MS, 50), null);
// the log says a raw value once, though the distance runs down
const n = lines.length; h.road(panel([ev('Rough road', '150', true)]), 4000); assert.strictEqual(lines.length, n);
// drawn within the top band, never wider than its room, for a long and an undrawable text
const { Canvas } = require('../kit/runtime/canvas.js');
const pic = (hz, layout) => { const c = new Canvas(HD.IW, HD.IH), f = D.frameAt(3600, { redline: 6500, max: 7000, shift: 6200 }); f.layout = layout; f.hazard = hz; HD.draw(c, f); return Buffer.from(c.d); };
HD.LAYOUTS.forEach((l) => {
    const base = pic(null, l);
    [['Rough road', '200', 'm'], ['Danger of a very long description of what is ahead', '900', 'm'], ['\u65bd\u5de5', '200', 'm']].forEach((x) => {
        const p = pic({ text: x[0], dist: x[1], unit: x[2] }, l);
        let x0 = HD.IW, x1 = -1, y1 = -1;
        for (let i = 0; i < p.length; i += 4) if (p[i] !== base[i] || p[i + 1] !== base[i + 1] || p[i + 2] !== base[i + 2]) { const px = (i / 4) % HD.IW, py = Math.floor(i / 4 / HD.IW); x0 = Math.min(x0, px); x1 = Math.max(x1, px); y1 = Math.max(y1, py); }
        if (l === 'track') { assert.strictEqual(x1, -1, 'Track shows none'); return; }
        const k = HD.IW / HD.DW;
        // Arc, Horizon and Frame have their own places for it, over BMW's row
        if (HD.OWN.indexOf(l) >= 0) { assert.ok(x1 > x0 && x0 > 180 * k && x1 < 680 * k && y1 < 289 * k, l + ' ' + x[0] + ': ' + [x0, x1, y1]); return; }
        assert.ok(x1 > x0 && x0 > 150 * k && x1 < 650 * k && y1 < 58 * k, l + ' ' + x[0] + ': ' + [x0, x1, y1]);
    });
});
console.log('hud_hazards.test: ok');
