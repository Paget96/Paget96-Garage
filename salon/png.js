// SPDX-License-Identifier: MIT
// Copyright (c) 2027 Danijel Markov (Paget96).
'use strict';
/**
 * PNG files as pixels. A broken or too large one is null, never an exception: some come from somebody else's address.
 *
 *   decode(buf, most)   {w, h, data: RGBA, not premultiplied}, at most `most` a side (1024)
 *   later(buf, most)    the same as a promise, in slices of a few ms, so that what moves on the screen keeps moving
 */
const zlib = require('zlib');
const SLICE_MS = 5;

function head(buf, most) {
    if (!buf || buf.length < 57 || buf.readUInt32BE(0) !== 0x89504e47) return null;
    let p = 8, w = 0, h = 0, bits = 0, type = 0, lace = 0, pal = null, alpha = null;
    const parts = [];
    while (p + 8 <= buf.length) {
        const n = buf.readUInt32BE(p), name = buf.toString('latin1', p + 4, p + 8), d = buf.slice(p + 8, p + 8 + n);
        if (name === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bits = d[8]; type = d[9]; lace = d[12]; }
        else if (name === 'PLTE') pal = d;
        else if (name === 'tRNS') alpha = d;
        else if (name === 'IDAT') parts.push(d);
        else if (name === 'IEND') break;
        p += 12 + n;
    }
    const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
    if (!w || !h || w > most || h > most || lace || !ch || (bits !== 8 && (ch !== 1 || bits > 8)) || (type === 3 && !pal)) return null;
    const line = Math.ceil(w * ch * bits / 8);
    return { w: w, h: h, bits: bits, type: type, pal: pal, alpha: alpha, ch: ch, line: line, bpp: Math.max(1, ch * bits >> 3), packed: Buffer.concat(parts), size: (line + 1) * h,
        out: new Uint8Array(w * h * 4), y: 0 };
}
/** Rows y0 to y1 of the unpacked bytes, in place. */
function rows(f, raw, y1) {
    const ch = f.ch, w = f.w, line = f.line, bpp = f.bpp, out = f.out, bits = f.bits, pal = f.pal, alpha = f.alpha;
    for (let y = f.y; y < y1; y++) {
        const at = y * (line + 1), how = raw[at], r = at + 1, u = r - line - 1;
        if (how === 1) for (let i = bpp; i < line; i++) raw[r + i] += raw[r + i - bpp];
        else if (how === 2) { if (y) for (let i = 0; i < line; i++) raw[r + i] += raw[u + i]; }
        else if (how === 3) for (let i = 0; i < line; i++) raw[r + i] += ((i >= bpp ? raw[r + i - bpp] : 0) + (y ? raw[u + i] : 0)) >> 1;
        else if (how === 4) {
            for (let i = 0; i < line; i++) {
                const a = i >= bpp ? raw[r + i - bpp] : 0, b = y ? raw[u + i] : 0, c = i >= bpp && y ? raw[u + i - bpp] : 0, q = a + b - c;
                const pa = q > a ? q - a : a - q, pb = q > b ? q - b : b - q, pc = q > c ? q - c : c - q;
                raw[r + i] += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
            }
        }
        let o = y * w * 4;
        if (ch === 4) for (let i = 0, n = w * 4; i < n; i++) out[o + i] = raw[r + i];
        else if (ch === 3) for (let x = 0, i = r; x < w; x++, o += 4, i += 3) { out[o] = raw[i]; out[o + 1] = raw[i + 1]; out[o + 2] = raw[i + 2]; out[o + 3] = 255; }
        else {
            for (let x = 0; x < w; x++, o += 4) {
                let v = raw[r + x * ch];
                if (bits < 8) v = (raw[r + (x * bits >> 3)] >> (8 - bits - (x * bits & 7))) & ((1 << bits) - 1);
                if (f.type === 3) { out[o] = pal[v * 3]; out[o + 1] = pal[v * 3 + 1]; out[o + 2] = pal[v * 3 + 2]; out[o + 3] = alpha && v < alpha.length ? alpha[v] : 255; }
                else { const g = bits < 8 ? Math.round(v * 255 / ((1 << bits) - 1)) : v; out[o] = out[o + 1] = out[o + 2] = g; out[o + 3] = ch === 2 ? raw[r + x * 2 + 1] : 255; }
            }
        }
    }
    f.y = y1;
}
const done = (f) => ({ w: f.w, h: f.h, data: f.out });

function decode(buf, most) {
    try {
        const f = head(buf, most || 1024);
        if (!f) return null;
        const raw = zlib.inflateSync(f.packed, { maxOutputLength: f.size + 1024 });
        if (raw.length < f.size) return null;
        rows(f, raw, f.h);
        return done(f);
    } catch (e) { return null; }
}
function later(buf, most) {
    return new Promise((res) => {
        let f = null;
        try { f = head(buf, most || 1024); } catch (e) { /* not a picture */ }
        if (!f) { res(null); return; }
        zlib.inflate(f.packed, { maxOutputLength: f.size + 1024 }, (e, raw) => {
            if (e || raw.length < f.size) { res(null); return; }
            const step = () => {
                try {
                    const t = Date.now();
                    while (f.y < f.h && Date.now() - t < SLICE_MS) rows(f, raw, Math.min(f.h, f.y + 24));
                } catch (x) { res(null); return; }
                if (f.y < f.h) setImmediate(step); else res(done(f));
            };
            step();
        });
    });
}
/** Colours times their own alpha, as the renderer wants them; the same bytes. */
function premultiplied(im) {
    const d = im.data;
    for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3];
        if (a === 255) continue;
        d[i] = d[i] * a / 255; d[i + 1] = d[i + 1] * a / 255; d[i + 2] = d[i + 2] * a / 255;
    }
    return im;
}

module.exports = { decode, later, premultiplied };
