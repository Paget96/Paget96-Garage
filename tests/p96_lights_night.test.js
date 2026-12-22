// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// Lights' Night (I510): every ambient light at brightness 0 over whatever is on, held as a still colour, an open door still
// on top, and afterwards the colour again or the car's own. apps/p96_lights/lights.js dark().
//   node tests/p96_lights_night.test.js
const assert = require('assert');
const { Lights } = require('../apps/p96_lights/lights');
const { releaseFrame, writeFrame } = require('../apps/p96_lights/lin');
const spec = require('../apps/p96_lights/app.json');

const rest = (ms) => new Promise((r) => setTimeout(r, ms));
const known = [{ bus: 0, nad: 5, name: 'Driver front door line', part: 'upper', x: 0.1, y: 0.3 }, { bus: 0, nad: 6, name: 'Driver footwell', part: 'lower', x: 0.1, y: 0.2 }, { bus: 1, nad: 3, name: 'Dash', part: 'upper', x: 0.5, y: 0.1 }];
const scene = (rgb, kind) => ({ kind: kind || 'solid', upper: { rgb: rgb, bright: 80 }, lower: { rgb: rgb, bright: 80 }, speed: 2 });
const isRelease = (d) => [0, 1].some((bus) => [0, 3, 5, 6].some((n) => releaseFrame(bus, n).join() === d.join()));
function rig() {
    const sent = [];
    const l = new Lights({ diag: { physical: (a, sid, data) => { sent.push(data.slice()); return Promise.resolve([sid + 0x40].concat(data.slice(0, 2))); } }, log: { info() {}, warn() {} }, known: known });
    return { l, sent, shows: () => l.lights.map((x) => l._last.get(x) || null) };
}
const settle = async (r) => { for (let n = -1; n !== r.sent.length;) { n = r.sent.length; await rest(700); } };
const off = (s) => s.every((x) => x && x.bright === 0);

(async () => {
    assert.strictEqual(spec.settings.filter((s) => s.key === 'openAction')[0].default, 'none', 'opening the app does nothing by default');
    {   // with the car's own colour: given back first, then dark; after it the car's again
        const r = rig();
        r.l.dark(true); await settle(r);
        assert.ok(isRelease(r.sent[0]) && isRelease(r.sent[1]), 'both buses given back first');
        assert.ok(off(r.shows()));
        const w = r.sent.filter((d) => !isRelease(d))[0];
        assert.deepStrictEqual(w, writeFrame(0, 0, [0, 0, 0], 0, r.shows()[0].hold), 'the write is a colour\'s, at brightness 0');
        const n = r.sent.length;
        await rest(1500);
        assert.ok(r.sent.length - n <= 2, 'held, not written over and over: ' + (r.sent.length - n));
        r.l.dark(false); await settle(r);
        assert.ok(r.shows().every((x) => x === null), 'the car\'s own again');
        r.l.stop(); console.log('ok   dark over the car\'s own colour, and back to it');
    }
    {   // over a moving scene and a region's own colour: still, and both come back
        const r = rig();
        r.l.show(scene([255, 0, 0], 'breathing'));
        r.l.overlay('reg|dash', (x) => x.name === 'Dash', () => ({ rgb: [0, 0, 255], bright: 60 }), true);
        await rest(500);
        r.l.dark(true); await rest(1500);
        assert.ok(off(r.shows()), 'scene and region dark');
        assert.ok(!r.l._moving(0), 'the scene underneath does not move the writes');
        r.l.overlay('reg|dash', (x) => x.name === 'Dash', () => ({ rgb: [0, 255, 0], bright: 60 }), true); r.l.show(scene([255, 0, 0]));
        await settle(r);
        assert.ok(off(r.shows()), 'a colour set underneath stays underneath');
        r.l.overlay('door|x', (x) => x.name === 'Driver front door line', () => ({ rgb: [255, 0, 0], bright: 100 }));
        await rest(700);
        assert.strictEqual(r.shows()[0].bright, 100, 'an open door still shows');
        assert.strictEqual(r.shows()[2].bright, 0);
        r.l.overlay('door|x', null); await settle(r);
        assert.ok(off(r.shows()), 'the door shut: dark again');
        r.l.carOwn('entry', (x) => /footwell/.test(x.name)); await settle(r);
        assert.strictEqual(r.shows()[1], null, 'a footwell with a door open is the car\'s');
        r.l.carOwn('entry', null); await settle(r);
        r.l.dark(false); await settle(r);
        assert.deepStrictEqual(r.shows().map((x) => x.rgb), [[255, 0, 0], [255, 0, 0], [0, 255, 0]]);
        r.l.stop(); console.log('ok   dark over a scene and a region, an open door on top, both colours back');
    }
    {   // only a region coloured, the rest the car's: back to just that
        const r = rig();
        r.l.overlay('reg|dash', (x) => x.name === 'Dash', () => ({ rgb: [0, 0, 255], bright: 60 }), true); await settle(r);
        r.l.dark(true); await settle(r); assert.ok(off(r.shows()));
        r.l.dark(false); await settle(r);
        assert.deepStrictEqual(r.shows().map((x) => x && x.rgb), [null, null, [0, 0, 255]]);
        r.l.stop(); console.log('ok   only a region of ours: the others go back to the car');
    }
    process.exit(0);
})().catch((e) => { console.log('FAIL ' + (e.stack || e)); process.exit(1); });
