// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Road Conditions in the black look, by day on the light page. Its subject is not the car but one word about the road:
 * that word stands large and alone, its reason under it, and the two readings it comes from beside it as fine scales.
 * No boxes: a part's name in small capitals, fine lines, every number with its unit.
 *
 * Only the drawing is new. Every value and word is the one the other themes' pages have (pages.js).
 */
module.exports = function (X) {
    const UI = X.UI, C = UI.C, M = X.M, INFO = X.INFO, WIND = X.WIND, isNum = M.isNum;
    const { ink, SOFT, room, text, fit, linesOf, caps, PT, lane } = UI.blackParts;
    const U = () => X.U();
    const tw = (cv, s, size, font) => Math.ceil(cv.textWidth(UI.litText(String(s)), size || 22, { font: font || 'label', literal: true }));
    /** The pages' colour names as the black look's states: a warning has its sign and colour, the rest is plain ink. */
    const lvOf = (c) => (c === 'bad' || c === 'warm' || c === 'ok' ? c : null);
    const inkOf = (c) => (c === 'bad' || c === 'warm' ? UI.stateInk(c) : c === 'dim' ? ink(0.6) : ink());
    function cols(part) {
        const r = room(), lw = Math.round((r.R - r.L) * part);
        return { T0: r.T0, B: r.B, L: r.L, R: r.R, lw: lw, x1: r.L + lw + 44, rw: r.R - r.L - lw - 44 };
    }
    function head(cv, x, y, title, inf) {
        const w = caps(cv, x, y + 34, title);
        if (inf) { UI.infoIcon(cv, x + w + 22, y + 28); UI.infoTarget(cv, x + w, y + 2, 48, 48, inf); }
    }
    const headPart = (cv, x, title, inf) => ({ h: 50, draw: (y) => head(cv, x, y, title, inf) });
    /** A state's word with its sign (a warning) at the left, a value at the right, as a part. */
    function wordRow(cv, x, w, word, color, value) {
        return { h: 52, draw: (y) => {
            const hot = color === 'bad' || color === 'warm';
            if (hot) UI.stateSign(cv, color, x + 12, y + 28, 22);
            const vw = value ? text(cv, value, x + w, y + 38, 30, ink(), { font: 'light', align: 'right' }) : 0;
            fit(cv, word, x + (hot ? 34 : 0), y + 36, 22, inkOf(color), w - (hot ? 34 : 0) - (typeof vw === 'number' ? vw : 160) - 16, { font: 'bold' });
        } };
    }
    /** The word of a page, large and light, with its sign when it warns; returns the height it took. */
    function bigWord(cv, x, y, w, word, color, size) {
        const hot = color === 'bad' || color === 'warm', sg = hot ? Math.round(size * 0.9) : 0;
        const F = UI.fitLines(cv, word, size, { font: 'light', literal: false }, w - sg);
        if (hot) UI.stateSign(cv, color, x + size * 0.36, y + F.size * 0.66, Math.round(size * 0.66));
        UI.fitText(cv, word, x + sg, y + F.size, size, inkOf(color), { font: 'light', literal: false }, w - sg);
        return F.size + (F.lines.length - 1) * F.pitch + 14;
    }
    const bigWordH = (cv, w, word, color, size) => { const sg = color === 'bad' || color === 'warm' ? Math.round(size * 0.9) : 0, F = UI.fitLines(cv, word, size, { font: 'light', literal: false }, w - sg); return F.size + (F.lines.length - 1) * F.pitch + 14; };

    /** A temperature scale from -10 to 15 °C as a part: the freezing part and the ice band in their colours, the reading a mark. */
    function tempScale(cv, x, w, temp, at, big) {
        const lo = -10, hi = 15, P = (c) => x + (Math.max(lo, Math.min(hi, c)) - lo) / (hi - lo) * w, top = big ? 34 : 10;
        return { h: top + 58, draw: (y) => {
            const by = y + top;
            cv.roundRect(x, by, w, 6, 3, ink(0.2));
            cv.roundRect(x, by, P(0) - x, 6, 3, UI.stateInk('bad'));
            cv.fillRect(P(0), by, P(at) - P(0), 6, UI.stateInk('warm'));
            for (let c = lo; c <= hi; c += 5) text(cv, Math.round(U().temp(c)) + (c === hi ? ' ' + U().tempU : ''), P(c), by + 38, 22, ink(SOFT), { align: c === hi ? 'right' : c === lo ? 'left' : 'center' });
            if (big) {
                text(cv, UI.litText('freezing'), x, by - 12, 22, UI.stateInk('bad'));
                if (at >= 2) text(cv, UI.litText('ice band'), Math.max(P(0), x + tw(cv, 'freezing') + 24), by - 12, 22, UI.stateInk('warm'));
            }
            if (isNum(temp)) { const m = P(UI.glide('rcb|scale|' + x + '|' + big, temp, {})); cv.roundRect(m - 3, by - 9, 6, 24, 3, ink()); }
        } };
    }
    /** Steady, breezy, gusty as three parts of a fine line with their names under them, the value a mark. */
    function windMeter(cv, x, w, wd) {
        const l = M.limits(wd.by), top = l.g * 1.7, P = (v) => x + Math.max(0, Math.min(1, v / top)) * w;
        return { h: 68, draw: (y) => {
            const by = y + 12;
            cv.roundRect(x, by, P(l.b) - x - 3, 6, 3, ink(0.3));
            cv.fillRect(P(l.b), by, P(l.g) - P(l.b) - 3, 6, ink(0.55));
            cv.roundRect(P(l.g), by, x + w - P(l.g), 6, 3, UI.stateInk('warm'));
            [['steady', x, 'left', ink(SOFT)], ['breezy', (P(l.b) + P(l.g)) / 2, 'center', ink(SOFT)], ['gusty', x + w, 'right', UI.stateInk('warm')]].forEach((q) => text(cv, UI.litText(q[0]), q[1], by + 38, 22, q[3], { align: q[2] }));
            if (isNum(wd.value)) { const m = P(UI.glide('rcb|wind|' + wd.by + '|' + x, wd.value, {})); cv.roundRect(m - 3, by - 9, 6, 24, 3, ink()); }
        } };
    }

    /* ---------- Now ---------- */

    function pageNow(cv, v, st, e) {
        const k = cols(0.47), L = k.L, T0 = k.T0, B = k.B, lw = k.lw, top = T0 + 50;
        head(cv, L, T0, 'Right now', INFO.verdict);
        const items = [];
        if (v.has('outside')) items.push({ head: 'outside', value: U().temp(v.outside).toFixed(1), unit: U().tempU });
        if (v.has('speed')) items.push({ head: 'speed', value: String(Math.round(U().speed(v.speed))), unit: U().speedU });
        if (v.has('night')) items.push({ head: 'light', words: v.night ? 'night' : 'day' });
        const figs = items.length ? PT.rowOf(L, lw, items.map((g) => (fx, fw) => PT.figure(cv, fx, fw, g)), 24) : null, fh = figs ? figs.h : 0;
        const size = B - T0 < 480 ? 56 : 72, wh = bigWordH(cv, lw, e.ov.word, e.ov.color, size);
        const parts = [{ h: wh, draw: (y) => { bigWord(cv, L, y, lw, e.ov.word, e.ov.color, size); } }, PT.text(cv, L, lw, e.ov.why, ink())];
        lane(cv, 'rcnow', L, top, lw, B - top - fh - 6, parts);
        if (figs) figs.draw(B - fh);

        const x = k.x1, w = k.rw, ww = WIND[e.wd.state];
        lane(cv, 'rcnow2', x, T0, w, B - T0, [
            headPart(cv, x, 'Ice', INFO.ice),
            wordRow(cv, x, w, e.ic.word, e.ic.color, v.has('outside') ? X.deg(v.outside) : '--'),
            tempScale(cv, x, w, v.has('outside') ? v.outside : null, e.at, false),
            PT.text(cv, x, w, X.trendText(e.tr)),
            PT.gap(10),
            headPart(cv, x, 'Side wind (estimate)', INFO.wind),
            wordRow(cv, x, w, ww[0], ww[1], X.windText(e.wd)),
            windMeter(cv, x, w, e.wd),
            PT.text(cv, x, w, e.wd.state === 'unknown' ? 'needs straight driving above ' + X.fast() : 'straight stretches above ' + X.fast() + ', the last 2 minutes'),
        ]);
    }

    /* ---------- Ice risk ---------- */

    function pageIce(cv, v, st, e) {
        const k = cols(0.42), L = k.L, T0 = k.T0, B = k.B, lw = k.lw, top = T0 + 50, has = v.has('outside');
        head(cv, L, T0, 'Outside temperature', INFO.outside);
        const hot = e.ic.color === 'bad' || e.ic.color === 'warm';
        const parts = [{ h: 84, draw: (y) => {
            const vw = cv.text(has ? U().temp(UI.glide('rcb|big', v.outside, {})).toFixed(1) : '--', L - 1, y + 64, 64, ink(), { font: 'light', literal: true });
            text(cv, U().tempU, L + vw + 10, y + 64, 22, ink(SOFT));
        } }];
        const WF = linesOf(cv, e.ic.word, 22, lw - (hot ? 34 : 0), 'bold');
        parts.push({ h: WF.lines.length * WF.pitch + 6, draw: (y) => { if (hot) UI.stateSign(cv, e.ic.color, L + 12, y + 20, 22); fit(cv, e.ic.word, L + (hot ? 34 : 0), y + 28, 22, inkOf(e.ic.color), lw - (hot ? 34 : 0), { font: 'bold' }); } });
        parts.push(PT.text(cv, L, lw, X.trendText(e.tr)));
        parts.push(tempScale(cv, L, lw, has ? v.outside : null, e.at, true));
        ['Bridges and overpasses freeze first.', 'Shade and forest roads stay icy longer.', 'On clear, still nights the road can be colder than the air.'].forEach((s) => {
            const F = linesOf(cv, s, 22, lw - 26);
            parts.push({ h: F.lines.length * F.pitch + 10, draw: (y) => { cv.circle(L + 8, y + 20, 4, UI.stateInk('warm')); fit(cv, s, L + 26, y + 28, 22, ink(), lw - 26); } });
        });
        lane(cv, 'rcice', L, top, lw, B - top, parts);

        const x = k.x1, w = k.rw;
        head(cv, x, T0, 'The last 30 minutes', INFO.iceChart);
        const cs = (v.temps || []).map((q) => q.c);
        const lo = Math.min(-2, Math.floor((cs.length ? Math.min.apply(null, cs) : 0) - 2)), hi = Math.max(e.at + 4, Math.ceil((cs.length ? Math.max.apply(null, cs) : 0) + 2));
        const ylo = U().temp(lo), yhi = X.axisTop(ylo, U().temp(hi));
        const rs = M.runs(v.temps || [], st.now, M.TEMP_MS, (q) => U().temp(q.c));
        UI.fineRuns(cv, x, top, w, B - top, { runs: rs, lo: ylo, hi: yhi, unit: U().tempU, xLabels: X.X_LABELS, empty: 'Collecting: one reading every 30 s',
            bands: [{ from: U().temp(0), to: U().temp(e.at), level: 'warm' }, { from: -1e9, to: U().temp(0), level: 'bad' }],
            marks: [{ value: U().temp(e.at), text: 'ice line ' + X.deg(e.at, 0), level: 'warm', line: false }].concat(e.at >= 2 ? [{ value: U().temp(0), text: 'freezing', level: 'bad', line: false }] : []) });
    }

    /* ---------- Side wind ---------- */

    function pageWind(cv, v, st, e) {
        const k = cols(0.42), L = k.L, T0 = k.T0, B = k.B, lw = k.lw, top = T0 + 50, ww = WIND[e.wd.state], s = e.stats, steer = s.by === 'steer';
        head(cv, L, T0, 'Side wind now (estimate)', INFO.wind);
        const size = 56, wh = bigWordH(cv, lw, ww[0], ww[1], size);
        const rows = [['Straight, ' + X.fast() + ' and more', s.fastMin, ' min', s.fastMin < 10 ? 1 : 0], ['Gusty', s.gustyMin, ' min', 1], ['Strongest', s.worst, steer ? ' deg' : ' g', steer ? 1 : 3]];
        const parts = [
            { h: wh, draw: (y) => { bigWord(cv, L, y, lw, ww[0], ww[1], size); } },
            PT.text(cv, L, lw, steer ? 'steering corrections ' + X.windText(e.wd) : X.windText(e.wd), ink()),
            windMeter(cv, L, lw, e.wd),
            PT.text(cv, L, lw, e.wd.why),
        ].concat(rows.map((q) => PT.pair(cv, L, lw, q[0], isNum(q[1]) ? q[1].toFixed(q[3]) + q[2] : '--')));
        lane(cv, 'rcwind', L, top, lw, B - top, parts);

        const x = k.x1, w = k.rw;
        head(cv, x, T0, (steer ? 'Steering corrections' : 'Sideways movement') + ', the last 30 minutes', INFO.windChart);
        const l = M.limits(s.by), unit = steer ? 'deg' : 'g', rs = M.runs(v.points || [], st.now, M.WIN, (p) => (p.straight ? M.valOf(p, s.by) : null));
        const hi = X.axisTop(0, steer ? Math.max(5, Math.ceil((s.worst || 0) + 1)) : Math.max(0.08, (s.worst || 0) * 1.2));
        UI.fineRuns(cv, x, top, w, B - top, { runs: rs, lo: 0, hi: hi, unit: unit, xLabels: X.X_LABELS, empty: 'Only straight stretches above ' + X.fast() + ' count: none yet',
            marks: [{ value: l.b, text: 'breezy' }, { value: l.g, text: 'gusty', level: 'warm' }] });
    }

    return [pageNow, pageIce, pageWind];
};
