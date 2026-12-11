// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// The roads under a learned track (apps/p96_datalog/lapmap.js, I95): from a map pack in the car, in the track's frame.
// node:test where there is one; on Node 8 (the head unit's) the same calls run in order here
const test = (function () {
    try { return require('node:test'); } catch (e) { /* Node 8 */ }
    const list = [];
    setImmediate(async () => {
        let bad = 0;
        for (const t of list) {
            try { await t.fn(); console.log('ok   ' + t.name); } catch (e) { bad++; console.log('FAIL ' + t.name + ': ' + (e && e.stack || e)); }
        }
        console.log(list.length + ' tests, ' + bad + ' failed');
        if (bad) process.exitCode = 1;
    });
    return (name, fn) => { list.push({ name: name, fn: fn }); };
})();
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const S = require(path.join(__dirname, '..', 'lib', 'speedlimit'));
const { LapMap } = require(path.join(__dirname, '..', 'apps', 'p96_datalog', 'lapmap'));

const origin = { lat: 47.58, lon: 19.25 }, O = S.toXY(origin.lat, origin.lon), K = 10 / Math.cos(origin.lat * Math.PI / 180);
const P = (e, n) => [Math.round(O[0] + e * K), Math.round(O[1] + n * K)];      // metres east and north of the origin, in pack units
const C = S.CLASS.indexOf.bind(S.CLASS);
const roads = [
    { pts: [P(-200, 50), P(600, 50)], cls: C('primary'), way: 1 },          // beside the track
    { pts: [P(0, 9000), P(500, 9000)], cls: C('motorway'), way: 2 },        // 9 km away: not drawn
];
const track = { len: 1500, pts: [] };
for (let i = 0; i <= 60; i++) { const a = i / 60 * 2 * Math.PI; track.pts.push([200 + 200 * Math.cos(a), 150 * Math.sin(a)]); }

test('the roads round the track come in its own frame, the far ones not; once per track', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'p96lm-'));
    fs.writeFileSync(path.join(d, 'hu.p96l'), S.build(roads, { defaults: { rural: 90 }, country: 'HU' }));
    const lm = new LapMap({ dirs: [path.join(d, 'none'), d] });
    const r = lm.roads(origin, track);
    assert.strictEqual(r.length, 1);
    r[0].forEach((p) => assert.ok(Math.abs(p[1] - 50) < 1.5, 'at 50 m north: ' + p[1]));
    assert.ok(Math.abs(r[0][0][0] + 200) < 1.5 && Math.abs(r[0][r[0].length - 1][0] - 600) < 1.5);
    assert.strictEqual(lm.roads(origin, track), r, 'kept');
});
test('no pack, or none that covers the track: no map, no error', () => {
    assert.strictEqual(new LapMap({ dirs: [path.join(os.tmpdir(), 'p96-no-such')] }).roads(origin, track), null);
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'p96lm-'));
    fs.writeFileSync(path.join(d, 'x.p96l'), S.build(roads, { country: 'HU' }));
    assert.strictEqual(new LapMap({ dirs: [d] }).roads({ lat: 40, lon: 2 }, track), null);
    fs.writeFileSync(path.join(d, 'bad.p96l'), 'not a pack');
    assert.strictEqual(new LapMap({ dirs: [d] }).roads({ lat: 40, lon: 2 }, track), null);
});
