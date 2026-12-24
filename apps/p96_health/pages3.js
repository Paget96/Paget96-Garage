// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health in the black look: History, Events and the developer's Compare page.
 *
 * As on the other black pages: one statement, the subject beside it, lists that scroll under the finger. Nothing is
 * smaller than 22 px and nothing stands in a box. The data is what view.js shows in the other themes.
 */
module.exports = function (X) {
    const UI = X.UI, M = X.M, C = UI.C, unitsOf = X.unitsOf, info = X.info;
    const TOP = UI.CONTENT_TOP, X0 = UI.MARGIN, X1 = UI.W - UI.MARGIN;
    const ink = (a) => UI.blackInk(a), SOFT = 0.82;
    const room = () => ({ T0: TOP - 12, B: TOP + (isFinite(UI.hh()) ? UI.hh() : 392), L: X0 + 4, R: X1 });
    const lev = (c) => (c === 'bad' ? 'bad' : c === 'warm' || c === 'watch' ? 'warm' : c === 'ok' ? 'ok' : 'dim');
    const caps = (cv, x, y, text, inf) => {
        const w = cv.text(UI.litText(text).toUpperCase(), x, y, 17, ink(SOFT), { font: 'label', spacing: 2, literal: true });
        if (inf) { UI.infoIcon(cv, x + w + 22, y - 6); UI.infoTarget(cv, x + w + 2, y - 26, 42, 40, inf); }
        return w;
    };
    const L22 = { font: 'label', literal: true };
    /** A capsule action that can be asleep: pale words and no touch while `on` is false. Left edge at x; returns its width. */
    function act(cv, x, y, label, on, fn, key) {
        const tx = UI.litText(label), w = Math.ceil(cv.textWidth(tx, 22, L22)) + 44;
        UI.ctlFace(cv, x, y, w, 44, on ? 'ctl' : 'field');
        cv.text(tx, x + w / 2, y + 29, 22, ink(on ? 1 : 0.45), { font: 'label', align: 'center', literal: true });
        if (on && fn && cv.target) cv.target(x, y - 6, w, 56, fn, key, 22);
        return w;
    }
    /** Words in full at 22 px in the width w, from the baseline y on; returns the height they took. */
    function words(cv, text, x, y, w, c, font) {
        const F = { font: font || 'label', literal: true }, T = UI.fitLines(cv, UI.litText(text), 22, F, w);
        UI.fitText(cv, UI.litText(text), x, y, 22, c || ink(SOFT), F, w);
        return T.lines.length * T.pitch;
    }

    /* ---------- History ---------- */

    function historyPage(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, wk = M.weekly(S.scores || [], S.at, 12), have = wk.filter((v) => v != null);
        const LW = Math.round((R - L) * 0.54), first = have[0], last = have[have.length - 1], d = have.length ? Math.round(last - first) : 0;
        // (the words as the other themes say them, whole, so they are in the language; the reason after the colon goes under them)
        const whole = UI.litText(d < -1 ? 'Slowly down ' + -d + ' points in 12 weeks' + (S.downBecause ? ': ' + S.downBecause : '.') : d > 1 ? 'Up ' + d + ' points in 12 weeks.' : 'Steady over 12 weeks.');
        const cut = whole.indexOf(': '), up1 = (q) => q.charAt(0).toUpperCase() + q.slice(1);
        const st = !have.length ? { level: 'dim', text: UI.litText('No score yet'), sub: UI.litText('The first one comes with the first scan.'), literal: true }
            : { level: d < -1 ? 'warm' : 'ok', text: (cut > 0 ? whole.slice(0, cut) : whole).replace(/\.$/, ''), sub: cut > 0 ? up1(whole.slice(cut + 2)) : '', literal: true };
        const h0 = UI.statement(cv, L, T0, LW, Object.assign(st, { info: info('hist') }));
        caps(cv, L, T0 + h0 + 34, 'Health score, last 12 weeks');
        UI.fineChart(cv, L, T0 + h0 + 50, LW, B - T0 - h0 - 54, { values: have, min: 60, max: 100, ticks: [60, 70, 80, 90, 100], left: '12 weeks ago', right: 'now', empty: 'The first week comes with the first scan' });
        // what changed, all of it, newest first; under it your baseline
        const x2 = L + LW + 50, w2 = R - x2, b = S.baseline, nb = b ? b.diff.length : 0;
        caps(cv, x2, T0 + 22, 'What changed', info('changes'));
        const items = (S.changes || []).map((c) => ({ level: lev(c.kind), text: UI.litText(c.text), sub: UI.litText(M.ago(c.t, S.at)) }));
        if (!items.length) items.push({ level: 'dim', text: UI.litText('Nothing yet: changes show here as they happen.') });
        UI.sayList(cv, x2, T0 + 44, w2, B - T0 - 44 - 62, items, 'hist|changes');
        cv.fillRect(x2, B - 58, w2, 1, ink(0.12));
        UI.quietAction(cv, R, B - 46, !b ? 'Set a baseline' : nb ? 'Since your baseline: ' + nb + (nb === 1 ? ' difference' : ' differences') : 'Since your baseline: no difference', A.askBaseline, 'baseline');
        void t; void V;
    }

    /* ---------- Events ---------- */

    function eventsPage(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, U = unitsOf(S.values), list = S.events || [];
        const LW = Math.round((R - L) * 0.42), sel = Math.max(0, Math.min(list.length - 1, V.evSel || 0));
        caps(cv, L, T0 + 22, 'What happened, newest first', info('events'));
        // what the misfires of the last 90 days have in common stands first in the list
        const mp = (S.misfires || []).length ? X.MF.pattern(S.misfires, S.at) : null, tw = LW - 56;
        const head = mp ? UI.litText('Misfires, 90 days: ' + mp.total + '. ' + mp.words) + (Object.keys(mp.by).length > 1 ? ' ' + UI.litText('Per cylinder: ' + Object.keys(mp.by).map((k) => k + ' = ' + mp.by[k]).join(', ')) : '') : null;
        const hH = head ? UI.fitLines(cv, head, 22, L22, LW - 44).lines.length * 30 + 22 : 0;
        const rows = list.map((e) => {
            const tt = X.eventTitle(e), when = UI.litText(M.ago(e.t, S.at) + ', ' + UI.T.hhmm(e.t)) + '  \u00b7  ' + UI.litText(X.misfireAt(e.at || {}, U));
            const a = UI.fitLines(cv, UI.litText(tt), 24, { font: 'bold', literal: true }, tw), b = UI.fitLines(cv, when, 22, L22, tw);
            return { e: e, tt: UI.litText(tt), when: when, a: a, h: a.lines.length * a.pitch + b.lines.length * b.pitch + 22 };
        });
        const top = T0 + 40, area = B - top, total = hH + rows.reduce((n, q) => n + q.h, 0);
        if (!list.length && !head) words(cv, 'Nothing yet. While Health is open and the car drives, every misfire, knock and lean or rich moment is kept here with the values of that moment.', L, top + 30, LW - 8);
        const sc = UI.scroller(cv, 'events', L - 8, top, LW + 12, area, total);
        sc.begin();
        let y = top - sc.off;
        if (head) {
            if (sc.shows(y, hH)) { if (mp.cyl) UI.stateSign(cv, 'warm', L + 12, y + 17, 22); else cv.circle(L + 12, y + 17, 4, ink(0.6)); UI.fitText(cv, head, L + 36, y + 24, 22, ink(SOFT), L22, LW - 44); cv.fillRect(L, y + hH - 8, LW - 8, 1, ink(0.12)); }
            y += hH;
        }
        rows.forEach((q, i) => {
            if (sc.shows(y, q.h)) {
                if (i === sel) { cv.roundRect(L - 6, y, LW + 4, q.h - 6, 12, ink(0.07)); cv.roundRect(L - 6, y + 10, 3, q.h - 26, 1.5, UI.amb(1, true)); }
                UI.stateSign(cv, q.e.level === 'bad' ? 'bad' : 'warm', L + 22, y + 26, 24);
                UI.fitText(cv, q.tt, L + 48, y + 32, 24, ink(), { font: 'bold', literal: true }, tw);
                UI.fitText(cv, q.when, L + 48, y + 32 + q.a.lines.length * q.a.pitch, 22, ink(SOFT), L22, tw);
                if (cv.target) cv.target(L - 6, y, LW + 4, q.h - 6, () => A.evSel(i), 'hev|' + i, 10);
            }
            y += q.h;
        });
        sc.end();
        const e = list[sel], x2 = L + LW + 50, w2 = R - x2;
        if (!e) return;
        // the moment: what it was and what Health makes of it, its values, then the 20 s that led to it
        const a = e.at || {}, bad = e.level === 'bad';
        const cells = [['Revs', a.rpm, 0, 'rpm'], ['Load', a.load, 0, '%'], ['Gear', a.gear, 0, ''], ['Speed', a.speed == null ? null : U.speed ? U.speed(a.speed) : a.speed, 0, U.speedU || 'km/h'],
            ['Coolant', a.coolant == null ? null : U.temp(a.coolant), 0, U.tempU], ['Knock', a.knock, 1, '\u00b0 back'], [U.afr ? 'Air to fuel' : 'Lambda', a.lambda == null ? null : U.mix(a.lambda), U.mixD, U.afr ? 'AFR' : ''],
            ['Fuel rail', a.rail == null ? null : U.press(a.rail), 0, U.pressU], ['Boost', a.boost == null ? null : U.press(a.boost), 1, U.pressU], ['Intake air', a.intake == null ? null : U.temp(a.intake), 0, U.tempU]]
            .filter((c) => c[1] != null);
        const need = Math.max.apply(null, [132].concat(cells.map((c) => cv.textWidth(UI.tr ? UI.tr(c[0]) : c[0], 22, L22) + 20))), cols = Math.max(2, Math.min(5, Math.floor(w2 / need))), cw = w2 / cols, cellH = Math.ceil(cells.length / cols) * 74;
        const txt = X.eventWords(e.words || ''), sH = 38 + (txt ? UI.fitLines(cv, txt, 22, L22, w2).lines.length * 30 + 8 : 0);
        const b = e.before || [], gh = Math.max(120, B - T0 - sH - cellH - 96), all = sH + 14 + cellH + 62 + gh + 34;
        const s2 = UI.scroller(cv, 'events|at|' + sel, x2 - 6, T0, w2 + 12, B - T0, all);
        s2.begin();
        y = T0 - s2.off;
        if (s2.shows(y, sH)) UI.statement(cv, x2, y, w2, { level: bad ? 'bad' : 'warm', text: UI.litText(X.eventTitle(e)), sub: txt, literal: true });
        y += sH + 14;
        cells.forEach((c, i) => {
            const cx = x2 + (i % cols) * cw, cy = y + Math.floor(i / cols) * 74;
            if (!s2.shows(cy, 70)) return;
            UI.fitText(cv, c[0], cx, cy + 22, 22, ink(SOFT), { font: 'label' }, cw - 12);
            UI.figure(cv, cx, cy + 56, String(c[1].toFixed ? c[1].toFixed(c[2]) : c[1]).replace(/(\d)(\d{3})$/, '$1 $2'), c[3] ? UI.litText(c[3]) : null, 28);
        });
        y += cellH;
        if (!s2.shows(y, 62 + gh + 34)) { s2.end(); return; }
        UI.ambLine(cv, x2, y + 4, w2);
        const third = e.kind === 'knock' || (b[0] && b[0].knock != null) ? ['knock', 'Knock, \u00b0 back', 0, 6, C.amber] : b[0] && b[0].lambda != null ? ['lambda', 'Lambda', 0.85, 1.15, C.amber] : null;
        const lines = [['rpm', 'Revs', 0, 7000, ink()], ['load', 'Load', 0, 100, UI.ambRed() ? ink(0.6) : UI.amb(1, true)]].concat(third ? [third] : []);
        // the legend, at the right of the head when it has the room, else under it
        const hw = caps(cv, x2, y + 36, 'What led to it, the 20 s before'), lg = lines.map((ln) => UI.litText(ln[1])), lgW = lg.reduce((n, q) => n + cv.textWidth(q, 22, L22) + 54, 0);
        let lx = x2 + w2 - lgW + 20;
        const ly = hw + 30 + lgW > w2 ? y + 66 : y + 38;
        lines.forEach((ln, i) => { cv.roundRect(lx, ly - 9, 22, 4, 2, ln[4]); lx += 30 + cv.text(lg[i], lx + 30, ly, 22, ink(SOFT), L22) + 24; });
        const gy = ly + 20, g2 = y + 62 + gh - gy, XX = (dt) => x2 + w2 * (dt + 20) / 20;
        cv.fillRect(x2, gy + g2, w2, 1, ink(0.2));
        lines.forEach((ln) => {
            const pts = b.filter((s) => s[ln[0]] != null).map((s) => [XX(s.dt), gy + g2 - g2 * Math.max(0, Math.min(1, (s[ln[0]] - ln[2]) / (ln[3] - ln[2])))]);
            if (pts.length > 1) cv.stroke(pts, 3, ln[4]);
        });
        cv.fillRect(Math.round(XX(0)) - 2, gy - 2, 2, g2 + 4, UI.stateInk(bad ? 'bad' : 'warm'));
        cv.text(UI.litText('-20 s'), x2, gy + g2 + 28, 22, ink(SOFT), L22);
        cv.text(UI.litText('-10 s'), XX(-10), gy + g2 + 28, 22, ink(SOFT), { font: 'label', align: 'center', literal: true });
        cv.text(UI.litText('the moment'), XX(0), gy + g2 + 28, 22, UI.stateInk(bad ? 'bad' : 'warm'), { font: 'label', align: 'right', literal: true });
        s2.end();
        void t;
    }

    /* ---------- Compare (the developer's page: Signal Hunter and the body controller finder) ---------- */

    const shortVal = (v) => (v === null ? 'null' : typeof v === 'string' ? v : String(v));
    function comparePage(cv, S, V, A) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, h = S.hunter || {}, live = !S.demo, snaps = h.snaps || { on: 0, off: 0 };
        const w1 = Math.round((R - L - 50) * 0.54), x2 = L + w1 + 50, w2 = R - x2;
        // Signal Hunter: Start or Stop, Mark, then what changed around the mark
        caps(cv, L, T0 + 22, 'Signal Hunter', info('hunter'));
        let bx = L;
        bx += act(cv, bx, T0 + 40, h.running ? 'Stop' : 'Start', live, A.hunterRun, 'hunterrun') + 12;
        act(cv, bx, T0 + 40, 'Mark', live && h.running && !h.quiet, A.hunterMark, 'huntermark');
        const st = !h.running ? 'Tap Start, keep still 10 s, do something in the car, then tap Mark.'
            : h.quiet ? 'Keep still: learning the noise, ' + h.quietLeft + ' s'
                : h.fields + ' fields, ' + h.noise + ' change by themselves' + (h.marks ? ', ' + h.marks + ' marks' : '');
        let y = T0 + 122;
        y += words(cv, st, L, y, w1) + 8;
        const ch = h.changes;
        if (ch) {
            y += words(cv, ch.list.length ? 'Changed around the last mark' + (ch.waiting ? ', still watching' : '') : ch.waiting ? 'Nothing yet, still watching' : 'Nothing changed around the mark', L, y, w1, ink(), 'bold') + 2;
            const top = y - 20, rows = ch.list.map((c) => ({ c: c, k: UI.fitLines(cv, c.key, 22, L22, w1 - 8), v: UI.fitLines(cv, UI.litText(shortVal(c.from) + ' to ' + shortVal(c.to)), 22, L22, w1 - 120) }));
            rows.forEach((q) => { q.h = (q.k.lines.length + q.v.lines.length) * 28 + 14; });
            const total = rows.reduce((n, q) => n + q.h, 0) + (ch.more ? 34 : 0), sc = UI.scroller(cv, 'cmp|changes', L - 6, top, w1 + 12, B - top, total);
            sc.begin();
            let yy = top - sc.off;
            rows.forEach((q) => {
                if (sc.shows(yy, q.h)) {
                    q.k.lines.forEach((ln, i) => cv.text(ln, L, yy + 24 + i * 28, 22, ink(), L22));
                    const vy = yy + 24 + q.k.lines.length * 28;
                    q.v.lines.forEach((ln, i) => cv.text(ln, L, vy + i * 28, 22, UI.stateInk('warm'), L22));
                    cv.text((q.c.at >= 0 ? '+' : '') + (q.c.at / 1000).toFixed(1) + ' s', L + w1 - 4, vy, 22, ink(SOFT), { font: 'label', align: 'right', literal: true });
                    cv.fillRect(L, yy + q.h - 5, w1 - 4, 1, ink(0.12));
                }
                yy += q.h;
            });
            if (ch.more && sc.shows(yy, 34)) cv.text(UI.litText('and ' + ch.more + ' more'), L, yy + 24, 22, ink(SOFT), L22);
            sc.end();
        }
        // the body controller finder: Learn, snapshots with it ON and OFF, then what differs
        caps(cv, x2, T0 + 22, 'Body controller', info('finder'));
        bx = x2;
        bx += act(cv, bx, T0 + 40, h.learning ? 'Pause learn' : h.learnDone ? 'Learn again' : 'Learn', live && h.running, A.learn, 'learn') + 10;
        bx += act(cv, bx, T0 + 40, 'ON', live && h.running && h.at != null, () => A.snap('on'), 'snapon') + 10;
        bx += act(cv, bx, T0 + 40, 'OFF', live && h.running && h.at != null, () => A.snap('off'), 'snapoff') + 10;
        act(cv, bx, T0 + 40, 'Clear', live && !!(snaps.on || snaps.off), A.snapClear, 'snapclear');
        const lin = Object.keys(h.lin || {}).filter((k) => /^40:(DA5F|E3D1)$/.test(k)), found = h.found;
        const say = UI.litText('Learn ' + Math.round((h.learn || 0) * 100) + ' %, ' + (h.learned || 0) + ' found' + (h.absent && h.absent.length ? ', no answer from ' + h.absent.map(X.hexAddr).join(', ') : '')
            + '. Snapshots ON ' + snaps.on + ' of 2, OFF ' + snaps.off + ' of 2');
        const parts = [{ t: say, c: ink(SOFT) }].concat(lin.map((k) => ({ t: k + '  ' + h.lin[k], c: ink(SOFT) })))
            .concat([{ t: UI.litText(found ? (found.length ? 'Differs between ON and OFF' : 'Nothing differs between ON and OFF') : 'Two snapshots with it ON, two with it OFF, then the difference shows here.'), c: found ? ink() : ink(SOFT), f: found ? 'bold' : 'label', gap: 10 }]);
        (found || []).forEach((f) => { parts.push({ t: f.key, c: ink(), f: 'bold', gap: 8 }); parts.push({ t: UI.litText('ON') + ' ' + f.on, c: UI.stateInk('warm') }); parts.push({ t: UI.litText('OFF') + ' ' + f.off, c: ink(SOFT) }); });
        parts.forEach((p) => { p.n = UI.fitLines(cv, p.t, 22, { font: p.f || 'label', literal: true }, w2 - 8); p.h = p.n.lines.length * 28 + (p.gap || 0); });
        const top2 = T0 + 100, s2 = UI.scroller(cv, 'cmp|finder', x2 - 6, top2, w2 + 12, B - top2, parts.reduce((n, p) => n + p.h, 0) + 8);
        s2.begin();
        y = top2 - s2.off;
        parts.forEach((p) => {
            if (s2.shows(y, p.h)) p.n.lines.forEach((ln, i) => cv.text(ln, x2, y + (p.gap || 0) + 22 + i * 28, 22, p.c, { font: p.f || 'label', literal: true }));
            y += p.h;
        });
        s2.end();
        void V;
    }

    return { historyPage, eventsPage, comparePage };
};
