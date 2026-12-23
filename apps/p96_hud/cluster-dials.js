// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * cluster-dials.js - three dial looks for our picture on the instrument cluster (iDrive 7, 1920 x 720), picked in Settings
 * beside Our dials (owner, 2026-12-23: "Da, sva tri"): 'steel' (graphite, a steel ring, one orange blade), 'classic'
 * (champagne ring, espresso sunburst, an ivory lance) and 'modern' (dark glass, a scale of small lit segments).
 *
 * A face (metal, satin, ticks, numbers) is shaded per pixel, far too slow to do for every picture. So it is made once for
 * what it depends on (specOf: the look, the light, the units, the rev scale, the red line, the language, which
 * temperatures the car sends) and a frame copies it and draws only what moves: the needles, the lit part of the scale, the
 * numbers. Making one is cut into short steps (Faces.step), so the app's other pictures keep moving meanwhile; until a new
 * face is done the one before it stays up with live values.
 *
 * Coordinates are the panel's; every region (panel-draw.js REGIONS) is drawn through its own window on them, so the plate
 * between the dials runs over the regions' edges without a seam. No picture files. BMW's places stay dark: its gear stands
 * in the rev counter's black middle, its lamps and messages have nothing of ours under them.
 *
 *   LOOKS                         the looks by name
 *   specOf(f), keyOfSpec(spec)    what a face depends on
 *                                 (f.shape 'behind' or 'edge': over the phone's map, cluster-wide.js; f.music: the equalizer)
 *   new Faces(regions)
 *     .step(f, ms)                works at most about ms on the face f needs; the face to draw with, or null: none yet
 *     .now(f)                     the face at once (tools, tests)
 *   draw(name, cv, f, face)       one region's picture; f is panel-draw.js's frame
 *
 * Text at least 24 px, what carries a value at least 3 px (D71); the finest marks of a scale are finer, as on any dial.
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const { Canvas } = (function () { try { return require('./kit/canvas'); } catch (e) { return require('../../kit/runtime/canvas'); } })();
const fonts = (function () { try { return require('./kit/fonts'); } catch (e) { return require('../../kit/runtime/fonts'); } })();
const I18n = (function () { try { return require('./kit/i18n'); } catch (e) { return require('../../kit/runtime/i18n'); } })();
const TEMPS = (function () { try { return require('./garage_engine').TEMPS; } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require('../../lib/engine').TEMPS; } })();
const C = require('./cluster-look');
const WIDE = require('./cluster-wide');

const RAD = Math.PI / 180, MIN_TEXT = C.MIN_TEXT;
const num = (x) => typeof x === 'number' && isFinite(x);
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const scale = (c, k) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;
const hash = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** smooth 1-D noise, -1..1 */
const noise1 = (t, seed) => { const i = Math.floor(t), f = t - i, a = hash(i, seed), b = hash(i + 1, seed); return (a + (b - a) * f * f * (3 - 2 * f)) * 2 - 1; };
/** the same, closed over a full turn: t in degrees, f whole steps per degree */
const noiseA = (deg, f, seed) => { const n = 360 * f, t = ((deg + 360) % 360) * f, i = Math.floor(t), q = t - i, a = hash(i % n, seed), b = hash((i + 1) % n, seed); return (a + (b - a) * q * q * (3 - 2 * q)) * 2 - 1; };
const angOf = (dx, dy) => Math.atan2(dx, -dy) / RAD;                       // degrees, clockwise from 12 o'clock
const angDiff = (a, b) => { let d = a - b; while (d > 180) d -= 360; while (d < -180) d += 360; return d; };

/* ---- text: the kit's glyphs, drawn at their baked size and brought to the asked size by true area averaging ---- */
function textMask(str, size, font, spacing) {
    str = String(str); size = Math.max(MIN_TEXT, size);
    const f = fonts.get(font, size, str), B = f.size, k = size / B, sp = (spacing || 0) / k, o = { raw: true, font: font, spacing: sp };
    const probe = new Canvas(1, 1), tw = probe.textWidth(str, B, o), wB = Math.ceil(tw) + 16, asc = Math.ceil(B * 1.1) + 4, hB = asc + Math.ceil(B * 0.4) + 4;
    const cv = new Canvas(wB, hB); cv.text(str, 8, asc, B, [255, 255, 255, 255], o);
    const sat = new Float64Array((wB + 1) * (hB + 1));
    for (let y = 0; y < hB; y++) { let row = 0; for (let x = 0; x < wB; x++) { row += cv.d[(y * wB + x) * 4 + 3]; sat[(y + 1) * (wB + 1) + x + 1] = sat[y * (wB + 1) + x + 1] + row; } }
    return { sat: sat, wB: wB, hB: hB, k: k, asc: asc, width: tw * k };
}
const satAt = (m, x, y) => {
    x = x < 0 ? 0 : x > m.wB ? m.wB : x; y = y < 0 ? 0 : y > m.hB ? m.hB : y;
    const ix = Math.min(m.wB - 1, Math.floor(x)), iy = Math.min(m.hB - 1, Math.floor(y)), fx = x - ix, fy = y - iy, s = m.sat, w = m.wB + 1;
    const a = s[iy * w + ix], b = s[iy * w + ix + 1], c = s[(iy + 1) * w + ix], d = s[(iy + 1) * w + ix + 1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
};
/** every covered pixel of a text: put(px, py, coverage). y is the baseline. Returns the width. */
function eachText(str, x, y, size, font, align, spacing, put) {
    const m = textMask(str, size, font, spacing), k = m.k;
    const x0 = (align === 'center' ? x - m.width / 2 : align === 'right' ? x - m.width : x) - 8 * k, y0 = y - m.asc * k;
    const xa = Math.floor(x0), xb = Math.ceil(x0 + m.wB * k), ya = Math.floor(y0), yb = Math.ceil(y0 + m.hB * k);
    const inv = 1 / k, norm = k * k / 255;
    for (let py = ya; py < yb; py++) {
        const s0 = (py - y0) * inv, s1 = (py + 1 - y0) * inv;
        for (let px = xa; px < xb; px++) {
            const u0 = (px - x0) * inv, u1 = (px + 1 - x0) * inv;
            const v = (satAt(m, u1, s1) - satAt(m, u0, s1) - satAt(m, u1, s0) + satAt(m, u0, s0)) * norm;
            if (v > 0.003) put(px, py, v > 1 ? 1 : v);
        }
    }
    return m.width;
}
/* The moving words and numbers: a text once averaged is kept as a small mask, so a frame only lays masks down. */
let masks = new Map();
const MASKS_MAX = 240;
function mask(str, size, font, align, spacing) {
    const key = [str, size, font, align, spacing || 0].join('|'), had = masks.get(key);
    if (had) return had;
    if (masks.size >= MASKS_MAX) masks = new Map();
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const px = [], width = eachText(str, 0, 0, size, font, align, spacing, (x, y, v) => { px.push(x, y, v); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; });
    const w = Math.max(0, x1 - x0 + 1), h = Math.max(0, y1 - y0 + 1), a = new Uint8Array(w * h);
    for (let i = 0; i < px.length; i += 3) a[(px[i + 1] - y0) * w + px[i] - x0] = Math.round(px[i + 2] * 255);
    const m = { x: x0, y: y0, w: w, h: h, a: a, width: width };
    masks.set(key, m);
    return m;
}
const textW = (str, size, font, spacing) => mask(str, size, font, 'left', spacing).width;

/* ---- the still picture: float RGB, shaded per pixel, dithered once into bytes ---- */
/** r: the region's window on the panel */
function Layer(r) { this.x = r.x; this.y = r.y; this.w = r.w; this.h = r.h; this.c = new Float32Array(r.w * r.h * 3); }
Layer.prototype.over = function (x, y, c, a) { x -= this.x; y -= this.y; if (a <= 0 || x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = (y * this.w + x) * 3, d = this.c; d[i] += (c[0] - d[i]) * a; d[i + 1] += (c[1] - d[i + 1]) * a; d[i + 2] += (c[2] - d[i + 2]) * a; };
Layer.prototype.text = function (str, x, y, size, c, font, align, spacing, shadow) {
    const self = this;
    if (shadow) eachText(str, x + shadow[0], y + shadow[1], size, font, align, spacing, (px, py, v) => self.over(px, py, [0, 0, 0], v * shadow[2]));
    return eachText(str, x, y, size, font, align, spacing, (px, py, v) => self.over(px, py, typeof c === 'function' ? c(px, py) : c, v));
};
/** into bytes; a fixed dither of one step hides the bands of the dark gradients, and true black stays true black */
Layer.prototype.bytes = function* () {
    const W = this.w, H = this.h, out = new Uint8Array(W * H * 4), c = this.c;
    for (let y = 0, i = 0, j = 0; y < H; y++) { yield; for (let x = 0; x < W; x++, i += 3, j += 4) {
        const n = hash(x + this.x, y + this.y) - 0.5, n2 = hash(x + this.x + 911, y + this.y + 57) - 0.5;
        for (let q = 0; q < 3; q++) { const v = c[i + q]; out[j + q] = v < 0.35 ? 0 : v > 254 ? 255 : Math.max(0, Math.round(v + (n + n2) * 0.9)); }
        out[j + 3] = 255;
    } }
    return out;
};
/** The same on glass (over the phone's map): A is what covers it, c the colour already times that. */
function Glass(r) { Layer.call(this, r); this.A = new Float32Array(r.w * r.h); }
Glass.prototype = Object.create(Layer.prototype);
Glass.prototype.over = function (x, y, c, a) { const px = x - this.x, py = y - this.y; if (a <= 0 || px < 0 || py < 0 || px >= this.w || py >= this.h) return; const j = py * this.w + px; this.A[j] += (1 - this.A[j]) * a; Layer.prototype.over.call(this, x, y, c, a); };
Glass.prototype.bytes = function* () {
    for (let i = 0; i < this.A.length; i++) { const a = this.A[i]; if (a > 0 && a < 1) { this.c[i * 3] /= a; this.c[i * 3 + 1] /= a; this.c[i * 3 + 2] /= a; } if (i % 8192 === 0) yield; }
    const out = yield* Layer.prototype.bytes.call(this);
    for (let i = 0; i < this.A.length; i++) out[i * 4 + 3] = Math.round(clamp(this.A[i]) * 255);
    return out;
};

/**
 * One dial: a metal ring, a satin face ring lit from above, ticks and numbers, a lip, and a true black well in the
 * middle (the car's gear letter or our own speed stands there).
 * g: cx cy R (outside of the ring) rFace (face ends) rLip (lip ends, face starts) rWell (black inside)
 *    a0 sweep max, ticks [{ step, r0, r1, w, c, not }], nums { step, r, size, font, div }, red (value the red starts at)
 */
function* dial(S, g, P) {
    const W = S.w, H = S.h;
    const cx = g.cx, cy = g.cy, RO = g.R, pad = P.halo ? 30 : 2;
    const A = (v) => g.a0 + g.sweep * v / g.max;
    const LX = -0.28, LY = -0.74, LZ = 0.61;                               // the light: above, a little to the left, in front
    // numbers first, into their own coverage, so the shader can give them a shadow and their colour
    const nm = new Float32Array(W * H), nr = new Float32Array(W * H);
    if (g.nums) for (let v = 0; v <= g.max + 1e-6; v += g.nums.step) {
        const a = A(v) * RAD, r = g.nums.r, isRed = g.red != null && v >= g.red, dst = isRed ? nr : nm;
        const s = String(Math.round(v / (g.nums.div || 1))), z = g.nums.size;
        eachText(s, cx + r * Math.sin(a), cy - r * Math.cos(a) + z * 0.355, z, g.nums.font, 'center', 0, (px, py, c) => { const qx = px - S.x, qy = py - S.y; if (qx < 0 || qy < 0 || qx >= W || qy >= H) return; const i = qy * W + qx; if (c > dst[i]) dst[i] = c; });
        yield;
    }
    const tickCov = (r, ang) => {                                           // [coverage, level index]
        let best = 0, lev = -1, val = 0;
        for (let i = 0; i < g.ticks.length; i++) {
            const t = g.ticks[i]; if (r < t.r0 - 1 || r > t.r1 + 1) continue;
            let n = Math.round((ang - g.a0) / g.sweep * g.max / t.step); n = Math.max(0, Math.min(Math.floor(g.max / t.step + 1e-6), n));
            const v = n * t.step; if (t.not && Math.abs(v / t.not - Math.round(v / t.not)) < 1e-6) continue;
            const d = angDiff(ang, A(v)) * RAD, perp = Math.abs(r * Math.sin(d)), al = r * Math.cos(d);
            const c = clamp(t.w / 2 - perp + 0.5) * clamp(Math.min(al - t.r0, t.r1 - al) + 0.5);
            if (c > best) { best = c; lev = i; val = v; }
        }
        return [best, lev, val];
    };
    const seg = g.seg != null ? new Float32Array(W * H) : null;
    const x0 = Math.max(S.x, Math.floor(cx - RO - pad)), x1 = Math.min(S.x + W - 1, Math.ceil(cx + RO + pad)), y0 = Math.max(S.y, Math.floor(cy - RO - pad)), y1 = Math.min(S.y + H - 1, Math.ceil(cy + RO + pad));
    const col = [0, 0, 0];
    const mixc = (c, a) => { col[0] += (c[0] - col[0]) * a; col[1] += (c[1] - col[1]) * a; col[2] += (c[2] - col[2]) * a; };
    for (let y = y0; y <= y1; y++) { yield; for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy, r = Math.sqrt(dx * dx + dy * dy);
        if (r > RO + pad) continue;
        if (r < g.rWell - 1) { S.over(x, y, [0, 0, 0], 1); continue; }
        const ang = angOf(dx, dy), ux = dx / r, uy = dy / r;
        col[0] = col[1] = col[2] = 0;
        // --- face
        if (r > g.rLip - 1 && r < g.rFace + 1) {
            const top = 0.5 - dy / (2 * RO), k = (r - g.rLip) / (g.rFace - g.rLip);
            const ca = Math.cos((ang - P.lightAng) * RAD), bow = Math.pow(ca * ca, P.bowPow) * (ca > 0 ? 1 : P.bowBack);
            const grain = noise1(r * P.grainF, 7) * 0.6 + noise1(r * P.grainF * 2.7, 9) * 0.4;
            let l = lerp(P.faceLo, P.faceHi, top * top) + bow * (P.bow + P.bowGrain * grain) * (0.55 + 0.45 * Math.sin(Math.PI * clamp(k))) + grain * P.grain + (hash(x, y) - 0.5) * P.satin;
            if (P.sun) l *= 1 + P.sun * (noiseA(ang, P.sunF, 5) * 0.55 + noiseA(ang, P.sunF * 3, 6) * 0.45) * (0.5 + 0.5 * bow);
            if (P.glass) l += P.glass * Math.pow(clamp(top), 3) * Math.pow(Math.sin(Math.PI * clamp(k)), 0.7);
            if (g.chapter && r > g.chapter[0]) { const ck = clamp(r - g.chapter[0] + 0.5); l = lerp(l, lerp(P.chapLo, P.chapHi, top) + (hash(x, y) - 0.5) * P.satin, ck); l *= 1 - 0.5 * Math.pow(1 - smooth((r - g.chapter[0]) / 5), 2) * ck; }
            l *= 1 - P.rimShade * Math.pow(smooth((k - (1 - P.rimW)) / P.rimW), 1.6);           // the ring's shadow on the face
            l *= 1 - P.lipShade * Math.pow(1 - smooth(k / P.lipW), 2);                           // the face falls away to the well
            if (g.band) { const bk = smooth((r - g.band[0]) / 1.5) * smooth((g.band[1] - r) / 1.5); l *= 1 - P.bandShade * bk; }
            col[0] = l * P.faceTint[0]; col[1] = l * P.faceTint[1]; col[2] = l * P.faceTint[2];
            // the red part of the scale, and its light on the face
            if (g.red != null && g.redR) {
                const aR = A(g.red), aM = A(g.max), inA = clamp((ang - aR) * RAD * r + 0.5) * clamp((aM - ang) * RAD * r + 0.5 + g.redOver);
                const soft = smooth(((ang - aR) * RAD * r + 10) / 24) * smooth(((aM - ang) * RAD * r + 10) / 24);
                if (soft > 0) { const gl = Math.exp(-Math.max(0, g.redR[0] - r) / P.redGlowR) * P.redGlow * soft * (r < g.redR[1] ? 1 : 0); col[0] += P.red[0] * gl; col[1] += P.red[1] * gl; col[2] += P.red[2] * gl; }
                if (inA > 0) {
                    const inR = clamp(r - g.redR[0] + 0.5) * clamp(g.redR[1] - r + 0.5);
                    const sh = 0.82 + 0.3 * (0.5 - dy / (2 * RO));
                    mixc([P.red[0] * sh, P.red[1] * sh, P.red[2] * sh], inR * inA);
                }
            }
            if (g.edge) for (let i = 0; i < g.edge.length; i++) { const e = g.edge[i], dd = Math.abs(r - e[0]), gl = Math.exp(-dd / e[2]) * P.edgeGlow, cv = clamp(e[1] / 2 - dd + 0.5) * P.edgeA; col[0] += P.edge[0] * gl; col[1] += P.edge[1] * gl; col[2] += P.edge[2] * gl; mixc(P.edge, cv); }
            if (g.line) for (let i = 0; i < g.line.length; i++) mixc(P.minor, clamp(g.line[i][1] / 2 - Math.abs(r - g.line[i][0]) + 0.5) * P.lineA * (ang >= g.a0 - 0.3 && ang <= g.a0 + g.sweep + 0.3 ? 1 : 0));
            // ticks: a soft shadow under them, then the tick, lit a little more at the top of the dial
            if (P.tickShadow > 0) { const sx = dx - P.shadow[0], sy = dy - P.shadow[1], sr = Math.sqrt(sx * sx + sy * sy), ts = tickCov(sr, angOf(sx, sy)); if (ts[0] > 0) mixc([0, 0, 0], ts[0] * P.tickShadow); }
            const tk = tickCov(r, ang);
            if (seg && tk[1] === g.seg) seg[(y - S.y) * W + x - S.x] = tk[0];
            if (tk[0] > 0) {
                const t = g.ticks[tk[1]], isRed = g.red != null && tk[2] >= g.red - 1e-6, c0 = isRed ? (P[t.redC] || P.redTick || P[t.c]) : P[t.c], sh = P.tickLit ? 0.86 + 0.2 * top : 1;
                mixc([c0[0] * sh, c0[1] * sh, c0[2] * sh], tk[0]);
            }
            const i = (y - S.y) * W + x - S.x;
            if (P.numShadow > 0) { const j = i - Math.round(P.shadow[1] * 1.5) * W - Math.round(P.shadow[0] * 1.5); const s = Math.max(nm[j] || 0, nr[j] || 0); if (s > 0) mixc([0, 0, 0], s * P.numShadow); }
            if (nm[i] > 0) { const sh = P.tickLit ? 0.88 + 0.16 * top : 1; mixc([P.num[0] * sh, P.num[1] * sh, P.num[2] * sh], nm[i]); }
            if (nr[i] > 0) mixc(P.redNum || P.red, nr[i]);
        }
        // --- the lip into the well: its lower half faces the light
        if (r < g.rLip + 0.5) {
            const k = (r - g.rWell) / (g.rLip - g.rWell), nrad = -(0.35 + 0.6 * (1 - k)), nz = Math.sqrt(1 - nrad * nrad);
            const dif = Math.max(0, nrad * ux * LX + nrad * uy * LY + nz * LZ), sp = Math.pow(Math.max(0, nrad * uy * -0.62 + nz * 0.78), P.lipSpecPow);
            const l = P.lipAmb + P.lipDif * dif + P.lipSpec * sp;
            const c = [l * P.metal[0], l * P.metal[1], l * P.metal[2]];
            if (r > g.rLip - 0.5) mixc(c, clamp(g.rLip - r + 0.5)); else { col[0] = c[0]; col[1] = c[1]; col[2] = c[2]; }
            const inner = clamp(r - g.rWell + 0.5); col[0] *= inner; col[1] *= inner; col[2] *= inner;
        }
        // --- the ring
        if (r > g.rFace - 0.5) {
            const t = clamp((r - g.rFace) / (RO - g.rFace)), nrad = (t - P.ringCrest) * 2 * 0.88, nn = Math.max(-0.95, Math.min(0.95, nrad)), nz = Math.sqrt(1 - nn * nn);
            const dif = Math.max(0, nn * ux * LX + nn * uy * LY + nz * LZ);
            const hx = LX, hy = LY, hz = LZ + 1, hl = Math.sqrt(hx * hx + hy * hy + hz * hz), sp = Math.pow(Math.max(0, (nn * ux * hx + nn * uy * hy + nz * hz) / hl), P.ringSpecPow);
            const fl = P.flute ? Math.sin(ang * RAD * P.flute) * smooth((t - 0.12) / 0.1) * smooth((0.88 - t) / 0.1) : 0;
            const con = 0.5 + 0.5 * Math.cos(2 * (ang - P.conicAng) * RAD), streak = 1 + P.ringGrain * noise1(r * 3.1, 3);
            let l = (P.ringAmb + P.ringDif * dif * lerp(1 - P.conic, 1, con)) * streak * (1 + (P.fluteAmp || 0) * fl) + P.ringSpec * sp * lerp(0.35, 1, con) * (1 + (P.fluteAmp || 0) * 1.5 * fl);
            if (P.ringStep) l *= 1 - 0.8 * Math.exp(-Math.pow((t - P.ringStep) / 0.045, 2));                       // a stepped ring: a fine groove
            l *= 1 - 0.75 * Math.pow(1 - smooth(t / 0.22), 2); l *= 1 - 0.55 * Math.pow(smooth((t - 0.8) / 0.2), 2);   // dark seams
            const c = [l * P.metal[0], l * P.metal[1], l * P.metal[2]];
            mixc(c, clamp(r - g.rFace + 0.5));
            if (r > RO - 0.5) {
                const a = clamp(r - RO + 0.5), hk = P.halo ? P.halo * Math.exp(-(r - RO) / P.haloR) * (0.6 + 0.4 * (0.5 - dy / (2 * RO))) : 0;
                mixc([hk * P.haloTint[0], hk * P.haloTint[1], hk * P.haloTint[2]], a);
            }
        }
        S.over(x, y, col, 1);
    } }
    return seg;
}

/**
 * The bridge between the two dials: a low plate with hollow sides that follow the rings, lit along its upper edge.
 * b: yt yb (top, bottom), cl cr (the dials' centres x), cy, rr (how far from the centres its sides stay), round
 */
function* bridge(S, b, P) {
    if (!P.plate) return;
    const xa = Math.max(S.x, b.cl), xb = Math.min(S.x + S.w - 1, b.cr);
    for (let y = b.yt - 1; y <= b.yb + 1; y++) { yield; for (let x = xa; x <= xb; x++) {
        const px = x + 0.5, py = y + 0.5, d = Math.max(b.yt - py, py - b.yb);
        if (d > 0.5) continue;
        const rm = Math.min(Math.sqrt((px - b.cl) * (px - b.cl) + (py - b.cy) * (py - b.cy)), Math.sqrt((px - b.cr) * (px - b.cr) + (py - b.cy) * (py - b.cy))) - b.rr;
        if (rm < -2) continue;
        const k = (py - b.yt) / (b.yb - b.yt), mid = 1 - Math.abs(px - (b.cl + b.cr) / 2) / ((b.cr - b.cl) / 2 - b.rr);
        const ao = 0.12 + 0.88 * smooth(rm / b.ao);                                               // the dials stand on it and shade it
        let l = lerp(P.plateHi, P.plateLo, Math.pow(clamp(k), 0.7)) * ao * (0.7 + 0.3 * smooth(mid)) + (hash(x, y) - 0.5) * P.satin * 0.5;
        l *= 0.25 + 0.75 * smooth((b.yb - py) / 70);                                              // and it sinks into the dark below
        l += clamp(1.5 - Math.abs(py - b.yt - 1.2)) * P.plateEdge * ao * smooth(mid * 1.1);       // the upper edge catches the light
        S.over(x, y, [l * P.faceTint[0], l * P.faceTint[1], l * P.faceTint[2]], clamp(0.5 - d));
    } }
}

/* ---- what moves: a thin blade over the face ring, with its own light and a shadow ---- */
function needle(T, cx, cy, ang, r0, r1, N) {
    const a = ang * RAD, ux = Math.sin(a), uy = -Math.cos(a), pad = Math.ceil(Math.max(N.glowR * Math.log(Math.max(1, N.glow / 0.012)), N.shadow > 0 ? N.shR + Math.max(Math.abs(N.sh[0]), Math.abs(N.sh[1])) : 0) + 2);   // no further than its light shows: every cell it touches is sent
    const ax = cx + ux * r0, ay = cy + uy * r0, bx = cx + ux * r1, by = cy + uy * r1;
    const d = T.d, x0 = Math.max(T.x, Math.floor(Math.min(ax, bx) - pad)), x1 = Math.min(T.x + T.w - 1, Math.ceil(Math.max(ax, bx) + pad)), y0 = Math.max(T.y, Math.floor(Math.min(ay, by) - pad)), y1 = Math.min(T.y + T.h - 1, Math.ceil(Math.max(ay, by) + pad));
    const dist = (px, py) => {                                              // signed distance to the tapered blade
        const u = px * ux + py * uy, v = Math.abs(px * -uy + py * ux), k = clamp((u - r0) / (r1 - r0)), hw = lerp(N.w0, N.w1, k);
        const du = Math.max(r0 - u, u - r1);
        return [du > 0 ? Math.sqrt(du * du + Math.max(0, v - hw) * Math.max(0, v - hw)) : v - hw, k, v / hw];
    };
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - cx, py = y + 0.5 - cy, i = ((y - T.y) * T.w + x - T.x) * 4;
        const rr = Math.sqrt(px * px + py * py); if (rr < N.clip0 || rr > N.clip1) continue;
        if (d[i] + d[i + 1] + d[i + 2] === 0 && rr < N.clip0 + 0.5) continue;
        let r = d[i], g = d[i + 1], b = d[i + 2];
        const q = dist(px, py), dd = q[0];
        if (N.shadow > 0) { const s = dist(px - N.sh[0], py - N.sh[1]), sa = N.shadow * smooth(0.5 - s[0] / (2 * N.shR)); if (sa > 0) { r *= 1 - sa; g *= 1 - sa; b *= 1 - sa; } }
        if (dd < pad) {
            const gl = (N.glow * Math.exp(-Math.max(0, dd) / N.glowR) - 0.012) * (0.55 + 0.45 * q[1]);
            if (gl > 0) { const gc = N.glowC || N.c; r += gc[0] * gl; g += gc[1] * gl; b += gc[2] * gl; }
            const cov = clamp(0.5 - dd);
            if (cov > 0) {
                const core = 1 - q[2] * q[2], m = clamp(core * N.core) * (0.35 + 0.65 * q[1]), tip = (0.8 + 0.2 * q[1]) * (0.45 + 0.55 * smooth(q[1] / 0.16));
                const tc = N.tipC && q[1] > N.tipFrom ? N.tipC : null, c0 = tc || N.c, h0 = tc || N.hot;
                const cr = lerp(c0[0], h0[0], m) * tip, cg = lerp(c0[1], h0[1], m) * tip, cb = lerp(c0[2], h0[2], m) * tip;
                r += (cr - r) * cov; g += (cg - g) * cov; b += (cb - b) * cov;
            }
        }
        d[i] = r > 255 ? 255 : r + 0.5; d[i + 1] = g > 255 ? 255 : g + 0.5; d[i + 2] = b > 255 ? 255 : b + 0.5;
    }
}
const over = (T, x, y, c, a) => {
    x -= T.x; y -= T.y; if (a <= 0 || x < 0 || y < 0 || x >= T.w || y >= T.h) return;
    const i = (y * T.w + x) * 4, d = T.d;
    if (d[i + 3] < 255) { const A = d[i + 3] / 255, o = a + A * (1 - a); a = a / o; d[i + 3] = Math.round(o * 255); }     // over the phone's map
    d[i] += (c[0] - d[i]) * a; d[i + 1] += (c[1] - d[i + 1]) * a; d[i + 2] += (c[2] - d[i + 2]) * a;
};
/** Light added to a pixel. */
const shineAt = (T, x, y, c, k) => { x -= T.x; y -= T.y; if (x < 0 || y < 0 || x >= T.w || y >= T.h) return; const i = (y * T.w + x) * 4, d = T.d; for (let q = 0; q < 3; q++) d[i + q] = Math.min(255, d[i + q] + c[q] * k); };
/** The places of a scale between r0 and r1 with their angle, found once with the face; seg: only its own segments. */
function* places(S, cx, cy, r0, r1, a0, a1, seg) {
    const at = [], an = [], rr = [], mm = [];
    for (let y = Math.max(S.y, Math.floor(cy - r1 - 1)); y <= Math.min(S.y + S.h - 1, cy + r1 + 1); y++) {
        yield;
        for (let x = Math.max(S.x, Math.floor(cx - r1 - 1)); x <= Math.min(S.x + S.w - 1, cx + r1 + 1); x++) {
            const px = x + 0.5 - cx, py = y + 0.5 - cy, r = Math.sqrt(px * px + py * py); if (r > r1 || r < r0) continue;
            const j = (y - S.y) * S.w + x - S.x, m = seg ? seg[j] : 1; if (!(m > 0)) continue;
            const a = angOf(px, py); if (a < a0 - 1 || a > a1 + 1) continue;
            at.push(j * 4); an.push(a); rr.push(r); mm.push(m);
        }
    }
    return { i: Uint32Array.from(at), a: Float32Array.from(an), r: Float32Array.from(rr), m: seg ? Float32Array.from(mm) : null };
}
/**
 * The part of the scale already passed, lit: a thin line along the scale and its light on the face. Its colour at a
 * place never depends on the value, so a moving needle changes only the pixels beside itself.
 */
function trail(T, p, a0, a1, sweep, t) {
    const d = T.d;
    for (let n = 0; n < p.i.length; n++) {
        const ang = p.a[n], r = p.r[n]; if (ang > a1 + 0.5) continue;
        const e = Math.min((ang - a0) * RAD * r + 0.5, (a1 - ang) * RAD * r + 0.5); if (e <= 0) continue;
        const k = clamp(e) * (t.from + (1 - t.from) * clamp((ang - a0) / sweep * t.rise)), i = p.i[n];
        const gl = (r < t.r ? Math.exp(-(t.r - r) / t.glowR) : 0) * t.glow * k, cov = clamp(t.w / 2 - Math.abs(r - t.r) + 0.5) * k;
        for (let q = 0; q < 3; q++) { let v = d[i + q] + t.c[q] * gl; v += (t.c[q] - v) * cov; d[i + q] = v > 255 ? 255 : v + 0.5; }
    }
}
/** The small segments of a scale: up to the value lit (whole ones only), past the cold oil's limit amber, past the red line red. */
function segments(T, p, a0, a1, sweep, t, aRed, aCold, P) {
    const d = T.d, last = a1 === null ? -1e9 : a0 + Math.floor((a1 - a0) / t.step + 0.5) * t.step + t.step / 2;
    for (let n = 0; n < p.i.length; n++) {
        const ang = p.a[n], on = ang <= last, red = aRed !== null && ang >= aRed - t.step / 2, amber = !red && aCold !== null && ang >= aCold - t.step / 2;
        if (!on && !amber) continue;
        const c = red ? t.cRed : amber ? P.amber : t.c, i = p.i[n], k = p.m[n] * (on ? red || amber ? 1 : t.from + (1 - t.from) * clamp((ang - a0) / sweep * t.rise) : 0.34);
        d[i] += (c[0] - d[i]) * k; d[i + 1] += (c[1] - d[i + 1]) * k; d[i + 2] += (c[2] - d[i + 2]) * k;
    }
}
/** A part of a ring over the picture, from a0 to a1. */
function ring(T, cx, cy, r0, r1, a0, a1, c, alpha) {
    const ro = r1 + 1, ri = Math.max(0, r0 - 1), whole = a1 - a0 >= 359.9;
    for (let y = Math.max(T.y, Math.floor(cy - ro)); y <= Math.min(T.y + T.h - 1, cy + ro); y++) {
        const py = y + 0.5 - cy, xo = Math.sqrt(Math.max(0, ro * ro - py * py)), xi = Math.sqrt(Math.max(0, ri * ri - py * py));
        for (let x = Math.floor(cx - xo); x <= cx + xo; x++) {
            if (xi > 2 && x > cx - xi + 1 && x < cx + xi - 2) { x = Math.floor(cx + xi - 2); continue; }
            const px = x + 0.5 - cx, r = Math.sqrt(px * px + py * py), k = clamp(r - r0 + 0.5) * clamp(r1 - r + 0.5); if (k <= 0) continue;
            const ang = whole ? 0 : angOf(px, py), e = whole ? 1 : clamp((ang - a0) * RAD * r + 0.5) * clamp((a1 - ang) * RAD * r + 0.5);
            over(T, x, y, c, k * e * alpha);
        }
    }
}
/** One mark on a scale. */
function mark(T, cx, cy, ang, r0, r1, w, c) {
    const a = ang * RAD, sx = Math.sin(a), sy = -Math.cos(a), mx = cx + sx * (r0 + r1) / 2, my = cy + sy * (r0 + r1) / 2, q = Math.ceil((r1 - r0) / 2 + w);
    for (let y = Math.floor(my - q); y <= my + q; y++) for (let x = Math.floor(mx - q); x <= mx + q; x++) {
        const px = x + 0.5 - cx, py = y + 0.5 - cy, al = px * sx + py * sy, perp = Math.abs(px * -sy + py * sx);
        over(T, x, y, c, clamp(w / 2 - perp + 0.5) * clamp(al - r0 + 0.5) * clamp(r1 - al + 0.5));
    }
}
/** A moving text on the picture; its place is a whole pixel. Returns its width. */
function put(T, str, x, y, size, c, font, align, spacing) {
    const m = mask(str, size, font, align, spacing), fn = typeof c === 'function';
    x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < m.h; j++) { const k = fn ? c(y + m.y + j) : c; for (let i = 0; i < m.w; i++) { const v = m.a[j * m.w + i]; if (v) over(T, x + m.x + i, y + m.y + j, k, v / 255); } }
    return m.width;
}
/** The same with a soft shadow under it, sh strong. */
function putS(T, str, x, y, size, c, font, align, spacing, sh) {
    if (sh) { const m = mask(str, size, font, align, spacing), X = Math.round(x), Y = Math.round(y); [[1, 2, 0.6], [0, 1, 0.5]].forEach((o) => { for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) { const v = m.a[j * m.w + i]; if (v) over(T, X + m.x + i + o[0], Y + m.y + j + o[1], [0, 0, 0], v / 255 * o[2] * sh); } }); }
    return put(T, str, x, y, size, c, font, align, spacing);
}
/** A text made to fit: smaller first, down to min, then cut with three dots. The last few are kept. */
let fits = [];
function fit(str, size, min, font, room) {
    const key = [str, size, min, font, room].join('|'), had = fits.filter((q) => q.key === key)[0]; if (had) return had;
    const cv = new Canvas(1, 1), w = (s, z) => cv.textWidth(s, z, { raw: true, font: font }); let s = String(str), z = size;
    while (z > min && w(s, z) > room) z -= 1;
    if (w(s, z) > room) { let ch = Array.from(s); while (ch.length > 1 && w(ch.join('').trim() + '...', z) > room) ch = ch.slice(0, -1); s = ch.join('').trim() + '...'; }
    const o = { key: key, s: s, z: z }; fits = [o].concat(fits).slice(0, 8);
    return o;
}
/** digits that keep their places: each in a slot as wide as the widest, so a change redraws only the digit that changed */
function digits(T, v, x, y, size, c, font) {
    const s = String(v); let adv = 0; for (let i = 0; i < 10; i++) adv = Math.max(adv, textW(String(i), size, font));
    adv = Math.round((adv - size * 0.015) / 2) * 2;                          // even: half a slot is a whole pixel
    for (let i = 0; i < s.length; i++) put(T, s[i], x + adv * (i + 0.5 - s.length / 2), y, size, c, font, 'center');
}

const CXL = 384, CXR = 1536, CY = 358;                                     // BMW's gear letter is centred at 1536, 358

const LOOKS = {};
/* ------------------------------------------------------------------ steel: graphite, ivory, one orange blade */
LOOKS.steel = {
    coldR: [245.5, 253.5],
    big: { R: 276, rFace: 262, rLip: 168, rWell: 160, a0: -130, sweep: 260 },
    speed: { max: 260, ticks: [{ step: 20, r0: 232, r1: 253, w: 5, c: 'tick' }, { step: 10, not: 20, r0: 240, r1: 253, w: 3, c: 'tick2' }, { step: 5, not: 10, r0: 246, r1: 253, w: 2, c: 'minor' }],
        nums: { step: 20, r: 199, size: 30, font: 'gear_barlow' }, line: [[254.5, 1.5]], markR: [230, 253, 4.5] },
    revs: { ticks: [{ step: 1000, r0: 226, r1: 253, w: 5.5, c: 'tick' }, { step: 500, not: 1000, r0: 236, r1: 253, w: 3, c: 'tick2' }, { step: 100, not: 500, r0: 245.5, r1: 253, w: 1.5, c: 'minor' }],
        nums: { step: 1000, r: 199, size: 38, font: 'gear_barlow', div: 1000 }, line: [[254.5, 1.5]], redR: [245.5, 253.5], redOver: 2 },
    small: { R: 118, rFace: 111, rLip: 82, rWell: 77, a0: -125, sweep: 250, max: 100, tip: 106,
        ticks: [{ step: 50, r0: 91, r1: 106, w: 4, c: 'tick' }, { step: 12.5, not: 50, r0: 97, r1: 106, w: 3, c: 'tick2' }], line: [[107.5, 1.5]], redR: [100.5, 106.5], redOver: 2 },
 tip: 256, bridge: { yt: 156, yb: 560, cl: CXL, cr: CXR, cy: CY, rr: 276, ao: 90 },
    day: {
        lightAng: -20, faceLo: 9, faceHi: 40, bow: 22, bowGrain: 10, bowPow: 3, bowBack: 0.45, grain: 1.5, grainF: 1.9, satin: 1.4, rimShade: 0.85, rimW: 0.15, lipShade: 0.55, lipW: 0.2, bandShade: 0,
        faceTint: [0.95, 1, 1.08], metal: [1, 1.01, 1.04], ringAmb: 22, ringDif: 150, ringSpec: 170, ringSpecPow: 26, ringCrest: 0.46, conic: 0.6, conicAng: -22, ringGrain: 0.1,
        lipAmb: 6, lipDif: 100, lipSpec: 80, lipSpecPow: 6, plate: 1, hair: 0.5, plateHi: 26, plateLo: 9, plateEdge: 58, halo: 0, haloR: 10, haloTint: [1, 1, 1],
        tick: [246, 238, 218], tick2: [212, 205, 188], minor: [142, 138, 128], num: [246, 238, 218], red: [236, 40, 26], redNum: [255, 62, 40], redTick: [255, 236, 226], lineA: 0.7,
        tickShadow: 0.6, numShadow: 0.55, shadow: [1, 2.2], tickLit: true, redGlow: 0.2, redGlowR: 18,
        text: [246, 240, 226], cap: [168, 164, 152], sport: [255, 58, 36],
        needle: { w0: 6.4, w1: 2.6, c: [255, 78, 12], hot: [255, 176, 96], core: 1.15, glow: 0.36, glowR: 3.2, shadow: 0.6, sh: [2, 5], shR: 4 },
        trail: { r: 257.5, w: 3, c: [255, 96, 22], glow: 0.16, glowR: 7, from: 0.4, rise: 1.6 },
    },
    night: {
        lightAng: -20, faceLo: 1.2, faceHi: 4.6, bow: 2.2, bowGrain: 1.2, bowPow: 3, bowBack: 0.45, grain: 0.3, grainF: 1.9, satin: 0.5, rimShade: 0.85, rimW: 0.15, lipShade: 0.55, lipW: 0.2, bandShade: 0,
        faceTint: [1.1, 0.96, 0.86], metal: [1, 0.8, 0.58], ringAmb: 3, ringDif: 26, ringSpec: 20, ringSpecPow: 26, ringCrest: 0.46, conic: 0.6, conicAng: -22, ringGrain: 0.1,
        lipAmb: 1, lipDif: 20, lipSpec: 12, lipSpecPow: 6, plate: 0, hair: 0.45, halo: 0, haloR: 10, haloTint: [1, 1, 1],
        tick: [178, 102, 32], tick2: [140, 80, 27], minor: [92, 54, 21], num: [186, 106, 33], red: [150, 34, 22], redNum: [176, 44, 28], redTick: [170, 96, 60], lineA: 0.6,
        tickShadow: 0, numShadow: 0, shadow: [1, 2.2], tickLit: false, redGlow: 0.1, redGlowR: 14,
        text: [196, 112, 34], cap: [160, 94, 33], sport: [176, 44, 28],
        needle: { w0: 6.4, w1: 2.6, c: [206, 62, 26], hot: [226, 104, 52], core: 1.3, glow: 0.2, glowR: 3, shadow: 0, sh: [2, 5], shR: 4 },
        trail: { r: 257.5, w: 3, c: [150, 58, 22], glow: 0.1, glowR: 5, from: 0.5, rise: 1.6 },
    },
};


/* ------------------------------------------------------------------ classic: champagne coin-edge ring, espresso sunburst, a chapter ring, an ivory lance */
LOOKS.classic = {
    coldR: [244, 250.5],
    big: { R: 276, rFace: 255, rLip: 168, rWell: 160, a0: -130, sweep: 260 }, tip: 249,
    speed: { max: 260, chapter: [230, 255], ticks: [{ step: 20, r0: 233.5, r1: 250.5, w: 5, c: 'tick' }, { step: 10, not: 20, r0: 239, r1: 250.5, w: 3, c: 'tick2' }, { step: 2, not: 10, r0: 244, r1: 250.5, w: 1.5, c: 'minor' }],
        nums: { step: 40, r: 197, size: 34, font: 'gear_barlow' }, line: [[232.5, 1.5], [251.5, 1.5]], markR: [233.5, 250.5, 5] },
    revs: { chapter: [230, 255], ticks: [{ step: 1000, r0: 233.5, r1: 250.5, w: 5.5, c: 'tick' }, { step: 500, not: 1000, r0: 239, r1: 250.5, w: 3, c: 'tick2' }, { step: 100, not: 500, r0: 244, r1: 250.5, w: 1.5, c: 'minor' }],
        nums: { step: 1000, r: 198, size: 40, font: 'gear_barlow', div: 1000 }, line: [[232.5, 1.5], [251.5, 1.5]], redR: [233.5, 250.5], redOver: 2 },
    small: { R: 118, rFace: 108, rLip: 82, rWell: 77, a0: -125, sweep: 250, max: 100, tip: 103, chapter: [89, 108],
        ticks: [{ step: 50, r0: 92, r1: 104, w: 4, c: 'tick' }, { step: 12.5, not: 50, r0: 96, r1: 104, w: 3, c: 'tick2' }], line: [[90.5, 1.5], [105.5, 1.5]], redR: [92, 104], redOver: 2 },
    bridge: { yt: 156, yb: 560, cl: CXL, cr: CXR, cy: CY, rr: 276, ao: 90 },
    day: {
        lightAng: -20, faceLo: 9, faceHi: 34, bow: 30, bowGrain: 0, bowPow: 2, bowBack: 0.6, grain: 0, grainF: 1.9, satin: 1.4, sun: 0.3, sunF: 2, chapLo: 5, chapHi: 13,
        rimShade: 0.8, rimW: 0.12, lipShade: 0.6, lipW: 0.22, bandShade: 0,
        faceTint: [1.16, 0.95, 0.76], metal: [1, 0.87, 0.66], ringAmb: 24, ringDif: 150, ringSpec: 230, ringSpecPow: 18, ringCrest: 0.42, conic: 0.62, conicAng: -22, ringGrain: 0.04, ringStep: 0.36,
        lipAmb: 6, lipDif: 110, lipSpec: 90, lipSpecPow: 6, plate: 1, hair: 0.5, plateHi: 24, plateLo: 8, plateEdge: 54, halo: 0, haloR: 10, haloTint: [1, 1, 1],
        tick: [242, 230, 202], tick2: [208, 196, 170], minor: [150, 138, 114], num: [244, 232, 204], red: [196, 34, 22], redNum: [232, 52, 34], redTick: [255, 236, 220], lineA: 0.75,
        tickShadow: 0.5, numShadow: 0.6, shadow: [1, 2.2], tickLit: true, redGlow: 0.1, redGlowR: 14,
        text: [246, 236, 212], cap: [182, 164, 132], sport: [236, 56, 36],
        needle: { w0: 6.2, w1: 2.6, c: [228, 218, 196], hot: [255, 250, 238], core: 1.3, glow: 0, glowR: 2, shadow: 0.75, sh: [2, 6], shR: 5, tipC: [232, 46, 28], tipFrom: 0.7 },
    },
    night: {
        lightAng: -20, faceLo: 1, faceHi: 4, bow: 2.4, bowGrain: 0, bowPow: 2, bowBack: 0.6, grain: 0, grainF: 1.9, satin: 0.5, sun: 0.3, sunF: 2, chapLo: 0.6, chapHi: 1.6,
        rimShade: 0.8, rimW: 0.12, lipShade: 0.6, lipW: 0.22, bandShade: 0,
        faceTint: [1.16, 0.95, 0.76], metal: [1, 0.85, 0.64], ringAmb: 2.5, ringDif: 20, ringSpec: 18, ringSpecPow: 18, ringCrest: 0.42, conic: 0.62, conicAng: -22, ringGrain: 0.04, ringStep: 0.36,
        lipAmb: 1, lipDif: 16, lipSpec: 10, lipSpecPow: 6, plate: 0, hair: 0.4, halo: 0, haloR: 10, haloTint: [1, 1, 1],
        tick: [150, 128, 96], tick2: [118, 100, 76], minor: [78, 66, 50], num: [156, 132, 98], red: [120, 30, 20], redNum: [158, 44, 28], redTick: [150, 128, 110], lineA: 0.6,
        tickShadow: 0, numShadow: 0, shadow: [1, 2.2], tickLit: false, redGlow: 0.06, redGlowR: 12,
        text: [164, 140, 104], cap: [130, 112, 86], sport: [158, 44, 28],
        needle: { w0: 6.2, w1: 2.6, c: [150, 136, 110], hot: [176, 160, 130], core: 1.2, glow: 0, glowR: 2, shadow: 0, sh: [2, 6], shR: 5, tipC: [170, 44, 28], tipFrom: 0.7 },
    },
};

/* ------------------------------------------------------------------ modern: no ring, dark glass, a scale of small lit segments, a thin white blade */
const SEG = 2;                                                              // degrees from one segment to the next, both dials
LOOKS.modern = {
    big: { R: 276, rFace: 274, rLip: 166, rWell: 160, a0: -130, sweep: 260, seg: 0, edge: [[270.5, 2, 5]] }, tip: 245, bars: true,
    speed: { max: 260, segStep: SEG, ticks: [{ step: 2, r0: 251, r1: 265, w: 4.8, c: 'segOff' }, { step: 20, r0: 233, r1: 246, w: 3.4, c: 'tick' }],
        nums: { step: 20, r: 200, size: 30, font: 'gear_barlow' }, markR: [233, 246, 4.5] },
    revs: { segStep: 7000 * SEG / 260, ticks: [{ step: 7000 * SEG / 260, r0: 251, r1: 265, w: 4.8, c: 'segOff' }, { step: 1000, r0: 233, r1: 246, w: 3.4, c: 'tick', redC: 'redNum' }],
        nums: { step: 1000, r: 200, size: 38, font: 'gear_barlow', div: 1000 } },
    day: {
        lightAng: -20, faceLo: 4, faceHi: 15, bow: 0, bowGrain: 0, bowPow: 2, bowBack: 1, grain: 0, grainF: 1, satin: 1, glass: 17,
        rimShade: 0, rimW: 0.1, lipShade: 0.7, lipW: 0.3, bandShade: 0,
        faceTint: [0.8, 0.97, 1.28], metal: [0.84, 0.95, 1.12], ringAmb: 10, ringDif: 30, ringSpec: 20, ringSpecPow: 20, ringCrest: 0.5, conic: 0.3, conicAng: -22, ringGrain: 0,
        lipAmb: 5, lipDif: 80, lipSpec: 110, lipSpecPow: 10, plate: 0, hair: 0.5, halo: 0, haloR: 10, haloTint: [1, 1, 1],
        edge: [120, 186, 255], edgeGlow: 0.1, edgeA: 0.75,
        tick: [226, 236, 250], tick2: [150, 166, 186], minor: [120, 136, 156], num: [234, 242, 252], segOff: [36, 48, 64], red: [236, 44, 34], redNum: [255, 70, 54], redTick: [96, 26, 24], lineA: 0.7,
        tickShadow: 0, numShadow: 0.5, shadow: [0, 2], tickLit: false, redGlow: 0, redGlowR: 10,
        text: [240, 246, 255], cap: [142, 160, 184], sport: [255, 64, 48], acc: [136, 198, 255],
        needle: { w0: 4.4, w1: 2, c: [226, 240, 255], hot: [255, 255, 255], core: 1.6, glow: 0.44, glowR: 3.4, glowC: [70, 150, 255], shadow: 0.5, sh: [1, 4], shR: 4 },
        trail: { r0: 250, r1: 266, step: SEG, c: [140, 202, 255], cRed: [255, 62, 46], from: 0.5, rise: 2.2 },
    },
    night: {
        lightAng: -20, faceLo: 0.6, faceHi: 2.4, bow: 0, bowGrain: 0, bowPow: 2, bowBack: 1, grain: 0, grainF: 1, satin: 0.5, glass: 2.4,
        rimShade: 0, rimW: 0.1, lipShade: 0.7, lipW: 0.3, bandShade: 0,
        faceTint: [0.8, 0.97, 1.28], metal: [0.84, 0.95, 1.12], ringAmb: 1.5, ringDif: 5, ringSpec: 3, ringSpecPow: 20, ringCrest: 0.5, conic: 0.3, conicAng: -22, ringGrain: 0,
        lipAmb: 1, lipDif: 12, lipSpec: 14, lipSpecPow: 10, plate: 0, hair: 0.4, halo: 0, haloR: 10, haloTint: [1, 1, 1],
        edge: [36, 66, 84], edgeGlow: 0.06, edgeA: 0.7,
        tick: [104, 122, 130], tick2: [70, 84, 92], minor: [56, 66, 72], num: [112, 130, 138], segOff: [15, 20, 25], red: [136, 34, 28], redNum: [160, 46, 36], redTick: [46, 14, 12], lineA: 0.6,
        tickShadow: 0, numShadow: 0, shadow: [0, 2], tickLit: false, redGlow: 0, redGlowR: 10,
        text: [126, 142, 148], cap: [98, 114, 122], sport: [160, 46, 36], acc: [62, 108, 124],
        needle: { w0: 4.4, w1: 2, c: [128, 148, 156], hot: [150, 170, 178], core: 1.4, glow: 0.2, glowR: 3, glowC: [30, 70, 90], shadow: 0, sh: [1, 4], shR: 4 },
        trail: { r0: 250, r1: 266, step: SEG, c: [60, 104, 122], cRed: [150, 40, 30], from: 0.6, rise: 2.2 },
    },
};

Object.keys(LOOKS).forEach((n) => { LOOKS[n].day.amber = C.DAY.amber; LOOKS[n].night.amber = C.NIGHT.amber; });

/*
 * The two temperatures: the scale's ends, amber from warm and red from limit, in °C. The limits are the ones every Garage
 * app judges by (lib/engine.js TEMPS), the scales reach a little past them.
 */
const HEAT = [{ key: 'oil', name: 'Oil', lo: 40, hi: 150, warm: TEMPS.oil.warm, limit: TEMPS.oil.limit }, { key: 'coolant', name: 'Coolant', lo: 40, hi: 130, warm: TEMPS.coolant.warm, limit: TEMPS.coolant.limit }];
const heatK = (q, c) => clamp((c - q.lo) / (q.hi - q.lo));
const inC = (v, f) => (f.tempUnit === '°F' ? (v - 32) / 1.8 : v);
const word = (s) => String(I18n.lit(s)), upper = (s) => word(s).toUpperCase();

const isLook = (n) => Object.prototype.hasOwnProperty.call(LOOKS, n);
/** The number of a temperature: red past its limit, amber when warm or, for the oil, still cold. */
const heatColour = (q, v, f, P) => { const c = inC(v, f); return c >= q.limit ? P.redNum || P.red : c >= q.warm || (q.key === 'oil' && f.cold) ? P.amber : P.text; };
/**
 * What a face depends on. An unknown temperature has no dial, never a made-up number. Over the phone's map (shape) Our dials
 * and Six values wear the modern dials: they have none of their own to stand on a map.
 */
function specOf(f) {
    const shape = WIDE.isShape(f.shape) ? f.shape : 'dials', look = isLook(f.look) ? f.look : shape === 'dials' ? 'steel' : 'modern', max = num(f.max) && f.max > 0 ? f.max : 7000, P = LOOKS[look][f.night ? 'night' : 'day'];
    return { shape: shape, look: look, night: !!f.night, mph: f.speedUnit === 'mph', max: max, red: num(f.redline) && f.redline < max ? f.redline : null,
        oil: num(f.oil), coolant: num(f.coolant), unit: f.tempUnit || '°C', lang: I18n.getLanguage(), plate: !!P.plate && !f.window && shape === 'dials', music: !!f.music && !f.window };
}
/** Each region's own part of it: a song that starts makes only the middle anew. */
function keysOf(s) {
    const b = [s.shape, s.look, s.night ? 'n' : 'd', s.lang, s.plate ? 1 : 0, s.shape !== 'dials' && s.music ? 'm' : ''];
    return { left: b.concat(s.mph ? 'mph' : 'km').join('|'), right: b.concat(s.max, s.red).join('|'), centre: (s.shape === 'dials' ? b.concat(s.oil ? 1 : 0, s.coolant ? 1 : 0, s.unit, s.music ? 'm' : '') : b).join('|') };
}
const keyOfSpec = (s) => { const k = keysOf(s); return [k.left, k.right, k.centre].join('/'); };

/** The speed scale: as drawn for km/h; miles have their own numbers on the same dial. */
function speedScale(L, mph) {
    if (!mph) return L.speed;
    const s = Object.assign({}, L.speed, { max: 160, nums: Object.assign({}, L.speed.nums, { step: 20 }) });
    if (L.speed.segStep) s.ticks = L.speed.ticks.map((t) => (t.c === 'segOff' ? Object.assign({}, t, { step: 160 * SEG / 260 }) : t));
    return s;
}
function revScale(L, max) {
    if (!L.revs.segStep) return Object.assign({}, L.revs, { max: max });
    return Object.assign({}, L.revs, { max: max, ticks: L.revs.ticks.map((t) => (t.c === 'segOff' ? Object.assign({}, t, { step: max * SEG / 260 }) : t)) });
}
/** Where the known temperatures stand: both side by side, one alone in the middle. */
function heatAt(spec, L) {
    const have = HEAT.filter((q) => spec[q.key]);
    return have.map((q, i) => (L.bars ? { q: q, y: have.length > 1 ? 318 + i * 114 : 375 } : { q: q, x: have.length > 1 ? 832 + i * 256 : 960, y: 356 }));
}
/** Modern's middle: a row each, a name, a value and a line of the same small segments as the dials. */
const BX0 = 748, BX1 = 1172, BN = 54;
function bar(put1, y, red, lit, on, off) {
    const pitch = (BX1 - BX0) / BN;
    for (let i = 0; i < lit; i++) {
        const c = (i + 0.5) / BN >= red ? off : on, xa = BX0 + i * pitch, xb = xa + pitch * 0.6;
        for (let y1 = y; y1 < y + 12; y1++) for (let x = Math.floor(xa); x <= Math.ceil(xb); x++) put1(x, y1, c, clamp(Math.min(x + 1, xb) - Math.max(x, xa)));
    }
}

/** Makes one face, a little at a time (a generator): the three regions' still pictures and the places of their scales. A region that is the same in one of the faces kept (have) is taken from it. */
function* build(regions, spec, have) {
    const L = LOOKS[spec.look], P = spec.night ? L.night : L.day, B = L.big, face = { key: keyOfSpec(spec), spec: spec }, a1 = B.a0 + B.sweep, keys = keysOf(spec);
    const sh = P.numShadow ? [1, 3, P.numShadow] : null;
    const band = function* (S, cx, seg) { return L.bars ? yield* places(S, cx, CY, P.trail.r0, P.trail.r1, B.a0, a1, seg) : P.trail ? yield* places(S, cx, CY, P.trail.r - P.trail.glowR * 4, P.trail.r + P.trail.w / 2 + 1, B.a0, a1, null) : null; };
    const make = {
        left: function* () {
            const S = new Layer(regions.left);
            if (spec.plate) yield* bridge(S, L.bridge, P);
            const seg = yield* dial(S, Object.assign({ cx: CXL, cy: CY }, B, speedScale(L, spec.mph)), P);
            S.text(word(spec.mph ? 'mph' : 'km/h'), CXL, CY + 78, 28, P.cap, 'bold', 'center', 2);
            return { d: yield* S.bytes(), band: yield* band(S, CXL, seg) };
        },
        right: function* () {
            const S = new Layer(regions.right);
            if (spec.plate) yield* bridge(S, L.bridge, P);
            const seg = yield* dial(S, Object.assign({ cx: CXR, cy: CY, red: spec.red }, B, revScale(L, spec.max)), P);
            S.text(word('RPM x1000'), CXR, CY + 224, 24, P.cap, 'bold', 'center', 3, sh);
            return { d: yield* S.bytes(), band: yield* band(S, CXR, seg) };
        },
        centre: function* () {
            const S = new Layer(regions.centre), at = heatAt(spec, L);
            if (spec.plate) yield* bridge(S, L.bridge, P);
            if (spec.music) { const heat = yield* WIDE.musicStill(X, S, L, P, spec); return { d: yield* S.bytes(), heat: heat }; }
            const heat = at.map(() => null);
            for (let i = 0; i < at.length; i++) {
                const p = at[i], red = heatK(p.q, p.q.limit);
                if (L.bars) {
                    S.text(upper(p.q.name), BX0, p.y - 22, 24, P.cap, 'bold', 'left', 3); S.text(spec.unit, BX1, p.y - 22, 24, P.cap, 'bold', 'right');
                    bar((x, y, c, a) => S.over(x, y, c, a), p.y, red, BN, P.segOff, P.redTick);
                    continue;
                }
                const sm = L.small;
                yield* dial(S, Object.assign({ cx: p.x, cy: p.y }, sm, { red: red * sm.max }), P);
                S.text(spec.unit, p.x, p.y + 56, 24, P.cap, 'bold', 'center');
                const name = upper(p.q.name), wide = textW(name, 24, 'bold', 3) > 122;             // a longer word sits closer, never smaller
                S.text(name, p.x, p.y - 30, 24, P.cap, wide ? 'label' : 'bold', 'center', wide ? 0 : 3);
                if (P.trail) heat[i] = yield* places(S, p.x, p.y, 93, 112, sm.a0, sm.a0 + sm.sweep, null);
            }
            return { d: yield* S.bytes(), heat: heat };
        },
    };
    for (const n of ['left', 'right', 'centre']) {
        const old = have.map((q) => q[n]).filter((q) => q.key === keys[n])[0];
        face[n] = old || Object.assign(yield* (spec.shape === 'dials' ? make[n]() : WIDE.still(X, n, L, P, spec, band)), { key: keys[n] });
    }
    // the digits' masks now, so the first picture has nothing left to work out
    for (let i = 0; i < 10; i++) { mask(String(i), 150, 'gear_barlow', 'center'); mask(String(i), 150, 'gear_barlow', 'left'); yield; if (!L.bars) { mask(String(i), 48, 'gear_barlow', 'center'); mask(String(i), 48, 'gear_barlow', 'left'); yield; } }
    return face;
}

const clock = () => { const h = process.hrtime(); return h[0] * 1e3 + h[1] / 1e6; };
/** The faces made so far (the last two of each shape: day and night change places in every tunnel) and the one in the making. */
class Faces {
    constructor(regions) { this.regions = regions; this.done = []; this.job = null; }
    _has(key) {
        const i = this.done.findIndex((q) => q.key === key); if (i < 0) return null;
        if (i > 0) this.done.unshift(this.done.splice(i, 1)[0]);
        return this.done[0];
    }
    ready(f) { return this._has(keyOfSpec(specOf(f))) !== null; }
    step(f, ms) {
        const spec = specOf(f), key = keyOfSpec(spec), had = this._has(key), same = (q) => q.spec.shape === spec.shape;
        if (had) return had;
        if (!this.job || this.job.key !== key) this.job = { key: key, it: build(this.regions, spec, this.done.slice()) };
        const t0 = clock();
        do {
            const r = this.job.it.next();
            if (r.done) { const face = r.value; this.job = null; this.done = [face].concat(this.done.filter(same).slice(0, 1), this.done.filter((q) => !same(q))).slice(0, 4); return face; }
        } while (clock() - t0 < ms);
        return this.done.filter(same)[0] || null;
    }
    now(f) { return this.step(f, Infinity); }
    forget() { this.done = []; this.job = null; }
}

/* ---- one frame: the still picture, and what moves over it ---- */
const speedOf = (f) => (num(f.speed) ? Math.round(Math.max(0, f.speed) * 2) / 2 : null);      // the needle's steps, half of the digits' own
const revsOf = (f) => (num(f.rpm) ? Math.round(Math.max(0, f.rpm) / 25) * 25 : null);
const coldOf = (f) => (f.cold && num(f.cold.rpm) ? Math.round(f.cold.rpm / 50) * 50 : null);

function limitSign(T, cx, cy, v, P) {
    const r1 = 28, r0 = 21.5, red = P.redNum || P.red;
    for (let y = Math.floor(cy - r1 - 5); y <= cy + r1 + 5; y++) for (let x = Math.floor(cx - r1 - 5); x <= cx + r1 + 5; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy, r = Math.sqrt(dx * dx + dy * dy);
        over(T, x, y, [0, 0, 0], 0.5 * smooth((r1 + 5 - r) / 6));            // sunk a little into the face
        over(T, x, y, [0, 0, 0], clamp(r1 - r + 0.5));
        over(T, x, y, scale(red, 0.84 + 0.2 * (-dy / r1)), clamp(r1 - r + 0.5) * clamp(r - r0 + 0.5));
    }
    put(T, String(v), cx, cy + 10, String(v).length > 2 ? 24 : 30, P.text, 'bold', 'center');
}
/** The speed's colour: by day lit from above. */
function shine(P, L, night) {
    const top = CY - 85;
    return P.tickShadow || L.bars && !night ? (py) => { const k = clamp((py - top) / 110); return [lerp(255, P.text[0] * 0.9, k), lerp(255, P.text[1] * 0.9, k), lerp(252, P.text[2] * 0.9, k)]; } : P.text;
}
const blade = (P, B) => Object.assign({ clip0: B.rLip + 0.5, clip1: B.rFace - 1 }, P.needle);

function left(T, f, face, L, P) {
    const B = L.big, sc = speedScale(L, face.spec.mph), v = speedOf(f), at = (k) => B.a0 + B.sweep * clamp(k / sc.max), lim = f.limit && num(f.limit.value) ? f.limit.value : null;
    if (v !== null && P.trail) { if (L.bars) segments(T, face.left.band, B.a0, at(v), B.sweep, P.trail, null, null, P); else trail(T, face.left.band, B.a0, at(v), B.sweep, P.trail); }
    if (lim !== null) {
        if (lim > 0 && lim <= sc.max) mark(T, CXL, CY, at(lim), L.speed.markR[0], L.speed.markR[1], L.speed.markR[2], P.redNum || P.red);
        limitSign(T, CXL, CY + 213, lim, P);
    }
    if (v === null) { for (let y = CY - 34; y < CY - 26; y++) for (let x = CXL - 34; x < CXL + 34; x++) over(T, x, y, P.cap, 1); return; }
    needle(T, CXL, CY, at(v), B.rLip + 3, L.tip, blade(P, B));
    digits(T, Math.round(Math.max(0, f.speed)), CXL, CY + 22, 150, shine(P, L, face.spec.night), 'gear_barlow');          // inside two rows of the sender's 64 px cells
}
function right(T, f, face, L, P) {
    const B = L.big, s = face.spec, v = revsOf(f), at = (k) => B.a0 + B.sweep * clamp(k / s.max), cold = coldOf(f), a1 = B.a0 + B.sweep;
    const aCold = cold !== null && cold < (s.red === null ? s.max : s.red) ? at(cold) : null;
    if (L.bars) segments(T, face.right.band, B.a0, v === null ? null : at(v), B.sweep, P.trail, s.red === null ? null : at(s.red), aCold, P);
    else {
        if (aCold !== null) ring(T, CXR, CY, L.coldR[0], L.coldR[1], aCold, s.red === null ? a1 : at(s.red), P.amber, 0.72);
        if (P.trail && v !== null) trail(T, face.right.band, B.a0, at(v), B.sweep, P.trail);
    }
    if (aCold !== null) mark(T, CXR, CY, aCold, L.speed.markR[0], L.speed.markR[1], L.speed.markR[2], P.amber);
    if (v !== null) needle(T, CXR, CY, at(v), B.rLip + 3, L.tip, blade(P, B));
    gearSigns(T, f, s, B, L, P);
}
/** Round BMW's gear: a gear change's flash, the red line's word. B: the dial or the window it stands in. */
function gearSigns(T, f, s, B, L, P) {
    const red = P.redNum || P.red;
    // a gear change between numbered gears: the ring bright for its moment; by night a thin calm one
    const slam = L.bars ? [B.R - 11, B.R - 3] : [B.rFace + 1, B.R - 2];           // the modern face runs to the edge: its lit edge itself
    if (f.slam) ring(T, CXR, CY, slam[0] + (s.night ? 3 : 0), slam[1] - (s.night ? 3 : 0), -180, 180, P.text, s.night ? 0.7 : 0.75);
    if (f.attack) {
        ring(T, CXR, CY, B.rWell + 1, B.rLip - 0.5, -180, 180, red, 1);     // the inner lip red, and the word under BMW's gear
        const w = upper('SHIFT'); let z = 40;
        while (z > MIN_TEXT && textW(w, z, 'bold', 2) > 190) z -= 2;
        put(T, w, CXR, CY + 104 + z * 0.72, z, red, 'bold', 'center', textW(w, z, 'bold', 2) > 200 ? 0 : 2);
    }
}
function centre(T, f, face, L, P) {
    if (f.mode) {
        const m = upper(f.mode), w = put(T, m, 960, 208, 30, f.modeClass === 'sport' ? P.sport : P.cap, 'bold', 'center', 9);
        // a hairline to each side of the mode, fading out
        for (let x = 0; x < 190; x++) { const a = Math.pow(1 - x / 190, 1.5) * P.hair, xl = Math.round(960 - w / 2 - 30 - x), xr = Math.round(960 + w / 2 + 30 + x); if (xl > 712) for (let y = 197; y < 199; y++) { over(T, xl, y, P.cap, a); over(T, xr, y, P.cap, a); } }
    }
    heatAt(face.spec, L).forEach((p, i) => {
        const v = f[p.q.key]; if (!num(v)) return;
        const k = heatK(p.q, inC(v, f)), colour = heatColour(p.q, v, f, P);
        if (L.bars) {
            bar((x, y, q, a) => over(T, x, y, q, a), p.y, heatK(p.q, p.q.limit), Math.round(k * BN), P.trail.c, P.trail.cRed);
            put(T, String(Math.round(v)), BX1 - textW(face.spec.unit, 24, 'bold', 0) - 10, p.y - 22, 50, colour, 'gear_barlow', 'right');
            return;
        }
        const sm = L.small, a = sm.a0 + sm.sweep * k;
        if (P.trail) trail(T, face.centre.heat[i], sm.a0, a, sm.sweep, Object.assign({}, P.trail, { r: 109.2, w: 3, glowR: 4 }));
        needle(T, p.x, p.y, a, sm.rLip + 2, sm.tip + 2, Object.assign({}, P.needle, { w0: 4.4, w1: 2.2, clip0: sm.rLip + 0.5, clip1: sm.rFace - 0.5, glowR: 3.5, sh: [1, 3], shR: 3 }));
        digits(T, Math.round(v), p.x, p.y + 24, 48, colour, 'gear_barlow');
    });
    if (num(f.outside)) {
        const a = upper('Outside'), b = Math.round(f.outside) + ' ' + (f.tempUnit || '°C'), wa = textW(a, 24, 'bold', 3), x = 960 - (wa + 18 + textW(b, 34, 'bold', 0)) / 2, y = L.bars ? 530 : 534;
        put(T, a, x, y, 24, P.cap, 'bold', 'left', 3); put(T, b, x + wa + 18, y + 2, 34, P.text, 'bold', 'left', 0);
    }
}
/** One region's picture on a canvas of its size, with the face to draw it on. */
function draw(name, cv, f, face, r) {
    const L = LOOKS[face.spec.look], P = face.spec.night ? L.night : L.day, T = { d: cv.d, x: r.x, y: r.y, w: r.w, h: r.h };
    cv.d.set(face[name].d);
    const s = face.spec;
    if (s.shape === 'edge' && name !== 'centre') (name === 'left' ? WIDE.edgeLeft : WIDE.edgeRight)(X, T, f, face, L, P);
    else if (name === 'left') left(T, f, face, L, P); else if (name === 'right') right(T, f, face, L, P);
    else if (s.shape !== 'dials') WIDE.mapCentre(X, T, f, face, L, P); else if (s.music) WIDE.musicCentre(X, T, f, face, L, P); else centre(T, f, face, L, P);
    if (s.shape !== 'dials' && name === 'right') WIDE.modeInWell(X, T, f, P);
    if (s.shape === 'behind' && name !== 'centre') WIDE.valuesLine(X, T, f, P);
    return cv;
}
/** What cluster-wide.js draws with. */
const X = { Layer, Glass, dial, places, needle, over, shineAt, trail, segments, ring, mark, put, putS, fit, digits, textW, hash, word, upper, HEAT, heatK, heatColour, inC, bar, limitSign, shine, gearSigns, speedOf, revsOf, coldOf, speedScale, revScale };

module.exports = { LOOKS, HEAT, isLook, specOf, keyOfSpec, Faces, draw, speedOf, revsOf, coldOf };
