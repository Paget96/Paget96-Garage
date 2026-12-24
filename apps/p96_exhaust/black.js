// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Exhaust in the black look, by day and by night: the car's rear with its tail pipes is the page on Home, the exhaust
 * drawn from engine to tail pipe on the pages about the gas and the sound. What belongs to it stands beside it with no
 * boxes: a heading in small capitals, values with their units, rows apart by space and a fine line.
 *
 * Only the drawing is new. Every value, word and tap is the one the older pages have (view.js): the same actions with
 * the same arguments, so nothing here commands the flap in a way those pages do not.
 */
module.exports = function (X) {
    const UI = X.UI, M = X.M, R = X.R, ART = X.ART, has = X.has, info = X.info, fname = X.fname, deg = X.deg, dist = X.dist, temps = X.temps;
    const { ink, SOFT, room, text, fit, linesOf, caps, level, pair, PT, lane, chosen, action, stateRow } = UI.blackParts;
    const U = () => X.units();
    const LV = { OPEN: 'ok', CLOSED: 'warm', OEM: 'dim' };
    const hair = (cv, x, y, w) => cv.fillRect(x, y, w, 1, ink(0.12));
    const tw = (cv, s, font, size) => Math.ceil(cv.textWidth(UI.litText(String(s)), size || 22, { font: font || 'label', literal: true }));
    /** Words on as many lines as they take; returns the height. */
    function say(cv, s, x, y, w, c, font) {
        const F = linesOf(cv, s, 22, w, font);
        fit(cv, s, x, y, 22, c || ink(SOFT), w, { font: font || 'label' });
        return F.lines.length * F.pitch;
    }
    const numText = (val, dec) => (val == null || (typeof val === 'number' && !isFinite(val)) ? '--' : typeof val !== 'number' ? String(val) : dec ? val.toFixed(dec) : R.thousands(Math.round(val)));
    /** A stat of the older pages as a living value of this look. A colour there that only names the kind of value is no state here. */
    const asValue = (o) => ({ head: o.label, value: numText(o.value, o.decimals), unit: o.unit, sub: o.sub || null, level: o.level || null, spark: o.history || null, minSpan: o.minSpan, info: o.info, size: o.size });
    /** Living values in rows that share the room: as many beside each other as their widest needs. */
    function valueGrid(cv, list, x, y, w, h, key) {
        if (!list.length) return;
        const least = 214, per = Math.max(1, Math.min(list.length, Math.floor(w / least))), rows = Math.ceil(list.length / per), cw = Math.floor(w / Math.min(per, Math.ceil(list.length / rows))), rh = Math.floor(h / rows);
        const cols = Math.ceil(list.length / rows);
        list.forEach((g, i) => UI.bigValue(cv, Object.assign({ size: rows > 1 || rh < 190 ? 40 : 46 }, g), x + (i % cols) * cw, y + Math.floor(i / cols) * rh, cw - 22, rh - 10, g.tap || null, (key || 'exv|') + g.head));
    }
    /** The menu stays beside a page that is a level down (All rules, the flap's log): Home lit, the < goes back to Home. */
    function levelDown(S, A, title, back) {
        if (UI.setUp) UI.setUp(back, title);
        const gs = M.groupsFor(S.caps, S.engine);
        if (UI.setSubRail) UI.setSubRail(gs.map((g) => ({ n: g.name, icon: g.icon })), gs.findIndex((g) => g.pages[0][0] === M.HOME), (i) => { if (gs[i]) A.tab(gs[i].pages[0][0]); });
    }

    /* ---------- no engine ---------- */
    function noExhaust(cv, S, t) {
        const r = room(), cx = (r.L + r.R) / 2;
        caps(cv, r.L, r.T0 + 22, 'This car', info('noEngine'));
        const ah = Math.min(230, r.B - r.T0 - 170);
        if (ah > 80) ART.ART.noEngine(cv, r.L + 40, r.T0 + 44, r.R - r.L - 80, ah, t);
        const y = r.T0 + 44 + Math.max(0, ah) + 44;
        text(cv, 'No exhaust on an electric car', cx, y, 30, ink(), { align: 'center', font: UI.thin(cv, 'No exhaust on an electric car', 30) });
        const s = 'Exhaust shows the flap, the particulate filter and the sound of a car with an engine. This car has none, so there is nothing to show.', w = Math.min(r.R - r.L - 40, 900);
        fit(cv, s, cx, y + 38, 22, ink(SOFT), w, { align: 'center' });
    }

    /* ---------- Exhaust path ---------- */
    function now(cv, S, V, A, t) {
        const v = S.v || {};
        if (S.engine && S.engine.engine === false) return noExhaust(cv, S, t);
        const r = room(), T0 = r.T0, B = r.B, L = r.L, Rr = r.R, W = Rr - L, u = U();
        const two = ART.pipeRows(S.engine, S.setup) === 2;
        caps(cv, L, T0 + 22, two ? 'Exhaust now: engine to the two tail pipes' : 'Exhaust now: engine to tail pipe', info('path'));
        const fs = X.flapShown(S), ang = UI.glide('ex|flapangle', fs === 'OPEN' ? 0 : fs === 'CLOSED' ? 90 : 45, null, 10);
        const fs2 = X.flapShown(S, 1), ang2 = UI.glide('ex|flapangle2', fs2 === 'OPEN' ? 0 : fs2 === 'CLOSED' ? 90 : 45, null, 10);
        const h = S.hist || {}, cards = [];
        if (has(S, 'catT1') && v.catT1 != null) cards.push({ label: 'Catalyst', value: u.temp(v.catT1), decimals: 0, unit: u.tempU, sub: has(S, 'catT2') && v.catT2 != null ? 'bank 2 ' + deg(v.catT2) : 'its own temperature', info: info('catTemp') });
        if (has(S, 'egt')) cards.push({ label: 'After cat', value: u.temp(v.egt), decimals: 0, unit: u.tempU, sub: 'estimated by the car', history: temps(h.egt), minSpan: u.dtemp(20), info: info('egt') });
        if (has(S, 'pfTemp')) cards.push({ label: fname() + ' temp', value: u.temp(v.pfTemp), decimals: 0, unit: u.tempU, sub: 'at the filter', info: info('pfTemp') });
        if (has(S, 'load')) cards.push({ label: fname() + ' load', value: v.load, decimals: 0, unit: '%',
            sub: (v.soot != null ? 'soot ' + v.soot.toFixed(1) + ' g' : '') + (has(S, 'ash') && v.ash != null ? ', ash ' + Math.round(v.ash) + ' g' : ''),
            level: v.load != null && v.load >= 80 ? 'warm' : null, history: h.load, minSpan: 4, info: info('opfLoad') });
        else if (has(S, 'soot')) cards.push({ label: fname() + ' soot', value: v.soot, decimals: 1, unit: 'g', sub: 'in the particulate filter', info: info('opfLoad') });
        const left = has(S, 'adblueKm') ? v.adblueKm : null, lvl = M.adblueLevel(v.adblue, left), low = lvl !== 'ok';
        if (has(S, 'adblue') || has(S, 'adblueKm')) {
            const pct = has(S, 'adblue'), tell = lvl === 'now' ? 'top up now' : 'top up soon';
            const litres = v.adblueL != null ? u.vol(v.adblueL).toFixed(1) + ' ' + u.volU + ', ' : '';
            const sub = v.adblue == null && left == null ? 'reading' : pct && left != null ? litres + 'for about ' + dist(left, 10) + (low ? ', ' + tell : '') : low ? litres + 'low: ' + tell : litres ? litres + 'for the SCR catalyst' : 'for the SCR catalyst';
            cards.push({ label: pct ? 'AdBlue tank' : 'AdBlue lasts', value: pct ? v.adblue : left == null ? null : u.dist(left), decimals: 0, unit: pct ? '%' : u.distU, sub: sub, level: lvl === 'now' ? 'bad' : low ? 'warm' : null, info: info('adblue') });
        }
        if (has(S, 'noxOut')) cards.push({ label: 'NOx after the SCR', value: v.noxOut == null ? null : Math.max(0, v.noxOut), decimals: 0, unit: 'ppm',
            sub: v.noxOut == null ? 'sensor warming up' : (has(S, 'noxIn') && v.noxIn != null ? 'before it ' + Math.round(Math.max(0, v.noxIn)) : '') + (has(S, 'scrClean') && v.scrClean != null ? (has(S, 'noxIn') && v.noxIn != null ? ', ' : '') + 'cleans ' + Math.round(v.scrClean) + ' % on average' : ''), info: info('nox') });
        if (has(S, 'rpm')) cards.push({ label: 'Engine', value: X.heldDigits('now|rpm', v.rpm, X.Steady.now()), decimals: 0, unit: 'rpm',
            sub: has(S, 'engLoad') && v.engLoad != null ? 'load ' + Math.round(v.engLoad) + ' %' : (v.gear ? 'gear ' + v.gear : ''), history: h.rpm, minSpan: 200, info: info('engine') });
        // the drawing takes what the values leave: two rows of values where one does not hold them all
        const per = Math.max(1, Math.floor(W / 214)), rows = Math.ceil(cards.length / per), vh = Math.min(B - T0 - 210, rows > 1 ? 2 * 150 : Math.max(170, Math.round((B - T0) * 0.42))), py = T0 + 40 + Math.round((B - vh - T0 - 40) * 0.5);
        ART.exhaustPath(cv, L + 46, Rr - 16, py, { setup: S.setup, engine: S.engine, temps: { cat: has(S, 'catT1') && v.catT1 != null ? v.catT1 : has(S, 'egt') ? v.egt : null, opf: has(S, 'pfTemp') ? v.pfTemp : null },
            flap: has(S, 'flap') ? fs : 'OEM', flapAngle: ang, flap2: has(S, 'flap2') ? fs2 : null, flapAngle2: ang2, t: t, rpm: v.rpm == null ? null : v.rpm, boost: M.boostBar(v.boost, v.ambient), key: 'ex|now' });
        UI.ambLine(cv, L, B - vh - 4, W);
        valueGrid(cv, cards.map(asValue), L, B - vh + 8, W, vh - 8, 'exnow|');
    }

    /* ---------- Home ---------- */
    /** One rule as a row: its number and name, what it does, a switch; the one that holds now marked. The row opens it. */
    function ruleRow(cv, S, A, r, k, x, w, onHome) {
        const active = S.active || {}, lit = S.flap.mode === 'AUTO' && Object.keys(active).some((s2) => active[s2] === r.id);
        const name = (k + 1) + '  ' + UI.litText(r.name), sub = (lit && !onHome ? 'active now: ' : '') + R.describe(r), wr = w - 130;
        const NL = linesOf(cv, name, 22, wr, 'bold'), SL = linesOf(cv, sub, 22, wr), h = Math.max(64, 14 + NL.lines.length * NL.pitch + SL.lines.length * SL.pitch + 8);
        return { h: h, draw: (y) => {
            if (lit) chosen(cv, x, y, h);
            fit(cv, name, x + 8, y + 31, 22, ink(), wr, { font: 'bold' });
            fit(cv, sub, x + 8, y + 31 + NL.lines.length * NL.pitch, 22, lit ? UI.stateInk('ok') : ink(SOFT), wr);
            const cy = y + h / 2;
            cv.stroke([[x + w - 104, cy - 7], [x + w - 97, cy], [x + w - 104, cy + 7]], 1.8, ink(0.6));
            UI.toggle(cv, x + w - 6, cy, r.on, () => A.ruleToggle(r.id), 'rulesw|' + r.id);
            hair(cv, x, y + h - 1, w);
            if (cv.target) cv.target(x - 6, y + 1, w - 82, h - 2, () => A.ruleOpen(r.id), 'rule|' + r.id, 10);
        } };
    }
    let KB = 1.9;
    function home(cv, S, V, A, t) {
        const v = S.v || {};
        if (S.engine && S.engine.engine === false) return noExhaust(cv, S, t);
        if (!has(S, 'flap')) return now(cv, S, V, A, t);
        const r = room(), T0 = r.T0, B = r.B, L = r.L, Rr = r.R, W = Rr - L, u = U();
        const f = S.flap || {}, fs = X.flapShown(S), two = has(S, 'flap2'), low = B - T0 < 440;
        const cw = Math.round(W * 0.47), x1 = L + cw + 28, rw = Rr - x1, VH = 104, vy = B - VH + 12;
        // (no large mode word behind the page: it ran through the reason line, and AUTO is lit in the choice at the right)
        caps(cv, L, T0 + 22, two ? 'Flaps' : 'Flap', info('flapCard'));
        const word = fs === 'OEM' ? 'Car decides' : fs === 'CLOSED' ? 'Closed' : 'Open';
        const d = f.decided && f.decided[f.sides[0]], vw = f.views[f.sides[0]];
        const why = d && d.why ? d.reason : f.mode === 'AUTO' ? (d && d.rule ? 'by rule: ' + d.rule.name : (d && d.reason) || 'automatic') : f.mode === 'OEM' ? 'Auto starts your rules' : 'set by hand';
        // a low page (iDrive 7): the words in a narrow column at the left and the car beside them over the whole height,
        // so that it stands large; a tall page has the car under the words
        const sw = low ? Math.round(cw * 0.46) : cw - 10;
        const sh = UI.statement(cv, L, T0 + 36, sw, { level: LV[fs] === 'dim' ? null : LV[fs], text: word, sub: why + X.flapSays(vw, fs) + (vw && vw.simulated ? ', demo' : ''), size: low ? 36 : 44, literal: true });
        // the car from behind, whole, in the room under the words and over the values; a finger turns it there
        const cy0 = T0 + 36 + sh + 4, ch = low ? vy - 12 - T0 - 20 : vy - 18 - cy0;
        if (ch > 110 && cw > 260) {
            const box = low ? { x: L + sw - 24, y: T0 + 20, w: cw - sw + 40, h: vy - 12 - T0 - 20 } : { x: L - 10, y: cy0, w: cw + 10, h: ch };
            X.carBox.box = { x: box.x + 10, y: box.y, w: box.w - 10, h: box.h };
            // the picture has wide empty edges round the car: it is fitted to a box larger than its place, the same middle
            KB = low ? 1.9 : 1.74;
            const big = { x: box.x - box.w * (KB - 1) / 2, y: box.y - box.h * (KB - 1) / 2, w: box.w * KB, h: box.h * KB };
            const car = X.car3d().drawCar(cv, big, (V && V.carView) || { yaw: 2.5, pitch: 70 }, Object.assign({ low: true, fit: true, maxFit: 3, lift: Math.round(ch * 0.03) }, UI.carFloor({ spread: [1.1, 1.3] })));
            X.exhaustSmoke(cv, car, fs, v.rpm, t);
        } else X.carBox.box = null;
        // the values, in a row under the car
        const groups = [];
        if (has(S, 'egt')) groups.push({ head: 'Exhaust temperature', value: numText(v.egt == null ? null : u.temp(v.egt), 0), unit: u.tempU, sub: v.egt == null ? '' : v.egt > 500 ? 'hot, driving' : v.egt >= 250 ? 'warm' : 'warming up', info: info('egt'), go: () => A.tab(0) });
        if (has(S, 'load')) groups.push({ head: fname() + ' load', value: numText(v.load, 0), unit: '%', sub: v.load == null ? '' : v.load >= 80 ? 'regeneration soon' : 'no regeneration needed', level: v.load != null && v.load >= 80 ? 'warm' : null, info: info('opfLoad'), go: () => A.tab(3) });
        else if (has(S, 'soot')) groups.push({ head: fname() + ' soot', value: numText(v.soot, 1), unit: 'g', info: info('opfLoad'), go: () => A.tab(3) });
        if (has(S, 'rpm')) groups.push({ head: 'Engine', value: numText(X.heldDigits('home|rpm', v.rpm, X.Steady.now()), 0), unit: 'rpm', sub: has(S, 'engLoad') && v.engLoad != null ? 'load ' + Math.round(v.engLoad) + ' %' : '', info: info('engine'), go: () => A.tab(0) });
        // the values take the room they need at the foot of the page; the flap's log stands beside them where a line of
        // it fits, so the rules have the whole height over it (owner: more at once)
        const need = groups.reduce((a, g) => a + UI.valueGroupW(cv, g), 0) + Math.max(0, groups.length - 1) * 72, vrw = Math.min(W, need);
        const beside = Rr - (L + vrw + 36) >= 230;
        // AUTO, OPEN, CLOSE: every flap together
        UI.optionField(cv, x1 - 12, T0 + 38, [['AUTO', 'AUTO'], ['OPEN', 'OPEN'], ['CLOSED', 'CLOSE']], f.mode, (m) => A.flapMode(m),
            { key: 'mode', keyOf: (m) => 'mode|' + m, upper: true, size: 24, h: 64, minW: Math.min(170, Math.floor((rw - 24 - 48) / 3)), pad: 12, gap: 24 });
        // the rules, as many whole rows as fit (Home never scrolls, owner 2026-12-09), and the flap's log under them
        const last = (S.flapLog || [])[0];
        const lt = 'Flap log' + (last ? ': ' + M.clock(last.t) + ' ' + X.actionWord(last.action).toLowerCase() + (last.rule || last.reason ? ', ' + (last.rule || last.reason) : '') : '');
        const lx = beside ? L + vrw + 36 : x1, lw2 = Rr - lx;
        const lo = { title: lt, onPress: () => { V.logFromHome = true; A.tab(2); }, key: 'go|flaplog', line: false }, lh = UI.openRowH(cv, lw2, lo, 52);
        const hy = T0 + 84;
        caps(cv, x1, hy + 26, 'Rules');
        action(cv, Rr, hy - 2, 'All rules', () => A.tab(1), 'go|allrules', { right: true });
        // the rules run down the whole right side (the values stand under the car only), the flap's log under them
        const top = hy + 46, bot = beside ? vy - 16 : vy - 22 - lh, list = S.rules || [];
        const rowsOf = list.map((q, k) => ruleRow(cv, S, A, q, k, x1, rw, true));
        const addRow = (o) => { const hh2 = UI.openRowH(cv, rw, o, 62); return { h: hh2, draw: (y) => UI.openRow(cv, x1, y, rw, hh2, o) }; };
        const add = addRow({ icon: '+', title: 'Add a rule', sub: list.length ? 'the top rule that matches wins' : 'no rules yet: the car decides', onPress: () => A.ruleOpen(null), key: 'addrule' });
        let parts = rowsOf.concat([add]);
        const total = (ps) => ps.reduce((a, p) => a + p.h, 0);
        if (total(parts) > bot - top) {
            let n = list.length;
            const moreRow = (k) => { const more = list.length - k, on = list.slice(k).filter((q) => q.on).length; return addRow({ icon: 'flap', title: more + ' more rule' + (more === 1 ? '' : 's'), sub: (on ? on + ' on, ' : '') + 'open All rules to add one', onPress: () => A.tab(1), key: 'morerules' }); };
            do { n--; parts = rowsOf.slice(0, n).concat([moreRow(n)]); } while (n > 0 && total(parts) > bot - top);
        }
        let y = top;
        parts.forEach((p) => { if (y + p.h <= bot + 2) p.draw(y); y += p.h; });
        UI.openRow(cv, lx, beside ? vy + Math.max(0, Math.round((VH - 12 - lh) / 2)) - 6 : vy - 18 - lh, lw2, lh, lo);
        UI.valueRow(cv, groups, L, vy, beside ? vrw : W, (g) => g.go, 'exhome|');
    }

    /* ---------- All rules ---------- */
    function flapPage(cv, S, V, A, t) {
        levelDown(S, A, 'All rules', () => A.tab(M.HOME));
        const r = room(), T0 = r.T0, B = r.B, L = r.L, Rr = r.R, W = Rr - L, list = S.rules || [];
        caps(cv, L, T0 + 22, 'All rules', info('rules'));
        // two columns of rows where the page is wide, each a lane of its own would scroll apart: one lane, rows in pairs
        const two = W >= 900, gx = 40, cw = two ? Math.floor((W - gx) / 2) : W, parts = [];
        for (let k = 0; k < list.length; k += two ? 2 : 1) {
            const a = ruleRow(cv, S, A, list[k], k, L, cw, false), b = two && list[k + 1] ? ruleRow(cv, S, A, list[k + 1], k + 1, L + cw + gx, cw, false) : null;
            parts.push({ h: Math.max(a.h, b ? b.h : 0), draw: (y) => { a.draw(y); if (b) b.draw(y); } });
        }
        if (!list.length) parts.push(PT.text(cv, L, W, 'no rules yet: the car decides'));
        lane(cv, 'rules|p', L, T0 + 40, W, B - 60 - T0 - 40, parts);
        action(cv, Rr, B - 46, '+  Add a rule', () => A.ruleOpen(null), 'addrule', { right: true });
        action(cv, L, B - 46, 'How rules work', () => UI.openInfo(info('rules')), 'exrulesinfo', { loud: false });
    }

    /* ---------- the rule dialog ---------- */
    function ruleBody(S, V, A) {
        return (cv, x, y, w, h) => {
            if (!V.edit) return;
            const d = V.edit, part = V.editPart === 'and' && d.and ? 'and' : 'when', c = d[part];
            const kinds = M.kindsFor(S.caps), per = Math.ceil(kinds.length / 2), set = A.setValue || (() => {});
            if (d.and) UI.segmented(cv, x + w, y - 30, [['when', 'When'], ['and', 'and ...']], part, A.part, 'rulepart');
            [kinds.slice(0, per), kinds.slice(per)].forEach((row, i) => {
                if (row.length) UI.optionField(cv, x - 12, y + 26 + i * 56, row.map((k) => [k, R.KINDS[k].label]), c.kind, A.kind, { rawKey: 'exkind' + i, keyOf: (k) => 'kind|' + k, h: 48, minW: Math.floor((w - 10 * (per - 1)) / per) - 4, pad: 12, gap: 10 });
            });
            const ry = y + 26 + 2 * 56 + 14, K = R.KINDS[c.kind];
            if (c.kind === 'mode') {
                text(cv, 'is', x, ry + 8, 22, ink(SOFT));
                UI.optionField(cv, x + 34, ry, K.choices, c.value, A.modeValue, { rawKey: 'exmodev', keyOf: (m) => 'modev|' + m, h: 48, minW: 150 });
            } else if (c.kind === 'time') {
                const half = Math.floor((w - 40) / 2);
                [['from', 0, 'tfrom'], ['to', 1, 'tto']].forEach((q, i) => {
                    const sx = x + i * (half + 40), sl = R.slideOf(c, q[1]), lw = tw(cv, q[0]) + 14, vt = R.hhmm(c.value[q[1]]), vw2 = 110;
                    text(cv, q[0], sx, ry + 8, 22, ink(SOFT));
                    UI.slide(cv, sx + lw + 20, ry, half - lw - vw2 - 50, sl.at, { steps: sl.steps, onChange: (val) => set(val, q[1]), key: q[2] });
                    text(cv, vt, sx + half, ry + 8, 22, ink(), { align: 'right', font: 'bold' });
                });
            } else {
                text(cv, 'is', x, ry + 8, 22, ink(SOFT));
                const of = UI.optionField(cv, x + 34, ry, [['above', 'above'], ['below', 'below']], c.op, A.op, { rawKey: 'exop', keyOf: (o) => 'op|' + o, h: 48, minW: 104 });
                const sl = R.slideOf(c), vt = R.valueText(c), sx = of.x + of.w + 40;
                UI.slide(cv, sx, ry, x + w - 150 - sx, sl.at, { steps: sl.steps, onChange: (val) => set(val), key: 'cval' });
                text(cv, vt, x + w, ry + 8, 22, ink(), { align: 'right', font: 'bold' });
                const h1 = R.hystOf(c);
                if (h1) fit(cv, 'back after it ' + (c.op === 'above' ? 'drops ' : 'rises ') + R.amountText(c.kind, h1, true) + ' (no flapping)', x, ry + 52, 22, ink(SOFT), w);
            }
            // then the flap
            const ty = ry + 92;
            const lw2 = text(cv, '... then the flap', x, ty + 8, 24, ink(), { font: 'bold' });
            UI.optionField(cv, x + lw2 + 20, ty, [['OPEN', 'OPEN'], ['CLOSED', 'CLOSE'], ['OEM', 'CAR DECIDES']], d.action, A.action, { rawKey: 'exact', keyOf: (a) => 'act|' + a, h: 48, minW: 120 });
            if (S.flap && S.flap.sides.length > 1) UI.segmented(cv, x + w, ty, [['both', 'Both flaps'], ['left', 'Left'], ['right', 'Right']], d.flap || 'both', A.flapOf, 'ruleflap');
            // the "and"
            const s = d.and ? 'and ' + R.condText(d.and, true) + '   (remove)' : '+ Add an "and" condition, for example: and in Sport mode.';
            action(cv, x - 6, ty + 36, s, d.and ? A.dropAnd : A.addAnd, 'and', { loud: false });
        };
    }
    /** What the flap did after the wheel key. */
    function signBody(n) {
        return (c, x, y, w) => {
            const lv = n.bad ? 'warm' : 'ok';
            UI.stateSign(c, lv, x + 18, y + 24, 34);
            fit(c, n.title, x + 50, y + 36, 38, UI.stateInk(lv), w - 50, { font: 'bold' });
            fit(c, n.sub, x + 50, y + 76, 22, ink(), w - 50);
        };
    }

    /* ---------- Flap log ---------- */
    function flapLog(cv, S, V, A, t) {
        levelDown(S, A, 'Flap log', () => { V.logFromHome = false; A.tab(M.HOME); });
        const r = room(), T0 = r.T0, B = r.B, L = r.L, Rr = r.R, W = Rr - L;
        const lw = Math.round(W * 0.44), wk = M.flapWeek(S.flapWeekLog || S.flapLog, S.at);
        caps(cv, L, T0 + 22, 'This week', info('week'));
        const segs = [['OPEN', 'ok', 'Open'], ['CLOSED', 'warm', 'Closed'], ['OEM', 'dim', 'Car decides']], inkOf = (lv) => (lv === 'dim' ? ink(0.45) : UI.stateInk(lv));
        // one thin bar in three parts
        let xx = L;
        if (wk.total > 0) segs.forEach((s) => {
            const ww = UI.glide('ex|wk|' + s[0], lw * wk.ms[s[0]] / wk.total, null, 10);
            if (ww > 6) cv.roundRect(xx, T0 + 44, ww - 4, 8, 4, inkOf(s[1]));
            xx += ww;
        });
        else cv.roundRect(L, T0 + 44, lw, 8, 4, ink(0.2));
        const parts = [];
        segs.forEach((s) => parts.push({ h: 42, draw: (y) => {
            if (s[1] === 'dim') cv.circle(L + 10, y + 21, 6, inkOf(s[1])); else UI.stateSign(cv, s[1], L + 10, y + 21, 20);
            pair(cv, s[2], wk.total ? M.hm(wk.ms[s[0]]) + '  (' + Math.round(100 * wk.ms[s[0]] / wk.total) + ' %)' : '--', L + 30, y, lw - 30);
        } }));
        parts.push(PT.head(cv, L, 'By rule'));
        const top = wk.rules.slice(0, 4), max = top.length ? top[0].ms : 1;
        top.forEach((q) => parts.push({ h: 50, draw: (y) => pair(cv, q.name, M.hm(q.ms), L, y, lw, { frac: q.ms / max * 0.9 }) }));
        if (!top.length) parts.push(PT.text(cv, L, lw, 'No rule held the flap this week.'));
        lane(cv, 'exlog|week', L, T0 + 62, lw, B - T0 - 62, parts);
        // the last changes
        const rx = L + lw + 44, rw = Rr - rx;
        caps(cv, rx, T0 + 22, 'Last changes', info('changes'));
        const ch = (S.flapLog || []).slice(0, 5), rows = [];
        ch.forEach((c) => {
            const lv = LV[c.action], aw = 150, what = c.rule || c.reason || '', NL = linesOf(cv, what, 22, rw - 96 - aw, 'bold'), DL = c.detail ? linesOf(cv, c.detail, 22, rw - 96 - aw) : null;
            const hh2 = Math.max(56, 14 + NL.lines.length * NL.pitch + (DL ? DL.lines.length * DL.pitch : 0) + 8);
            rows.push({ h: hh2, draw: (y) => {
                text(cv, M.clock(c.t), rx, y + 31, 22, ink(SOFT));
                if (lv !== 'dim') UI.stateSign(cv, lv, rx + 96 + 10, y + 24, 20);
                text(cv, X.actionWord(c.action), rx + 96 + (lv !== 'dim' ? 28 : 0), y + 31, 22, lv === 'dim' ? ink(SOFT) : UI.stateInk(lv), { font: 'bold' });
                fit(cv, what, rx + 96 + aw, y + 31, 22, ink(), rw - 96 - aw, { font: 'bold' });
                if (DL) fit(cv, c.detail, rx + 96 + aw, y + 31 + NL.lines.length * NL.pitch, 22, ink(SOFT), rw - 96 - aw);
                hair(cv, rx, y + hh2 - 1, rw);
            } });
        });
        if (!ch.length) rows.push(PT.text(cv, rx, rw, 'No change yet: every change shows here, with why.'));
        lane(cv, 'exlog|last', rx, T0 + 36, rw, B - T0 - 36, rows);
    }

    /* ---------- the filter ---------- */
    /** A name with its words under it, as a lane part. */
    const nameOver = (cv, x, w, name, value, c) => {
        const VL = linesOf(cv, value, 22, w, 'bold');
        return { h: 34 + VL.lines.length * VL.pitch + 8, draw: (y) => { text(cv, name, x, y + 24, 22, ink(SOFT)); fit(cv, value, x, y + 52, 22, c || ink(), w, { font: 'bold' }); } };
    };
    function opf(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, Rr = r.R, W = Rr - L, v = S.v || {};
        const third = W >= 1040, w1 = Math.round(W * (third ? 0.27 : 0.4)), mx = L + w1 + 36, w2 = third ? Math.round(W * 0.34) : Rr - mx;
        caps(cv, L, T0 + 22, S.engine && S.engine.filter === 'dpf' ? 'Diesel particulate filter' : 'Particulate filter', info('opf'));
        const cx = L + w1 / 2, gr = Math.max(64, Math.min(104, w1 / 2 - 24, (B - T0 - 190) / 2)), gy = T0 + 56 + gr;
        if (has(S, 'load')) UI.fineGauge(cv, cx, gy, gr, { value: v.load, min: 0, max: 100, decimals: 0, unit: '% full', level: v.load != null && v.load >= 80 ? 'warm' : null, target: S.mark || 80, key: 'exopf', lit: true });
        else text(cv, numText(v.soot, 1) + ' g soot', cx, gy, 40, ink(), { align: 'center', font: UI.thin(cv, '0 g', 40) });
        const bits = [];
        if (v.soot != null) bits.push('soot ' + v.soot.toFixed(1) + ' g');
        if (has(S, 'ash') && v.ash != null) bits.push('ash ' + Math.round(v.ash) + ' g');
        if (has(S, 'pfTemp') && v.pfTemp != null) bits.push(deg(v.pfTemp));
        const under = [];
        if (has(S, 'dp1') && v.dp1 != null) under.push(PT.text(cv, L, w1, 'pressure across it ' + X.dpText(v.dp1) + (has(S, 'dp2') && v.dp2 != null ? ', bank 2 ' + X.dpText(v.dp2) : ''), ink()));
        if (bits.length) under.push(PT.text(cv, L, w1, bits.map((q) => UI.litText(q)).join(',  ')));
        if (has(S, 'load')) under.push(PT.text(cv, L, w1, 'the mark: it regenerates near ' + (S.mark || 80) + ' % (estimate)', UI.stateInk('warm')));
        const uy = gy + gr * 0.78 + 30;
        lane(cv, 'exopf|under', L, uy, w1, B - uy, under);
        // the regeneration
        caps(cv, mx, T0 + 22, 'Regeneration', info('regen'));
        const rn = S.regen, parts = [], u2 = S.until;
        const st = rn ? { level: 'warm', text: 'REGENERATING NOW', sub: 'filter at ' + deg(rn.temp) + (rn.from != null && rn.to != null ? ', soot burning off: ' + rn.from.toFixed(1) + ' g to ' + rn.to.toFixed(1) + ' g' : '') }
            : M.regenAsked(v.regenState) ? { level: 'warm', text: 'Regeneration asked for', sub: 'the car starts it when the drive allows: a steady 15 minutes helps' }
                : { level: 'ok', text: 'Not regenerating', sub: u2 ? 'next one in about ' + Math.round(u2.left) + ' % more load' : 'watching the filter' };
        let sy = T0 + 40;
        sy += UI.statement(cv, mx, sy, w2, Object.assign({ size: 30, literal: true }, st)) + 6;
        const pairs = [];
        if (rn) {
            const rate = rn.calibrating ? ', rate: calibrating' : rn.rate != null ? ', ' + rn.rate.toFixed(2) + ' g a minute' : '';
            pairs.push(['Running for', rn.mins + ' min'], ['Soot burnt so far', (rn.burnt == null ? '--' : rn.burnt.toFixed(1) + ' g') + rate]);
            if (rn.target != null) {
                const left = rn.calibrating ? 'calibrating: a minute of samples first' : rn.minsLeft != null ? 'about ' + Math.max(1, Math.round(rn.minsLeft)) + ' min' + (rn.kmLeft != null ? ', about ' + dist(Math.max(1, rn.kmLeft)) : '') + ' (estimate)' : 'the soot is not falling now';
                pairs.push(['Left, down to about ' + rn.target + ' g' + (rn.progress != null ? ': ' + Math.round(rn.progress * 100) + ' % done' : ''), left]);
                pairs.push(['Do not', 'switch off now if you can avoid it: keep driving steadily, above 2 000 rpm']);
                if (rn.progress != null) { level(cv, mx, sy, w2, rn.progress, 'warm'); sy += 14; }
            } else pairs.push(['Keep driving', '10 to 15 more minutes, steady, above 2 000 rpm'], ['Do not', 'switch off now if you can avoid it']);
        } else {
            const last = (S.regens || [])[0], gap = M.averageGap(S.regens), byCar = M.untilByAverage(v.sinceKm, v.gapKm);
            const bySoot = byCar == null ? M.untilBySoot(v.soot, v.sinceKm, v.lastSootTo, v.lastSootFrom) : null;
            pairs.push(['Until the next one', byCar != null ? (byCar ? 'about ' + dist(byCar) + ', by the car\'s own average' : 'due, by the car\'s own average') : bySoot != null ? (bySoot ? 'about ' + dist(bySoot) + ', from the soot (estimate)' : 'due, by the soot (estimate)') : u2 && u2.km != null ? 'about ' + dist(u2.km) + ', if you drive like the last weeks' : u2 ? 'about ' + Math.round(u2.left) + ' % more load' : '--']);
            const burntByCar = M.lastBurnt(v.lastSootFrom, v.lastSootTo);
            pairs.push(['Last one', v.sinceKm != null ? dist(v.sinceKm) + ' ago, counted by the car' + (burntByCar ? ': ' + burntByCar : '') : last ? X.regenLine(last, S.at) : 'none seen yet']);
            pairs.push(['Average gap', v.gapKm != null ? 'about ' + dist(v.gapKm, 10) + ', counted by the car' : gap ? 'every ' + Math.round(gap.days) + ' days' + (gap.km != null ? ', about ' + dist(gap.km, 10) : '') : 'after two, here']);
            pairs.push(['Helps it finish', '15 min of steady driving, above 2 000 rpm']);
        }
        pairs.forEach((p) => parts.push(nameOver(cv, mx, w2, p[0], p[1])));
        lane(cv, 'exopf|regen', mx, sy, w2, B - sy, parts);
        // the last five
        if (!third) return;
        const tx = mx + w2 + 36, wt = Rr - tx, rows = [];
        caps(cv, tx, T0 + 22, 'Last 5 regenerations', info('regens'));
        (S.regens || []).slice(0, 5).forEach((q) => {
            const ago = M.ago(q.start, S.at), when = q.km != null && S.kmNow != null ? ago + ', ' + dist(Math.max(0, S.kmNow - q.km)) + ' ago' : ago;
            const what = q.unseen ? '' : [M.burntText(q).replace(/ (%|g) to /, ' > ') || '--', q.mins + ' min', 'peak ' + deg(q.peak)].map((q) => UI.litText(q)).join(',  ');
            const end = q.unseen ? 'complete, with the app closed: noticed by the car\'s counter' : q.cut ? 'cut short: engine switched off, finished later' : q.partial ? 'part of the soot burnt off' : 'complete';
            const WL = linesOf(cv, when, 22, wt, 'bold'), HL = what ? linesOf(cv, what, 22, wt) : null, EL = linesOf(cv, end, 22, wt - 30);
            const hh2 = 12 + WL.lines.length * WL.pitch + (HL ? HL.lines.length * HL.pitch : 0) + EL.lines.length * EL.pitch + 10;
            rows.push({ h: hh2, draw: (y) => {
                let yy = y + 30;
                fit(cv, when, tx, yy, 22, ink(), wt, { font: 'bold' }); yy += WL.lines.length * WL.pitch;
                if (HL) { fit(cv, what, tx, yy, 22, ink(), wt); yy += HL.lines.length * HL.pitch; }
                UI.stateSign(cv, q.cut ? 'warm' : 'ok', tx + 10, yy - 7, 20);
                fit(cv, end, tx + 30, yy, 22, q.cut ? UI.stateInk('warm') : ink(SOFT), wt - 30);
                hair(cv, tx, y + hh2 - 1, wt);
            } });
        });
        if (!(S.regens || []).length) rows.push(PT.text(cv, tx, wt, 'None seen yet: the app keeps every one it sees.'));
        lane(cv, 'exopf|last', tx, T0 + 36, wt, B - T0 - 36, rows);
    }

    /* ---------- Engine (a diesel's) ---------- */
    function enginePage(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, Rr = r.R, W = Rr - L, v = S.v || {}, u = U();
        const topV = [];
        if (has(S, 'rail')) topV.push({ label: 'Rail pressure', value: u.press(v.rail), decimals: 0, unit: u.pressU, sub: X.asked(u.press(v.railAsk), 0, u.pressU) || 'fuel at the injectors', info: info('rail') });
        if (has(S, 'boost')) {
            const b = M.boostBar(v.boost, v.ambient), ba = M.boostBar(v.boostAsk, v.ambient);
            topV.push({ label: 'Boost', value: u.press(b), decimals: u.pressD, unit: u.pressU, sub: X.asked(u.press(ba), u.pressD, u.pressU) || 'over the outside air', info: info('boost') });
        }
        if (has(S, 'egr')) topV.push({ label: 'EGR', value: v.egr == null ? null : Math.max(0, Math.min(100, v.egr)), decimals: 0, unit: '%', sub: v.egrAsk != null ? X.asked(Math.max(0, Math.min(100, v.egrAsk)), 0, '%') : 'valve open', info: info('egr') });
        if (has(S, 'airMass')) topV.push({ label: 'Air mass', value: v.airMass, decimals: 0, unit: 'mg', sub: 'a stroke' + (v.airAsk != null ? ', ' + X.asked(v.airAsk, 0) : ''), info: info('airMass') });
        const h1 = Math.min(170, Math.round((B - T0) * 0.4));
        valueGrid(cv, topV.map(asValue), L, T0 + 6, W, h1, 'exeng|');
        const y2 = T0 + h1 + 22, bottom = [];
        const inj = v.inj || [], cyl = Number((S.engine || {}).cylinders) || null, worst = M.injWorst(inj, cyl);
        if (worst) bottom.push((x, w) => {
            caps(cv, x, y2 + 22, 'Injector corrections', info('injectors'));
            const big = Math.abs(worst.mg) > 1;
            UI.figure(cv, x, y2 + 74, (worst.mg > 0 ? '+' : '') + worst.mg.toFixed(1), 'mg', 40, big ? UI.stateInk('warm') : null);
            const sh = say(cv, 'the largest of ' + worst.n + ', cylinder ' + worst.cyl + (big ? ': worth a look at a warm idle' : ''), x, y2 + 106, w - 10);
            // a bar per injector in firing order, from the middle: up adds fuel, down takes it away; full height is 1 mg
            const order = M.FIRING[cyl] || null, list = inj.filter((q, i) => !(order && i >= order.length)), n = list.length || 1;
            const top = y2 + 92 + sh, room2 = B - 30 - top, half = Math.max(14, Math.round(room2 / 2) - 4), mid = top + half + 2, bw = Math.min(40, Math.floor((w - 10) / n) - 10);
            if (room2 < 50) return;
            hair(cv, x, mid, w - 10);
            list.forEach((q, i) => {
                const bx = x + i * (bw + 10);
                if (q != null) { const hgt = Math.round(Math.min(1, Math.abs(q)) * half); cv.roundRect(bx, q >= 0 ? mid - hgt : mid, bw, Math.max(2, hgt), 2, Math.abs(q) > 1 ? UI.stateInk('warm') : UI.levelInk()); }
                text(cv, String(order ? order[i] : i + 1), bx + bw / 2, B - 6, 22, ink(SOFT), { align: 'center' });
            });
        });
        if (has(S, 'fuelSince')) bottom.push((x, w) => UI.bigValue(cv, asValue({ label: 'Fuel since the last one', value: v.fuelSince == null ? null : u.vol(v.fuelSince), decimals: 1, unit: u.volU, sub: 'since the last regeneration', info: info('fuelSince'), size: 40 }), x, y2 + 5, w - 10, 0));
        const sc = M.sinceScale(v.sinceKm, v.gapKm, v.sinceLongest), cut = M.interrupted(S.regens);
        if (sc) bottom.push((x, w) => {
            caps(cv, x, y2 + 22, 'Since the last regeneration', info('sinceBar'));
            text(cv, dist(sc.km), x, y2 + 74, 40, ink(), { font: UI.thin(cv, '0 km', 40) });
            let yy = y2 + 106;
            yy += say(cv, sc.avg ? 'the car\'s average ' + dist(sc.avg, 10) : 'counted by the car', x, yy, w - 10);
            const bw = w - 10, by = yy - 4;
            level(cv, x, by, bw, Math.min(1, sc.km / sc.max), sc.avg && sc.km >= sc.avg ? 'warm' : null);
            const mark = (km, c) => { const mx = x + Math.round(bw * Math.min(1, km / sc.max)); cv.fillRect(mx - 1, by - 7, 3, 20, c); };
            if (sc.longest) mark(sc.longest, ink());
            if (sc.avg) mark(sc.avg, UI.stateInk('warm'));
            text(cv, '0', x, by + 40, 22, ink(SOFT));
            text(cv, dist(sc.max), x + bw, by + 40, 22, ink(SOFT), { align: 'right' });
            if (cut) say(cv, 'cut short: ' + cut.cut + ' of the last ' + cut.of + ' the app saw', x, by + 70, bw, cut.cut ? UI.stateInk('warm') : ink(SOFT));
        });
        if (!bottom.length) return;
        UI.ambLine(cv, L, y2 - 8, W);
        const gap = 36, n = bottom.length, w = Math.floor((W - gap * (n - 1)) / n);
        bottom.forEach((f, i) => f(L + i * (w + gap), w));
    }
    /* the diesel filter's message: a band over the foot of the page, tap to put it away */
    function noticeStrip(cv, S, A) {
        const n = S.notice;
        if (!n) return;
        const r = room(), x = r.L + 10, w = r.R - r.L - 20, tx = n.kind === 'near' && n.km != null ? 'About ' + dist(Math.max(10, n.km), 10) + ' to the next one. ' + n.text : n.text;
        const TL = linesOf(cv, tx, 22, w - 76), h = 52 + TL.lines.length * TL.pitch + 14, y = r.B - h;
        UI.sceneBand(cv, x, y, w, h);
        UI.stateSign(cv, 'warm', x + 30, y + 30, 26);
        text(cv, n.title, x + 56, y + 38, 24, UI.stateInk('warm'), { font: 'bold' });
        fit(cv, tx, x + 56, y + 70, 22, ink(), w - 76);
        if (cv.target) cv.target(x, y, w, h, A.noticeOff, 'ex|notice', 10);
    }

    /* ---------- Care ---------- */
    const careLv = (st) => (st === 'ok' ? 'ok' : st === 'watch' ? 'warm' : null);
    function ashPart(cv, S, x, y, w, h) {
        const u = U(), af = M.ashFuture(S.ash, M.ASH_FULL), kmMax = Math.max(1000, S.kmNow || 1000);
        caps(cv, x, y + 22, fname() + ' life (ash)', info('ash'));
        const tw2 = Math.min(300, Math.round(w * 0.42)), pw = w - tw2 - 30, vals = (S.ash || []).map((p) => Math.min(60, p[1]));
        // each reading where its distance puts it, the distance marked at the half too, and the dots of where it is heading
        if (h > 150 && pw > 160) UI.fineChart(cv, x, y + 40, pw, h - 44, { values: vals.length > 1 ? vals : [null, null], xs: (S.ash || []).map((p) => p[0] / kmMax), min: 0, max: 60, ticks: [0, 30, 60], fmt: (g) => g + (g === 60 ? ' g' : ''), left: '0',
            xTicks: [{ at: 0.5, text: R.thousands(u.dist(kmMax / 2) / 1000) + 'k' }], project: !!(af && af.kmLeft != null && vals.length > 1),
            right: R.thousands(u.dist(kmMax) / 1000) + 'k ' + u.distU, mark: { value: M.ASH_FULL, text: 'about full, ' + M.ASH_FULL + ' g (an estimate)', level: 'bad' } });
        const tx = x + w - tw2, parts = [];
        parts.push({ h: 52, draw: (yy) => { text(cv, af ? Math.round(af.now) + ' g now' : '--', tx, yy + 34, 30, ink(), { font: UI.thin(cv, '0 g', 30) }); if (af) level(cv, tx, yy + 44, tw2, Math.min(1, af.now / M.ASH_FULL), af.now >= M.ASH_FULL * 0.75 ? 'warm' : null); } });
        if (af && af.per1000 != null) parts.push(PT.text(cv, tx, tw2, '+' + (af.per1000 / u.dist(1)).toFixed(1) + ' g per 1 000 ' + u.distU));
        const byCar = (S.v || {}).filterLeftKm, known = byCar != null || (af && af.kmLeft != null);
        parts.push(nameOver(cv, tx, tw2, byCar != null ? 'Filter life left, counted by the car' : 'Full of ash in', byCar != null ? 'about ' + dist(byCar) : af && af.kmLeft != null ? 'about ' + dist(af.kmLeft) : 'not known yet', known ? null : ink(SOFT)));
        lane(cv, 'excare|ash', tx, y + 36, tw2, h - 36, parts);
    }
    function care(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, Rr = r.R, W = Rr - L;
        const dv = M.drives(S.drives, S.at), withAsh = has(S, 'ash'), lw = Math.round(W * 0.46), h1 = withAsh ? Math.round((B - T0) * 0.46) : B - T0;
        caps(cv, L, T0 + 22, 'Your drives this week', info('drives'));
        const warn = dv.warn;
        if (dv.total && warn) UI.stateSign(cv, 'warm', L + 10, T0 + 46, 20);
        text(cv, !dv.total ? 'none yet' : dv.short + ' of ' + dv.total + ' under 10 min', L + (dv.total && warn ? 28 : 0), T0 + 54, 22, !dv.total ? ink(SOFT) : warn ? UI.stateInk('warm') : ink(), { font: 'bold' });
        const max = Math.max(1, Math.max.apply(null, dv.counts)), cw = Math.floor(lw / 5), base = T0 + h1 - 34, top = T0 + 92, bh = base - top;
        dv.counts.forEach((n, i) => {
            const hgt = UI.glide('ex|drv|' + i, n / max * Math.max(0, bh), null, 10), x = L + i * cw;
            if (hgt > 3) cv.roundRect(x + cw / 2 - 9, base - hgt, 18, hgt, 4, i < 2 ? UI.stateInk('warm') : UI.levelInk());
            text(cv, String(n), x + cw / 2, base - hgt - 8, 22, ink(n ? 1 : SOFT), { align: 'center', font: 'bold' });
            fit(cv, dv.labels[i], x + cw / 2, base + 26, 22, ink(SOFT), cw - 6, { align: 'center' });
        });
        hair(cv, L, base, lw);
        if (withAsh) ashPart(cv, S, L, T0 + h1 + 14, lw, B - T0 - h1 - 14);
        // what keeps it healthy, each with how it stands now
        const items = M.care({ drives: S.drives, regens: S.regens, ash: S.ash, starts: S.starts, now: S.at, withAsh: withAsh });
        const rx = L + lw + 44, rw = Rr - rx;
        caps(cv, rx, T0 + 22, 'What keeps the ' + fname() + ' healthy', info('drives'));
        lane(cv, 'excare|list', rx, T0 + 36, rw, B - T0 - 36, items.map((it) => stateRow(cv, rx, rw, { lv: careLv(it.state) || (it.state === 'tip' ? null : 'dim'), name: it.title, words: it.detail, value: it.word, bold: true, soft: !careLv(it.state) })));
    }

    /* ---------- Cold start ---------- */
    function cold(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, Rr = r.R, W = Rr - L, u = U();
        const lw = Math.round(W * 0.64), warm = S.warm || [], lo = M.lightOff(warm.map((p) => [p[0], p[1]]));
        const egtS = warm.map((p) => p[1]), clS = warm.map((p) => p[2]), series = [];
        if (has(S, 'egt')) series.push({ name: 'exhaust after cat', ink: 'main', values: egtS.length > 1 ? temps(egtS) : [null, null] });
        if (has(S, 'coolant')) series.push({ name: 'coolant', ink: 'amb', values: clS.length > 1 ? temps(clS) : [null, null] });
        const mins = warm.length ? Math.round(warm[warm.length - 1][0] / 60) : 5, xl = ['start'];
        for (let k = 1; k <= mins; k++) xl.push(k + ' min');
        caps(cv, L, T0 + 22, (S.warmWhen || 'Last cold start') + ': catalyst warm-up', info('warmup'));
        const note = lo != null ? 'Catalyst working after ' + Math.floor(lo / 60) + ' min ' + (lo % 60) + ' s (about ' + deg(M.LIGHT_OFF) + '). Until then the engine runs a bit richer and louder.' : 'Waiting for a cold start.';
        const NL = linesOf(cv, note, 22, lw), nh = NL.lines.length * NL.pitch + 8;
        UI.fineLines(cv, L, T0 + 36, lw, B - T0 - 40 - nh, { series: series, unit: u.tempU, xLabels: xl, min: u.temp(0), ticks: 5, minSpan: u.dtemp ? u.dtemp(100) : 100 });
        fit(cv, note, L, B - nh + 20, 22, ink(SOFT), lw);
        const rx = L + lw + 44, rw = Rr - rx, offs = (S.lightOffs || []).map((s) => s / 60);
        let y = T0 + 6;
        if (has(S, 'egt')) {
            const hh2 = Math.round((B - T0) * 0.52);
            UI.bigValue(cv, { head: 'Catalyst ready in', value: lo != null ? Math.floor(lo / 60) + ':' + ('0' + (lo % 60)).slice(-2) : '--', unit: 'min', sub: (S.warmWhen || '').toLowerCase() + (S.warmOutside != null ? ', outside ' + deg(S.warmOutside) : ''), spark: offs, minSpan: 1, info: info('ready') }, rx, y, rw, hh2 - 30);
            if (offs.length > 1) { text(cv, '-' + offs.length + ' starts', rx, y + hh2 - 2, 22, ink(SOFT)); text(cv, 'last', rx + Math.min(rw - 24, 320), y + hh2 - 2, 22, ink(SOFT), { align: 'right' }); }
            y += hh2 + 20;
        }
        const cw2 = M.coldWeek(S.starts, S.at);
        caps(cv, rx, y + 16, 'Cold starts', info('coldstarts'));
        const fw = UI.figure(cv, rx, y + 70, String(cw2.count), null, 46);
        text(cv, 'this week', rx + fw + 12, y + 70, 22, ink(SOFT));
        if (cw2.short) UI.stateSign(cv, 'warm', rx + 10, y + 95, 20);
        fit(cv, cw2.short ? cw2.short + ' of them under 5 min' : 'none of them under 5 min', rx + (cw2.short ? 28 : 0), y + 102, 22, cw2.short ? UI.stateInk('warm') : ink(SOFT), rw - 28);
    }

    /* ---------- Sound ---------- */
    function soundPage(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, Rr = r.R, W = Rr - L;
        caps(cv, L, T0 + 22, 'How the sound is made, and what damps it', info('sound'));
        const foot = 'Each cylinder fires a pressure pulse. The turbo and the filters smooth the pulses, the silencers take most of the loudness. The flap in the rear silencer: closed, through the silencer; open, the shortest way out. ' +
            'The percentages illustrate each part, following your Setup page: not a measurement.';
        const FL = linesOf(cv, foot, 22, W), fh = FL.lines.length * FL.pitch + 6;
        const fs = X.flapShown(S), lv = M.sound(S.setup, has(S, 'flap') ? fs : 'OEM', S.v && S.v.load != null && S.v.load < 25, S.engine);
        const mid = T0 + 40 + (B - fh - T0 - 40) / 2, py = mid + 56;
        const parts = ART.exhaustPath(cv, L + 46, Rr - 16, py, { setup: S.setup, flap: has(S, 'flap') ? fs : 'OEM', t: t, labels: true, numbers: false,
            temps: { cat: S.v && S.v.egt, opf: S.v && S.v.pfTemp }, rpm: S.v && S.v.rpm != null ? S.v.rpm : null, boost: S.v ? M.boostBar(S.v.boost, S.v.ambient) : null, key: 'ex|sound' });
        parts.forEach((p) => {
            const lvl = M.levelAt(lv, p.key), l = lvl != null ? UI.glide('ex|lvl|' + p.key, lvl, null, 8) : 0;
            ART.wave(cv, p.x, py - 110, 100, l, t);
            text(cv, Math.round(l * 100) + ' %', p.x, py - 160, 22, ink(), { align: 'center', font: 'bold' });
        });
        fit(cv, foot, L, B - fh + 20, 22, ink(SOFT), W);
    }

    /* ---------- Better sound ---------- */
    function better(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, Rr = r.R, W = Rr - L, v = S.v || {};
        const tp = M.tips({ engine: S.engine, hasFlap: has(S, 'flap') && (S.setup || {}).flaps !== 'removed', hasOpf: has(S, 'load') && (S.setup || {}).opf !== 'none', flap: has(S, 'flap') ? X.flapShown(S) : null,
            egt: has(S, 'egt') ? v.egt : null, deg: deg, load: has(S, 'load') ? v.load : null, rpm: has(S, 'rpm') ? v.rpm : null, mode: has(S, 'mode') ? v.mode : null });
        const lw = Math.round(W * 0.62);
        caps(cv, L, T0 + 22, 'Better sound, no changes to the car', info('tips'));
        lane(cv, 'exbetter', L, T0 + 36, lw, B - T0 - 36, tp.list.map((x) => stateRow(cv, L, lw, { lv: x.ok === true ? 'ok' : x.ok === false ? 'warm' : 'dim', name: x.title, words: x.text, bold: true })));
        const rx = L + lw + 44, rw = Rr - rx, note = 'An estimate from the conditions on the left, not a measurement.';
        caps(cv, rx, T0 + 22, 'Sound score now', info('score'));
        const NL = linesOf(cv, note, 22, rw), nh = NL.lines.length * NL.pitch + 6, gr = Math.max(60, Math.min(110, rw / 2 - 20, (B - nh - T0 - 110) / 2));
        const gy = T0 + 60 + gr;
        UI.fineGauge(cv, rx + rw / 2, gy, gr, { value: tp.score, min: 0, max: 100, decimals: 0, key: 'exscore', lit: true });
        text(cv, tp.ready + ' of ' + tp.list.length + ' ready', rx + rw / 2, gy + gr * 0.78 + 26, 22, ink(SOFT), { align: 'center' });
        fit(cv, note, rx, B - nh + 20, 22, ink(SOFT), rw);
    }

    /* ---------- History ---------- */
    function history(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, Rr = r.R, W = Rr - L, u = U();
        const lw = Math.round(W * 0.62), days = M.loadDays(S.loads, S.at, 56), mark = S.mark || 80, xl = ['-8 w', '-6 w', '-4 w', '-2 w', 'now'];
        const soots = has(S, 'load') ? null : M.loadDays(S.soots, S.at, 56);
        caps(cv, L, T0 + 22, soots ? 'Soot in the filter, last 8 weeks' : 'Filter load, last 8 weeks', info('hist'));
        if (soots) UI.fineLines(cv, L, T0 + 36, lw, B - T0 - 40, { series: [{ name: 'soot', ink: 'main', values: soots.some((x) => x != null) ? soots : [null, null] }], unit: 'g', xLabels: xl, min: 0, ticks: 4, minSpan: 20 });
        else UI.fineLines(cv, L, T0 + 36, lw, B - T0 - 40, { series: [{ name: 'filter load', ink: 'main', values: days.some((x) => x != null) ? days : [null, null] },
            { name: 'regeneration mark (estimate)', ink: 'warm', values: days.map(() => mark) }], unit: '%', xLabels: xl, min: 0, ticks: 4 });
        const rx = L + lw + 44, rw = Rr - rx, list = (S.regens || []).slice(0, 4);
        caps(cv, rx, T0 + 22, 'Regenerations', info('regenList'));
        const gap = M.averageGap(S.regens), af = M.ashFuture(S.ash);
        const sum = (S.regens || []).length + ' regenerations' + (gap ? ', every ' + Math.round(gap.days) + ' days' : '') + (af && af.per1000 ? '. Ash grows about ' + (af.per1000 / u.dist(1)).toFixed(1) + ' g per 1 000 ' + u.distU + '.' : '.');
        const rows = list.map((q) => stateRow(cv, rx, rw, { lv: q.cut ? 'warm' : 'ok', name: M.ago(q.start, S.at) + (q.cut ? ', cut short' : ''),
            words: q.unseen ? 'complete, with the app closed' : (M.burntText(q) ? M.burntText(q) + ', ' : '') + q.mins + ' min, ' + deg(q.peak) }));
        if (!list.length) rows.push(PT.text(cv, rx, rw, 'None seen yet.'));
        rows.push(PT.gap(8), PT.text(cv, rx, rw, sum));
        lane(cv, 'exhist|list', rx, T0 + 36, rw, B - T0 - 36, rows);
    }

    /* ---------- Setup ---------- */
    function setupPage(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, Rr = r.R, W = Rr - L;
        const fd = S.setupFound || {}, s = Object.assign({}, M.SETUP_DEFAULT, S.setup || {});
        caps(cv, L, T0 + 22, 'What is fitted', info('setup'));
        const foot = 'The drawing, the Sound page and the tips follow what you set here. The app only records it; it never advises removing a part.';
        const FL = linesOf(cv, foot, 22, W), fh = FL.lines.length * FL.pitch + 6;
        const parts = M.SETUP.map((p) => {
            const auto = p.key === 'opf' ? fd.opf : p.key === 'cat' ? fd.cat : p.key === 'flaps' ? fd.flaps != null : false;
            const opts = p.choices.map((c) => [c[0], X.SETUP_SHORT[c[0]] || c[1]]);
            const fo = { key: 'setup|' + p.key, h: 52, minW: 96, pad: 12, gap: 12 }, fw = UI.fieldWidth(cv, opts, fo), wide = fw <= W * 0.58;
            const tag = auto ? (p.key === 'flaps' ? 'engine unit: ' + fd.flaps + ' answer' + (fd.flaps === 1 ? 's' : '') : p.key === 'opf' ? 'engine unit reports soot' : 'engine unit reports it') : '';
            const cur = opts.filter((o) => String(o[0]) === String(s[p.key]))[0], nw = W - (wide ? fw : 300) - 24;
            const NL = linesOf(cv, p.name, 22, nw), TL = tag ? linesOf(cv, tag, 22, nw) : null, h = Math.max(66, 18 + NL.lines.length * NL.pitch + (TL ? TL.lines.length * TL.pitch : 0) + 10);
            return { h: h, draw: (y) => {
                const ty = y + h / 2 - (NL.lines.length * NL.pitch + (TL ? TL.lines.length * TL.pitch : 0)) / 2 + 20;
                fit(cv, p.name, L, ty, 22, ink(), nw);
                if (TL) fit(cv, tag, L, ty + NL.lines.length * NL.pitch, 22, ink(SOFT), nw);
                if (wide) UI.optionField(cv, Rr - fw, y + h / 2, opts, s[p.key], (val) => A.setup(p.key, val), fo);
                else { const cwid = Math.min(300, tw(cv, cur ? cur[1] : '--') + 62); UI.chooseField(cv, Rr - cwid, y + h / 2 - 22, cur ? cur[1] : '--', () => UI.choose(p.name, opts, s[p.key], (val) => A.setup(p.key, val)), 'setup|' + p.key, 300); }
                hair(cv, L, y + h - 1, W);
            } };
        });
        lane(cv, 'setup', L, T0 + 36, W, B - fh - T0 - 40, parts);
        fit(cv, foot, L, B - fh + 20, 22, ink(SOFT), W);
    }

    return { PAGES: [now, flapPage, flapLog, opf, care, cold, soundPage, better, history, setupPage, home, enginePage], ruleBody, signBody, noticeStrip };
};
