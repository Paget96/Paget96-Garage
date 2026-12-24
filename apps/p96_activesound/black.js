// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Active Sound in the black look, by day on the light page. Its subject is the engine it plays: that engine stands large
 * and works, the switch beside it as one fine ring, what the car sends in a row under it. No boxes: a part's name in
 * small capitals, fine lines, every number with its unit. Setup has finger sliders, which set a value once, on release.
 *
 * Only the drawing is new. Every word, value and action is the one the other themes' pages have (pages.js).
 */
module.exports = function (X) {
    const UI = X.UI, M = X.M, INFO = X.INFO, Art = X.Art, isNum = M.isNum;
    const { ink, SOFT, room, text, fit, linesOf, caps, PT, lane, chosen, action } = UI.blackParts;
    const U = () => X.U();
    const hotOf = (c) => c === 'bad' || c === 'warm';
    const inkOf = (c) => (hotOf(c) ? UI.stateInk(c) : c === 'dim' ? ink(0.6) : ink());
    /** The engine's drawing in this look's inks: light steel on black, deep steel on the day's light page. */
    const steel = () => (UI.look.day ? { steel: [52, 66, 88], ring: [236, 240, 246] } : null);
    const engine = (cv, x, y, w, h, e, phase, o) => Art.engine(cv, x, y, w, h, e, phase, Object.assign({}, o, steel()));
    function cols(part) {
        const r = room(), lw = Math.round((r.R - r.L) * part);
        return { T0: r.T0, B: r.B, L: r.L, R: r.R, lw: lw, x1: r.L + lw + 44, rw: r.R - r.L - lw - 44 };
    }
    function head(cv, x, y, title, inf) {
        const w = caps(cv, x, y + 34, title);
        if (inf) { UI.infoIcon(cv, x + w + 22, y + 28); UI.infoTarget(cv, x + w, y + 2, 48, 48, inf); }
        return w;
    }
    /** The switch: one fine ring with the power sign, in the ambient light while on, its rim moving with the loudness (0..1). */
    function power(cv, cx, cy, r, on, level) {
        const c = on ? UI.amb(1, true) : ink(0.6), lv = Math.round(Math.max(0, Math.min(1, level || 0)) * 20) / 20;
        if (on) for (let k = 0; k < 3; k++) { const rr = r + 9 + k * 8 + 12 * lv; cv.arc(cx, cy, rr - 1.5, rr, 0, 360, UI.withAlpha(c, 0.5 - k * 0.15)); }
        cv.arc(cx, cy, r - 3, r, 0, 360, c);
        const s = r * 0.36;
        cv.arc(cx, cy, s - 4, s, 35, 325, c, { round: true });
        cv.line(cx, cy - s * 1.25, cx, cy - s * 0.3, 4, c);
    }
    /** A page's word, large and light, with its sign when it warns; returns the height it took. */
    function bigWord(cv, x, y, w, word, color, size, dry) {
        const hot = hotOf(color), sg = hot ? Math.round(size * 0.9) : 0;
        const F = UI.fitLines(cv, word, size, { font: 'light', literal: false }, w - sg);
        if (!dry) {
            if (hot) UI.stateSign(cv, color, x + size * 0.36, y + F.size * 0.66, Math.round(size * 0.66));
            UI.fitText(cv, word, x + sg, y + F.size, size, inkOf(color), { font: 'light', literal: false }, w - sg);
        }
        return F.size + (F.lines.length - 1) * F.pitch + 14;
    }

    /** The chosen engine's name, large and light, and its line under it; returns the y under them. */
    function named(cv, x, y, w, e) {
        const N = UI.fitLines(cv, UI.litText(e.name), 44, { font: 'light', literal: true }, w), F = linesOf(cv, e.line, 22, w);
        fit(cv, e.name, x, y + 46, 44, ink(), w, { font: 'light' });
        const y1 = y + 46 + (N.lines.length - 1) * N.pitch + 38;
        fit(cv, e.line, x, y1, 22, ink(SOFT), w);
        return y1 + (F.lines.length - 1) * F.pitch + 22;
    }

    /* ---------- Sound ---------- */

    function pageSound(cv, v, st, act) {
        const k = cols(0.36), L = k.L, T0 = k.T0, B = k.B, lw = k.lw, top = T0 + 50, s = X.said(st), on = !!st.on, e = X.engineOf(st);
        head(cv, L, T0, 'Sound', INFO.sound);
        // what it says is never left out: on a low screen the ring gives its room to the words under it
        const SF = linesOf(cv, s.text, 22, lw), sh = SF.lines.length * SF.pitch + 10, low = B - T0 < 480;
        const r = Math.max(44, Math.min(low ? 62 : 78, Math.floor((B - top - 74 - sh) / 2))), cx = L + r + 30, cy = top + r + 34, wx = cx + r + 44, ww = L + lw - wx;
        power(cv, cx, cy, r, on, st.plays ? st.level : 0);
        // the whole ring and the room round it is the switch
        const pad = Math.max(30, 82 - r);
        if (cv.target) cv.target(cx - r - pad, cy - r - pad, 2 * (r + pad), 2 * (r + pad), act.toggle, 'aspower', r + pad);
        const size = low || r < 62 ? 44 : 56, wh = bigWord(cv, wx, 0, ww, s.word, s.color, size, true);
        bigWord(cv, wx, cy - wh / 2 + 4, ww, s.word, s.color, size);
        const y1 = cy + r + 40;
        fit(cv, s.text, L, y1 + 26, 22, ink(), lw);

        const x = k.x1, w = k.rw;
        head(cv, x, T0, 'The engine', INFO.engine);
        action(cv, x + w, T0 + 4, 'Another engine', () => act.tab(1), 'p96button|asother', { right: true });
        const live = isNum(v.rpm) && isNum(v.load), lvl = st.plays ? st.level || 0 : 0;
        const figs = PT.rowOf(x, w, [
            (fx, fw) => PT.figure(cv, fx, fw, { head: 'Engine speed', value: isNum(v.rpm) ? String(Math.round(UI.glide('as|rpm', v.rpm, {}) / 10) * 10) : null, unit: 'rpm' }),
            (fx, fw) => PT.figure(cv, fx, fw, { head: 'Load', value: live ? String(Math.round(UI.glide('as|load', v.load, {}) * 100)) : null, unit: '%' }),
            (fx, fw) => PT.figure(cv, fx, fw, { head: 'Speed', value: isNum(v.speed) ? String(Math.round(U().speed(v.speed))) : null, unit: U().speedU }),
            (fx, fw) => {
                // how loud the sound is now, as sixteen fine bars: the last fifth in the warning's colour
                const f = PT.figure(cv, fx, fw, { head: 'Loudness', words: '' }), d = f.draw, n = 16, bw = Math.min(fw - 6, 260);
                f.draw = (y) => {
                    d(y);
                    for (let i = 0; i < n; i++) cv.roundRect(fx + i * bw / n, y + (f.lead || 0) + 62, bw / n - 4, 34, 2, i < Math.round(lvl * n) ? (i > n * 0.8 ? UI.stateInk('warm') : UI.levelInk()) : ink(0.16));
                };
                return f;
            },
        ], 24);
        const ey = named(cv, x, top, w, e), eh = B - figs.h - 8 - ey;
        if (eh > 50) engine(cv, x, ey, w, eh, e, st.phase || 0, { heat: isNum(v.rpm) && v.rpm > 0 ? 0.45 + 0.55 * Math.max(0, v.load || 0) : 0 });
        figs.draw(B - figs.h);
    }

    /* ---------- Engine ---------- */

    function pageEngines(cv, v, st, act) {
        const k = cols(0.54), L = k.L, T0 = k.T0, B = k.B, lw = k.lw, cur = M.indexOf((st.settings || {}).engine), g = 36, cw = Math.floor((lw - g) / 2);
        const aw = Math.min(124, Math.round(cw * 0.3)), tw = cw - aw - 30, low = B - T0 < 480;
        const nameOf = (e) => linesOf(cv, e.name, 22, tw, 'bold');
        const hOf = (e) => { const N = nameOf(e), F = linesOf(cv, e.line, 22, tw); return (low ? 8 : 12) + N.lines.length * N.pitch + F.lines.length * F.pitch + (low ? 12 : 22); };
        const cell = (e, i, x, y, h) => {
            const sel = i === cur;
            if (sel) chosen(cv, x, y, h);
            fit(cv, e.name, x + 8, y + (low ? 30 : 34), 22, ink(), tw, { font: 'bold' });
            const N = nameOf(e);
            fit(cv, e.line, x + 8, y + (low ? 30 : 34) + N.lines.length * N.pitch + 2, 22, ink(SOFT), tw);
            engine(cv, x + cw - aw, y + 12, aw, h - 28, e, sel ? st.phase || 0 : 0.04, { quiet: !sel, heat: 0.9 });
            cv.fillRect(x, y + h - 1, cw, 1, ink(0.12));
            if (cv.target) cv.target(x, y, cw, h, () => act.engine(e.id), 'aseng|' + e.id, 6);
        };
        const parts = [];
        for (let i = 0; i < M.ENGINES.length; i += 2) {
            const a = M.ENGINES[i], b = M.ENGINES[i + 1], p = { h: Math.max(low ? 88 : 96, hOf(a), b ? hOf(b) : 0), draw: null };
            p.draw = (y) => { cell(a, i, L, y, p.h); if (b) cell(b, i + 1, L + cw + g, y, p.h); };
            parts.push(p);
        }
        // the four rows share the room when they are lower than it
        const sum = parts.reduce((q, p) => q + p.h, 0), spare = Math.floor((B - T0 - 14 - sum) / parts.length);
        if (spare > 0) parts.forEach((p) => { p.h += Math.min(spare, 40); });
        lane(cv, 'aseng', L, T0 + 6, lw, B - T0 - 6, parts);

        const x = k.x1, w = k.rw, e = M.ENGINES[cur], moving = isNum(v.speed) && v.speed >= 1, bad = st.problem && !st.on;
        const said = bad ? X.PROBLEM[st.problem] : st.listen ? 'Playing the test run.' : moving ? 'The test run works only while the car stands.' : 'The test run plays the chosen engine for 8 seconds, without your engine.';
        const awd = Math.ceil(cv.textWidth(UI.litText(st.listen ? 'Stop' : 'Listen'), 22, { font: 'label', literal: true })) + 44;
        const sx = bad ? 34 : 0, SF = linesOf(cv, said, 22, w - awd - 24 - sx), fh = Math.max(52, SF.lines.length * SF.pitch + 12), fy = B - fh;
        const ey = named(cv, x, T0 + 4, w, e);
        if (fy - 16 - ey > 50) engine(cv, x, ey, w, fy - 16 - ey, e, st.phase || 0, { heat: 0.9 });
        cv.fillRect(x, fy - 8, w, 1, ink(0.12));
        if (bad) UI.stateSign(cv, 'warm', x + 12, fy + 20, 22);
        fit(cv, said, x + sx, fy + 28, 22, bad ? UI.stateInk('warm') : ink(SOFT), w - awd - 24 - sx);
        // the test run only while the car stands: nothing to press while it moves, unless one plays and can be stopped
        action(cv, x + w, fy + 2, st.listen ? 'Stop' : 'Listen', act.listen, 'p96button|aslisten', { right: true, off: moving && !st.listen, level: st.listen ? 'bad' : null });
    }

    /* ---------- Setup ---------- */

    const HINT = { volume: 'How loud against the music', tone: 'Low is dull, high is open', crackle: 'The pops when you lift off, 0 is none' };
    function pageSetup(cv, v, st, act) {
        const k = cols(0.54), L = k.L, T0 = k.T0, B = k.B, lw = k.lw, top = T0 + 50, s = st.settings || {};
        head(cv, L, T0, 'Your sound', INFO.tune);
        const rh = Math.max(112, Math.min(150, Math.floor((B - top) / X.SLIDERS.length)));
        X.SLIDERS.forEach((q, i) => {
            const y = top + i * rh, n = Number(s[q[0]]) || 0;
            if (i) cv.fillRect(L, y, lw, 1, ink(0.12));
            text(cv, UI.litText(q[1]), L, y + 34, 22, ink(), { font: 'bold' });
            // set once, when the finger lets go: the step from today's value through the app's own step, which keeps its limits
            const sl = UI.slide(cv, L + 16, y + 68, lw - 32, n, { min: 0, max: 100, step: q[2], key: 'as' + q[0], onChange: (nv) => { if (nv !== n) act.step(q[0], nv - n); } });
            text(cv, (sl && sl.value != null ? sl.value : n) + ' %', L + lw, y + 34, 22, ink(), { font: 'bold', align: 'right' });
            fit(cv, HINT[q[0]], L, y + 108, 22, ink(SOFT), lw);
        });

        const x = k.x1, w = k.rw, why = st.on && !st.demo ? st.why : null;
        head(cv, x, T0, 'It goes quiet for', INFO.quiet);
        const rows = [['A phone call', 'From the first ring to the end', why === 'call'], ['Reverse', 'And after it, up to ' + X.park(), why === 'reverse' || why === 'parking'], ['The car\'s voice and warnings', 'Directions, messages, alarms', why === 'prompt']];
        lane(cv, 'asquiet', x, top, w, B - top, rows.map((q) => {
            const A = linesOf(cv, q[0], 22, w - 12, 'bold'), sub = q[2] ? 'Now' : q[1], S2 = linesOf(cv, sub, 22, w - 12), h = 12 + A.lines.length * A.pitch + S2.lines.length * S2.pitch + 34;
            return { h: h, draw: (y) => {
                if (q[2]) chosen(cv, x, y + 6, h - 16);
                fit(cv, q[0], x + 8, y + 44, 22, ink(), w - 12, { font: 'bold' });
                fit(cv, sub, x + 8, y + 44 + A.lines.length * A.pitch, 22, q[2] ? ink() : ink(SOFT), w - 12, q[2] ? { font: 'bold' } : null);
                cv.fillRect(x, y + h - 1, w, 1, ink(0.12));
            } };
        }));
    }

    const pages = [pageSound, pageEngines, pageSetup];
    pages.power = power;      // the switch as the page draws it, for How to use and the info popup
    return pages;
};
