// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * example_map.js (tools only, never in an app) - an EXAMPLE of the phone's map under our cluster picture (1920 x 720): an invented town seen at a tilt,
 * a route and the car. Nothing of it is ours to draw in the car (the phone draws its own map there); no logo of anyone.
 * The town is drawn once flat (metres), then looked at in perspective. Node 8 style.
 */
const W = 1920, H = 720;
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
function rng(seed) { let s = seed >>> 0; return function () { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* the flat town: X to the right, Z ahead, metres; S metres a texel */
const X0 = -2000, X1 = 2000, Z0 = 540, Z1 = 2040, S = 0.6;
const TW = Math.round((X1 - X0) / S), TH = Math.round((Z1 - Z0) / S);
/* the look at it: the car a little under the middle */
const YH = -160, F = 950, FH = 520000, PUCK = { x: 960, y: 432 };
const zOf = (y) => FH / (y - YH);
const toScreen = (X, Z) => ({ x: 960 + X * F / Z, y: FH / Z + YH });

const PAL = {
    day: { land: [240, 237, 230], build: [226, 221, 211], build2: [232, 228, 219], minor: [255, 255, 255], minorEdge: [214, 210, 201], major: [255, 242, 196], majorEdge: [226, 196, 120],
        park: [197, 226, 188], park2: [178, 214, 170], water: [158, 200, 240], waterEdge: [140, 184, 228], route: [52, 128, 246], routeEdge: [24, 84, 204], haze: [228, 234, 240],
        label: [104, 98, 90], halo: [250, 248, 244], green: [70, 118, 74], blue: [62, 104, 160], puck: [40, 118, 240], rail: [190, 186, 180] },
    night: { land: [25, 31, 42], build: [31, 38, 51], build2: [28, 35, 47], minor: [54, 64, 82], minorEdge: [21, 26, 36], major: [88, 100, 124], majorEdge: [20, 25, 35],
        park: [22, 47, 42], park2: [19, 41, 37], water: [12, 27, 48], waterEdge: [10, 22, 40], route: [64, 142, 250], routeEdge: [18, 58, 138], haze: [16, 20, 28],
        label: [138, 150, 172], halo: [16, 20, 28], green: [86, 140, 110], blue: [84, 124, 176], puck: [64, 142, 250], rail: [40, 47, 60] },
};

function Tex(c) { this.d = new Uint8ClampedArray(TW * TH * 3); for (let i = 0; i < this.d.length; i += 3) { this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; } }
Tex.prototype.px = function (i, j, c, a) { const k = (j * TW + i) * 3, d = this.d; d[k] += (c[0] - d[k]) * a; d[k + 1] += (c[1] - d[k + 1]) * a; d[k + 2] += (c[2] - d[k + 2]) * a; };
/** a line with round ends, w metres wide */
Tex.prototype.cap = function (ax, az, bx, bz, w, c, alpha) {
    const hw = w / 2, i0 = Math.max(0, Math.floor((Math.min(ax, bx) - hw - X0) / S) - 1), i1 = Math.min(TW - 1, Math.ceil((Math.max(ax, bx) + hw - X0) / S) + 1);
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - hw - Z0) / S) - 1), j1 = Math.min(TH - 1, Math.ceil((Math.max(az, bz) + hw - Z0) / S) + 1);
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = X0 + (i + 0.5) * S - ax, pz = Z0 + (j + 0.5) * S - az, t = clamp((px * dx + pz * dz) / l2), ex = px - dx * t, ez = pz - dz * t;
        const cov = clamp((hw - Math.sqrt(ex * ex + ez * ez)) / S + 0.5); if (cov > 0) this.px(i, j, c, cov * (alpha === undefined ? 1 : alpha));
    }
};
Tex.prototype.line = function (pts, w, c, alpha) { for (let i = 1; i < pts.length; i++) this.cap(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], w, c, alpha); };
/** a box turned by ang (radians) with round corners r */
Tex.prototype.box = function (cx, cz, hw, hh, ang, r, c, alpha) {
    const co = Math.cos(ang), si = Math.sin(ang), q = Math.abs(hw) + Math.abs(hh) + 2;
    const i0 = Math.max(0, Math.floor((cx - q - X0) / S)), i1 = Math.min(TW - 1, Math.ceil((cx + q - X0) / S)), j0 = Math.max(0, Math.floor((cz - q - Z0) / S)), j1 = Math.min(TH - 1, Math.ceil((cz + q - Z0) / S));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = X0 + (i + 0.5) * S - cx, pz = Z0 + (j + 0.5) * S - cz, u = Math.abs(px * co + pz * si) - hw + r, v = Math.abs(-px * si + pz * co) - hh + r;
        const d = Math.min(Math.max(u, v), 0) + Math.sqrt(Math.max(u, 0) * Math.max(u, 0) + Math.max(v, 0) * Math.max(v, 0)) - r;
        const cov = clamp(-d / S + 0.5); if (cov > 0) this.px(i, j, c, cov * (alpha === undefined ? 1 : alpha));
    }
};

/** the town: the same streets for day and night */
function town() {
    const R = rng(20261223), xs = [0], zs = [];
    for (let x = 0; x < X1 + 100;) { x += 112 + R() * 52; xs.push(Math.round(x)); }
    for (let x = 0; x > X0 - 100;) { x -= 112 + R() * 52; xs.unshift(Math.round(x)); }
    for (let z = Z0 - 60; z < Z1 + 100;) { zs.push(Math.round(z)); z += 96 + R() * 46; }
    // the turn of the route: a cross street about 300 m ahead of the car, then the next street to the right
    const zi = zs.reduce((b, z, i) => (Math.abs(z - 1120) < Math.abs(zs[b] - 1120) ? i : b), 0), ZT = zs[zi];
    const x0i = xs.indexOf(0), XT = xs[x0i + 1];
    const zAv = zs[Math.min(zs.length - 1, zi + 3)], xAv = xs[x0i - 4], xAv2 = xs[x0i + 5];
    const river = [[640, 380], [690, 700], [800, 960], [1010, 1190], [1330, 1370], [1700, 1480], [2200, 1540]];
    const diag = [[-2200, 560], [-1450, 1080], [-760, 1640], [-330, 2140]];
    const dSeg = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)), ex = px - a[0] - dx * t, ez = pz - a[1] - dz * t; return Math.sqrt(ex * ex + ez * ez); };
    const dLine = (px, pz, pts) => { let m = 1e9; for (let i = 1; i < pts.length; i++) m = Math.min(m, dSeg(px, pz, pts[i - 1], pts[i])); return m; };
    const parks = [];
    const cell = (i, j, ni, nj) => ({ x0: xs[i], x1: xs[i + ni], z0: zs[j], z1: zs[j + nj] });
    parks.push(cell(x0i - 4, zi - 2, 2, 2)); parks.push(cell(x0i + 2, zi + 2, 1, 2)); parks.push(cell(x0i - 9, zi + 1, 2, 1)); parks.push(cell(x0i - 2, zi + 4, 1, 1)); parks.push(cell(x0i + 9, zi - 4, 2, 2));
    const inPark = (x, z) => parks.some((p) => x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1);
    const minor = [], second = [];
    xs.forEach((x, i) => {
        if (x === 0 || x === xAv || x === xAv2) return;
        let a = Z0 - 80, b = Z1 + 80;
        if (R() < 0.22 && x !== XT) { const k = 2 + Math.floor(R() * (zs.length - 4)); if (R() < 0.5) a = zs[k]; else b = zs[k]; }
        const bend = (R() - 0.5) * 16;
        (i % 4 === 1 || x === XT ? second : minor).push([[x, a], [x + bend, (a + b) / 2], [x, b]]);
    });
    zs.forEach((z, j) => {
        if (z === zAv) return;
        let a = X0 - 80, b = X1 + 80;
        if (R() < 0.25 && z !== ZT) { const k = 3 + Math.floor(R() * (xs.length - 6)); if (R() < 0.5) a = xs[k]; else b = xs[k]; }
        (j % 3 === 0 || z === ZT ? second : minor).push([[a, z], [b, z]]);
    });
    const major = [[[0, Z0 - 80], [0, Z1 + 80]], [[X0 - 80, zAv], [X1 + 80, zAv]], [[xAv, Z0 - 80], [xAv, Z1 + 80]], [[xAv2, Z0 - 80], [xAv2 + 30, 900], [xAv2, Z1 + 80]], diag];
    // houses: every block between two streets, cut into a few
    const houses = [];
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
        const ax = xs[i] + 13, bx = xs[i + 1] - 13, az = zs[j] + 12, bz = zs[j + 1] - 12, mx = (ax + bx) / 2, mz = (az + bz) / 2;
        if (inPark(mx, mz) || dLine(mx, mz, river) < 150 || dLine(mx, mz, diag) < 80) continue;
        const kind = R();
        if (kind < 0.3) {                                                   // a closed block with a yard
            houses.push({ x: mx, z: mz, hw: (bx - ax) / 2, hh: (bz - az) / 2, c: 0 }); houses.push({ x: mx, z: mz, hw: (bx - ax) / 2 - 14, hh: (bz - az) / 2 - 13, c: 2 });
        } else if (kind < 0.9) {
            const nx = 2 + Math.floor(R() * 3), nz = 1 + Math.floor(R() * 2.4);
            for (let u = 0; u < nx; u++) for (let v = 0; v < nz; v++) {
                if (R() < 0.12) continue;
                const cw = (bx - ax) / nx, ch = (bz - az) / nz;
                houses.push({ x: ax + cw * (u + 0.5), z: az + ch * (v + 0.5), hw: cw / 2 - 3 - R() * 5, hh: ch / 2 - 3 - R() * 6, c: R() < 0.5 ? 0 : 1 });
            }
        } else houses.push({ x: mx, z: mz, hw: (bx - ax) / 2 * (0.5 + R() * 0.4), hh: (bz - az) / 2 * (0.5 + R() * 0.4), c: 1 });
    }
    // the route: up the avenue, right at ZT, left at XT, on to the top; its corners rounded
    const raw = [[0, Z0 - 60], [0, ZT], [XT, ZT], [XT, Z1 + 60]], route = [raw[0]];
    for (let i = 1; i < raw.length - 1; i++) {
        const p = raw[i], a = raw[i - 1], b = raw[i + 1], r = 16, la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
        const pa = [p[0] + (a[0] - p[0]) * r / la, p[1] + (a[1] - p[1]) * r / la], pb = [p[0] + (b[0] - p[0]) * r / lb, p[1] + (b[1] - p[1]) * r / lb];
        for (let k = 0; k <= 8; k++) { const t = k / 8; route.push([(1 - t) * (1 - t) * pa[0] + 2 * t * (1 - t) * p[0] + t * t * pb[0], (1 - t) * (1 - t) * pa[1] + 2 * t * (1 - t) * p[1] + t * t * pb[1]]); }
    }
    route.push(raw[raw.length - 1]);
    return { xs: xs, zs: zs, ZT: ZT, XT: XT, zAv: zAv, xAv: xAv, xAv2: xAv2, river: river, diag: diag, parks: parks, minor: minor, second: second, major: major, houses: houses, route: route };
}
const TOWN = town();

function paint(P) {
    const T = new Tex(P.land), t = TOWN;
    t.houses.forEach((h) => T.box(h.x, h.z, h.hw, h.hh, 0, 2, h.c === 2 ? P.land : h.c ? P.build2 : P.build));
    t.minor.forEach((s) => T.line(s, 11.5, P.minorEdge)); t.second.forEach((s) => T.line(s, 15, P.minorEdge));
    t.minor.forEach((s) => T.line(s, 9, P.minor)); t.second.forEach((s) => T.line(s, 12.5, P.minor));
    t.parks.forEach((p) => { T.box((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2, (p.x1 - p.x0) / 2 - 9, (p.z1 - p.z0) / 2 - 9, 0, 16, P.park);
        // paths and a pond
        T.line([[p.x0 + 14, p.z0 + 14], [(p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2], [p.x1 - 14, p.z1 - 14]], 4, P.park2); T.line([[p.x0 + 14, p.z1 - 14], [(p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2]], 4, P.park2);
        T.box(p.x0 + (p.x1 - p.x0) * 0.68, p.z0 + (p.z1 - p.z0) * 0.34, (p.x1 - p.x0) * 0.13, (p.z1 - p.z0) * 0.1, 0.4, 14, P.water); });
    T.line(t.river, 232, P.park); T.line(t.river, 150, P.waterEdge); T.line(t.river, 142, P.water);
    // the quay road along the near bank
    const quay = t.river.map((p, i) => { const a = t.river[Math.max(0, i - 1)], b = t.river[Math.min(t.river.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return [p[0] - dz / l * 126, p[1] + dx / l * 126]; });
    T.line(quay, 13, P.minorEdge); T.line(quay, 10.5, P.minor);
    t.major.forEach((s) => T.line(s, 23, P.majorEdge)); t.major.forEach((s) => T.line(s, 19, P.major));
    T.line(t.route, 17, P.routeEdge); T.line(t.route, 12.5, P.route);
    return T;
}

const LABELS = [
    { s: 'Lipova', at: (t) => [-330, t.ZT + 16], k: 0 }, { s: 'Bulevar Jug', at: (t) => [-150, 1560], k: 0 }, { s: 'Park Breza', at: (t) => [(t.parks[0].x0 + t.parks[0].x1) / 2, (t.parks[0].z0 + t.parks[0].z1) / 2 - 30], k: 1 },
    { s: 'Stari kej', at: () => [600, 1000], k: 2 }, { s: 'Gornji grad', at: () => [-1000, 1500], k: 0 }, { s: 'Mlinska', at: (t) => [520, t.zAv + 14], k: 0 }, { s: 'Vrt', at: (t) => [(t.parks[1].x0 + t.parks[1].x1) / 2, (t.parks[1].z0 + t.parks[1].z1) / 2], k: 1 },
];

/** The example map as the phone would send it: RGBA bytes, 1920 x 720. Canvas: the repo's, for the labels. */
function make(night, Canvas) {
    const P = night ? PAL.night : PAL.day, T = paint(P), cv = new Canvas(W, H), d = cv.d, td = T.d;
    cv.clear([P.haze[0], P.haze[1], P.haze[2], 255]);
    for (let y = 60; y < H; y++) {
        const Z = zOf(y), mx = Z / F, mz = Z / (y - YH), ny = Math.max(1, Math.min(14, Math.ceil(mz / 0.55))), nx = Math.max(1, Math.min(4, Math.ceil(mx / 0.55)));
        const hz = smooth((Z - 1150) / 1200) * (night ? 0.55 : 0.42);
        for (let x = 0; x < W; x++) {
            let r = 0, g = 0, b = 0, n = 0;
            for (let sy = 0; sy < ny; sy++) {
                const Zs = zOf(y + (sy + 0.5) / ny), v = (Zs - Z0) / S - 0.5; if (v < 0 || v >= TH - 1) continue;
                const j = v | 0, fv = v - j;
                for (let sx = 0; sx < nx; sx++) {
                    const u = ((x + (sx + 0.5) / nx - 960) * Zs / F - X0) / S - 0.5; if (u < 0 || u >= TW - 1) continue;
                    const i = u | 0, fu = u - i, k = (j * TW + i) * 3, k2 = k + TW * 3, w00 = (1 - fu) * (1 - fv), w10 = fu * (1 - fv), w01 = (1 - fu) * fv, w11 = fu * fv;
                    r += td[k] * w00 + td[k + 3] * w10 + td[k2] * w01 + td[k2 + 3] * w11; g += td[k + 1] * w00 + td[k + 4] * w10 + td[k2 + 1] * w01 + td[k2 + 4] * w11; b += td[k + 2] * w00 + td[k + 5] * w10 + td[k2 + 2] * w01 + td[k2 + 5] * w11; n++;
                }
            }
            const o = (y * W + x) * 4;
            if (!n) { r = P.land[0]; g = P.land[1]; b = P.land[2]; n = 1; }
            d[o] = r / n + (P.haze[0] - r / n) * hz; d[o + 1] = g / n + (P.haze[1] - g / n) * hz; d[o + 2] = b / n + (P.haze[2] - b / n) * hz; d[o + 3] = 255;
        }
    }
    // names, as a phone writes them: upright, a halo round them
    LABELS.forEach((l) => {
        const w = l.at(TOWN), p = toScreen(w[0], w[1]), c = l.k === 1 ? P.green : l.k === 2 ? P.blue : P.label, o = { raw: true, font: 'label', align: l.left ? 'left' : 'center' }, z = 24;
        for (let a = 0; a < 12; a++) cv.text(l.s, p.x + Math.cos(a * Math.PI / 6) * 2.4, p.y + Math.sin(a * Math.PI / 6) * 2.4, z, [P.halo[0], P.halo[1], P.halo[2], 255], o);
        cv.text(l.s, p.x, p.y, z, [c[0], c[1], c[2], 255], o);
    });
    // the car: a soft shadow, a white disc, an arrow
    const px = PUCK.x, py = PUCK.y;
    for (let y = py - 60; y <= py + 60; y++) for (let x = px - 70; x <= px + 70; x++) {
        const dx = x + 0.5 - px, dy = (y + 0.5 - py) / 0.62, r = Math.sqrt(dx * dx + dy * dy), o = (y * W + x) * 4;
        const halo = 0.16 * smooth((62 - r) / 8), sh = 0.38 * smooth((34 - Math.sqrt(dx * dx + (dy - 6) * (dy - 6))) / 12);
        for (let q = 0; q < 3; q++) { let v = d[o + q]; v += (P.puck[q] - v) * halo; v *= 1 - sh; d[o + q] = v; }
    }
    cv.arc(px, py, 0, 25, 0, 360, [255, 255, 255, 255]);
    cv.convex([[px, py - 17], [px + 13, py + 12], [px, py + 5]], [P.puck[0], P.puck[1], P.puck[2], 255]);
    cv.convex([[px, py - 17], [px, py + 5], [px - 13, py + 12]], [Math.round(P.puck[0] * 0.78), Math.round(P.puck[1] * 0.78), Math.round(P.puck[2] * 0.82), 255]);
    return cv;
}

module.exports = { make, toScreen, TOWN, PUCK, W, H };
