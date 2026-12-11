// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * kit/runtime/record.js setImage with a changed rect and renderd.js _nativeImage (T575): a native renderer connection
 * gets only the changed area of a picture it already has, and the picture it builds from the messages is always the
 * app's picture, also after missed versions, a whole change, a new size or more versions than the history keeps.
 *   node tests/kit_image.test.js
 */
const assert = require('assert');
const path = require('path');
const RT = path.join(__dirname, '..', 'kit', 'runtime');
const { RenderClient } = require(path.join(RT, 'renderd'));
const rec = require(path.join(RT, 'record'));
const PIXMAP = 0x4d520003, PIXELS = 0x4d520004;
const log = { info() {}, warn() {}, error() {} };

// a stand-in native connection: every message written is applied to the mirror pixmaps
const c = new RenderClient('p96_test', log, {});
c.native = true;
const mirror = new Map();
let bytes = 0;
c._write = (b) => {
    const type = b.readUInt32LE(0), len = b.readUInt32LE(4);
    bytes += 8 + len;
    if (type === PIXMAP) {
        const id = b.readUInt32LE(8), w = b.readUInt32LE(12), h = b.readUInt32LE(16);
        mirror.set(id, { w: w, h: h, px: Buffer.alloc(w * h * 4) });
    } else if (type === PIXELS) {
        const id = b.readUInt32LE(8), n = b.readUInt32LE(12), m = mirror.get(id);
        assert.ok(m, 'pixels only for a made pixmap');
        assert.strictEqual(n, 1);
        const x = b.readUInt32LE(16), y = b.readUInt32LE(20), w = b.readUInt32LE(24), h = b.readUInt32LE(28);
        assert.ok(x + w <= m.w && y + h <= m.h && w > 0 && h > 0, 'the rect lies in the pixmap');
        assert.strictEqual(len, 24 + w * h * 4, 'length matches the rect');
        for (let j = 0; j < h; j++) b.copy(m.px, ((y + j) * m.w + x) * 4, 32 + j * w * 4, 32 + (j + 1) * w * 4);
    }
    return true;
};
const ID = 7001;
function same(msg) {
    const im = rec.imageById.get(ID), m = mirror.get(ID);
    assert.strictEqual(m.w, im.w, msg); assert.strictEqual(m.h, im.h, msg);
    assert.ok(Buffer.from(im.data.buffer, im.data.byteOffset, im.w * im.h * 4).equals(m.px), msg + ': the pictures differ');
}
function paint(px, w, x, y, rw, rh, seed) {
    for (let j = y; j < y + rh; j++) for (let i = x; i < x + rw; i++) { const k = (j * w + i) * 4; px[k] = seed; px[k + 1] = i & 255; px[k + 2] = j & 255; px[k + 3] = 255; }
}

// first upload: the whole picture
let W = 400, H = 300, px = new Uint8Array(W * H * 4);
paint(px, W, 0, 0, W, H, 1);
rec.setImage(ID, W, H, px);
c._ensureImage(ID); same('first');

// a small change: only that area goes
bytes = 0;
paint(px, W, 50, 60, 20, 10, 2);
rec.setImage(ID, W, H, px, { x: 50, y: 60, w: 20, h: 10 });
c._ensureImage(ID); same('small change');
assert.ok(bytes < 20 * 10 * 4 + 200, 'only the changed area is sent (' + bytes + ' bytes)');

// nothing changed: nothing sent, the version is taken
bytes = 0;
rec.setImage(ID, W, H, px, { x: 10, y: 10, w: 0, h: 5 });
c._ensureImage(ID); same('empty change');
assert.strictEqual(bytes, 0, 'an empty change sends nothing');
c._ensureImage(ID);
assert.strictEqual(bytes, 0, 'the same version is not sent again');

// two versions missed: their union goes
bytes = 0;
paint(px, W, 0, 0, 5, 5, 3); rec.setImage(ID, W, H, px, { x: 0, y: 0, w: 5, h: 5 });
paint(px, W, 390, 290, 10, 10, 4); rec.setImage(ID, W, H, px, { x: 390, y: 290, w: 10, h: 10 });
c._ensureImage(ID); same('two missed versions');
assert.ok(bytes <= W * H * 4 + 40, 'at most the whole picture');

// a rect over the edge is clipped
paint(px, W, 380, 0, 20, 4, 5); rec.setImage(ID, W, H, px, { x: 380.5, y: -3, w: 40, h: 7.2 });
c._ensureImage(ID); same('clipped rect');

// a version without a rect in between: the whole picture
paint(px, W, 100, 100, 3, 3, 6); rec.setImage(ID, W, H, px, { x: 100, y: 100, w: 3, h: 3 });
paint(px, W, 0, 0, W, H, 7); rec.setImage(ID, W, H, px);
paint(px, W, 1, 1, 2, 2, 8); rec.setImage(ID, W, H, px, { x: 1, y: 1, w: 2, h: 2 });
bytes = 0;
c._ensureImage(ID); same('whole change in between');
assert.ok(bytes >= W * H * 4, 'a whole change in between sends the whole picture');

// more versions missed than the history keeps: the whole picture
for (let v = 0; v < 12; v++) { paint(px, W, v, v, 1, 1, 9 + v); rec.setImage(ID, W, H, px, { x: v, y: v, w: 1, h: 1 }); }
bytes = 0;
c._ensureImage(ID); same('history overrun');
assert.ok(bytes >= W * H * 4, 'too many missed versions send the whole picture');

// a new size with a rect: a new pixmap and the whole picture
W = 200; H = 100; px = new Uint8Array(W * H * 4); paint(px, W, 0, 0, W, H, 30);
rec.setImage(ID, W, H, px, { x: 0, y: 0, w: 4, h: 4 });
c._ensureImage(ID); same('new size');

// a new connection (sent cleared): the whole picture again
c._reset(); mirror.clear();
paint(px, W, 10, 10, 4, 4, 31); rec.setImage(ID, W, H, px, { x: 10, y: 10, w: 4, h: 4 });
c._ensureImage(ID); same('after reconnect');

// a random run of changes, sent after each one or two
let seed = 12345;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
for (let s = 0; s < 200; s++) {
    const x = rnd(W), y = rnd(H), rw = 1 + rnd(W - x), rh = 1 + rnd(H - y);
    paint(px, W, x, y, rw, rh, 40 + (s & 127));
    rec.setImage(ID, W, H, px, rnd(10) ? { x: x, y: y, w: rw, h: rh } : undefined);
    if (rnd(3)) { c._ensureImage(ID); same('random ' + s); }
}
c._ensureImage(ID); same('random end');

// record.js alone: unknown when nothing is kept
const im = rec.setImage(7002, 10, 10, new Uint8Array(400));
assert.strictEqual(rec.imageChanged(im, im.ver - 1), null, 'a first version has no rect');
rec.setImage(7002, 10, 10, im.data, { x: 2, y: 3, w: 4, h: 5 });
assert.deepStrictEqual(rec.imageChanged(im, im.ver - 1), { x: 2, y: 3, w: 4, h: 5 });
assert.strictEqual(rec.imageChanged(im, im.ver), null, 'no version since');

console.log('kit_image: ok');
