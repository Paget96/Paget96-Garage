// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The Efficiency page (I87, economy.js): the most economical speed this car showed, what it burns at each steady speed,
 * and what a slope, the temperature and the driving mode change.
 *
 *   pageEconomy(cv, m, { U, info, cornerOff })      U: the units, info: INFO
 */
function lib() { try { return require('./garage_ui'); } catch (e) { return require('../../lib/ui'); } }
const UI = lib(), C = UI.C, BAND = require('./economy').BAND;
const T = UI.CONTENT_TOP, L = UI.MARGIN, R = UI.W - UI.MARGIN;
const isNum = (x) => typeof x === 'number' && isFinite(x);
const ltext = (cv, s, x, y, size, c, font, w) => UI.fitText(cv, s, x, y, size, c, { font: font || 'label', literal: true }, w);
const rtext = (cv, s, x, y, size, c, font) => cv.text(s, x, y, size, c, { align: 'right', font: font || 'label', literal: true });
const MOST = 13;               // the speeds shown at once
let againAt = 0;               // Start over asks for a second tap within 5 s

const KIND = { slope: 'Slope', temp: 'Outside', mode: 'Driving mode' };
const SLOPES = { h: 'Uphill', f: 'Flat road', d: 'Downhill' }, ORDER = { slope: ['h', 'f', 'd'], temp: ['c', 'm', 'w'] };
const SCOPE = { now: 'In this driving mode and at this temperature, on a flat road.', mode: 'In this driving mode, at any temperature, on a flat road.', all: 'In every driving mode and temperature so far, on a flat road.' };

function pageEconomy(cv, m, o) {
    const U = o.U, e = m.economyView(), H = UI.hh(), lw = UI.pw(560), x = L + lw + 14, w = R - x, now = m.lastT || Date.now();
    const unit = U.imp ? 'mpg' : 'l/100 km', burn = (p) => (U.imp ? (p > 0 ? 235.215 / p : null) : p), show = (p) => { const b = burn(p); return isNum(b) && b < 1000 ? b.toFixed(1) : '--'; };
    const range = (v) => Math.round(U.speed(v)) + ' to ' + Math.round(U.speed(v + BAND)) + ' ' + U.speedU;
    // left: the answer
    UI.card(cv, L, T, lw, H, 'Most economical speed', { info: o.info.economy });
    let y = T + 108;
    const para = (s, size, col, max) => { const ls = UI.wrap(cv, s, size, lw - 44).slice(0, max || 3); ls.forEach((ln, i) => ltext(cv, ln, L + 22, y + i * (size + 6), size, col, null, lw - 44)); y += ls.length * (size + 6); };
    if (e.best) {
        ltext(cv, range(e.best.v), L + 22, y, 44, C.green, 'bold', lw - 44); y += 44;
        ltext(cv, show(e.best.per100) + ' ' + unit + (e.best.gear ? ', best in gear ' + e.best.gear : ''), L + 22, y, 24, C.text, 'bold', lw - 44); y += 34;
        para(SCOPE[e.scope], 16, C.soft); y += 22;
        // the speed driven now against it
        const v = m.v.speed, b = isNum(v) ? e.bands.filter((q) => v >= q.v && v < q.v + BAND)[0] : null;
        if (b) {
            const more = (b.per100 / e.best.per100 - 1) * 100;
            ltext(cv, 'At your speed now', L + 22, y, 16, C.dim); y += 32;
            ltext(cv, show(b.per100) + ' ' + unit + (b === e.best ? ', the best there is' : ', ' + Math.max(1, Math.round(more)) + ' % more fuel'), L + 22, y, 22, b === e.best ? C.green : C.amber, 'bold', lw - 44); y += 30;
            if (b.gear && isNum(m.v.gear) && b.gear !== m.v.gear) { ltext(cv, 'Gear ' + b.gear + ' burned least here.', L + 22, y, 16, C.soft, null, lw - 44); y += 24; }
        }
    } else {
        ltext(cv, 'Still learning', L + 22, y, 44, C.dim, 'bold', lw - 44); y += 40;
        para('Hold a steady speed for a few minutes at different speeds, with the engine warm and Datalog on the screen.', 18, C.soft, 4); y += 14;
        ltext(cv, 'Speeds still needed: ' + e.learning, L + 22, y, 18, C.amber, 'bold', lw - 44);
    }
    const by = UI.bottom() - 58, sure = now - againAt < 5000 && now >= againAt;
    let bw = 0;
    if (!m.isDemo() && e.km > 0) bw = UI.button(cv, L + 22, by, sure ? 'Tap again' : 'Start over', () => { if (sure) { m.economy().clear(); againAt = 0; } else againAt = now; }, { key: 'dlecoclear' }) + 14;
    const foot = UI.wrap(cv, 'Learned from ' + (U.mph ? Math.round(e.km * 0.621371) + ' miles' : Math.round(e.km) + ' km') + ' of steady driving. Always within the speed limit.', 14, lw - 44 - bw).slice(0, 3);
    foot.forEach((ln, i) => ltext(cv, ln, L + 22 + bw, UI.bottom() - 18 - (foot.length - 1 - i) * 18, 14, C.dim));
    // right, top: what each steady speed burned
    const h1 = Math.round((H - 14) * 0.6), y2 = T + h1 + 14, h2 = H - h1 - 14;
    UI.card(cv, x, T, w, h1, 'Fuel use at a steady speed, ' + unit, { info: o.info.economyBars });
    let bs = e.bands;
    if (bs.length > MOST) { const i = e.best ? bs.indexOf(e.best) : 0, a = Math.max(0, Math.min(bs.length - MOST, i - 4)); bs = bs.slice(a, a + MOST); }
    if (!bs.length) ltext(cv, 'Nothing yet. A speed shows after 1 km at it.', x + 22, T + 104, 18, C.dim, null, w - 44);
    else {
        const vals = bs.map((b) => burn(b.per100)).map((q) => (isNum(q) ? q : 0)), top = Math.max.apply(null, vals) * 1.05 || 1, x0 = x + 22, base = T + h1 - 56, room = base - (T + 106);
        const pitch = Math.min(110, (w - 44) / bs.length), bar = Math.min(64, pitch - 10);
        bs.forEach((b, i) => {
            const bx = x0 + i * pitch, bh = Math.max(4, UI.glide('dleco|' + b.v, vals[i] / top) * room), on = e.best && b.v === e.best.v, here = isNum(m.v.speed) && m.v.speed >= b.v && m.v.speed < b.v + BAND;
            cv.roundRect(bx, base - bh, bar, bh, 8, on ? C.green : UI.withAlpha(C.blue, here ? 0.95 : 0.55));
            cv.text(show(b.per100), bx + bar / 2, base - bh - 9, 16, on ? C.green : C.text, { font: 'bold', align: 'center', literal: true });
            cv.text(String(Math.round(U.speed(b.v))), bx + bar / 2, base + 22, 16, here ? C.text : C.soft, { font: here ? 'bold' : 'label', align: 'center', literal: true });
            if (b.gear) cv.text('G' + b.gear, bx + bar / 2, base + 42, 14, C.dim, { align: 'center', literal: true });
        });
        cv.fillRect(x0, base, w - 44, 1, C.hair);
        ltext(cv, 'From this speed on, ' + U.speedU, x + 22, T + 74, 14, C.dim, null, w - 44);
    }
    // right, bottom: what else changes it, at the best speed
    UI.card(cv, x, y2, w, h2, 'What changes it', { info: o.info.economyChange });
    const kinds = ['slope', 'temp', 'mode'].filter((k) => e.change.some((c) => c.kind === k));
    if (!kinds.length) { UI.wrap(cv, 'Shows once the best speed was driven on another slope, at another temperature or in another driving mode.', 16, w - 44).slice(0, 3).forEach((ln, i) => ltext(cv, ln, x + 22, y2 + 76 + i * 22, 16, C.dim, null, w - 44)); return; }
    const cw = (w - 44 - (kinds.length - 1) * 30) / kinds.length, t5 = Math.round(U.temp(5)), t20 = Math.round(U.temp(20));
    const names = { c: 'Under ' + t5 + ' ' + U.tempU, m: t5 + ' to ' + t20 + ' ' + U.tempU, w: 'Over ' + t20 + ' ' + U.tempU };
    kinds.forEach((k, i) => {
        const cx = x + 22 + i * (cw + 30), rows = e.change.filter((c) => c.kind === k);
        if (ORDER[k]) rows.sort((a, b) => ORDER[k].indexOf(a.key) - ORDER[k].indexOf(b.key)); else rows.sort((a, b) => a.per100 - b.per100);
        ltext(cv, KIND[k], cx, y2 + 70, 15, C.dim, 'bold', cw);
        const pitch = Math.min(28, (h2 - 100) / Math.max(1, Math.min(4, rows.length) - 1 || 1));
        rows.slice(0, 4).forEach((r, j) => {
            const v = show(r.per100), ry = y2 + 98 + j * pitch;
            rtext(cv, v, cx + cw, ry, 17, C.text, 'bold');
            ltext(cv, k === 'slope' ? SLOPES[r.key] : k === 'temp' ? names[r.key] : r.key, cx, ry, 16, C.soft, null, cw - cv.textWidth(v, 17, { font: 'bold', literal: true }) - 12);
        });
    });
}

module.exports = { pageEconomy, KIND, SLOPES, ORDER, SCOPE, BAND };
