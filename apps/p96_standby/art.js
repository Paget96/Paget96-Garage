// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Standby's illustrations: each is draw(cv, x, y, w, h, t), t in seconds, called every frame by the info popup
 * and the How to use page, so they move. Own drawings only (no BMW artwork). Every end is round.
 */
function ui() {
    try { return require('./garage_ui'); }              // inside a built app
    catch (e) { return require('../../lib/ui'); }        // in the repo
}
const UI = ui();
const M = require('./model');
const C = UI.C;
// the art's own colours, read when drawn: the blues turn with the page when it follows the ambient light
// (lib/ui.js tint), the theme's ones (C) follow a theme change
const K = { get GREY() { return UI.tint('#9fb0c8'); }, get DARK() { return UI.tint('#2a3f63'); } };
const lit = { align: 'center', literal: true };
const ease = (p) => p * p * (3 - 2 * p);
const hex = (c) => (typeof c === 'string' ? c : '#' + c.slice(0, 3).map((n) => Math.round(n).toString(16).padStart(2, '0')).join(''));
const tri = (t, period) => { const p = (t / period) % 1; return p < 0.5 ? p * 2 : 2 - p * 2; };

/** The fixed slots: four digit boxes and the colon, the minute rolling over, the boxes never moving. */
function slotsArt(cv, x, y, w, h, t) {
    const cx = x + w / 2, cy = y + h / 2 - 10, sw = 86, cw = 30, gap = 8;
    const total = 4 * sw + cw + 4 * gap, x0 = cx - total / 2;
    const m = Math.floor(t / 1.6) % 60, hh = 21, mm = 46 + m;
    const s = M.timeText(new Date(2026, 0, 1, hh + Math.floor(mm / 60), mm % 60), '24').text;
    const sl = M.digitSlots(s, (ch) => (ch === ':' ? cw : sw), gap);
    const fresh = (t % 1.6) / 1.6;
    sl.slots.forEach((q, i) => {
        const bx = x0 + q.x;
        // (the black look: the clock's own light digits, no boxes; a fine line under each slot shows its width)
        if (q.ch !== ':' && !UI.look.black) cv.strokeRoundRect(bx, cy - 70, q.w, 140, 14, 2, K.DARK);
        const isNew = i === 4 && fresh < 0.3;
        if (UI.look.black) cv.text(q.ch, bx + q.w / 2, cy + 38, 110, isNew ? UI.stateInk('warm') : UI.blackInk(), { font: 'light', align: 'center', literal: true });
        else cv.text(q.ch, bx + q.w / 2, cy + 38, 110, isNew ? C.amber : C.text, { font: 'num', align: 'center', literal: true });
    });
    for (let i = 0; i < 4; i++) {
        const q = sl.slots[i < 2 ? i : i + 1];
        if (UI.look.black) cv.roundRect(x0 + q.x + 6, cy + 70, q.w - 12, 2, 1, UI.amb(1, true));
        else cv.line(x0 + q.x + 10, cy + 92, x0 + q.x + q.w - 10, cy + 92, 4, C.orange);
    }
    cv.text('every digit has a slot of the same width', cx, y + h - 26, 15, C.dim, lit);
}

/** Day to night: the sky turns, the sun sets and the moon rises, the clock fades to the app's own colour, dim. */
function nightArt(cv, x, y, w, h, t) {
    const p = ease(tri(t, 6)), cx = x + w / 2, night = M.nightFigure(hex(C.accent), 60), by = y + Math.min(230, h - 88);
    const sun = [x + 56, y + 44 + p * 60], moon = [x + w - 56, y + 104 - p * 60];
    cv.circle(sun[0], sun[1], 26, M.mixColour('#ffba46', UI.tint('#2a3f63'), p));
    cv.circle(moon[0], moon[1], 24, M.mixColour(UI.tint('#2a3f63'), UI.tint('#c3d0e3'), p));
    cv.circle(moon[0] + 12, moon[1] - 8, 20, UI.tint('#06102a'));
    cv.line(x + 40, by, x + w - 40, by, 3, K.DARK);
    cv.text('21:47', cx, by - 26, 84, M.mixColour(C.text, night, p), { font: 'num', align: 'center', literal: true });
    cv.text(p > 0.5 ? 'night: the app\'s colour, dim' : 'day: bright white', cx, by + 34, 17, C.dim, lit);
    cv.text('the car\'s own day / night, else 20:00 to 07:00', cx, y + h - 26, 15, C.dim, lit);
}

/** The quiet night clock: the figures step down from 100 % to 15 % on black. */
function brightArt(cv, x, y, w, h, t) {
    const steps = [100, 60, 40, 25, 15], k = Math.floor(t / 1.2) % steps.length, cx = x + w / 2;
    cv.roundRect(x + 30, y + 30, w - 60, h - 100, 18, '#000000');
    cv.text('22:47', cx, y + h / 2 + 14, 96, M.nightFigure(hex(C.accent), steps[k]), { font: 'num', align: 'center', literal: true });
    steps.forEach((p, i) => cv.text(p + ' %', cx - 140 + i * 70, y + h - 26, 15, i === k ? C.text : C.dim, { align: 'center', literal: true, font: i === k ? 'bold' : undefined }));
}

/** The blinking colon: only its colour fades, every other second; the digits keep their places. */
function colonArt(cv, x, y, w, h, t) {
    const cx = x + w / 2, on = Math.floor(t) % 2 === 0, by = y + h / 2 + 30, o = (a) => ({ font: 'num', align: a, literal: true });
    cv.text('22', cx - 18, by, 110, C.text, o('right'));
    cv.text(':', cx, by - 6, 110, on ? C.text : K.DARK, o('center'));
    cv.text('47', cx + 18, by, 110, C.text, o('left'));
    cv.text('only the colon\'s colour changes', cx, y + h - 26, 15, C.dim, lit);
}

/** A finger taps, the menu comes back, waits and fades out again. */
function menuArt(cv, x, y, w, h, t) {
    const ph = t % 7, cx = x + w / 2;
    const a = ph < 0.8 ? 0 : ph < 1.1 ? (ph - 0.8) / 0.3 : ph < 5 ? 1 : Math.max(0, 1 - (ph - 5) / 0.8);
    const top = y + 40, col = (c) => M.mixColour(UI.tint('#06102a'), c, a);
    if (UI.look.black) {
        // the menu is on the left now: its rows fade away and come back, the clock stays
        const mx = x + 34, my = y + Math.max(40, h / 2 - 90);
        if (a > 0.02) for (let i = 0; i < 4; i++) {
            if (i === 0) cv.roundRect(mx - 12, my + i * 40 - 9, 3, 18, 1.5, UI.withAlpha(UI.amb(1, true), a));
            cv.roundRect(mx, my + i * 40 - 4, [80, 62, 96, 70][i], 8, 4, UI.withAlpha(UI.blackInk(), (i === 0 ? 0.85 : 0.3) * a));
        }
        cv.text('21:47', cx + 50, y + h / 2 + 14, 84, UI.blackInk(), { font: 'light', align: 'center', literal: true });
        if (ph < 1.1) { const r = 14 + 30 * (ph / 1.1); cv.arc(cx + 150, y + h / 2 + 60, r - 2, r, 0, 360, UI.withAlpha(UI.blackInk(), 0.7 * (1 - ph / 1.1))); }
        cv.text(a > 0.5 ? 'tap: the menu is back' : 'after a few seconds only the clock stays', cx, y + h - 26, 15, UI.blackInk(0.82), lit);
        return;
    }
    cv.roundRect(x + 30, top, w - 60, 46, 23, col('#24272e'));
    cv.roundRect(x + 140, top + 6, 90, 34, 17, col(C.orange));
    cv.circle(x + w - 70, top + 23, 16, col('#24272e'));
    cv.circle(x + w - 110, top + 23, 16, col('#24272e'));
    cv.text('21:47', cx, y + 200, 72, C.text, { font: 'num', align: 'center', literal: true });
    if (ph < 1.1) {
        const r = 14 + 30 * (ph / 1.1);
        cv.arc(cx + 120, y + 260, r - 3, r, 0, 360, [255, 186, 70, Math.round(200 * (1 - ph / 1.1))]);
        cv.circle(cx + 120, y + 260, 10, C.amber);
    }
    cv.text(a > 0.5 ? 'tap: the menu is back' : 'after a few seconds only the clock stays', cx, y + h - 26, 15, C.dim, lit);
}

/** The same for the look with its pages in a row at the top (face.js). */
function rowArt(cv, x, y, w, h, t) {
    const ph = t % 7, a = ph < 0.8 ? 0 : ph < 1.1 ? (ph - 0.8) / 0.3 : ph < 5 ? 1 : Math.max(0, 1 - (ph - 5) / 0.8), ink = (k) => UI.withAlpha(C.text, k), cx = x + w / 2;
    cv.roundRect(x + 16, y + 24, w - 32, h - 90, 18, ink(0.07));
    if (a > 0.02) [54, 38, 46, 60].reduce((at, q, i) => { cv.roundRect(at, y + 48, q, 8, 4, ink((i ? 0.3 : 0.9) * a)); return at + q + 20; }, x + 42);
    cv.text('21:47', cx, y + h / 2 + 24, 84, C.text, { font: 'num', align: 'center', literal: true });
    if (ph < 1.1) { const r = 14 + 30 * (ph / 1.1); cv.arc(cx + 130, y + h / 2 + 60, r - 3, r, 0, 360, ink(0.7 * (1 - ph / 1.1))); }
    cv.text(a > 0.5 ? 'tap: the row is back' : 'after a few seconds only the clock stays', cx, y + h - 26, 15, C.dim, lit);
}

/** A thermometer falling past 3 °C, and an ice crystal growing on the road under it. */
function iceArt(cv, x, y, w, h, t) {
    const p = tri(t, 8), temp = 8 - p * 12, cx = x + 170, top = y + 40, bot = y + h - 90;
    cv.line(cx, top, cx, bot, 22, K.DARK);
    const lo = -6, hi = 10, yOf = (v) => bot - (v - lo) / (hi - lo) * (bot - top);
    const risk = M.iceRisk(temp), c = risk.level === 'none' ? C.green : risk.level === 'possible' ? C.blue : '#a0d2ff';
    cv.line(cx, bot, cx, yOf(temp), 12, c);
    cv.circle(cx, bot + 8, 20, c);
    // in a narrow picture the two marks stand left of the tube: on its right they met the ice crystal
    const lf = w < 640, m0 = lf ? cx - 60 : cx + 22, m1 = lf ? cx - 22 : cx + 60, mt = lf ? cx - 68 : cx + 70, ma = lf ? 'right' : 'left';
    cv.line(m0, yOf(3), m1, yOf(3), 2.5, C.amber);
    cv.text('3 °C', mt, yOf(3) + 5, 15, C.amber, { align: ma, literal: true });
    cv.line(m0, yOf(0), m1, yOf(0), 2.5, K.GREY);
    cv.text('0 °C', mt, yOf(0) + 5, 15, UI.look && UI.look.day ? UI.tint('#56657f') : K.GREY, { align: ma, literal: true });
    const ix = x + w - 170, iy = y + h / 2 - 20, g = risk.level === 'none' ? 0 : risk.level === 'possible' ? 0.6 : 1;
    cv.line(x + w - 300, iy + 90, x + w - 40, iy + 90, 6, '#46494f');
    if (g > 0) {
        for (let k = 0; k < 6; k++) {
            const a = k * Math.PI / 3, r = 60 * g;
            cv.line(ix, iy, ix + r * Math.cos(a), iy + r * Math.sin(a), 4, '#a0d2ff');
            cv.line(ix + r * 0.55 * Math.cos(a), iy + r * 0.55 * Math.sin(a), ix + r * 0.55 * Math.cos(a) + 16 * g * Math.cos(a + 0.8), iy + r * 0.55 * Math.sin(a) + 16 * g * Math.sin(a + 0.8), 3, '#a0d2ff');
        }
    }
    cv.text(temp.toFixed(1) + ' °C', ix, iy + 130, 26, C.text, { font: 'num', align: 'center', literal: true });
    cv.text(risk.text, ix, iy + 158, 15, c, lit);
}

/** The 12 V battery: its voltage resting, and the line that is healthy. */
function batteryArt(cv, x, y, w, h, t) {
    const cx = x + w / 2, cy = y + h / 2 - 20, bw = 220, bh = 130;
    cv.strokeRoundRect(cx - bw / 2, cy - bh / 2, bw, bh, 16, 4, K.GREY);
    cv.roundRect(cx - 70, cy - bh / 2 - 16, 34, 16, 6, K.GREY);
    cv.roundRect(cx + 36, cy - bh / 2 - 16, 34, 16, 6, K.GREY);
    const v = 12.6 + 0.15 * Math.sin(t * 1.2), f = (v - 11.8) / 1.2;
    cv.roundRect(cx - bw / 2 + 14, cy - bh / 2 + 14, Math.max(20, (bw - 28) * f), bh - 28, 10, v >= 12.4 ? C.green : C.amber);
    cv.text(v.toFixed(2) + ' V', cx, cy + bh / 2 + 50, 30, C.text, { font: 'num', align: 'center', literal: true });
    cv.text('resting: 12.4 V and more is healthy, under 12.2 V charge it', cx, y + h - 26, 15, C.dim, lit);
}

/**
 * The high-voltage battery: a flat pack of cells under the floor, filling from where the charge began towards the
 * charge target (the white line), the charge in % under it. No words, so it reads the same in every language.
 */
function packArt(cv, x, y, w, h, t) {
    const cx = x + w / 2, cy = y + h / 2 - 24, bw = Math.min(380, w - 80), bh = 120, n = 8, p = 12, g = 6;
    const x0 = cx - bw / 2, y0 = cy - bh / 2, cw = (bw - 2 * p - (n - 1) * g) / n;
    const from = 37, to = 80, soc = from + (to - from) * ease(Math.min(1, ((t / 9) % 1) * 1.25));
    cv.strokeRoundRect(x0, y0, bw, bh, 18, 4, K.GREY);
    cv.roundRect(x0 + bw + 5, cy - 22, 10, 44, 5, K.GREY);
    for (let i = 0; i < n; i++) {
        const lo = i * 100 / n, f = Math.max(0, Math.min(1, (soc - lo) / (100 / n))), ix = x0 + p + i * (cw + g);
        cv.roundRect(ix, y0 + p, cw, bh - 2 * p, 7, K.DARK);
        if (f > 0.08) cv.roundRect(ix, y0 + p, Math.max(8, cw * f), bh - 2 * p, 7, lo + 100 / n <= from ? UI.withAlpha(C.green, 0.55) : C.green);
    }
    const tx = x0 + p + (bw - 2 * p) * to / 100;
    cv.fillRect(tx - 1, y0 - 10, 3, bh + 20, C.text);
    // the bolt above the pack, steady: this is the battery that takes the charge
    const bx = cx, by = y0 - 46;
    cv.stroke([[bx + 8, by - 24], [bx - 10, by + 2], [bx + 2, by + 2], [bx - 8, by + 26], [bx + 12, by - 4], [bx, by - 4], [bx + 8, by - 24]], 3, C.green);
    cv.text(Math.round(soc) + ' %', cx, y0 + bh + 54, 30, C.text, { font: 'num', align: 'center', literal: true });
    cv.text('+' + Math.round(soc - from) + ' %', cx, y0 + bh + 84, 18, C.green, { font: 'bold', align: 'center', literal: true });
}

/** Range: a road running away, the fuel needle falling slowly. */
function rangeArt(cv, x, y, w, h, t) {
    const cx = x + w / 2, hz = y + 70, base = y + h - 60;
    cv.stroke([[cx - 220, base], [cx - 10, hz]], 4, K.GREY);
    cv.stroke([[cx + 220, base], [cx + 10, hz]], 4, K.GREY);
    for (let k = 0; k < 5; k++) {
        const f = ((t * 0.5 + k / 5) % 1), q = f * f, yy = hz + (base - hz) * q;
        cv.line(cx, yy, cx, yy + 6 + 24 * q, 3 + 4 * q, C.amber);
    }
    const g = 0.75 - 0.25 * tri(t, 10), a = -60 + 120 * g, gx = x + w - 120, gy = y + 150;
    cv.arc(gx, gy, 52, 58, -60, 60, K.DARK, { round: true });
    cv.line(gx, gy, gx + 48 * Math.sin(a * Math.PI / 180), gy - 48 * Math.cos(a * Math.PI / 180), 4, C.orange);
    cv.circle(gx, gy, 6, C.orange);
    cv.text('E', gx - 52, gy + 22, 14, C.dim, lit);
    cv.text('F', gx + 52, gy + 22, 14, C.dim, lit);
}

/** The car from above: doors swing open and shut, the windows, the lock. */
function doorsArt(cv, x, y, w, h, t) {
    const cx = x + w / 2, cy = y + h / 2 - 10, k = Math.min(0.95, (h - 60) / 320), side = 63 * 0.84 * k;
    UI.carTop(cv, cx, cy, k);
    const open = ease(tri(t, 4)), drv = UI.rhd() ? 1 : -1;
    // the four doors along the sides (front from -52, rear from 8, as long as the cabin); the driver's swings open
    [[drv, -52], [-drv, -52], [drv, 8], [-drv, 8]].forEach((d, i) => {
        const ang = (i === 0 ? open : 0) * 0.9, hx = cx + d[0] * side, hy = cy + d[1] * k, L = 56 * k;
        cv.line(hx, hy, hx + d[0] * L * Math.sin(ang), hy + L * Math.cos(ang), 5, i === 0 && open > 0.1 ? C.amber : C.green);
    });
    const locked = open < 0.05;
    cv.text(locked ? 'all closed, locked' : 'driver door open', cx, y + h - 26, 16, locked ? C.green : C.amber, { font: 'bold', align: 'center', literal: true });
}

/**
 * The car from above with what is open now (owner, 2026-11-27 00:00: the Glance card draws it, as the help does):
 * st = { doors: ['driver', ...] open ones, hood, trunk: true open / false shut / null not reported }. Shut is green,
 * open amber and swung out; a part the car does not report is not drawn in colour.
 */
function carState(cv, cx, cy, k, st) {
    st = st || {};
    const side = 63 * 0.84 * k, open = st.doors || [], drv = UI.rhd() ? 1 : -1;      // the driver's side: Settings, All apps
    UI.carTop(cv, cx, cy, k);
    [['driver', drv, -52], ['passenger', -drv, -52], ['driver rear', drv, 8], ['passenger rear', -drv, 8]].forEach((d) => {
        const o = open.indexOf(d[0]) >= 0, ang = o ? 0.9 : 0, hx = cx + d[1] * side, hy = cy + d[2] * k, L = 56 * k;
        cv.line(hx, hy, hx + d[1] * L * Math.sin(ang), hy + L * Math.cos(ang), 5, o ? C.amber : C.green);
    });
    // the bonnet seam at the front and the boot lid at the back, lifted when open
    const lid = (y0, dir, isOpen) => {
        if (isOpen == null) return;
        const w = 44 * 0.84 * k;
        if (isOpen) cv.stroke([[cx - w, cy + y0 * k], [cx - w * 0.8, cy + (y0 + dir * 26) * k], [cx + w * 0.8, cy + (y0 + dir * 26) * k], [cx + w, cy + y0 * k]], 4, C.amber);
        else cv.line(cx - w, cy + y0 * k, cx + w, cy + y0 * k, 4, C.green);
    };
    lid(-92, -1, st.hood);
    lid(112, 1, st.trunk);
}

/** A seat and a steering wheel with heat rising, its level bars filling. */
function heatArt(cv, x, y, w, h, t) {
    const sx = x + 170, sy = y + h / 2 + 40;
    cv.stroke([[sx - 50, sy], [sx + 40, sy], [sx + 60, sy - 10]], 10, K.GREY);
    cv.stroke([[sx - 50, sy], [sx - 70, sy - 130], [sx - 60, sy - 150]], 10, K.GREY);
    for (let k = 0; k < 3; k++) {
        const p = (t * 0.7 + k / 3) % 1, yy = sy - 30 - p * 120;
        cv.stroke([[sx - 20 + k * 22, yy + 20], [sx - 14 + k * 22, yy + 10], [sx - 20 + k * 22, yy]], 3, [255, 128, 40, Math.round(220 * (1 - p))]);
    }
    const lvl = 1 + Math.floor(t / 1.5) % 3;
    for (let k = 0; k < 3; k++) cv.roundRect(sx - 60 + k * 44, sy + 40, 36, 10, 5, k < lvl ? C.orange : K.DARK);
    const wx = x + w - 170, wy = y + h / 2 - 10;
    cv.arc(wx, wy, 64, 72, 0, 360, K.GREY);
    cv.line(wx - 66, wy, wx + 66, wy, 8, K.GREY);
    cv.line(wx, wy, wx, wy + 66, 8, K.GREY);
    cv.arc(wx, wy, 64, 72, -100 + t * 40 % 360, -40 + t * 40 % 360, C.orange, { round: true });
    cv.text('seat level ' + lvl, sx, y + h - 26, 15, C.dim, lit);
    cv.text('wheel on', wx, y + h - 26, 15, C.orange, lit);
}

/** A key of the wheel held: its ring fills, and the page beside it turns. */
function keyArt(cv, x, y, w, h, t) {
    const ph = t % 6, down = ph > 0.8 && ph < 3, p = down ? Math.min(1, (ph - 0.8) / 2) : 0, next = ph >= 3 && ph < 5.6;
    const wx = x + 170, wy = y + h / 2 - 10, px = x + w - 330, py = wy - 80;
    if (UI.look && UI.look.black) {
        // the black look: the wheel as fine lines at the left, beside it what the screen shows: the time, then the page after it
        const r = Math.min(70, w * 0.15), ax = x + Math.max(r + 24, w * 0.24), ink = UI.blackInk(0.45), tx = x + w * 0.7;
        cv.arc(ax, wy, r - 2, r, 0, 360, ink);
        cv.strokeRoundRect(ax - r * 0.42, wy - r * 0.3, r * 0.84, r * 0.66, 10, 2, ink);
        cv.line(ax - r, wy, ax - r * 0.42, wy, 2, ink); cv.line(ax + r * 0.42, wy, ax + r, wy, 2, ink); cv.line(ax, wy + r * 0.36, ax, wy + r, 2, ink);
        cv.circle(ax - r * 0.72, wy, 8, down ? UI.stateInk('warm') : UI.blackInk(0.7));
        if (p > 0) cv.arc(ax - r * 0.72, wy, 13, 16, -90, -90 + 360 * p, UI.stateInk('warm'), { round: true });
        if (next) {
            cv.text(UI.litText('Glance'), tx, wy - 26, 17, UI.blackInk(0.82), { font: 'label', align: 'center', literal: true });
            cv.text('12.6 V', tx, wy + 22, 40, UI.blackInk(), { font: 'light', align: 'center', literal: true });
        } else cv.text('21:47', tx, wy + 20, 56, UI.blackInk(), { font: 'light', align: 'center', literal: true });
        cv.text(down ? 'hold for 2 s' : next ? 'the next page' : 'a key you pick', x + w / 2, y + h - 26, 15, down || next ? UI.stateInk('warm') : UI.blackInk(0.82), lit);
        return;
    }
    cv.arc(wx, wy, 96, 106, 0, 360, K.GREY);
    cv.roundRect(wx - 44, wy - 30, 88, 66, 18, K.DARK);
    cv.line(wx - 100, wy, wx - 44, wy, 10, K.GREY);
    cv.line(wx + 44, wy, wx + 100, wy, 10, K.GREY);
    cv.line(wx, wy + 36, wx, wy + 100, 10, K.GREY);
    cv.circle(wx - 72, wy, 13, down ? C.orange : K.DARK);
    if (p > 0) cv.arc(wx - 72, wy, 20, 25, -90, -90 + 360 * p, C.orange, { round: true });
    cv.roundRect(px, py, 280, 160, 18, K.DARK);
    if (next) {
        for (let k = 0; k < 4; k++) cv.roundRect(px + 20 + (k % 2) * 124, py + 20 + Math.floor(k / 2) * 64, 114, 54, 10, k ? K.GREY : C.orange);
    } else cv.text('21:47', px + 140, py + 100, 62, C.text, { font: 'num', align: 'center', literal: true });
    cv.text(down ? 'hold for 2 s' : next ? 'the next page' : 'a key you pick', x + w / 2, y + h - 26, 15, down || next ? C.orange : C.dim, lit);
}

/** The climate: a fan turning at its blower level, cold or warm air. */
function climateArt(cv, x, y, w, h, t) {
    const cx = x + w / 2, cy = y + h / 2 - 20;
    cv.arc(cx, cy, 86, 92, 0, 360, K.GREY);
    for (let k = 0; k < 5; k++) {
        const a = t * 4 + k * 1.2566;
        cv.stroke([[cx, cy], [cx + 40 * Math.cos(a), cy + 40 * Math.sin(a)], [cx + 70 * Math.cos(a + 0.4), cy + 70 * Math.sin(a + 0.4)]], 6, K.GREY);
    }
    cv.circle(cx, cy, 10, C.orange);
    for (let k = 0; k < 4; k++) {
        const p = (t * 0.8 + k / 4) % 1;
        cv.circle(cx + 130 + p * 120, cy - 30 + k * 20, 6, [255, 186, 70, Math.round(230 * (1 - p))]);
    }
    cv.text('climate on, A/C off, fan 3', cx, y + h - 26, 15, C.dim, lit);
}

/** Today: the distance line climbing drive by drive. */
function dayArt(cv, x, y, w, h, t) {
    const x0 = x + 60, x1 = x + w - 40, y0 = y + 40, y1 = y + h - 70, p = (t / 5) % 1;
    cv.line(x0, y1, x1, y1, 2, K.DARK);
    cv.line(x0, y0, x0, y1, 2, K.DARK);
    const pts = [];
    const steps = [[0, 0], [0.12, 0], [0.22, 0.33], [0.45, 0.33], [0.52, 0.48], [0.78, 0.48], [0.92, 1]];
    for (let i = 0; i < steps.length; i++) {
        if (steps[i][0] > p) break;
        pts.push([x0 + steps[i][0] * (x1 - x0), y1 - steps[i][1] * (y1 - y0)]);
    }
    if (pts.length > 1) UI.curve(cv, pts, 4, C.orange);
    cv.text('distance so far today, one step per drive', x + w / 2, y + h - 26, 15, C.dim, lit);
}

/** This drive: a car moving along a route, the distance counting up. */
function driveArt(cv, x, y, w, h, t) {
    const p = (t / 6) % 1, pts = [];
    for (let k = 0; k <= 20; k++) pts.push([x + 60 + k * (w - 120) / 20, y + h / 2 + 50 * Math.sin(k / 3)]);
    UI.curve(cv, pts, 6, K.DARK);
    const n = Math.max(2, Math.round(p * 20) + 1);
    UI.curve(cv, pts.slice(0, n), 6, C.orange);
    const q = pts[n - 1];
    cv.circle(q[0], q[1], 11, C.text);
    cv.text((42.6 * p).toFixed(1) + ' km', x + w / 2, y + 60, 34, C.text, { font: 'num', align: 'center', literal: true });
    cv.text('from the moment the car moves until it stood for 3 minutes', x + w / 2, y + h - 26, 15, C.dim, lit);
}

/** The valet log: a speed trace running along, the part over the limit line in orange, the top speed and the count. */
function valetArt(cv, x, y, w, h, t) {
    const p = (t / 6) % 1, N = 40, lim = 45, x0 = x + 110, x1 = x + w - 60, base = y + h - 70, top = y + 110;
    const sp = (k) => 30 + 26 * Math.sin(k / 4.2) + 8 * Math.sin(k / 1.7);
    const yOf = (v) => base - (v / 80) * (base - top);
    const pts = [];
    for (let k = 0; k <= N; k++) pts.push([x0 + k * (x1 - x0) / N, yOf(sp(k))]);
    const x0l = x + 110;
    cv.line(x0l, yOf(lim), x1, yOf(lim), 2, K.GREY);
    cv.text(String(lim), x0l - 10, yOf(lim) + 5, 15, C.dim, { align: 'right', literal: true });
    UI.curve(cv, pts, 4, K.DARK);
    const n = Math.max(2, Math.round(p * N) + 1);
    let peak = 0, over = 0, was = false;
    for (let k = 0; k < n; k++) {
        const v = sp(k), on = v > lim;
        peak = Math.max(peak, v);
        if (on && !was) over++;
        was = on;
        if (k) cv.line(pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1], 5, on || sp(k - 1) > lim ? C.orange : C.text);
    }
    const q = pts[n - 1];
    cv.circle(q[0], q[1], 9, C.text);
    cv.text('top ' + Math.round(peak) + ' km/h', x + w / 2 - 110, y + 58, 28, C.text, { font: 'num', align: 'center', literal: true });
    cv.text('over the limit: ' + over, x + w / 2 + 120, y + 58, 28, over ? C.orange : C.text, { font: 'num', align: 'center', literal: true });
    cv.text('noted while the valet log is on, shown after your PIN', x + w / 2, y + h - 26, 15, C.dim, lit);
}

/* ---------- the weather's pictures (weather.js sky()) ---------- */

const SUN_N = '#ffc24b', MOON_N = '#dfe7f2', WET_N = '#5db4ff', FLAKE_N = '#eaf4ff', BOLT_N = '#ffd84a';
// on the light page of the black look the pale cloud, the snow and the fog would vanish: deeper inks there
const lightPage = () => !!(UI.look && UI.look.day);
const SKY = { get SUN() { return lightPage() ? '#f0a000' : SUN_N; }, get MOON() { return lightPage() ? '#7f93b3' : MOON_N; }, get WET() { return lightPage() ? '#1f7fd6' : WET_N; },
    get FLAKE() { return lightPage() ? '#3f6aa6' : FLAKE_N; }, get BOLT() { return lightPage() ? '#e0a800' : BOLT_N; },
    body(storm) { return lightPage() ? (storm ? '#5f6f88' : '#8fa3bf') : storm ? '#9fb0c8' : '#dbe5f1'; }, get FOG() { return lightPage() ? '#6f84a3' : '#dbe5f1'; } };
/** A cloud s wide round (cx, cy), all of one colour: three rounds on a flat foot. */
function cloud(cv, cx, cy, s, c) {
    cv.circle(cx - 0.24 * s, cy + 0.04 * s, 0.17 * s, c);
    cv.circle(cx - 0.02 * s, cy - 0.08 * s, 0.24 * s, c);
    cv.circle(cx + 0.24 * s, cy + 0.02 * s, 0.19 * s, c);
    cv.roundRect(cx - 0.41 * s, cy, 0.84 * s, 0.21 * s, 0.1 * s, c);
}
/** The sun, or at night the moon, of radius r. */
function sunMoon(cv, cx, cy, r, night) {
    if (night) {
        // a crescent: the outer edge round, the inner one a flatter curve
        const pts = [], a = (d) => d * Math.PI / 180;
        for (let i = 0; i <= 20; i++) { const q = a(-60 + 240 * i / 20); pts.push([cx + r * Math.cos(q), cy + r * Math.sin(q)]); }
        const p0 = pts[20], p1 = pts[0];
        for (let i = 1; i < 14; i++) { const k = i / 14, b = Math.sin(k * Math.PI) * r * 0.42; pts.push([p0[0] + (p1[0] - p0[0]) * k - b * 0.5, p0[1] + (p1[1] - p0[1]) * k + b * 0.87]); }
        cv.fill(pts, SKY.MOON);
        return;
    }
    cv.circle(cx, cy, r, SKY.SUN);
    for (let i = 0; i < 8; i++) {
        const q = i * Math.PI / 4;
        cv.line(cx + Math.cos(q) * r * 1.38, cy + Math.sin(q) * r * 1.38, cx + Math.cos(q) * r * 1.74, cy + Math.sin(q) * r * 1.74, Math.max(2, r * 0.18), SKY.SUN);
    }
}
function flake(cv, cx, cy, r) {
    for (let i = 0; i < 3; i++) { const q = i * Math.PI / 3 + Math.PI / 6; cv.line(cx - Math.cos(q) * r, cy - Math.sin(q) * r, cx + Math.cos(q) * r, cy + Math.sin(q) * r, Math.max(1.6, r * 0.34), SKY.FLAKE); }
}
/** One sky, s wide round (cx, cy): sun, partly, cloud, fog, drizzle, rain, sleet, snow, showers or storm. */
function sky(cv, art, cx, cy, s, night) {
    const body = SKY.body(art === 'storm'), wet = art !== 'cloud' && art !== 'partly' && art !== 'sun';
    if (art === 'sun') return sunMoon(cv, cx, cy, s * (night ? 0.32 : 0.24), night);
    if (art === 'partly' || art === 'showers') sunMoon(cv, cx + s * 0.2, cy - s * (wet ? 0.28 : 0.2), s * (night ? 0.2 : 0.16), night);
    const y = cy - (wet ? 0.14 * s : -0.02 * s);
    cloud(cv, cx, y, s, body);
    const drop = (x, len) => cv.line(cx + x * s + 0.04 * s, cy + 0.16 * s, cx + (x - 0.02) * s - len * 0.2 * s, cy + (0.16 + len) * s, Math.max(2, s * 0.05), SKY.WET);
    if (art === 'fog') [0.17, 0.28, 0.39].forEach((q, i) => cv.line(cx + (i === 1 ? -0.3 : -0.38) * s, cy + q * s, cx + (i === 1 ? 0.4 : 0.3) * s, cy + q * s, Math.max(2, s * 0.05), SKY.FOG));
    else if (art === 'drizzle') [-0.2, 0.04, 0.28].forEach((x) => drop(x, 0.1));
    else if (art === 'rain' || art === 'showers') [-0.24, -0.04, 0.16, 0.34].forEach((x, i) => drop(x, i % 2 ? 0.26 : 0.2));
    else if (art === 'sleet') { drop(-0.2, 0.22); drop(0.32, 0.22); flake(cv, cx + 0.05 * s, cy + 0.29 * s, s * 0.09); }
    else if (art === 'snow') [[-0.22, 0.24], [0.04, 0.34], [0.28, 0.24]].forEach((q) => flake(cv, cx + q[0] * s, cy + q[1] * s, s * 0.09));
    else if (art === 'storm') {
        cv.fill([[0.06, 0.1], [-0.12, 0.3], [-0.01, 0.3], [-0.08, 0.48], [0.16, 0.23], [0.04, 0.23], [0.16, 0.1]].map((q) => [cx + q[0] * s, cy + q[1] * s]), SKY.BOLT);
        drop(-0.24, 0.2); drop(0.32, 0.2);
    }
    return undefined;
}
/** The popup's picture: a week going by, one sky after another over the days' high and low. */
function weatherArt(cv, x, y, w, h, t) {
    const list = ['sun', 'partly', 'rain', 'storm', 'snow'], hi = [21, 18, 13, 11, 2], lo = [12, 11, 8, 6, -3], n = list.length;
    const k = Math.floor((t || 0) / 1.4) % n, cw = w / n, top = y + h * 0.34, bh = h * 0.3;
    const at = (v) => top + h * 0.2 + bh * (22 - v) / 26;
    list.forEach((a, i) => {
        const cx = x + cw * (i + 0.5), on = i === k, s = Math.min(cw * 0.78, h * 0.34) * (on ? 1.12 : 0.9);
        sky(cv, a, cx, y + h * 0.24, s, false);
        cv.roundRect(cx - 5, at(hi[i]), 10, Math.max(12, at(lo[i]) - at(hi[i])), 5, on ? C.orange : K.DARK);
        cv.text(String(hi[i]), cx, at(hi[i]) - 10, on ? 22 : 18, on ? C.text : C.dim, { font: 'bold', align: 'center', literal: true });
        cv.text(String(lo[i]), cx, at(lo[i]) + 24, 16, C.dim, lit);
    });
}

module.exports = { rowArt, sky, weatherArt, carState, slotsArt, nightArt, brightArt, colonArt, menuArt, iceArt, batteryArt, packArt, rangeArt, doorsArt, heatArt, keyArt, climateArt, dayArt, driveArt, valetArt };
