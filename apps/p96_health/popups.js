// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health in the black look: the popups with a body of their own (Clear faults, the codes still without words, Add a
 * part, Modifications, Tyre sets, Baseline).
 *
 * The same content as the other themes' bodies (view.js), laid out for the seat: names at 24, every other word at 22,
 * a pick is a row with a ring (no small boxed chips), a list longer than its place scrolls under the finger, a number is
 * set with a slider. SIZE gives each popup the room that needs; a lower screen gives less and the lists scroll sooner.
 */
module.exports = function (X) {
    const UI = X.UI, M = X.M, unitsOf = X.unitsOf;
    const ink = (a) => UI.blackInk(a), SOFT = 0.82, lab = { font: 'label', literal: true }, bold = { font: 'bold', literal: true };
    const SIZE = { clear: { w: 1240, h: 580 }, words: { w: 1240, h: 580 }, part: { w: 1240, h: 600 }, mods: { w: 1240, h: 620 }, tyres: { w: 1180, h: 600 }, baseline: { w: 1240, h: 580 } };
    /** A ring, filled in the light's pale shade with a tick when chosen. */
    function ring(cv, x, cy, on, a) {
        if (on) { cv.circle(x + 13, cy, 13, UI.ambPale()); cv.stroke([[x + 7, cy], [x + 11.5, cy + 4.5], [x + 19, cy - 4.5]], 2.4, '#05080c'); }
        else cv.arc(x + 13, cy, 11.5, 13, 0, 360, ink(a == null ? 0.6 : a));
    }
    /** Lines of 22 from y, each under the other; returns the y after them. */
    function say(cv, text, x, y, w, col, font, sc) {
        const ls = UI.wrap(cv, text, 22, w, font || 'label');
        ls.forEach((ln, i) => { if (!sc || sc.shows(y + i * 30, 30)) cv.text(ln, x, y + 22 + i * 30, 22, col || ink(SOFT), { font: font || 'label', literal: true }); });
        return y + ls.length * 30;
    }
    const sayH = (cv, text, w, font) => UI.wrap(cv, text, 22, w, font || 'label').length * 30;

    /* ---------- Clear faults ---------- */

    /** units, ticked, h { tick, all }, o { info, one, many, m, warning }. The engine-off note stands beside the buttons (d.note). */
    function clearBody(units, ticked, h, o) {
        return (cv, x, y, w, hh) => {
            const lw = Math.min(500, Math.round(w * 0.43)), every = units.every((u) => ticked.indexOf(u.addr) >= 0) && units.some((u) => M.isEngine(u.addr));
            cv.text(UI.litText(o.info ? 'Units with notes' : 'Units with faults'), x, y + 22, 22, ink(SOFT), lab);
            UI.quietAction(cv, x + lw, y - 8, every ? 'All but the engine' : 'All units', h.all, 'clearall');
            const RH = 56, ly = y + 48, sc = UI.scroller(cv, 'clearunits|' + o.m, x - 6, ly, lw + 14, hh - 48, units.length * RH);
            sc.begin();
            units.forEach((u, i) => {
                const yy = ly + i * RH - sc.off, on = ticked.indexOf(u.addr) >= 0, eng = M.isEngine(u.addr);
                if (!sc.shows(yy, RH)) return;
                if (i < units.length - 1) cv.fillRect(x, yy + RH - 1, lw, 1, ink(0.1));
                ring(cv, x + 4, yy + RH / 2, on);
                const nf = u.dtcs.filter((q) => q.mem === o.m).length, cnt = eng && !on ? 'needs its own tick' : nf + (nf === 1 ? o.one : o.many);
                const cw = Math.ceil(cv.textWidth(UI.litText(cnt), 22, lab));
                UI.fitText(cv, M.unitName(u.addr), x + 46, yy + RH / 2 + 8, 24, ink(on ? 1 : SOFT), { font: on ? 'bold' : 'label', literal: true, up: 10 }, lw - 46 - cw - 24);
                cv.text(UI.litText(cnt), x + lw - 4, yy + RH / 2 + 8, 22, eng && !on ? UI.rgbaOf(UI.stateInk('warm')) : ink(SOFT), { font: 'label', align: 'right', literal: true });
                if (cv.target) cv.target(x - 4, yy, lw + 8, RH, () => h.tick(u.addr), 'tick|' + u.addr, 14);
            });
            sc.end();
            // right: what happens, and the engine warning while the engine unit is ticked; longer than its place, it scrolls
            const rx = x + lw + 48, rw = w - lw - 48;
            const what = o.info ? 'Health saves the full report first (Share keeps it). Only the info memory of the ticked units is cleared: notes the units keep for their makers, not faults. Many come back after a few drives; that is normal. A unit that has no way to clear it says so.'
                : 'Health saves the full report first (Share keeps it). Only the fault memory of the ticked units is cleared; a fault that is still there comes back at once.';
            const head = 'Engine unit ticked: readiness goes back to not ready';
            const rest = o.warning ? null : !o.info && units.some((u) => M.isEngine(u.addr)) ? 'The engine unit is not ticked: its faults, freeze frames and the emission readiness stay as they are.' : null;
            const total = sayH(cv, what, rw) + (o.warning ? 26 + sayH(cv, head, rw - 38, 'bold') + 6 + sayH(cv, o.warning, rw - 38) : 0) + (rest ? 22 + sayH(cv, rest, rw) : 0) + 8;
            const s2 = UI.scroller(cv, 'clearwords|' + o.m + (o.warning ? 'w' : ''), rx - 6, y, rw + 12, hh, total);
            s2.begin();
            let yy = say(cv, what, rx, y - s2.off, rw, null, null, s2);
            if (o.warning) {
                yy += 26;
                if (s2.shows(yy, 30)) UI.stateSign(cv, 'warm', rx + 13, yy + 15, 26);
                yy = say(cv, head, rx + 38, yy, rw - 38, UI.rgbaOf(UI.stateInk('warm')), 'bold', s2) + 6;
                say(cv, o.warning, rx + 38, yy, rw - 38, ink(), null, s2);
            } else if (rest) say(cv, rest, rx, yy + 22, rw, ink(0.7), null, s2);
            s2.end();
        };
    }

    /* ---------- the codes Describe faults has no words for ---------- */

    function wordsBody(list) {
        return (cv, x, y, w, hh) => {
            const nw = Math.min(400, Math.round(w * 0.34)), rows = [];
            list.forEach((u, i) => {
                const names = UI.wrap(cv, u.name, 22, nw - 24, 'label'), codes = UI.wrap(cv, u.codes.join('   '), 22, w - nw - 24);
                for (let k = 0; k < Math.max(names.length, codes.length); k++) rows.push({ name: names[k], codes: codes[k], first: k === 0 && i > 0 });
            });
            const ly = say(cv, 'Not in our list yet. Use Send a report in Settings, or a photo of this list, and we add what can be proven.', x, y - 6, w) + 10;
            const sc = UI.scroller(cv, 'nowords', x - 6, ly, w + 12, y + hh - ly, rows.length * 32 + 8);
            sc.begin();
            rows.forEach((r, i) => {
                const yy = ly + i * 32 - sc.off;
                if (!sc.shows(yy, 32)) return;
                if (r.first) cv.fillRect(x, yy + 1, w - 20, 1, ink(0.12));
                if (r.name) cv.text(r.name, x, yy + 26, 22, ink(), lab);
                if (r.codes) cv.text(r.codes, x + nw, yy + 26, 22, ink(SOFT), { literal: true });
            });
            sc.end();
        };
    }

    /* ---------- Add a part ---------- */

    function addPartBody(S, V, A) {
        return (cv, x, y, w, hh) => {
            const PARTS = M.partsFor(S.engine), groups = Object.keys(PARTS), cw = Math.floor((w - 48) / Math.max(1, groups.length)), RH = 46;
            const most = Math.max.apply(null, groups.map((g) => PARTS[g].length)), sc = UI.scroller(cv, 'addpart', x - 6, y - 8, w + 12, hh - 20, 40 + most * RH);
            sc.begin();
            groups.forEach((g, gi) => {
                const gx = x + gi * (cw + 24);
                if (sc.shows(y - 8 - sc.off, 36)) cv.text(UI.litText(g), gx, y - 8 - sc.off + 24, 22, ink(SOFT), lab);
                PARTS[g].forEach((p, i) => {
                    const yy = y + 32 + i * RH - sc.off, on = (V.dialog.pick || []).indexOf(p) >= 0, had = (S.parts || []).indexOf(p) >= 0;
                    if (!sc.shows(yy, RH)) return;
                    ring(cv, gx, yy + RH / 2, on || had, 0.6);
                    UI.fitText(cv, UI.litText(p) + (had ? '  ' + UI.litText('(on the list)') : ''), gx + 40, yy + RH / 2 + 8, 22, ink(had ? 0.6 : on ? 1 : SOFT), { font: on ? 'bold' : 'label', literal: true, raw: true, up: 10 }, cw - 48);
                    if (cv.target && !had) cv.target(gx - 6, yy + 1, cw, RH - 2, () => A.pick(p), 'pick|' + p, 16);
                });
            });
            sc.end();
        };
    }

    /* ---------- Modifications ---------- */

    function modsBody(get, units, h, odo) {
        return (cv, x, y, w, hh) => {
            const sel = h.sel(), cols = 4, cw = Math.floor((w - 60) / cols), log = Array.isArray(get()) ? get() : [], RH = 48;
            const rows = Math.ceil(M.MODS.length / cols), fitted = M.modsFitted(log), o = odo && odo(), last = log.slice(-3).reverse();
            M.MODS.forEach((m, i) => {
                const gx = x + (i % cols) * (cw + 20), yy = y - 6 + Math.floor(i / cols) * RH, on = m === sel;
                ring(cv, gx, yy + RH / 2, on);
                UI.fitText(cv, m, gx + 40, yy + RH / 2 + 8, 22, ink(on ? 1 : SOFT), { font: on ? 'bold' : 'label', literal: true, up: 10 }, cw - 44);
                if (cv.target) cv.target(gx - 6, yy + 1, cw, RH - 2, () => h.pick(m), 'mod|' + m, 16);
            });
            const ly = y - 6 + rows * RH + 14;
            cv.fillRect(x, ly - 6, w, 1, ink(0.12));
            const now = UI.litText('On the car now: ') + (fitted.length ? fitted.map((q) => UI.litText(q)).join(', ') : UI.litText('nothing marked'));
            const lines = [[now, ink(), 'bold']];
            if (o) lines.push([UI.litText(o.text), ink(SOFT), 'label']);
            lines.push([null]);
            if (last.length) last.forEach((e) => lines.push([UI.litText(M.modLine(e, units())), ink(SOFT), 'label']));
            else lines.push([UI.litText('Nothing yet. Pick one, then Fitted today or Removed today.'), ink(SOFT), 'label']);
            lines.push([null]);
            lines.push([UI.litText('Kept in Health only, never sent to the car.'), ink(0.7), 'label']);
            const wr = lines.map((q) => (q[0] == null ? null : UI.wrap(cv, q[0], 22, w - 8, q[2])));
            const total = wr.reduce((a, q) => a + (q ? q.length * 30 : 12), 0) + 8, sc = UI.scroller(cv, 'mods', x - 6, ly, w + 12, y + hh - ly, total);
            sc.begin();
            let yy = ly - sc.off;
            wr.forEach((q, i) => {
                if (!q) { yy += 12; return; }
                q.forEach((ln) => { if (sc.shows(yy, 30)) cv.text(ln, x, yy + 24, 22, lines[i][1], { font: lines[i][2], literal: true }); yy += 30; });
            });
            sc.end();
        };
    }

    /* ---------- Tyre sets ---------- */

    function tyreSetsBody(get, units, h) {
        const cols = [['p', 'Pressure', 270], ['w', 'Width, mm', 190], ['a', 'Profile, %', 170], ['r', 'Rim, inch', 170]];
        return (cv, x, y, w, hh) => {
            const ts = M.tyreSetsOf(get()), sel = h.sel(), s = ts.sets[sel], u = unitsOf(units()), R = x + w, right = [];
            let r0 = R;
            for (let i = cols.length - 1; i >= 0; i--) { right[i] = r0; r0 -= cols[i][2] + 14; }
            // the rows keep their order and close up a little where the screen is lower
            const k = Math.max(0.8, Math.min(1, (hh || 400) / 400)), P = (n) => Math.round(n * k);
            cv.text(UI.litText('Set'), x, y + 22, 24, ink(), bold);
            UI.segmented(cv, R, y + 14, M.TYRE_SETS, sel, h.pick, 'p96health|tyreset');
            cols.forEach((c, i) => cv.text(UI.litText(c[1]), right[i] - c[2] / 2, y + P(84), 22, ink(SOFT), { font: 'label', align: 'center', literal: true }));
            M.TYRE_AXLES.forEach((ax, j) => {
                const cy = y + P(138) + j * P(88), o = s[ax];
                UI.fitText(cv, ax === 'front' ? 'Front axle' : 'Rear axle', x, cy + 8, 24, ink(), { font: 'bold', up: 12 }, r0 - x);
                cols.forEach((c, i) => {
                    const f = c[0], v = o[f];
                    const text = v == null ? '--' : f === 'p' ? u.press(v).toFixed(u.pressD) + ' ' + u.pressU : f === 'r' ? 'R' + v : String(v);
                    UI.stepper(cv, right[i], cy, null, { text: text, w: c[2], key: 'ts|' + ax + '|' + f,
                        onMinus: () => h.step(ax, f, -1), onPlus: () => h.step(ax, f, 1),
                        min: M.TYRE_FIELDS[f].min, max: M.TYRE_FIELDS[f].max, step: M.TYRE_FIELDS[f].step, at: v == null ? M.TYRE_FIELDS[f].start : v, onSet: h.set ? (nv) => h.set(ax, f, nv) : null });
                });
            });
            const oy = y + P(138) + P(88) + P(92);
            cv.text(UI.litText('On the car now'), x, oy + 8, 24, ink(), bold);
            UI.toggle(cv, x + Math.ceil(cv.textWidth(UI.litText('On the car now'), 24, bold)) + 90, oy, ts.on === sel, h.onCar, 'p96health|tyreon');
            UI.fitText(cv, 'Your own record for the season change, never sent to the car.', x, oy + P(56), 22, ink(0.7), { font: 'label' }, w);
        };
    }

    /* ---------- Baseline ---------- */

    function baselineBody(get) {
        const foot = 'Kept in Health only, never sent. A fault counts as gone only when its unit answered.';
        return (cv, x, y, w, hh) => {
            const b = get(), tw = Math.min(w, 1040);
            if (!b) {
                say(cv, 'A baseline is a snapshot of this car as it is now: the score, the faults of every unit, which units answer, the resting voltage and the car\'s service items. Later this shows only what differs from it.', x, y - 4, tw);
                return;
            }
            const lev = (kd) => (kd === 'bad' ? 'bad' : kd === 'warm' || kd === 'watch' ? 'warm' : kd === 'ok' ? 'ok' : 'dim');
            const items = b.diff.length ? b.diff.map((r) => ({ text: r.text, level: lev(r.kind) })) : [{ text: 'Nothing differs: the car is as it was then.', level: 'ok' }];
            const fh = sayH(cv, foot, tw) + 12;
            UI.sayList(cv, x, y, tw, hh - fh, items, 'baseline');
            say(cv, foot, x, y + hh - fh + 6, tw, ink(0.7));
        };
    }

    return { SIZE: SIZE, clearBody: clearBody, wordsBody: wordsBody, addPartBody: addPartBody, modsBody: modsBody, tyreSetsBody: tyreSetsBody, baselineBody: baselineBody };
};
