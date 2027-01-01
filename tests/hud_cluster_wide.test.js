// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// The phone's map behind our dials and across the whole cluster, and the equalizer (apps/p96_hud/cluster-wide.js, panel.js,
// music.js): BMW's places free, nothing below y 636, small sends. The change to them and back: hud_cluster_wide_change.
const assert = require('assert'), fs = require('fs'), path = require('path');
const { Canvas } = require('../kit/runtime/canvas');
const D = require('../apps/p96_hud/panel-draw'), W = require('../apps/p96_hud/cluster-wide'), DIALS = require('../apps/p96_hud/cluster-dials');
const PN = require('../apps/p96_hud/panel'), MU = require('../apps/p96_hud/music'), NP = require('../apps/p96_standby/nowplaying');
const NAMES = ['left', 'centre', 'right'], SONG = { title: 'Northern Lights', artist: 'The Quiet Hours', elapsed: 65000, total: 247000, playing: true, levels: MU.levels(1000) };
const F = { look: 'steel', speed: 87, speedUnit: 'km/h', limit: { value: 90 }, rpm: 2900, max: 7000, redline: 6500, cold: { rpm: 4200 }, oil: 62, coolant: 89, outside: 7, tempUnit: '°C', mode: 'Sport', modeClass: 'sport' };

// both places, every look, day and night: glass where the map is, dark where BMW is, no seam, nothing under the floor
Object.keys(W.SHAPES).forEach((shape) => {
    const R = D.regionsOf(shape), faces = {};
    ['steel', 'classic', 'modern', 'theme'].forEach((look) => [false, true].forEach((night) => {
        const f = Object.assign({}, F, { shape: shape, look: look, night: night, music: SONG }), who = shape + ' ' + look + (night ? ' night' : ' day');
        f.face = (faces[shape] || (faces[shape] = new DIALS.Faces(D.REGIONS))).now(f);
        NAMES.forEach((n) => {
            const r = R[n], cv = D.draw(n, new Canvas(r.w, r.h), f); let clear = 0, lit = 0;
            assert.ok(r.y + r.h <= D.FLOOR_Y, who + ': ends at the floor');
            for (let i = 0; i < cv.d.length; i += 4) { if (!cv.d[i + 3]) clear++; else if (cv.d[i + 3] > 200 && cv.d[i] + cv.d[i + 1] + cv.d[i + 2] > (night ? 90 : 200)) lit++; }
            assert.ok(clear > cv.w * cv.h * 0.08, who + ' ' + n + ': the map is seen, ' + clear); assert.ok(lit > 300, who + ' ' + n + ': draws something, ' + lit);
            D.CUTS.forEach((c) => { for (let y = Math.max(c.y, r.y); y < Math.min(c.y + c.h, r.y + r.h); y++) for (let x = Math.max(c.x, r.x); x < Math.min(c.x + c.w, r.x + r.w); x++) {
                const i = ((y - r.y) * r.w + x - r.x) * 4; assert.ok(cv.d[i] + cv.d[i + 1] + cv.d[i + 2] < 120, who + ' ' + n + ': nothing bright in BMW\'s place at ' + x + ',' + y);
            } });
        });
    }));
    // the regions stand side by side, none over another
    assert.strictEqual(R.left.x + R.left.w, R.centre.x); assert.strictEqual(R.centre.x + R.centre.w, R.right.x);
    // the dark over the map: black at the lamps and the messages, open in the middle, darker by night
    const v = W.veil(shape, false), vn = W.veil(shape, true), at = (b, x, y) => b[(Math.floor((y - W.PLACE.y) / 4) * W.VEIL.w + Math.floor(x / 4)) * 4 + 3];
    assert.ok(at(v, 960, 105) > 245 && at(v, 960, 633) > 240, shape + ': black by the lamps and the messages'); assert.ok(at(v, 960, 330) < 40, shape + ': open'); assert.ok(at(vn, 960, 330) > at(v, 960, 330) + 40, shape + ': night');
});
console.log('ok   cluster map: glass over the map, BMW\'s places dark, nothing under the floor');

// the line of values goes across all three regions of 'behind' whole
{
    const f = Object.assign({}, F, { shape: 'behind', oil: 104, coolant: 104, outside: -12 }), g = Object.assign({}, f, { oil: null, coolant: null, outside: null }), faces = new DIALS.Faces(D.REGIONS);
    f.face = g.face = faces.now(f);
    const diff = (n) => { const r = D.regionsOf('behind')[n], a = D.draw(n, new Canvas(r.w, r.h), f), b = D.draw(n, new Canvas(r.w, r.h), g); let c = 0; for (let i = 0; i < a.d.length; i += 4) if (a.d[i] !== b.d[i]) c++; return c; };
    assert.ok(diff('left') > 20 && diff('right') > 20 && diff('centre') > 500, 'the ends of the line are in the side regions');
    assert.notStrictEqual(PN.keyOf('left', f), PN.keyOf('left', g), 'and they are drawn again with it');
    assert.strictEqual(PN.keyOf('left', Object.assign({}, f, { shape: 'edge' })), PN.keyOf('left', Object.assign({}, g, { shape: 'edge', face: f.face })), 'not in the other shape');
}
console.log('ok   cluster map: the line of values whole');

// Maps on cluster's file of layouts: its rules, and the names we ask for
{
    const j = JSON.parse(fs.readFileSync(path.join(__dirname, '../apps/p96_hud/cluster-map-layouts.json'), 'utf8')); assert.strictEqual(j.version, 1);
    Object.keys(W.SHAPES).forEach((n) => {
        const q = j.layouts.filter((x) => x.name === n)[0], m = D.MAPS[n]; assert.strictEqual(m.layout, 'p96_hud/' + n);
        assert.ok(/^[a-z0-9][a-z0-9_-]{0,31}$/.test(n) && q.w % 4 === 0 && q.h % 2 === 0 && q.w <= 1920 && q.h <= 720); assert.deepStrictEqual([q.w, q.h], [m.at.w, m.at.h]);
        assert.ok(q.safe.x + q.safe.w <= q.w && q.safe.y + q.safe.h <= q.h); const c = W.SHAPES[n].centre; assert.ok(q.safe.y + W.PLACE.y + q.safe.h <= W.SHAPES[n].shelf.y0, 'the route\'s own place ends over the line');
        assert.ok(q.safe.x >= c.x - 20 && q.safe.x + q.safe.w <= c.x + c.w + 20, 'and lies between the dials');
        assert.ok(m.src.x + m.src.w <= 1088 && m.src.y + m.src.h <= 480 && Math.abs(m.src.w / m.src.h - m.at.w / m.at.h) < 0.02, 'an older picture is not stretched');
    });
    assert.ok(/cluster-map-layouts\.json/.test(fs.readFileSync(path.join(__dirname, '../kit/tools/build.py'), 'utf8')), 'the build takes it along');
}
console.log('ok   cluster map: the layouts file');

// the client: the layout named only to a renderer that takes it
{
    const c = new PN.PanelRender('x'), said = [], m = D.MAPS.edge; c._send = (o) => said.push(o);
    c._event({ ev: 'hello', targets: 'panel:1920x720', cutout: 1, host_layers: 1, host_card: 1, host_layout: 1 }); c.host(m.at, m.src, m.card, m.layout); assert.strictEqual(said.pop().layout, 'p96_hud/edge');
    c._event({ ev: 'hello', targets: 'panel:1920x720', cutout: 1, host_layers: 1 }); c.host(m.at, m.src, m.card, m.layout); assert.ok(!('layout' in said.pop()));
}

/* ---- the equalizer ---- */
// the car's answers read as Standby reads them
[1, 2, 3, 0, 4, 5, 9, null, 'PLAYER_STATE_PLAY', 'PLAYER_STATE_PAUSE', 'STOP', 'FAST_FORWARD', { value: 1 }, { value: 3 }, 'x'].forEach((v) => assert.strictEqual(MU.plays(v), NP.isPlaying(NP.stateOf(v)), JSON.stringify(v)));
[[{ key: 3, value: 'A\u0001b' }, { key: 5, value: ' c ' }], { items: [{ key: 'METADATA_KEY_TITLE', value: 't' }, { key: 9, value: 'aa' }] }, null, 'x', [{ key: 3, value: 7 }], { metadata: [{ key: 'KEY_ARTIST', value: 'q' }] }, [{ key: 'TITLE', value: { stringValue: 'w' } }, { key: 'ARTIST', value: { intValue: 2 } }]].forEach((v) => { const a = MU.metaOf(v), b = NP.metaOf(v); assert.deepStrictEqual([a.title, a.artist], [b.title, b.artist]); });
[{ elapsed: 5, total: 0 }, { elapsed: -1, total: 9 }, null, { elapsed: 1e12, total: 5 }].forEach((v) => assert.deepStrictEqual(MU.timeOf(v), NP.timeOf(v)));
assert.strictEqual(MU.metaOf([{ key: 'TITLE', value: { stringValue: 'w' } }]).title, 'w'); assert.deepStrictEqual(MU.SOURCES, NP.SOURCES); assert.strictEqual(MU.IFACE, NP.IFACE);
{
    const m = new MU.Music(); let t = 1000; const h = m.handlers('CarPlayMedia', () => t), all = () => true;
    assert.strictEqual(m.frame(t, all), null); h.playerState(1); assert.strictEqual(m.frame(t, all), null, 'no name, no song');
    h.currentItemMetadata([{ key: 3, value: 'One' }]); h.currentItemTime({ elapsed: 5000, total: 60000 }); t = 3000;
    const a = m.frame(t, all); assert.strictEqual(a.elapsed, 7000); assert.ok(a.playing && a.levels.length === 16 && a.levels.some((v) => v > 0));
    assert.strictEqual(m.frame(t + 100, () => false) && m.frame(t + 100, () => false).playing, false, 'the phone left: at rest'); m.frame(t, all);
    h.playerState(3); t = 5000; const b = m.frame(t, all); assert.ok(!b.playing && b.levels.every((v) => v === 0)); assert.strictEqual(b.elapsed, 7000, 'the time stands'); assert.strictEqual(m.frame(3000 + MU.KEEP_MS, all), null);
    let changes = 0, low = 0, high = 0; for (let s = 0; s < 10000; s += 66) { const v = MU.levels(s); v.forEach((x) => assert.ok(x >= 0 && x <= MU.TOP && Math.floor(x) === x)); if (s && JSON.stringify(v) !== JSON.stringify(MU.levels(s - 66))) changes++; for (let i = 0; i < 4; i++) { low += v[i]; high += v[12 + i]; } }
    assert.ok(changes <= 64, 'about six pictures a second: ' + changes / 10); assert.ok(low > high, 'the low ones heavier');
}
console.log('ok   equalizer: only while music plays, read as Standby reads it');
// it makes only the middle anew, and sends little
{
    ['steel', 'classic', 'modern'].forEach((look) => {
        const faces = new DIALS.Faces(D.REGIONS), f = Object.assign({}, F, { look: look }), a = faces.now(f), b = faces.now(Object.assign({}, f, { music: SONG }));
        assert.ok(a.left === b.left && a.right === b.right && a.centre !== b.centre, 'the two dials stay');
        const r = D.REGIONS.centre, p = new Canvas(r.w, r.h), q = new Canvas(r.w, r.h); let sum = 0, last = '';
        D.draw('centre', p, Object.assign({}, f, { face: b, music: SONG }));
        for (let t = 0; t < 3000; t += 66) {
            const g = Object.assign({}, f, { face: b, music: Object.assign({}, SONG, { elapsed: SONG.elapsed + t, levels: MU.levels(t) }) }), key = PN.keyOf('centre', g); if (key === last) continue; last = key;
            D.draw('centre', q, g); PN.cellBoxes(p.d, q.d, r.w, r.h).forEach((c) => { sum += 8 + 4 * c.w * c.h; }); p.d.set(q.d);
        }
        assert.ok(sum / 3 / 1024 < 700, look + ': ' + Math.round(sum / 3 / 1024) + ' KB/s'); console.log('ok   equalizer: ' + look + ', ' + Math.round(sum / 3 / 1024) + ' KB/s');
    });
}
