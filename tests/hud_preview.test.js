// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// The HUD's preview on its own screen (preview.js) goes to the renderer as pieces: the road round the HUD picture sent once
// per size and place, the HUD picture's area in strips sent only when they changed. The pieces put together are the
// whole picture, pixel for pixel, as the software path draws it.
const assert = require('assert');
const PV = require('../apps/p96_hud/preview');
const REC = require('../kit/runtime/record');
const D = require('../apps/p96_hud/demo');

function shot(f, place, w, h) {
    const calls = [];
    PV.draw({ k: 1.2, image(id, x, y, cw, ch) { calls.push({ id, x, y, w: cw, h: ch }); } }, 10, 20, w, h, f, place);
    let whole = null, pw = 0, ph = 0;
    PV.draw({ k: 1.2, drawImage(src, sw, sh) { whole = src; pw = sw; ph = sh; } }, 10, 20, w, h, f, place);
    return { calls, whole: Buffer.from(whole), pw, ph };
}
function check(s, w, h, what) {
    const fx = w / s.pw, fy = h / s.ph, got = Buffer.alloc(s.pw * s.ph * 4), hit = new Uint8Array(s.pw * s.ph);
    for (const c of s.calls) {
        const im = REC.imageById.get(c.id), px = Math.round((c.x - 10) / fx), py = Math.round((c.y - 20) / fy);
        assert.ok(Math.abs(c.w - im.w * fx) < 1e-6 && Math.abs(c.h - im.h * fy) < 1e-6, what + ': a piece keeps the picture\'s scale');
        for (let r = 0; r < im.h; r++) {
            Buffer.from(im.data.buffer, im.data.byteOffset + r * im.w * 4, im.w * 4).copy(got, ((py + r) * s.pw + px) * 4);
            for (let q = 0; q < im.w; q++) hit[(py + r) * s.pw + px + q]++;
        }
    }
    assert.ok(hit.every((n) => n === 1), what + ': the pieces cover every pixel once');
    assert.ok(got.equals(s.whole), what + ': the pieces are the whole picture');
}
const vers = (calls) => calls.map((c) => REC.imageById.get(c.id).ver);

// a drive frame, then the next one: same pieces, all of the road round it not sent again, fewer strips than all
const a = shot(D.frameAt(1000), null, 593, 286);
check(a, 593, 286, 'first frame');
assert.ok(a.calls.length > 5, 'the road round it and the picture in strips');
const v0 = vers(a.calls);
const b = shot(D.frameAt(1400), null, 593, 286);
check(b, 593, 286, 'next frame');
const v1 = vers(b.calls), moved = v1.filter((v, i) => v !== v0[i]).length;
assert.deepStrictEqual(b.calls.map((c) => c.id), a.calls.map((c) => c.id), 'the same pieces');
assert.ok(moved > 0 && moved < a.calls.length - 4, 'only some strips go again (' + moved + ' of ' + a.calls.length + ')');
// the same frame again: nothing goes
shot(D.frameAt(1400), null, 593, 286);
assert.deepStrictEqual(vers(b.calls), v1, 'the same frame sends nothing');

// another place on the glass, and a picture pushed past the box's edge: still whole, nothing missing or twice
check(shot(D.frameAt(1000), { cx: 0.3, cy: 0.4, s: 0.5 }, 593, 286), 593, 286, 'moved');
check(shot(D.frameAt(1000), { cx: 0.95, cy: 0.05, s: 0.8 }, 593, 286), 593, 286, 'past the edge');
check(shot(D.frameAt(1000), null, 593, 436), 593, 436, 'a taller page');
check(shot({ layout: 'minimal' }, { cx: 0.5, cy: 0.62, s: 0.62 }, 400, 200), 400, 200, 'minimal');

console.log('hud preview pieces: ok');
