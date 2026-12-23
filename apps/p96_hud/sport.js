// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The three sport layouts of the HUD, in hud-draw.js's design space (800 x 343) and with its frame f:
 *
 *   target(cv, f)  the gear large on the left, the revs run from it to the next gear's number over the shift point
 *   wings(cv, f)   two rev blades close in on the gear from both sides; when they touch it, shift
 *   tape(cv, f)    the rev scale slides under a fixed mark below the gear; amber and red come to the driver
 *
 * Read beside hud-draw.js's fields:
 *   night      the evening picture: the same places, warm greys, thinner shapes, no units (NIGHT below)
 *   pulse      0..1, the night's slow swell of the shift cue in place of the day's flash (pulseOf)
 *   sport      the values in their order of the picture (sportValues); one the car does not send is not in it and its
 *              place closes. Without it f.readouts
 *   program    'S' | 'M' | null: the gearbox's own programme, a small letter at the gear's shoulder; else f.letter
 * The own speed is drawn only when BMW's own row is not kept free (f.around).
 *
 * Light is added on the glass: black is clear, so there are no panels and no frames. Node 8: no optional chaining, no
 * object spread, no class fields.
 */

/*
 * The family's colours, one set for the day and one for the night.
 * DAY: full contrast against a bright road. Pure white says a value, a saturated ice blue is the one accent (the revs
 *   below the shift zone, the mode letter), amber is "shift soon / now", red is the limit; strokes at full weight.
 * NIGHT: made for a dark road, not the day picture turned down. Words and values a warm grey, the accent a muted teal
 *   with little blue in it, no unlit pieces at all, every lit shape about half as thick; amber and red are the only
 *   colours that may rise, and they swell (f.pulse) instead of flashing.
 *   What is read is never turned down below what the glass shows: on the owner's G20 values of (116, 110, 98) could be read
 *   and captions of (64, 62, 58) in the thin face could not be seen at all (2026-12-23). So the small words are a little
 *   lighter than the values and as bold as by day; the calm comes from the shapes (dim: lines and marks nobody reads).
 */
const DAY = {
    night: false, w: 1, val: 36, cz: 20, units: true,
    text: [255, 255, 255, 255], cap: [222, 230, 238, 255], dim: [222, 230, 238, 255], acc: [56, 202, 255, 255],
    amber: [255, 164, 8, 255], red: [255, 40, 22, 255],
    good: [96, 240, 150, 255], grey: [176, 190, 200, 255], ghost: [150, 190, 230, 50], ghostAmber: [255, 164, 8, 84], ghostRed: [255, 40, 22, 96],
};
const NIGHT = {
    night: true, w: 0.55, val: 36, cz: 20, units: false,
    text: [130, 123, 110, 255], cap: [142, 135, 122, 255], dim: [64, 62, 58, 255], acc: [66, 124, 132, 255],
    amber: [200, 124, 22, 255], red: [216, 56, 44, 255], good: [66, 140, 94, 255], grey: [112, 114, 114, 255],
    ghost: null, ghostAmber: null, ghostRed: null,
};
// a small HUD (f.small, iDrive 8 shows the picture about 350 px wide): larger values and captions, no units
const DAY_S = Object.assign({}, DAY, { val: 48, cz: 27, units: false }), NIGHT_S = Object.assign({}, NIGHT, { w: 0.75, val: 48, cz: 27 });
const paletteOf = (f) => (f.night ? (f.small ? NIGHT_S : NIGHT) : f.small ? DAY_S : DAY);
const isNum = (x) => typeof x === 'number' && isFinite(x);
const al = function (c, a) { return [c[0], c[1], c[2], Math.round(c[3] * a)]; };
const clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
const smooth = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
function T(cv, s, x, y, size, c, font, align, spacing) {
    return cv.text(String(s), x, y, size, c, { literal: true, font: font || 'label', align: align || 'left', spacing: spacing || 0 });
}
function TW(cv, s, size, font, spacing) { return cv.textWidth(String(s), size, { literal: true, font: font || 'label', spacing: spacing || 0 }); }

/** What the revs say now: where on the scale, how far into the shift cue, the colours of this moment. */
function state(f) {
    const P = paletteOf(f);
    const max = f.max || 8000, rpm = clamp(isNum(f.rpm) ? f.rpm : 0, 0, max), cue = f.cue || {};
    const redline = isNum(f.redline) ? f.redline : max, shift = isNum(f.shift) ? Math.min(f.shift, redline) : redline;
    const at = isNum(cue.at) ? cue.at : shift, from = isNum(cue.from) ? cue.from : at - 1500;
    const limit = !!cue.limiter || rpm >= redline, now = !limit && (!!cue.shift || rpm >= at);
    const flash = limit || now, hot = limit ? P.red : P.amber;
    // by day the cue's pieces go on and off; by night they swell between 45 % and full and never go dark
    const p = isNum(f.pulse) ? clamp(f.pulse, 0, 1) : f.blink !== false ? 1 : 0;
    const lvl = !flash ? 1 : P.night ? 0.45 + 0.55 * p : p >= 0.5 ? 1 : 0;
    const s = {
        P: P, max: max, rpm: rpm, redline: redline, shift: shift, from: from, at: at, limit: limit, now: now, flash: flash, lvl: lvl,
        k: at > from ? clamp((rpm - from) / (at - from), 0, 1) : 0,
        // the gear stays readable through a flash: it only changes colour
        gear: limit ? P.red : now ? P.amber : P.text,
        peak: isNum(f.peak) && f.peak > rpm + 80 ? Math.min(f.peak, max) : null,
    };
    /** The colour of the lit revs at r: the zone's, or the cue's while it flashes (null: dark half of a day flash). */
    s.zone = function (r) {
        if (flash) return lvl > 0 ? al(hot, lvl) : null;
        return r >= redline ? P.red : r >= from ? P.amber : P.acc;
    };
    s.hot = flash ? (lvl > 0 ? al(hot, lvl) : (limit ? P.ghostRed : P.ghostAmber)) : null;
    return s;
}

/**
 * A number whose digits never move: every digit in its own cell from the right (x is the right edge), a thin gap
 * between the thousands.
 */
function digits(cv, v, x, y, size, c, font) {
    const cw = TW(cv, '0', size, font), gap = cw * 0.28, s = String(v);
    let px = x;
    for (let i = s.length - 1, k = 0; i >= 0; i--, k++) {
        if (k === 3) px -= gap;
        T(cv, s[i], px - cw / 2, y, size, c, font, 'center');
        px -= cw;
    }
}
const rpmShown = function (f) { return Math.round((isNum(f.rpmDigits) ? f.rpmDigits : f.rpm || 0) / 10) * 10; };

/**
 * A readout: the number large with its unit small beside it, the label as a caption under it. align: where x is
 * ('left' | 'right' | 'center'). Labels of at most 7 letters. The sizes are the palette's (val, cz).
 */
/** A caption: in the bold face by day and by night, the thin one is lost on the glass; smaller where a longer
 *  language needs it, down to 13. */
function fitCap(cv, t, P, w, most) {
    let z = most || P.cz;
    while (z > 13 && TW(cv, t, z, 'bold', 1) > (w || 102)) z--;
    return z;
}
function caption(cv, t, x, y, c, align, P, w, most) {
    const font = 'bold', z = fitCap(cv, t, P, w, most);
    T(cv, t, x, y, z, c, font, align, 1);
}
const toneCol = (t, P) => (t === 'cold' ? P.acc : t === 'warm' || t === 'mid' ? P.amber : t === 'hot' || t === 'high' ? P.red : P.text);
function readout(cv, x, y, r, align, P, w, most) {
    const tone = toneCol(r.tone, P);
    // by night the unit goes and the number stands over its label
    const v = r.value == null ? '--' : String(r.value), vw = TW(cv, v, P.val, 'bold'), uw = r.unit && P.units ? TW(cv, r.unit, P.cz, 'bold') + 4 : 0, car = r.wheels ? 30 : 0;
    const x0 = (align === 'center' ? x - (vw + uw + car) / 2 : x) + car;
    if (car) wheels(cv, x0 - car, y - 31, r.wheels, P);
    T(cv, v, x0, y, P.val, tone, 'bold');
    if (r.unit && P.units) T(cv, r.unit, x0 + vw + 4, y, P.cz, P.cap, 'bold');
    caption(cv, String(r.label).toUpperCase(), x, y + P.cz + 5, P.cap, align, P, w, most);
}
/** The car from above, 22 x 34, the tyres off their pressure lit (lowtyre.js). */
function wheels(cv, x, y, w, P) {
    [['FL', 0, 2], ['FR', 16, 2], ['RL', 0, 20], ['RR', 16, 20]].forEach((q) => {
        cv.fillRect(x + q[1], y + q[2], 6, 12, w[q[0]] === 'high' ? P.red : w[q[0]] === 'mid' ? P.amber : P.cap);
    });
    cv.fillRect(x + 9.5, y + 2, 3, 30, P.cap);
}
/** The road's limit in a value's place: a ring and the number, both red over it. */
function sign(cv, x, y, l, P) {
    const r = 27, grey = l.inferred || l.limit === 255;
    cv.circle(x, y, r, grey ? P.cap : P.red); cv.circle(x, y, r - (P.night ? 3 : 5), [0, 0, 0, 255]);
    if (l.limit === 255) { cv.line(x - r * 0.55, y + r * 0.55, x + r * 0.55, y - r * 0.55, P.night ? 2.5 : 4, P.text); return; }
    const n = String(l.limit), z = n.length > 2 ? 24 : 30;
    T(cv, n, x, y + z * 0.36, z, l.over ? P.red : P.text, 'bold', 'center');
}

/**
 * The four places: the values first, a tyre off its pressure and a hybrid's charge before the last ones, the speed
 * limit sign at the end. What must be read (hot or cold, the cool down) stays when a place is taken, the forces go first.
 */
const RANK = { Torque: 1, Oil: 2, Pedal: 3, Side: 4, Water: 5, Gearbox: 6 };
function cells(f) {
    const all = (f.sport || f.readouts || []).filter((r) => r.value != null), last = [];
    if (f.hybrid && isNum(f.hybrid.soc)) last.push({ label: 'Charge', value: String(f.hybrid.soc), unit: '%', tone: f.hybrid.soc <= 10 ? 'warm' : null });
    if (f.tyre) last.push({ label: 'Tyre', value: f.tyre.value, unit: '', tone: f.tyre.tone, wheels: f.tyre.wheels });
    if (f.limit && f.limit.limit) last.push({ sign: f.limit });
    const rank = (r) => (r.tone ? 0 : RANK[r.label] || 9);
    const keep = all.slice().sort((p, q) => rank(p) - rank(q) || all.indexOf(p) - all.indexOf(q)).slice(0, 4 - last.length);
    return all.filter((r) => keep.indexOf(r) >= 0).concat(last);
}
/** One letter size for the captions of a row, the longest word's down to 18; a longer word goes smaller alone. ws: their room. */
const rowCap = (cv, rs, P, ws) => rs.reduce((z, r, i) => (r.sign ? z : Math.min(z, Math.max(18, fitCap(cv, String(r.label).toUpperCase(), P, ws ? ws[i] : 0)))), P.cz);
/** A layout's places for n values, the inner ones first. */
const spread = (n) => (n === 4 ? [0, 1, 2, 3] : n === 3 ? [0, 1, 2] : n === 2 ? [1, 2] : [1]);
function cell(cv, x, y, r, align, P, w, most) { if (r.sign) sign(cv, align === 'left' ? x + 32 : x, y + 3, r.sign, P); else readout(cv, x, y, r, align, P, w, most); }

/** The gears to shift down to while braking with hand shifting (downshift.js), side by side from x: green, the next one first. */
const downs = (f) => (Array.isArray(f.down) && isNum(f.gear) ? f.down.slice(0, 3) : []);
function downRow(cv, x, y, f, P) {
    downs(f).forEach((g, i) => { const q = x + i * 58; cv.triangle([[q, y - 22], [q + 26, y - 22], [q + 13, y - 2]], P.good); T(cv, g, q + 31, y, 34, P.good, 'bold'); });
}
const isEv = (f) => !!(f.hybrid && f.hybrid.ev);
const part = (x) => (isNum(x) ? clamp(x / 100, 0, 1) : 0);
/** What stands for the revs as a number, its right edge at x: the number, EV with its power, or OFF. -> its caption, or
 *  null by night, when the shapes alone say the revs. */
function revNum(cv, f, s, x, y, align) {
    const P = s.P, say = (v, c) => T(cv, v, align === 'center' ? x - digitsW(cv, P) / 2 : x - digitsW(cv, P), y, P.val, c, 'bold', align === 'center' ? 'center' : 'left');
    if (isEv(f)) { say('EV', P.good); return isNum(f.hybrid.kw) ? f.hybrid.kw + ' kW' : null; }
    if (f.engineOff) { say('OFF', P.cap); return P.night ? null : 'ENGINE'; }
    if (P.night) return null;
    if (!isNum(f.rpm)) say('--', P.text); else digits(cv, rpmShown(f), x, y, P.val, s.limit ? P.red : P.text, 'bold');
    return 'RPM';
}
const digitsW = (cv, P) => TW(cv, '0', P.val, 'bold') * 4.28;
/** The car's own speed centred on x, where BMW's row is not kept free; unit: by day its unit beside it. */
function ownSpeed(cv, f, x, y, P, unit, size) {
    const z = size || P.val;
    const v = isNum(f.speed) ? Math.round(f.speed) : '--';
    T(cv, v, x, y, z, P.text, 'bold', 'center');
    if (unit && P.units) T(cv, speedUnit(f), x + TW(cv, v, z, 'bold') / 2 + 6, y, P.cz, P.cap, 'bold');
}
const speedUnit = (f) => String(f.speedUnit || 'km/h').toUpperCase();

/** The gear, centred on x, in the wide gear face; the mode letter small at its left shoulder (cap tops level). */
function gearNum(cv, x, y, size, f, s) {
    const g = f.gear == null ? (f.letter || '-') : String(f.gear);
    T(cv, g, x, y, size, f.gearGuessed && !s.flash ? s.P.acc : s.gear, 'gear_barlow', 'center');
    const letter = f.program || f.letter;
    if (f.gear != null && letter) {
        const w = TW(cv, g, size, 'gear_barlow'), ls = Math.round(size * 0.24);
        T(cv, letter, x - w / 2 - size * 0.05, y - size * 0.7 + ls * 0.7, ls, s.flash ? s.gear : s.P.acc, 'gear_barlow', 'right');
    }
}
/**
 * One word about the engine: cold (why the red zone is lower), less power than earlier (power.js), warm again, a hybrid's
 * driving mode; else the caption that stands there otherwise. w: the room it has.
 */
function engineWord(f, P) {
    if (f.cold && f.cold.word) return [f.cold.word, P.amber];
    if (f.power && isNum(f.power.pct)) return ['LESS POWER -' + f.power.pct + ' %' + (f.power.why === 'air' ? ', HOT AIR' : ''), P.amber];
    if (f.ready) return ['READY', P.good];
    // on the battery with its power known, the power stands there
    return f.hybrid && f.hybrid.mode && !(isEv(f) && isNum(f.hybrid.kw)) ? [f.hybrid.mode, P.cap] : null;
}
function word(cv, f, s, x, y, align, other, w, two) {
    const q = engineWord(f, s.P) || (other ? [other, s.P.cap] : null);
    if (!q) return;
    // where there is room under it, a reason goes on its own line
    const cut = two ? q[0].indexOf(', ') : -1;
    caption(cv, cut < 0 ? q[0] : q[0].slice(0, cut), x, y, q[1], align, s.P, w);
    if (cut >= 0) caption(cv, q[0].slice(cut + 2), x, y + s.P.cz, q[1], align, s.P, w);
}
/** What stands for the revs in a word, where a layout has no number for them. */
const offWord = (f) => (isEv(f) ? (isNum(f.hybrid.kw) ? 'EV ' + f.hybrid.kw + ' kW' : 'EV') : f.engineOff ? 'ENGINE OFF' : null);

/* ------------------------------------------------------------------ Wings ------------------------------------ */
/**
 * Two blades of revs, one from each side, close in on the gear: 0 at the thin outer tips, the top of the scale at the
 * gear, where the blades are thickest. Read without looking: the dark gap beside the gear is what is left. Blue, then
 * amber over the cue's lead, then both blades amber at the shift; red at the limit.
 */
const A = { cx: 400, gy: 196, size: 190, cy: 130, far: 318, near: 70, h0: 12, h1: 46, tan: 0.42, vy: 246 };
function wing(cv, m, f, s) {
    const P = s.P, cx = A.cx, cy = A.cy, L = A.far - A.near;
    const D = function (r) { return A.far - L * clamp(r / s.max, 0, 1); };
    const H = function (d) { return (A.h0 + (A.h1 - A.h0) * (A.far - d) / L) * P.w; };
    // a point of the blade at distance d from the gear: v -1 the top edge, 1 the bottom; the blade leans in at the top
    const pt = function (d, v) { const h = H(d) / 2; return [cx + m * (d + v * A.tan * h), cy + v * h]; };
    const slab = function (da, db, c, thin) {
        if (!c || da - db <= 0.35) return;
        const v = thin ? thin / H((da + db) / 2) : 1;
        cv.quad([pt(da, -v), pt(db, -v), pt(db, v), pt(da, v)], c);
    };
    // on the battery: both blades fill with the power, green while it charges
    if (isEv(f)) {
        const k = part(f.hybrid.drive), g = part(f.hybrid.regen), q = Math.max(k, g);
        if (P.ghost) slab(A.far, A.near, P.ghost);
        slab(A.far, A.far - L * q, g > k ? P.good : P.acc);
        return;
    }
    // at the limit the form says it too: each blade one solid bar at full height, no pieces
    if (s.limit) {
        const h = A.h1 * P.w / 2, c = s.hot;
        if (c) cv.quad([[cx + m * (A.far - A.tan * h), cy - h], [cx + m * (A.near - A.tan * h), cy - h], [cx + m * (A.near + A.tan * h), cy + h], [cx + m * (A.far + A.tan * h), cy + h]], c);
        return;
    }
    for (let r = 0; r < s.max; r += 1000) {
        const e = Math.min(r + 1000, s.max);
        // a piece is cut where a zone starts inside it; only its outer ends keep the gap
        const cuts = [r, e];
        [s.from, s.redline].forEach(function (q) { if (q > r && q < e) cuts.push(q); });
        cuts.sort(function (p, q) { return p - q; });
        for (let i = 0; i + 1 < cuts.length; i++) {
            const a0 = cuts[i], b0 = cuts[i + 1], lit = clamp(s.rpm, a0, b0);
            const ga = function (q) { return D(q) - (q === r ? 2 : 0); }, gb = function (q) { return D(q) + (q === e ? 2 : 0); };
            if (lit > a0) slab(ga(a0), lit === b0 ? gb(b0) : D(lit), s.flash ? s.hot : s.zone(a0));
            // not lit: a faint piece by day; the red zone a thin red bar on the blade's middle, by night too
            if (lit < b0) {
                const red = b0 > s.redline && !s.flash && (!P.night || s.k > 0);
                slab(lit === a0 ? ga(a0) : D(lit), gb(b0), red ? P.red : s.flash ? (s.limit ? P.ghostRed : P.ghostAmber) : P.ghost, red ? (P.night ? 3 : 5) : 0);
            }
        }
    }
    // where the revs peaked: a thin stroke along the lean
    if (s.peak !== null && !P.night) { const d = D(s.peak), p0 = pt(d, -1), p1 = pt(d, 1); cv.line(p0[0], p0[1] - 2, p1[0], p1[1] + 2, 2.4 * (P.night ? 0.7 : 1), P.text); }
    // the shift point: a gate across the blade, a little over its edges; while cold the engine's own red line too
    const gate = function (r, c) { const d = D(r), p0 = pt(d, -1), p1 = pt(d, 1), o = 5 * P.w; cv.line(p0[0] - m * A.tan * o, p0[1] - o, p1[0] + m * A.tan * o, p1[1] + o, P.night ? 2 : 3.2, c); };
    if (s.shift < s.redline && !s.now && (!P.night || s.k > 0)) gate(s.shift, P.amber);
    if (f.cold && isNum(f.cold.redline) && f.cold.redline > s.redline) gate(f.cold.redline, P.dim);
}
function wings(cv, f) {
    const s = state(f), P = s.P, cx = A.cx, own = !f.around;
    wing(cv, -1, f, s); wing(cv, 1, f, s);
    gearNum(cv, cx, A.gy, A.size, f, s);
    // under the gear: the revs as a number, or the own speed where BMW's is not kept
    let cap = null;
    if (own) { ownSpeed(cv, f, cx, A.vy, P); cap = offWord(f) || (P.night ? null : speedUnit(f)); }
    else cap = revNum(cv, f, s, cx + digitsW(cv, P) / 2, A.vy, 'mid');
    // on a small HUD the neighbours' captions leave no room for a word about the engine: it gets a line of its own
    if (!f.small) word(cv, f, s, cx, A.vy + P.cz + 5, 'center', cap, 176, true);
    else { if (cap) caption(cv, cap, cx, A.vy + P.cz + 5, P.cap, 'center', P, 150); word(cv, f, s, cx, A.vy + 2 * P.cz + 9, 'center', null, 360); }
    downRow(cv, cx + 128, 92, f, P);
    const rs = cells(f), at = [cx - 254, cx - 138, cx + 138, cx + 254], order = spread(rs.length);
    const cz = rowCap(cv, rs, P);
    rs.forEach((r, i) => cell(cv, at[order[i]], A.vy, r, 'center', P, 0, cz));
}

/* ------------------------------------------------------------------ Tape ------------------------------------ */
/**
 * The scale moves, the mark stands: a tape of revs slides under a fixed mark below the gear, so the gear is the
 * needle. What comes from the right is what is ahead: amber ticks over the cue's lead, an amber band from the shift
 * point, a red band from the red line. When the amber band reaches the mark, shift.
 */
const B = { cx: 400, gy: 170, size: 176, base: 236, half: 300, span: 1750, ny: 277 };
function evTape(cv, f, P) {
    // on the battery: from the mark to the right as the motor drives, to the left in green as it charges
    const lh = P.night ? 3 : 7, w = B.half - 60, y = B.base - 12 * (P.night ? 0.55 : 1), h = B.base + lh - y;
    if (P.ghost) cv.fillRect(B.cx - w, B.base, 2 * w, lh, P.ghost);
    cv.fillRect(B.cx, y, w * part(f.hybrid.drive), h, P.acc);
    const g = w * part(f.hybrid.regen); cv.fillRect(B.cx - g, y, g, h, P.good);
    mark(cv, P.night ? P.text : P.acc, P);
}
/** The fixed mark: a wedge under the gear and a stem through the tape. */
function mark(cv, c, P) {
    const sw = P.night ? 2.4 : 4.5, cx = B.cx, base = B.base, lh = P.night ? 3 : 7;
    cv.triangle([[cx - 13, base - 58], [cx + 13, base - 58], [cx, base - 41]], c);
    cv.fillRect(cx - sw / 2, base - 44, sw, 44 + lh, c);
}
function scale(cv, f, s) {
    const P = s.P, cx = B.cx, base = B.base, ppr = B.half / B.span, w = P.w;
    const X = function (r) { return cx + (r - s.rpm) * ppr; };
    const edge = function (x) { return 1 - smooth((Math.abs(x - cx) - (B.half - 120)) / 120); };
    const lo = Math.max(0, s.rpm - B.span), hi = Math.min(s.max, s.rpm + B.span);
    // a band of the tape, in strips so it fades out with the tape
    const band = function (ra, rb, y, h, c) {
        if (!c) return;
        ra = Math.max(ra, lo); rb = Math.min(rb, hi);
        // strips that meet on whole pixels of the picture (10 design px are 7 of them), so no seam shows between two
        const xb = X(rb);
        for (let x = X(ra); x < xb - 0.01;) { const nx = Math.min(xb, (Math.floor(x / 10 + 1e-6) + 1) * 10); cv.fillRect(x, y, nx - x, h, al(c, edge((x + nx) / 2))); x = nx; }
    };
    // behind the mark: the revs already used, a bright line in its zones' colours; ahead: a thin grey one
    const lh = P.night ? 3 : 7, q = P.night ? 0.55 : 1;
    if (s.limit) band(lo, s.rpm, base - 30 * q, 30 * q + lh, s.hot);          // the limit: one solid bar, behind and ahead
    else if (s.flash) band(lo, s.rpm, base, lh, s.hot);
    else { band(lo, Math.min(s.rpm, s.from), base, lh, P.acc); band(s.from, s.rpm, base, lh, P.amber); }
    if (!P.night) band(s.rpm, hi, base + 2, 3, P.cap);
    // ahead: the shift band and the red band, standing on the line
    if (s.shift < s.redline) band(Math.max(s.shift, s.rpm), s.redline, base - 18 * q, 18 * q, s.now ? s.hot : P.amber);
    band(Math.max(s.redline, s.rpm), s.max, base - 30 * q, 30 * q + (s.limit ? lh : 0), s.limit ? s.hot : P.red);
    const step = P.night ? 500 : 250;
    for (let r = Math.ceil(lo / step) * step; r <= hi; r += step) {
        const x = X(r), e = edge(x), big = r % 1000 === 0, h = (big ? 40 : r % 500 === 0 ? 22 : 12) * q, past = r <= s.rpm;
        if (s.limit && !big) continue;
        const c = s.limit ? s.hot : r >= s.redline ? P.red : r >= s.from ? P.amber : past ? P.text : P.dim, tw = (big ? 5 : r % 500 === 0 ? 3.5 : 3) * (P.night ? 0.6 : 1);
        if (c) cv.fillRect(x - tw / 2, base - h, tw, h, al(c, e));
        if (big) T(cv, r / 1000, x, f.small ? B.ny - 6 : B.ny, f.small ? 30 : 34, al(s.limit ? P.red : P.night && !(r >= s.from) ? P.cap : c, e), 'bold', 'center');
    }
    // where the revs peaked
    if (s.peak !== null && s.peak <= hi && !P.night) {
        const x = X(s.peak), c = al(P.text, edge(x));
        cv.triangle([[x - 6, base - 54], [x + 6, base - 54], [x, base - 44]], c);
    }
    mark(cv, s.flash ? (s.limit ? P.red : P.amber) : P.night ? P.text : P.acc, P);
}
function tape(cv, f) {
    const s = state(f), P = s.P, cx = B.cx;
    if (isEv(f)) evTape(cv, f, P); else scale(cv, f, s);
    gearNum(cv, cx, B.gy, B.size, f, s);
    const rs = cells(f), at = [cx - 250, cx - 142, cx + 142, cx + 250], order = spread(rs.length);
    const cz = rowCap(cv, rs, P);
    rs.forEach((r, i) => cell(cv, at[order[i]], 120, r, 'center', P, 0, cz));
    downRow(cv, cx + 92, 72, f, P);
    word(cv, f, s, cx, 297, 'center', offWord(f), 420);
    if (!f.around) {
        ownSpeed(cv, f, cx, 331, P, true, 36);
    }
}

/* ------------------------------------------------------------------ Target ------------------------------------- */
/**
 * The gear large on the left; from it a blade of revs runs right to the next gear's number, which stands over the
 * shift point. The shift lamps are pieces of that line, at their true revs between the cue's start and the shift
 * point: the bright head lights them one by one and then the next gear. Least light of the three.
 */
const M = { gx: 216, gy: 256, size: 234, x0: 318, x1: 648, ly: 152, vy: 234, h0: 9, h1: 16 };
function target(cv, f) {
    const s = state(f), P = s.P, x0 = M.x0, x1 = M.x1, y = M.ly, w = P.night ? 0.5 : 1;
    const X = function (r) { return x0 + (x1 - x0) * clamp(r / s.max, 0, 1); };
    gearNum(cv, M.gx, M.gy, M.size, f, s);
    // the line is a blade: it grows from h0 at 0 to h1 at the shift point and keeps that height to the end
    const lb = X(s.at), la = X(s.from), hx = X(s.rpm);
    const H = function (x) { return (M.h0 + (M.h1 - M.h0) * clamp((x - x0) / Math.max(1, lb - x0), 0, 1)) * w; };
    const piece = function (xa, xb, c0) { if (c0 && xb - xa > 0.35) cv.quad([[xa, y - H(xa) / 2], [xb, y - H(xb) / 2], [xb, y + H(xb) / 2], [xa, y + H(xa) / 2]], c0); };
    if (isEv(f)) {
        // on the battery: the line is the motor's power, green while it charges
        const k = part(f.hybrid.drive), g = part(f.hybrid.regen);
        if (P.ghost) cv.fillRect(x0, y - 1, x1 - x0, 2, P.ghost);
        cv.fillRect(x0, y - M.h1 * w / 2, (x1 - x0) * Math.max(k, g), M.h1 * w, g > k ? P.good : P.acc);
    } else if (s.limit) {
        // the limit says it by form too: one solid bar from end to end at full height
        if (s.hot) cv.fillRect(x0, y - M.h1 * w / 2, x1 - x0, M.h1 * w, s.hot);
    } else {
        // the track by day: a hairline; the revs: the blade up to the first lamp, cut square at the head
        if (P.ghost) cv.fillRect(x0, y - 1, la - x0, 2, P.ghost);
        piece(x0, Math.min(hx, la - 3), s.flash ? s.hot : P.acc);
        // the lamps: five pieces of the blade over the cue's lead, at their true revs
        const lamps = 5, lw = (lb - la) / lamps;
        for (let i = 0; i < lamps; i++) {
            const lit = s.flash || s.k * lamps >= i + 0.999, xa = la + i * lw + 2.5, xb = la + (i + 1) * lw - 2.5;
            if (lit) piece(xa, xb, s.flash ? s.hot : P.amber);
            else if (P.ghostAmber) piece(xa, xb, P.ghostAmber);
            else cv.fillRect((xa + xb) / 2 - 1.5, y - 1.5, 3, 3, al(P.amber, 0.5));
        }
        // the red zone: a slim bar at rest, so it is there without shouting
        const rx = X(s.redline) + 3;
        cv.fillRect(rx, y - 3 * (P.night ? 0.7 : 1), x1 - rx, 6 * (P.night ? 0.7 : 1), P.night ? al(P.red, 0.7) : P.red);
        cv.fillRect(x1 - 4 * (P.night ? 0.6 : 1), y - M.h1 * w / 2, 4 * (P.night ? 0.6 : 1), M.h1 * w, P.night ? al(P.red, 0.7) : P.red);
    }
    if (!isEv(f)) {
        // the head: a crisp bar across the blade, a little taller than it
        const hh = H(hx) + (P.night ? 10 : 14), hw = P.night ? 3 : 5;
        if (isNum(f.rpm)) cv.fillRect(hx - hw / 2, y - hh / 2, hw, hh, s.limit ? P.red : s.now ? P.amber : P.text);
        if (s.peak !== null) cv.fillRect(X(s.peak) - 1.25, y - H(X(s.peak)) / 2 - 3, 2.5, H(X(s.peak)) + 6, P.text);
        // the thousands: small ticks under the line by day
        if (!P.night) for (let k = 0; k * 1000 < s.max; k++) { const r = k * 1000; cv.fillRect(X(r) - 1.25, y + 15, 2.5, 6, r >= s.redline ? P.red : P.cap); }
        if (f.cold && isNum(f.cold.redline) && f.cold.redline > s.redline) cv.fillRect(X(f.cold.redline) - 1.25, y - 18, 2.5, 8, P.cap);
        // the next gear over the shift point: grey while far, amber as the lamps count, with the cue at the shift
        const next = isNum(f.gear) && f.gear < (f.gearGuessed ? 6 : 8) ? f.gear + 1 : null, tx = lb;
        const tc = s.flash ? (s.lvl > 0 ? s.hot : (s.limit ? P.ghostRed : P.ghostAmber)) : s.k > 0 ? P.amber : P.night ? P.cap : al(P.cap, 0.62);
        cv.triangle([[tx - 7, y - 31], [tx + 7, y - 31], [tx, y - 21]], tc);
        if (next !== null) T(cv, next, tx, y - 37, 56, tc, 'gear_barlow', 'center');
    }
    // over the line's start the revs as a number (by night the line alone), while braking the gears to drop to; a word
    // about the engine stands over both, clear of the next gear's number
    const nw = digitsW(cv, P);
    if (downs(f).length) downRow(cv, x0, y - 36, f, P);
    else {
        const cap = revNum(cv, f, s, x0 + nw, y - 36), off = isEv(f) ? 'EV' : f.engineOff ? 'OFF' : null;
        const cx0 = x0 + (off ? TW(cv, off, P.val, 'bold') + 10 : nw + 8);
        // clear of the next gear's number, which stands further left while the oil is cold
        if (cap && (isEv(f) || cx0 + Math.min(102, TW(cv, cap, P.cz, 'bold', 1)) < lb - 22)) caption(cv, cap, cx0, y - 36, P.cap, 'left', P);
    }
    word(cv, f, s, x0, y - 84, 'left', null, 330);
    // the own speed under the gear, where BMW's is not kept
    if (!f.around) {
        ownSpeed(cv, f, M.gx, 300, P, true);
    }
    // the values in columns under the line, from its start
    const rs = cells(f), at = rs.length > 3 ? [0, 108, 200, 298, 388] : [0, 128, 256, 384];
    const room = rs.map((r, i) => at[i + 1] - at[i] - 8), cz = rowCap(cv, rs, P, room);
    rs.forEach((r, i) => cell(cv, x0 + at[i], M.vy, r, 'left', P, room[i], cz));
}

/**
 * The values of the sport layouts from the car's own (d: { torque, pedal, gLat, oil, coolant, gearbox }, tones: { oil,
 * coolant }): only what the car sends. first: a readout that goes before them (the turbo's cool down) or null.
 */
function sportValues(d, tones, first) {
    const t = tones || {}, out = first ? [first] : [];
    const add = (label, v, unit, tone) => { if (v !== null) out.push({ label: label, value: v, unit: unit, tone: tone || null }); };
    const r = (x, by) => (isNum(x) ? String(Math.round(x / (by || 1)) * (by || 1)) : null);
    add('Torque', isNum(d.torque) ? r(Math.max(0, d.torque), 5) : null, 'Nm');
    add('Pedal', r(d.pedal), '%');
    add('Side', isNum(d.gLat) ? Math.abs(d.gLat).toFixed(2) : null, 'g');
    add('Oil', r(d.oil), '°C', t.oil); add('Water', r(d.coolant), '°C', t.coolant); add('Gearbox', r(d.gearbox), '°C', d.gearbox >= 125 ? 'hot' : null);
    return out;
}
/** The night's swell at t ms: 0..1 and back in 900 ms. */
const pulseOf = (t) => 0.5 - 0.5 * Math.cos(2 * Math.PI * t / 900);

module.exports = { target, wings, tape, cells, sportValues, pulseOf, paletteOf, DAY, NIGHT };
