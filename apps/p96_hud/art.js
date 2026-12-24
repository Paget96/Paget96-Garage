// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The HUD's own explanations (info popups and How to use): the real picture on the glass (preview.js) with the demo
 * drive in it, ten pictures a second. Each is draw(cv, x, y, w, h, t), t in seconds.
 */
function ui() { try { return require('./garage_ui'); } catch (e) { return require('../../lib/ui'); } }
const UI = ui(), C = UI.C;
const H = require('./hud-draw');
const PV = require('./preview');
const demo = require('./demo');
const SP = require('./sport');
const MU = require('./music');
const ease = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
const say = (cv, s, x, y, c) => cv.text(s, x, y, 17, c || C.soft, { font: 'bold', align: 'center', literal: true });
const frame = (t, layout) => Object.assign(demo.frameAt(Math.floor(t * 10) * 100), { layout: layout });
/** The glass in the box, 16 to 9, and where it is: { x, y, w, h }. */
function glass(x, y, w, h) { const gw = Math.min(w, (h - 60) * 1.5), gh = gw / 1.5; return { x: x + (w - gw) / 2, y: y + Math.max(0, (h - 50 - gh) / 2), w: gw, h: gh }; }
const PLACE = { cx: 0.5, cy: 0.56, s: 0.8 }, NONE = { cx: 0.5, cy: 0.56, s: 0 };

/** Our picture while driving; a call comes, it steps aside, and is back after it. */
function glassArt(cv, x, y, w, h, t) {
    const p = t % 9, call = p > 4.5 && p < 7.2, g = glass(x, y, w, h);
    PV.draw(cv, g.x, g.y, g.w, g.h, call ? { layout: 'minimal' } : frame(t, 'drive'), call ? NONE : PLACE);
    if (call) {
        const k = ease((p - 4.5) * 3) * ease((7.2 - p) * 3), bw = Math.min(230, g.w * 0.6), bx = g.x + (g.w - bw) / 2, by = g.y + g.h * 0.46;
        cv.roundRect(bx, by, bw, 58, 12, [8, 18, 32, Math.round(190 * k)]);
        cv.circle(bx + 32, by + 29, 14, UI.withAlpha(C.green, k));
        cv.text('Incoming call', bx + 58, by + 36, 18, UI.withAlpha('#ffffff', k), { font: 'bold', literal: true });
    }
    say(cv, call ? 'a call comes first: our picture steps aside' : p >= 7.2 ? 'and it is back' : 'only light on the glass', x + w / 2, y + h - 14, call ? C.amber : C.soft);
}
/** The layouts one after the other. */
const WAYS = [['target', 'Target', 'the revs run to the next gear'], ['wings', 'Wings', 'two blades close in on the gear'], ['tape', 'Tape', 'the scale slides under a fixed mark'], ['arc', 'Arc', 'a dial, the others around it'], ['horizon', 'Horizon', 'a wide sweep over your first value'], ['frame', 'Frame', 'one line is every value\'s scale'], ['drive', 'Drive', 'the gear, your values, the revs'], ['track', 'Track', 'shift lights, the lap and its delta'], ['turn', 'Turn', 'the next turn while a route runs'], ['minimal', 'Minimal', 'the gear and the speed']];
function layoutArt(cv, x, y, w, h, t) {
    const k = Math.floor(t / 4) % WAYS.length, n = Math.ceil(WAYS.length / 2), g = glass(x, y + 80, w, h - 80), cw = (w - 10 * (n - 1)) / n;
    WAYS.forEach((q, i) => {
        const cx = x + (i % n) * (cw + 10), cy = y + 4 + Math.floor(i / n) * 38;
        cv.roundRect(cx, cy, cw, 32, 8, UI.withAlpha(i === k ? C.accent : C.text, i === k ? 0.2 : 0.07));
        UI.fitText(cv, q[1], cx + cw / 2, cy + 22, 15, i === k ? C.accent : C.soft, { font: 'bold', align: 'center', literal: true }, cw - 10);
    });
    PV.draw(cv, g.x, g.y, g.w, g.h, frame(t, WAYS[k][0]), PLACE);
    say(cv, WAYS[k][2], x + w / 2, y + h - 14);
}
/** Moved and made smaller step by step, as the buttons do, until all of it is in view. */
const STEPS = [[0.6, 0.38, 0.8, 'too high and too far right'], [0.55, 0.38, 0.8, 'left'], [0.5, 0.38, 0.8, 'left'], [0.5, 0.47, 0.8, 'down'], [0.5, 0.56, 0.8, 'down'], [0.5, 0.56, 0.72, 'smaller'], [0.5, 0.56, 0.72, 'all of it in view'], [0.5, 0.56, 0.72, 'all of it in view'], [0.5, 0.56, 0.72, 'all of it in view']];
function positionArt(cv, x, y, w, h, t) {
    const i = Math.floor(t / 1.1) % STEPS.length, s = STEPS[i], g = glass(x, y, w, h), done = i >= 6;
    PV.draw(cv, g.x, g.y, g.w, g.h, frame(t, 'drive'), { cx: s[0], cy: s[1], s: s[2] });
    const fw = g.w * s[2], fh = fw * H.IH / H.IW;
    cv.strokeRoundRect(g.x + g.w * s[0] - fw / 2, g.y + g.h * s[1] - fh / 2, fw, fh, 8, 2, UI.withAlpha(done ? C.green : C.amber, 0.9));
    say(cv, s[3], x + w / 2, y + h - 14, done ? C.green : C.amber);
}

/** The three sport layouts, each by day and then by night. */
function sportArt(cv, x, y, w, h, t) {
    const k = Math.floor(t / 6) % 3, night = t % 6 >= 3, g = glass(x, y, w, h);
    PV.draw(cv, g.x, g.y, g.w, g.h, Object.assign(frame(t, WAYS[k][0]), { night: night, pulse: SP.pulseOf(t * 1000) }), PLACE);
    say(cv, WAYS[k][1], x + w / 2 - 60, y + h - 14, C.accent);
    say(cv, night ? 'by night' : 'by day', x + w / 2 + 60, y + h - 14);
}
/** The three layouts of the driver's own values, each by day and then by night. */
function valuesArt(cv, x, y, w, h, t) {
    const k = 3 + Math.floor(t / 6) % 3, night = t % 6 >= 3, g = glass(x, y, w, h);
    PV.draw(cv, g.x, g.y, g.w, g.h, Object.assign(frame(t, WAYS[k][0]), { night: night, pulse: SP.pulseOf(t * 1000) }), PLACE);
    say(cv, WAYS[k][1], x + w / 2 - 60, y + h - 14, C.accent);
    say(cv, night ? 'by night' : 'by day', x + w / 2 + 60, y + h - 14);
}
/** One layout on its own. */
const layoutOf = (id) => function (cv, x, y, w, h, t) {
    const g = glass(x, y, w, h), k = WAYS.findIndex((q) => q[0] === id);
    PV.draw(cv, g.x, g.y, g.w, g.h, frame(t, WAYS[k][0]), PLACE);
    say(cv, WAYS[k][2], x + w / 2, y + h - 14);
};
/** A plug-in hybrid with the engine off: the electric power in place of the revs, drive and charge in turn. */
function hybridArt(cv, x, y, w, h, t) {
    const g = glass(x, y, w, h), hy = demo.hybridAt(Math.floor(t * 10) * 100);
    PV.draw(cv, g.x, g.y, g.w, g.h, Object.assign(frame(t, 'drive'), { hybrid: hy, engineOff: true, rpm: 0 }), PLACE);
    say(cv, hy.regen > 0 ? 'green: the battery charges' : 'blue: the motor drives', x + w / 2, y + h - 14, hy.regen > 0 ? C.green : C.soft);
}
/** The Turn layout with its lanes line, and a roundabout with its exit. */
function lanesArt(cv, x, y, w, h, t) {
    const g = glass(x, y, w, h), f = frame(t, 'turn'), exit = t % 6 >= 3;
    f.guide = !exit; f.turn = Object.assign({}, f.turn, exit ? { exit: 2, lanes: null, then: null } : { exit: null });
    PV.draw(cv, g.x, g.y, g.w, g.h, f, PLACE);
    say(cv, exit ? 'the exit of a roundabout' : 'the lanes to take, and the turn after', x + w / 2, y + h - 14);
}
/** Off, Test, On: what is on the glass with each. */
function showArt(cv, x, y, w, h, t) {
    // a low, wide room (the How to use page with a long text): the three words stand left of the glass, which then has the
    // room's whole height; under them it was a smudge (2026-12-23)
    const k = Math.floor(t / 3) % 3, wide = h < 230 && w > 620, sw = wide ? Math.min(330, w * 0.3) : w;
    const gh = h, gw = Math.min(w - sw - 24, gh * 2);
    const g = wide ? { x: x + sw + 24 + (w - sw - 24 - gw) / 2, y: y, w: gw, h: gh } : glass(x, y + 44, w, h - 44), cw = (sw - 24) / 3, cy = wide ? y + h / 2 - 40 : y + 4;
    ['Off', 'Test', 'On'].forEach((s, i) => {
        // the black look: the three words as the page's own choice, a line under the one chosen
        if (UI.look.black) {
            cv.text(s, x + i * (cw + 12) + cw / 2, cy + 24, 17, UI.blackInk(i === k ? 1 : 0.82), { font: i === k ? 'bold' : 'label', align: 'center', literal: true });
            if (i === k) cv.fillRect(x + i * (cw + 12) + cw / 2 - 18, cy + 33, 36, 3, UI.amb());
            return;
        }
        cv.roundRect(x + i * (cw + 12), cy, cw, 36, 9, UI.withAlpha(i === k ? C.accent : C.text, i === k ? 0.2 : 0.07));
        cv.text(s, x + i * (cw + 12) + cw / 2, cy + 24, 17, i === k ? C.accent : C.soft, { font: 'bold', align: 'center', literal: true });
    });
    PV.draw(cv, g.x, g.y, g.w, g.h, k === 2 ? frame(t, 'drive') : { layout: 'minimal' }, k === 2 ? PLACE : NONE);
    if (k === 1) {
        const fw = g.w * PLACE.s, fh = fw * H.IH / H.IW, fx = g.x + g.w * PLACE.cx - fw / 2, fy = g.y + g.h * PLACE.cy - fh / 2;
        cv.strokeRoundRect(fx, fy, fw, fh, 8, 2.5, C.green);
        cv.line(fx + fw / 2 - 14, fy + fh / 2, fx + fw / 2 + 14, fy + fh / 2, 2.5, C.green); cv.line(fx + fw / 2, fy + fh / 2 - 14, fx + fw / 2, fy + fh / 2 + 14, 2.5, C.green);
    }
    say(cv, ['shown in the app only', 'a frame on the glass, to set the place', 'your picture on the glass'][k], wide ? x + sw / 2 : x + w / 2, wide ? cy + 68 : y + h - 14);
}
/** The start: the car's display comes, half a minute later the picture. */
function startArt(cv, x, y, w, h, t) {
    const p = t % 9, sec = Math.min(30, Math.max(0, (p - 1) * 6)), on = sec >= 30, g = glass(x, y, w, h - 24), bw = Math.min(w - 40, 340), bx = x + (w - bw) / 2, by = y + h - 50;
    PV.draw(cv, g.x, g.y, g.w, g.h, on ? frame(t, 'drive') : { layout: 'minimal' }, on ? PLACE : NONE);
    cv.roundRect(bx, by, bw, 8, 4, C.track);
    if (sec > 0.5) cv.roundRect(bx, by, Math.max(8, bw * sec / 30), 8, 4, on ? C.green : C.accent);
    say(cv, on ? 'the picture is there' : p < 1 ? 'the car starts' : 'waiting for the car\'s display: ' + Math.round(sec) + ' s', x + w / 2, y + h - 14, on ? C.green : C.soft);
}

/** The dials with needles (cluster-dials.js), in the picture's few pixels: a steel ring, a dark face, one orange blade. */
function steelArt(cv, x, y, w, h, X, Y, k, sp, rpm) {
    const ICE = '#f6eeda', at = (cx, cy, r, a) => { const q = (a - 90) * Math.PI / 180; return [X(cx) + r * k * Math.cos(q), Y(cy) + r * k * Math.sin(q)]; };
    const dial = (cx, cy, r, v, marks) => {
        cv.circle(X(cx), Y(cy), r * k, '#a9b0b8'); cv.circle(X(cx), Y(cy), (r - 14) * k, '#1b1f25'); cv.circle(X(cx), Y(cy), r * 0.58 * k, '#000000');
        for (let i = 0; i <= marks; i++) { const a = -130 + 260 * i / marks, p = at(cx, cy, r * 0.9, a), q = at(cx, cy, r * 0.8, a); cv.line(p[0], p[1], q[0], q[1], 1.5, ICE); }
        const a = -130 + 260 * v, p = at(cx, cy, r * 0.62, a), q = at(cx, cy, r * 0.92, a); cv.line(p[0], p[1], q[0], q[1], 2.5, '#ff6a1c');
    };
    dial(384, 358, 276, sp / 260, 13); dial(1536, 358, 276, rpm / 7000, 7); dial(832, 358, 118, 0.55, 4); dial(1088, 358, 118, 0.56, 4);
    cv.text(String(sp), X(384), Y(398), Math.max(14, 130 * k), ICE, { font: 'num', align: 'center', literal: true });
    cv.text('D', X(1536), Y(410), Math.max(14, 150 * k), ICE, { font: 'num', align: 'center', literal: true });
    say(cv, 'needles, by day and by night', x + w / 2, y + h - 14, '#7f93ae');
}
/** The phone's map behind the dials, or across the whole cluster with the two scales at its edges (cluster-wide.js). */
function wideMapArt(cv, x, y, w, h, X, Y, k, sp, rpm, p, edge) {
    const ICE = '#e8f1ff', GL = '#6ccbff', road = (a, b, c, d, n, col) => cv.line(X(a), Y(b), X(c), Y(d), n, col);
    cv.roundRect(X(30), Y(110), 1860 * k, 520 * k, 16 * k, '#18202b');
    road(60, 300, 1860, 400, 3, '#3a4658'); road(700, 116, 620, 624, 3, '#3a4658'); road(1240, 116, 1330, 624, 3, '#3a4658'); road(60, 520, 1860, 560, 2, '#2c3747');
    road(960, 610, 960, 350, 4, GL); road(960, 350, 1860, 400, 4, GL); cv.circle(X(960), Y(580 - 170 * p), 5, '#ffffff');
    [[384, sp / 260], [1536, rpm / 7000]].forEach((q, i) => {
        const r = edge ? 170 : 276;
        cv.circle(X(q[0]), Y(358), r * k, '#05070a');
        if (!edge) { cv.arc(X(q[0]), Y(358), 250 * k, 270 * k, -130, 130, '#2a3648'); cv.arc(X(q[0]), Y(358), 250 * k, 270 * k, -130, -130 + 260 * q[1], GL); return; }
        cv.arc(X(q[0]), Y(358), 166 * k, 170 * k, 0, 359.9, '#2a3648');
        for (let s = 0; s < 14; s++) { const a = (s / 13 - 0.5) * 2, sx = i ? 1880 - 110 * a * a : 40 + 110 * a * a; cv.roundRect(X(sx) - 5, Y(590 - s * 34), 10, 26 * k, 2, s / 13 <= q[1] ? GL : '#2a3648'); }
    });
    cv.text(String(sp), X(384), Y(398), Math.max(14, 120 * k), ICE, { font: 'num', align: 'center', literal: true });
    cv.text('D', X(1536), Y(410), Math.max(14, 150 * k), ICE, { font: 'num', align: 'center', literal: true });
    say(cv, edge ? 'whole cluster: the scales at the edges' : 'behind the dials', x + w / 2, y + h - 14, '#7f93ae');
}
/** The equalizer between two dials (music.js): the same columns as on the cluster, still while the music rests. */
function clusterMusicArt(cv, x, y, w, h, t) {
    const p = t % 9, on = p < 6.5, lv = on ? MU.levels(t * 1000) : [], k = Math.min(w / 1920, (h - 40) / 720), bx = x + (w - 1920 * k) / 2, by = y + (h - 34 - 720 * k) / 2, X = (v) => bx + v * k, Y = (v) => by + v * k;
    const cx = X(960), cy = Y(480), pitch = 36 * k, x0 = cx - 8 * pitch + pitch * 0.15, st = 11 * k;
    cv.roundRect(bx, by, 1920 * k, 720 * k, 14, '#000000');
    [[384, 0.34, '87'], [1536, 0.5, 'D']].forEach((q) => {
        cv.circle(X(q[0]), Y(358), 276 * k, '#4a4f57'); cv.circle(X(q[0]), Y(358), 268 * k, '#15171b'); cv.circle(X(q[0]), Y(358), 168 * k, '#4a4f57'); cv.circle(X(q[0]), Y(358), 162 * k, '#000000');
        for (let i = 0; i <= 13; i++) cv.arc(X(q[0]), Y(358), 226 * k, 254 * k, -130.8 + i * 20, -129.2 + i * 20, '#f6eeda');
        cv.arc(X(q[0]), Y(358), 256 * k, 262 * k, -130, -130 + 260 * q[1], '#ff6a1c');
        cv.text(q[2], X(q[0]), Y(410), Math.max(16, 150 * k), '#f6eeda', { font: 'num', align: 'center', literal: true });
    });
    cv.text('Northern Lights', cx, Y(250), Math.max(16, 60 * k), '#f6eeda', { font: 'bold', align: 'center', literal: true });
    cv.text('The Quiet Hours', cx, Y(330), Math.max(14, 48 * k), '#9aa3ad', { align: 'center', literal: true });
    for (let i = 0; i < 16; i++) for (let s = 0; s < 5; s++) for (let m = -1; m <= 1; m += 2) cv.roundRect(x0 + i * pitch, cy + (m < 0 ? -(s + 1.4) * st * 1.4 : (s + 0.4) * st * 1.4), pitch * 0.7, st, 0, s < (lv[i] || 0) ? '#f6eeda' : '#22262c');
    cv.roundRect(x0, cy - 1, 15.7 * pitch, 2, 0, '#3a3f47'); cv.roundRect(x0, cy - 1, 15.7 * pitch * (0.3 + Math.min(p, 6.5) / 40), 2, 0, '#ff6a1c');
    say(cv, on ? 'music plays: the columns move' : 'paused: they rest', x + w / 2, y + h - 14, on ? C.accent : C.soft);
}
/** Our picture on the instrument cluster (panel-draw.js), drawn small: our dials, the ones with needles, the six values between BMW's. only: 'keep' BMW's own places marked, 'map' the phone's map between the dials. */
function clusterArt(cv, x, y, w, h, t, only) {
    const tiles = !only && t % 15 >= 10, steel = !only && !tiles && t % 15 >= 5, k = Math.min((w - 20) / 1920, (h - 40) / 720), ox = x + (w - 1920 * k) / 2, oy = y + Math.max(0, (h - 34 - 720 * k) / 2);
    const X = (v) => ox + v * k, Y = (v) => oy + v * k, ICE = '#e8f1ff', DIMC = '#7f93ae', GL = '#6ccbff', EM = '#ff9a3c';
    cv.roundRect(ox, oy, 1920 * k, 720 * k, 14 * k, '#000000');
    const p = (t % 5) / 5, sp = tiles ? 64 : 60 + Math.round(40 * p), rpm = tiles ? 2200 : 2000 + 2600 * p;
    if (steel) return steelArt(cv, x, y, w, h, X, Y, k, sp, rpm);
    if (only === 'map' && t % 15 >= 5) return wideMapArt(cv, x, y, w, h, X, Y, k, sp, rpm, p, t % 15 >= 10);
    // the speedometer: its sweep of light to the speed
    cv.arc(X(400), Y(380), 286 * k, 296 * k, -135, 135, '#1c2838');
    cv.arc(X(400), Y(380), 286 * k, 300 * k, -135, -135 + 270 * sp / 260, GL);
    cv.text(String(sp), X(400), Y(420), Math.max(14, 150 * k), ICE, { font: 'num', align: 'center', literal: true });
    // the revs as lamps round BMW's gear, amber past the cold limit
    for (let i = 0; i < 35; i++) {
        const v = i / 35 * 7000, a = -135 + 270 * i / 35, on = v < rpm;
        cv.arc(X(1536), Y(358), 278 * k, 296 * k, a, a + 5.5, on ? (v >= 4200 && !tiles ? EM : ICE) : v >= 6500 ? '#a8322b' : v >= 4200 && !tiles ? '#4a3420' : '#2a3648');
    }
    cv.text('D', X(1536), Y(410), Math.max(14, 150 * k), ICE, { font: 'num', align: 'center', literal: true });
    if (only === 'map') {
        const mx = X(720), my = Y(140), mw = 480 * k, mh = 360 * k, q = (a, b) => [mx + mw * a, my + mh * b];
        const road = (a, b, c, d, n, col) => { const m = q(a, b), o = q(c, d); cv.line(m[0], m[1], o[0], o[1], n, col); };
        cv.roundRect(mx, my, mw, mh, 16 * k, '#18202b');
        road(0.03, 0.3, 0.97, 0.42, 3, '#3a4658'); road(0.25, 0.04, 0.18, 0.96, 3, '#3a4658'); road(0.8, 0.04, 0.86, 0.96, 3, '#3a4658');
        road(0.5, 0.94, 0.5, 0.36, 4, GL); road(0.5, 0.36, 0.95, 0.42, 4, GL);
        const c = q(0.5, 0.9 - 0.4 * p); cv.circle(c[0], c[1], 5, '#ffffff');
    } else if (only === 'keep') {
        // BMW's lamps, its messages and its gear, in the places we leave free
        [[730, 0, 460, 120], [740, 570, 580, 140], [1410, 262, 252, 192]].forEach((r) => cv.roundRect(X(r[0]), Y(r[1]), r[2] * k, r[3] * k, 6, UI.withAlpha(C.green, 0.28 + 0.14 * Math.sin(t * 2))));
        cv.text('D', X(1536), Y(410), Math.max(14, 150 * k), ICE, { font: 'num', align: 'center', literal: true });
    }
    if (tiles) {
        for (let i = 0; i < 6; i++) { const tx = X(704 + (i % 3) * 174), ty = Y(132 + Math.floor(i / 3) * 138); cv.roundRect(tx, ty, 164 * k, 128 * k, 10 * k, i === 2 ? '#3a2814' : '#0b1420'); cv.roundRect(tx + 12 * k, ty + 90 * k, 120 * k, 8 * k, 3 * k, i === 2 ? EM : GL); }
    } else if (only !== 'map') {
        [['Oil', EM, 0.35], ['Coolant', GL, 0.7]].forEach((q, i) => { const ry = Y(250 + i * 104); cv.roundRect(X(742), ry, 436 * k, 8 * k, 3 * k, '#16202e'); cv.roundRect(X(742), ry, 436 * k * q[2], 8 * k, 3 * k, q[1]); });
    }
    say(cv, only === 'keep' ? 'green: always BMW\'s own' : only === 'map' ? 'the phone\'s map between our dials' : tiles ? 'six values between BMW\'s dials' : 'our dials: amber over the safe revs while cold', x + w / 2, y + h - 14, DIMC);
}
const clusterKeepArt = (cv, x, y, w, h, t) => clusterArt(cv, x, y, w, h, t, 'keep'), clusterMapArt = (cv, x, y, w, h, t) => clusterArt(cv, x, y, w, h, t, 'map');

/** A wheel key held for 2 seconds (the ring fills), let go, and the HUD goes or comes back. */
function keyArt(cv, x, y, w, h, t) {
    const p = t % 6, held = p > 1 && p < 3, on = Math.floor(t / 6) % 2 === 0 ? p < 3 : p >= 3, g = glass(x, y + 70, w, h - 70), cx = x + w / 2, cy = y + 38;
    PV.draw(cv, g.x, g.y, g.w, g.h, on ? frame(t, 'drive') : { layout: 'minimal' }, on ? PLACE : NONE);
    if (UI.look.black) {
        // the black look: the key as a fine outline, the two seconds as a fine line filling under it
        cv.strokeRoundRect(cx - 60, cy - 22, 120, 44, 12, 1.5, UI.blackInk(held ? 0.8 : 0.32));
        cv.roundRect(cx - 60, cy + 30, 120, 3, 1.5, UI.blackInk(0.16));
        if (held) cv.roundRect(cx - 60, cy + 30, Math.max(6, 60 * (p - 1)), 3, 1.5, UI.amb());
    } else {
        cv.roundRect(cx - 60, cy - 22, 120, 44, 12, UI.withAlpha(held ? C.accent : C.text, held ? 0.35 : 0.1));
        cv.roundRect(cx - 60, cy + 28, 120, 6, 3, UI.withAlpha(C.text, 0.12));
        if (held) cv.roundRect(cx - 60, cy + 28, Math.max(6, 60 * (p - 1)), 6, 3, C.accent);
    }
    cv.text(held ? 'hold' : 'key', cx, cy + 7, 18, held ? C.text : C.soft, { font: 'bold', align: 'center', literal: true });
    say(cv, held ? 'hold for 2 seconds' : p < 1 ? 'the car stands' : on ? 'the HUD is on' : 'the HUD is off', x + w / 2, y + h - 14);
}

module.exports = { keyArt, clusterArt, clusterKeepArt, clusterMapArt, clusterMusicArt, glassArt, layoutArt, positionArt, showArt, startArt, sportArt, valuesArt, driveArt: layoutOf('drive'), trackArt: layoutOf('track'), turnArt: layoutOf('turn'), minimalArt: layoutOf('minimal'), hybridArt, lanesArt };
