// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * panel-draw.js - the instrument cluster's own picture (I96 and I276, D71): our theme, or the centre tile page between
 * the speedometer and the rev counter, drawn as three pictures for cluster-render's 'panel' target (iDrive 7, 1920 x 720).
 * panel.js sends them; this file only draws.
 *
 * BMW's own places stay free (I96 notes): the lamps along the top (730,0 460x128) and the bottom (560,652 960x68) are
 * BMW's and drawn over ours; the gear (1410,262 252x192) and the Check Control window (740,570 580x150) are cut out of
 * every layer (panel.js), so BMW's show through there. Nothing is drawn under the hood's corners.
 * Owner 2026-12-10 (D71): nothing very small on the cluster: text at least 24 px, lines at least 3 px.
 *
 *   REGIONS                         { left, centre, right }: { x, y, w, h } on the panel
 *   draw(name, cv, f)               one region's picture on a canvas of its size
 *   f = { look: 'theme' | 'tiles' | 'steel' | 'classic' | 'modern' (cluster-dials.js), face (its still picture; made on
 *         the spot when missing), speed, speedUnit, limit, rpm, max, redline, cold: null | { rpm }, oil, coolant,
 *         outside, tempUnit, accent: null | [r, g, b, a] (accentOf), mode, modeClass: 'sport' | 'comfort' | 'eco' | null, night: true by night, attack (attackOf), slam (gearSlam), tiles: [{ label, value, unit, warn, kind: 'arc' | 'bar' | 'num', k }], tyres }
 *         tyres: { p, target, unit, lowBy, temps: null | { FL, FR, RL, RR, unit } (shown in place of the pressures) }
 *         window: true while the phone's map is drawn under the centre (MAP, T784): the centre is clear there
 *         shape: 'behind' | 'edge' while the phone's map is drawn across the whole display (cluster-wide.js), regions of its own (regionsOf)
 *         music: null | { title, artist, elapsed, total, levels } (music.js): the equalizer of the dial looks }
 *   A value of null is not known: its row or tile is not drawn, never a made-up number.
 *
 * Its look (cluster-look.js) is the HUD's family: no glow behind the dials, one white, one accent, and by night (f.night)
 * far darker, no unlit marks between the numbers.
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */

const C = require('./cluster-look');
const DIALS = require('./cluster-dials');
const WIDE = require('./cluster-wide');
const I18n = (function () { try { return require('./kit/i18n'); } catch (e) { return require('../../kit/runtime/i18n'); } })();

const PANEL = { w: 1920, h: 720 };
const REGIONS = {
    left: { x: 80, y: 40, w: 624, h: 660 },        // the speedometer, its middle at 400,380
    centre: { x: 704, y: 112, w: 512, h: 456 },    // between them, over the Check Control window
    right: { x: 1216, y: 20, w: 650, h: 660 },     // the rev counter round BMW's gear, its middle at 1536,358
};
const CUTS = [
    { id: 1, x: 1410, y: 262, w: 252, h: 192 },    // BMW's gear
    { id: 2, x: 740, y: 570, w: 580, h: 150 },     // BMW's Check Control messages
    { id: 3, x: 1380, y: 660, w: 90, h: 60 },      // a G20's gear window low on the panel (viewmask.js, T228): covered, BMW
                                                   // brings its fallback gear box; ours is black there anyway
];
/**
 * The phone's map between the dials (T784): its place on the panel, the part of Maps on cluster's 1088 x 480 picture that
 * goes there (its middle, in the same shape, so nothing is stretched), and where its own turn card may be.
 */
const MAP = { at: { x: 704, y: 128, w: 512, h: 384 }, src: { x: 224, y: 0, w: 640, h: 480 }, card: { card_x: 960, card_top: 148, card_w: 400, card_bottom: 496 } };
/**
 * The same across the whole display (cluster-wide.js). layout: the picture Maps on cluster makes for that place
 * (cluster-map-layouts.json), which fills it whole; from an older one the middle strip of its usual picture is shown.
 */
const wide = (n) => ({ at: WIDE.PLACE, src: { x: 0, y: 90, w: 1088, h: 301 }, card: { card_x: 960, card_top: 204, card_w: 400, card_bottom: 496 }, layout: 'p96_hud/' + n });
const MAPS = { middle: MAP, behind: wide('behind'), edge: wide('edge') };
const regionsOf = (shape) => (WIDE.isShape(shape) ? { left: WIDE.SHAPES[shape].left, centre: WIDE.SHAPES[shape].centre, right: WIDE.SHAPES[shape].right } : REGIONS);
const MAP_FADE = 26, MAP_ROUND = 34;      // the map fades into the black round it, its corners round
const MIN_TEXT = C.MIN_TEXT, MIN_LINE = C.MIN_LINE, BLACK = C.BLACK;
const DAY = C.DAY, pal = C.of, al = C.al, T = C.text, TW = C.width, L = C.line, level = C.level, dimmed = C.dimmed;
const num = (x) => typeof x === 'number' && isFinite(x);
const PT = (cx, cy, r, a) => { const t = (a - 90) * Math.PI / 180; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; };

/**
 * The dial colour of our theme (T456, I404): the light of the sweeps, needles and bars. 'mode' follows the drive mode
 * (Sport red, Comfort silver, Eco Pro teal, else our blue); an unknown name is our blue. Warnings stay amber and red.
 */
const COLOURS = { ice: DAY.acc, amber: [255, 184, 77, 255], green: [92, 224, 140, 255], white: [236, 240, 246, 255] };
function accentOf(name, cls) {
    if (name === 'mode') return modeColour(cls);
    return COLOURS[name] || DAY.acc;
}

/* ---------- the speedometer: a rail of ticks, one sweep of the accent to the speed, the speed in the gear's face ---------- */
function left(cv, f) {
    const P = pal(f), acc = f.accent ? dimmed(f.accent, P) : P.acc;
    const cx = 320, cy = 340, r = 292, a0 = -135, a1 = 135, mph = f.speedUnit === 'mph', max = mph ? 160 : 260;
    const step = mph ? 10 : 20, label = mph ? 20 : 40, v = num(f.speed) ? Math.max(0, f.speed) : null;
    const at = function (k) { return a0 + (a1 - a0) * Math.min(1, k / max); };
    cv.clear(BLACK);
    for (let k = 0; k <= max; k += step / 2) {
        const big = k % step === 0, on = v !== null && k <= v;
        if (!big && P.night) continue;
        L(cv, PT(cx, cy, r - (big ? 30 : 20), at(k)), PT(cx, cy, r - 8, at(k)), big ? 4 : 3, on ? P.text : P.faint);
        if (k % label === 0) { const t = PT(cx, cy, r - 62, at(k)); T(cv, k, t[0], t[1] + 9, 26, on ? P.text : P.cap, 'num', 'center'); }
    }
    if (!P.night) cv.arc(cx, cy, r + 5, r + 8, a0, a1, P.faint);
    if (v !== null) {
        const av = at(v);
        if (av > a0 + 0.5) {
            if (P.night) cv.arc(cx, cy, r + 4, r + 9, a0, av, acc);
            // the ramp over its first 70 degrees, the same at every speed: only the tip's cells are sent again (panel.js)
            else cv.arc(cx, cy, r + 1, r + 13, a0, av, acc, { ramp: [al(acc, 0.1), acc], rampFrom: a0, rampTo: a0 + 70 });
        }
        L(cv, PT(cx, cy, r - 42, av), PT(cx, cy, r + 18, av), P.night ? 3 : 5, P.text);
        T(cv, Math.round(v), cx, cy + 43, 180, P.text, 'gear_barlow', 'center');
    } else cv.roundRect(cx - 34, cy - 6, 68, 8, 3, P.cap);
    T(cv, String(I18n.lit(mph ? 'mph' : 'km/h')).toUpperCase(), cx, cy + 94, 26, P.cap, P.night ? 'label' : 'bold', 'center', 2);
    if (f.limit && num(f.limit.value)) {
        const ly = cy + 176;
        cv.arc(cx, ly, P.night ? 31 : 28, 36, 0, 360, P.red);
        T(cv, f.limit.value, cx, ly + 11, 31, P.text, 'bold', 'center');
    }
}

/* ---------- the rev counter round BMW's gear: lamps that grow with the revs; cold oil's limit amber ---------- */
function right(cv, f) {
    const P = pal(f), acc = f.accent ? dimmed(f.accent, P) : P.acc;
    const cx = 320, cy = 338, r = 284, a0 = -135, a1 = 135, max = num(f.max) && f.max > 0 ? f.max : 7000, n = 70;
    const red = num(f.redline) ? f.redline : max, cold = f.cold && num(f.cold.rpm) ? f.cold.rpm : null, rpm = num(f.rpm) ? f.rpm : 0;
    const at = function (k) { return a0 + (a1 - a0) * Math.min(1, k / max); };
    cv.clear(BLACK);
    for (let i = 0; i < n; i++) {
        const k0 = i / n * max, k1 = (i + 0.74) / n * max, q = Math.min(1, k0 / red), g = P.night ? 0.5 : 1;
        let c = P.faint;
        if (k0 < rpm) c = k0 >= red ? P.red : cold !== null && k0 >= cold ? P.amber : acc;
        else if (k0 >= red) c = al(P.red, P.night ? 0.5 : 0.6);
        else if (cold !== null && k0 >= cold) c = al(P.amber, 0.3);
        cv.arc(cx, cy, r + 3 - (7 + 6 * q) * g, r + 3 + (7 + 6 * q) * g, at(k0), at(k1), c);
    }
    // the leading edge
    if (rpm > 50 && !P.night) L(cv, PT(cx, cy, r - 14, at(rpm)), PT(cx, cy, r + 20, at(rpm)), 4, P.text);
    for (let k = 0; k <= max; k += 1000) {
        const t = PT(cx, cy, r - 40, at(k));
        T(cv, k / 1000, t[0], t[1] + 9, 26, k >= red ? P.red : k < rpm ? P.text : P.cap, 'num', 'center');
    }
    if (cold !== null) {
        const a = at(cold), m0 = PT(cx, cy, r + 22, a), m1 = PT(cx, cy, r + 44, a - 2.6), m2 = PT(cx, cy, r + 44, a + 2.6);
        cv.convex([m0, m1, m2], P.amber);
    }
    T(cv, 'x1000 rpm', cx, cy + 126, 24, P.cap, 'label', 'center', 1);
    // a gear change between numbered gears: one bright ring for its moment; by night a thin calm one
    if (f.slam) { if (P.night) cv.arc(cx, cy, r + 22, r + 26, a0, a1, al(P.text, 0.7)); else cv.arc(cx, cy, r - 18, r + 24, a0, a1, al(P.text, 0.55)); }
    if (f.attack) {
        cv.arc(cx, cy, r - 66, r - (P.night ? 62 : 58), a0, a1, P.red);
        let s = 64;                  // smaller for a longer word, clear of the scale's 0 and 7
        while (s > 34 && TW(cv, 'SHIFT', s, 'bold', 2) > 290) s -= 2;
        T(cv, 'SHIFT', cx, cy + 210, s, P.red, 'bold', 'center', 2);
    }
}

/**
 * The red-line attack with hysteresis (T317, I241): on at 98 % of the red line, off again only under 93 %, so it never
 * flickers on a revs value that wavers at the edge. An unknown rpm or red line ends it.
 */
function attackOf(was, rpm, red) {
    if (!num(rpm) || !num(red) || red <= 0) return false;
    return was ? rpm >= red * 0.93 : rpm >= red * 0.98;
}

/**
 * The gear slam (T317, I241): one 230 ms flash of the rev counter's ring on a change between two numbered gears only.
 * A letter (P, R, N, or none) between them resets it, so P to 1 or R to 1 never flashes. st = { gear, until }, kept by the caller.
 */
const SLAM_MS = 230;
function gearSlam(st, gear, t) {
    const g = typeof gear === 'number' && gear > 0 && gear <= 10 ? gear : null;
    if (g !== null && st.gear !== null && st.gear !== undefined && g !== st.gear) st.until = t + SLAM_MS;
    st.gear = g;
    return num(st.until) && t < st.until;
}

/** The drive mode's colour (T281, I212; T317, I241): sport red, comfort silver, eco and electric teal, else our blue. */
function modeColour(cls, P) {
    const c = cls === 'sport' ? DAY.red : cls === 'comfort' ? [200, 206, 214, 255] : cls === 'eco' ? [64, 210, 190, 255] : DAY.acc;
    return P && P.night ? (cls === 'sport' ? P.red : dimmed(c, P)) : c;
}

/* ---------- the centre: our theme's temperatures, the tile page, or the window for the phone's map ---------- */
function centreTheme(cv, f, P) {
    const acc = f.accent ? dimmed(f.accent, P) : P.acc, x = 38, w = 436, rows = [];
    if (num(f.oil)) rows.push(['Oil', f.oil, f.cold ? 'warming up' : '', f.cold ? P.amber : acc, Math.max(0.04, Math.min(1, (f.oil - 20) / 110))]);
    if (num(f.coolant)) rows.push(['Coolant', f.coolant, '', acc, Math.max(0.04, Math.min(1, (f.coolant - 20) / 100))]);
    if (f.mode) T(cv, String(I18n.lit(f.mode)).toUpperCase(), 256, 66, 26, modeColour(f.modeClass, P), P.night ? 'label' : 'bold', 'center', 3);
    rows.forEach(function (q, i) {
        const y = 146 + i * 104, warm = !!q[2];
        T(cv, q[0], x, y, 26, P.cap);
        if (q[2]) T(cv, q[2], x + 150, y, 24, P.amber);
        const u = f.tempUnit || '°C', uw = TW(cv, u, 24);
        if (!P.night) T(cv, u, x + w, y, 24, P.cap, 'label', 'right');
        T(cv, Math.round(q[1]), x + w - uw - 8, y + 2, 50, warm ? P.amber : P.text, 'bold', 'right');
        level(cv, x, y + 20, w, q[4], q[3], P);
    });
    if (num(f.outside)) {
        T(cv, 'Outside', 256 - 8, 404, 26, P.cap, 'label', 'right');
        T(cv, Math.round(f.outside) + ' ' + (f.tempUnit || '°C'), 256 + 8, 404, 32, P.text, 'bold');
    }
}
function centreTiles(cv, f, P) {
    const acc = f.accent ? dimmed(f.accent, P) : P.acc, th = 128, g = 10, x0 = 0, y0 = 20;
    const list = (f.tiles || []).filter(function (q) { return q && num(q.value); }).slice(0, 6);
    // four or fewer stand two and two, wider and larger
    const cols = list.length > 4 ? 3 : 2, tw = cols > 2 ? 164 : 251, z = cols > 2 ? 46 : 54;
    list.forEach(function (q, i) {
        const x = x0 + (i % cols) * (tw + g), y = y0 + Math.floor(i / cols) * (th + g), hc = q.warn ? P.red : q.warm ? P.amber : null, c = hc || acc;
        // no box: one line over the tile, amber when warm, red past the limit
        cv.fillRect(x + 12, y + 2, tw - 24, 3, hc || P.faint);
        { // the label smaller when it would run into the tile's ring (a longer language), never cut
            const room = tw - 14 - (q.kind === 'arc' && cols > 2 ? 54 : 6); let ls = MIN_TEXT;
            while (ls > 16 && TW(cv, q.label, ls) > room) ls -= 1;
            cv.text(String(q.label), x + 14, y + 38, ls, hc || P.cap, { literal: true, font: 'label' }); }
        const s = q.decimals ? q.value.toFixed(q.decimals) : String(Math.round(q.value)), sw = TW(cv, s, z, 'bold');
        T(cv, s, x + 14, y + 88, z, hc || P.text, 'bold');
        if (q.unit && !P.night) T(cv, q.unit, x + 20 + sw, y + 88, 24, P.cap);
        const k = num(q.k) ? Math.max(0, Math.min(1, q.k)) : null;
        if (q.kind === 'arc' && k !== null && cols > 2) { const ax = x + tw - 28, ay = y + 32, r0 = P.night ? 14 : 12; cv.arc(ax, ay, r0, 18, -135, 135, P.faint, { round: true }); if (k > 0.01) cv.arc(ax, ay, r0, 18, -135, -135 + 270 * k, c, { round: true }); }
        if ((q.kind === 'bar' || q.kind === 'arc' && cols < 3) && k !== null) level(cv, x + 14, y + 104, tw - 28, k, c, P);
        // the highest of this drive, small at the tile's foot (valuesets.js)
        if (q.max && !(q.warn && q.note)) { cv.triangle([[x + 14, y + 129], [x + 28, y + 129], [x + 21, y + 117]], c); T(cv, q.max, x + 36, y + 132, 24, P.cap, 'label'); }
        if (q.warn && q.note) T(cv, q.note, x + 14, y + 122, 24, P.amber);
    });
    const ty = f.tyres;
    if (!ty || !ty.p) return;
    const cx = 256, cy = 360, p = ty.p, W = ['FL', 'FR', 'RL', 'RR'];
    const low = function (w) { return num(p[w]) && ty.target && num(ty.target[w]) && p[w] < ty.target[w] - (num(ty.lowBy) ? ty.lowBy : 0.2); };
    if (!W.some(function (w) { return num(p[w]); })) return;
    cv.strokeRoundRect(cx - 82, cy - 30, 164, 60, 26, MIN_LINE, P.night ? P.cap : al(P.cap, 0.6));
    cv.strokeRoundRect(cx - 34, cy - 20, 62, 40, 12, MIN_LINE, P.faint);
    [['FL', -56, -36], ['FR', 56, -36], ['RL', -56, 36], ['RR', 56, 36]].forEach(function (w) { cv.roundRect(cx + w[1] - 16, cy + w[2] - 7, 32, 14, 6, low(w[0]) ? P.amber : P.night ? P.cap : al(P.cap, 0.6)); });
    const tt = ty.temps, showT = !!(tt && W.some(function (w) { return num(tt[w]); }));
    [['FL', -100, -14], ['FR', 100, -14], ['RL', -100, 54], ['RR', 100, 54]].forEach(function (w) {
        const v = showT ? tt[w[0]] : p[w[0]];
        if (!num(v)) return;
        const s = showT ? String(Math.round(v)) : v.toFixed(1), unit = showT ? tt.unit || '°C' : ty.unit || 'bar', c = !showT && low(w[0]) ? P.amber : P.text;
        if (w[1] < 0) { const uw = TW(cv, unit, 24); T(cv, unit, cx + w[1], cy + w[2], 24, P.cap, 'label', 'right'); T(cv, s, cx + w[1] - uw - 6, cy + w[2], 36, c, 'bold', 'right'); }
        else { const sw = TW(cv, s, 36, 'bold'); T(cv, s, cx + w[1], cy + w[2], 36, c, 'bold'); T(cv, unit, cx + w[1] + sw + 6, cy + w[2], 24, P.cap); }
    });
}
/** What stays under the map: a low tyre first, then what is past its limit, then the rest in its order; [label, value, colour]. */
function mapLine(f) {
    const out = [], ty = f.tyres;
    if (ty && ty.p && ty.target) {
        const low = ['FL', 'FR', 'RL', 'RR'].filter((w) => num(ty.p[w]) && num(ty.target[w]) && ty.p[w] < ty.target[w] - (num(ty.lowBy) ? ty.lowBy : 0.2)).sort((a, b) => ty.p[a] - ty.p[b])[0];
        if (low) out.push(['Tyre', ty.p[low].toFixed(1) + ' ' + (ty.unit || 'bar'), 1]);
    }
    if (f.look === 'tiles') {
        const have = (f.tiles || []).filter((q) => q && num(q.value));
        have.filter((q) => q.warn).concat(have.filter((q) => !q.warn && q.warm), have.filter((q) => !q.warn && !q.warm)).forEach((q) => out.push([q.label, (q.decimals ? q.value.toFixed(q.decimals) : String(Math.round(q.value))) + (q.unit ? ' ' + q.unit : ''), q.warn ? 2 : q.warm ? 1 : 0]));
    } else {
        const u = ' ' + (f.tempUnit || '°C');
        const heat = DIALS.HEAT.filter((q) => num(f[q.key])).map((q) => { const c = f.tempUnit === '°F' ? (f[q.key] - 32) / 1.8 : f[q.key]; return [q.name, Math.round(f[q.key]) + u, c >= q.limit ? 2 : c >= q.warm || (q.key === 'oil' && f.cold) ? 1 : 0]; });
        heat.filter((q) => q[2] > 1).concat(heat.filter((q) => q[2] < 2)).forEach((q) => out.push(q));
        if (num(f.outside)) out.push(['Outside', Math.round(f.outside) + u, 0]);
    }
    return out;
}
/** The centre with a clear window for the phone's map, faded into the black round it, and one line of values under it. */
let HOLE = null;
function hole(w, h) {
    if (HOLE) return HOLE;
    HOLE = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        // how far inside the rounded window this pixel is
        const dx = Math.min(x + 0.5, w - x - 0.5), dy = Math.min(y + 0.5, h - y - 0.5);
        const d = dx < MAP_ROUND && dy < MAP_ROUND ? MAP_ROUND - Math.sqrt((MAP_ROUND - dx) * (MAP_ROUND - dx) + (MAP_ROUND - dy) * (MAP_ROUND - dy)) : Math.min(dx, dy);
        const k = Math.max(0, Math.min(1, d / MAP_FADE));
        HOLE[y * w + x] = Math.round(255 * (1 - k * k * (3 - 2 * k)));
    }
    return HOLE;
}
function centreMap(cv, f, P) {
    const r = REGIONS.centre, m = MAP.at, x0 = m.x - r.x, y0 = m.y - r.y, a = hole(m.w, m.h);
    for (let y = 0; y < m.h; y++) for (let x = 0, i = ((y0 + y) * cv.w + x0) * 4 + 3, j = y * m.w; x < m.w; x++, i += 4, j++) cv.d[i] = a[j];
    const gap = 34, line = [];
    let used = 0;
    mapLine(f).forEach(function (q) {
        const lw = TW(cv, I18n.lit(q[0]), 24), w = lw + 10 + TW(cv, q[1], 30, 'bold');
        if (line.length < 3 && used + w + (line.length ? gap : 0) <= cv.w - 16) { used += w + (line.length ? gap : 0); line.push([q, lw, w]); }
    });
    let x = (cv.w - used) / 2;
    line.forEach(function (q) { T(cv, q[0][0], x, 440, 24, q[0][2] ? q[0][2] > 1 ? P.red : P.amber : P.cap); T(cv, q[0][1], x + q[1] + 10, 440, 30, q[0][2] ? q[0][2] > 1 ? P.red : P.amber : P.text, 'bold'); x += q[2] + gap; });
}
/** What the exhaust flap did after its wheel key (flapmark.js), over the middle for its 3 seconds. */
function flapCard(cv, w, P) {
    const c = w.bad ? P.amber : P.good, x = 76, y = 168, cw = cv.w - 2 * x;
    cv.fillRect(x, y, cw, 120, BLACK);
    cv.fillRect(x, y, 6, 120, c);
    T(cv, w.title, x + 24, y + 52, 32, c, 'bold');
    T(cv, w.sub, x + 24, y + 92, 24, P.text);
}

// F243 (T323): the cluster draws its own boxes and the warning strip low on the panel; nothing of ours goes below y 636
// (text ends by 650 that way too)
const FLOOR_Y = 636;
const LOOKS = ['theme', 'tiles'].concat(Object.keys(DIALS.LOOKS));
let faces = null;                        // tools and tests only: panel.js brings its own
const faceOf = (f) => { if (!faces) faces = new DIALS.Faces(REGIONS); return faces.now(f); };
function draw(name, cv, f) {
    const P = pal(f), dials = DIALS.isLook(f.look);
    if (WIDE.isShape(f.shape)) {
        // clear where the map is seen; its own regions end at the floor
        DIALS.draw(name, cv, Object.assign({}, f, { line: mapLine(f) }), f.face || faceOf(f), regionsOf(f.shape)[name]);
        if (name === 'centre' && f.flap) flapCard(cv, f.flap, P);
        return cv;
    }
    if (dials && !(name === 'centre' && f.window)) {
        DIALS.draw(name, cv, f, f.face || faceOf(f), REGIONS[name]);
        // over the small dials whole, never over half of one
        if (name === 'centre' && f.flap) { cv.roundRect(6, 112, cv.w - 12, 266, 18, BLACK); flapCard(cv, f.flap, P); }
    } else if (name === 'left') left(cv, f); else if (name === 'right') right(cv, f);
    else {
        cv.clear(BLACK);
        if (f.window) centreMap(cv, f, P); else if (f.look === 'tiles') centreTiles(cv, f, P); else centreTheme(cv, f, P);
        if (f.flap) flapCard(cv, f.flap, P);
    }
    const r = REGIONS[name] || REGIONS.centre, from = Math.max(0, FLOOR_Y - r.y);
    if (from < cv.h) cv.fillRect(0, from, cv.w, cv.h - from, BLACK);
    return cv;
}

module.exports = { draw, LOOKS, mapLine, MAP, MAPS, regionsOf, attackOf, gearSlam, modeColour, accentOf, COLOURS, REGIONS, CUTS, PANEL, MIN_TEXT, MIN_LINE, FLOOR_Y };
