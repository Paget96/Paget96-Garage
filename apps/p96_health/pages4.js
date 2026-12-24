// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health in the black look: Diagnose and Recorder.
 *
 * Both are a list at one side and what the chosen line holds at the other. Every list scrolls under the finger, every
 * word is at least 22 px and stands in full, and an action is a capsule (the main one filled with the ambient light).
 */
module.exports = function (X) {
    const UI = X.UI, M = X.M, unitsOf = X.unitsOf, info = X.info, DG = X.DG, RC = X.RC;
    const TOP = UI.CONTENT_TOP, X0 = UI.MARGIN, X1 = UI.W - UI.MARGIN;
    const ink = (a) => UI.blackInk(a), SOFT = 0.82;
    const room = () => ({ T0: TOP - 12, B: TOP + (isFinite(UI.hh()) ? UI.hh() : 392), L: X0 + 4, R: X1 });
    const lev = (c) => (c === 'bad' ? 'bad' : c === 'warm' || c === 'watch' ? 'warm' : c === 'ok' ? 'ok' : 'dim');
    const inkOf = (lv, soft) => (lv === 'bad' || lv === 'warm' || lv === 'ok' ? UI.stateInk(lv) : ink(soft ? SOFT : 1));
    const caps = (cv, x, y, text, inf) => {
        const w = cv.text(UI.litText(text).toUpperCase(), x, y, 17, ink(SOFT), { font: 'label', spacing: 2, literal: true });
        if (inf) { UI.infoIcon(cv, x + w + 22, y - 6); UI.infoTarget(cv, x + w + 2, y - 26, 42, 40, inf); }
        return w;
    };
    const L22 = { font: 'label', literal: true };
    /**
     * Capsule actions in rows that end at `bottom`: items [{ label, run, on (false = asleep), main, chosen, key }].
     * As many in a row as the width holds, the rest in a row above. Returns the y of the top row.
     */
    function actions(cv, x, w, bottom, items, gap) {
        gap = gap == null ? 12 : gap;
        const list = items.filter(Boolean).map((b) => { const tx = UI.litText(b.label); return { b: b, tx: tx, w: Math.min(w, Math.ceil(cv.textWidth(tx, 22, L22)) + 44) }; });
        const rows = [[]];
        let used = 0;
        list.forEach((q) => { if (used && used + q.w > w) { rows.push([]); used = 0; } rows[rows.length - 1].push(q); used += q.w + gap; });
        const top = bottom - rows.length * 44 - (rows.length - 1) * 10;
        rows.forEach((row, j) => {
            let bx = x;
            const y = top + j * 54;
            row.forEach((q) => {
                const on = q.b.on !== false && !!q.b.run, fill = q.b.main || q.b.chosen;
                UI.ctlFace(cv, bx, y, q.w, 44, fill && (on || q.b.chosen) ? 'primary' : on ? 'ctl' : 'field');
                UI.fitText(cv, q.tx, bx + q.w / 2, y + 29, 22, fill && (on || q.b.chosen) ? UI.C.onAccent : ink(on ? 1 : 0.45), { font: 'label', align: 'center', literal: true }, q.w - 24);
                if (on && cv.target) cv.target(bx, y - 4, q.w, 52, q.b.run, q.b.key, 22);
                bx += q.w + gap;
            });
        });
        return top;
    }
    /** Lines of text for a scrolled list: { str, size, c, font, n (lines), h }. */
    const line = (cv, str, w, c, font, size) => { const T = UI.fitLines(cv, str, size || 22, { font: font || 'label', literal: true }, w); return { str: str, size: size || 22, c: c, font: font || 'label', h: T.lines.length * T.pitch }; };
    const put = (cv, q, x, y, w) => UI.fitText(cv, q.str, x, y + q.size, q.size, q.c, { font: q.font, literal: true }, w);

    /* ---------- Diagnose ---------- */

    const NEEDS = (U) => ({ pull: 'driving in a gear with load', ratio: 'driving in a gear', boost: 'a steady pull over 1500 rpm', warm: 'a warm engine, 15 minutes after the start',
        steer: 'over ' + Math.round(U.speed(30)) + ' ' + U.speedU + ' with the steering angle' });

    /** The checks right now, and what the driver can do. False when there is nothing yet. */
    function checks(cv, g, L, w, T0, B, U, live, A) {
        caps(cv, L, T0 + 22, 'Diagnose', info('diag'));
        if (!g) { cv.text(UI.litText('Starts with the engine.'), L, T0 + 70, 22, ink(SOFT), L22); return false; }
        const hl = X.healthLine(g), by = actions(cv, L, w, B - 2, [
            { label: 'Freeze', main: true, run: A.diagFreeze, on: live, key: 'diag|freeze' },
            { label: 'Save as healthy', run: A.diagHealthy, on: live, key: 'diag|healthy' },
            { label: g.test ? 'Stop test, ' + g.test.points + ' points' : 'Start test', run: A.diagTest, key: 'diag|test' }]);
        const H = UI.fitLines(cv, UI.litText(hl[0]), 22, L22, w - 34), hy = by - 14 - H.lines.length * H.pitch;
        if (lev(hl[1]) !== 'dim') UI.stateSign(cv, lev(hl[1]), L + 12, hy + 16, 22); else cv.circle(L + 12, hy + 16, 4, ink(0.6));
        UI.fitText(cv, UI.litText(hl[0]), L + 34, hy + 22, 22, inkOf(lev(hl[1]), true), L22, w - 34);
        const needs = NEEDS(U), top = T0 + 40, area = hy - 10 - top;
        const rows = g.checks.map((c) => {
            const word = UI.litText(X.DIAG_WORD[c.level] || ''), ww = cv.textWidth(word, 22, L22) + 20;
            const now = c.level === 'off' ? 'Waits for ' + needs[c.id] : X.diagBucket(c.bucket, U) + ': now ' + X.diagValue(c.id, c.actual, U) + (c.level === 'learning' ? ', ' + c.n + ' of ' + c.need + ' learned' : ', usually ' + X.diagValue(c.id, c.expected, U));
            const a = line(cv, UI.litText(c.name), w - ww, ink(c.level === 'off' ? SOFT : 1), 'bold', 24), b = line(cv, UI.litText(now), w - 8, ink(SOFT));
            return { c: c, a: a, b: b, word: word, h: a.h + b.h + 20 };
        });
        const sc = UI.scroller(cv, 'diag|checks', L - 6, top, w + 12, area, rows.reduce((n, q) => n + q.h, 0));
        sc.begin();
        let y = top - sc.off;
        rows.forEach((q) => {
            if (sc.shows(y, q.h)) {
                put(cv, q.a, L, y + 4, w - 8);
                cv.text(q.word, L + w - 4, y + 28, 22, inkOf(lev(X.DIAG_COL[q.c.level]), true), { font: 'label', align: 'right', literal: true });
                put(cv, q.b, L, y + 4 + q.a.h, w - 8);
                cv.fillRect(L, y + q.h - 6, w - 4, 1, ink(0.12));
            }
            y += q.h;
        });
        sc.end();
        return true;
    }
    /** A kept moment's 30 s: one lane per value, the moment as a line through all of them. */
    function timeline(cv, c, L, w, T0, B, U, A) {
        caps(cv, L, T0 + 22, 'Timeline', info('diagTimeline'));
        const by = actions(cv, L, w, B - 2, [{ label: 'Back to the checks', run: A.diagSel ? () => A.diagSel(null) : null, key: 'diag|back' }]);
        const hd = line(cv, UI.litText(c.name + ', ' + X.diagBucket(c.bucket, U)), w, ink(), 'bold', 24);
        put(cv, hd, L, T0 + 36, w);
        const ls = DG.lanes(c, 6), top = T0 + 44 + hd.h, bottom = by - 46, nameW = Math.min(260, Math.round(w * 0.34)), gx = L + nameW, gw = w - nameW - 4;
        const from = c.from != null ? c.from : -25000, to = c.to != null ? c.to : 5000;
        if (!ls.length) { cv.text(UI.litText('No values were kept for this moment.'), L, top + 30, 22, ink(SOFT), L22); return; }
        const lh = Math.max(66, Math.floor((bottom - top) / ls.length)), XX = (ms) => gx + gw * Math.max(0, Math.min(1, (ms - from) / (to - from)));
        const sc = UI.scroller(cv, 'diag|lanes|' + X.diagKey(c), L - 6, top, w + 12, bottom - top, ls.length * lh);
        sc.begin();
        ls.forEach((l, i) => {
            const y = top + i * lh - sc.off, h = lh - 14, YY = (v) => y + 4 + h - h * (v - l.lo) / (l.hi - l.lo), off = l.at != null;
            if (!sc.shows(y, lh)) return;
            cv.fillRect(gx, Math.round(y + h + 8), gw, 1, ink(0.12));
            UI.fitText(cv, UI.litText(l.name), L, y + lh / 2 - 6, 22, ink(off ? 1 : SOFT), { font: off ? 'bold' : 'label', literal: true }, nameW - 14);
            cv.text(X.laneText(l.id, DG.laneAt(l, 0), U), L, y + lh / 2 + 22, 22, off ? ink() : ink(SOFT), L22);
            // a gap of more than 2 s (the car sent nothing) is left open, not drawn over
            const color = i === 0 ? UI.stateInk('warm') : off ? UI.amb(1, true) : ink(0.7);
            let run = [];
            const flush = () => { if (run.length > 1) cv.stroke(run, i === 0 ? 3 : 2, color); run = []; };
            l.pts.forEach((p, k) => { if (k && p[0] - l.pts[k - 1][0] > 2000) flush(); run.push([XX(p[0]), YY(p[1])]); });
            flush();
            if (off && l.at >= from && l.at <= to) { const v = DG.laneAt(l, l.at); if (v != null) cv.circle(XX(l.at), YY(v), 5, color); }
        });
        cv.fillRect(Math.round(XX(0)) - 1, top, 2, bottom - top, UI.stateInk('bad'));
        sc.end();
        const ay = bottom + 30;
        cv.text(UI.litText(from / 1000 + ' s'), gx, ay, 22, ink(SOFT), L22);
        if (!to || gw > 520) cv.text(UI.litText((to ? -10 : -15) + ' s'), XX(to ? -10000 : -15000), ay, 22, ink(SOFT), { font: 'label', align: 'center', literal: true });
        cv.text(UI.litText('the moment'), XX(0) - (to ? 8 : 0), ay, 22, UI.stateInk('bad'), { font: 'label', align: 'right', literal: true });
        if (to) cv.text(UI.litText('+' + to / 1000 + ' s'), gx + gw, ay, 22, ink(SOFT), { font: 'label', align: 'right', literal: true });
    }
    /** The garage test before it starts: what is changed, what answers it, what must hold still. */
    function setup(cv, S, L, w, T0, B, live, A) {
        const p = DG.testOf(S.diagTest), nameOf = (id) => (id === 'none' ? 'Nothing' : DG.CH[id].name);
        caps(cv, L, T0 + 22, 'Garage test', info('diagTest'));
        const by = actions(cv, L, w, B - 2, [{ label: 'Start', main: true, run: A.diagStart, on: live, key: 'diag|start' }, { label: 'Cancel', run: A.diagTest, key: 'diag|cancel' }]);
        const top = T0 + 40, area = by - 12 - top, G = [['x', 'You change', DG.TEST_X], ['y', 'What answers', DG.TEST_Y], ['hold', 'Must stay the same', Object.keys(DG.TEST_HOLD)]];
        // measured first, so the three choices scroll as one list where the page is low
        // (line by line: a head, then each row of its choices, so a renderer that cannot clip still shows every whole line)
        const plan = [];
        G.forEach((q) => {
            const ids = q[2].filter((id) => !(q[0] === 'hold' ? id === p.x || id === p.y : q[0] === 'y' && id === p.x));   // a value cannot answer itself, nor be held while it changes
            plan.push({ head: q[1], h: 36 });
            let x = 0, row = [];
            ids.forEach((id) => { const bw = Math.min(w, Math.ceil(cv.textWidth(UI.litText(nameOf(id)), 22, L22)) + 44); if (x && x + bw > w) { plan.push({ q: q, ids: row, h: 54 }); x = 0; row = []; } row.push(id); x += bw + 10; });
            if (row.length) plan.push({ q: q, ids: row, h: 54 + 10 });
        });
        const sc = UI.scroller(cv, 'diag|setup', L - 6, top, w + 12, area, plan.reduce((n, q) => n + q.h, 0));
        sc.begin();
        let y = top - sc.off;
        plan.forEach((g) => {
            if (sc.shows(y, g.h)) {
                if (g.head) cv.text(UI.litText(g.head), L, y + 24, 22, ink(SOFT), L22);
                else actions(cv, L, w + 10, y + 48, g.ids.map((id) => ({ label: nameOf(id), chosen: p[g.q[0]] === id, run: A.diagPick ? () => A.diagPick(g.q[0], id) : null, key: 'diagp|' + g.q[0] + '|' + id })), 10);
            }
            y += g.h;
        });
        sc.end();
    }
    /** What was found, in plain words first, then each moment, newest first; a tap opens its Timeline. */
    function found(cv, g, x2, w2, T0, B, U, V, A, S) {
        caps(cv, x2, T0 + 22, 'Found', info('diagFound'));
        const w = w2 - 8, top = T0 + 40, T = (s, c, f, z) => line(cv, s, w - 12, c, f, z);
        // (a finding's state is its sign; the words stay white)
        const T2 = (s, c, f, z) => line(cv, s, w - 46, c, f, z);
        const rows = g.findings.map((f) => ({ sign: lev(f.level), t: f.what ? [T2(UI.litText(f.what + ', ' + X.diagBucket(f.bucket, U) + ': seen ' + f.seen), ink(), 'bold', 24), T2(UI.litText(f.text), ink(SOFT))] : [T2(UI.litText(f.text), ink(SOFT))], gap: 14 }));
        if (!g.caught.length) rows.push({ t: [T(UI.litText(g.learning ? 'Learning how this car usually behaves.' : 'Nothing unusual yet.'), ink(SOFT))], gap: 0 });
        g.caught.forEach((c, i) => {
            const own = c.check === 'freeze', known = !own && typeof c.y === 'number' && typeof c.expected === 'number';
            const t = [T(M.dateText(c.t) + ', ' + UI.T.hhmm(c.t), ink(SOFT)), T(UI.litText((own ? c.name : DG.whatOf(c)) + ', ' + X.diagBucket(c.bucket, U)), ink(c.old ? SOFT : 1), 'bold', 24)];
            if (known) t.push(T(UI.litText(X.diagValue(c.check, c.y, U) + ', usually ' + X.diagValue(c.check, c.expected, U)), ink(SOFT)));
            if (c.old) t.push(T(UI.litText('Kept by the older, too strict rule: most likely nothing.'), ink(SOFT)));
            else {
                // another check off before it is the strongest sign; a value that moved before may be the cause, or just driving
                const at = (m) => ' (' + (m.at / 1000).toFixed(1) + ' s)', ck = c.movers.filter((m) => m.kind === 'check' && m.id !== c.check && m.at <= 500)[0];
                const pre = c.movers.filter((m) => m.kind === 'channel' && m.at <= (ck ? ck.at : 500))[0];
                const str = (ck ? 'First: ' + DG.moverName(ck) + at(ck) : '') + (pre ? (ck ? '. Before it: ' : 'First: ') + DG.moverName(pre) + at(pre) : '');
                if (str) t.push(T(UI.litText(str), ink(SOFT)));
            }
            rows.push({ t: t, c: c, key: X.diagKey(c), rule: !i && g.findings.length > 0, gap: 18 });
        });
        const tall = (r) => (r.rule ? 14 : 0) + r.t.reduce((a, q) => a + q.h, 0) + r.gap + (r.c ? 10 : 0);
        const sc = UI.scroller(cv, 'diagfound', x2 - 6, top, w2 + 6, B - top, rows.reduce((a, r) => a + tall(r), 0));
        let y = top - sc.off;
        sc.begin();
        rows.forEach((r) => {
            const hr = tall(r);
            if (sc.shows(y, hr)) {
                let yy = y;
                if (r.rule) { cv.fillRect(x2, yy + 2, w, 1, ink(0.12)); yy += 14; }
                if (r.c) {
                    if (V.diagSel === r.key) { cv.roundRect(x2 - 4, yy, w + 4, hr - (r.rule ? 14 : 0) - 8, 12, ink(0.07)); cv.roundRect(x2 - 4, yy + 10, 3, hr - (r.rule ? 14 : 0) - 28, 1.5, UI.amb(1, true)); }
                    if (cv.target && A.diagSel) cv.target(x2 - 4, yy, w + 4, hr - (r.rule ? 14 : 0) - 8, () => A.diagSel(r.key), 'diagc|' + r.key, 10);
                    yy += 6;
                }
                if (r.sign) { if (r.sign !== 'dim') UI.stateSign(cv, r.sign, x2 + 13, yy + 17, 24); else cv.circle(x2 + 13, yy + 17, 4, ink(0.6)); }
                r.t.forEach((q) => { put(cv, q, x2 + (r.c ? 10 : r.sign ? 36 : 0), yy, w - (r.sign ? 46 : 12)); yy += q.h; });
            }
            y += hr;
        });
        sc.end();
        void S;
    }
    function diagPage(cv, S, V, A) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, U = unitsOf(S.values), live = !S.demo;
        const g = S.diag || (S.demo ? DG.demoDiag(Date.now()).view(Date.now()) : null);
        const w1 = Math.round((R - L - 50) * 0.54), x2 = L + w1 + 50, w2 = R - x2;
        const open = g && V.diagSel ? g.caught.filter((c) => X.diagKey(c) === V.diagSel)[0] : null;
        if (open) timeline(cv, open, L, w1, T0, B, U, A);
        else if (g && V.diagSetup && !g.test) setup(cv, S, L, w1, T0, B, live, A);
        else if (!checks(cv, g, L, w1, T0, B, U, live, A)) return;
        found(cv, g, x2, w2, T0, B, U, V, A, S);
    }

    /* ---------- Recorder: what the head unit saw before something odd ---------- */

    function recorderPage(cv, S, V, A) {
        const rm = room(), T0 = rm.T0, B = rm.B, L = rm.L, R = rm.R, r = S.recorder || RC.demo(S.at), live = !S.demo;
        const w1 = Math.round((R - L - 50) * 0.42), x2 = L + w1 + 50, w2 = R - x2, list = r.list || [], sel = Math.max(0, Math.min(list.length - 1, V.recSel || 0));
        // what to tap, then what was kept, newest first: one list under the finger
        caps(cv, L, T0 + 22, 'What just went wrong?', info('recorder'));
        const top = T0 + 40, bw = Math.floor((w1 - 12) / 2), kH = Math.ceil(RC.KINDS.length / 2) * 56 + 14;
        const rows = list.map((c) => { const a = line(cv, UI.litText(RC.kindName(c.kind)), w1 - 50, ink(), 'bold', 24); return { c: c, a: a, when: UI.litText(M.ago(c.at, S.at) + ', ' + UI.T.hhmm(c.at)), h: a.h + 30 + 20 }; });
        const none = list.length ? null : line(cv, UI.litText('Nothing yet. Health keeps the last 10 minutes in memory while the ignition is on. Tap above when something odd happens.'), w1 - 8, ink(SOFT));
        const sc = UI.scroller(cv, 'rec|list', L - 6, top, w1 + 12, B - top, kH + 40 + (none ? none.h : rows.reduce((n, q) => n + q.h, 0)));
        sc.begin();
        let y = top - sc.off;
        RC.KINDS.forEach((k, i) => {
            const x = L + (i % 2) * (bw + 12), yy = y + Math.floor(i / 2) * 56;
            if (!sc.shows(yy, 48)) return;
            UI.ctlFace(cv, x, yy, bw, 46, live ? 'ctl' : 'field');
            UI.fitText(cv, UI.litText(k[1]), x + bw / 2, yy + 30, 22, ink(live ? 1 : 0.45), { font: 'label', align: 'center', literal: true }, bw - 24);
            if (cv.target && live && A.recMark) cv.target(x, yy, bw, 46, () => A.recMark(k[0]), 'rec|' + k[0], 16);
        });
        y += kH;
        if (sc.shows(y, 40)) caps(cv, L, y + 24, 'Kept');
        y += 40;
        if (none && sc.shows(y, none.h)) put(cv, none, L, y, w1 - 8);
        rows.forEach((q, i) => {
            if (sc.shows(y, q.h)) {
                if (i === sel) { cv.roundRect(L - 4, y, w1 + 4, q.h - 8, 12, ink(0.07)); cv.roundRect(L - 4, y + 10, 3, q.h - 28, 1.5, UI.amb(1, true)); }
                put(cv, q.a, L + 14, y + 6, w1 - 50);
                cv.text(q.when, L + 14, y + 6 + q.a.h + 24, 22, ink(SOFT), L22);
                if (cv.target && A.recSel) cv.target(L - 4, y, w1 + 4, q.h - 8, () => A.recSel(i), 'recs|' + i, 10);
            }
            y += q.h;
        });
        sc.end();
        // the chosen one: what stands out, then the changes one after the other around the moment
        const c = list[sel];
        if (!c) { caps(cv, x2, T0 + 22, 'Before and after', info('recorder')); return; }
        const says = RC.says(c).map((s) => Object.assign(line(cv, UI.litText(s.text), w2 - 44, ink(), 'label'), { sign: lev(s.lv) }));
        if (c.open) says.push(Object.assign(line(cv, UI.litText('Still following it, 2 minutes in all.'), w2 - 44, ink()), { sign: 'dim' }));
        const evs = RC.rowsFor(c, 400).map((e) => ({ e: e, t: line(cv, UI.litText(e.moment ? c.auto ? 'Kept by itself' : 'You tapped' : e.w), w2 - 150, ink(e.moment || e.lv !== 'dim' ? 1 : SOFT), e.moment ? 'bold' : 'label') }));
        const hd = line(cv, UI.litText(RC.kindName(c.kind) + ', ' + M.dateText(c.at) + ', ' + UI.T.hhmm(c.at)), w2 - 8, ink(), 'light', 30);
        const total = hd.h + 10 + says.reduce((n, q) => n + q.h + 4, 0) + 26 + evs.reduce((n, q) => n + q.t.h + 12, 0);
        const s2 = UI.scroller(cv, 'rec|at|' + sel, x2 - 6, T0, w2 + 12, B - T0, total);
        s2.begin();
        y = T0 - s2.off;
        if (s2.shows(y, hd.h)) put(cv, hd, x2, y, w2 - 8);
        y += hd.h + 10;
        says.forEach((q) => { if (s2.shows(y, q.h)) { if (q.sign !== 'dim') UI.stateSign(cv, q.sign, x2 + 12, y + 17, 22); else cv.circle(x2 + 12, y + 17, 4, ink(0.6)); put(cv, q, x2 + 36, y, w2 - 44); } y += q.h + 4; });
        if (s2.shows(y, 26)) UI.ambLine(cv, x2, y + 12, w2);
        y += 26;
        evs.forEach((q, i) => {
            const e = q.e, hh = q.t.h + 12;
            if (s2.shows(y, hh)) {
                if (e.moment) cv.roundRect(x2 - 4, y - 2, w2, hh - 4, 12, ink(0.07));
                cv.text(e.moment ? '0:00' : RC.clock(e.dt), x2 + 92, y + 24, 22, ink(e.moment ? 1 : SOFT), { font: 'label', align: 'right', literal: true });
                if (i < evs.length - 1) cv.fillRect(x2 + 115, y + 26, 2, hh - 10, ink(0.16));
                if (e.moment) cv.circle(x2 + 116, y + 16, 7, UI.stateInk('bad')); else cv.circle(x2 + 116, y + 16, 5, e.lv === 'dim' ? ink(0.5) : UI.stateInk(lev(e.lv)));
                put(cv, q.t, x2 + 138, y + 2, w2 - 150);
            }
            y += hh;
        });
        s2.end();
    }

    return { diagPage, recorderPage, actions };
};
