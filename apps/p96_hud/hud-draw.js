// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The HUD picture: light on black (black is clear glass). No panels, no glow, no frames: one white for values, one accent
 * (the revs below the shift zone, the drive letter, the turn), amber for "shift soon or now" and warnings, red for the
 * limit, green for "good". By day full contrast for a bright road; by night (f.night) the same places with far less light:
 * warm greys, half the height, no units, no scale numbers, no unlit pieces, and what flashes by day swells (f.pulse). The
 * words stay as bold as by day and light enough for the glass (sport.js NIGHT); only shapes nobody reads go down (P.dim).
 * The colours are the family's (sport.js DAY and NIGHT).
 *
 *   draw(cv, f)   cv: a canvas of IW x IH (kit canvas.js Canvas); f: the frame (below)
 *
 * The picture fills the part of the HUD scene a driver sees (on a G21 about x 120..680, y 120..360 of the
 * 800 x 480 scene: Redline's test pattern), drawn in a design space of DW x DH and scaled to it. Everything
 * fades out towards the rim (fade()), as OS X's content does; nothing has a hard frame.
 *
 * Layouts (f.layout):
 *   drive    the gear in the middle, up to four values beside it on one line, the rev blade under them
 *   track    the shift lights, the gear, the lap time and the delta, the revs
 *   turn     the next turn (arrow, distance, road) with the gear and the revs under it
 *   minimal  only the gear, the speed and a thin tick scale of the revs (owner's picture h-09)
 *   target, wings, tape  the sport layouts (sport.js)
 *   arc, horizon, frame  the driver's own 4 or 6 values with the highest of the drive (valuelooks.js)
 *
 * The rev blade keeps the rule of Redline's drawBar (MIT, cauliflowermossgrape, apps/redline/hud-draw.js): the red zone
 * always tinted, a mark at the shift point and one at the redline, the lit part amber near the shift point and red in the
 * red zone, a thin line where the revs peaked; here it grows towards the shift point and at the limiter it is one solid
 * red bar, so the form says it too.
 *
 * A value the car does not send leaves its place dark: nothing jumps when it comes back.
 *
 * f = { night, pulse: 0..1 (the night's swell), small: true where the picture is shown about 350 px wide (iDrive 8): larger
 *       letters and thicker shapes, no scale numbers and no units,
 *       layout, gear, rpm, shift, redline, max, peak, readouts: [{ label, value, unit, tone }],
 *       lap: { name, time, delta }, cue: { from, at, shift, limiter }, blink, turn: { dir, dist, unit, road, eta },
 *       (turn.plates: null | [{ num, kind: 'europe' | 'road' }] and turn.name: the road's numbers as plates, nav.js, T438)
 *       turn.exit: a roundabout's exit number; guide: the setting Lanes and next turn: turn.lanes and turn.then on a line
 *       of their own under the turn (lanes.js),
 *       hybrid: null | { soc, mode, ev, drive, regen, kw } (hybrid.js, T799): the charge and the driving mode under the
 *       revs, and with ev the electric power in place of the revs,
 *       mode, cold: null | { rpm, by, word, redline } (cold.js: redline is then the safe limit, cold.redline the engine's;
 *       word: why the shift point is lowered, from lib/warmup.js shift, I54),
 *       limit: null | { limit (km/h or the driver's unit, 255 none), inferred, over } (the road's speed limit; nothing gives one yet, see carsign.js),
 *       letter: null | 'D' | 'S' | 'M' (the drive letter before the gear, T397),
 *       tyre: null | { wheels, value, unit, tone } (a tyre off its pressure, lowtyre.js, T197: Drive and Minimal),
 *       arrows: null | the turn signal arrows (turnArrows below, indicator.js, T213),
 *       blind: null | { left, right: 'warn' | 'acute' | null }, hold: Auto Hold keeps the car (holdblind.js, T785),
 *       lightStyle: 'segments' | 'stages' (the Track layout's shift lights, T433), blink4: the 4 Hz flash at the limit,
 *       down: null | [4, 3] the gears to shift down to while braking with hand shifting (downshift.js, T118),
 *       launch: null | { label, time, delta } (the launch time for 5 s, over every layout, launch.js, T118),
 *       power: null | { pct } (less torque than earlier this drive on a full pull, power.js, T588),
 *       around: BMW's own speed and sign stand under ours (around.js): slots: [{ kind: 'call' | 'cruise', text, unit, dim }]
 *       to their right, bare: only the gear and the revs at the very top,
 *       warn: null | { title, value, unit, advice, flash } (a large engine warning over everything, warn.js, T87) }
 */
const { Canvas, ScaledCanvas } = (function () { try { return require('./kit/canvas'); } catch (e) { return require('../../kit/runtime/canvas'); } })();
const I18n = (function () { try { return require('./kit/i18n'); } catch (e) { return require('../../kit/runtime/i18n'); } })();
const Fonts = (function () { try { return require('./kit/fonts'); } catch (e) { try { return require('../../kit/runtime/fonts'); } catch (x) { return null; } } })();
const Lanes = require('./lanes'), Sport = require('./sport'), Looks = require('./valuelooks');

const IW = 560, IH = 240;              // the picture on the glass
const DW = 800, DH = 343;              // the design space it is drawn in (0.7)
const K = IW / DW;
const BLACK = [0, 0, 0, 255];
const DAY = Sport.DAY;

const isNum = function (x) { return typeof x === 'number' && isFinite(x); };
const al = function (c, a) { return [c[0], c[1], c[2], Math.round(c[3] * a)]; };
const clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
function T(cv, s, x, y, size, c, font, align, spacing) {
    return cv.text(String(s), x, y, size, c, { literal: true, font: font || 'label', align: align || 'left', spacing: spacing || 0 });
}
function TW(cv, s, size, font, spacing) { return cv.textWidth(String(s), size, { literal: true, font: font || 'label', spacing: spacing || 0 }); }
/** A caption: the translated word in capitals, tracked; bold by day and by night, the thin face is lost on the glass. */
const CAP = 20;
const capOf = function (t) { return String(I18n.lit(String(t))).toUpperCase(); };
function caption(cv, t, x, y, c, align, P, size) { T(cv, capOf(t), x, y, size || CAP, c, 'bold', align, 1); }
const capW = function (cv, t, P, size) { return TW(cv, capOf(t), size || CAP, 'bold', 1); };

/** What the frame says now: the colours of this moment and the scale's marks. */
function state(f) {
    const P = Sport.paletteOf(f);
    const max = f.max || 8000, rpm = clamp(isNum(f.rpm) ? f.rpm : 0, 0, max), cue = f.cue || {};
    const redline = isNum(f.redline) ? f.redline : max, shift = isNum(f.shift) ? f.shift : redline;
    const limit = !!cue.limiter, now = !limit && !!cue.shift;
    // by day a flash is on or off; by night it swells between 45 % and full and never goes dark
    const lv = function (b) { const p = isNum(f.pulse) ? clamp(f.pulse, 0, 1) : b !== false ? 1 : 0; return P.night ? 0.45 + 0.55 * p : p >= 0.5 ? 1 : 0; };
    return {
        P: P, max: max, rpm: rpm, redline: redline, shift: shift, cue: cue, limit: limit, now: now, lv: lv, lvl: lv(f.blink),
        // amber from the yellow band where the driver set one, else a quarter thousand before the shift point as today
        amber: Math.min(redline, isNum(f.band) ? f.band : shift - 250),
        // the gear stays readable through any flash: it only changes colour
        gear: f.gearGuessed ? P.acc : limit ? P.red : now ? P.amber : P.text,
        small: !!f.small,
    };
}
/** A number whose digits never move: every digit in its own cell from the right edge x, a thin gap at the thousands. */
function digits(cv, v, x, y, size, c, font) {
    const cw = TW(cv, '0', size, font), gap = cw * 0.28, s = String(v);
    let px = x;
    for (let i = s.length - 1, k = 0; i >= 0; i--, k++) {
        if (k === 3) px -= gap;
        T(cv, s[i], px - cw / 2, y, size, c, font, 'center');
        px -= cw;
    }
}
/*
 * A road name only when our fonts draw every letter of it (I119): the car's fonts have Latin, accented Latin as its
 * base letter, and Chinese; a name in Cyrillic, Greek, Hebrew, Arabic, Thai, Korean and the like would come out as
 * question marks, so it is left out and the turn shows the arrow and the distance.
 */
function drawable(s, size) {
    if (!Fonts) return true;
    const f = Fonts.get('label', size, s);
    if (!f) return false;
    for (const ch of s) { const cp = ch.codePointAt(0); if (cp !== 63 && Fonts.code(f, cp) === 63) return false; }
    return true;
}
/** The road's name so it ends before x + w: smaller first (down to min), then cut with dots. -> { s, size } */
function fitName(cv, s, size, min, w, font) {
    let t = String(s), z = size;
    while (z > min && TW(cv, t, z, font) > w) z -= 2;
    if (TW(cv, t, z, font) <= w) return { s: t, size: z };
    while (t.length > 1 && TW(cv, t + '...', z, font) > w) t = t.slice(0, -1).replace(/\s+$/, '');
    return { s: t + '...', size: z };
}
/** The colour of lit revs at r (Redline's rule): red in the red zone, amber from the band or just before the shift point. */
const zoneOf = function (r, s) { return r >= s.redline ? 2 : r >= s.amber ? 1 : 0; };
const segCol = function (r, f) { const s = state(f), z = zoneOf(r, s); return z === 2 ? s.P.red : z === 1 ? s.P.amber : s.P.acc; };
const toneOf = function (r, P) { return r.tone === 'cold' ? P.acc : r.tone === 'warm' ? P.amber : r.tone === 'hot' ? P.red : P.text; };

/**
 * Where the yellow shift band starts (I451, like M cars): at the shift point, or lead rpm before it (the setting Yellow
 * band: 'off', 0, 500, 1000, 1500), up to the red zone; none while the oil is cold (cold.js lowers the scale then).
 */
function bandOf(f, lead) {
    if (!f || lead === 'off' || f.cold || !isNum(f.shift) || !isNum(f.redline)) return null;
    const at = Math.max(0, f.shift - (Number(lead) || 0));
    return at < f.redline ? at : null;
}
/* ------------------------------------------------------------------ the pieces ---------------------------------- */
/**
 * A readout centred on x: the number with its unit small beside it, the label as a caption under it. By night
 * the unit is gone and the number stands over its label. small: no unit, the number at most w wide.
 */
function readout(cv, x, y, r, P, vs, cs, small) {
    const v = String(r.value);
    let z = vs, c = cs;
    if (small) {
        while (z > 36 && TW(cv, v, z, 'bold') > 140) z -= 2;
        while (c > 20 && capW(cv, r.label, P, c) > 146) c--;
    }
    const vw = TW(cv, v, z, 'bold'), uw = r.unit && !small && !P.night ? TW(cv, r.unit, CAP, 'bold') + 5 : 0, x0 = x - (vw + uw) / 2;
    T(cv, v, x0, y, z, toneOf(r, P), 'bold');
    if (uw) T(cv, r.unit, x0 + vw + 5, y, CAP, P.cap, 'bold');
    caption(cv, r.label, x, y + c + 6, P.cap, 'center', P, c);
}
/** The gears to shift down to while braking: a green arrow down with each gear, stacked from x, the next one on top. */
function downArrows(cv, x, y, size, f, P) {
    if (!Array.isArray(f.down) || !f.down.length || !isNum(f.gear)) return;
    const k = size / 160, step = 44 * k, n = Math.min(3, f.down.length), top = y - size * 0.35 - (n - 1) * step / 2;
    for (let i = 0; i < n; i++) {
        const cy = top + i * step, a = 13 * k;
        cv.triangle([[x, cy - a], [x + 2.2 * a, cy - a], [x + 1.1 * a, cy + a]], P.good);
        T(cv, f.down[i], x + 2.2 * a + 9 * k, cy + 12 * k, 34 * k, P.good, 'bold');
    }
}
/**
 * The gear centred on x in the wide gear face, the drive letter small at its left shoulder (cap tops level) in the
 * accent; in D with no gear the letter alone; with gears to shift down to the letter gives its room to nothing and the
 * arrows stand to the right. ds: draw the downshift arrows.
 */
function gear(cv, x, y, size, f, s, ds) {
    const P = s.P, down = ds && Array.isArray(f.down) && f.down.length > 0 && isNum(f.gear);
    // no gear known and no letter: a short quiet dash where the gear stands
    if (f.gear == null && !f.letter) { cv.roundRect(x - size * 0.16, y - size * 0.38, size * 0.32, Math.max(4, size * 0.05), 2, P.night ? P.cap : al(P.cap, 0.7)); return; }
    if (down) x -= size * 0.15;
    const g = f.gear == null ? f.letter : String(f.gear), w = TW(cv, g, size, 'gear_barlow');
    T(cv, g, x, y, size, f.gear == null ? (s.limit || s.now ? s.gear : P.acc) : s.gear, 'gear_barlow', 'center');
    if (f.gear != null && f.letter && !down) {
        const ls = Math.max(26, Math.round(size * 0.26));
        T(cv, f.letter, x - w / 2 - size * 0.05, y - size * 0.7 + ls * 0.7, ls, s.limit || s.now ? s.gear : P.acc, 'gear_barlow', 'right');
    }
    if (down) downArrows(cv, x + w / 2 + size * 0.1, y, size, f, P);
}
const isEv = function (f) { return !!(f.hybrid && f.hybrid.ev); };
/**
 * The rev blade from x over w, its lower edge on y: it grows from h0 to h1 up to the shift point, leans like the old
 * bar's segments, a hair of dark at every thousand. Lit in the accent, amber from the band, red in the red zone; at the
 * limiter one solid red bar (the form says it too). By day the unlit rest is a ghost and the thousands are numbered; by
 * night the blade is half as high, the rest one thin line, no numbers.
 */
const TAN = 0.4;
function blade(cv, x, y, w, f, s, o) {
    const P = s.P, max = s.max, rpm = s.rpm, h0 = o.h0 * (P.night ? 0.55 : 1), h1 = o.h1 * (P.night ? 0.55 : 1);
    const X = function (r) { return x + w * clamp(r / max, 0, 1); };
    const H = function (r) { return h0 + (h1 - h0) * clamp(r / Math.min(s.shift, s.redline), 0, 1); };
    const piece = function (xa, ha, xb, hb, c, thin) {
        if (!c || xb - xa <= 0.4) return;
        if (thin) { cv.quad([[xa, y - thin], [xb, y - thin], [xb, y], [xa, y]], c); return; }
        cv.quad([[xa + TAN * ha, y - ha], [xb + TAN * hb, y - hb], [xb, y], [xa, y]], c);
    };
    const mark = function (r, c) { const hx = H(r), mx = X(r) + TAN * hx; cv.roundRect(mx - 1.5, y - hx - (P.night ? 8 : 11), 3, P.night ? 5 : 8, 1.5, c); };
    if (s.limit) {
        // the limiter: the whole blade one solid bar at full height
        const c = s.lvl > 0 ? al(P.red, s.lvl) : P.ghostRed;
        if (c) cv.quad([[x + TAN * h1, y - h1], [x + w + TAN * h1, y - h1], [x + w, y], [x, y]], c);
    } else {
        const cuts = [s.amber, s.redline];
        for (let r = 0; r <= max; r += 1000) cuts.push(r);
        cuts.sort(function (a, b) { return a - b; });
        for (let i = 0; i + 1 < cuts.length; i++) {
            const a = cuts[i], b = cuts[i + 1];
            if (b <= a || a < 0 || b > max) continue;
            const ia = a % 1000 === 0 ? 1.3 : 0, ib = b % 1000 === 0 ? 1.3 : 0;
            const zone = zoneOf(a, s), m = clamp(rpm, a, b);
            if (rpm > 50 && m > a) piece(X(a) + ia, H(a), m >= b ? X(b) - ib : X(m), H(m), zone === 2 ? P.red : zone === 1 ? P.amber : P.acc);
            if (m < b) {
                if (P.night) piece(m > a ? X(m) : X(a) + ia, 0, X(b) - ib, 0, zone === 2 ? al(P.red, 0.8) : al(P.dim, 0.8), 2);
                else piece(m > a ? X(m) : X(a) + ia, H(m), X(b) - ib, H(b), zone === 2 ? P.ghostRed : zone === 1 && isNum(f.band) ? P.ghostAmber : P.ghost);
            }
        }
        // the crisp leading edge by day
        if (!P.night && rpm > 50) { const hr = H(rpm), xr = X(rpm); cv.quad([[xr - 3 + TAN * hr, y - hr], [xr + TAN * hr, y - hr], [xr, y], [xr - 3, y]], P.text); }
    }
    if (s.shift < s.redline) mark(s.shift, P.amber);
    mark(s.redline, P.red);
    // cold oil: the red zone starts at the safe limit, the engine's own redline keeps a dim mark
    if (f.cold && isNum(f.cold.redline) && f.cold.redline > s.redline) mark(f.cold.redline, P.night ? P.dim : al(P.cap, 0.7));
    if (isNum(f.peak) && f.peak > rpm + 50) { const pr = Math.min(f.peak, max), hp = H(pr), px = X(pr); cv.line(px + TAN * hp, y - hp, px, y, 2, P.night ? al(P.text, 0.8) : P.text); }
    if (o.nums && !P.night) {
        for (let k = 0; k * 1000 <= max; k++) {
            const r = k * 1000, on = r <= rpm && rpm > 50;
            T(cv, k, X(r) + TAN * H(r), y - h1 - 14, o.ns || 20, r >= s.redline ? P.red : on ? P.text : al(P.cap, 0.72), on ? 'bold' : 'label', 'center');
        }
    }
}
/**
 * The electric power while the engine is off, where the revs are: recuperation to the left of the zero in green,
 * electric drive to the right, each in percent of its most.
 */
const EV_ZERO = 0.3;
function evBar(cv, x, y, w, f, s, o) {
    const P = s.P, hy = f.hybrid, h = o.h1 * (P.night ? 0.55 : 1), x0 = x + w * EV_ZERO, right = w * (1 - EV_ZERO), left = w * EV_ZERO;
    const seg = function (xa, xb, c, thin) {
        if (!c || xb - xa <= 0.6) return;
        if (thin) cv.fillRect(xa, y - thin, xb - xa, thin, c); else cv.quad([[xa + TAN * h, y - h], [xb + TAN * h, y - h], [xb, y], [xa, y]], c);
    };
    const drive = isNum(hy.drive) ? clamp(hy.drive / 100, 0, 1) : 0, regen = isNum(hy.regen) ? clamp(hy.regen / 100, 0, 1) : 0;
    for (let i = 0; i < 10; i++) {
        const a = x0 + right * i / 10 + 1.3, b = x0 + right * (i + 1) / 10 - 1.3, to = clamp(x0 + right * drive, a, b);
        seg(a, to, i < 8 ? P.acc : P.amber);
        if (P.night) seg(to, b, al(P.dim, 0.8), 2); else seg(to, b, P.ghost);
    }
    for (let i = 0; i < 5; i++) {
        const b = x0 - left * i / 5 - 1.3, a = x0 - left * (i + 1) / 5 + 1.3, to = clamp(x0 - left * regen, a, b);
        seg(to, b, P.good);
        if (P.night) seg(a, to, al(P.dim, 0.8), 2); else seg(a, to, P.ghost);
    }
    cv.roundRect(x0 + TAN * h - 1.5, y - h - (P.night ? 8 : 11), 3, P.night ? 5 : 8, 1.5, P.text);
    if (o.nums) {
        if (!P.night || regen > 0.02) caption(cv, 'CHARGE', x + left / 2 + TAN * h, y - h - 17, regen > 0.02 ? P.good : al(P.cap, 0.72), 'center', P);
        if (!P.night) [[0, '0'], [0.5, '50'], [1, '100 %']].forEach(function (q) { T(cv, q[1], x0 + TAN * h + right * q[0], y - h - 17, 20, q[0] <= drive && drive > 0 ? P.text : al(P.cap, 0.72), q[0] <= drive && drive > 0 ? 'bold' : 'label', 'center'); });
    }
}
function revs(cv, x, y, w, f, s, o) { if (isEv(f)) evBar(cv, x, y, w, f, s, o); else blade(cv, x, y, w, f, s, o); }
/**
 * The revs as a number ending at x: fixed digit cells, "RPM" under it by day. An electric drive says EV and its kW, a
 * hybrid rolling with its engine off says OFF. -> where its caption starts when that is left of the number (a longer language).
 */
function rpmText(cv, x, y, f, s, size) {
    const P = s.P, z = size || 30, cs = s.small ? 26 : CAP, cy = y + cs + 2;
    if (isEv(f)) {
        T(cv, 'EV', x, y, z, P.good, 'bold', 'right');
        const t = isNum(f.hybrid.kw) ? f.hybrid.kw + ' kW' : 'electric';
        caption(cv, t, x, cy, P.cap, 'right', P, cs);
        return x - capW(cv, t, P, cs);
    }
    if (f.engineOff) {
        T(cv, 'OFF', x, y, z, P.night ? P.text : P.cap, 'bold', 'right');
        caption(cv, 'engine', x, cy, P.cap, 'right', P, cs);
        return x - capW(cv, 'engine', P, cs);
    }
    if (!isNum(f.rpm)) return x;
    const v = Math.round((isNum(f.rpmDigits) ? f.rpmDigits : f.rpm) / 10) * 10;
    digits(cv, v, x, y, z, s.limit ? (s.lvl > 0 ? P.red : P.text) : P.text, 'bold');
    if (P.night || s.small) return x;
    caption(cv, 'rpm', x, cy, P.cap, 'right', P);
    return x - capW(cv, 'rpm', P);
}
/** Why the shift point is lower (cold), less power than before, or READY: one word line from x. -> its width. */
function words(cv, x, y, f, s, align, size) {
    const P = s.P, z0 = size || (s.small ? 26 : CAP);
    const say = function (t, c) {
        // on a small HUD a longer language gets smaller letters: the charge stands on the same line
        let z = z0;
        while (s.small && z > 18 && TW(cv, t, z, 'bold', 1) > (f.hybrid ? 320 : 480)) z--;
        T(cv, t, x, y, z, c, 'bold', align || 'left', 1); return TW(cv, I18n.lit(t), z, 'bold', 1); };
    if (f.cold && f.cold.word) return say(f.cold.word, P.amber);
    if (f.power && isNum(f.power.pct)) return say('LESS POWER -' + f.power.pct + ' %' + (f.power.why === 'air' ? ', HOT AIR' : ''), P.amber);
    return f.ready ? say('READY', P.good) : 0;
}
/** The charge as a small battery with its percent and the driving mode, ending at x; the mode only where it has room. */
function hybridLine(cv, x, y, f, s, from) {
    const hy = f.hybrid, P = s.P, z = s.small ? 26 : CAP, k = z / CAP;
    if (!hy) return;
    let r = x;
    if (isNum(hy.soc)) {
        const t = hy.soc + ' %', c = hy.soc <= 10 ? P.amber : P.good, tw = TW(cv, t, z, 'bold');
        T(cv, t, r, y, z, P.text, 'bold', 'right');
        r -= tw + 8;
        cv.strokeRoundRect(r - 38 * k, y - 15 * k, 34 * k, 16 * k, 4, P.night ? 1.5 : 2, P.cap); cv.fillRect(r - 3 * k, y - 10 * k, 3 * k, 6 * k, P.cap);
        cv.roundRect(r - 35 * k, y - 12 * k, Math.max(2, 28 * k * hy.soc / 100), 10 * k, 2, c);
        r -= 52 * k;
    }
    if (hy.mode && r - capW(cv, hy.mode, P, z) >= from + 18) caption(cv, hy.mode, r, y, P.cap, 'right', P, z);
}
/** A tyre off its pressure: the car from above, the tyres lit, the worst one's pressure under it. */
function tyrePic(cv, x, y, t, P, scale) {
    const k = scale || 1, body = P.night ? al(P.grey, 0.8) : al(P.cap, 0.55);
    cv.strokeRoundRect(x - 18 * k, y, 36 * k, 62 * k, 10 * k, 2, body);
    const at = { FL: [-27, 6], FR: [17, 6], RL: [-27, 36], RR: [17, 36] };
    Object.keys(at).forEach(function (w) {
        const c = t.wheels && t.wheels[w] === 'high' ? P.red : t.wheels && t.wheels[w] === 'mid' ? P.amber : body;
        cv.roundRect(x + at[w][0] * k, y + at[w][1] * k, 10 * k, 20 * k, 3, c);
    });
    if (t.value != null) T(cv, t.value + (t.unit ? ' ' + t.unit : ''), x, y + 88 * k, 22 * k, t.tone === 'high' ? P.red : P.amber, 'bold', 'center');
}
/** The speed limit: a ring and the number. Grey ring: inferred or no limit (a slash); the number red when over. */
function sign(cv, x, y, r, l, P) {
    const ring = l.inferred || l.limit === 255 ? P.grey : P.red, t = Math.max(P.night ? 3 : 5, r * (P.night ? 0.1 : 0.16));
    cv.arc(x, y, r - t, r, 0, 360, ring);
    if (l.limit === 255) { cv.line(x - r * 0.5, y + r * 0.5, x + r * 0.5, y - r * 0.5, Math.max(3, r * (P.night ? 0.08 : 0.12)), P.text); return; }
    const n = String(l.limit), size = n.length > 2 ? r * 0.82 : r * 1.0;
    T(cv, n, x, y + size * 0.36, size, l.over ? P.red : P.text, 'bold', 'center');
}
const hasSign = function (f) { return !!(f.limit && f.limit.limit); };
const has = function (r) { return !!r && r.value != null; };

/* ------------------------------------------------------------------ Drive --------------------------------------- */
/**
 * The calm all-round one: the gear in the middle, two values on each side on one line, the rev blade as the base of the
 * picture with the revs' number at its end. The sign takes the fourth place, a low tyre the one before it.
 */
const AT = [92, 236, 564, 708];
function drive(cv, f, s) {
    const P = s.P, cx = 400, sm = s.small;
    gear(cv, cx, sm ? 188 : 182, sm ? 172 : 160, f, s, true);
    const ty = f.tyre ? 1 : 0, sg = hasSign(f) ? 1 : 0, rs = (f.readouts || []).slice(0, 4 - sg - ty);
    if (sg) sign(cv, AT[3], sm ? 116 : 110, sm ? 50 : 42, f.limit, P);
    if (ty) tyrePic(cv, AT[3 - sg], sm ? 58 : 66, f.tyre, P, sm ? 1.2 : 1);
    // an unknown value leaves its place dark: nothing jumps when it comes back
    rs.forEach(function (r, i) { if (has(r)) readout(cv, AT[i], sm ? 134 : 124, r, P, sm ? 58 : 44, sm ? 28 : CAP, sm); });
    if (sm) { small(cv, f, s, 262); return; }
    revs(cv, cx - 320, 252, 560, f, s, { h0: 12, h1: 24, nums: true });
    const rl = rpmText(cv, cx + 334, 252, f, s);
    hybridLine(cv, Math.min(cx + 240, rl - 16), 282, f, s, cx - 320 + words(cv, cx - 320, 282, f, s));
}
/** The foot of a layout on a small HUD (iDrive 8): a thick blade without its scale, the revs large, the words large. */
function small(cv, f, s, y) {
    revs(cv, 74, y, 520, f, s, { h0: 14, h1: 30, nums: false });
    const rl = rpmText(cv, 734, y, f, s, 40);
    hybridLine(cv, Math.min(600, rl - 16), y + 34, f, s, 92 + words(cv, 92, y + 34, f, s));
}

/* ------------------------------------------------------------------ Track --------------------------------------- */
/** A lamp of the shift lights: a leaning piece h high around the middle line my. */
function lamp(cv, x, my, w, h, c) { if (c) cv.quad([[x + TAN * h / 2, my - h / 2], [x + w + TAN * h / 2, my - h / 2], [x + w - TAN * h / 2, my + h / 2], [x - TAN * h / 2, my + h / 2]], c); }
/**
 * The shift lights. Segments: twelve lamps count in from cue.from to cue.at, accent, amber, the last two red; at the
 * shift all amber, at the limiter all red. Stages: ten lamps, the accent building over the last 2000 rpm, all green
 * from 100 rpm before the shift point, all red at the limit four times a second. By day the dark lamps are a ghost, by
 * night they are not there and the lit ones are half as high.
 */
const STAGE_RPM = 2000, GREEN_RPM = 100;
function lights(cv, x, y, w, h, f, s) {
    const P = s.P, cue = s.cue, my = y + h / 2, hh = h * (P.night ? 0.5 : 1);
    const rpm = isNum(cue.rpm) ? cue.rpm : s.rpm;
    if (f.lightStyle === 'stages') {
        const n = 10, gap = 10, sw = (w - gap * (n - 1)) / n, at = isNum(cue.at) ? cue.at : s.shift;
        const limit = s.limit || (isNum(f.redline) && isNum(f.rpm) && f.rpm >= f.redline), lv = s.lv(f.blink4);
        const green = !limit && isNum(at) && (cue.shift || rpm >= at - GREEN_RPM);
        const on = isNum(at) ? clamp(Math.ceil((rpm - (at - STAGE_RPM)) / STAGE_RPM * n), 0, n) : 0;
        for (let i = 0; i < n; i++) {
            let c = P.ghost;
            if (limit) c = lv > 0 ? al(P.red, lv) : P.ghost;
            else if (green) c = P.good;
            else if (i < on) c = al(P.acc, 0.5 + 0.5 * i / (n - 1));
            lamp(cv, x + i * (sw + gap), my, sw, hh, c);
        }
        return;
    }
    const n = 12, gap = 7, sw = (w - gap * (n - 1)) / n, flash = s.now || s.limit;
    const k = cue.at > cue.from ? clamp((rpm - cue.from) / (cue.at - cue.from), 0, 1) : 0, on = Math.ceil(k * (n - 1));
    for (let i = 0; i < n; i++) {
        const q = i / (n - 1), c = q < 0.5 ? P.acc : q < 0.84 ? P.amber : P.red;
        let col = i < on ? c : P.ghost;
        if (flash) col = s.lvl > 0 ? al(s.limit ? P.red : P.amber, s.lvl) : (s.limit ? P.ghostRed : P.ghostAmber);
        lamp(cv, x + i * (sw + gap), my, sw, hh, col);
    }
}
/**
 * The lap one: the shift lights across the top, the gear under their middle, the lap time on its left and the delta on
 * its right (green ahead, red behind), the blade and the revs' number below.
 */
function track(cv, f, s) {
    const P = s.P, cx = 400, lap = f.lap || {}, dl = lap.delta;
    const dt = isNum(dl) ? (dl > 0 ? '+' : '') + dl.toFixed(2) : null, dc = !isNum(dl) ? P.text : dl <= 0 ? P.good : P.red;
    if (s.small) {
        lights(cv, 100, 28, 600, 36, f, s);
        gear(cv, cx, 206, 172, f, s, true);
        if (lap.time) T(cv, lap.time, 76, 152, 62, P.text, 'bold');
        caption(cv, lap.name || 'Lap', 78, 188, P.cap, 'left', P, 28);
        if (dt) T(cv, dt, 724, 152, 62, dc, 'bold', 'right');
        if (dt) caption(cv, 'Delta', 722, 188, P.cap, 'right', P, 28);
        small(cv, f, s, 268);
        return;
    }
    lights(cv, cx - 330, 30, 660, 24, f, s);
    gear(cv, cx, 204, 172, f, s, true);
    if (lap.time) T(cv, lap.time, cx - 318, 152, 54, P.text, 'bold');
    caption(cv, lap.name || 'Lap', cx - 316, 178, P.cap, 'left', P);
    if (dt) T(cv, dt, cx + 318, 152, 54, dc, 'bold', 'right');
    if (dt) caption(cv, 'Delta', cx + 316, 178, P.cap, 'right', P);
    revs(cv, cx - 320, 266, 560, f, s, { h0: 8, h1: 18, nums: true });
    const wy = f.around ? 290 : 296;
    const rl = rpmText(cv, cx + 334, 266, f, s, 28);
    hybridLine(cv, Math.min(cx + 240, rl - 16), wy, f, s, cx - 320 + words(cv, cx - 320, wy, f, s));
}

/* ------------------------------------------------------------------ Turn ---------------------------------------- */
/** The checkered flag of a destination, h high. */
function flag(cv, x, y, h, c) {
    const q = h * 0.2;
    cv.line(x, y, x, y + h, Math.max(3, h * 0.09), c);
    for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) if ((r + k) % 2 === 0) cv.fillRect(x + 3 + k * q, y + r * q, q, q, c);
}
const ANGLE = { STRAIGHT_ON: 0, SLIGHT_RIGHT: 45, RIGHT: 90, HARD_RIGHT: 135, SLIGHT_LEFT: -45, LEFT: -90, HARD_LEFT: -135 };
/**
 * The turn's arrow in a box h wide and high at (x, y): the stem from below, then the way to go, with a broad head. No
 * direction, no arrow: an arrow is only ever drawn for a turn that is there (his car, 2026-12-23).
 */
function bigArrow(cv, x, y, h, dir, c, lw) {
    if (!dir) return;
    const d = String(dir), cx = x + h / 2;
    const head = function (px, py, a) {
        const sx = Math.sin(a), sy = -Math.cos(a), q = h * 0.25;
        cv.triangle([[px + sx * h * 0.3, py + sy * h * 0.3], [px - sy * q, py + sx * q], [px + sy * q, py - sx * q]], c);
    };
    if (/^UTURN/.test(d)) {
        const m = /LEFT/.test(d) ? -1 : 1, r = h * 0.2;
        cv.polyline([[cx - m * r, y + h], [cx - m * r, y + h * 0.2], [cx + m * r, y + h * 0.2], [cx + m * r, y + h * 0.5]], lw, c);
        head(cx + m * r, y + h * 0.5, Math.PI);
        return;
    }
    const deg = Object.prototype.hasOwnProperty.call(ANGLE, d) ? ANGLE[d] : /LEFT/.test(d) ? -90 : /RIGHT/.test(d) ? 90 : 0, a = deg * Math.PI / 180;
    if (!deg) { cv.line(cx, y + h, cx, y + h * 0.3, lw, c); head(cx, y + h * 0.3, 0); return; }
    const m = deg < 0 ? -1 : 1, sx = cx - m * h * 0.2, ey = y + h * (Math.abs(deg) > 90 ? 0.3 : 0.44), len = h * 0.3;
    const ex = sx + Math.sin(a) * len, ty = ey - Math.cos(a) * len;
    cv.line(sx, y + h, sx, ey, lw, c); cv.line(sx, ey, ex, ty, lw, c); head(ex, ty, a);
}
/** The same arrow in a box of 48, for the cluster's small card (turnmark.js). */
function arrow(cv, x, y, dir, c) { bigArrow(cv, x, y, 46, dir, c, 7); }
const turnUp = function (f) { return f.around ? (f.guide ? 26 : 2) : 0; };
/** Nothing to say about a turn: no route, or a route whose turns the car does not get. */
const noTurn = function (t) { return t.dir == null && t.dist == null; };
/**
 * The Turn layout with no turn to show: the driver's values where the arrow and the road come, as in Drive (the sign
 * takes the fourth place, a low tyre the one before it). The gear and the blade under them stay where they are, so
 * only this line changes as a route starts or ends.
 */
const REST = [160, 320, 480, 640];
function rest(cv, f, s, u) {
    const P = s.P, sm = s.small, ty = f.tyre ? 1 : 0, sg = hasSign(f) ? 1 : 0;
    if (ty) tyrePic(cv, REST[3 - sg], sm ? 34 : 44 - u, f.tyre, P, 1);
    (f.readouts || []).slice(0, 4 - sg - ty).forEach(function (r, i) { if (has(r)) readout(cv, REST[i], sm ? 112 : 114 - u, r, P, sm ? 58 : 44, sm ? 28 : CAP, sm); });
}
/**
 * The next turn with no card under it: the arrow large in the accent, the distance beside it, the road under them, the
 * time of arrival at the right; the lanes on a line of their own; the gear and the blade small below.
 */
function turn(cv, f, s) {
    const P = s.P, cx = 400, t = f.turn || {}, u = turnUp(f), ac = P.night ? P.text : P.acc;
    if (s.small) { turnSmall(cv, f, s, t, ac); return; }
    if (noTurn(t)) rest(cv, f, s, u); else turnLine(cv, t, ac, P, u);
    if (hasSign(f)) sign(cv, cx + 300, 108 - u, 40, f.limit, P);
    const g = f.guide ? 24 : 0;
    if (g && Lanes.has(t)) {
        const off = P.night ? al(P.grey, 0.8) : [150, 200, 235, 110];
        Lanes.draw(cv, cx - 230, 192 - u, 460, 32, t, { on: ac, off: off, line: off, text: P.cap, size: 22, min: P.night ? 2 : 3, lit: function (o) { return Object.assign({ literal: true }, o || {}); } });
    }
    gear(cv, cx - 270 + g, 268 + g - u, 80, f, s, false);
    revs(cv, cx - 214 + g, 266 + g - u, 452 - g * 2.5, f, s, { h0: 6, h1: 14, nums: true });
    const rl = rpmText(cv, cx + 334 - g * 1.5, 266 + g - u, f, s, 28);
    hybridLine(cv, Math.min(cx + 238 - g * 1.5, rl - 16), 292 + g - u, f, s, cx - 214 + g + words(cv, cx - 214 + g, 292 + g - u, f, s));
}

/** The turn itself: its arrow, the distance and the road, the time of arrival at the right. */
function turnLine(cv, t, ac, P, u) {
    const cx = 400;
    if (t.dir === 'DESTINATION') flag(cv, cx - 214, 66 - u, 66, ac); else bigArrow(cv, cx - 232, 60 - u, 74, t.dir, ac, P.night ? 6 : 10);
    const dist = (t.dist == null ? '' : t.dist) + (t.unit ? ' ' + I18n.lit(t.unit) : '');
    T(cv, dist, cx - 140, 122 - u, 52, P.text, 'bold');
    if (isNum(t.exit)) T(cv, 'exit ' + t.exit, cx - 124 + TW(cv, dist, 52, 'bold'), 122 - u, 26, ac, 'bold');
    let rx = cx - 140;
    (t.plates || []).forEach(function (p) {
        const c = p.kind === 'europe' ? P.good : P.text, w = TW(cv, p.num, 22, 'bold') + 16;
        if (rx + w > cx + 222) return;
        cv.strokeRoundRect(rx, 138 - u, w, 30, 6, P.night ? 1.5 : 2, c);
        T(cv, p.num, rx + w / 2, 160 - u, 22, c, 'bold', 'center');
        rx += w + 8;
    });
    const name = t.plates && t.plates.length ? t.name : t.road, nf = 'bold';
    if (name && drawable(name, 24) && cx + 218 - rx > 40) { const n = fitName(cv, name, 24, 20, cx + 218 - rx, nf); T(cv, n.s, rx, 160 - u, n.size, P.cap, nf); }
    if (t.eta) T(cv, t.eta, cx + 222, 122 - u, 24, P.cap, nf, 'right');
}
/** The next turn on a small HUD: the arrow, the distance and the road larger, the revs without their scale. */
function turnSmall(cv, f, s, t, ac) {
    const P = s.P, x0 = 214, sg = hasSign(f), end = sg ? 610 : 690;
    if (noTurn(t)) rest(cv, f, s, 0); else turnLineSmall(cv, t, ac, P, x0, end);
    if (sg) sign(cv, 676, 100, 48, f.limit, P);
    if (f.guide && Lanes.has(t)) {
        const off = P.night ? al(P.grey, 0.8) : [150, 200, 235, 110];
        Lanes.draw(cv, 130, 166, 540, 38, t, { on: ac, off: off, line: off, text: P.cap, size: 28, min: 3, lit: function (o) { return Object.assign({ literal: true }, o || {}); } });
    }
    gear(cv, 130, 276, 90, f, s, false);
    revs(cv, 186, 268, 410, f, s, { h0: 10, h1: 24, nums: false });
    const rl = rpmText(cv, 734, 268, f, s, 40);
    hybridLine(cv, Math.min(600, rl - 16), 304, f, s, 186 + words(cv, 186, 304, f, s));
}
/** The turn itself on a small HUD, between x0 and end. */
function turnLineSmall(cv, t, ac, P, x0, end) {
    const nf = 'bold';
    if (t.dir === 'DESTINATION') flag(cv, 112, 44, 84, ac); else bigArrow(cv, 98, 36, 96, t.dir, ac, P.night ? 8 : 13);
    const dist = (t.dist == null ? '' : t.dist) + (t.unit ? ' ' + I18n.lit(t.unit) : '');
    T(cv, dist, x0, 100, 64, P.text, 'bold');
    let ex = x0 + TW(cv, dist, 64, 'bold') + 16;
    if (isNum(t.exit)) { T(cv, 'exit ' + t.exit, ex, 100, 32, ac, 'bold'); ex += TW(cv, 'exit ' + t.exit, 32, 'bold') + 16; }
    if (t.eta && end - TW(cv, t.eta, 32, nf) > ex) T(cv, t.eta, end, 100, 32, P.cap, nf, 'right');
    let rx = x0;
    (t.plates || []).forEach(function (p) {
        const c = p.kind === 'europe' ? P.good : P.text, w = TW(cv, p.num, 30, 'bold') + 20;
        if (rx + w > end) return;
        cv.strokeRoundRect(rx, 114, w, 38, 7, 2, c);
        T(cv, p.num, rx + w / 2, 143, 30, c, 'bold', 'center');
        rx += w + 10;
    });
    const name = t.plates && t.plates.length ? t.name : t.road;
    if (name && drawable(name, 32) && end - rx > 50) { const n = fitName(cv, name, 32, 26, end - rx, nf); T(cv, n.s, rx, 143, n.size, P.cap, nf); }
}

/* ------------------------------------------------------------------ Minimal ------------------------------------- */
/** A thin tick scale: a tick each 250 rpm, taller each 1000, lit up to the revs; by night each 500 and only the lit. */
function ticks(cv, x, y, w, f, s) {
    const P = s.P, max = s.max, rpm = s.rpm, step = P.night ? 500 : 250, n = max / step;
    for (let i = 0; i <= n; i++) {
        const r = i * step, tx = x + w * r / max, big = r % 1000 === 0, h = big ? 26 : 14, on = r <= rpm && rpm > 50;
        let c;
        if (s.limit) c = s.lvl > 0 ? al(P.red, s.lvl) : P.ghostRed;
        else if (on) c = [P.acc, P.amber, P.red][zoneOf(r, s)];
        else if (P.night) c = r >= s.redline ? al(P.red, 0.8) : big ? P.dim : null;
        else c = r >= s.redline ? P.ghostRed : isNum(f.band) && r >= f.band ? P.ghostAmber : al(P.ghost, 1.5);
        if (!c) continue;
        const tw = P.night ? 2.5 : on || s.limit ? 5 : 3;
        cv.fillRect(tx - tw / 2, y + 24 - h, tw, h, c);
        if (big && !P.night) T(cv, r / 1000, tx, y + 50, 20, r >= s.redline ? P.red : on ? P.text : al(P.cap, 0.72), on ? 'bold' : 'label', 'center');
    }
    if (isNum(f.peak) && f.peak > rpm + 50) cv.fillRect(x + w * Math.min(f.peak, max) / max - 1, y - 5, 2, 29, P.text);
}
/**
 * Only the gear, the speed and the tick scale. Around BMW's own row the speed is BMW's: ours goes and the gear stands in
 * the middle.
 */
function minimal(cv, f, s) {
    const P = s.P, cx = 400, ar = !!f.around, wy = ar ? 279 : 300;
    if (s.small) { minimalSmall(cv, f, s); return; }
    gear(cv, ar ? cx : cx - 140, 180, 156, f, s, true);
    if (f.tyre) tyrePic(cv, cx - 300, 46, f.tyre, P);
    if (!ar && isNum(f.speed)) {
        T(cv, Math.round(f.speed), cx + 170, 180, 118, P.text, 'light', 'right');
        caption(cv, f.speedUnit || 'km/h', cx + 180, 180, P.cap, 'left', P);
    }
    if (hasSign(f)) sign(cv, cx + 300, 104, 42, f.limit, P);
    if (isEv(f)) {
        evBar(cv, cx - 280, 250, 460, f, s, { h1: 14, nums: true });
        rpmText(cv, cx + 280, 250, f, s);
    } else ticks(cv, cx - 280, ar ? 204 : 214, 560, f, s);
    if (f.hybrid) hybridLine(cv, cx + 230, wy, f, s, cx - 240 + words(cv, cx - 240, wy, f, s)); else words(cv, cx, wy, f, s, 'center');
}
/** On a small HUD: the gear and the speed as large as they go, the blade in place of the thin ticks. */
function minimalSmall(cv, f, s) {
    const P = s.P, sg = hasSign(f);
    if (f.tyre) tyrePic(cv, 96, 46, f.tyre, P, 1.2);
    gear(cv, 250, 196, 196, f, s, true);
    if (isNum(f.speed)) {
        const x = sg ? 616 : 660, v = String(Math.round(f.speed));
        T(cv, v, x, 186, v.length > 2 ? 132 : 150, P.text, 'num', 'right');
        caption(cv, f.speedUnit || 'km/h', x, 218, P.cap, 'right', P, 26);
    }
    if (sg) sign(cv, 682, 102, 50, f.limit, P);
    if (isEv(f)) { small(cv, f, s, 268); return; }
    blade(cv, 130, 272, 540, f, s, { h0: 14, h1: 30, nums: false });
    if (f.hybrid) hybridLine(cv, 670, 304, f, s, 130 + words(cv, 130, 304, f, s)); else words(cv, 400, 304, f, s, 'center');
}

/* ------------------------------------------------------------------ over all ------------------------------------ */
/** The turn signal arrows at both sides, in the driver's own colour and brightness; by night at half of it. */
const ARROW_TIP = 70, arrowY = (f) => (f.small && !SPORT[f.layout] && f.layout !== 'turn' ? 194 : 176);      // on a small HUD under the larger captions
function turnArrows(cv, a, P, y, headOnly) {
    const h = (headOnly ? 30 : 36) * (Number(a.size) || 100) / 100, cy = y - (Number(a.dy) || 0), g = Number(a.gap) || 0;
    const k = clamp(Number(a.bright) || 1, 0.3, 1) * (P.night ? 0.5 : 1);
    [['left', ARROW_TIP - g, 1], ['right', DW - ARROW_TIP + g, -1]].forEach(function (q) {
        const st = a[q[0]], c = st === 'lit' ? a.color : st === 'dim' ? a.dim : null;
        if (!c) return;
        const tip = q[1], m = q[2], cc = [Math.round(c[0] * k), Math.round(c[1] * k), Math.round(c[2] * k), 255];
        cv.triangle([[tip, cy], [tip + m * h, cy - h / 2], [tip + m * h, cy + h / 2]], cc);
        if (!headOnly) cv.fillRect(m > 0 ? tip + h - 1 : tip - h - h * 0.8 + 1, cy - h * 0.2, h * 0.8, h * 0.4, cc);
    });
}
/** The blind spot: a slim bar behind each arrow's tail, amber for a car beside, red and wider with the indicator on. */
function blindBars(cv, b, a, P, y, headOnly, tall) {
    const h = 36 * (Number(a && a.size) || 100) / 100, cy = y - (Number(a && a.dy) || 0), g = Number(a && a.gap) || 0;
    // the bar's own size (I526): wider everywhere, taller only where the layout has the room
    const bk = (Number(a && a.bar) || 100) / 100, hk = tall || 1.3 * Math.sqrt(bk), in0 = headOnly ? 0 : h * 1.8 + 8;       // with the arrow under it instead of beside it
    [['left', ARROW_TIP - g + in0, 1], ['right', DW - ARROW_TIP + g - in0, -1]].forEach(function (q) {
        const st = b[q[0]];
        if (!st) return;
        const w = (st === 'acute' ? 11 : 7) * bk * (P.night ? 0.7 : 1);
        cv.roundRect(q[2] > 0 ? q[1] : q[1] - w, cy - h * hk / 2, w, h * hk, 3, st === 'acute' ? P.red : P.amber);
    });
}
function holdWord(cv, P, y, at) { T(cv, 'AUTO H', at ? at.x : 400, y, 24, P.good, 'bold', at ? at.align : 'center', 1); }
/** What is ahead on the road, where AUTO H comes while standing: the words amber, the distance white. */
function hazardLine(cv, h, P, y, at) {
    const d = h.dist ? h.dist + (h.unit ? ' ' + I18n.lit(h.unit) : '') : '', dw = d ? TW(cv, d, 24, 'bold') + 14 : 0;
    const n = fitName(cv, drawable(String(h.text || ''), 24) && h.text ? I18n.lit(h.text) : I18n.lit('ROAD WARNING'), 24, at ? 17 : 20, (at ? at.w : 440) - dw, 'bold');
    const w = TW(cv, n.s, n.size, 'bold'), x = at && at.align === 'right' ? at.x - w - dw : 400 - (w + dw) / 2;
    T(cv, n.s, x, y, n.size, P.amber, 'bold');
    if (d) T(cv, d, x + w + 14, y, 24, P.text, 'bold');
}
/** The launch time for its 5 s, alone on the glass. */
function launchCard(cv, f, P) {
    const l = f.launch, cx = 400;
    caption(cv, l.label, cx, 104, P.cap, 'center', P, 26);
    T(cv, l.time.toFixed(2) + ' s', cx, 200, 96, P.text, 'bold', 'center');
    if (isNum(l.delta)) T(cv, (l.delta > 0 ? '+' : '') + l.delta.toFixed(2) + ' to your best', cx, 250, 28, l.delta <= 0 ? P.good : P.red, 'bold', 'center');
    else T(cv, 'Your first this drive', cx, 250, 24, P.cap, 'bold', 'center');
}
/** A large engine warning alone on the glass: the title (red while it flashes, else amber), the value, what to do. */
function warnCard(cv, f, s) {
    const w = f.warn, cx = 400, P = s.P, n = fitName(cv, I18n.lit(w.title), 52, 30, 620, 'bold');
    T(cv, n.s, cx, 112, n.size, w.flash ? al(P.red, P.night ? s.lvl : 1) : P.amber, 'bold', 'center');
    cv.fillRect(cx - 60, 130, 120, P.night ? 2 : 4, w.flash ? P.red : P.amber);
    if (isNum(w.value)) T(cv, Math.round(w.value) + ' ' + (w.unit || ''), cx, 214, 80, P.text, 'bold', 'center');
    if (w.advice) { const a = fitName(cv, I18n.lit(w.advice), 26, 20, 640, 'bold'); T(cv, a.s, cx, 262, a.size, P.night ? P.text : P.cap, 'bold', 'center'); }
}
/** What the exhaust flap did after its wheel key, for 3 s; the car stands. */
function flapCard(cv, f, P) {
    const n = fitName(cv, I18n.lit(f.flap.title), 52, 30, 620, 'bold');
    T(cv, n.s, 400, 150, n.size, f.flap.bad ? P.amber : P.good, 'bold', 'center');
    cv.fillRect(340, 168, 120, P.night ? 2 : 4, f.flap.bad ? P.amber : P.good);
    if (f.flap.sub) { const a = fitName(cv, I18n.lit(f.flap.sub), 30, 20, 640, 'bold'); T(cv, a.s, 400, 212, a.size, P.text, 'bold', 'center'); }
}
/** Around BMW's own row: the call's time and the cruise speed, to the right of BMW's speed. Drawn as light, no discs. */
const SLOT_X = 417, SLOT_Y = 320, SLOT_END = 700;
function slots(cv, list, P) {
    let x = SLOT_X;
    (list || []).forEach(function (q) {
        const c = q.dim ? P.grey : P.good, lw = P.night ? 3 : 4.5;
        if (q.kind === 'call') {
            // the handset: an arch with its two ends
            cv.arc(x, SLOT_Y + 9, 12, 12 + lw, -62, 62, c);
            cv.roundRect(x - 18, SLOT_Y - 1, 10, 11, 3, c); cv.roundRect(x + 8, SLOT_Y - 1, 10, 11, 3, c);
        } else {
            // a dial with its needle
            cv.arc(x, SLOT_Y, 17 - lw, 17, -130, 130, c); cv.line(x, SLOT_Y + 2, x + 8, SLOT_Y - 8, lw - 0.5, c);
        }
        x += 30;
        if (q.text) {
            T(cv, q.text, x, SLOT_Y + 12, 34, q.kind === 'call' ? P.text : c, 'bold');
            x += TW(cv, q.text, 34, 'bold') + 8;
            if (q.unit && !P.night && x + TW(cv, q.unit, 20, 'bold') <= SLOT_END) { T(cv, q.unit, x, SLOT_Y + 12, 20, P.cap, 'bold'); x += TW(cv, q.unit, 20, 'bold'); }
        }
        x += 40;
    });
}
/** Something of BMW's we do not know: the gear and the revs alone, at the very top. */
function bare(cv, f, s) {
    gear(cv, 262, 118, 104, f, s, false);
    revs(cv, 318, 104, 286, f, s, { h0: 7, h1: 16, nums: true });
    rpmText(cv, 700, 104, f, s, 28);
}

/* ------------------------------------------------------------------ the glass ----------------------------------- */
/** The rim fade: every pixel's light times an ellipse that is 1 in the middle and 0 at the picture's edge. */
let MASK = null, EDGE = null;
function fade(cv) {
    const w = cv.w, h = cv.h, d = cv.d;
    if (!MASK || MASK.length !== w * h) {
        MASK = new Uint8Array(w * h);
        const edge = [];
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const dx = (x + 0.5 - w / 2) / (w / 2), dy = (y + 0.5 - h / 2) / (h / 2);
                const r = Math.sqrt(dx * dx * 0.88 + dy * dy * 0.45);
                const a = r < 0.82 ? 1 : r > 1.0 ? 0 : 1 - (r - 0.82) / 0.18;
                MASK[y * w + x] = Math.round(255 * a * a * (3 - 2 * a));
                if (MASK[y * w + x] !== 255) edge.push(y * w + x);
            }
        }
        // only the rim is touched each frame (D36): the middle stays as drawn
        EDGE = Int32Array.from(edge);
    }
    const E = EDGE, M = MASK;
    for (let k = 0; k < E.length; k++) {
        const i = E[k], m = M[i], p = i * 4;
        // most of the rim is bare glass, black and solid: only its alpha changes
        if ((d[p] | d[p + 1] | d[p + 2]) === 0 && d[p + 3] === 255) { d[p + 3] = m; continue; }
        d[p] = d[p] * m / 255; d[p + 1] = d[p + 1] * m / 255; d[p + 2] = d[p + 2] * m / 255; d[p + 3] = d[p + 3] * m / 255;
    }
}
/** The canvas seen in the design space. */
function scaled(canvas) {
    if (!canvas._p96s) { canvas._p96s = new ScaledCanvas(1, 1, K); canvas._p96s.w = DW; canvas._p96s.h = DH; canvas._p96s.canvas = canvas; }
    return canvas._p96s;
}
const SPORT = { target: Sport.target, wings: Sport.wings, tape: Sport.tape };
/** The layouts of the driver's own values; with none of them from the car, Drive. */
const own = (look) => function (cv, f, s) { if (Looks.any(f)) look(cv, f); else drive(cv, f, s); };
const OWN = { arc: own(Looks.arc), horizon: own(Looks.horizon), frame: own(Looks.frame) };
const LAYOUTS = Object.assign({}, SPORT, OWN, { drive: drive, track: track, turn: turn, minimal: minimal });
/** The layout to draw for a saved choice: one this app no longer has (Map, until 0.1.147) shows as Minimal. */
const layoutOf = (chosen) => (LAYOUTS[chosen] ? chosen : 'minimal');
function draw(canvas, f) {
    const cv = scaled(canvas), s = state(f), P = s.P;
    canvas.clear(BLACK);
    if (f.warn && f.warn.title) warnCard(cv, f, s);
    else if (f.flap && f.flap.title) flapCard(cv, f, P);
    else if (f.launch && isNum(f.launch.time)) launchCard(cv, f, P);
    else if (f.around && f.bare) bare(cv, f, s);
    else {
        // the driver's own values fill the picture: the marks have their places in it (valuelooks.js ROOM)
        const at = OWN[f.layout] && Looks.any(f) ? Looks.ROOM[f.layout] : null;
        const topY = at ? at.y : f.layout === 'tape' ? 36 : 46;       // Tape's gear stands higher: the line over it too
        (LAYOUTS[f.layout] || drive)(cv, at && (f.hold || f.hazard) ? Object.assign({}, f, { setName: null, noted: true }) : f, s);
        if (f.around) slots(cv, f.slots, P);
        // the turn arrows over every layout but Track (the lap time and the delta stand where they would)
        if (f.layout !== 'track') {
            if (f.arrows) turnArrows(cv, f.arrows, P, at ? at.arrow : arrowY(f), at && !at.tail);
            if (f.blind) blindBars(cv, f.blind, f.marksAt, P, at ? at.bar : arrowY(f), at && !at.tail, at && at.barH);
            if (f.hold) holdWord(cv, P, topY, at); else if (f.hazard) hazardLine(cv, f.hazard, P, topY, at);
        }
    }
    fade(canvas);
    return canvas;
}

module.exports = { draw, IW, IH, DW, DH, LAYOUTS: Object.keys(LAYOUTS), SPORT: Object.keys(SPORT), OWN: Object.keys(OWN), layoutOf, segCol, bandOf, drawable, fitName, arrow, bigArrow, flag, DAY, STAGE_RPM, GREEN_RPM };
