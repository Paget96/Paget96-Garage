// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * cluster-wide.js - the dials of cluster-dials.js with the phone's map across the whole cluster under them, and with an
 * equalizer between them while music plays (owner, 2026-12-23: "Da, sve sa slika").
 *
 * Two places for the map (SHAPES), each with its own three regions:
 *   'behind'  the two dials whole, the map between and behind them
 *   'edge'    the scales as two rails along the display's outer edges, a slice of one very large dial each, and two small
 *             round windows: the speed in the left one, BMW's gear in the right one; the map everywhere else
 * The regions are glass there: clear where the map is seen. The dark round the map (BMW's lamps above, its messages below,
 * the hood's corners, the dials' shadow) is one small picture over the whole map, stretched (veil). A low plate between
 * the dials carries one line of values; while music plays a second one hangs under BMW's lamps with the song.
 *
 * The equalizer is an animation: the car gives apps no sound to measure. It runs only while music plays (music.js).
 *
 * Every function takes X, cluster-dials.js's own drawing (Layer, dial, places, needle, trail, put, ...). A still picture
 * is made in short steps (generators), what moves is drawn over it, as there.
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const W = 1920, CXL = 384, CXR = 1536, CY = 358, RAD = Math.PI / 180;
const FLOOR = 636;                                   // nothing of ours below it (panel-draw.js FLOOR_Y)
const num = (x) => typeof x === 'number' && isFinite(x);
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;
const dist = (x, y, cx, cy) => Math.sqrt((x + 0.5 - cx) * (x + 0.5 - cx) + (y + 0.5 - cy) * (y + 0.5 - cy));

/* The map's own place, the same for both: from under BMW's lamps to our floor. */
const PLACE = { x: 0, y: 104, w: W, h: FLOOR - 104 };
const SHAPES = {
    behind: { ring: 276, side: [40, 300], shelf: { x0: 400, x1: 1520, y0: 498, round: 3 },
        left: { x: 80, y: 40, w: 624, h: 596 }, centre: { x: 704, y: 104, w: 512, h: 532 }, right: { x: 1216, y: 40, w: 624, h: 596 } },
    edge: { ring: 194, side: [20, 190], shelf: { x0: 596, x1: 1324, y0: 502, round: 18 },
        left: { x: 48, y: 150, w: 544, h: 486 }, centre: { x: 592, y: 104, w: 736, h: 532 }, right: { x: 1328, y: 150, w: 544, h: 486 } },
};
const isShape = (n) => Object.prototype.hasOwnProperty.call(SHAPES, n);

/* ---------------------------------------------------------------- the dark over the map: a small picture, stretched */
const VEIL = { w: PLACE.w / 4, h: PLACE.h / 4 };
function veil(shape, night) {
    const s = SHAPES[shape], out = Buffer.alloc(VEIL.w * VEIL.h * 4), shadow = night ? 0.5 : 0.62, dim = night ? 0.34 : 0;
    for (let j = 0; j < VEIL.h; j++) for (let i = 0; i < VEIL.w; i++) {
        const x = i * 4 + 1.5, y = PLACE.y + j * 4 + 1.5;
        const top = 1 - smooth((y - 104) / 88), bot = smooth((y - 556) / 80), side = 1 - smooth((Math.min(x, W - 1 - x) - s.side[0]) / (s.side[1] - s.side[0]));
        // the hood's corners: gone softly before its edge, so a hood that sits a little differently shows no bright sliver
        const hd = Math.min((y - (273 - x * 273 / 340)) * 0.78, (y - (x - 1580) * 240 / 340) * 0.817), hf = 1 - smooth((hd - 6) / 54);
        const d = Math.min(dist(x, y, CXL, CY + 10), dist(x, y, CXR, CY + 10)) - s.ring;
        const open = (1 - top) * (1 - bot) * (1 - side) * (1 - hf) * (1 - shadow * Math.exp(-Math.max(0, d) / 22)) * (1 - dim);
        out[(j * VEIL.w + i) * 4 + 3] = Math.round(255 * (1 - open));
    }
    return out;
}

/* ---------------------------------------------------------------- the still pieces on glass */
/** A picture drawn over black laid on the glass with its coverage. */
function* merge(S, L, cov) {
    for (let y = 0; y < S.h; y++) { yield; for (let x = 0; x < S.w; x++) {
        const i = y * S.w + x, k = cov(x + S.x, y + S.y); if (k <= 0) continue;
        S.A[i] += (1 - S.A[i]) * k;
        for (let q = 0; q < 3; q++) S.c[i * 3 + q] = S.c[i * 3 + q] * (1 - k) + L.c[i * 3 + q] * k;
    } }
}
/** A whole dial on the glass; its lit segments' places as dial() gives them. */
function* dialOn(X, S, g, P) {
    const L = new X.Layer(S), seg = yield* X.dial(L, g, P);
    yield* merge(S, L, (x, y) => clamp(g.R - dist(x, y, g.cx, g.cy) + 0.5));
    return seg;
}
/**
 * A low plate between the dials, of the dials' own satin: hollow sides that follow the rings, its near edge catching the
 * light. dir 1 stands at the bottom and sinks into the black by BMW's messages; dir -1 hangs under BMW's lamps.
 */
function* plate(X, S, shape, up, P, night) {
    const s = SHAPES[shape], b = up ? { x0: 664, x1: 1256, y0: 60, y1: 196, round: 16, black: 124, sink: 50 } : { x0: s.shelf.x0, x1: s.shelf.x1, y0: s.shelf.y0, y1: 690, round: s.shelf.round, black: 566, sink: 56 };
    const hi = P.plateHi || (night ? 5 : 20), lo = P.plateLo || (night ? 1.4 : 6), edge = P.plateEdge || (night ? 9 : 46), tint = P.faceTint, cast = night ? 0.5 : 0.42;
    const ya = Math.max(S.y, b.y0 - 26), yb = Math.min(S.y + S.h - 1, b.y1 + 26), xa = Math.max(S.x, b.x0 - 26), xb = Math.min(S.x + S.w - 1, b.x1 + 26);
    for (let y = ya; y <= yb; y++) { yield; for (let x = xa; x <= xb; x++) {
        const px = x + 0.5, py = y + 0.5, rm = Math.min(dist(x, y, CXL, CY), dist(x, y, CXR, CY)) - s.ring - 12;
        const qx = Math.abs(px - (b.x0 + b.x1) / 2) - (b.x1 - b.x0) / 2 + b.round, qy = Math.abs(py - (b.y0 + b.y1) / 2) - (b.y1 - b.y0) / 2 + b.round;
        const sd = Math.min(Math.max(qx, qy), 0) + Math.sqrt(Math.max(qx, 0) * Math.max(qx, 0) + Math.max(qy, 0) * Math.max(qy, 0)) - b.round, d = Math.max(sd, -rm);
        if (d > 24) continue;
        if (d > -0.5) S.over(x, y, [0, 0, 0], cast * Math.exp(-Math.max(0, d) / 9) * (1 - clamp(0.5 - d)));      // its shadow on the map
        const cov = clamp(0.5 - d); if (cov <= 0) continue;
        const k = (up ? b.y1 - py : py - b.y0) / (b.y1 - b.y0), mid = 1 - Math.abs(px - 960) / ((b.x1 - b.x0) / 2), ao = 0.3 + 0.7 * smooth(rm / 70);
        let l = lerp(hi, lo, Math.pow(clamp(k), 0.7)) * ao * (0.72 + 0.28 * smooth(mid * 1.6)) + (X.hash(x, y) - 0.5) * P.satin * 0.5;
        l *= smooth((up ? py - b.black : b.black - py) / b.sink);
        const near = up ? b.y1 - py : py - b.y0;
        l = Math.max(0, l + clamp(1.6 - Math.abs(near - 1.3)) * edge * ao * smooth(mid * 1.3) * (up ? 0.5 : 1));
        S.over(x, y, [l * tint[0], l * tint[1], l * tint[2]], cov);
    } }
}

/* ---- the rails: the left one; the right one is the left one seen in a mirror */
/* BMW's parking brake lamp (1840, 245; viewmask.js) falls on the right rail's rim: both rims end softly below it, the scale inside goes on. */
const lampAt = (r, y) => (r < 609 ? 1 : lerp(1, smooth((y - 262) / 70), smooth((r - 609) / 4)));
const RAIL = { cx: 690, cy: 408, R: 634, a0: -109, sweep: 38 }, NSEG = 44;
function railOf(L) {
    const big = { step: 1, r0: 589, r1: 611, w: 5, c: 'tick' };
    if (!L.bars) return Object.assign({}, RAIL, { rFace: 620, rLip: 536, rWell: 529, tip: 613, trailR: 615.5, mark: [590, 611, 4.5], cold: [604.5, 611.5], big: big, chapter: L.speed.chapter ? [585, 620] : undefined, line: L.speed.chapter ? [[587, 1.5], [613, 1.5]] : [[612.5, 1.5]] });
    return Object.assign({}, RAIL, { rFace: 632, rLip: 534, rWell: 529, tip: 602, mark: [591, 604, 4.5], big: Object.assign({}, big, { r0: 591, r1: 604, w: 3.4, redC: 'redNum' }), edge: [[628.5, 2, 5]], seg: 0 });
}
function* rail(X, S, L, P, spec, right) {
    const g = railOf(L), at = (k) => (g.a0 + g.sweep * k) * RAD, max = right ? spec.max : spec.mph ? 160 : 260, st = right ? 1000 : 20, win = SHAPES.edge.left;
    const ticks = L.bars ? [{ step: max / NSEG, r0: 609, r1: 623, w: 4.8, c: 'segOff' }, Object.assign({}, g.big, { step: st })]
        : [Object.assign({}, g.big, { step: st }), { step: st / 2, not: st, r0: 598, r1: 611, w: 3, c: 'tick2' }].concat(right ? [{ step: 100, not: 500, r0: 604.5, r1: 611, w: 1.5, c: 'minor' }] : []);
    const P2 = Object.assign({}, P, { lightAng: -90, conicAng: -90, bowPow: 14, rimShade: Math.min(P.rimShade, 0.7) }), T = new X.Layer(win);
    const seg = yield* X.dial(T, Object.assign({}, g, { max: max, ticks: ticks, nums: null }, right && !L.bars ? { red: spec.red, redR: g.cold, redOver: 2 } : right ? { red: spec.red } : {}), P2);
    const a1 = g.a0 + g.sweep;
    for (let y = 0; y < win.h; y++) { yield; for (let x = 0; x < win.w; x++) {
        const dx = x + win.x + 0.5 - g.cx, py = y + win.y, dy = py + 0.5 - g.cy, r = Math.sqrt(dx * dx + dy * dy); if (r > g.R + 1 || r < g.rWell - 1) continue;
        const ang = Math.atan2(dx, -dy) / RAD, k = clamp(g.R - r + 0.5) * clamp(r - g.rWell + 0.5) * smooth((ang - g.a0 + 5.7) / 4.5) * smooth((a1 + 5.7 - ang) / 4.5) * (1 - smooth((py - 610) / 26)) * lampAt(r, py); if (k <= 0) continue;
        const j = y * win.w + x, i = right ? y * win.w + win.w - 1 - x : j;
        S.A[i] += (1 - S.A[i]) * k;
        for (let q = 0; q < 3; q++) S.c[i * 3 + q] = S.c[i * 3 + q] * (1 - k) + T.c[j * 3 + q] * k;
    } }
    const sh = P.numShadow ? [1, 2, P.numShadow] : null, z = right ? 34 : 28, step = right ? 1000 : spec.mph ? 20 : 40;
    for (let v = 0; v <= max + 1e-6; v += step) {
        const a = at(v / max), x = g.cx + 560 * Math.sin(a);
        S.text(String(right ? v / 1000 : v), right ? W - x : x, g.cy - 560 * Math.cos(a) + (right ? 12 : 10), z, right && spec.red !== null && v >= spec.red ? P.redNum || P.red : P.num, 'gear_barlow', 'center', 0, sh);
        yield;
    }
    // the places of what is lit, in the mirror for the right one
    const p = L.bars ? yield* X.places(T, g.cx, g.cy, 608, 624, g.a0, a1, seg) : P.trail ? yield* X.places(T, g.cx, g.cy, g.trailR - P.trail.glowR * 4, g.trailR + P.trail.w / 2 + 1, g.a0, a1, null) : null;
    if (p) {
        const on = Array.from(p.i).map((j, n) => p.r[n] < 612 || Math.floor((j >> 2) / win.w) + win.y > 260);
        ['a', 'r', 'm', 'i'].forEach((q) => { if (p[q]) p[q] = p[q].filter((v, n) => on[n]); });
    }
    if (p && right) for (let n = 0; n < p.i.length; n++) { const i = p.i[n] >> 2, c = i % win.w; p.i[n] = (i - c + win.w - 1 - c) << 2; }
    return p;
}
/** A small round window of the dials' own metal. */
const windowOf = (L, cx) => Object.assign({ cx: cx, cy: CY, R: 194, rWell: 160, a0: -130, sweep: 260, max: 1, ticks: [], nums: null }, L.bars ? { rFace: 192, rLip: 166, edge: [[188.5, 2, 5]] } : { rFace: L.speed.chapter ? 178 : 182, rLip: 168 });

/** One region's still picture for the map's shapes: { d, band }. */
function* still(X, name, L, P, spec, lit) {
    const shape = spec.shape, S = new X.Glass(SHAPES[shape][name]), sh = P.numShadow ? [1, 3, P.numShadow] : null;
    let band = null;
    yield* plate(X, S, shape, false, P, spec.night);
    if (spec.music) yield* plate(X, S, shape, true, P, spec.night);
    if (name === 'centre') {
        if (spec.music) { const q = stripOf(0); lines(X, (x, y, c, a) => S.over(x, y, c, a), q, P, L.bars, spec.night); }
        return { d: yield* S.bytes(), band: null };
    }
    const right = name === 'right';
    if (shape === 'behind') {
        const g = Object.assign({ cx: right ? CXR : CXL, cy: CY }, right ? { red: spec.red } : null, L.big, right ? X.revScale(L, spec.max) : X.speedScale(L, spec.mph));
        band = yield* lit(S, g.cx, yield* dialOn(X, S, g, P));
        if (right) S.text(X.word('RPM x1000'), CXR, CY + 224, 24, P.cap, 'bold', 'center', 3, sh); else S.text(X.word(spec.mph ? 'mph' : 'km/h'), CXL, CY + 78, 28, P.cap, 'bold', 'center', 2);
    } else {
        band = yield* rail(X, S, L, P, spec, right);
        yield* dialOn(X, S, windowOf(L, right ? CXR : CXL), P);
        if (right) S.text(X.word('RPM x1000'), 1752, 626, 24, P.cap, 'bold', 'right', 2, sh); else S.text(X.word(spec.mph ? 'mph' : 'km/h'), CXL, CY + 72, 28, P.cap, 'bold', 'center', 2);
    }
    return { d: yield* S.bytes(), band: band };
}

/* ---------------------------------------------------------------- what moves over the map */
/** The rails' light, blade and marks, and what stands in the two windows. */
function edgeLeft(X, T, f, face, L, P) {
    const g = railOf(L), s = face.spec, max = s.mph ? 160 : 260, at = (k) => g.a0 + g.sweep * clamp(k / max), v = X.speedOf(f), lim = f.limit && num(f.limit.value) ? f.limit.value : null;
    if (v !== null) railLight(X, T, face.left.band, g, L, P, at(v), null, null);
    if (lim !== null) { if (lim > 0 && lim <= max) X.mark(T, g.cx, g.cy, at(lim), g.mark[0], g.mark[1], g.mark[2], P.redNum || P.red); X.limitSign(T, CXL, CY + 181, lim, P); }
    if (v === null) { for (let y = CY - 34; y < CY - 26; y++) for (let x = CXL - 34; x < CXL + 34; x++) X.over(T, x, y, P.cap, 1); return; }
    railBlade(X, T, g, P, at(v), false);
    X.digits(T, Math.round(Math.max(0, f.speed)), CXL, CY + 18, 150, X.shine(P, L, s.night), 'gear_barlow');
}
function edgeRight(X, T, f, face, L, P) {
    const g = railOf(L), s = face.spec, at = (k) => g.a0 + g.sweep * clamp(k / s.max), v = X.revsOf(f), cold = X.coldOf(f), aCold = cold !== null && cold < (s.red === null ? s.max : s.red) ? at(cold) : null, aRed = s.red === null ? null : at(s.red);
    if (L.bars) railLight(X, T, face.right.band, g, L, P, v === null ? null : at(v), aRed, aCold);
    else { if (aCold !== null) X.ring(T, W - g.cx, g.cy, g.cold[0], g.cold[1], -(aRed === null ? g.a0 + g.sweep : aRed), -aCold, P.amber, 0.72); if (v !== null) railLight(X, T, face.right.band, g, L, P, at(v), null, null); }
    if (aCold !== null) X.mark(T, W - g.cx, g.cy, -aCold, g.mark[0], g.mark[1], g.mark[2], P.amber);
    if (v !== null) railBlade(X, T, g, P, at(v), true);
    X.gearSigns(T, f, s, windowOf(L, CXR), L, P);
}
function railLight(X, T, band, g, L, P, a, aRed, aCold) {
    if (!band) return;
    if (L.bars) X.segments(T, band, g.a0, a, g.sweep, Object.assign({}, P.trail, { step: g.sweep / NSEG }), aRed, aCold, P);
    else X.trail(T, band, g.a0, a, g.sweep, Object.assign({}, P.trail, { r: g.trailR, from: 0.55 }));
}
const railBlade = (X, T, g, P, a, right) => X.needle(T, right ? W - g.cx : g.cx, g.cy, right ? -a : a, 578, g.tip + 1, Object.assign({}, P.needle, { clip0: g.rLip + 1, clip1: g.rFace - 1, w1: 2.4 }));
/** The drive mode in the well under BMW's gear; the red line's word stands there instead while it is up. */
function modeInWell(X, T, f, P) {
    if (!f.mode || f.attack) return;
    const m = X.upper(f.mode); let sp = 7; while (sp > 0 && X.textW(m, 26, 'bold', sp) > 162) sp--;
    X.put(T, m, CXR, CY + 134, X.textW(m, 26, 'bold', sp) > 176 ? 24 : 26, f.modeClass === 'sport' ? P.sport : P.cap, X.textW(m, 26, 'bold', sp) > 176 ? 'label' : 'bold', 'center', sp);
}
/** The line of values on the plate (panel-draw.js mapLine: a low tyre and what is past its limit first); 'behind' has it across all three regions. */
function valuesLine(X, T, f, P) {
    const gap = 46, in1 = 14, list = []; let used = 0;
    (f.line || []).forEach((q) => {
        const a = X.upper(q[0]), wa = X.textW(a, 24, 'bold', 2), w = wa + in1 + X.textW(q[1], 32, 'bold', 0), g = list.length ? gap : 0;
        if (list.length < 3 && used + g + w <= 650) { list.push([a, q[1], q[2], wa, w]); used += g + w; }
    });
    let x = 960 - used / 2;
    list.forEach((q) => { X.put(T, q[0], x, 544, 24, q[2] ? q[2] > 1 ? P.redNum || P.red : P.amber : P.cap, 'bold', 'left', 2); X.put(T, q[1], x + q[3] + in1, 546, 32, q[2] ? q[2] > 1 ? P.redNum || P.red : P.amber : P.text, 'bold', 'left', 0); x += q[4] + gap; });
}
/** The middle over the map: the line of values, then the song. */
function mapCentre(X, T, f, face, L, P) {
    valuesLine(X, T, f, P);
    if (face.spec.music && f.music) strip(X, T, f.music, P, L.bars, face.spec.night);
}

/* ---------------------------------------------------------------- the equalizer */
/**
 * Columns of small lights, mirrored about their middle line: the dials' own marks, the line through them the song's own
 * time with a small blade where it stands. A column only steps between whole lights, so a picture changes little.
 */
const EQ = { n: 16, pitch: 27, w: 19, steps: 5, sh: 4, sp: 6, gap: 3, cy: 480, x0: 748 };
const stripOf = (x0) => ({ n: 8, pitch: 15, w: 10, steps: 3, sh: 4, sp: 6, gap: 2, cy: 160, x0: x0, line: 191, l0: 700, l1: 1220 });
const eqX = (q, i) => q.x0 + i * q.pitch, eqY = (q, s, m) => (m < 0 ? q.cy - q.gap - s * q.sp - q.sh : q.cy + q.gap + s * q.sp);
/** Each look's lights: from the scale's marks (steel, classic) or its lit segments (modern). */
function eqColours(P, bars) {
    if (bars) return { on: P.trail.c.map((v) => v * 0.86), line: P.needle.hot, glow: P.needle.glowC, off: P.segOff, from: 0.6, mark: P.needle.hot };
    if (!P.trail) return { on: P.tick, line: P.metal.map((v) => v * (P.tickLit ? 214 : 128)), glow: [0, 0, 0], off: null, from: 0.74, mark: P.needle.tipC };
    return { on: P.tick, line: P.trail.c, glow: P.trail.c, off: null, from: 0.74, mark: P.needle.hot };
}
/** The song's line, unlit. */
function lines(X, put1, q, P, bars, night) {
    const C = eqColours(P, bars), off = C.off || (night ? P.tick.map((v) => v * 0.22) : [58, 57, 54]);
    for (let x = q.l0; x < q.l1; x++) for (let j = -1; j <= 1; j++) put1(x, q.line + j, off, j ? 0.55 : 1);
}
/** The still part: a slot milled into the plate and the unlit lights in it. put1(x, y, c, a) lays a pixel. */
function slots(X, put1, q, P, bars, night, bare) {
    const x0 = eqX(q, 0) - 12, x1 = eqX(q, q.n - 1) + q.w + 12, hh = q.gap + q.steps * q.sp + 4, y0 = q.cy - hh, y1 = q.cy + hh, C = eqColours(P, bars);
    if (!bars && !night && !bare) for (let y = y0 - 3; y <= y1 + 3; y++) for (let x = x0 - 3; x <= x1 + 3; x++) {
        const qx = Math.abs(x + 0.5 - (x0 + x1) / 2) - (x1 - x0) / 2 + 7, qy = Math.abs(y + 0.5 - (y0 + y1) / 2) - (y1 - y0) / 2 + 7;
        const d = Math.min(Math.max(qx, qy), 0) + Math.sqrt(Math.max(qx, 0) * Math.max(qx, 0) + Math.max(qy, 0) * Math.max(qy, 0)) - 7;
        if (d > 2.5) continue;
        // the lower edge of the slot catches the light, its floor is dark under the upper edge
        const lip = clamp(1.3 - Math.abs(d - 1)) * (y > q.cy ? 0.5 : 0.06) * smooth((y - q.cy + hh) / (2 * hh));
        if (lip > 0) put1(x, y, P.faceTint.map((v) => v * P.plateEdge * 1.5), lip);
        const k = clamp(0.5 - d); if (k <= 0) continue;
        const l = (4 + 8 * smooth((y - y0) / (y1 - y0)) + (X.hash(x, y) - 0.5) * 1.2) * (1 - 0.8 * Math.exp(-(y - y0) / 5)) * (0.75 + 0.25 * smooth(-d / 10));
        put1(x, y, P.faceTint.map((v) => v * l), k);
    }
    const dim = night ? P.tick.map((v) => v * 0.085) : null;
    for (let i = 0; i < q.n; i++) for (let s = 0; s < q.steps; s++) for (let m = -1; m <= 1; m += 2) {
        const xa = eqX(q, i), ya = eqY(q, s, m);
        for (let y = ya; y < ya + q.sh; y++) for (let x = xa; x < xa + q.w; x++) put1(x, y, C.off ? C.off.map((v) => v * 0.5) : dim || (y === ya ? [2, 2, 3] : y === ya + q.sh - 1 ? [46, 47, 51] : [20, 21, 24]), 1);   // an engraved mark: dark above, a light lower edge
    }
}
/** The lit lights of every column, brightest by the line. */
function lights(X, T, q, P, bars, night, levels) {
    const C = eqColours(P, bars);
    for (let i = 0; i < q.n; i++) for (let s = 0; s < Math.min(q.steps, levels[i] || 0); s++) for (let m = -1; m <= 1; m += 2) {
        const xa = eqX(q, i), ya = eqY(q, s, m), k = 1 - (1 - C.from) * s / (q.steps - 1);
        for (let y = ya; y < ya + q.sh; y++) { const e = k * (night || bars ? 1 : y === ya ? 1.04 : y === ya + q.sh - 1 ? 0.8 : 1), c = C.on.map((v) => Math.min(255, v * e)); for (let x = xa; x < xa + q.w; x++) X.over(T, x, y, c, 1); }
    }
}
/** The part of the song already played, and the blade where it stands. */
function played(X, T, q, P, bars, night, k) {
    const C = eqColours(P, bars), xm = songX(q, k);
    for (let x = q.l0; x < xm; x++) {
        const e = 0.5 + 0.5 * clamp((x - q.l0) / (q.l1 - q.l0) * 2.2);
        if (!night) for (let j = -7; j <= 7; j++) X.shineAt(T, x, q.line + j, C.glow, 0.15 * e * Math.exp(-Math.abs(j) / 2.4));
        for (let j = -1; j <= 1; j++) X.over(T, x, q.line + j, C.line.map((v) => v * e), j ? 0.7 : 1);
    }
    for (let j = -9; j <= 9; j++) for (let x = xm - 2; x <= xm + 1; x++) X.over(T, x, q.line + j, x === xm - 2 || x === xm + 1 ? P.needle.c : C.mark, Math.abs(j) === 9 ? 0.5 : 1);
}
const songX = (q, k) => Math.round(q.l0 + (q.l1 - q.l0) * clamp(k));
const songK = (m) => (num(m.elapsed) && num(m.total) && m.total > 0 ? clamp(m.elapsed / m.total) : null);
/** What of the song is seen, for a region's key: its words, the lights, the whole second and the blade's place. */
const keyOfMusic = (m) => (m ? [m.title, m.artist, (m.levels || []).join(''), num(m.elapsed) ? Math.floor(m.elapsed / 1000) : null, num(m.total) ? Math.floor(m.total / 1000) : null] : null);
/** m:ss from ms, each character in its own slot, so a second redraws one digit. */
function time(X, T, ms, x, right, P) {
    const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, str = (h ? h + ':' + ('0' + m).slice(-2) : String(m)) + ':' + ('0' + s % 60).slice(-2);
    const w = (c) => (c === ':' ? 8 : 15); let at = right ? x - str.split('').reduce((a, c) => a + w(c), 0) : x;
    str.split('').forEach((c) => { X.put(T, c, at + w(c) / 2, 548, 24, P.cap, 'bold', 'center', 0); at += w(c); });
}
/** The middle between the dials with music, still: two smaller temperatures further apart, the slot of the lights. */
const smallOf = (s) => { const k = 84 / s.R, z = (v) => Math.round(v * k * 2) / 2; return { k: k, R: 84, rFace: z(s.rFace), rLip: z(s.rLip), rWell: z(s.rWell), a0: s.a0, sweep: s.sweep, max: s.max, tip: z(s.tip), chapter: s.chapter ? s.chapter.map(z) : undefined,
    ticks: s.ticks.map((t, i) => ({ step: t.step, not: t.not, r0: z(t.r0), r1: z(t.r1), w: i ? 2.6 : 3.4, c: t.c })), line: s.line.map((l) => [z(l[0]), l[1]]), redR: s.redR.map(z), redOver: s.redOver }; };
const EQAT = { oil: { x: 794, y: 250, row: 228 }, coolant: { x: 1126, y: 250, row: 304 } };
const heats = (X, spec) => X.HEAT.filter((q) => spec[q.key]).map((q) => Object.assign({ q: q }, EQAT[q.key]));
const EQL = Object.assign({}, EQ, { line: EQ.cy, l0: EQ.x0 - 4, l1: EQ.x0 + 15 * EQ.pitch + EQ.w + 4 });
function* musicStill(X, S, L, P, spec) {
    const sh = P.numShadow ? [1, 2, P.numShadow] : null, at = heats(X, spec), out = [];
    for (let i = 0; i < at.length; i++) {
        const p = at[i], name = X.upper(p.q.name), red = X.heatK(p.q, p.q.limit);
        if (L.bars) {
            S.text(name, 748, p.row - 22, 24, P.cap, 'bold', 'left', 3); S.text(spec.unit, 1172, p.row - 22, 24, P.cap, 'bold', 'right');
            X.bar((x, y, c, a) => S.over(x, y, c, a), p.row, red, 54, P.segOff, P.redTick); out.push(null);
            continue;
        }
        const sm = smallOf(L.small);
        yield* X.dial(S, Object.assign({ cx: p.x, cy: p.y }, sm, { red: red * sm.max }), P);
        const wide = X.textW(name, 24, 'bold', 3) > 176;
        S.text(name, p.x, p.y + sm.R + 26, 24, P.cap, wide ? 'label' : 'bold', 'center', wide ? 0 : 3, sh);
        S.text(spec.unit, p.x, p.y + 41, 24, P.cap, 'bold', 'center');
        out.push(P.trail ? yield* X.places(S, p.x, p.y, 93 * sm.k, 112 * sm.k, sm.a0, sm.a0 + sm.sweep, null) : null);
    }
    slots(X, (x, y, c, a) => S.over(x, y, c, a), EQ, P, L.bars, spec.night, false);
    lines(X, (x, y, c, a) => S.over(x, y, c, a), EQL, P, L.bars, spec.night);
    return out;
}
function musicCentre(X, T, f, face, L, P) {
    const night = face.spec.night, sh = P.numShadow ? 0.9 : 0, sm = L.bars ? null : smallOf(L.small), m = f.music;
    if (f.mode) {
        const s = X.upper(f.mode), c = f.modeClass === 'sport' ? P.sport : P.cap;
        if (L.bars) {
            const w = X.put(T, s, 960, 170, 28, c, 'bold', 'center', 9);
            for (let x = 0; x < 150; x++) { const a = Math.pow(1 - x / 150, 1.5) * P.hair; for (let y = 159; y < 161; y++) { X.over(T, Math.round(960 - w / 2 - 24 - x), y, P.cap, a); X.over(T, Math.round(960 + w / 2 + 24 + x), y, P.cap, a); } }
        } else {
            let sp = 7; while (sp > 0 && X.textW(s, 26, 'bold', sp) > 158) sp--;
            const slim = X.textW(s, 26, 'bold', sp) > 170;
            X.putS(T, s, 960, 216, slim ? 24 : 26, c, slim ? 'label' : 'bold', 'center', sp, sh);
            for (let x = -62; x <= 62; x++) for (let y = 232; y < 234; y++) X.over(T, 960 + x, y, P.cap, Math.pow(1 - Math.abs(x) / 62, 1.2) * P.hair);
        }
    }
    heats(X, face.spec).forEach((p, i) => {
        const v = f[p.q.key]; if (!num(v)) return;
        const k = X.heatK(p.q, X.inC(v, f)), colour = X.heatColour(p.q, v, f, P);
        if (L.bars) {
            X.bar((x, y, c, a) => X.over(T, x, y, c, a), p.row, X.heatK(p.q, p.q.limit), Math.round(k * 54), P.trail.c, P.trail.cRed);
            X.put(T, String(Math.round(v)), 1172 - X.textW(face.spec.unit, 24, 'bold', 0) - 10, p.row - 22, 44, colour, 'gear_barlow', 'right');
            return;
        }
        const a = sm.a0 + sm.sweep * k;
        if (P.trail) X.trail(T, face.centre.heat[i], sm.a0, a, sm.sweep, Object.assign({}, P.trail, { r: 109.2 * sm.k, w: 3, glowR: 3.2 }));
        X.needle(T, p.x, p.y, a, sm.rLip + 2, sm.tip + 1.5, Object.assign({}, P.needle, { w0: 3.8, w1: 2, clip0: sm.rLip + 0.5, clip1: sm.rFace - 0.5, glowR: 3, sh: [1, 2.5], shR: 2.5 }));
        X.digits(T, Math.round(v), p.x, p.y + 12, 40, colour, 'gear_barlow');
    });
    if (num(f.outside)) {
        const a = X.upper('Outside'), b = Math.round(f.outside) + ' ' + (f.tempUnit || '°C');
        if (L.bars) { const wa = X.textW(a, 24, 'bold', 3), x = 960 - (wa + 18 + X.textW(b, 34, 'bold', 0)) / 2; X.put(T, a, x, 352, 24, P.cap, 'bold', 'left', 3); X.put(T, b, x + wa + 18, 354, 34, P.text, 'bold', 'left', 0); }
        else { X.putS(T, b, 960, 278, 36, P.text, 'bold', 'center', 0, sh); X.putS(T, a, 960, 308, 24, P.cap, X.textW(a, 24, 'bold', 3) > 200 ? 'label' : 'bold', 'center', X.textW(a, 24, 'bold', 3) > 200 ? 0 : 3, sh); }
    }
    if (!m) return;                                                         // the song just ended: its places stay empty until the usual middle is back
    const ty = L.bars ? 402 : 400, one = m.title || m.artist || '', two = m.title ? m.artist || '' : '', a = X.fit(one, 32, 24, 'bold', 470), b = X.fit(two, 24, 24, 'label', 470);
    X.putS(T, a.s, 960, ty, a.z, P.text, 'bold', 'center', 0, sh); if (b.s) X.putS(T, b.s, 960, ty + 30, 24, P.cap, 'label', 'center', 0.5, sh);
    lights(X, T, EQ, P, L.bars, night, m.levels || []);
    const k = songK(m);
    if (k !== null) { played(X, T, EQL, P, L.bars, night, k); time(X, T, m.total, EQL.l1, true, P); }
    if (num(m.elapsed)) time(X, T, m.elapsed, EQL.l0, false, P);
}
/** The song over the map: a few small columns, the title, the artist, the line. */
function strip(X, T, m, P, bars, night) {
    const bw = 8 * 15 - 5, room = 548 - bw - 24, one = m.title || m.artist || '', two = m.title ? m.artist || '' : '';
    const wa = two ? X.textW(two, 24, 'label', 0) : 0, both = two && wa <= room * 0.45, a = X.fit(one, 30, 24, 'bold', both ? room - 18 - wa : room), wt = X.textW(a.s, a.z, 'bold', 0);
    const q = stripOf(Math.round(960 - (bw + 24 + wt + (both ? 18 + wa : 0)) / 2)), x = q.x0 + bw + 24, lv = m.levels || [];
    slots(X, (px, py, c, al) => X.over(T, px, py, c, al), q, P, bars, night, true);
    lights(X, T, q, P, bars, night, [0, 1, 2, 3, 4, 5, 6, 7].map((i) => Math.round((lv[i * 2] || 0) * 0.6)));
    X.put(T, a.s, x, 170, a.z, P.text, 'bold', 'left', 0); if (both) X.put(T, two, x + wt + 18, 170, 24, P.cap, 'label', 'left', 0);
    const k = songK(m); if (k !== null) played(X, T, q, P, bars, night, k);
}

module.exports = { SHAPES, PLACE, VEIL, isShape, veil, still, edgeLeft, edgeRight, modeInWell, valuesLine, mapCentre, musicStill, musicCentre, keyOfMusic };
