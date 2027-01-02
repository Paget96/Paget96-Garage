// SPDX-License-Identifier: MIT
// Copyright (c) 2027 Danijel Markov (Paget96).
'use strict';
/**
 * Something to show for an app without a thing of its own in the room.
 *
 *   letters(name, colour)   a shiny tile with the first letters of its name
 *   backed(im)              an icon drawn in white on nothing would be lost in a white room: it gets a dark tile; others stay
 */
const zlib = require('zlib');
const SIZE = 264, ROUND = 62, DARK = [24, 32, 48];

/** How much of the pixel is inside the tile, 0 to 1. */
function inside(x, y, size, r) {
    const dx = Math.max(r - x - 0.5, x + 0.5 - (size - r), 0), dy = Math.max(r - y - 0.5, y + 0.5 - (size - r), 0);
    return Math.max(0, Math.min(1, r - Math.sqrt(dx * dx + dy * dy) + 0.5));
}
function plate(size, c) {
    const d = new Uint8Array(size * size * 4), r = size * ROUND / SIZE;
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
        // light from above on the left, a bright edge on top
        const t = (x * 0.35 + y) / (size * 1.35), edge = inside(x, y, size, r) - inside(x, y - size * 0.014, size, r), k = 1.22 - 0.5 * t, w = 26 * (1 - t) + (edge > 0 ? 70 * edge : 0);
        for (let q = 0; q < 3; q++) d[i + q] = Math.max(0, Math.min(255, c[q] * k + w));
        d[i + 3] = 255 * inside(x, y, size, r);
    }
    return { w: size, h: size, data: d };
}
function over(d, i, c, a) { for (let q = 0; q < 3; q++) d[i + q] += (c[q] - d[i + q]) * a; }

/** Two letters: of the first two words, else the first two of the name. */
function first(name) {
    const w = String(name || '').replace(/\(.*?\)/g, ' ').split(/[^A-Za-z0-9\u00c0-\u017f]+/).filter(Boolean);
    return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] || '?').slice(0, 2)).toUpperCase();
}
function letters(name, colour) {
    const im = plate(SIZE, colour), s = require('./fonts/rh900.json').sizes.find((q) => q.size === 140), atlas = zlib.inflateSync(Buffer.from(s.alpha, 'base64'));
    const gl = first(name).split('').map((c) => s.glyphs[c.charCodeAt(0)]).filter(Boolean), wide = gl.reduce((a, g) => a + g[6] - 6, 6);
    const top = Math.min(...gl.map((g) => g[5])), low = Math.max(...gl.map((g) => g[5] + g[3])), y0 = Math.round((SIZE - (low - top)) / 2 - top);
    let x0 = (SIZE - wide) / 2;
    gl.forEach((g) => {
        for (let y = 0; y < g[3]; y++) for (let x = 0; x < g[2]; x++) {
            const a = atlas[(g[1] + y) * s.atlasW + g[0] + x] / 255, px = Math.round(x0 + g[4]) + x, py = y0 + g[5] + y;
            if (a && px >= 0 && px < SIZE && py >= 0 && py < SIZE) over(im.data, (py * SIZE + px) * 4, [255, 255, 255], a * 0.96);
        }
        x0 += g[6] - 6;
    });
    return im;
}

function backed(im) {
    const d = im.data, n = im.w * im.h;
    let seen = 0, light = 0;
    for (let i = 0; i < n * 4; i += 4) if (d[i + 3] > 127) { seen++; if (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 > 200) light++; }
    if (!seen || seen > n * 0.6 || light < seen * 0.4) return im;
    const out = plate(SIZE, DARK), k = SIZE * 0.74 / Math.max(im.w, im.h), ox = (SIZE - im.w * k) / 2, oy = (SIZE - im.h * k) / 2;
    for (let y = Math.floor(oy); y < SIZE - oy; y++) for (let x = Math.floor(ox); x < SIZE - ox; x++) {
        const u = Math.max(0, Math.min(im.w - 1.001, (x + 0.5 - ox) / k - 0.5)), v = Math.max(0, Math.min(im.h - 1.001, (y + 0.5 - oy) / k - 0.5)), a = Math.floor(u), b = Math.floor(v), c = [0, 0, 0, 0];
        for (const q of [[a, b, (1 - u + a) * (1 - v + b)], [a + 1, b, (u - a) * (1 - v + b)], [a, b + 1, (1 - u + a) * (v - b)], [a + 1, b + 1, (u - a) * (v - b)]]) {
            const i = (Math.min(im.h - 1, q[1]) * im.w + Math.min(im.w - 1, q[0])) * 4, al = d[i + 3] / 255 * q[2];
            c[0] += d[i] * al; c[1] += d[i + 1] * al; c[2] += d[i + 2] * al; c[3] += al;
        }
        if (c[3] > 0.003) over(out.data, (y * SIZE + x) * 4, [c[0] / c[3], c[1] / c[3], c[2] / c[3]], Math.min(1, c[3]));
    }
    return out;
}

module.exports = { letters, backed, first };
