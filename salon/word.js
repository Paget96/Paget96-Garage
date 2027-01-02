// SPDX-License-Identifier: MIT
// Copyright (c) 2027 Danijel Markov (Paget96).
'use strict';
/**
 * A word as large as the one big value of a page (190 to 330 high). The baked letters end at 140, as the renderer keeps the
 * letters of all apps in one picture with no room for larger ones. So the word is made here once, from the letters at 140:
 * drawn larger through a smooth curve and its edge made narrow again, which keeps it sharp. Numbers are baked at 300 and do
 * not come here, unless the screen has far more pixels than that.
 */
const zlib = require('zlib');
const CUT = {};                                                  // the letters already cut out: {size|letter: {w, h, ox, oy, adv, a}}
let set = null;

function sizes() { return set || (set = require('./fonts/rh900.json').sizes.concat(require('./fonts/rhnum.json').sizes)); }
/** The largest baked size that has every letter of the word, null when none has. */
function best(word) { return sizes().filter((s) => s.size >= 140 && Array.from(word).every((c) => s.glyphs[c.codePointAt(0)])).sort((a, b) => b.size - a.size)[0] || null; }
/** The letters of a word cut out of the atlas; the whole atlas is only open while they are. */
function letters(s, word) {
    const want = Array.from(word), key = (c) => s.size + '|' + c;
    if (want.some((c) => !CUT[key(c)])) {
        const all = zlib.inflateSync(Buffer.from(s.alpha, 'base64'));
        want.forEach((c) => {
            if (CUT[key(c)]) return;
            const g = s.glyphs[c.codePointAt(0)], a = new Uint8Array(g[2] * g[3]);
            for (let y = 0; y < g[3]; y++) a.set(all.subarray((g[1] + y) * s.atlasW + g[0], (g[1] + y) * s.atlasW + g[0] + g[2]), y * g[2]);
            CUT[key(c)] = { w: g[2], h: g[3], ox: g[4], oy: g[5], adv: g[6], a: a };
        });
    }
    return want.map((c) => CUT[key(c)]);
}
/** For each new pixel of a line: the four old ones round it and how much of each (Catmull-Rom). */
function curve(n, m, from, k) {
    const at = new Int32Array(n * 4), w = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
        const p = (i + from + 0.5) / k - 0.5, b = Math.floor(p), t = p - b, t2 = t * t, t3 = t2 * t;
        const q = [-0.5 * t3 + t2 - 0.5 * t, 1.5 * t3 - 2.5 * t2 + 1, -1.5 * t3 + 2 * t2 + 0.5 * t, 0.5 * t3 - 0.5 * t2];
        for (let j = 0; j < 4; j++) { const s = b - 1 + j; at[i * 4 + j] = s < 0 || s >= m ? -1 : s; w[i * 4 + j] = q[j]; }
    }
    return { at: at, w: w };
}
/**
 * The word in pixels: {w, h, data (premultiplied), ox, oy}, ox and oy from where the pen starts on the line to its corner.
 * size: in pixels; sp: the spacing, in pixels; kern: {pair: thousandths}; c: [r, g, b]. null: a letter is missing.
 */
function word(text, size, sp, kern, c) {
    const s = best(text);
    if (!s) return null;
    const k = size / s.size, l = letters(s, text), chars = Array.from(text), pens = [];
    let x = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    l.forEach((g, i) => {
        pens.push(x);
        if (g.w && g.h) { x0 = Math.min(x0, x + g.ox * k); x1 = Math.max(x1, x + (g.ox + g.w) * k); y0 = Math.min(y0, g.oy * k); y1 = Math.max(y1, (g.oy + g.h) * k); }
        x += g.adv * k + sp + (kern[chars[i] + chars[i + 1]] || 0) * size / 1000;
    });
    if (x1 <= x0) return null;
    x0 = Math.floor(x0) - 1; y0 = Math.floor(y0) - 1;
    const w = Math.ceil(x1) + 1 - x0, h = Math.ceil(y1) + 1 - y0, data = new Uint8Array(w * h * 4), sharp = Math.max(1, k * 0.85);
    l.forEach((g, i) => {
        if (!g.w || !g.h) return;
        const left = pens[i] + g.ox * k, top = g.oy * k, gx = Math.floor(left), gy = Math.floor(top), gw = Math.ceil(g.w * k) + 1, gh = Math.ceil(g.h * k) + 1;
        const cx = curve(gw, g.w, gx - left, k), cy = curve(gh, g.h, gy - top, k), rows = new Float32Array(gw * g.h);
        for (let y = 0; y < g.h; y++) for (let u = 0; u < gw; u++) { let v = 0; for (let j = u * 4; j < u * 4 + 4; j++) if (cx.at[j] >= 0) v += g.a[y * g.w + cx.at[j]] * cx.w[j]; rows[y * gw + u] = v; }
        for (let y = 0; y < gh; y++) {
            const py = gy + y - y0;
            if (py < 0 || py >= h) continue;
            for (let u = 0; u < gw; u++) {
                const px = gx + u - x0;
                if (px < 0 || px >= w) continue;
                let v = 0;
                for (let j = y * 4; j < y * 4 + 4; j++) if (cy.at[j] >= 0) v += rows[cy.at[j] * gw + u] * cy.w[j];
                v = (v - 127.5) * sharp + 127.5;
                if (v <= 0) continue;
                if (v > 255) v = 255;
                const o = (py * w + px) * 4;
                if (v > data[o + 3]) { const f = v / 255; data[o] = c[0] * f; data[o + 1] = c[1] * f; data[o + 2] = c[2] * f; data[o + 3] = v; }
            }
        }
    });
    return { w: w, h: h, data: data, ox: x0, oy: y0 };
}

module.exports = { word, best };
