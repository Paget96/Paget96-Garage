// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health in the black look: the pages under More. Share, Head unit, Self check, Rules and Comfort.
 *
 * The same measure as the other black pages: no boxes, 22 px at the least, every list under the finger, a number with
 * a range on a slider, a choice in a list. The data and the actions are those of view.js.
 */
module.exports = function (X) {
    const UI = X.UI, M = X.M, C = UI.C, unitsOf = X.unitsOf, info = X.info, HU = X.HU, CF = X.CF, WR = X.WR, actions = X.actions;
    const TOP = UI.CONTENT_TOP, X0 = UI.MARGIN, X1 = UI.W - UI.MARGIN;
    const ink = (a) => UI.blackInk(a), SOFT = 0.82;
    const room = () => ({ T0: TOP - 12, B: TOP + (isFinite(UI.hh()) ? UI.hh() : 392), L: X0 + 4, R: X1 });
    const lev = (c) => (c === 'bad' ? 'bad' : c === 'warm' || c === 'watch' || c === 'warn' ? 'warm' : c === 'ok' ? 'ok' : 'dim');
    const inkOf = (lv, soft) => (lv === 'bad' || lv === 'warm' || lv === 'ok' ? UI.stateInk(lv) : ink(soft ? SOFT : 1));
    const caps = (cv, x, y, text, inf) => {
        const w = cv.text(UI.litText(text).toUpperCase(), x, y, 17, ink(SOFT), { font: 'label', spacing: 2, literal: true });
        if (inf) { UI.infoIcon(cv, x + w + 22, y - 6); UI.infoTarget(cv, x + w + 2, y - 26, 42, 40, inf); }
        return w;
    };
    const L22 = { font: 'label', literal: true };
    const line = (cv, str, w, c, font, size) => { const T = UI.fitLines(cv, str, size || 22, { font: font || 'label', literal: true }, w); return { str: str, size: size || 22, c: c, font: font || 'label', h: T.lines.length * T.pitch }; };
    const put = (cv, q, x, y, w) => UI.fitText(cv, q.str, x, y + q.size, q.size, q.c, { font: q.font, literal: true }, w);
    const sign = (cv, lv, x, y) => { if (lv && lv !== 'dim') UI.stateSign(cv, lv, x, y, 22); else cv.circle(x, y, 4, ink(0.6)); };
    /** Blocks of text one under the other in a scroller: [{ str, c, font, size, gap, sign, ind }]. */
    function column(cv, key, x, y, w, h, blocks) {
        // (line by line, so a renderer that cannot clip still shows every whole line of a long text at the list's edge)
        const rows = blocks.filter(Boolean).map((b) => { const F = { font: b.font || 'label', literal: true }, T = UI.fitLines(cv, b.str, b.size || 22, F, w - (b.sign ? 36 : 0) - (b.ind || 0)); return Object.assign({}, b, { T: T, F: F, h: T.lines.length * T.pitch }); });
        const sc = UI.scroller(cv, key, x - 6, y, w + 12, h, rows.reduce((n, q) => n + q.h + (q.gap || 0), 0) + 6);
        sc.begin();
        let yy = y - sc.off;
        rows.forEach((q) => {
            yy += q.gap || 0;
            if (q.rule && sc.shows(yy - Math.round((q.gap || 0) / 2), 1)) cv.fillRect(x, yy - Math.round((q.gap || 0) / 2), w, 1, ink(0.12));
            q.T.lines.forEach((ln, i) => {
                if (!sc.shows(yy + i * q.T.pitch, q.T.pitch)) return;
                if (q.sign && !i) sign(cv, q.sign, x + 12, yy + 17);
                cv.text(ln, x + (q.sign ? 36 : 0) + (q.ind || 0), yy + q.T.size + i * q.T.pitch, q.T.size, q.c || ink(SOFT), q.F);
            });
            yy += q.h;
        });
        sc.end();
    }

    /* ---------- Share ---------- */

    function sharePage(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, text = S.report || '', q = X.qrFor(text);
        caps(cv, L, T0 + 22, 'Scan with your phone', info('qr'));
        // the code: black on white, as a camera wants it, as large as the page lets it be
        const box = Math.max(220, Math.min(380, B - T0 - 48)), bx = L, by = T0 + 42;
        cv.roundRect(bx, by, box, box, 18, '#f0f0f0');
        if (q) {
            const m = Math.floor((box - 36) / q.size), ox = bx + Math.floor((box - m * q.size) / 2), oy = by + Math.floor((box - m * q.size) / 2);
            // one rectangle per run of dark modules in a row: far fewer draw calls than one per module
            for (let yy = 0; yy < q.size; yy++) {
                let run = -1;
                for (let xx = 0; xx <= q.size; xx++) {
                    const dark = xx < q.size && q.get(xx, yy);
                    if (dark && run < 0) run = xx;
                    if (!dark && run >= 0) { cv.fillRect(ox + run * m, oy + yy * m, (xx - run) * m, m, '#141414'); run = -1; }
                }
            }
        }
        const x2 = L + box + 56, w2 = R - x2;
        caps(cv, x2, T0 + 22, 'What the report says');
        // the head unit's own address for SSH users: on screen only, never in the report or its QR code
        const ipLine = X.NetIp.line(S.ip), netLine = ipLine ? [X.NetIp.seenLine(S.ipSeen), X.NetIp.joinLine(S.ip)].filter(Boolean).join('. ') : '';
        const blocks = text.split('\n').slice(1).filter((ln) => ln.trim()).map((ln) => ({ str: ln, c: ink(), gap: 4 }));
        if (ipLine) blocks.push({ str: UI.litText(ipLine + ' (on screen only, not in the report)'), gap: 18, rule: true });
        if (netLine) blocks.push({ str: UI.litText(netLine), gap: 4 });
        blocks.push({ str: UI.litText(S.savedText || 'Plain text: any phone camera reads it, no app needed. Show it to your mechanic.'), gap: 18, rule: !ipLine });
        column(cv, 'share', x2, T0 + 40, w2, B - T0 - 40, blocks);
        void t; void V; void A;
    }

    /* ---------- Head unit ---------- */

    function headUnitPage(cv, S) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, d = S.headunit, cpu = d ? d.cpu : null, up = d ? d.up : null;
        // the subject: the processor now on a fine arc, each core under it
        const gw = 330, gr = Math.min(112, Math.floor((B - T0 - 190) / 2)), gcx = L + gw / 2, gcy = T0 + 46 + gr, st = HU.cpuState(cpu);
        caps(cv, L, T0 + 22, 'Processor now', info('huCpu'));
        UI.fineGauge(cv, gcx, gcy, gr, { value: cpu, min: 0, max: 100, decimals: 0, unit: '%', level: st === 'bad' || st === 'warm' ? st : null, key: 'hu' });
        const facts = d ? [UI.litText('Load ' + d.load.map((x) => x.toFixed(1)).join('  ') + ' on ' + d.cores + ' cores'), d.temp != null ? Math.round(d.temp) + ' \u00b0C' : null, d.gpuMhz != null ? UI.litText('graphics ' + d.gpuMhz + ' MHz') : null].filter(Boolean).join('  \u00b7  ') : '';
        const h0 = UI.statement(cv, L, gcy + gr * 0.72 + 8, gw, { level: lev(st), text: UI.litText(HU.cpuWord(cpu)), sub: facts, subLevel: d && d.temp != null && d.temp >= HU.HOT_C ? 'warm' : null, size: 26, literal: true });
        const pcs = d && d.perCore ? d.perCore.slice(0, 16) : [], py = gcy + gr * 0.72 + 8 + h0 + 14;
        if (pcs.length && py + 30 <= B) {
            const g = 4, bw = Math.max(4, (gw - g * (pcs.length - 1)) / pcs.length);
            pcs.forEach((p, i) => {
                const bx = L + i * (bw + g), ps = HU.cpuState(p);
                cv.roundRect(bx, py, bw, 26, 2, ink(0.14));
                if (p != null && p > 0) { const fh = Math.max(2, 26 * p / 100); cv.roundRect(bx, py + 26 - fh, bw, fh, 2, ps === 'bad' || ps === 'warm' ? UI.stateInk(ps) : UI.levelInk()); }
            });
        }
        // the processor's last minutes as a line, with what it is (it stood beside the hours the unit has run, unnamed)
        {
            const hs = d && d.history ? d.history.map((x) => x.cpu).filter((x) => x != null) : [], sy = py + (pcs.length ? 26 + 14 : 0);
            if (hs.length > 1 && sy + 30 <= B) {
                const cap = UI.litText('last 3 min'), cw = cv.textWidth(cap, 22, { font: 'label', literal: true });
                UI.fineSpark(cv, L, sy + 2, gw - cw - 24, 24, hs);
                cv.text(cap, L + gw, sy + 24, 22, ink(SOFT), { font: 'label', literal: true, align: 'right' });
            }
        }
        // (the unit in the language: GB and MB stood in Latin letters beside lines that said МБ)
        const hsz = (mb) => { const q = HU.size(mb); return [q[0], UI.litText(q[1])]; };
        const fr = d ? hsz(d.free) : ['--', ''], own = d ? hsz(d.ours.mb) : ['--', ''], ms = d ? HU.memState(d.free) : 'dim', hist = d && d.history ? d.history.map((x) => x.cpu).filter((x) => x != null) : [];
        const g = [
            { head: 'Free memory', value: fr[0], unit: fr[1], sub: d ? UI.litText('of ' + hsz(d.total).join(' ')) + (d.swap != null ? ', ' + UI.litText('swap ' + hsz(d.swap).join(' ') + ' used') : '') : '', level: ms === 'bad' || ms === 'warm' ? ms : null, info: info('huMemory') },
            { head: 'Paget96 apps', value: own[0], unit: own[1], sub: d ? d.ours.n + ' running' : '', info: info('huOurs') },
            { head: 'Running for', value: up == null ? '--' : up < 10 ? up.toFixed(1) : String(Math.round(up)), unit: up == null ? '' : UI.litText('h'), sub: 'since the head unit started', info: info('huUp') }];
        const x2 = L + gw + 40, w2 = Math.max(280, Math.min(360, Math.ceil(Math.max.apply(null, g.map((q) => UI.valueGroupW(cv, q))) + 44)));
        const pitch = Math.max(98, Math.min(128, Math.floor((B - T0 - 6) / g.length)));
        g.slice(0, Math.max(1, Math.floor((B - T0 - 6) / 98))).forEach((q, i) => UI.valueGroup(cv, q, x2, T0 + 6 + i * pitch, w2, null, 'vg|' + q.head));
        // who uses it, the largest first (ours bold), then what it says
        const x3 = x2 + w2 + 30, w3 = R - x3, list = d ? d.apps : [], top = list.length ? list[0].mb : 1, sh = Math.max(96, Math.round((B - T0) * 0.36)), ah = B - T0 - 40 - sh - 56;
        const hw = caps(cv, x3, T0 + 22, 'Apps by memory', info('huApps'));
        const cpuW = 78, mbW = 76, nw = Math.max(170, w3 - cpuW - mbW - 110);
        if (hw + 60 + cpuW + mbW < w3) { cv.text(UI.litText('MB'), x3 + w3 - cpuW - 8, T0 + 22, 17, ink(SOFT), { font: 'label', align: 'right', literal: true }); cv.text(UI.litText('CPU'), x3 + w3 - 4, T0 + 22, 17, ink(SOFT), { font: 'label', align: 'right', literal: true }); }
        if (!list.length) cv.text(UI.litText(S.headunitNone ? 'This head unit does not let an app read this.' : 'Reading...'), x3, T0 + 70, 22, ink(SOFT), L22);
        const rows = list.map((a) => {
            // a program that is not ours with the user it runs as (the system's own names say little alone)
            const nm = !a.ours && a.user && a.user !== 'root' && a.user !== a.name ? a.name + ' (' + a.user + ')' : a.name;
            const t = line(cv, nm, nw, ink(a.ours ? 1 : SOFT), a.ours ? 'bold' : 'label');
            return { a: a, t: t, h: t.h + 10 };
        });
        const sc = UI.scroller(cv, 'hu|apps', x3 - 6, T0 + 36, w3 + 12, ah, rows.reduce((n, q) => n + q.h, 0));
        sc.begin();
        let y = T0 + 36 - sc.off;
        rows.forEach((q, i) => {
            if (sc.shows(y, q.h)) {
                const my = y + q.h / 2 - 2, bx = x3 + nw + 14, bw = w3 - nw - 14 - cpuW - mbW - 16;
                put(cv, q.t, x3, y + 2, nw);
                if (bw > 24) { cv.roundRect(bx, my - 2, bw, 5, 2.5, ink(0.16)); cv.roundRect(bx, my - 2, Math.max(5, bw * Math.max(0.01, q.a.mb / top)), 5, 2.5, q.a.ours ? (UI.ambRed() ? ink() : UI.amb(1, true)) : ink(0.6)); }
                cv.text(String(Math.round(q.a.mb)), x3 + w3 - cpuW - 8, my + 9, 22, ink(), { font: 'label', align: 'right', literal: true });
                cv.text(q.a.cpu === null ? '--' : Math.round(q.a.cpu) + ' %', x3 + w3 - 4, my + 9, 22, q.a.cpu !== null && q.a.cpu >= HU.HOT ? UI.stateInk('warm') : ink(SOFT), { font: 'label', align: 'right', literal: true });
            }
            y += q.h;
            void i;
        });
        sc.end();
        const y4 = T0 + 36 + ah + 10;
        UI.ambLine(cv, x3, y4, w3);
        caps(cv, x3, y4 + 32, 'What it says', info('huSays'));
        UI.sayList(cv, x3, y4 + 48, w3, B - y4 - 50, HU.says(d).map((tp) => ({ level: tp.state === 'bad' ? 'bad' : tp.state === 'watch' ? 'warm' : tp.state === 'ok' ? 'ok' : 'dim', text: UI.litText(tp.text) })), 'hu|says');
    }

    /* ---------- Self check: twelve rows to photograph instead of SSH, on a tap ---------- */

    const CHECK_NAMES = ['Internet uplink', 'Name lookup', 'Secure connection', 'Clock', 'Diagnostic link', 'Control units', 'Car signals', 'Saved data', 'Data folder', 'Storage wear', 'Free memory', 'Screen'];
    const CHECK_LV = { ok: 'ok', warm: 'warm', bad: 'bad', not: 'dim' }, CHECK_WORD = { ok: 'OK', warm: 'CHECK', bad: 'FAILED', not: 'NOT CHECKED' };
    function selfCheckPage(cv, S, V, A) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, c = S.check || {};
        // before the first run: the twelve checks in grey, as not yet run (owner 2026-12-24: the page stood almost empty); the same rows fill in
        const fresh = !(c.rows && c.rows.length), rows = fresh ? CHECK_NAMES.map((n) => ({ name: n, state: 'not', text: '', fresh: true })) : c.rows;
        const bw = UI.quietAction(cv, R, T0, c.running ? 'Checking...' : c.rows ? 'Check again' : 'Check', c.running ? null : A.selfCheck, 'selfcheck');
        caps(cv, L, T0 + 22, 'Self check', info('selfcheck'));
        const sub = line(cv, UI.litText(c.at ? 'Checked ' + M.dateText(c.at) + ', ' + UI.T.hhmm(c.at) + '. Take a photo of this page for support.'
            : 'Twelve checks of the head unit, the car link and the internet, in about 8 s. The internet ones ask only our own pages, nothing about the car.'), R - L - bw - 30, ink(SOFT));
        put(cv, sub, L, T0 + 36, R - L - bw - 30);
        const top = T0 + 48 + Math.max(sub.h, 20);
        // two columns; a row: its state's sign, its name, its word, and what was found under it, in full
        const half = Math.ceil(rows.length / 2), cw = Math.floor((R - L - 50) / 2), tw = cw - 40;
        const cell = (q) => { const word = UI.litText(q.fresh ? (c.running ? 'CHECKING' : 'NOT RUN YET') : CHECK_WORD[q.state] || ''), ww = cv.textWidth(word, 22, L22) + 18; return { q: q, word: word, a: line(cv, UI.litText(q.name), tw - ww, ink(q.fresh ? 0.6 : 1), 'bold', 24), b: line(cv, UI.litText(q.text || ''), tw, ink(SOFT)) }; };
        const pairs = [];
        for (let i = 0; i < half; i++) { const a = cell(rows[i]), b = rows[i + half] ? cell(rows[i + half]) : null; pairs.push({ a: a, b: b, h: Math.max(a.a.h + a.b.h, b ? b.a.h + b.b.h : 0) + (fresh ? 10 : 20) }); }
        const sc = UI.scroller(cv, 'selfcheck', L - 6, top, R - L + 12, B - top, pairs.reduce((n, p) => n + p.h, 0));
        sc.begin();
        let y = top - sc.off;
        pairs.forEach((p) => {
            if (sc.shows(y, p.h)) [p.a, p.b].forEach((q, k) => {
                if (!q) return;
                const x = L + k * (cw + 50), lv = CHECK_LV[q.q.state] || 'dim';
                sign(cv, lv, x + 12, y + 20);
                put(cv, q.a, x + 40, y + 2, tw);
                cv.text(q.word, x + cw - 4, y + 26, 22, inkOf(lv, true), { font: 'label', align: 'right', literal: true });
                put(cv, q.b, x + 40, y + 2 + q.a.h, tw);
                cv.fillRect(x, y + p.h - 8, cw, 1, ink(0.12));
            });
            y += p.h;
        });
        sc.end();
        void V;
    }

    /* ---------- Rules: when a value passes a line, Health says so ---------- */

    const RULE_LV = { off: 'dim', 'no value': 'dim', armed: 'ok', waiting: 'warm', firing: 'bad', cooldown: 'warm' };
    const RULE_WORD = { off: 'OFF', 'no value': 'NO VALUE', armed: 'WATCHING', waiting: 'HOLDING', firing: 'FIRED', cooldown: 'RESTING' };
    const holdWord = (h) => (h ? 'for ' + h + ' s' : 'at once');
    function rulesPage(cv, S, V, A) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, w = S.watch || WR.demo(Date.now()), U = unitsOf(S.values), live = !S.demo;
        const w1 = Math.round((R - L - 50) * 0.6), x2 = L + w1 + 50, w2 = R - x2, RH = 124;
        caps(cv, L, T0 + 22, 'Rules', info('rules'));
        const sc = UI.scroller(cv, 'rules', L - 6, T0 + 36, w1 + 12, B - T0 - 36, w.rules.length * RH);
        sc.begin();
        w.rules.forEach((q, i) => {
            const y = T0 + 36 + i * RH - sc.off;
            if (!sc.shows(y, RH)) return;
            const st = (w.states && w.states[i]) || { state: q.on ? 'armed' : 'off' }, d = WR.byKey(q.value), set = (what) => (live && A.rule ? () => A.rule(i, what) : null), a = q.on ? 1 : 0.5;
            // the rule as a sentence of fields: what, above or below, for how long; the switch at the right
            UI.toggle(cv, L + w1 - 4, y + 30, q.on, set('on') ? () => A.rule(i, 'on') : null, 'rule|on|' + i);
            let x = L;
            const fw = Math.floor((w1 - 100) / 3);
            x += UI.chooseField(cv, x, y + 8, d.name, live && A.rule ? () => UI.choose('Rules', WR.VALUES.map((v) => [v.key, v.name]), q.value, (k) => A.rule(i, { value: k })) : null, 'rule|value|' + i, fw + 30) + 10;
            actions(cv, x, fw - 30, y + 52, [{ label: q.cmp, run: set('cmp'), key: 'rule|cmp|' + i }]);
            x += Math.min(fw - 30, Math.ceil(cv.textWidth(UI.litText(q.cmp), 22, L22)) + 44) + 10;
            UI.chooseField(cv, x, y + 8, holdWord(q.hold), live && A.rule ? () => UI.choose('Rules', WR.HOLDS.map((h) => [h, holdWord(h)]), q.hold, (h) => A.rule(i, { hold: h })) : null, 'rule|hold|' + i, Math.max(120, L + w1 - 80 - x));
            // the line it watches on a slider, then its state and the value now
            const k = d.steps.indexOf(q.thr), sw = Math.min(460, Math.round(w1 * 0.56));
            UI.stepper(cv, L + sw, y + 86, q.thr, { min: d.steps[0], max: d.steps[d.steps.length - 1], steps: d.steps, text: WR.shown(q.value, q.thr, U), w: sw, key: 'rule|thr|' + i,
                onSet: (v) => { if (live && A.rule) A.rule(i, { thr: v }); }, onMinus: k > 0 ? set('lower') : null, onPlus: k < d.steps.length - 1 ? set('higher') : null });
            const now = w.values ? WR.shown(q.value, w.values[q.value], U) : '--', word = UI.litText(RULE_WORD[st.state] || ''), lv = RULE_LV[st.state] || 'dim';
            const nw2 = cv.text(now, L + w1 - 4, y + 94, 22, ink(SOFT * a), { font: 'label', align: 'right', literal: true });
            cv.text(word, L + w1 - 4 - nw2 - 16, y + 94, 22, lv === 'dim' ? ink(0.6) : UI.stateInk(lv), { font: 'label', align: 'right', literal: true });
            cv.fillRect(L, y + RH - 6, w1, 1, ink(0.12));
        });
        sc.end();
        // what fired, the newest first
        const cw = live && w.events.length && A.rulesClear ? UI.quietAction(cv, R, T0, 'Clear', A.rulesClear, 'rulesclear') : 0;
        caps(cv, x2, T0 + 22, w.unseen ? 'Fired, ' + w.unseen + ' new' : 'Fired', info('rulesFired'));
        void cw;
        const blocks = [];
        if (!w.events.length) blocks.push({ str: UI.litText('Nothing fired yet.') });
        w.events.forEach((e, n) => {
            const q = { value: e.key, cmp: e.cmp, thr: e.thr, hold: e.hold };
            blocks.push({ str: M.dateText(e.at) + ', ' + UI.T.hhmm(e.at), sign: n < w.unseen ? 'warm' : 'dim', gap: n ? 16 : 0 });
            blocks.push({ str: UI.litText(WR.text(q, U)) + ': ' + WR.shown(e.key, e.value, U), c: ink(), ind: 36 });
        });
        column(cv, 'rules|fired', x2, T0 + 52, w2, B - T0 - 52, blocks);
        void V;
    }

    /* ---------- Comfort: seat and wheel heating, the DPF, remote start; read on a tap ---------- */

    function comfortPage(cv, S, V, A) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, c = S.comfort || CF.summary(null, null, null), U = unitsOf(S.values);
        const tv = (t) => (t == null ? '--' : Math.round(U.temp(t)) + ' ' + U.tempU), gap = 44, cw = Math.floor((R - L - 2 * gap) / 3), x2 = L + cw + gap, x3 = x2 + cw + gap, w3 = R - x3;
        // seat and wheel heating, and Read
        const label = S.demo ? 'Demo' : c.busy ? 'Reading...' : c.on ? 'Read again' : 'Read';
        caps(cv, L, T0 + 22, 'Seat and wheel heating', info('comfortHeat'));
        const rf = c.refused || {}, b1 = [];
        [['Left seat', c.seats.left, c.climate && c.climate.left, c.climate && c.climate.ventLeft, rf.left], ['Right seat', c.seats.right, c.climate && c.climate.right, c.climate && c.climate.ventRight, rf.right]].forEach((q, n) => {
            const st = q[1], lv = st && st.level != null ? st.level : q[2], parts = [];
            b1.push({ str: UI.litText(q[0]) + ': ' + UI.litText(lv == null ? '--' : lv === 0 ? 'Off' : 'Level ' + lv), c: ink(), font: 'bold', size: 24, gap: n ? 16 : 0 });
            if (st) parts.push(UI.litText('cushion ' + tv(st.cushion) + (st.cushionPwm != null ? ' at ' + st.cushionPwm + ' %' : '')), UI.litText('backrest ' + tv(st.back) + (st.backPwm != null ? ' at ' + st.backPwm + ' %' : '')));
            if (q[3] != null) parts.push(UI.litText('ventilation ' + (q[3] === 0 ? 'off' : 'level ' + q[3])));
            if (parts.length || c.asked) b1.push({ str: parts.length ? parts.join(', ') + (st && st.partial ? ' ' + UI.litText('(a short answer: part of it)') : '') : c.asked ? UI.litText(q[4] != null ? 'unknown: its unit refused (code ' + X.hex2(q[4]) + '), not proof it is missing' : 'no answer from its unit') : '--' });
        });
        b1.push({ str: UI.litText('Steering wheel'), c: ink(), font: 'bold', size: 24, gap: 16 });
        b1.push({ str: c.wheel ? UI.litText('Its record, raw: ' + c.wheel.raw + (c.wheel.changed ? ', changed since the last read' : '')) : c.asked ? UI.litText('no answer from the body controller') : '--' });
        b1.push({ str: UI.litText('Left and right are driver and passenger on a left-hand drive car. Read only: Health switches nothing.'), gap: 22, rule: true });
        column(cv, 'cf|heat', L, T0 + 40, cw, B - T0 - 40, b1);
        // the DPF's last regenerations, then remote start
        caps(cv, x2, T0 + 22, 'DPF, last regenerations', info('comfortDpf'));
        const un = (S.values || {}).units, b2 = [], rm = c.remote;
        if (c.dpf && c.dpf.any) {
            c.dpf.km.forEach((k) => b2.push({ str: k == null ? '--' : M.distText(k, un), c: ink(k == null ? SOFT : 1), size: 24 }));
            if (c.dpfGaps.length) b2.push({ str: UI.litText('Between them ' + c.dpfGaps.map((d) => M.distText(d, un)).join(', ') + ', the newest first'), gap: 4 });
        } else b2.push({ str: UI.litText(c.dpfNone ? 'This engine unit keeps no DPF record' : c.asked ? 'No value yet' : '--') });
        b2.push({ str: UI.litText('Remote start').toUpperCase(), size: 22, gap: 30, rule: true });
        b2.push({ str: UI.litText(rm.verdict), c: ink(), font: 'light', size: 28, sign: lev(rm.color), gap: 6 });
        rm.lines.forEach((t) => b2.push({ str: UI.litText(t), gap: 6 }));
        column(cv, 'cf|dpf', x2, T0 + 40, cw, B - T0 - 40, b2);
        // what Read asks, listed before the first request
        const bw = UI.quietAction(cv, R, T0, label, !c.busy && !S.demo && A.comfortRead ? A.comfortRead : null, 'comfortread');
        const hw = cv.textWidth(UI.litText('What Read asks').toUpperCase(), 17, { font: 'label', spacing: 2, literal: true });
        const low = hw + 60 + bw > w3 ? 50 : 0;
        caps(cv, x3, T0 + 22 + low, 'What Read asks', info('comfort'));
        const b3 = [{ str: UI.litText(S.demo ? 'Demo data: made up, nothing is asked.' : c.at ? 'Read ' + UI.T.hhmm(c.at) + ', the heating every 5 s while this page is shown.' : 'Nothing is asked until you tap Read. Reads only.') }];
        CF.PLAN.forEach((p) => {
            b3.push({ str: UI.litText(p.unit) + ' ' + X.hexAddr(p.addr), c: ink(), font: 'bold', size: 24, gap: 16 });
            b3.push({ str: '22 ' + p.dids.map(X.hexDid).join(', ') });
            b3.push({ str: UI.litText(p.what) });
        });
        column(cv, 'cf|plan', x3, T0 + 40 + low, w3, B - T0 - 40 - low, b3);
        void V; void C;
    }

    return { sharePage, headUnitPage, selfCheckPage, rulesPage, comfortPage };
};
