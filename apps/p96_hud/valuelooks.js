// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The HUD's three layouts for the driver's own 4 or 6 values (valuesets.js), each with the highest of this drive, drawn in
 * hud-draw.js's design space (800 x 343, ours y 10..288: BMW's row under it stays free):
 *
 *   arc      a dial for the first value, the others at its sides on pieces of one outer ring: goes with the steel dials
 *   horizon  a wide sweep of lit segments over the first value, the others on a curve below: goes with the modern dials
 *   frame    one leaning frame line that is every value's scale: goes with the classic dials
 *
 * each (cv, f): f.tiles as valuesets.js tilesOf gives them, the first the large one; f.night, f.pulse, f.cue { shift, limiter }
 * (the whole ring, sweep or frame lights amber, red at the limiter), f.setName (the set's name for a moment after a change),
 * f.t (ms, for the glow of a new highest), f.tyre (a low tyre takes the last place), f.limit (the sign), f.small (iDrive 8:
 * four values, larger words, no units beside the small ones). A value the car does not send leaves no hole: the rest close up.
 *
 * Light is added on the glass: nothing is a filled plate, dim colours are decoration only and no word is under what can be
 * read on a real windscreen (sport.js). By night another picture: warm, thin, without ticks, icons and small units.
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const I18n = (function () { try { return require('./kit/i18n'); } catch (e) { return require('../../kit/runtime/i18n'); } })();
require('./valuefonts');

/* ---- small tools ---- */
const RAD = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const isNum = (x) => typeof x === 'number' && isFinite(x);
const al = (c, a) => [c[0], c[1], c[2], Math.round((c.length > 3 ? c[3] : 255) * a)];
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 255].map(Math.round);
const capOf = (t) => String(I18n.lit(String(t))).toUpperCase();
const T = (cv, s, x, y, z, c, font, align, sp) => cv.text(String(s), x, y, z, c, { literal: true, font: font, align: align || 'left', spacing: sp || 0 });
const TW = (cv, s, z, font, sp) => cv.textWidth(String(s), z, { literal: true, font: font, spacing: sp || 0 });
const N = (cv, s, x, y, z, c, font, align) => cv.text(String(s), x, y, z, c, { raw: true, font: font, align: align || 'left' });
const NW = (cv, s, z, font) => cv.textWidth(String(s), z, { raw: true, font: font });
function fitN(cv, s, z, min, w, font) { while (z > min && NW(cv, s, z, font) > w) z -= 2; return z; }
function fitT(cv, s, z, min, w, font, sp) { while (z > min && TW(cv, s, z, font, sp) > w) z -= 1; return z; }
const polar = (cx, cy, r, deg) => [cx + Math.sin(deg * RAD) * r, cy - Math.cos(deg * RAD) * r];
/** The values in their places: four at most on a small HUD. The speed limit's sign takes the last one and a low tyre the
 * one before it, as in Drive. */
function shown(f) {
    const l = (f.tiles || []).filter((r) => r && r.value != null).slice(0, f.small ? 4 : 6), y = f.tyre, m = f.limit && f.limit.limit ? f.limit : null;
    if (!l.length) return l;
    const more = [];
    if (y && y.value != null) more.push({ id: 'tyre', label: 'Tyre', value: String(y.value), unit: y.unit || '', tone: y.tone === 'high' ? 'hot' : 'warm', k: null, pk: null, max: null });
    if (m) more.push({ id: 'sign', label: '', value: '', sign: m });
    // a set not full (the car sends less) has room for them; the large first value always stays
    const room = f.small || l.length <= 4 ? 4 : 6;
    return l.slice(0, Math.max(1, room - more.length)).concat(more);
}
/** The speed limit's sign in a value's place. */
function signAt(cv, x, y, r, l, P) {
    const ring = l.inferred || l.limit === 255 ? P.unit : P.red, t = P.night ? 3 : 5, v = String(l.limit), z = v.length > 2 ? r * 0.82 : r;
    cv.arc(x, y, r - t, r, 0, 360, ring);
    if (l.limit === 255) cv.line(x - r * 0.5, y + r * 0.5, x + r * 0.5, y - r * 0.5, 3, P.text);
    else T(cv, v, x, y + z * 0.36, z, l.over ? P.red : P.text, 'bold', 'center');
}
/** the amber of the shift point or the red of the limiter, swelling; null outside them */
function cueOf(f, P) {
    const cue = f.cue || {}, p = isNum(f.pulse) ? clamp(f.pulse, 0, 1) : f.blink !== false ? 1 : 0, lv = P.night ? 0.5 + 0.5 * p : 0.4 + 0.6 * p;
    return cue.limiter ? al(P.red, lv) : cue.shift ? al(P.amber, lv) : null;
}
/** 1 just after a value's highest changed, falling to 0 in a second (needs f.t) */
const MEM = Object.create(null);
function caught(look, r, f) {
    if (!isNum(f.t) || r.max == null) return 0;
    const now = f.t / 1000;
    const key = look + '|' + (r.id || r.label), m = MEM[key], s = String(r.max);
    if (!m) { MEM[key] = { max: s, t: -9 }; return 0; }
    if (m.max !== s) { m.max = s; m.t = now; }
    const d = now - m.t;
    if (d < 0) { m.t = -9; return 0; }
    return d < 1 ? 1 - d : 0;
}
function tri(cv, x, y, s, c) { cv.triangle([[x - s * 0.62, y], [x + s * 0.62, y], [x, y - s]], c); }
/** "▲ 410": the highest of the drive. Returns its width. align left | right | center */
function highest(cv, s, x, y, z, c, ct, font, align) {
    const w = NW(cv, s, z, font), ts = z * 0.42, all = w + ts * 1.24 + z * 0.22, x0 = align === 'right' ? x - all : align === 'center' ? x - all / 2 : x;
    tri(cv, x0 + ts * 0.62, y - z * 0.1, ts, ct);
    N(cv, s, x0 + ts * 1.24 + z * 0.22, y, z, c, font);
    return all;
}
const highestW = (cv, s, z, font) => NW(cv, s, z, font) + z * 0.42 * 1.24 + z * 0.22;

/* ---- pictograms, drawn in a box of s around (x, y) ---- */
const ICON_ID = { oil: 'oil', coolant: 'coolant', gearbox: 'gearbox', power: 'power', torque: 'torque', boost: 'boost', side: 'side', accel: 'accel', brake: 'brake', outside: 'outside', rpm: 'revs' };
/** Which pictogram a value has, or null. */
const iconOf = (r) => (r && ICON_ID[r.id]) || null;
function icon(cv, r, x, y, s, c) {
    const k = iconOf(r), w = Math.max(1.6, s * 0.105), h = s / 2;
    const L = (a, b, d, e, ww) => cv.line(x + a * h, y + b * h, x + d * h, y + e * h, ww || w, c);
    if (k === 'boost') {            // the snail of a turbo: a housing with its outlet, a hub
        cv.arc(x - 0.1 * h, y + 0.12 * h, 0.52 * h, 0.52 * h + w, 0, 360, c); cv.circle(x - 0.1 * h, y + 0.12 * h, 0.2 * h, c);
        L(-0.1, -0.52 - 0.06, 0.92, -0.58, w); L(0.92, -0.58, 0.92, -0.08, w);
    } else if (k === 'torque') {    // a turn with its arrow
        cv.arc(x, y, 0.62 * h, 0.62 * h + w, 40, 320, c);
        const p = polar(x, y, 0.62 * h + w / 2, 40); cv.triangle([[p[0] - 0.42 * h, p[1] - 0.3 * h], [p[0] + 0.26 * h, p[1] - 0.34 * h], [p[0] + 0.1 * h, p[1] + 0.32 * h]], c);
        cv.circle(x, y, 0.2 * h, c);
    } else if (k === 'power') {     // a bolt
        cv.fillPolys([[[0.22, -0.95], [-0.52, 0.12], [-0.06, 0.12], [-0.24, 0.95], [0.54, -0.2], [0.06, -0.2]].map((p) => [x + p[0] * h, y + p[1] * h])], c);
    } else if (k === 'side' || k === 'accel' || k === 'brake') {      // the ring of a g meter, its ball where the force pushes: aside, back (pulling away), forward (braking)
        cv.arc(x, y, 0.8 * h, 0.8 * h + w * 0.85, 0, 360, c);
        if (k === 'side') { L(-0.5, 0, 0.02, 0, w * 0.8); cv.circle(x + 0.36 * h, y, 0.23 * h, c); }
        else if (k === 'accel') { L(0, -0.5, 0, 0.02, w * 0.8); cv.circle(x, y + 0.36 * h, 0.23 * h, c); }
        else { L(0, 0.5, 0, -0.02, w * 0.8); cv.circle(x, y - 0.36 * h, 0.23 * h, c); L(-0.42, 0.52, 0.42, 0.52, w * 0.8); }
    } else if (k === 'revs') {      // a dial and its needle
        cv.arc(x, y + 0.12 * h, 0.74 * h, 0.74 * h + w, -118, 118, c, { round: true }); L(0, 0.12, 0.42, -0.36, w * 1.1); cv.circle(x, y + 0.12 * h, 0.17 * h, c);
    } else if (k === 'oil') {       // a drop
        const pts = []; for (let a = -125; a <= 125; a += 25) pts.push(polar(x, y + 0.3 * h, 0.56 * h, a + 180)); pts.push([x, y - 0.95 * h]);
        cv.fillPolys([pts], c);
    } else if (k === 'coolant') {   // a thermometer in the water
        L(0, -0.82, 0, 0.1, w * 1.5); cv.circle(x, y + 0.26 * h, 0.3 * h, c); L(0.3, -0.62, 0.62, -0.62, w * 0.85); L(0.3, -0.22, 0.62, -0.22, w * 0.85);
        L(-0.9, 0.84, -0.46, 0.72, w * 0.85); L(-0.46, 0.72, 0, 0.84, w * 0.85); L(0, 0.84, 0.46, 0.72, w * 0.85); L(0.46, 0.72, 0.9, 0.84, w * 0.85);
    } else if (k === 'gearbox') {   // the gate of a gear lever
        L(-0.66, -0.56, -0.66, 0.56); L(0, -0.56, 0, 0.56); L(0.66, -0.56, 0.66, 0); L(-0.66, 0, 0.66, 0);
        cv.circle(x - 0.66 * h, y - 0.68 * h, 0.2 * h, c); cv.circle(x, y - 0.68 * h, 0.2 * h, c); cv.circle(x + 0.66 * h, y - 0.68 * h, 0.2 * h, c); cv.circle(x - 0.66 * h, y + 0.68 * h, 0.2 * h, c); cv.circle(x, y + 0.68 * h, 0.2 * h, c);
    } else if (k === 'outside') {   // a snow crystal
        for (let a = 0; a < 180; a += 60) { const p = polar(x, y, 0.86 * h, a), q = polar(x, y, 0.86 * h, a + 180); cv.line(p[0], p[1], q[0], q[1], w * 0.9, c); }
    }
}
const toneCol = (r, P) => (r.tone === 'cold' ? P.cold : r.tone === 'warm' ? P.amber : r.tone === 'hot' ? P.red : P.text);

/* =====================================================================================================================
 * Arc: the first value in a dial in the middle (an orange needle, a graded trail with a hot tip, a ring of ticks that
 * lights behind the needle, a soft inner rim), the rest at its left and right on pieces of one outer ring, mirrored; an
 * odd one stands in the dial's opening. Barlow, the cluster's own face. By night no ticks, no rim, thin arcs, warm ivory.
 * ================================================================================================================== */
const A_D = { night: false, text: [255, 248, 234, 255], cap: [228, 224, 214, 255], unit: [216, 216, 212, 255], acc: [255, 120, 22, 255], hot: [255, 214, 150, 255], steel: [158, 174, 190, 255],
    amber: [255, 176, 10, 255], red: [255, 40, 22, 255], cold: [120, 200, 255, 255] };
const A_N = { night: true, text: [135, 121, 98, 255], cap: [134, 122, 101, 255], unit: [128, 118, 100, 255], acc: [196, 98, 26, 255], hot: [206, 140, 70, 255], steel: [74, 66, 54, 255],
    amber: [206, 130, 22, 255], red: [216, 56, 44, 255], cold: [110, 140, 150, 255] };
const A_SW = 132;
/** how far from the middle a line at height y may reach before the rim's fade begins */
function rimX(y) { const dy = (y - 171.5) / 171.5, q = (0.6724 - dy * dy * 0.45) / 0.88; return q > 0 ? Math.sqrt(q) * 400 : 0; }
function aDial(cv, f, r, cx, cy, RR, P, cue) {
    const acc = P.acc, day = !P.night, hasK = isNum(r.k), k = hasK ? clamp(r.k, 0, 1) : 0, ak = -A_SW + 2 * A_SW * k, flash = caught('arc', r, f);
    if (hasK) {
        if (day) {
            // the soft inner rim
            cv.arc(cx, cy, RR - 23, RR - 21.6, -A_SW, A_SW, al(cue || P.steel, cue ? 0.7 : 0.34));
            cv.arc(cx, cy, RR - 21.6, RR - 18.6, -A_SW, A_SW, al(cue || P.steel, 0.13));
            cv.arc(cx, cy, RR - 18.6, RR - 14.6, -A_SW, A_SW, al(cue || P.steel, 0.05));
            cv.arc(cx, cy, RR - 1, RR + 1, -A_SW, A_SW, al(P.steel, 0.45));
            // the ring of ticks: lit behind the needle, brightest just behind it
            for (let i = 0; i <= 60; i++) {
                const a = -A_SW + 2 * A_SW * i / 60, big = i % 10 === 0, mid = i % 5 === 0, p = polar(cx, cy, RR + 7, a), q = polar(cx, cy, RR + (big ? 16 : mid ? 13 : 11), a);
                let c;
                if (cue) c = al(cue, big ? 1 : 0.8);
                else if (a <= ak + 0.01) { const near = clamp(1 - (ak - a) / 70, 0, 1); c = al(mixc(P.text, P.hot, near * 0.6), 0.5 + 0.5 * near); }
                else c = al(P.steel, big ? 0.66 : 0.36);
                cv.line(p[0], p[1], q[0], q[1], big ? 2.4 : 1.5, c);
            }
        } else cv.arc(cx, cy, RR - 0.7, RR + 0.7, -A_SW, A_SW, al(P.steel, 0.8));
        if (cue) {     // the shift point: the whole ring is alight
            if (day) cv.arc(cx, cy, RR - 11, RR + 7, -A_SW, A_SW, al(cue, 0.2));
            cv.arc(cx, cy, RR - (day ? 5 : 2.6), RR + (day ? 4 : 2.6), -A_SW, A_SW, cue);
        } else if (k > 0.004) {
            // the trail behind the needle: a wide faint band, the graded line, a hot tip
            const tr = Math.min(ak + A_SW, 118);
            if (day) cv.arc(cx, cy, RR - 13, RR + 6, ak - tr, ak, acc, { ramp: [al(acc, 0), al(acc, 0.05), al(acc, 0.14), al(acc, 0.3)] });
            cv.arc(cx, cy, RR - (day ? 5 : 3), RR + (day ? 4 : 2), ak - tr, ak, acc, { ramp: [al(acc, 0), al(acc, 0.12), al(acc, 0.34), al(acc, 0.66), al(acc, 1)] });
            if (day) cv.arc(cx, cy, RR - 5, RR + 4, ak - Math.min(tr, 13), ak, P.hot, { ramp: [al(P.hot, 0), al(P.hot, 0.95)] });
            cv.arc(cx, cy, RR - 1.3, RR + 1.3, -A_SW, ak, day ? al(P.text, 0.92) : al(P.cap, 0.75));
        }
        // the highest of the drive: a mark across the ring
        if (isNum(r.pk) && r.pk > k + 0.015) {
            const a = -A_SW + 2 * A_SW * clamp(r.pk, 0, 1), p = polar(cx, cy, RR - 8, a), q = polar(cx, cy, RR + (day ? 13 : 8), a);
            if (flash > 0) cv.line(p[0], p[1], q[0], q[1], 9, al(P.acc, 0.5 * flash));
            cv.line(p[0], p[1], q[0], q[1], day ? 3 : 2.2, flash > 0 ? mixc(P.text, P.hot, flash) : P.text);
        }
        // the needle
        const p = polar(cx, cy, RR - (day ? 21 : 11), ak), q = polar(cx, cy, RR + (day ? 18 : 7), ak), nc = cue ? P.text : acc;
        if (day) cv.line(p[0], p[1], q[0], q[1], 12, al(cue || acc, 0.24));
        cv.line(p[0], p[1], q[0], q[1], day ? 5 : 3.2, nc);
        if (day && !cue) { const m = polar(cx, cy, RR - 2, ak); cv.line(m[0], m[1], q[0], q[1], 2.2, al(P.hot, 0.95)); }
    }
    // inside: name, number, unit and highest
    const sm = !!f.small, inW = 2 * (RR - 30), name = capOf(r.label), ns = sm ? 30 : 24, nw0 = TW(cv, name, ns, 'arcLab', 1.6), ic = day && !sm && iconOf(r) && nw0 + 30 <= inW - 34 ? 30 : 0, nz = fitT(cv, name, ns, 22, inW - 34 - ic, 'arcLab', 1.6), nw = TW(cv, name, nz, 'arcLab', 1.6);
    const x0 = cx - (nw + ic) / 2;
    if (ic) icon(cv, r, x0 + 11, cy - (RR > 115 ? 65 : 60), 23, P.acc);
    T(cv, name, x0 + ic, cy - (RR > 115 ? 57 : 52), nz, P.cap, 'arcLab', 'left', 1.6);
    const v = String(r.value), z = fitN(cv, v, RR > 115 ? 108 : 98, 44, inW, 'arcNum');
    N(cv, v, cx - 3, cy + 32 - (100 - z) * 0.3, z, toneCol(r, P), 'arcNum', 'center');
    const ms = r.max != null ? String(r.max) : null, us = sm ? 29 : 25, hs = sm ? 31 : 27, uw = r.unit ? TW(cv, r.unit, us, 'arcLab', 1) : 0, mw = ms ? highestW(cv, ms, hs, 'arcNum') : 0, all = uw + mw + (uw && mw ? 14 : 0);
    if (r.unit) T(cv, r.unit, cx - all / 2, cy + (RR > 115 ? 70 : 65), us, P.unit, 'arcLab', 'left', 1);
    if (ms) highest(cv, ms, cx + all / 2, cy + (RR > 115 ? 70 : 65), hs, flash > 0 ? mixc(P.cap, P.acc, flash) : P.cap, P.acc, 'arcNum', 'right');
    // in the ring's opening, for a moment: the name of the set
    if (f.setName) { const tight = RR < 115, sp = tight ? 1.4 : 2.4, s = capOf(f.setName), sz = fitT(cv, s, tight ? 22 : 24, 22, tight ? 152 : 230, 'arcLab', sp); T(cv, s, cx, cy + RR - (tight ? 9 : 6), sz, P.night ? P.hot : P.acc, 'arcLab', 'center', sp); }
}
/** a value beside the dial: its piece of the outer ring, then name over number, the highest and the unit beside the number */
function aSide(cv, f, r, side, yc, cx, cy, RR, z, P, cue) {
    if (r.sign) { signAt(cv, cx + side * (RR + 104), yc, 34, r.sign, P); return; }
    const day = !P.night, acc = cue || P.acc, Ro = RR + 31, flash = caught('arc', r, f), dy = yc - cy, ac = 90 + Math.asin(clamp(dy / Ro, -1, 1)) / RAD, da = 14.5;
    if (isNum(r.k)) {
        const k = clamp(r.k, 0, 1), span = 2 * da, t = day ? 3.4 : 1.8, lit = Math.max(1.5, span * k);
        // on the right the scale fills upwards from ac + da; the left is its mirror
        const A = (u0, u1) => (side > 0 ? [ac + da - u1, ac + da - u0] : [-(ac + da) + u0, -(ac + da) + u1]);
        const rest = A(0, span), on = A(0, lit);
        cv.arc(cx, cy, Ro - (day ? 0.9 : 0.6), Ro + (day ? 0.9 : 0.6), rest[0], rest[1], cue ? al(cue, 0.7) : al(P.steel, day ? 0.55 : 0.85));
        if (day) cv.arc(cx, cy, Ro - t - 4, Ro + t + 3, on[0], on[1], al(acc, 0.16));
        cv.arc(cx, cy, Ro - t, Ro + t, on[0], on[1], acc, { ramp: side > 0 ? [acc, al(acc, 0.7), al(acc, 0.3)] : [al(acc, 0.3), al(acc, 0.7), acc] });
        const ah = side > 0 ? ac + da - lit : -(ac + da) + lit, p = polar(cx, cy, Ro - (day ? 6 : 4), ah), q = polar(cx, cy, Ro + (day ? 6 : 4), ah);
        cv.line(p[0], p[1], q[0], q[1], day ? 3.4 : 2.4, cue ? P.text : day ? P.text : P.hot);
        if (isNum(r.pk) && r.pk > k + 0.05) {
            const u = span * clamp(r.pk, 0, 1), a = side > 0 ? ac + da - u : -(ac + da) + u, p2 = polar(cx, cy, Ro - 10, a), q2 = polar(cx, cy, Ro - 4, a);
            cv.line(p2[0], p2[1], q2[0], q2[1], day ? 3 : 2.2, flash > 0 ? P.hot : day ? al(P.text, 0.9) : P.cap);
        }
    }
    const Rt = Ro + 16, xiN = Math.sqrt(Math.max(0, Rt * Rt - (dy - 30) * (dy - 30))), xiV = Math.sqrt(Math.max(0, Rt * Rt - (dy + 10) * (dy + 10)));
    const wN = rimX(yc - 42) - xiN, wV = clamp(rimX(yc + 4) - xiV - 8, 120, 196);
    // name line
    const name = capOf(r.label);
    const sm = !!f.small, ns = sm ? 30 : 23, hs = sm ? 32 : 26;
    let ic = day && !sm && iconOf(r) ? 28 : 0;
    if (ic && TW(cv, name, ns, 'arcLab', 1.4) + ic > wN) ic = 0;
    const nz = fitT(cv, name, ns, 21, wN - ic, 'arcLab', 1.4), nw = TW(cv, name, nz, 'arcLab', 1.4), nb = yc - 27;
    const nx = side > 0 ? cx + xiN : cx - xiN - nw - ic;
    if (ic) icon(cv, r, nx + 11, nb - 8, 21, P.acc);
    T(cv, name, nx + ic, nb, nz, P.cap, 'arcLab', 'left', 1.4);
    // number, with the highest over the unit beside it
    const v = String(r.value), ms = r.max != null ? String(r.max) : null, vb = yc + 25;
    let unit = r.unit && day && !sm ? r.unit : null, uw = unit ? TW(cv, unit, 24, 'arcLab', 0.6) : 0;
    const mw = ms ? highestW(cv, ms, hs, 'arcNum') : 0;
    let sw = Math.max(uw, mw);
    if (unit && NW(cv, v, z - 8, 'arcNum') + 9 + sw > wV && mw < uw) { unit = null; uw = 0; sw = mw; }
    const vz = fitN(cv, v, z, 38, wV - (sw ? sw + 9 : 0), 'arcNum'), vw = NW(cv, v, vz, 'arcNum'), all = vw + (sw ? sw + 9 : 0);
    const vx = side > 0 ? cx + xiV : cx - xiV - all;
    N(cv, v, vx - 2, vb, vz, toneCol(r, P), 'arcNum');
    if (ms) highest(cv, ms, vx + vw + 9, unit ? vb - 23 : vb, hs, flash > 0 ? mixc(P.cap, P.acc, flash) : P.cap, P.acc, 'arcNum', 'left');
    if (unit) T(cv, unit, vx + vw + 9, vb, 24, P.unit, 'arcLab', 'left', 0.6);
}
/** the odd value, in the dial's opening: one line, a slim scale under it */
function aFoot(cv, f, r, cx, yb, P, cue) {
    if (r.sign) { signAt(cv, cx, yb - 11, 25, r.sign, P); return; }
    const day = !P.night, acc = cue || P.acc, sm = !!f.small, ns = sm ? 29 : 23, hs = sm ? 31 : 26, flash = caught('arc', r, f), z = f.noted || f.setName ? 38 : sm ? 52 : 46, v = String(r.value), ms = r.max != null ? String(r.max) : null, name = capOf(r.label);
    const ic = day && !sm && iconOf(r) ? 28 : 0, nz = fitT(cv, name, ns, 21, 150, 'arcLab', 1.4), nw = TW(cv, name, nz, 'arcLab', 1.4), unit = r.unit && day && !sm && !f.noted && !f.setName ? r.unit : null, uw = unit ? TW(cv, unit, 24, 'arcLab', 0.6) : 0, mw = ms ? highestW(cv, ms, hs, 'arcNum') : 0, sw = Math.max(uw, mw);
    const vz = fitN(cv, v, z, 36, 150, 'arcNum'), vw = NW(cv, v, vz, 'arcNum'), all = ic + nw + 16 + vw + (sw ? sw + 9 : 0), x0 = cx - all / 2;
    if (ic) icon(cv, r, x0 + 11, yb - 9, 21, P.acc);
    T(cv, name, x0 + ic, yb, nz, P.cap, 'arcLab', 'left', 1.4);
    const vx = x0 + ic + nw + 16;
    N(cv, v, vx - 2, yb, vz, toneCol(r, P), 'arcNum');
    if (ms) highest(cv, ms, vx + vw + 9, unit ? yb - 23 : yb, hs, flash > 0 ? mixc(P.cap, P.acc, flash) : P.cap, P.acc, 'arcNum', 'left');
    if (unit) T(cv, unit, vx + vw + 9, yb, 24, P.unit, 'arcLab', 'left', 0.6);
    if (isNum(r.k)) {
        const k = clamp(r.k, 0, 1), y = yb + 5, h = day ? 4 : 2.4, xe = x0 + all * k;
        cv.fillRect(x0, y + h / 2 - 0.7, all, 1.4, cue ? al(cue, 0.7) : al(P.steel, day ? 0.55 : 0.85));
        cv.rampRect(x0, y, Math.max(3, xe - x0), h, 0, [al(acc, 0.3), acc]);
        cv.fillRect(xe - 1.5, y - 2, 3, h + 4, day || cue ? P.text : P.hot);
        if (isNum(r.pk) && r.pk > k + 0.04) cv.fillRect(x0 + all * clamp(r.pk, 0, 1) - 1, y - 2, 2, h + 4, day ? al(P.text, 0.9) : P.cap);
    }
}
function arc(cv, f) {
    const P = f.night ? A_N : A_D, list = shown(f).slice(), n = list.length - 1, cue = cueOf(f, P);
    if (!list.length) return;
    const foot = n % 2 === 1, per = (n - (foot ? 1 : 0)) / 2, cx = 400, cy = foot ? 138 : 150, RR = foot ? 109 : 122;
    aDial(cv, f, list[0], cx, cy, RR, P, cue);
    // the sign at a side: words for a moment stand over the foot
    if (foot && list[n].sign) list.splice(n - 1, 2, list[n], list[n - 1]);
    const ys = per === 1 ? [cy] : [cy - 46, cy + 46], z = per === 1 ? (f.small ? 66 : 60) : 54;
    for (let i = 0; i < per * 2; i++) aSide(cv, f, list[i + 1], i % 2 ? 1 : -1, ys[Math.floor(i / 2)], cx, cy, RR, z, P, cue);
    if (foot) aFoot(cv, f, list[n], cx, 276, P, cue);
}

/* =====================================================================================================================
 * Horizon: one wide sweep of small lit segments that grow towards its top end, a bright head, a red end zone; the
 * first value large under its crest, the rest on a curve that closes the eye below. Exo 2 numbers. By night only the
 * lit segments, a muted teal, no units under the small values.
 * ================================================================================================================== */
const B_D = { night: false, text: [250, 253, 255, 255], row: [226, 238, 248, 255], cap: [214, 230, 244, 255], unit: [204, 224, 240, 255], acc: [50, 200, 255, 255], hot: [190, 240, 255, 255], ghost: [120, 180, 235, 70], end: [255, 70, 48, 150],
    amber: [255, 170, 8, 255], red: [255, 40, 22, 255], cold: [110, 200, 255, 255] };
const B_N = { night: true, text: [130, 122, 108, 255], row: [126, 119, 107, 255], cap: [130, 124, 112, 255], unit: [124, 120, 110, 255], acc: [62, 128, 140, 255], hot: [128, 160, 160, 255], ghost: null, rest: [58, 64, 62, 255], end: [112, 46, 38, 255],
    amber: [200, 124, 22, 255], red: [216, 56, 44, 255], cold: [96, 140, 156, 255] };
const B_R = 663, B_CY = 34 + 663, B_HALF = 29.7, B_N_SEG = 67, B_END = 60;
function bSweep(cv, f, r, P, cue) {
    if (!isNum(r.k)) return;
    const day = !P.night, acc = cue || P.acc, k = clamp(r.k, 0, 1), step = 2 * B_HALF / B_N_SEG, wseg = step * 0.6, lit = k * B_N_SEG, flash = caught('horizon', r, f), head = Math.max(0, Math.ceil(lit - 0.5) - 1);
    const seg = (i, r0, r1, c, grow) => { const a0 = -B_HALF + step * i + (step - wseg) / 2 - (grow || 0), a1 = a0 + wseg + 2 * (grow || 0); cv.quad([polar(400, B_CY, r1, a0), polar(400, B_CY, r1, a1), polar(400, B_CY, r0, a1), polar(400, B_CY, r0, a0)], c); };
    if (!day && cue) { /* the whole sweep is lit */ }
    else if (!day) { cv.arc(400, B_CY, B_R - 0.6, B_R + 0.6, -B_HALF + 2 * B_HALF * k, -B_HALF + step * B_END, P.rest); cv.arc(400, B_CY, B_R - 0.8, B_R + 0.8, -B_HALF + step * B_END, B_HALF, P.end); }
    else cv.arc(400, B_CY, B_R - 10.4, B_R - 9, -B_HALF, B_HALF, acc, { ramp: [al(acc, 0.1), al(acc, 0.6), al(cue || P.red, 0.8)] });      // the foot line the segments stand on
    for (let i = 0; i < B_N_SEG; i++) {
        const on = i + 0.5 <= lit, q = i / (B_N_SEG - 1), r0 = B_R - (day ? 6 : 3.4), r1 = B_R + (day ? 4 + 8 * q : 2.6 + 2.4 * q), end = i >= B_END;
        if (!on && !cue && !P.ghost) continue;
        let c;
        if (on) { const near = clamp(1 - (lit - i - 0.5) / 10, 0, 1); c = cue ? acc : mixc(end ? P.red : al(acc, 1), P.hot, near * (end ? 0.3 : 0.8)); c = al(c, day ? 0.6 + 0.4 * Math.max(near, q) : 0.8 + 0.2 * near); }
        else c = cue ? al(acc, day ? 0.62 : 0.6) : end ? P.end : P.ghost;      // the shift point lights the whole sweep
        seg(i, r0, r1, c);
        if (on && i === head && lit >= 1) {      // the head: brighter, taller, a short glow
            if (day) { seg(i, r0 - 9, r1 + 9, al(acc, 0.2), step * 0.9); seg(i, r0 - 5, r1 + 5, al(acc, 0.34), step * 0.3); }
            seg(i, r0 - (day ? 3 : 1.5), r1 + (day ? 4 : 2), day ? P.text : P.hot);
        }
    }
    if (isNum(r.pk) && r.pk > k + 0.012) {
        const a = -B_HALF + 2 * B_HALF * clamp(r.pk, 0, 1), p = polar(400, B_CY, B_R - (day ? 12 : 7), a), q = polar(400, B_CY, B_R + (day ? 20 : 9), a);
        if (flash > 0) cv.line(p[0], p[1], q[0], q[1], 10, al(P.acc, 0.5 * flash));
        cv.line(p[0], p[1], q[0], q[1], day ? 2.8 : 2, P.text);
    }
}
function bStrip(cv, x, y, w, r, P, cue) {      // a slim line of light under a value, the highest a notch on it
    const day = !P.night, acc = cue || P.acc, k = clamp(r.k, 0, 1), h = day ? 4.3 : 2.9, xe = x + Math.max(4, w * k);
    if (day) cv.fillRect(xe, y - h, x + w - xe, h, P.ghost); else cv.fillRect(xe, y - h / 2 - 0.7, x + w - xe, 1.4, cue ? al(cue, 0.6) : P.rest);
    cv.rampRect(x, y - h, xe - x, h, 0, [al(acc, 0.45), acc]);
    cv.fillRect(xe - 3, y - h - (day ? 2 : 1), 3, h + (day ? 4 : 2), day ? P.text : P.hot);
    if (isNum(r.pk) && r.pk > k + 0.04) cv.fillRect(x + w * clamp(r.pk, 0, 1) - 1.5, y - h - 3, 3, h + 3, day ? P.text : P.cap);
}
function bCell(cv, f, r, cx, yb, w, z, P, cue, bare) {
    if (r.sign) { signAt(cv, cx, yb - 48, 38, r.sign, P); return; }
    const day = !P.night, flash = caught('horizon', r, f), v = String(r.value), hasK = isNum(r.k), ms = r.max != null ? String(r.max) : null, sm = !!f.small, hs = sm ? 31 : 26;
    if (hasK) bStrip(cv, cx - w / 2 + 4, yb, w - 8, r, P, cue);
    // under the number: its unit and the highest
    let unit = r.unit && day && !sm ? r.unit : null, uw = unit ? TW(cv, unit, 24, 'horLab', 0.5) : 0;
    const mw = ms ? highestW(cv, ms, hs, 'horNum') : 0, lb = yb - (hasK ? 13 : 2);
    if (unit && ms && uw + 12 + mw > w) { unit = null; uw = 0; }
    const all = uw + mw + (uw && mw ? 12 : 0);
    if (unit) T(cv, unit, cx - all / 2, lb, 24, P.unit, 'horLab', 'left', 0.5);
    if (ms) highest(cv, ms, cx + all / 2, lb, hs, flash > 0 ? mixc(P.cap, P.acc, flash) : P.cap, P.acc, 'horNum', 'right');
    const vz = fitN(cv, v, z, 36, w, 'horNum'), vw = NW(cv, v, vz, 'horNum'), nb = yb - (sm ? 43 : 40);
    N(cv, v, cx - vw / 2 - 2, nb, vz, toneCol(r, P) === P.text ? P.row : toneCol(r, P), 'horNum');
    // the words of the moment stand where the name is: the name goes under the number where there is room
    if (bare) { if (!ms) T(cv, capOf(r.label), cx, lb, 26, P.cap, 'horLab', 'center', 1); return; }
    const name = capOf(r.label), ic = day && !sm && iconOf(r) ? 25 : 0;
    let nz = sm ? 29 : 23, icn = ic;
    if (TW(cv, name, nz, 'horLab', 1.4) + icn > w) icn = 0;
    nz = fitT(cv, name, nz, 21, w - icn, 'horLab', 1.4);
    const nw = TW(cv, name, nz, 'horLab', 1.4), ny = nb - z * 0.72 - 7, nx = cx - (nw + icn) / 2;
    if (icn) icon(cv, r, nx + 9, ny - 8, 19, P.acc);
    T(cv, name, nx + icn, ny, nz, P.cap, 'horLab', 'left', 1.4);
}
function horizon(cv, f) {
    const P = f.night ? B_N : B_D, list = shown(f), n = list.length - 1, cue = cueOf(f, P), day = !P.night;
    if (!list.length) return;
    const h = list[0], flash = caught('horizon', h, f);
    bSweep(cv, f, h, P, cue);
    // the hero: [icon over name] number [highest over unit]
    const v = String(h.value), base = n ? 146 : 180, z = fitN(cv, v, 124, 60, 290, 'horNum'), vw = NW(cv, v, z, 'horNum'), xl = 400 - vw / 2 - 20, xr = 400 + vw / 2 + 8;
    N(cv, v, 400 - vw / 2 - 4, base, z, toneCol(h, P), 'horNum');
    const sm = !!f.small, name = capOf(h.label), nz = fitT(cv, name, sm ? 32 : 26, 21, xl - 84, 'horLab', 2);
    T(cv, name, xl, base, nz, P.cap, 'horLab', 'right', 2);
    if (day) icon(cv, h, xl - 17, base - 46, 32, P.acc);
    if (h.unit) T(cv, h.unit, xr, base, sm ? 35 : 31, P.unit, 'horLab', 'left', 0.6);
    if (h.max != null) highest(cv, String(h.max), xr + 2, base - (h.unit ? (sm ? 38 : 35) : 0), sm ? 33 : 28, flash > 0 ? mixc(P.cap, P.acc, flash) : P.cap, P.acc, 'horNum', 'left');
    if (f.setName) { const s = capOf(f.setName), sz = fitT(cv, s, 24, 22, 300, 'horLab', 3); T(cv, s, 400, 170, sz, P.night ? P.hot : P.acc, 'horLab', 'center', 3); }
    if (!n) return;
    const gap = n >= 5 ? 126 : n === 4 ? 152 : n === 3 ? 196 : 250, w = Math.min(gap - 10, 180), z2 = 54;
    for (let i = 0; i < n; i++) { const dx = (i - (n - 1) / 2) * gap, q = dx / 262; bCell(cv, f, list[i + 1], 400 + dx, 284 - 20 * q * q, w, z2, P, cue, sm && (!!f.setName || !!f.noted) && Math.abs(dx) < 1); }
}

/* =====================================================================================================================
 * Frame: one leaning frame line that links every value: up the side, across the cut corner, over the first value, a
 * step down over the second, and a shelf from which the rest hang. The line is the scale of each value under or over it:
 * lit as far as the value, a red tipped pointer, a mark at the highest. Saira, wide and slanted. By night a thin warm
 * line, no rule marks, no units under the small values.
 * ================================================================================================================== */
const C_D = { night: false, text: [255, 246, 228, 255], cap: [236, 222, 196, 255], unit: [228, 214, 190, 255], acc: [236, 192, 128, 255], hot: [255, 232, 190, 255], tip: [255, 52, 34, 255],
    amber: [255, 170, 8, 255], red: [255, 40, 22, 255], cold: [130, 204, 255, 255] };
const C_N = { night: true, text: [136, 122, 99, 255], cap: [134, 121, 98, 255], unit: [126, 116, 98, 255], acc: [128, 102, 66, 255], hot: [170, 146, 108, 255], tip: [178, 150, 108, 255],
    amber: [200, 124, 22, 255], red: [216, 56, 44, 255], cold: [104, 140, 156, 255] };
const C_TAN = 0.19, C_TOP = 24, C_TOP2 = 52, C_SH = 170, C_X0 = 98, C_X1 = 700;
/** a value's scale on the frame line from x over w: lit as far as it stands, the pointer hanging from it, the highest a small mark standing on it */
function cScale(cv, x, y, w, r, P, cue, big, flash) {
    const day = !P.night, k = clamp(r.k, 0, 1), c = cue || P.acc, xe = x + w * k, t = day ? (big ? 3.2 : 2.6) : 1.7;
    if (day && big) for (let i = 0; i <= 40; i++) { const xi = x + w * i / 40, on = i / 40 <= k + 1e-6, bigT = i % 5 === 0, hh = bigT ? 10 : 5; cv.fillRect(xi - 0.8, y + 3, 1.6, hh, on ? al(cue || P.text, bigT ? 1 : 0.8) : al(P.acc, bigT ? 0.6 : 0.34)); }
    if (day) cv.rampRect(x, y - t - 3, Math.max(3, xe - x), 2 * t + 6, 0, [al(c, 0), al(c, 0.2)]);
    cv.rampRect(x, y - t, Math.max(3, xe - x), 2 * t, 0, [al(c, 0.5), c]);
    if (isNum(r.pk) && r.pk > k + 0.02) {
        const xp = x + w * clamp(r.pk, 0, 1), ts = big ? 9 : 7;
        if (flash > 0) cv.fillRect(xp - 4, y - ts - 6, 8, ts + 10, al(P.acc, 0.45 * flash));
        cv.triangle([[xp - ts * 0.62, y - ts - 4], [xp + ts * 0.62, y - ts - 4], [xp, y - 3.5]], flash > 0 ? P.hot : P.acc);
    }
    const ph = big ? 21 : 15, up = big ? 8 : 6, tw = day ? 2.3 : 1.7, sx = (yy) => xe + C_TAN * (y - yy);
    cv.quad([[sx(y - up) - tw, y - up], [sx(y - up) + tw, y - up], [sx(y + ph) + tw, y + ph], [sx(y + ph) - tw, y + ph]], day ? P.text : P.cap);
    cv.quad([[sx(y + ph * 0.5) - tw, y + ph * 0.5], [sx(y + ph * 0.5) + tw, y + ph * 0.5], [sx(y + ph) + tw, y + ph], [sx(y + ph) - tw, y + ph]], cue || P.tip);
}
function cName(cv, r, x, y, w, z, P, big) {
    const day = !P.night && z < 29, name = capOf(r.label);
    let ic = day && iconOf(r) ? (big ? 34 : 27) : 0;
    if (ic && TW(cv, name, z, 'frmLab', 1.6) + ic > w) ic = 0;
    const nz = fitT(cv, name, z, 21, w - ic, 'frmLab', 1.6);
    if (ic) icon(cv, r, x + (big ? 12 : 10), y - (big ? 9 : 8), big ? 26 : 21, P.acc);
    T(cv, name, x + ic, y, nz, P.cap, 'frmLab', 'left', 1.6);
}
/** number with its unit beside it and the highest over the unit */
function cValue(cv, f, r, x, y, w, z, P, uz, mz) {
    const flash = caught('frame', r, f), v = String(r.value), ms = r.max != null ? String(r.max) : null, unit = r.unit || null, uw = unit ? TW(cv, unit, uz, 'frmLab', 0.6) : 0, mw = ms ? highestW(cv, ms, mz, 'frmNum') : 0, sw = Math.max(uw, mw);
    const vz = fitN(cv, v, z, 40, w - (sw ? sw + 10 : 0), 'frmNum'), vw = NW(cv, v, vz, 'frmNum');
    N(cv, v, x - 2, y, vz, toneCol(r, P), 'frmNum');
    if (unit) T(cv, unit, x + vw + 9, y, uz, P.unit, 'frmLab', 'left', 0.6);
    if (ms) highest(cv, ms, x + vw + 9, unit ? y - uz * 0.72 - 9 : y, mz, flash > 0 ? mixc(P.cap, P.hot, flash) : P.cap, P.acc, 'frmNum', 'left');
}
function frame(cv, f) {
    const P = f.night ? C_N : C_D, list = shown(f), m = list.length, cue = cueOf(f, P), day = !P.night, sm = !!f.small;
    if (!m) return;
    const col = cue || P.acc, lw = cue ? (day ? 4.4 : 2.6) : day ? 2.6 : 1.4, a0 = cue ? 1 : day ? 0.85 : 0.9, nb = Math.max(0, m - 2), cut = 20;
    const bot = nb ? C_SH : 160, sx = (yy) => C_X0 + C_TAN * (C_SH - yy), xt = sx(C_TOP) + cut * 1.15, xs = 452, xs2 = xs + (C_TOP2 - C_TOP), xe2 = m > 1 ? 692 : xs;
    const ln = (x0, y0, x1, y1) => { if (cue && day) cv.line(x0, y0, x1, y1, lw + 7, al(col, 0.2)); cv.line(x0, y0, x1, y1, lw, al(col, a0)); };
    // the frame: shelf, side, cut corner, top, the step down, the second top fading out
    if (nb) { ln(C_X1 - 90, C_SH, sx(C_SH), C_SH); cv.rampRect(C_X1 - 90, C_SH - lw / 2, 90, lw, 0, [al(col, a0), al(col, 0)]); }
    ln(sx(bot), bot, sx(C_TOP + cut), C_TOP + cut); ln(sx(C_TOP + cut), C_TOP + cut, xt, C_TOP); ln(xt, C_TOP, xs, C_TOP);
    if (m > 1) { ln(xs, C_TOP, xs2, C_TOP2); ln(xs2, C_TOP2, xe2 - 70, C_TOP2); cv.rampRect(xe2 - 70, C_TOP2 - lw / 2, 70, lw, 0, [al(col, a0), al(col, 0)]); }
    else cv.rampRect(xs, C_TOP - lw / 2, 60, lw, 0, [al(col, a0), al(col, 0)]);
    const th = day ? 6 : 3;      // the tab of colour in the cut corner
    cv.quad([[xt + 4, C_TOP + 5], [xt + 40, C_TOP + 5], [xt + 40 - C_TAN * th - th * 0.6, C_TOP + 5 + th], [xt + 4 - C_TAN * th, C_TOP + 5 + th]], cue || (day ? P.acc : al(P.acc, 0.9)));
    // the first value under the top line
    const h = list[0], hx = (yy) => sx(yy) + 16;
    if (isNum(h.k)) cScale(cv, xt + 52, C_TOP, xs - 14 - (xt + 52), h, P, cue, true, caught('frame', h, f));
    cName(cv, h, hx(68), 68, 250, sm ? 32 : 26, P, true);
    cValue(cv, f, h, hx(bot - 22), bot - 22, xs - 6 - hx(bot - 22), 92, P, sm ? 34 : 30, sm ? 33 : 28);
    if (m > 1) {      // the second under the step
        const s = list[1], x2 = xs2 + 10, w2 = xe2 - 12 - x2;
        if (isNum(s.k)) cScale(cv, x2, C_TOP2, w2 - 8, s, P, cue, false, caught('frame', s, f));
        if (!s.sign) cName(cv, s, x2, C_TOP2 + (sm ? 42 : 38), w2, sm ? 29 : 23, P, false);
        if (s.sign) signAt(cv, x2 + 70, 100, 40, s.sign, P);
        else cValue(cv, f, sm ? Object.assign({}, s, { unit: null }) : s, x2, bot - 22, w2, 62, P, sm ? 30 : day ? 25 : 24, sm ? 31 : 26);
    }
    // the rest hang from the shelf
    if (nb) {
        const gapc = 16, w = Math.min(250, (C_X1 - C_X0 - 8 - gapc * (nb - 1)) / nb), z = nb >= 4 ? 54 : nb === 3 ? 58 : 62;
        for (let i = 0; i < nb; i++) {
            const r = list[i + 2], x = C_X0 + 8 + i * (w + gapc), flash = caught('frame', r, f), ms = r.max != null ? String(r.max) : null;
            if (day && i > 0) cv.line(x - 8, C_SH, x - 8 - C_TAN * 20, C_SH + 20, cue ? 3 : 1.8, al(col, cue ? 1 : 0.7));
            if (r.sign) { signAt(cv, x + 48, C_SH + 66, 38, r.sign, P); continue; }
            if (isNum(r.k)) cScale(cv, x, C_SH, w - 14, r, P, cue, false, flash);
            cName(cv, r, x + 4, C_SH + (sm ? 38 : 34), w - 8, sm ? 29 : 23, P, false);
            const v = String(r.value), vz = fitN(cv, v, z, 36, w - 6, 'frmNum'), vy = C_SH + (sm ? 42 : 38) + z * 0.76, my = vy + (sm ? 31 : 30);
            N(cv, v, x, vy, vz, toneCol(r, P), 'frmNum');
            let unit = r.unit && day && !sm ? r.unit : null, uw = unit ? TW(cv, unit, 24, 'frmLab', 0.6) + 12 : 0;
            if (unit && ms && uw + highestW(cv, ms, 26, 'frmNum') > w - 6) { unit = null; uw = 0; }
            if (unit) T(cv, unit, x + 2, my, 24, P.unit, 'frmLab', 'left', 0.6);
            if (ms) highest(cv, ms, x + 2 + uw, my, sm ? 31 : 26, flash > 0 ? mixc(P.cap, P.hot, flash) : P.cap, P.acc, 'frmNum', 'left');
        }
    }
    if (f.setName) { const s = capOf(f.setName), sz = fitT(cv, s, 24, 20, 190, 'frmLab', 2); T(cv, s, 664, 40, sz, P.night ? P.hot : P.acc, 'frmLab', 'right', 2); }
}

/** Where the marks over a layout find room in these: the turn arrows and the blind spot's bars (arrow, bar: the height of
 * their middle; no tail where only the head fits), and one line of words (AUTO H, a warning of the road). */
const ROOM = {
    arc: { arrow: 252, bar: 252, tail: true, x: 400, y: 243, w: 320, align: 'center' },
    horizon: { arrow: 145, bar: 143, barH: 0.9, tail: true, x: 400, y: 171, w: 290, align: 'center' },
    frame: { arrow: 238, bar: 118, tail: false, x: 664, y: 42, w: 196, align: 'right' },
};
/** Whether there is anything to draw: with no value from the car the HUD shows Drive instead. */
const any = (f) => shown(f).length > 0;

module.exports = { arc: arc, horizon: horizon, frame: frame, any: any, ROOM: ROOM };
