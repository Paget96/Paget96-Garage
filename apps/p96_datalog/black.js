// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Datalog in the black look: the pages a driver reads at a glance (Now, Warm-up, Boost, Temps) and Runs.
 *
 * Each page has one subject at the left (a fine gauge, the last run's time) and a few large values far apart, with no
 * boxes; what is longer (a table, a note) scrolls under a fine line. Only the drawing is new: every value, word and tap
 * is the one the other themes' pages have (pages.js), read from the same model and never written anywhere.
 */
module.exports = function (X) {
    const UI = X.UI, M = X.M, C = UI.C, Steady = X.Steady, INFO = X.INFO, units = X.units;
    const isNum = (x) => typeof x === 'number' && isFinite(x);
    // the parts every app's black pages share live in the kit (lib/ui.js blackParts), so similar sections look the same
    const { ink, SOFT, room, text, fit, linesOf, caps, level, pair, cells, PT, lane, chosen, actL, stateRow, engineBay } = UI.blackParts;
    /** A card colour of the other themes as a state of this one: only what is not normal gets a colour and a sign. */
    const lev = (c) => (c === 'bad' || c === 'red' ? 'bad' : c === 'warm' || c === 'amber' ? 'warm' : c === 'ok' || c === 'green' ? 'ok' : null);
    const hot = (c) => { const l = lev(c); return l === 'bad' || l === 'warm' ? l : null; };
    const go = (m, page) => (X.tabsFor(m).indexOf(page) >= 0 ? () => { m.ui.page = page; } : null);

    /* ---------- Now: the boost (or the speed) large, the car's values round it ---------- */

    const GO = { 'Intake air': 'Temps', 'Charge air': 'Temps', 'Engine oil': 'Temps', Gearbox: 'Temps', Coolant: 'Temps', 'Outside air': 'Temps', Run: 'Runs', Tyres: 'Tyres' };
    /** A card of the Now page (pages.js nowCards) as a large value. */
    function asValue(g) {
        const num = typeof g.value === 'number';
        return { head: g.label, value: g.value == null || (num && !isFinite(g.value)) ? '--' : num ? g.value.toFixed(g.decimals || 0) : String(g.value), unit: g.unit || '',
            level: hot(g.color), sub: g.sub, subLevel: lev(g.color) === 'ok' && (g.label === 'Run' || g.label === 'Turbo cool-down') ? 'ok' : hot(g.color),
            spark: g.history ? X.thin(g.history.filter(isNum), 60) : null, minSpan: g.minSpan, info: g.info, old: g.old };
    }
    function nowPage(cv, m, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, v = m.v, U = units(m), now = m.lastT || Steady.now();
        const target = m.boostTarget(), boost = m.has('boost'), ring = boost || m.has('speed'), cols = ring ? 3 : 4;
        // six values in a clean three by two: the ambient pressure stands on Boost (and comes back here on a car that has
        // fewer than six others)
        let all = X.nowCards(m, U, now);
        if (all.length > cols * 2) all = all.filter((g) => g.label !== 'Ambient pressure');
        const cards = all.slice(0, cols * 2).map((g) => ({ g: g, tap: 'go' in g ? g.go : GO[g.label] ? go(m, GO[g.label]) : null }));
        let x0 = L;
        if (ring) {
            // the subject, standing in light: the boost on its arc with the car's own target marked (the speed where
            // there is no boost), the largest number of the page
            const gr = Math.min(192, Math.floor((B - T0 - 104) / 2)), gw = 2 * gr + 40, gcx = L + gr + 14, gcy = T0 + 50 + gr;
            caps(cv, L, T0 + 22, boost ? 'Boost' : 'Speed', boost ? INFO.boost : INFO.run);
            if (boost) {
                const over = isNum(v.boost) && isNum(target) && v.boost > target + 0.1;
                UI.fineGauge(cv, gcx, gcy, gr, { value: isNum(v.boost) ? U.press(v.boost) : null, min: U.press(-1) < 0 ? U.press(-1) : -1, max: U.press(m.boostTop()), decimals: U.pressD, unit: U.pressU,
                    target: isNum(target) ? U.press(target) : null, level: over ? 'warm' : null, key: 'dlnow', lit: true });
                text(cv, 'target ' + X.fix(U.press(target), U.pressD) + ' ' + U.pressU, gcx, gcy + gr * 0.74 + 26, 22, ink(SOFT), { align: 'center' });
                const tap = go(m, 'Boost');
                if (tap && cv.target) cv.target(gcx - gr, gcy - gr, 2 * gr, 2 * gr, tap, 'go|boost', gr);
            } else UI.fineGauge(cv, gcx, gcy, gr, { value: isNum(v.speed) ? U.speed(v.speed) : null, min: 0, max: U.speed(250), decimals: 0, unit: U.speedU, key: 'dlnow', lit: true });
            x0 = L + gw + 30;
        }
        // the values: three across, two rows with one fine line between them; each row's curves stand on one line
        const cw = Math.floor((R - x0) / cols), one = cards.length <= cols, rh = one ? B - T0 : Math.floor((B - T0) / 2);
        if (!one) cv.fillRect(x0, T0 + rh - 2, R - x0, 1, ink(0.14));
        cards.forEach((q, i) => UI.bigValue(cv, asValue(q.g), x0 + (i % cols) * cw, T0 + 6 + Math.floor(i / cols) * (rh + 8), cw - 26, rh - 26, q.tap, 'now|' + q.g.label));
    }

    /* ---------- Warm-up: the revs the cold engine may see, and what is still warming ---------- */

    function warmPage(cv, m, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, U = units(m), st = m.warmup(), W = M.W, eta = st.eta || {}, parts = st.parts;
        const back = X.warmJump(m, st, Steady.now());
        const gr = Math.min(170, Math.floor((B - T0 - 200) / 2)), gw = Math.max(330, 2 * gr + 40), gcx = L + gw / 2 - 6, gcy = T0 + 52 + gr;
        const top = st.redline > 0 ? st.redline : st.max, sv = UI.glide('dlwu|red', st.rpm, null, 16);
        // the subject: the safe limit now; the part of the scale up to the redline that is not allowed yet in red
        caps(cv, L, T0 + 22, 'Safe limit now', INFO.warmLimit);
        UI.fineGauge(cv, gcx, gcy, gr, { value: sv, text: X.rpmText(sv), min: 0, max: top, unit: 'rpm', level: st.cold ? 'warm' : null, key: 'dlwu', lit: true,
            band: sv < st.redline - 25 ? { from: sv, to: st.redline, level: 'bad' } : null });
        // why, the shift point (the HUD's shift cue shows the same), the redline: one line each under the arc
        const why = st.known === false ? 'no temperature yet' : st.by ? 'held by ' + X.HOLDS[st.by] : st.cold ? '' : 'everything warm';
        let y = gcy + gr * 0.74 + 26;
        if (why) {
            const lv = st.cold || st.known === false ? 'warm' : 'ok', tw = Math.min(gw - 60, cv.textWidth(UI.litText(why), 22, { font: 'bold', literal: true }));
            UI.stateSign(cv, lv, gcx - tw / 2 - 16, y - 8, 22);
            fit(cv, why, gcx - tw / 2 + 4, y, 22, UI.stateInk(lv), gw - 60, { font: 'bold' });
            y += 32;
        }
        const sh = st.shift || { rpm: st.redline, cold: false, word: null };
        text(cv, 'shift ' + X.rpmText(sh.rpm) + ' rpm' + (sh.cold && sh.word && !(why && st.by) ? '  ' + sh.word : ''), gcx, y, 22, sh.cold ? UI.stateInk('warm') : ink(), { align: 'center' });
        y += 32;
        text(cv, back !== null ? 'Back to Now in ' + back + ' s, tap to stay' : 'redline ' + X.rpmText(st.redline) + ' rpm', gcx, Math.min(y, B - 6), 22, back !== null ? UI.stateInk('ok') : ink(SOFT), { align: 'center' });
        if (back !== null && cv.target) cv.target(gcx - gr, gcy - gr, 2 * gr, Math.min(y, B - 6) + 10 - (gcy - gr), () => { m.ui.warmJump = { stay: true, seen: Steady.now() }; }, 'go|warmstay', 40);
        // one group for each part this car reports
        const x0 = L + gw + 30, ks = ['oil', 'coolant', 'gearbox'].filter((k) => parts[k]), cw = ks.length ? Math.floor((R - x0) / ks.length) : 0, low = B - T0 < 470;
        let partsB = T0;
        ks.forEach((k, i) => {
            const p = parts[k], x = x0 + i * cw, w = Math.min(cw - 30, 420), e = eta[k], lv = p.warm ? 'ok' : 'warm';
            caps(cv, x, T0 + 22, X.WARM_NAME[k], INFO.warmPart);
            const tx = String(Math.round(U.temp(UI.glide('dlwu|' + k, p.c)))), nw = cv.text(tx, x - 2, T0 + 78, 52, ink(), { font: UI.thin(cv, tx, 52), literal: true });
            text(cv, U.tempU, x + nw + 6, T0 + 78, 24, ink(SOFT));
            text(cv, Math.round(p.f * 100) + ' % warm', x + w, T0 + 78, 22, p.warm ? ink() : UI.stateInk('warm'), { align: 'right', font: 'bold' });
            level(cv, x, T0 + 94, w, p.f, p.warm ? null : 'warm');
            text(cv, Math.round(U.temp(W.FROM[k])) + ' ' + U.tempU, x, T0 + 128, 22, ink(SOFT));
            const wa = 'warm at ' + Math.round(U.temp(W.WARM[k])) + ' ' + U.tempU, ww = Math.min(w - 90, cv.textWidth(UI.litText(wa), 22, { font: 'label', literal: true }));
            fit(cv, wa, x + w - ww, T0 + 128, 22, ink(SOFT), w - 90);
            const WL = linesOf(cv, wa, 22, w - 90);
            let yy = T0 + 162 + (WL.lines.length - 1) * WL.pitch;      // (a narrow column: "warm at" takes two lines)
            // the state right under what it is about, with its sign
            UI.stateSign(cv, e === 0 ? 'ok' : isNum(e) ? 'warm' : 'dim', x + 11, yy - 8, 22);
            const EL = linesOf(cv, X.etaWords(e), 22, w - 34, 'bold');
            fit(cv, X.etaWords(e), x + 32, yy, 22, e === 0 ? ink() : isNum(e) ? UI.stateInk('warm') : ink(SOFT), w - 34, { font: 'bold' });
            yy += EL.lines.length * EL.pitch + 4;
            const role = st.by === k ? 'holds the rev limit now' : k === 'coolant' ? 'warms first; the revs follow the oils' : p.warm ? '' : 'the revs follow it too';
            if (role) { const RL = linesOf(cv, role, 22, w); fit(cv, role, x, yy, 22, st.by === k ? UI.stateInk('warm') : ink(SOFT), w); yy += RL.lines.length * RL.pitch; }
            partsB = Math.max(partsB, yy);
            void lv;
        });
        // full revs: when both oils are warm (or the coolant on a car that reports neither oil); then the safe advice
        const by = Math.max(partsB + (low ? 0 : 14), T0 + (low ? 0 : Math.round((B - T0) * 0.5)));
        UI.ambLine(cv, x0, by, R - x0);
        const fw = Math.floor((R - x0) * 0.5) - 20, ax = x0 + fw + 40, aw = R - ax;
        const gates = ['oil', 'gearbox'].filter((k) => parts[k]), gk = gates.length ? gates : ['coolant'].filter((k) => parts[k]);
        const cold = gk.filter((k) => !parts[k].warm), left = cold.map((k) => eta[k]);
        let big, bl;
        if (!st.cold) { big = 'allowed now'; bl = 'ok'; }
        else if (!cold.length || left.some((e) => !isNum(e))) { big = 'not known yet'; bl = 'dim'; }
        else { big = 'in about ' + Math.max.apply(null, left) + ' min'; bl = 'warm'; }
        const sub = !st.cold ? 'Warm: the redline, ' + X.rpmText(st.redline) + ' rpm.'
            : !gk.length ? 'No engine temperature read yet: the cold limit holds until one is.'
            : X.rpmText(st.redline) + ' rpm once ' + gk.map((k) => 'the ' + X.WARM_NAME[k].toLowerCase() + ' is at ' + Math.round(U.temp(W.WARM[k])) + ' ' + U.tempU).join(' and ') + '.';
        caps(cv, x0, by + 34, 'Full revs', INFO.warmEta);
        const fh = UI.statement(cv, x0, by + 46, fw, { level: bl, text: big, sub: sub, size: 30, literal: true });
        if (st.cold && gk.length && by + 46 + fh + 30 <= B) fit(cv, 'A guess from the last two minutes of warming.', x0, by + 46 + fh + 22, 22, ink(0.6), fw);
        const cool = isNum(st.cool) && st.cool > 0;
        caps(cv, ax, by + 34, cool ? 'Before you switch off' : 'While it warms', cool ? INFO.warmCool : INFO.warmAdvice);
        // after hard use: the turbo's cool-down first, our own numbers and not BMW's
        if (cool) UI.statement(cv, ax, by + 46, aw, { level: 'warm', text: 'Let it idle ' + st.cool + ' s', sub: 'or drive gently that long, so the turbo cools. Our numbers, not BMW figures.', size: 30, literal: true });
        else UI.sayList(cv, ax, by + 50, aw, B - by - 52, W.ADVICE.map((s) => ({ level: 'dim', text: UI.litText(s) })), 'dlwu|advice');
    }

    /* ---------- Boost: the pressure now against its target, the wastegate, the last run as curves ---------- */

    function boostPage(cv, m, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, v = m.v, U = units(m), h = m.h1, wg = m.has('wastegate'), last = m.log().last, target = m.boostTarget();
        const pv = (q) => (isNum(q) ? X.fix(U.press(q), U.pressD) : '--'), two = m.has('boost2');
        const gr = Math.min(150, Math.floor((B - T0 - (wg ? 236 : 130)) / 2)), gw = Math.max(330, 2 * gr + 40), gcx = L + gw / 2 - 6, gcy = T0 + 52 + gr;
        caps(cv, L, T0 + 22, two ? 'Boost, bank 1' : 'Boost', INFO.boost);
        const over = isNum(v.boost) && isNum(target) && v.boost > target + 0.1;
        UI.fineGauge(cv, gcx, gcy, gr, { value: isNum(v.boost) ? U.press(v.boost) : null, min: U.press(-1) < 0 ? U.press(-1) : -1, max: U.press(m.boostTop()), decimals: U.pressD, unit: U.pressU,
            target: isNum(target) ? U.press(target) : null, level: over ? 'warm' : null, key: 'dlboost', lit: true });
        // what the number is made of, or the other bank: one line under the arc
        const bsub = isNum(v.banksApart) ? 'bank 2 is ' + X.fix(U.press(Math.abs(v.banksApart)), U.pressD) + ' ' + U.pressU + (v.banksApart < 0 ? ' lower' : ' higher') : two ? 'bank 2 ' + (isNum(v.boost2) ? pv(v.boost2) + ' ' + U.pressU : '--')
            : m.car().turbos === 2 ? 'two turbos, one manifold' : 'manifold minus outside';
        let y = gcy + gr * 0.74 + 26;
        const bw = Math.min(gw - 30, cv.textWidth(UI.litText(bsub), 22, { font: 'label', literal: true }));
        fit(cv, bsub, gcx - bw / 2, y, 22, isNum(v.banksApart) ? UI.stateInk('warm') : ink(SOFT), gw - 30);
        y += 28;
        if (wg) {
            // the wastegate under it: how far open, in a word what that is, then what it says about this car
            const sm = X.wastegateSamples(m), word = M.wastegateState(v.wastegate), w = gw - 20;
            UI.ambLine(cv, L, y, w);
            caps(cv, L, y + 32, 'Wastegate', INFO.wastegate);
            const tx = isNum(v.wastegate) ? String(Math.round(UI.glide('dlwg', v.wastegate))) : '--', nw = cv.text(tx, L - 2, y + 78, 40, ink(), { font: UI.thin(cv, tx, 40), literal: true });
            const ow = text(cv, '% open', L + nw + 6, y + 78, 22, ink(SOFT));
            fit(cv, word, L + nw + ow + 26, y + 78, 22, ink(), w - nw - ow - 30, { font: 'bold' });
            level(cv, L, y + 92, w, isNum(v.wastegate) ? v.wastegate / 100 : 0);
            let yy = y + 92;
            if (m.has('wastegate2')) { level(cv, L, y + 106, w, isNum(v.wastegate2) ? v.wastegate2 / 100 : 0); yy += 14; }
            const mid = m.has('wastegate2') ? 'bank 1, bank 2 ' + (isNum(v.wastegate2) ? Math.round(v.wastegate2) + ' %' : '--') : isNum(v.wgDuty) ? 'actuator ' + Math.round(v.wgDuty) + ' %' : sm.from;
            fit(cv, mid, L, yy + 34, 22, ink(SOFT), w);
        }
        // the values beside it: what the engine gets, the weather, the target and how the last run met it
        const x2 = L + gw + 26, peak = last ? last.boostPeak : null, reach = last ? M.timeToTarget(last.trace, target, 2) : null;
        const groups = [
            { head: 'Manifold pressure', value: pv(v.manifold), unit: U.pressU + ' abs', sub: 'what the engine gets', spark: X.thin(h.manifold.filter(isNum), 40).map(U.press), info: INFO.manifold },
            // (with the weather's own figure and where it is going: the Now page's ambient pressure stands here in the black look)
            { head: 'Outside pressure', value: pv(v.ambient), unit: U.pressU + ' abs', sub: 'weather and altitude', info: INFO.ambient,
                line2: m.has('kPa') && isNum(v.kPa) ? X.fix(U.baro(v.kPa), U.baroD) + ' ' + UI.litText(U.baroU) + ', ' + UI.litText(X.trend(h.kPa, 0.05)) : null },
            { head: 'Target and peak', value: pv(target), unit: U.pressU + ' target', sub: 'peak last run ' + (isNum(peak) ? pv(peak) + ' ' + U.pressU : '--'), info: INFO.targetPeak }];
        const w2 = Math.max(290, Math.min(330, Math.ceil(Math.max.apply(null, groups.map((q) => UI.valueGroupW(cv, q))) + 30)));
        const pitch = Math.max(100, Math.min(132, Math.floor((B - T0 - 66) / groups.length)));
        let gy = T0 + 6;
        groups.forEach((g) => { UI.valueGroup(cv, g, x2, gy, w2, null, 'bst|' + g.head); gy += pitch + (g.line2 && pitch < 126 ? 26 : 0); });
        const ry = gy - (pitch - 98);
        const rw = !last ? 'no run yet' : isNum(reach) ? 'reached target in ' + reach.toFixed(1) + ' s' : 'did not reach the target';
        if (ry + 20 <= B) { if (last) UI.stateSign(cv, isNum(reach) ? 'ok' : 'warm', x2 + 11, ry + 6, 20); fit(cv, rw, x2 + (last ? 30 : 0), ry + 14, 22, !last ? ink(SOFT) : isNum(reach) ? ink() : UI.stateInk('warm'), w2 - 30); }
        // the pressure over the last run, else the last minute; the wastegate on its own scale at the right (0 to 100 %)
        const x3 = x2 + w2 + 20, lastRun = !!(last && last.trace && last.trace.length > 2);
        let series, xl, label;
        if (lastRun) {
            const rl = X.runLabels(last.trace[last.trace.length - 1][0]), col = (n) => X.traceOver(last, n, rl.end);
            series = [{ name: 'boost', ink: 'main', values: col('boost').map(U.press) }, { name: 'manifold (abs)', ink: 'amb', values: col('manifold').map(U.press) }, { name: 'outside (abs)', ink: 'soft', values: col('ambient').map(U.press) }];
            if (two && X.column(last, 'boost2').some(isNum)) series.push({ name: 'boost bank 2', ink: 'warm', values: col('boost2').map(U.press) });
            if (wg && X.column(last, 'wastegate').some(isNum)) series.push({ name: 'wastegate (%)', ink: 'soft', right: true, values: col('wastegate') });
            xl = rl.labels; label = 'Pressure over the last run';
        } else {
            series = [{ name: 'boost', ink: 'main', values: h.boost.map(U.press) }, { name: 'manifold (abs)', ink: 'amb', values: h.manifold.map(U.press) }, { name: 'outside (abs)', ink: 'soft', values: h.ambient.map(U.press) }];
            if (two) series.push({ name: 'boost bank 2', ink: 'warm', values: h.boost2.map(U.press) });
            if (wg) series.push({ name: 'wastegate (%)', ink: 'soft', right: true, values: h.wastegate });
            xl = ['-60 s', '-45 s', '-30 s', '-15 s', 'now']; label = 'Pressure, last minute';
        }
        // two banks: their two boost curves in place of the manifold (its value stands beside)
        if (two) { series = series.filter((q) => q.name !== 'manifold (abs)'); series.forEach((q) => { if (q.name === 'boost') q.name = 'boost bank 1'; }); }
        const withWg = series.some((q) => q.right);
        caps(cv, x3, T0 + 22, withWg ? label + ' and the wastegate' : label, withWg ? INFO.pressureWgChart : INFO.pressureChart);
        const note = withWg ? null : 'boost = manifold minus outside';
        // what the wastegate says about this car, under the curves (longer than its room: it scrolls)
        let foot = note ? 30 : 0;
        if (wg) {
            const sm = X.wastegateSamples(m), story = M.wastegateStory(sm.pairs, sm.target);
            if (story.idle === null && sm.from === 'last run') story.idle = M.wastegateStory(m.h1.boost.map((b, i) => [b, m.h1.wastegate[i]])).idle;
            const stw = M.wastegateWords(story, (b) => X.fix(U.press(b), U.pressD) + ' ' + U.pressU);
            foot += B - T0 >= 470 ? 106 : 76;
            UI.sayList(cv, x3, B - foot + 12, R - x3, foot - 12 - (note ? 30 : 0), [{ level: stw.level === 'warm' ? 'warm' : 'dim', text: UI.litText(stw.text) }], 'dlwg|story');
        }
        UI.fineLines(cv, x3, T0 + 38, R - x3, B - T0 - 40 - foot, { series: series, unit: U.pressU, xLabels: xl, minSpan: U.pressSpan, right: withWg ? { min: 0, max: 100, unit: '%' } : null });
        if (note) fit(cv, note, x3, B - 6, 22, ink(0.6), R - x3);
    }

    /* ---------- Temps: every temperature with its place on its own scale, the last ten minutes as curves ---------- */

    function tempsPage(cv, m, t) {
        if (m.ui.tempsView === 'ba' && m.drives) return beforeAfterPage(cv, m, t);
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, v = m.v, U = units(m), gg = !m.has('gearbox') && isNum(v.gearboxGuess), lw = 500;
        const rows = [['Engine oil', 'oil', v.oil], ['Coolant', 'coolant', v.coolant], ['Gearbox oil', 'gearbox', v.gearbox], ['Intake air', 'intake', v.intake], ['Charge air', 'charge', v.charge], ['Exhaust gas (EGT)', 'egt', v.egt]]
            .map((q) => (gg && q[1] === 'gearbox' ? ['Gearbox oil, not confirmed', 'gearbox', v.gearboxGuess] : q)).filter((q) => m.has(q[1]) || (gg && q[1] === 'gearbox'));
        caps(cv, L, T0 + 22, 'Temperatures', INFO.temps);
        // what the cooling does (target, thermostat, fan): a line of its own at the foot, under a fine line
        const cool = m.has('coolant') ? X.coolingWords(m, U) : null, CL = cool ? linesOf(cv, cool, 22, lw) : null, foot = cool ? 44 + CL.lines.length * CL.pitch : 0;
        const y0 = T0 + 44, pitch = Math.max(48, Math.min(74, Math.floor((B - foot - y0) / Math.max(1, rows.length))));
        rows.forEach((q, i) => {
            const ry = y0 + i * pitch, z = M.ZONES[q[1]], lo = z.cold != null ? z.cold - 50 : 0, zl = gg && q[1] === 'gearbox' ? null : hot(M.zone(q[1], q[2]));
            const tx = isNum(q[2]) ? String(Math.round(U.temp(UI.glide('dltemp|' + q[1], q[2])))) : '--', vw = UI.figureW(cv, tx, U.tempU, 34);
            UI.figure(cv, L + lw - vw, ry + 30, tx, U.tempU, 34, zl ? UI.stateInk(zl) : null);
            if (zl) UI.stateSign(cv, zl, L + lw - vw - 20, ry + 18, 22);
            fit(cv, q[0], L, ry + 28, 22, ink(), lw - vw - (zl ? 48 : 16));
            // (a value whose scale no car has confirmed gets no colour of its own: never a warning)
            // the usual range marked on the track (from warm to where it gets hot), the value's place a white dot on it
            const fr = (c) => Math.max(0, Math.min(1, (c - lo) / (z.max - lo))), a0 = z.cold != null ? fr(z.cold) : 0, a1 = fr(z.hot), f = isNum(q[2]) ? fr(q[2]) : null;
            cv.roundRect(L, ry + 41, lw, 4, 2, ink(0.16));
            cv.roundRect(L + lw * a0, ry + 38, lw * (a1 - a0), 10, 5, ink(0.42));
            if (f != null) {
                if (f > 0) cv.roundRect(L, ry + 41, Math.max(4, lw * f), 4, 2, zl ? UI.stateInk(zl) : UI.levelInk());
                cv.circle(L + lw * f, ry + 43, 7, zl ? UI.stateInk(zl) : ink());
            }
        });
        if (cool) {
            const fy = B - foot + 8;
            cv.fillRect(L, fy, lw, 1, ink(0.16));
            caps(cv, L, fy + 28, 'Cooling');
            fit(cv, cool, L, fy + 56, 22, ink(), lw);
        }
        const cx = L + lw + 44, h10 = m.h10;
        const series = [{ k: 'oil', name: 'oil' }, { k: 'gearbox', name: 'gearbox' }, { k: 'charge', name: 'charge air' }, { k: 'coolant', name: 'coolant' }].filter((q) => m.has(q.k)).slice(0, 3)
            .map((q, i) => ({ name: q.name, ink: ['main', 'amb', 'soft'][i], values: h10[q.k].map(U.temp) }));
        caps(cv, cx, T0 + 22, 'Last 10 minutes', INFO.tempsChart);
        // Before and after (the drives before a marked change against those after): its own view of this page
        if (m.drives) UI.quietAction(cv, R, T0 - 2, 'Before and after', () => { m.ui.tempsView = 'ba'; }, 'p96button|dltempsview');
        UI.fineLines(cv, cx, T0 + 44, R - cx, B - T0 - 46, { series: series, ticks: 5, unit: U.tempU, xLabels: ['-10 min', '-8', '-6', '-4', '-2', 'now'], minSpan: U.tempSpan });
    }

    /* ---------- Runs: the last run's time large with its splits, the session's runs beside it ---------- */

    const VIEWS = [['runs', 'Runs today'], ['brakes', 'Brakes'], ['rolling', 'Rolling']];
    function runsPage(cv, m, t) {
        const lt = m.lights, view = m.ui.runsView === 'brakes' || m.ui.runsView === 'rolling' ? m.ui.runsView : 'runs';
        // the start lights while they run, and the brake and rolling tests, keep their own drawings for now
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, U = units(m), log = m.log(), runs = m.sessionRuns(), run = log.last, now = m.lastT || Steady.now();
        const lw = 500, running = log.state === 'run', len = run ? run.length : m.setting('runLength'), fk = M.finalKey(len);
        // the subject: the time of the last run (or of the one going on now), large
        caps(cv, L, T0 + 22, 'Last run, ' + U.dist(len) + (run && run.rollout ? ', rollout' : ''), INFO.lastRun);
        const time = running ? log.elapsed(now) : run ? run.result[fk] : null, shown = isNum(time) ? (running ? time : UI.glide('dlrunb', time)) : null;
        const tx = isNum(shown) ? shown.toFixed(2) : '--', tw = cv.text(tx, L - 3, T0 + 118, 96, ink(), { font: UI.thin(cv, tx, 96), literal: true });
        text(cv, 's', L + tw + 10, T0 + 118, 30, ink(SOFT));
        // the verdict of a saved run, by the Downhill runs limit
        const vd = run && !running ? M.verdict(run, m.setting('slopeLimit')) : null;
        if (vd) {
            const word = UI.litText(vd.ok ? 'VALID' : 'NOT VALID'), ww = cv.textWidth(word, 22, { font: 'bold', literal: true });
            UI.stateSign(cv, vd.ok ? 'ok' : 'warm', L + lw - ww - 18, T0 + 72, 22);
            text(cv, word, L + lw - ww, T0 + 80, 22, vd.ok ? ink() : UI.stateInk('warm'), { font: 'bold' });
            if (vd.why) fit(cv, vd.why, L + tw + 50, T0 + 112, 22, UI.stateInk('warm'), lw - tw - 50);
        }
        let y = T0 + 152, st;
        if (running) st = { level: 'ok', text: 'RUNNING  ' + Math.round(U.speed(m.v.speed) || 0) + ' ' + U.speedU + ', ' + Math.round(log.live().dist) + ' m' + m.raceWords() };
        else if (run && isNum(run.cf)) st = { level: null, text: 'in standard air (25 °C, 99 kPa): ' + X.secs(M.correctTime(time, run.cf, true)) + ' s, so hot and cold days compare' };
        else if (run && m.has('intake') && m.has('kPa')) st = { level: null, text: 'no air data for this run: not corrected' };
        else st = { level: null, text: 'Stop the car, wait for READY, then go.' };
        const SL = linesOf(cv, st.text, 22, lw - (st.level ? 30 : 0), running ? 'bold' : 'label');
        if (st.level) UI.stateSign(cv, st.level, L + 11, y - 8, 22);
        fit(cv, st.text, L + (st.level ? 30 : 0), y, 22, ink(running ? 1 : SOFT), lw - (st.level ? 30 : 0), { font: running ? 'bold' : 'label' });
        y += SL.lines.length * SL.pitch + 6;
        // the start lights, offered while the car stands READY (with the engine running and a forward gear in)
        if (log.state === 'ready') {
            const why = m.isDemo() ? null : X.SLW(m.v);
            UI.quietAction(cv, L + lw, T0 - 2, why ? 'Lights: ' + why : 'Start lights', why ? null : () => lt.arm(Steady.now(), m.setting('lightsKind')), 'dllights', !why);
        }
        // the splits: name and value, a fine line between, scrolling when there are more than the room holds
        const rows = running ? M.splitsFor(len, log.win, { mph: U.mph }).filter((s) => isNum(log.live().result[s.key])).map((s) => [s.label, X.secs(log.live().result[s.key]) + ' s'])
            : X.splitRows(run, U, null, run && m.meter ? m.meter().as(run) : null);
        UI.ambLine(cv, L, y, lw);
        // under the splits: the speed over the last run, the session's best run quiet behind it
        const limit = m.setting('slopeLimit'), best = M.bestRun(runs, len, true, limit), curve = view === 'runs' && lt.phase === 'off' && run && run.trace && run.trace.length > 2 && B - y >= 300;
        // (the curve takes the page's whole foot; the splits and the table share the room over it)
        const ch = curve ? Math.max(170, Math.min(230, Math.round((B - T0) * 0.4))) : 0, cy0 = B - ch;
        const sh = curve ? Math.max(84, cy0 - 14 - (y + 8)) : B - y - 8;
        if (curve) {
            const other = best && best !== run && best.trace && best.trace.length > 2 ? best : null, endS = Math.max(run.trace[run.trace.length - 1][0], other ? other.trace[other.trace.length - 1][0] : 0), rl = X.runLabels(endS);
            const series = [{ name: 'last run', ink: 'main', values: X.traceOver(run, 'v', rl.end).map(U.speed) }];
            if (other) series.push({ name: 'best', ink: 'soft', values: X.traceOver(other, 'v', rl.end).map(U.speed) });
            UI.fineLines(cv, L, cy0, R - L, ch - 2, { series: series, unit: U.speedU, xLabels: rl.labels, minSpan: 20, ticks: 3 });
        }
        // (a value too long for its line takes a second one, and its row is that much higher)
        const RHs = rows.map((q) => 40 + (linesOf(cv, q[1], 22, lw * 0.62, 'bold').lines.length - 1) * 28), tot = RHs.reduce((a, q) => a + q, 0);
        const sc = UI.scroller(cv, 'dlruns|splits', L - 6, y + 8, lw + 12, sh, tot);
        sc.begin();
        let ry = y + 8 - sc.off;
        rows.forEach((q, i) => {
            const rh = RHs[i], y1 = ry;
            ry += rh;
            if (!sc.shows(y1, rh)) return;
            const vw = cv.textWidth(UI.litText(q[1]), 22, { font: 'bold', literal: true });
            fit(cv, q[1], L + lw - Math.min(vw, lw * 0.62), y1 + 28, 22, ink(), lw * 0.62, { font: 'bold' });
            fit(cv, q[0], L, y1 + 28, 22, ink(SOFT), lw - Math.min(vw, lw * 0.62) - 14);
            if (i < rows.length - 1) cv.fillRect(L, y1 + rh - 1, lw, 1, ink(0.12));
        });
        sc.end();
        // the right lane: the runs of this session (or the brake and rolling tests, by the chooser)
        const x = L + lw + 50, w = R - x;
        const rh = (curve ? cy0 - 14 : B) - T0 - 54;
        // the start lights take the lane while they run (their own drawing, with its buttons)
        if (lt.phase !== 'off') { X.DR.lightsCard(UI.bigType(cv), m, x, T0 - 10, w, (curve ? cy0 - 14 : B) - T0 + 10, { info: INFO.startLights }); return; }
        viewChooser(cv, m, view, false, x);
        if (view === 'brakes') {
            // the brake tests as a QR code to take along, and back
            const code = m.ui.brakesQr && m.brakes().stops.length > 0;
            if (m.brakes().stops.length) UI.quietAction(cv, R, T0 - 2, code ? 'Back' : 'QR code', () => { m.ui.brakesQr = !code; }, 'dlbrqr');
            if (code) X.MP.qrCard(UI.bigType(cv), x, T0 + 40, w, (curve ? cy0 - 14 : B) - T0 - 40, X.brakesText(m), { info: INFO.resultQr, label: 'Brakes, QR code', wordsY: 40 });
            else brakesLane(cv, m, x, T0 + 54, w, rh);
        } else if (view === 'rolling') rollingLane(cv, m, x, T0 + 54, w, rh);
        else runsTable(cv, m, x, T0 + 54, w, rh, runs, U);
    }
    /** Which list the right lane shows: Runs today, Brakes or Rolling (one calm chooser in place of a button that went round). */
    function viewChooser(cv, m, view, overOld, x) {
        const r = room(), name = VIEWS.filter((q) => q[0] === view)[0][1];
        if (overOld) return;                                             // (the old drawings keep their own button)
        UI.chooseField(cv, x, r.T0 - 2, name, () => UI.choose('Show', VIEWS, view, (q) => { m.ui.runsView = q === 'runs' ? null : q; }), 'dlrunsview');
        UI.infoIcon(cv, x + cv.textWidth(UI.litText(name), 22, { font: 'label', literal: true }) + 62 + 24, r.T0 + 20);
        UI.infoTarget(cv, x + cv.textWidth(UI.litText(name), 22, { font: 'label', literal: true }) + 62 + 2, r.T0 - 2, 44, 44, INFO.runsToday);
    }
    /** The session's runs as open rows: #, the time, in standard air, the trap speed, the air; best, downhill and heat soak said in words. */
    function runsTable(cv, m, x, y, w, h, runs, U, o) {
        const ab = !!(o && o.pickAB), endX = x + w - (ab ? 116 : 0), ui = m.ui;
        if (!runs.length) { fit(cv, 'No runs in this session yet. Stop, wait for READY, go.', x, y + 40, 22, ink(SOFT), w); return; }
        const len = runs[runs.length - 1].length, limit = m.setting('slopeLimit'), best = M.bestRun(runs, len, true, limit);
        const hasCorr = m.has('intake') && m.has('kPa'), hasAir = m.has('intake') || m.has('charge');
        // each column as wide as its name or its widest cell (a longer language has longer names)
        const heads = [['#', 0, true, 26], [U.dist(len), 1, true, 96], ['std. air', 2, hasCorr, 96], ['trap', 3, true, 74], ['air', 4, hasAir, 0]], cols = [];
        let hx = x;
        heads.forEach((c) => { cols.push(hx); if (c[2]) hx += Math.max(c[3], Math.ceil(cv.textWidth(UI.capsText(UI.litText(c[0])), 17, { font: 'label', spacing: 1.5, literal: true }))) + 26; });
        heads.forEach((c) => { if (c[2]) cv.text(UI.capsText(UI.litText(c[0])), cols[c[1]], y + 17, 17, ink(SOFT), { font: 'label', spacing: 1.5, literal: true }); });
        // what the columns mean and how the time starts, under the rows (they scroll together)
        const air = m.has('intake') && m.has('charge') ? 'Air: intake after the filter / charge air before the throttle. ' : '';
        const foot = (runs.some((q) => isNum(q.cf)) ? 'Std. air: the time this run would take in standard air (25 °C, 99 kPa, SAE J1349): warm air costs power, so runs on hot and cold days compare fairly. ' : '') + air + (m.setting('rollout') === true ? 'Times start after the first 30 cm (rollout).' : 'Times start when the car moves.');
        const FL = linesOf(cv, foot, 22, w - 8), list = runs.slice().reverse(), RH = 52, total = list.length * RH + 20 + FL.lines.length * FL.pitch + 8;
        const sc = UI.scroller(cv, 'dlruns|table', x - 6, y + 28, w + 12, h - 28, total);
        sc.begin();
        list.forEach((q, i) => {
            const ry = y + 28 + i * RH - sc.off, fk = M.finalKey(q.length), raw = q.result[fk], isBest = q === best;
            if (!sc.shows(ry, RH)) return;
            if (isBest) cv.roundRect(x - 6, ry + 4, 4, RH - 12, 2, UI.amb(1, true));
            text(cv, String(runs.length - i), cols[0] + (isBest ? 4 : 0), ry + 34, 22, ink(SOFT));
            text(cv, X.secs(raw) + ' s', cols[1], ry + 34, 24, ink(), { font: isBest ? 'bold' : 'label' });
            if (hasCorr) text(cv, isNum(q.cf) ? X.secs(M.correctTime(raw, q.cf, true)) + ' s' : '--', cols[2], ry + 34, 22, ink());
            text(cv, X.fix(U.speed(q.trap && q.trap[fk]), 1), cols[3], ry + 34, 22, ink());
            const at = hasAir ? [m.has('intake') ? q.intake : undefined, m.has('charge') ? q.charge : undefined].filter((z) => z !== undefined).map((z) => X.fix(U.temp(z), 0) + ' ' + U.tempU).join(' / ') : '';
            const aw = hasAir ? text(cv, at, cols[4], ry + 34, 22, ink()) : 0;
            // best, downhill, heat soak: a word with its sign at the row's end (a tap on heat soak says what it is)
            const steep = M.tooSteep(q, limit), soak = !isBest && !steep && M.heatSoaked(q), word = steep ? 'downhill' : soak ? 'heat soak' : isBest ? 'best' : null;
            if (word) {
                const wl = steep || soak ? 'warm' : 'ok', ww = cv.textWidth(UI.litText(word), 22, { font: 'label', literal: true }), roomW = endX - (cols[4] + aw + 16) - 30;
                if (ww <= roomW) text(cv, word, endX - ww, ry + 34, 22, wl === 'ok' ? ink() : UI.stateInk('warm'));
                UI.stateSign(cv, wl, endX - (ww <= roomW ? ww + 18 : 12), ry + 26, 22);
                if (soak && cv.target) cv.target(endX - 150, ry + 2, 150, RH - 4, () => UI.openInfo(INFO.heatSoak), 'dlsoak|' + q.at, 18);
            }
            if (ab) {
                // A (the white line of the curves) and B (the ambient one): a ring, filled when this run is it
                [['A', 'cmpA', 'cmpB', ink()], ['B', 'cmpB', 'cmpA', UI.ambPale()]].forEach((k, n) => {
                    const bx = x + w - 76 + n * 52, on = ui[k[1]] === q.at;
                    if (on) cv.circle(bx, ry + 26, 20, k[3]); else cv.arc(bx, ry + 26, 18.5, 20, 0, 360, k[3]);
                    cv.text(k[0], bx, ry + 34, 22, on ? (UI.look.day ? '#ffffff' : '#000000') : k[3], { font: 'bold', align: 'center', literal: true });
                    if (cv.target) cv.target(bx - 26, ry, 52, RH, () => { ui[k[1]] = on ? null : q.at; if (!on && ui[k[2]] === q.at) ui[k[2]] = null; }, 'dlab|' + k[0] + '|' + q.at, 22);
                });
            }
            if (o && o.onPick && cv.target) cv.target(x - 6, ry, w - (ab ? 110 : 0), RH, () => o.onPick(q), 'dlrow|' + q.at, 12);
            cv.fillRect(x, ry + RH - 1, w, 1, ink(0.12));
        });
        const fy = y + 28 + list.length * RH + 20 - sc.off;
        if (sc.shows(fy - 20, FL.lines.length * FL.pitch + 28)) fit(cv, foot, x, fy + 14, 22, ink(0.6), w - 8);
        sc.end();
    }

    /* ---------- Tyres: the car from above on its light, each tyre's pressure beside its wheel, cold to hot, the note ---------- */

    function tyresPage(cv, m) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, U = units(m), ty = m.v.tyres || { p: {}, t: {} }, p = ty.p || {}, tt = ty.t || {}, target = m.setting('tyreTarget');
        const lw = 540, cx = L + lw / 2, cy = T0 + (B - T0) / 2 + 12, ck = Math.min(1.5, (B - T0 - 70) / 310);
        caps(cv, L, T0 + 22, 'Tyres now', INFO.tyresNow);
        UI.floorPool(cv, cx, cy + 10, 250 * ck, 190 * ck, UI.amb(0.85), 0.5);
        const WH = [['FL', -1, -1], ['FR', 1, -1], ['RL', -1, 1], ['RR', 1, 1]], cols = {};
        // the state colour and sign only for the tyre the page's own note names (all four a little under the target
        // is not four warnings); the others white, each with its target
        const note = M.tyreNote(p, U.pressU === 'bar' ? null : (d) => U.press(d).toFixed(1) + ' ' + U.pressU), flat = (k) => isNum(p[k]) && p[k] < 1.6;
        const lvOf = (k) => (flat(k) ? 'bad' : note.odd === k ? 'warm' : null);
        WH.forEach((w) => { const lv = lvOf(w[0]); cols[w[0]] = !isNum(p[w[0]]) ? UI.C.dim : lv ? UI.stateInk(lv) : UI.ambPale(); });
        UI.carWithTyres(cv, cx, cy, ck, cols);
        const tg = 'target ' + X.fix(U.press(target), U.pressD) + ' ' + U.pressU;
        WH.forEach((w) => {
            const k = w[0], wy = cy + w[2] * 92 * ck, tx = cx + w[1] * 104 * ck, al = w[1] < 0 ? 'right' : 'left', lv = lvOf(k);
            const pv = isNum(p[k]) ? UI.glide('dlty|' + k, U.press(p[k])) : null, vt = isNum(pv) ? pv.toFixed(U.pressD) : '--', c = lv ? UI.stateInk(lv) : ink();
            const uw = cv.textWidth(' ' + U.pressU, 22, { font: 'label', literal: true }), vw = cv.textWidth(vt, 40, { font: UI.thin(cv, vt, 40), literal: true }), sg = lv ? 30 : 0, x0 = al === 'right' ? tx - vw - uw : tx + sg;
            if (lv) UI.stateSign(cv, lv, x0 - 18, wy - 10, 24);
            cv.text(vt, x0, wy + 4, 40, c, { font: UI.thin(cv, vt, 40), literal: true });
            cv.text(' ' + U.pressU, x0 + vw, wy + 4, 22, ink(SOFT), { font: 'label', literal: true });
            cv.text((m.has('tyreTemp') ? (isNum(tt[k]) ? Math.round(U.temp(tt[k])) + ' ' + U.tempU : '--') + '  ' : '') + k, tx, wy + 32, 22, ink(SOFT), { align: al, font: 'label', literal: true });
            text(cv, tg, tx, wy + 58, 22, ink(SOFT), { align: al });
        });
        // cold to hot this session: where each tyre started and where it is now
        const x2 = L + lw + 40, w2 = R - x2, cold = m.cold || {}, pitch = Math.max(44, Math.min(58, Math.floor((B - T0 - 250) / 4)));
        caps(cv, x2, T0 + 22, 'Cold to hot, this session', INFO.coldHot);
        M.WHEELS.forEach((k, i) => {
            const ry = T0 + 66 + i * pitch, vt = isNum(cold[k]) && isNum(p[k]) ? X.fix(U.press(cold[k]), U.pressD) + ' > ' + X.fix(U.press(p[k]), U.pressD) : '--';
            fit(cv, M.WHEEL_NAME[k], x2, ry + 8, 22, ink(), 170);
            const vw = cv.text(vt, R, ry + 8, 24, ink(), { font: UI.thin(cv, vt, 24), align: 'right', literal: true }) || cv.textWidth(vt, 24, { font: UI.thin(cv, vt, 24), literal: true });
            const bx = x2 + 180, bw = R - 150 - bx, f = isNum(p[k]) ? Math.max(0, Math.min(1, (p[k] - 1) / 2)) : null, f0 = isNum(cold[k]) ? Math.max(0, Math.min(1, (cold[k] - 1) / 2)) : null, lv2 = lvOf(k), tc = lv2 ? UI.stateInk(lv2) : ink();
            cv.roundRect(bx, ry - 2, bw, 4, 2, ink(0.16));
            if (f != null) {
                if (f0 != null && f > f0) cv.roundRect(bx + bw * f0, ry - 4, Math.max(4, bw * (f - f0)), 8, 4, UI.withAlpha(tc, 0.55));
                cv.circle(bx + bw * f, ry, 7, tc);
            }
        });
        const ny = T0 + 66 + 4 * pitch - 6;
        UI.ambLine(cv, x2, ny, w2);
        caps(cv, x2, ny + 36, 'Note', INFO.tyreNote);
        const h = UI.statement(cv, x2, ny + 52, w2, { level: note.odd ? 'warm' : note.odd === null && /Waiting/.test(note.text) ? 'dim' : 'ok', text: note.text, size: 26 });
        const tl = 'Target from your Settings: ' + X.fix(U.press(target), U.pressD) + ' ' + U.pressU + ' hot. The car sends ' + (m.has('tyreTemp') ? 'pressure and temperature' : 'the pressure') + ' from its tyre sensors (TPMS), about once a minute.';
        const LN = linesOf(cv, tl, 22, w2);
        if (ny + 52 + h + 10 + LN.lines.length * LN.pitch <= B + 4) fit(cv, tl, x2, ny + 52 + h + 30, 22, ink(SOFT), w2);
        else { const sc = UI.scroller(cv, 'dltyres|note', x2 - 6, ny + 52 + h + 6, w2 + 12, B - (ny + 52 + h + 6), LN.lines.length * LN.pitch + 10); sc.begin(); fit(cv, tl, x2, ny + 52 + h + 30 - sc.off, 22, ink(SOFT), w2); sc.end(); }
    }

    /* ---------- Steering: the wheel as the driver holds it, in light; the turn against the steering, the sideways g ---------- */

    const RAD = Math.PI / 180;
    function steeringPage(cv, m, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, lw = 540;
        const s = m.steerNow || { wheel: null, road: null, ratio: 15.5, learned: false, ready: false, turn: null, asked: null, how: null, g: null };
        const pk = m.steerPeak || { left: 0, right: 0, turn: 0 };
        caps(cv, L, T0 + 22, 'Steering wheel', INFO.steerWheel);
        // the wheel, turned as the driver has it (+ left: counter-clockwise on the screen), standing in the ambient light
        const ratio = 'ratio 1:' + s.ratio.toFixed(1) + (s.learned ? ', learned on this car' : ', usual for a BMW until learned in gentle corners'), RL = linesOf(cv, ratio, 22, lw);
        const foot = RL.lines.length * RL.pitch + 8, rr = Math.max(60, Math.min(150, (B - T0 - 150 - foot) / 2)), cx = L + lw / 2, cy = T0 + 118 + rr;
        const a = isNum(s.wheel) ? UI.glide('dlstw', s.wheel) : 0, on = isNum(s.wheel), ring = on ? ink() : ink(0.45);
        UI.floorPool(cv, cx, cy + rr * 0.9, rr * 1.7, rr * 0.4, UI.amb(0.9), 0.6);
        const rot = (deg, q) => ({ x: cx + q * Math.sin((-a + deg) * RAD), y: cy - q * Math.cos((-a + deg) * RAD) });
        cv.arc(cx, cy, rr - 9, rr + 9, 0, 360, UI.amb(0.16));
        cv.arc(cx, cy, rr - 4, rr + 4, 0, 360, ring);
        [90, 270, 180].forEach((d) => { const p = rot(d, rr - 4), q = rot(d, 20); cv.line(q.x, q.y, p.x, p.y, 6, ring); });
        cv.circle(cx, cy, 22, ring);
        const top = rot(0, rr); cv.circle(top.x, top.y, 13, UI.amb(0.3)); cv.circle(top.x, top.y, 8, UI.amb(1, true));      // the top of the wheel
        const wt = on ? Math.abs(Math.round(s.wheel)) + '°' : '--';
        cv.text(wt, L - 2, T0 + 100, 72, ink(), { font: UI.thin(cv, wt, 72), literal: true });
        fit(cv, !on ? 'the car sends no steering angle' : Math.abs(s.wheel) < 2 ? 'straight' : (s.wheel > 0 ? 'left' : 'right'), L, T0 + 132, 22, ink(SOFT), lw * 0.42);
        const rt = isNum(s.road) ? Math.abs(s.road).toFixed(1) + '°' : '--';
        cv.text(rt, L + lw, T0 + 100, 44, ink(), { font: UI.thin(cv, rt, 44), align: 'right', literal: true });
        text(cv, 'front wheels', L + lw, T0 + 132, 22, ink(SOFT), { align: 'right' });
        // the EPS's own pinion angle as a second source (T745), only while it gives one; not confirmed on a car of ours
        const ep = !m.isDemo() && m.eps ? m.eps.view() : null;
        if (ep && isNum(ep.deg)) fit(cv, 'EPS pinion ' + Math.abs(ep.deg).toFixed(0) + '°, not confirmed', L, T0 + 160, 22, ink(SOFT), lw * 0.6);
        fit(cv, ratio, L, B - foot + 26, 22, ink(SOFT), lw);
        // right: how fast the car turns against what the steering asks for, then the sideways g and this start's peaks
        const x = L + lw + 50, w = R - x, both = isNum(s.asked) && isNum(s.turn);
        UI.valueGroup(cv, { head: 'Turn rate', value: isNum(s.turn) ? Math.abs(s.turn).toFixed(1) : '--', unit: '°/s', info: INFO.steerTurn,
            sub: both ? 'the steering asks ' + Math.abs(s.asked).toFixed(1) + ' °/s' : s.ready ? 'drive to see it' : 'learning the car in a few gentle corners' }, x, T0 + 6, w, null, 'st|turn');
        let y = T0 + 118;
        // the verdict only once there is one
        if (s.how) y += UI.statement(cv, x, y, w, { level: s.how === 'understeer' ? 'warm' : s.how === 'oversteer' ? 'bad' : 'ok', size: 26,
            text: s.how === 'understeer' ? 'Understeer: turns less than steered' : s.how === 'oversteer' ? 'Oversteer: turns more than steered' : 'Turns as steered' }) + 8;
        UI.ambLine(cv, x, y + 6, w);
        const side = isNum(s.g) && Math.abs(s.g) >= 0.02 ? (s.g > 0 ? 'to the left' : 'to the right') : null;
        UI.valueGroup(cv, { head: 'Sideways g', value: isNum(s.g) ? Math.abs(s.g).toFixed(2) : '--', unit: 'g', sub: side, info: INFO.steerG }, x, y + 24, w, null, 'st|g');
        const hi = 'Highest this start: left ' + pk.left.toFixed(2) + ' g, right ' + pk.right.toFixed(2) + ' g, turn ' + pk.turn.toFixed(0) + ' °/s', HL = linesOf(cv, hi, 22, w);
        fit(cv, hi, x, Math.max(y + 24 + 126, B - HL.lines.length * HL.pitch + 18), 22, ink(SOFT), w);
    }

    /* ---------- Incline: the car on its slope from the side and from behind, each with its angle; the zero under them ---------- */

    function inclinePage(cv, m, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, v = X.inclineNow(m, t), hw = Math.round((R - L - 40) / 2), col = v.old ? ink(0.5) : ink();
        const msg = m.ui.incMsg || (v.demo ? 'Demo: a car on a hump and a camber.' : 'From the airbag unit\'s sensor while this page is open; nothing over ' + X.IN.MAX_KMH + ' km/h. Not checked on a car of ours yet.');
        const bh = 64, ch = B - T0 - bh;
        [['Pitch', 'side', v.pitch, INFO.inclinePitch], ['Roll', 'rear', v.roll, INFO.inclineRoll]].forEach((c, i) => {
            const x = L + i * (hw + 40), ok = isNum(c[2]);
            caps(cv, x, T0 + 22, c[0], c[3]);
            const k = c[1] === 'rear' ? Math.min(2.4, (hw - 60) / 250, (ch - 170) / 84) : Math.min(1.7, (hw - 60) / 360, (ch - 170) / 112);
            const ccx = x + hw * (c[1] === 'rear' ? 0.56 : 0.54), gy = T0 + ch - 34;
            UI.floorPool(cv, ccx, gy + 4, hw * 0.46, 34, UI.amb(0.9), 0.6);
            X.ART.tiltCar(cv, ccx, gy, k, ok ? c[2] : 0, c[1]);
            const vt = ok ? (c[2] > 0 ? '+' : '') + c[2].toFixed(1) + '°' : '--';
            cv.text(vt, x - 2, T0 + 100, 72, col, { font: UI.thin(cv, vt, 72), literal: true });
            const word = !ok ? (m.isDemo() ? '' : v.why || 'reading') : Math.abs(c[2]) < 0.5 ? 'level'
                : c[1] === 'side' ? (c[2] > 0 ? 'nose up, ' : 'nose down, ') + Math.abs(X.IN.grade(c[2])).toFixed(0) + ' %'
                : c[2] > 0 ? 'right side down' : 'left side down';
            fit(cv, word + (v.old ? ' (old)' : ''), x, T0 + 132, 22, ink(SOFT), hw - 20);
        });
        // below: the zero and where the angles come from
        UI.ambLine(cv, L, B - bh, R - L);
        let rx = R;
        if (v.zero) rx -= UI.quietAction(cv, rx, B - 50, 'Clear zero', () => { m.incline.clearZero(); m.ui.incMsg = 'Zero cleared'; }, 'dlincclear') + 12;
        const off = !!v.demo || v.pitch === null;
        rx -= UI.quietAction(cv, rx, B - 50, 'Zero here', off ? null : () => { const q = m.incline ? m.incline.zero() : 'Not on this car'; m.ui.incMsg = q || 'Zero set: this ground reads 0 now'; }, 'dlinczero', !off) + 16;
        fit(cv, msg, L, B - 22, 22, ink(SOFT), rx - L);
    }

    /* ---------- xDrive: the drivetrain lit on the car from above, each wheel's speed, the state, the axles, the units ---------- */

    function xdrivePage(cv, m, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, U = units(m), v = m.v, x0 = X.xdNow(m), on = x0.state === 'normal', off = x0.state === 'off';
        // the car's wheel speeds, or the brake unit's own when the car sends none (T449)
        const fromDsc = !v.wheels && !!x0.wheels, wh = v.wheels || x0.wheels || null, ax = X.XV.axles(wh, v.speed), weak = x0.weak || [], braking = x0.braking || [];
        const lw = 560, cx = L + lw / 2;
        caps(cv, L, T0 + 22, 'Drivetrain', INFO.xdriveTrain);
        // the caption: the most important part first, a part that does not fit is left off
        const rs = m.isDemo() ? (on ? 62 : 100) : isNum(v.rearShare) ? v.rearShare : null, fnm = rs === null && isNum(x0.front) ? x0.front : null;
        const cap = [wh ? U.speedU + ', each wheel' + (fromDsc ? ' from the brake unit' : '') : 'wheel speeds come once the car drives'];
        if (braking.length) cap.push('red: the car brakes it by itself');
        if (rs !== null) cap.push('% of the torque to each axle, as the car says');
        else if (fnm !== null) cap.push('torque to the front axle, as the transfer case says');
        const capT = cap.map((q) => UI.litText(q)).join('; '), CL = UI.fitLines(cv, capT, 22, { font: 'label', literal: true }, lw), capH = CL.lines.length * CL.pitch + 6;
        const k = Math.min(1.3, (B - T0 - 70 - capH) / 320), cy = T0 + 40 + (B - T0 - 40 - capH) / 2 + 6;
        UI.floorPool(cv, cx, cy + 10, 230 * k, 180 * k, UI.amb(0.85), 0.45);
        UI.carTop(cv, cx, cy, k);
        const fy = cy - 98 * k, ry = cy + 96 * k, tc = cy - 10 * k, half = 66 * k, pulse = 0.65 + 0.35 * Math.sin(t * 4);
        const live = UI.amb(pulse, true), dim = ink(0.3), front = on ? live : off ? UI.stateInk('bad') : dim;
        // the rear: prop shaft from the transfer case, the rear axle; the front through the transfer case while xDrive is normal
        cv.line(cx, tc, cx, ry, 8 * k, live); cv.line(cx - half, ry, cx + half, ry, 8 * k, live);
        cv.line(cx, tc, cx, fy, 7 * k, front); cv.line(cx - half, fy, cx + half, fy, 7 * k, front);
        cv.roundRect(cx - 16 * k, tc - 12 * k, 32 * k, 24 * k, 6 * k, on ? UI.amb(1, true) : off ? UI.stateInk('bad') : dim);
        M.WHEELS.forEach((w, i) => {
            const left = i % 2 === 0, wy = i < 2 ? fy : ry, tx = left ? cx - half - 40 * k : cx + half + 40 * k, al = left ? 'right' : 'left';
            const ws = wh && isNum(wh[w]) ? Math.round(UI.glide('dlxdw|' + w, U.speed(wh[w]))) : null, brk = braking.indexOf(w) >= 0, wk = weak.indexOf(w) >= 0, vt = ws === null ? '--' : String(ws);
            // a weak sensor (the brake unit's quality 10 to 50 %) is drawn dim; the car braking this wheel by itself in red
            cv.text(vt, tx, wy + 8, 40, brk ? UI.stateInk('bad') : wk ? ink(0.5) : ink(), { font: UI.thin(cv, vt, 40), align: al, literal: true });
            text(cv, brk ? w + ' braked' : wk ? w + ' weak' : w, tx, wy + 36, 22, brk ? UI.stateInk('bad') : ink(SOFT), { align: al });
        });
        // the car's own torque split (T121), only when the car sends it valid: the share at each axle
        // (these stand on the car's picture: a quiet plate of the page's own ground under each, so they read on the paint)
        const mid = (s2, y, c) => {
            const tw = cv.textWidth(UI.litText(s2), 24, { font: 'bold', literal: true });
            cv.roundRect(cx - tw / 2 - 12, y - 25, tw + 24, 34, 17, UI.withAlpha(UI.look.day ? [255, 255, 255] : [6, 9, 16], UI.look.day ? 0.88 : 0.78));
            text(cv, s2, cx, y, 24, c || ink(), { font: 'bold', align: 'center' });
        };
        if (rs !== null) { mid(Math.round(100 - rs) + ' %', fy - 16 * k); mid(Math.round(rs) + ' %', ry + 34 * k); }
        // no split from the car: the transfer case's front axle torque (T318), in Nm only; an open clutch sends it all to the rear
        if (fnm !== null) {
            mid(x0.frontOpen ? 'clutch open' : U.torqueText(fnm) + ' ' + U.torqueU, fy - 16 * k, x0.frontOpen ? ink(SOFT) : ink());
            if (x0.frontOpen) mid('all to the rear', ry + 34 * k);
            else {
                const car = m.car ? m.car() : null, est = X.XVM.splitEstimate(fnm, v.torque, v.gearGuessed ? null : v.gear, !!(car && car.hybrid), v.speed);
                if (est !== null) mid('about ' + est + ' % rear, est.', ry + 34 * k, ink(SOFT));
            }
        }
        CL.lines.forEach((ln, i) => cv.text(ln, L, B - capH + 24 + i * CL.pitch, 22, ink(SOFT), { font: 'label', literal: true }));
        // right: xDrive's state as the DSC says it, the mode as the car sends it
        const x = L + lw + 50, w = R - x;
        caps(cv, x, T0 + 22, 'State of xDrive', INFO.xdriveState);
        const awd = m.isDemo() ? { mode: '4WD', derated: false } : v.awd || null;
        if (awd) text(cv, (awd.mode || 'xDrive') + (awd.derated ? ' derated' : ''), R, T0 + 24, 22, awd.derated ? UI.stateInk('bad') : ink(), { font: 'bold', align: 'right' });
        let y = T0 + 40;
        y += UI.statement(cv, x, y, w, { level: on ? 'ok' : off ? 'bad' : 'dim', text: on ? 'Normal' : off ? 'Off' : '--', size: 40, sub: on ? 'all four wheels can be driven' : off ? 'rear-wheel drive until it is back' : 'asking the DSC' }) + 14;
        UI.ambLine(cv, x, y, w);
        caps(cv, x, y + 36, 'Front and rear axle', INFO.xdriveAxles);
        y += 70;
        if (ax) {
            const d = U.speed(ax.diff), dd = Math.abs(d) < 0.5 ? 'the same' : (d > 0 ? '+' : '') + d.toFixed(1) + ' ' + U.speedU;
            fit(cv, 'Front ' + Math.round(U.speed(ax.front)) + ' ' + U.speedU + ', rear ' + Math.round(U.speed(ax.rear)) + ' ' + U.speedU, x, y, 24, ink(), w); y += 30;
            fit(cv, 'Front minus rear: ' + dd, x, y, 22, ink(SOFT), w); y += 20;
        } else { const t1 = 'Shown while the car drives over ' + Math.round(U.speed(10)) + ' ' + U.speedU + '.', TL = linesOf(cv, t1, 22, w); fit(cv, t1, x, y, 22, ink(SOFT), w); y += (TL.lines.length - 1) * TL.pitch + 20; }
        // the units found, and the xDrive off switch
        UI.ambLine(cv, x, y, w);
        caps(cv, x, y + 36, 'Units', INFO.xdriveUnits);
        const dv = x0.dsc && X.XD.VARIANTS[x0.dsc];
        const lines = [['Transfer case: ' + (x0.vtg || '--'), 1], ['DSC: ' + (x0.dsc ? (dv ? dv.name + ' (' + x0.dsc + ')' : x0.dsc) : '--'), 1], ['xDrive off by a held key: ' + (m.setting(X.XD.SETTING) === true ? 'On' : 'Off') + ' (Settings)', SOFT]];
        const top = y + 46, sc = UI.scroller(cv, 'dlxd|units', x - 6, top, w + 12, B - top, lines.length * 30 + 8);
        sc.begin();
        lines.forEach((q, i) => { const ly = top + 24 + i * 30 - sc.off; if (sc.shows(ly - 24, 30)) fit(cv, q[0], x, ly, 22, ink(q[1]), w); });
        sc.end();
    }

    /* ---------- parts for the pages that are lists: a lane of rows that scrolls as one ---------- */


    /* ---------- Dyno: the sheet of the last pull wide, what the engine does now and the peaks beside it ---------- */

    /** A curve over rpm put on n even steps from lo to hi (rpm), empty where the pull has no value. */
    function evenly(rpm, vals, lo, hi, n) {
        const out = [];
        for (let i = 0; i < n; i++) {
            const r = lo + (hi - lo) * i / (n - 1);
            if (r < rpm[0] - 1e-6 || r > rpm[rpm.length - 1] + 1e-6) { out.push(null); continue; }
            let k = 0;
            while (k < rpm.length - 2 && rpm[k + 1] < r) k++;
            const a = rpm[k], b = rpm[k + 1], u = b > a ? Math.max(0, Math.min(1, (r - a) / (b - a))) : 0;
            out.push(vals[k] + (vals[k + 1] - vals[k]) * u);
        }
        return out;
    }
    function dynoPage(cv, m, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, U = units(m), pull = m.shownPull(), now = m.date();
        const eng = X.sheet(pull), mo = m.motionSheet ? m.motionSheet(pull) : null, hasMo = !!(mo && !mo.why && eng);
        const useMo = hasMo && m.ui.dynoSrc === 'motion', sh = useMo ? mo : eng;
        const rw = Math.min(560, Math.round((R - L) * 0.4)), lw = R - L - rw - 50, x = L + lw + 50;
        const tq = (nm) => U.torque(nm), tqU = U.torqueU, pw = (h) => U.powerOfHp(h), pwU = U.powerU;
        let baseNote = '', gp = '', gt = '';
        if (!sh) {
            caps(cv, L, T0 + 22, 'Dyno sheet', INFO.dyno);
            fit(cv, 'No pull yet. In 2nd or 3rd gear, from about 2 000 rpm, go full throttle up to the shift point. Only on a closed road or strip.', L, T0 + 84, 22, ink(SOFT), lw);
        } else {
            // a pinned baseline pull: quiet behind, worked out the same way (engine unit or motion)
            const base = m.dynoBase ? m.dynoBase() : null, isBase = !!(base && base.at === pull.at);
            const bs = base && !isBase ? (useMo ? m.motionSheet(base) : X.sheet(base)) : null, bsh = bs && !bs.why && bs.rpm.length > 1 ? bs : null;
            const lo = Math.floor(Math.min(sh.rpm[0], bsh ? bsh.rpm[0] : Infinity) / 1000), hi = Math.ceil(Math.max(sh.rpm[sh.rpm.length - 1], bsh ? bsh.rpm[bsh.rpm.length - 1] : -Infinity) / 1000), N = 90;
            const label = (useMo ? 'From the motion: ' : 'Dyno sheet: ') + (pull.at > now - 2 * 3600 * 1000 ? 'pull' : 'last pull') + ' in ' + X.ORD(pull.gear) + ' gear, ' + X.dayName(pull.at, now).replace('Today', 'today') + ' ' + X.clock(pull.at);
            const when = base ? X.dayName(base.at, now).replace('Today', 'today') + ' ' + X.clock(base.at) : '';
            const gain = (d) => (Math.round(d) === 0 ? ' (same)' : ' (' + (d > 0 ? '+' : '') + Math.round(d) + ')');
            if (bsh) { gp = gain(pw(sh.peakPower.v) - pw(bsh.peakPower.v)); gt = gain(tq(sh.peakTorque.v) - tq(bsh.peakTorque.v)); }
            baseNote = isBase ? 'This pull is the baseline: the next ones are drawn over it, their gain at the peaks in brackets.'
                : bsh ? 'Faint: the baseline, ' + X.ORD(base.gear) + ' gear ' + when + '. In brackets: the gain at the peaks.'
                    : base ? 'The baseline of ' + when + ' cannot be drawn on this sheet.' : '';
            const cw = caps(cv, L, T0 + 22, label, INFO.dyno);
            // pin this pull as the baseline, or unpin it: beside the name where it clears it, else at the sheet's foot
            const bl = isBase ? 'Unpin baseline' : 'Pin as baseline', aw = Math.ceil(cv.textWidth(UI.litText(bl), 22, { font: 'label', literal: true })) + 44, beside = cw + 70 + aw < lw;
            const note = baseNote || 'How: 2nd or 3rd gear, from about 2 000 rpm, full throttle to the shift point, only on a closed road.';
            const NL = linesOf(cv, note, 22, lw - (beside ? 0 : aw + 20)), nh = Math.max(beside ? 0 : 50, NL.lines.length * NL.pitch) + 8;
            if (m.togglePin) UI.quietAction(cv, L + lw, beside ? T0 - 6 : B - 46, bl, () => m.togglePin(pull), 'dlpin');
            fit(cv, note, L, B - nh + 28, 22, ink(SOFT), lw - (beside ? 0 : aw + 20));
            const tops = sh.torque.map(tq).concat(bsh ? bsh.torque.map(tq) : []), tmax = Math.ceil(Math.max.apply(null, tops) / 100) * 100;
            // each curve named by its peak and the revs it came at, the gain against the baseline in brackets
            const series = [{ name: Math.round(pw(sh.peakPower.v)) + ' ' + pwU + ' @ ' + X.rpmText(sh.peakPower.rpm) + gp, ink: 'main', values: evenly(sh.rpm, sh.power.map(pw), lo * 1000, hi * 1000, N) },
                { name: U.torqueText(sh.peakTorque.v) + ' ' + tqU + ' @ ' + X.rpmText(sh.peakTorque.rpm) + gt, right: true, values: evenly(sh.rpm, sh.torque.map(tq), lo * 1000, hi * 1000, N) }];
            if (bsh) {
                series.push({ name: 'baseline', ink: 'soft', values: evenly(bsh.rpm, bsh.power.map(pw), lo * 1000, hi * 1000, N) });
                series.push({ name: 'baseline', right: true, faint: true, values: evenly(bsh.rpm, bsh.torque.map(tq), lo * 1000, hi * 1000, N) });
            }
            const xl = [];
            for (let k = lo; k <= hi; k++) xl.push(String(k));
            UI.fineLines(cv, L, T0 + 40, lw, B - nh - T0 - 44, { series: series, unit: pwU, min: 0, right: { min: 0, max: tmax, unit: tqU }, xLabels: xl, ticks: 5 });
            // what the numbers under the sheet count, on the line of the two units (a row lower when the names took two)
            let nx = 0, two = false;
            series.forEach((q) => { const iw = 34 + cv.textWidth(UI.litText(q.name), 22, { font: 'label', literal: true }) + 26; if (nx > 0 && nx + iw - 26 > lw) { two = true; nx = 0; } nx += iw; });
            text(cv, 'x 1 000 rpm', L + lw / 2, T0 + 88 + (two ? 30 : 0), 22, ink(SOFT), { align: 'center' });
        }
        // what the engine does now (gear, rpm, torque, power in both units), then the peaks of the pull with their rpm
        const v = m.v || {}, liveTq = isNum(v.torque) ? v.torque : null, liveRpm = isNum(v.rpm) ? v.rpm : null;
        const liveHp = liveTq != null && liveRpm != null ? Math.max(0, X.hpOf(liveTq, liveRpm)) : null;
        caps(cv, x, T0 + 22, 'Now', INFO.dyno);
        const cols = rw >= 472 ? 4 : 2, cw = Math.floor(rw / cols);
        const now4 = [[v.gearGuessed ? 'Gear, est.' : 'Gear', isNum(v.gear) && v.gear > 0 ? v.gear : null, ''], ['rpm', liveRpm != null ? Math.round(liveRpm) : null, ''],
            ['Torque', liveTq != null ? U.torqueText(liveTq) : null, tqU], ['Power', liveHp != null ? Math.round(pw(liveHp)) : null, pwU]];
        now4.forEach((q, i) => {
            const cx = x + (i % cols) * cw, cy = T0 + 34 + Math.floor(i / cols) * 104;
            fit(cv, q[0], cx, cy + 28, 22, ink(SOFT), cw - 10);
            UI.figure(cv, cx, cy + 68, q[1] == null ? '--' : String(q[1]), q[1] == null ? '' : q[2], 34);
            if (i === 3 && liveHp != null) fit(cv, U.otherPower(liveHp), cx, cy + 96, 22, ink(SOFT), cw - 6);
        });
        let y = T0 + 34 + Math.ceil(4 / cols) * 104 + 14;
        UI.ambLine(cv, x, y, rw);
        const corr = sh && sh.corrected ? 'corrected, ' : '';
        // with a curve from the motion: a tap switches the sheet between the two; where they part, the engine's figure is off
        const flip = hasMo ? () => { m.ui.dynoSrc = useMo ? 'engine' : 'motion'; } : null;
        const off = hasMo ? Math.round((mo.peakPower.v / eng.peakPower.v - 1) * 100) : null;
        const powSub = !sh ? 'at the engine, estimated'
            : useMo ? Math.round(pw(mo.peakWheel.v)) + ' ' + pwU + ' at the wheels, ' + (off === 0 ? 'as the engine unit' : Math.abs(off) + ' % ' + (off > 0 ? 'over' : 'under') + ' it') + ', tap: engine unit'
                : U.otherPower(sh.peakPower.v) + ' at ' + X.rpmText(sh.peakPower.rpm) + ' rpm, ' + corr + (hasMo ? 'motion ' + Math.round(pw(mo.peakPower.v)) + ' ' + pwU + ', tap' : 'est.');
        const peaks = [{ head: useMo ? 'Peak power, motion' : 'Peak power', value: sh ? String(Math.round(pw(sh.peakPower.v))) : '--', unit: pwU, sub: powSub, info: INFO.peakPower, size: 44 },
            { head: 'Peak torque', value: sh ? U.torqueText(sh.peakTorque.v) : '--', unit: tqU, sub: sh ? U.otherTorque(sh.peakTorque.v) + ' at ' + X.rpmText(sh.peakTorque.rpm) + ' rpm' : 'from the engine unit', info: INFO.peakTorque, size: 44 }];
        // (the two peaks scroll where the room is low)
        const PH = peaks.map((g) => 30 + 44 + 14 + linesOf(cv, g.sub, 22, rw - 8).lines.length * 28 + 18);
        lane(cv, 'dldyno|peaks', x, y + 2, rw, B - y - 2, peaks.map((g, i) => ({ h: PH[i] + (i ? 0 : 8), draw: (yy) => { UI.bigValue(cv, g, x, yy + (i ? 6 : 14), rw, 0, flip, 'dldyno|' + i); } })));
    }

    /* ---------- Shifts: the upshifts as one table, kickdown, oil bands and the pull per gear in a lane beside it ---------- */

    const sec2 = (s) => s.toFixed(2) + ' s';
    function shiftsPage(cv, m, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, D = m.shifts(), U = units(m), lw = Math.round((R - L) * 0.54), x = L + lw + 50, w = R - x;
        caps(cv, L, T0 + 22, 'Upshifts under load', INFO.shifts);
        const c1 = Math.round(lw * 0.36), c2 = Math.round(lw * 0.58), c3 = Math.round(lw * 0.82), slow = (a) => (a > 0.3 ? 'warm' : null);
        cells(cv, [{ t: 'Change', at: 0, c: ink(SOFT) }, { t: 'Count', at: c1, right: true, c: ink(SOFT) }, { t: 'Average', at: c2, right: true, c: ink(SOFT) }, { t: 'Best 10 %', at: c3, right: true, c: ink(SOFT) }, { t: 'Last', at: lw, right: true, c: ink(SOFT) }], L, T0 + 30);
        lane(cv, 'dlshift|up', L, T0 + 74, lw, B - T0 - 74, D.ups.map((q) => ({ h: 50, draw: (y) => {
            cells(cv, [{ t: q.ch, at: 0, font: 'bold' }, { t: q.n ? String(q.n) : '--', at: c1, right: true, c: ink(SOFT) },
                q.avg != null ? { t: sec2(q.avg), at: c2, right: true, font: 'bold', c: slow(q.avg) ? UI.stateInk('warm') : ink() } : { t: 'not seen yet', at: c2, right: true, c: ink(0.55), w: c2 - c1 - 16 },
                { t: q.best != null ? sec2(q.best) : '--', at: c3, right: true }, { t: q.last != null ? sec2(q.last) : '--', at: lw, right: true, c: ink(SOFT) }], L, y);
            // how long against half a second, the row's own fine level
            level(cv, L, y + 40, lw, q.avg != null ? Math.min(1, q.avg / 0.5) : 0, q.avg != null ? slow(q.avg) : null);
        } })));
        // the lane beside it: kickdown by mode, the shift time by gearbox oil, where each gear pulls
        const parts = [PT.head(cv, x, 'Kickdown', INFO.kickdown)];
        if (!D.kick.some((q) => q.n || q.held)) parts.push(PT.text(cv, x, w, 'No kickdown yet. With the oil warm, press the pedal fully from a steady speed.'));
        else {
            const k1 = Math.round(w * 0.56), k2 = Math.round(w * 0.76);
            parts.push(PT.cells(cv, x, w, [{ t: 'Mode', at: 0, c: ink(SOFT) }, { t: 'Average', at: k1, right: true, c: ink(SOFT) }, { t: 'Best', at: k2, right: true, c: ink(SOFT) }, { t: 'Held', at: w, right: true, c: ink(SOFT) }], false));
            D.kick.forEach((q) => { const any = q.n || q.held; parts.push(PT.cells(cv, x, w, [{ t: q.mode, at: 0, font: 'bold', c: ink(any ? 1 : 0.55), w: k1 - 110 }, { t: q.avg != null ? sec2(q.avg) : '--', at: k1, right: true },
                { t: q.best != null ? sec2(q.best) : '--', at: k2, right: true }, { t: any ? q.held + ' of ' + (q.n + q.held) : '--', at: w, right: true, c: ink(SOFT) }])); });
        }
        const deg = (c) => Math.round(U.temp(c)) + ' ' + U.tempU, band = ['under ' + deg(40), deg(40) + ' to ' + deg(70), deg(70) + ' to ' + deg(100), 'over ' + deg(100)];
        parts.push(PT.gap(14), PT.head(cv, x, 'By gearbox oil', INFO.oilBands));
        D.oil.forEach((q, i) => parts.push({ h: 50, draw: (y) => pair(cv, band[i] || q.band, q.avg != null ? sec2(q.avg) : '--', x, y, w, { nc: ink(q.n ? SOFT : 0.55), vc: q.avg != null && slow(q.avg) ? UI.stateInk('warm') : ink(), frac: q.avg != null ? Math.min(1, q.avg / 0.5) : 0, lv: q.avg != null ? slow(q.avg) : null }) }));
        if (D.gearbox != null) parts.push(PT.text(cv, x, w, 'Now ' + deg(D.gearbox)));
        // where each gear pulls: a row per gear, the rev range across, brighter where it pulled more
        const rows = D.pull.length, colsN = D.pull[0].length, chh = 26, gx = x + 34, gw = w - 40, cw = gw / colsN;
        let max = 0;
        D.pull.forEach((q) => q.forEach((g) => { if (g != null && g > max) max = g; }));
        parts.push(PT.gap(14), PT.head(cv, x, 'Pull per gear', INFO.pullGrid), { h: rows * chh + 40, draw: (y) => {
            D.pull.forEach((q, gi) => {
                text(cv, String(gi + 1), x, y + gi * chh + 22, 22, ink(SOFT));
                q.forEach((g, ci) => cv.roundRect(gx + ci * cw + 1, y + gi * chh + 3, cw - 2, chh - 6, 3, g == null || !(max > 0) ? ink(0.1) : UI.amb(0.25 + 0.75 * g / max)));
            });
            ['2', '3', '4', '5', '6'].forEach((k, i) => text(cv, k, gx + (i * 4) * cw, y + rows * chh + 28, 22, ink(SOFT), { align: 'center' }));
        } }, PT.text(cv, x, w, 'x 1 000 rpm, a row per gear'));
        lane(cv, 'dlshift|more', x, T0 - 12, w, B - T0 + 12, parts);
    }

    /* ---------- Correction: the airs and the pressure large, the factor, the airs over the last run ---------- */

    function correctionPage(cv, m, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, v = m.v, U = units(m), h = m.h1;
        const gapOut = isNum(v.intake) && isNum(v.outside) ? v.intake - v.outside : null, gapCh = isNum(v.charge) && isNum(v.outside) ? v.charge - v.outside : null;
        const vs = (g) => (isNum(g) ? ', ' + X.signed(U.dtemp(g), 0) + ' vs outside' : '');
        const cards = [
            ['outside', { label: 'Outside air', value: U.temp(v.outside), decimals: 0, unit: U.tempU, sub: 'mirror sensor, reference', history: h.outside.map(U.temp), minSpan: U.tempSpan, info: INFO.outside }],
            ['intake', { label: 'Intake air', value: U.temp(v.intake), decimals: 0, unit: U.tempU, sub: 'after filter' + vs(gapOut), history: h.intake.map(U.temp), minSpan: U.tempSpan, info: INFO.intake }],
            ['charge', { label: 'Charge air', value: U.temp(v.charge), decimals: 0, unit: U.tempU, sub: 'before throttle' + vs(gapCh), history: h.charge.map(U.temp), minSpan: U.tempSpan, info: INFO.charge }],
            ['kPa', { label: 'Ambient pressure', value: U.baro(v.kPa), decimals: U.baroD, unit: U.baroU, sub: 'from the engine unit', history: h.kPa.map(U.baro), minSpan: U.baroSpan, info: INFO.ambient }],
        ].filter((c) => m.has(c[0])).map(X.oldMark(m));
        const corr = m.has('intake') && m.has('kPa'), n = cards.length + (corr ? 1 : 0), cw = Math.floor((R - L) / Math.max(1, n)), th = Math.max(190, Math.min(250, Math.round((B - T0) * 0.44)));
        cards.forEach((g, i) => UI.bigValue(cv, Object.assign(asValue(g), { size: 44 }), L + i * cw, T0 + 6, cw - 26, th - 16, null, 'dlcorr|' + i));
        if (corr) {
            // the correction factor now
            const x = L + cards.length * cw, cf = M.sae(v.intake, v.kPa), da = M.densityAltitude(v.intake, v.kPa), f = isNum(cf) ? UI.glide('dlcf', cf) : null, odd = isNum(cf) && Math.abs(cf - 1) > 0.003;
            const dw = isNum(da) ? 'density alt. ' + (U.imp ? Math.round(da * 3.28084) + ' ft' : Math.round(da) + ' m') : 'density alt. --', DL = linesOf(cv, dw, 22, R - x - 8);
            UI.bigValue(cv, { head: 'Correction', value: isNum(f) ? 'x ' + f.toFixed(3) : '--', unit: '', info: INFO.correction, size: 44, sub: 'SAE J1349' }, x, T0 + 6, R - x, 0);
            fit(cv, dw, x, T0 + 6 + 30 + 36 + 34 + 30, 22, ink(SOFT), R - x - 8);
            const wy = T0 + 6 + 30 + 36 + 34 + 30 + DL.lines.length * DL.pitch + 2;
            if (odd) UI.stateSign(cv, 'warm', x + 11, wy - 8, 20);
            fit(cv, M.airWords(cf), x + (odd ? 30 : 0), wy, 22, odd ? UI.stateInk('warm') : ink(), R - x - (odd ? 30 : 0));
        }
        // the airs over the last run (else the last minute): the gaps between them are the heat the engine bay and the intercooler add
        const last = m.log().last, lastRun = !!(last && last.trace && last.trace.length > 2), cy = T0 + th + 6;
        let series, xl;
        if (lastRun) {
            const rl = X.runLabels(last.trace[last.trace.length - 1][0]);
            series = [['before throttle', 'charge', 'main'], ['after filter', 'intake', 'amb'], ['outside', 'outside', 'soft']].map((q) => ({ name: q[0], k: q[1], ink: q[2], values: X.traceOver(last, q[1], rl.end).map(U.temp) }));
            xl = rl.labels;
        } else {
            series = [['before throttle', 'charge', 'main'], ['after filter', 'intake', 'amb'], ['outside', 'outside', 'soft']].map((q) => ({ name: q[0], k: q[1], ink: q[2], values: h[q[1]].map(U.temp) }));
            xl = ['-60 s', '-45 s', '-30 s', '-15 s', 'now'];
        }
        series = series.filter((q) => m.has(q.k));
        cv.fillRect(L, cy, R - L, 1, ink(0.14));
        const tw = caps(cv, L, cy + 34, last ? 'Air temperatures over the last run' : 'Air temperatures, last minute', INFO.airChart);
        if (series.length > 1) fit(cv, 'gaps: engine bay heat and intercooler heat soak', L + tw + 70, cy + 36, 22, ink(SOFT), R - L - tw - 70);
        UI.fineLines(cv, L, cy + 44, R - L, B - cy - 46, { series: series, unit: U.tempU, xLabels: xl, minSpan: U.tempSpan, ticks: 3 });
    }

    /* ---------- Runs, its other views: the brake tests and the rolling times as lanes, the start lights ---------- */

    /** The hard stops in a row as bars, newest right: the shortest white, the newest in the ambient light or its state's colour, and the word for them. */
    function fadeBlock(cv, x, y, w, h, f, o) {
        const title = 'Hard stops in a row from ' + o.speed(f.from), TL = linesOf(cv, title, 22, w, 'bold');
        fit(cv, title, x, y + 24, 22, ink(), w, { font: 'bold' });
        const wd = f.word ? X.MP.FADE_WORDS[f.word] : null, foot = wd ? (f.pct >= 0.5 ? '+' + f.pct.toFixed(0) + ' %. ' : '') + wd[0] : 'Fade needs ' + X.MP.FADE_MIN + ' hard stops in a row.';
        const FL = linesOf(cv, foot, 22, w, wd ? 'bold' : 'label'), top = y + TL.lines.length * TL.pitch + 36, base = y + h - FL.lines.length * FL.pitch - 12, room = Math.max(20, base - top);
        const n = f.dists.length, most = Math.max.apply(null, f.dists), low = Math.min.apply(null, f.dists), pitch = Math.min(100, w / Math.max(4, n)), bar = Math.min(62, pitch - 12), best = f.dists.indexOf(low);
        f.dists.forEach((d, i) => {
            const bx = x + i * pitch, bh = Math.max(6, d / most * room);
            cv.roundRect(bx, base - bh, bar, bh, 6, i === n - 1 ? (f.word === 'fading' ? UI.stateInk('bad') : f.word === 'warm' ? UI.stateInk('warm') : UI.amb()) : i === best ? ink() : ink(0.3));
            fit(cv, o.dist(d), bx + bar / 2, base - bh - 8, 22, ink(), pitch + 20, { align: 'center' });
        });
        fit(cv, foot, x, base + 30, 22, wd ? (wd[1] === 'ok' ? ink() : UI.stateInk(wd[1])) : ink(SOFT), w, { font: wd ? 'bold' : 'label' });
    }
    function brakesLane(cv, m, x, y, w, h) {
        const U = units(m), b = m.brakes(), st = X.BR.starts(U.mph), now = m.date(), parts = [];
        const kmh = (s) => Math.round(U.speed(s)) + ' ' + U.speedU, dist = (d) => (U.mph ? (d * 3.28084).toFixed(0) + ' ft' : d.toFixed(1) + ' m');
        const last = b.stops[b.stops.length - 1] || null, f = b.fade(), lw = f && w >= 560 ? Math.round(w * 0.5) : w, top = [];
        if (last) {
            // the last stop: its time large, how far, the hardest braking and the highest brake pressure beside it
            const more = [isNum(last.peakG) ? last.peakG.toFixed(2) + ' g' : null, isNum(last.peakBar) ? Math.round(U.press(last.peakBar)) + ' ' + U.pressU : null].filter(Boolean).join(', ');
            top.push({ h: 84, draw: (yy) => {
                const fw = UI.figureW(cv, X.secs(last.time), 's', 56);
                UI.figure(cv, x, yy + 62, X.secs(last.time), 's', 56);
                text(cv, dist(last.dist), x + fw + 30, yy + (more ? 36 : 60), 22, ink(), { font: 'bold' });
                if (more) fit(cv, more, x + fw + 30, yy + 66, 22, ink(SOFT), lw - fw - 34);
            } });
            top.push(PT.text(cv, x, lw, 'Last stop: ' + kmh(last.from) + ' to 0, ' + X.dayName(last.at, now) + ' ' + X.clock(last.at)));
            if (isNum(last.grade)) top.push(PT.text(cv, x, lw, M.slopeWords(last.grade) + (isNum(last.flatTime) ? ': on a flat road ' + X.secs(last.flatTime) + ' s, ' + dist(last.flatDist) : ''), Math.abs(last.grade) >= 0.003 ? UI.stateInk('warm') : ink(SOFT)));
        } else top.push(PT.text(cv, x, lw, 'No stop yet. From ' + kmh(st[0]) + ' or more, brake to a standstill: Datalog times it by itself.'));
        // the row of stops for fade stands beside the last stop (under it where the lane is narrow), the lists under both
        const th = top.reduce((a, q) => a + q.h, 0), fh = Math.max(214, th);
        if (f && lw < w) parts.push({ h: Math.max(th, fh) + 6, draw: (yy) => { let y1 = yy; top.forEach((q) => { q.draw(y1); y1 += q.h; }); fadeBlock(cv, x + lw + 30, yy, w - lw - 30, fh, f, { dist: dist, speed: kmh }); } });
        else { top.forEach((q) => parts.push(q)); if (f) parts.push(PT.gap(8), { h: fh, draw: (yy) => fadeBlock(cv, x, yy, Math.min(w, 560), fh, f, { dist: dist, speed: kmh }) }); }
        parts.push(PT.gap(8), PT.head(cv, x, 'Best'));
        st.forEach((s) => { const bs = b.best(s, m.setting('slopeLimit')); parts.push(PT.pair(cv, x, w, kmh(s) + ' to 0', bs ? X.secs(bs.time) + ' s, ' + dist(bs.dist) : '--')); });
        parts.push(PT.gap(8), PT.head(cv, x, 'Earlier stops'));
        const before = b.stops.slice(-6, -1).reverse();
        before.forEach((s) => parts.push(PT.pair(cv, x, w, kmh(s.from) + ' to 0, ' + X.clock(s.at), X.secs(s.time) + ' s, ' + dist(s.dist))));
        if (!before.length) parts.push(PT.text(cv, x, w, '--'));
        // the row of stops for fade
        const warn = PT.text(cv, x, w, 'Only on closed roads or a strip. Never in traffic.', UI.stateInk('warm'));
        warn.draw(y + h - warn.h);                                       // (always in sight, under the lane)
        lane(cv, 'dlruns|brakes', x, y, w, h - warn.h - 4, parts);
    }
    function rollingLane(cv, m, x, y, w, h) {
        const U = units(m), rl = m.rolls(), ws = X.RL.windows(U.mph), now = m.date(), parts = [];
        const span = (s) => Math.round(U.speed(s.from)) + ' to ' + Math.round(U.speed(s.to)) + ' ' + U.speedU;
        const last = rl.times[rl.times.length - 1] || null;
        if (last) {
            parts.push({ h: 84, draw: (yy) => {
                const fw = UI.figureW(cv, X.secs(last.time), 's', 56);
                UI.figure(cv, x, yy + 62, X.secs(last.time), 's', 56);
                fit(cv, span(last), x + fw + 30, yy + 60, 22, ink(), w - fw - 34, { font: 'bold' });
            } });
            parts.push(PT.text(cv, x, w, 'Last pull: ' + X.dayName(last.at, now) + ' ' + X.clock(last.at) + (last.pedal ? '' : ', pedal not read')));
            if (isNum(last.grade)) parts.push(PT.text(cv, x, w, M.slopeWords(last.grade) + (isNum(last.flatTime) ? ': on a flat road ' + X.secs(last.flatTime) + ' s' : ''), Math.abs(last.grade) >= 0.003 ? UI.stateInk('warm') : ink(SOFT)));
        } else parts.push(PT.text(cv, x, w, 'No pull yet. Accelerate through ' + span({ from: ws[0][0], to: ws[0][1] }) + ' or ' + span({ from: ws[1][0], to: ws[1][1] }) + ': Datalog times it by itself.'));
        parts.push(PT.gap(8));
        ws.forEach((wd) => { const bs = rl.best(wd[0], wd[1], m.setting('slopeLimit')); parts.push(PT.pair(cv, x, w, 'Best ' + span({ from: wd[0], to: wd[1] }), bs ? X.secs(bs.time) + ' s' : '--')); });
        rl.times.slice(-5, -1).reverse().forEach((s) => parts.push(PT.pair(cv, x, w, span(s) + ', ' + X.clock(s.at), X.secs(s.time) + ' s', { vc: ink(SOFT) })));
        const warn = PT.text(cv, x, w, 'Only on closed roads or a strip. Never in traffic.', UI.stateInk('warm'), 'bold');
        warn.draw(y + h - warn.h);
        lane(cv, 'dlruns|rolling', x, y, w, h - warn.h - 4, parts);
    }

    /* ---------- Temps, Before and after: the drives before a marked change against those after ---------- */

    function beforeAfterPage(cv, m, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, U = units(m), d = m.drives(), now = m.date(), c = d.compare(), W = R - L, at = m.lastT || Steady.now();
        caps(cv, L, T0 + 22, 'Before and after', INFO.beforeAfter);
        const bw = UI.quietAction(cv, R, T0 - 6, 'Back', () => { m.ui.tempsView = null; }, 'p96button|dltempsview');
        UI.quietAction(cv, R - bw - 12, T0 - 6, 'Mark a change', () => d.press(at), 'p96button|dlbamark');
        const armed = d.armed(at), say = armed ? 'Tap again within 5 s to mark' : c.mark !== null ? 'Change marked ' + X.dayName(c.mark, now) + ' ' + X.clock(c.mark) + ': ' + c.before + ' drives before, ' + c.after + ' after'
            : 'Fit a part, a map or new oil, then mark the change before you drive off.';
        const SL2 = linesOf(cv, say, 22, W, armed ? 'bold' : 'label');
        fit(cv, say, L, T0 + 72, 22, armed ? UI.stateInk('warm') : ink(SOFT), W, { font: armed ? 'bold' : 'label' });
        let y = T0 + 72 + (SL2.lines.length - 1) * SL2.pitch + 22;
        if (!c.rows) {
            const h1 = UI.statement(cv, L, y + 6, W, { level: null, text: c.reason + '.', size: 30, literal: true });
            fit(cv, 'Drives of 3 minutes or more count. The drives before the mark set what is normal for your car.', L, y + 6 + h1 + 30, 22, ink(SOFT), W);
            return;
        }
        const temp = (q) => Math.round(U.temp(q)) + ' ' + U.tempU, dtemp = (q) => '+/- ' + Math.max(1, Math.round(U.dtemp(q))) + ' ' + U.tempU;
        const press = (q) => X.fix(U.press(q), U.pressD) + ' ' + U.pressU, dpress = (q) => '+/- ' + X.fix(U.press(q), U.pressD) + ' ' + U.pressU;
        const rows = c.rows.map((q) => {
            if (q.traffic) return { r: q, res: q.changed ? 'Changed' : 'Same' };
            const isT = q.key !== 'boost';
            return { r: q, bef: isT ? temp(q.before) : press(q.before), aft: isT ? temp(q.after) : press(q.after), spr: isT ? dtemp(q.spread) : dpress(q.spread), res: q.changed ? 'Changed' : 'Within normal spread' };
        });
        // each column as wide as its widest cell or its name
        const G = W > 1100 ? 50 : 22, wd = (k, head, font) => rows.reduce((a, q) => (q[k] ? Math.max(a, cv.textWidth(UI.litText(q[k]), 22, { font: font, literal: true })) : a), cv.textWidth(UI.litText(head), 22, { font: 'label', literal: true }));
        const resR = W, sprR = resR - wd('res', 'Result', 'bold') - G, aftR = sprR - wd('spr', 'Normal spread', 'label') - G, befR = aftR - wd('aft', 'After', 'bold') - G, mW = befR - wd('bef', 'Before', 'bold') - G;
        cells(cv, [{ t: 'Metric', at: 0, c: ink(SOFT), w: mW }, { t: 'Before', at: befR, right: true, c: ink(SOFT) }, { t: 'After', at: aftR, right: true, c: ink(SOFT) }, { t: 'Normal spread', at: sprR, right: true, c: ink(SOFT) }, { t: 'Result', at: resR, right: true, c: ink(SOFT) }], L, y);
        lane(cv, 'dltemps|ba', L, y + 44, W, B - y - 44, rows.map((q) => PT.cells(cv, L, W, q.r.traffic
            ? [{ t: q.r.label, at: 0, c: ink(SOFT), w: mW }, { t: 'not compared', at: sprR, right: true, c: ink(0.55) }, { t: q.res, at: resR, right: true, font: 'bold', c: q.r.changed ? UI.stateInk('warm') : ink(SOFT) }]
            : [{ t: q.r.label, at: 0, c: ink(SOFT), w: mW }, { t: q.bef, at: befR, right: true, font: 'bold' }, { t: q.aft, at: aftR, right: true, font: 'bold' }, { t: q.spr, at: sprR, right: true, c: ink(SOFT) },
                { t: q.res, at: resR, right: true, font: 'bold', c: q.r.changed ? UI.stateInk('warm') : ink() }])));
    }

    /* ---------- Log: the sessions as a list, the runs of the one chosen, a run opened, two runs compared ---------- */

    function logPage(cv, m, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, U = units(m), log = m.log(), ses = M.sessions(log.runs), ui = m.ui, now = m.date();
        if (ui.logCompare) { comparePage(cv, m, t); return; }                // the whole page, with Back to the log
        if (ui.logSession >= ses.length) ui.logSession = 0;
        const opened = ui.logRun != null ? m.runAt(ui.logRun) : null;
        if (opened) { runDetail(cv, m, opened, ses[ui.logSession]); return; }   // a run opened takes the whole page
        const lw = Math.min(520, Math.round((R - L) * 0.4)), x = L + lw + 50, w = R - x, s = ses[ui.logSession];
        caps(cv, L, T0 + 22, 'Sessions', INFO.logSessions);
        if (!ses.length) fit(cv, 'No runs saved yet.', L, T0 + 84, 22, ink(SOFT), lw);
        lane(cv, 'dllog|ses', L, T0 + 40, lw, B - T0 - 40, ses.map((q, i) => {
            const len = q.runs[q.runs.length - 1].length, best = M.bestRun(q.runs, len, true, m.setting('slopeLimit')), fk = M.finalKey(len);
            const sub = q.runs.length + (q.runs.length === 1 ? ' run, ' : ' runs, ') + U.dist(len) + ', air ' + X.fix(U.temp(q.runs[0].intake), 0) + ' ' + U.tempU + ', ' + X.fix(U.baro(q.runs[0].kPa), U.baroD) + ' ' + U.baroU;
            const SL = linesOf(cv, sub, 22, lw - 12), h = 48 + SL.lines.length * SL.pitch + 10;
            return { h: h, draw: (y) => {
                const sel = i === ui.logSession, bt = best ? X.secs(best.result[fk]) + ' s' : '--', bw = cv.textWidth(UI.litText(bt), 24, { font: 'bold', literal: true });
                if (sel) chosen(cv, L, y, h);
                text(cv, bt, L + lw - bw, y + 34, 24, ink(), { font: 'bold' });
                fit(cv, X.dayName(q.start, now) + ', ' + X.clock(q.start), L + 8, y + 34, 22, ink(), lw - bw - 26, { font: 'bold' });
                fit(cv, sub, L + 8, y + 64, 22, ink(SOFT), lw - 12);
                cv.fillRect(L, y + h - 1, lw, 1, ink(0.12));
                if (cv.target) cv.target(L - 6, y, lw + 12, h, () => { ui.logSession = i; ui.logRun = null; }, 'dlses|' + i, 12);
            } };
        }));
        // right: the runs of the session; a tap opens one, A and B pick two to compare
        caps(cv, x, T0 + 22, s ? 'Runs, ' + X.dayName(s.start, now) + ' ' + X.clock(s.start) : 'Runs', INFO.logRuns);
        if (!s) return;
        const pair = m.comparePair(), can = pair[0] && pair[1] && pair[0] !== pair[1];
        const aw = UI.quietAction(cv, R, B - 48, 'Compare A and B', can ? () => { ui.logCompare = true; } : null, 'p96button|dlcmp', !!can);
        const hint = 'Tap a run to open it, A and B to compare two' + (ui.cmpA == null && ui.cmpB == null ? ' (else the best and the last)' : '') + '.', HL = linesOf(cv, hint, 22, w - aw - 24), fh = Math.max(52, HL.lines.length * HL.pitch + 6);
        fit(cv, hint, x, B - fh + 24, 22, ink(0.6), w - aw - 24);
        runsTable(cv, m, x, T0 + 54, w, B - fh - 10 - T0 - 54, s.runs, U, { pickAB: true, onPick: (q) => { ui.logRun = q.at; } });
    }
    /** A saved run opened: its time, verdict and splits at the left; its curves, the splits from the trace, the GPS meter or its code beside them. */
    function runDetail(cv, m, run, s) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, U = units(m), ui = m.ui, idx = s ? s.runs.indexOf(run) + 1 : 0, lw = Math.min(500, Math.round((R - L) * 0.4)), fk = M.finalKey(run.length);
        caps(cv, L, T0 + 22, 'Run ' + (idx || '') + ', ' + X.dayName(run.at, m.date()) + ' ' + X.clock(run.at), INFO.lastRun);
        const time = run.result[fk], tx = isNum(time) ? time.toFixed(2) : '--', tw = cv.text(tx, L - 3, T0 + 118, 96, ink(), { font: UI.thin(cv, tx, 96), literal: true });
        text(cv, 's', L + tw + 10, T0 + 118, 30, ink(SOFT));
        const vd = M.verdict(run, m.setting('slopeLimit'));
        if (vd) {
            const word = UI.litText(vd.ok ? 'VALID' : 'NOT VALID'), ww = cv.textWidth(word, 22, { font: 'bold', literal: true });
            UI.stateSign(cv, vd.ok ? 'ok' : 'warm', L + lw - ww - 18, T0 + 72, 22);
            text(cv, word, L + lw - ww, T0 + 80, 22, vd.ok ? ink() : UI.stateInk('warm'), { font: 'bold' });
            if (vd.why) fit(cv, vd.why, L + tw + 50, T0 + 112, 22, UI.stateInk('warm'), lw - tw - 50);
        }
        let y = T0 + 152;
        const st = isNum(run.cf) ? 'in standard air: ' + X.secs(M.correctTime(time, run.cf, true)) + ' s' : m.has('intake') && m.has('kPa') ? 'no air data for this run: not corrected' : '';
        if (st) { const SL = linesOf(cv, st, 22, lw); fit(cv, st, L, y, 22, ink(SOFT), lw); y += SL.lines.length * SL.pitch + 6; }
        UI.ambLine(cv, L, y, lw);
        const rows = X.splitRows(run, U, null, m.meter ? m.meter().as(run) : null);
        lane(cv, 'dllog|splits', L, y + 8, lw, B - y - 8, rows.map((q, i) => { const n = linesOf(cv, q[1], 22, lw * 0.62, 'bold').lines.length; return { h: 42 + (n - 1) * 28, draw: (yy) => { pair(cv, q[0], q[1], L, yy, lw, { rule: false }); if (i < rows.length - 1) cv.fillRect(L, yy + 41 + (n - 1) * 28, lw, 1, ink(0.12)); } }; }));
        // beside it: Charts, Splits, then the GPS meter and the QR code, round and round
        const x = L + lw + 50, w = R - x, vh = B - 58 - T0;
        const view = ui.logSplits === 'meter' || ui.logSplits === 'qr' ? ui.logSplits : ui.logSplits ? 'splits' : 'charts';
        const rl = X.runLabels(run.trace && run.trace.length ? run.trace[run.trace.length - 1][0] : 12);
        if (view === 'meter') X.MP.meterCard(UI.bigType(cv), m, x - 20, T0 - 14, w + 20, vh + 10, run, { info: INFO.gpsMeter });
        else if (view === 'qr') X.MP.qrCard(UI.bigType(cv), x - 20, T0 - 14, w + 20, vh + 10, X.MT.runText([[U.dist(run.length), X.secs(run.result[fk]) + ' s' + (run.rollout ? ', rollout' : '')]].concat(X.splitRows(run, U, 0, m.meter().as(run))),
            'Datalog, ' + X.dayName(run.at, 1) + ' ' + X.clock(run.at)), { info: INFO.resultQr, label: 'QR code' });
        else if (view === 'splits') traceSplits(cv, U, x, T0, w, vh, run);
        else {
            // the speed over the run, the boost on its own scale at the right, the gear changes marked
            const withBoost = m.has('boost'), bv = withBoost ? X.traceOver(run, 'boost', rl.end).map(U.press) : [], bn = bv.filter(isNum);
            const series = [{ name: 'speed', ink: 'main', values: X.traceOver(run, 'v', rl.end).map(U.speed) }];
            if (withBoost && bn.length > 1) series.push({ name: 'boost', right: true, values: bv });
            const bmax = bn.length ? Math.max(0.5, Math.ceil(Math.max.apply(null, bn) * 2) / 2) : 1, bmin = bn.length ? Math.min(0, Math.floor(Math.min.apply(null, bn) * 2) / 2) : 0;
            caps(cv, x, T0 + 22, withBoost ? 'Speed and boost' : 'Speed', INFO.lastRun);
            UI.fineLines(cv, x, T0 + 40, w, vh - 44, { series: series, unit: U.speedU, min: 0, xLabels: rl.labels, ticks: 4, right: series.length > 1 ? { min: bmin, max: bmax, unit: U.pressU } : null });
            const gx = x + 64, gw = w - 64 - (series.length > 1 ? 62 : 0), top = T0 + 40 + 68, bot = T0 + 40 + vh - 44 - 34;
            (run.shifts || []).filter((q) => q[0] > 0 && q[0] < rl.end).forEach((q) => {
                const px = gx + gw * q[0] / rl.end;
                cv.fillRect(px, top, 1, bot - top, ink(0.22));
                text(cv, String(q[1]), px + 6, bot - 8, 22, ink(SOFT), { font: 'bold' });
            });
        }
        // the actions at the foot, in the order Back, the next view, A, B
        const nextView = { charts: ['Splits', true], splits: ['GPS', 'meter'], meter: ['QR', 'qr'], qr: ['Charts', false] }[view];
        let rx = R;
        rx -= UI.quietAction(cv, rx, B - 48, ui.cmpB === run.at ? 'Run B' : 'Set as B', () => { ui.cmpB = run.at; if (ui.cmpA === run.at) ui.cmpA = null; }, 'p96button|dlB') + 12;
        rx -= UI.quietAction(cv, rx, B - 48, ui.cmpA === run.at ? 'Run A' : 'Set as A', () => { ui.cmpA = run.at; if (ui.cmpB === run.at) ui.cmpB = null; }, 'p96button|dlA') + 12;
        rx -= UI.quietAction(cv, rx, B - 48, nextView[0], () => { ui.logSplits = nextView[1]; }, 'p96button|dlsplits') + 12;
        UI.quietAction(cv, rx, B - 48, 'Back', () => { ui.logRun = null; ui.logSplits = false; }, 'p96button|dlback');
    }
    /** A saved run read again from its trace: the time to every 10 mph or 10 km/h it reached and the longer windows, as a list in two columns. */
    function traceSplits(cv, U, x, y, w, h, run) {
        const sp = M.runSpeeds(run), tr = sp.rows, step = U.mph ? 16.09344 : 10, wins = U.mph ? [[60, 130]] : [[100, 200], [200, 300]], rows = [];
        wins.forEach((p) => { const k = U.mph ? 1.609344 : 1, tt = M.traceWindow(tr, p[0] * k, p[1] * k); if (tt !== null) rows.push([p[0] + ' - ' + p[1] + ' ' + U.speedU, tt]); });
        M.speedSplits(tr, step).forEach((q) => rows.push(['0 - ' + Math.round(U.speed(q.v)) + ' ' + U.speedU, q.t]));
        if (!rows.length) { caps(cv, x, y + 22, 'Splits from the trace', INFO.runSplits); fit(cv, 'This run kept no speeds to read.', x, y + 84, 22, ink(SOFT), w); return; }
        caps(cv, x, y + 22, 'Splits from the trace, ' + U.speedU, INFO.runSplits);              // (the unit stands once, in the name)
        const from = sp.raw ? 'every speed the car sent' + (sp.rate ? ', ' + sp.rate + ' a second' : '') : 'the speed kept every 0.2 s';
        const two = w >= 560, cw = two ? Math.floor((w - 50) / 2) : w, per = two ? Math.ceil(rows.length / 2) : rows.length, parts = [];
        for (let i = 0; i < per; i++) parts.push({ h: 42, draw: (yy) => [rows[i], two ? rows[i + per] : null].forEach((q, k) => {
            if (!q) return;
            const cx = x + k * (cw + 50);
            cells(cv, [{ t: q[0].slice(0, -U.speedU.length - 1), at: 0, c: ink(SOFT) }, { t: X.secs(q[1]) + ' s', at: cw, right: true, font: 'bold' }], cx, yy - 6);
            cv.fillRect(cx, yy + 41, cw, 1, ink(0.12));
        }) });
        // where the numbers come from stays in sight under the list, however long it is
        const note = 'Worked out from ' + from + '.', NL = linesOf(cv, note, 22, w), nh = NL.lines.length * NL.pitch + 8;
        fit(cv, note, x, y + h - nh + 26, 22, ink(0.6), w);
        lane(cv, 'dllog|trace', x, y + 40, w, h - 44 - nh, parts);
    }

    /* ---------- Compare: run A against run B, value by value, their curves over each other ---------- */

    function comparePage(cv, m, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, U = units(m), pr = m.comparePair(), a = pr[0], b = pr[1], now = m.date(), lw = Math.min(540, Math.round((R - L) * 0.42));
        caps(cv, L, T0 + 22, 'Run A vs run B', INFO.compare);
        const back = () => { const bwid = Math.ceil(cv.textWidth(UI.litText('Back to the log'), 22, { font: 'label', literal: true })) + 44; UI.quietAction(cv, L + bwid, B - 48, 'Back to the log', () => { m.ui.logCompare = false; }, 'p96button|dlcmpback'); };
        if (!a || !b || a === b) { fit(cv, 'Two runs are needed: pick A and B in the list.', L, T0 + 84, 22, ink(SOFT), lw); back(); return; }
        const cA = Math.round(lw * 0.58), cB = Math.round(lw * 0.79), cD = lw;
        // A is the white line and B the ambient one, here and in the curves
        const when = (q, cw) => { const s2 = X.dayName(q.at, now).replace('Today', 'today') + ' ' + X.clock(q.at); return cv.textWidth(UI.litText(s2), 22, { font: 'label', literal: true }) <= cw ? s2 : X.clock(q.at); };
        cv.roundRect(L + cA - 62, T0 + 49, 26, 4, 2, ink()); cv.roundRect(L + cB - 62, T0 + 49, 26, 3, 1.5, UI.amb());
        cells(cv, [{ t: 'A', at: cA, right: true, font: 'bold' }, { t: 'B', at: cB, right: true, font: 'bold', c: UI.ambPale() }, { t: 'B - A', at: cD, right: true, font: 'bold', c: ink(SOFT) }], L, T0 + 30);
        cells(cv, [{ t: when(a, cA - 20), at: cA, right: true, c: ink(SOFT) }, { t: when(b, cB - cA - 16), at: cB, right: true, c: ink(SOFT) }], L, T0 + 60);
        const fa = M.finalKey(a.length), fb = M.finalKey(b.length), hasCorr = m.has('intake') && m.has('kPa');
        const rows = [[U.dist(a.length) + ' time', a.result[fa], b.result[fb], 1]];
        if (hasCorr) rows.push(['corrected', M.correctTime(a.result[fa], a.cf, true), M.correctTime(b.result[fb], b.cf, true), 1]);
        // the driver's own window only where both runs timed the same one
        const sameWin = a.window && b.window && String(a.window) === String(b.window) ? a.window : null;
        M.splitsFor(Math.min(a.length, b.length), sameWin, { mph: U.mph }).forEach((sp) => { if (sp.key !== fa && sp.key !== fb) rows.push([sp.label, a.result[sp.key], b.result[sp.key], 1]); });
        rows.push(['trap ' + U.speedU, U.speed(a.trap && a.trap[fa]), U.speed(b.trap && b.trap[fb]), -1]);
        rows.push(['reaction', a.reaction, b.reaction, 1]);
        // the time on a flat road: only where the road was measured; a flat road keeps the raw time
        const flat = (q, k) => (isNum(q.grade) ? (Math.abs(q.grade) < 0.003 ? q.result[k] : q.flat && isNum(q.flat[k]) ? q.flat[k] : M.flatTime(k, q.result[k], q.grade)) : null);
        if (isNum(a.grade) || isNum(b.grade)) rows.splice(hasCorr ? 2 : 1, 0, ['flat road', flat(a, fa), flat(b, fb), 1]);
        back();
        lane(cv, 'dlcmp|rows', L, T0 + 104, lw, B - 60 - T0 - 104, rows.map((q, i) => {
            const d = isNum(q[1]) && isNum(q[2]) ? q[2] - q[1] : null, dec = q[3] < 0 ? 1 : 2, f = i < 2 ? 'bold' : 'label';
            const better = isNum(d) && (q[3] > 0 ? d < -0.005 : d > 0.05), worse = isNum(d) && (q[3] > 0 ? d > 0.005 : d < -0.05);
            const NL = linesOf(cv, q[0], 22, cA - 110), h = 44 + (NL.lines.length - 1) * NL.pitch;
            return { h: h, draw: (y) => {
                fit(cv, q[0], L, y + 28, 22, ink(SOFT), cA - 110);
                cells(cv, [{ t: X.fix(q[1], dec), at: cA, right: true, font: f }, { t: X.fix(q[2], dec), at: cB, right: true, font: f },
                    { t: X.signed(d, dec), at: cD, right: true, font: 'bold', c: better ? UI.stateInk('ok') : worse ? UI.stateInk('bad') : ink(0.6) }], L, y);
                cv.fillRect(L, y + h - 3, lw, 1, ink(0.12));
            } };
        }));
        // right: the boost of both runs (the speed where there is none), the charge air of both, the air difference
        const x = L + lw + 50, w = R - x, top = Math.round((B - T0) * 0.5);
        const endA = a.trace && a.trace.length ? a.trace[a.trace.length - 1][0] : 12, endB = b.trace && b.trace.length ? b.trace[b.trace.length - 1][0] : 12, rl = X.runLabels(Math.max(endA, endB));
        const top2 = m.has('boost') ? ['boost', 'Boost', U.press, U.pressU, INFO.cmpBoost] : ['v', 'Speed', U.speed, U.speedU, INFO.compare];
        const both = (k, f) => [{ name: 'A', ink: 'main', values: X.traceOver(a, k, rl.end).map(f) }, { name: 'B', ink: 'amb', values: X.traceOver(b, k, rl.end).map(f) }];
        caps(cv, x, T0 + 22, top2[1], top2[4]);
        UI.fineLines(cv, x, T0 + 34, w, top - 40, { series: both(top2[0], top2[2]), unit: top2[3], xLabels: rl.labels, ticks: 3 });
        const y2 = T0 + top + 4, h2 = B - y2, airCard = m.has('intake') || m.has('kPa'), cw2 = airCard && m.has('charge') ? Math.round(w * 0.52) : w;
        cv.fillRect(x, y2, w, 1, ink(0.14));
        if (m.has('charge')) {
            caps(cv, x, y2 + 34, 'Charge air', INFO.cmpCharge);
            UI.fineLines(cv, x, y2 + 44, cw2 - (airCard ? 30 : 0), h2 - 46, { series: both('charge', U.temp), unit: U.tempU, xLabels: [rl.labels[0], rl.labels[rl.labels.length - 1]], ticks: 2 });
        }
        if (!airCard) return;
        const ax = m.has('charge') ? x + cw2 : x, aw = R - ax;
        caps(cv, ax, y2 + 34, 'Air difference', INFO.cmpAir);
        const lines = [['intake', X.fix(U.temp(a.intake), 0), X.fix(U.temp(b.intake), 0), U.tempU, 'intake'], ['pressure', X.fix(U.baro(a.kPa), U.baroD), X.fix(U.baro(b.kPa), U.baroD), U.baroU, 'kPa'], ['factor', X.fix(a.cf, 3), X.fix(b.cf, 3), '', 'cf']]
            .filter((q) => (q[4] === 'cf' ? m.has('intake') && m.has('kPa') : m.has(q[4])));
        const raw = isNum(a.result[fa]) && isNum(b.result[fb]) ? b.result[fb] - a.result[fa] : null, corr = hasCorr && rows[1][1] != null && rows[1][2] != null ? rows[1][2] - rows[1][1] : null, air = isNum(raw) && isNum(corr) ? raw - corr : null;
        const words = !isNum(air) ? 'no air data for one of the runs' : 'the air explains ' + X.signed(air, 2) + ' s of ' + X.signed(raw, 2) + ' s';
        lane(cv, 'dlcmp|air', ax, y2 + 44, aw, h2 - 46, lines.map((q) => PT.cells(cv, ax, aw, [{ t: q[0], at: 0, c: ink(SOFT), w: aw * 0.4 }, { t: q[1], at: Math.round(aw * 0.62), right: true, font: 'bold' },
            { t: q[2] + (q[3] ? ' ' + q[3] : ''), at: aw, right: true, font: 'bold', c: UI.ambPale() }])).concat([PT.text(cv, ax, aw, words, ink())]));
    }

    /* ---------- Clips: the last minute saved on a hard event, as a list, and its replay ---------- */

    function clipsPage(cv, m, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, U = units(m), ui = m.ui, clips = m.clips().slice().reverse(), now = m.date(), Clip = X.Clip, WHY = X.CLIP_WHY;
        const lw = Math.min(500, Math.round((R - L) * 0.4)), rec = m.clipRecorder(), on = m.setting('clipRec') === 'on';
        caps(cv, L, T0 + 22, 'Clips', INFO.clips);
        const state = !on ? 'Recording is off (Settings).' : rec.pending ? 'Saving: ' + (WHY[rec.pending.reason] || rec.pending.reason).toLowerCase() + '...' : 'Recording the last minute.';
        const SL = linesOf(cv, state, 22, lw - (on ? 30 : 0));
        if (on) UI.stateSign(cv, rec.pending ? 'warm' : 'ok', L + 11, T0 + 60, 20);
        fit(cv, state, L + (on ? 30 : 0), T0 + 68, 22, on && rec.pending ? UI.stateInk('warm') : ink(on ? 1 : SOFT), lw - (on ? 30 : 0));
        let y = T0 + 68 + (SL.lines.length - 1) * SL.pitch + 20;
        if (!clips.length) fit(cv, on ? 'No clip yet. A hard brake or a large g saves the last minute here.' : 'No clips saved.', L, y + 30, 22, ink(SOFT), lw);
        if (ui.clipAt == null || !clips.some((c) => c.at === ui.clipAt)) { ui.clipAt = clips.length ? clips[0].at : null; ui.clipPlay = null; }
        lane(cv, 'dlclips|list', L, y, lw, B - y, clips.map((c) => {
            const p = c.peaks || Clip.peaks(c), sub = 'top ' + X.fix(U.speed(p.speed), 0) + ' ' + U.speedU + ', brake ' + X.fix(p.brake, 2) + ' g' + (isNum(p.boost) ? ', boost ' + X.fix(U.press(p.boost), U.pressD) + ' ' + U.pressU : '');
            const S2 = linesOf(cv, sub, 22, lw - 12), h = 48 + S2.lines.length * S2.pitch + 10;
            return { h: h, draw: (yy) => {
                const gt = X.fix(p.g, 2) + ' g', gw = cv.textWidth(UI.litText(gt), 24, { font: 'bold', literal: true });
                if (c.at === ui.clipAt) chosen(cv, L, yy, h);
                text(cv, gt, L + lw - gw, yy + 34, 24, ink(), { font: 'bold' });
                fit(cv, X.dayName(c.at, now) + ', ' + X.clock(c.at) + '  ' + (WHY[c.reason] || c.reason), L + 8, yy + 34, 22, ink(), lw - gw - 26, { font: 'bold' });
                fit(cv, sub, L + 8, yy + 64, 22, ink(SOFT), lw - 12);
                cv.fillRect(L, yy + h - 1, lw, 1, ink(0.12));
                if (cv.target) cv.target(L - 6, yy, lw + 12, h, () => { ui.clipAt = c.at; ui.clipPlay = null; }, 'dlclip|' + c.at, 12);
            } };
        }));
        // right: the replay of the clip picked
        const x = L + lw + 50, w = R - x, c = clips.filter((k) => k.at === ui.clipAt)[0];
        caps(cv, x, T0 + 22, c ? 'Replay, ' + X.clock(c.at) : 'Replay', INFO.replay);
        if (!c) { fit(cv, 'Pick a clip on the left.', x, T0 + 84, 22, ink(SOFT), w); return; }
        const len = Clip.length(c), pl = ui.clipPlay, wall = Steady.now();
        let s = pl ? (pl.run ? pl.from + (wall - pl.t) / 1000 : pl.from) : len;
        if (pl && pl.run && s >= len) { s = len; ui.clipPlay = { run: false, from: len, t: wall }; }
        s = Math.max(0, Math.min(len, s));
        const val = (k) => { const q = Clip.at(c, k, s); return isNum(q) ? q : null; };
        const vals = [['Speed', X.fix(U.speed(val('speed')), 0), U.speedU], ['Revs', X.fix(X.heldRpm('replay', val('rpm')), 0), 'rpm'], ['g along', X.fix(val('gLong'), 2), 'g'], ['g across', X.fix(val('gLat'), 2), 'g']];
        if (c.ch.boost && c.ch.boost.some(isNum)) vals.push(['Boost', X.fix(U.press(val('boost')), U.pressD), U.pressU]);
        const cw = Math.floor(w / vals.length);
        vals.forEach((q, i) => { fit(cv, q[0], x + i * cw, T0 + 66, 22, ink(SOFT), cw - 10); UI.figure(cv, x + i * cw, T0 + 106, q[1], cw >= 150 ? q[2] : '', 34); if (cw < 150) fit(cv, q[2], x + i * cw, T0 + 134, 22, ink(SOFT), cw - 10); });
        // where in the clip: the event marked, the level filled to the playhead; Play beside it
        const ev = (c.at - c.start) / 1000, by = T0 + (cw < 150 ? 160 : 136), playing = !!(pl && pl.run);
        const pw2 = UI.quietAction(cv, R, by - 6, playing ? 'Pause' : 'Play', () => {
            if (playing) ui.clipPlay = { run: false, from: s, t: Steady.now() };
            else ui.clipPlay = { run: true, from: s >= len ? 0 : s, t: Steady.now() };
        }, 'p96button|dlclipplay'), bw = w - pw2 - 24;
        level(cv, x, by + 14, bw, len > 0 ? s / len : 0);
        if (len > 0) cv.roundRect(x + bw * Math.max(0, Math.min(1, ev / len)) - 2, by + 6, 4, 22, 2, UI.stateInk('bad'));
        fit(cv, X.fix(s - ev, 1) + ' s from the event', x, by + 58, 22, ink(SOFT), bw);
        if (playing) UI.motion();
        // the whole clip: speed and the g forces
        const n = 60, tt = [];
        for (let i = 0; i < n; i++) tt.push(len * i / (n - 1));
        const col = (k, f) => tt.map((ts) => { const q = Clip.at(c, k, ts); return isNum(q) ? f(q) : null; });
        const gTot = tt.map((ts) => { const g1 = Clip.at(c, 'gLong', ts), g2 = Clip.at(c, 'gLat', ts); return isNum(g1) || isNum(g2) ? Math.sqrt((g1 || 0) * (g1 || 0) + (g2 || 0) * (g2 || 0)) : null; });
        const sp = col('speed', (q) => U.speed(q)), topV = Math.max.apply(null, sp.filter(isNum).concat([1])), cy = by + 76;
        if (B - cy >= 170) {
            caps(cv, x, cy + 22, 'The whole clip', INFO.replay);
            UI.fineLines(cv, x, cy + 34, w, B - cy - 36, { series: [{ name: 'speed', ink: 'main', values: sp }, { name: 'g x ' + Math.round(topV / 2), ink: 'amb', values: gTot.map((g) => (isNum(g) ? g * Math.round(topV / 2) : null)) }],
                unit: U.speedU, min: 0, xLabels: ['-' + Math.round(len) + ' s', 'end'], ticks: 3 });
        }
    }

    /* ---------- parts of the car pages: an action anchored at its left, a row with a state, the open engine bay ---------- */


    /* ---------- Bottleneck: what holds the car back under a hard pull, check by check; the pull check ---------- */

    const BN_LV = { limit: 'bad', watch: 'warm', ok: 'ok', nodata: 'dim' }, PC_LV = { ok: 'ok', note: 'warm', watch: 'warm', wait: 'bad', stop: 'bad' };
    function bottleneckPage(cv, m, t) {
        if (m.ui.bnView === 'pull') { pullCheckPage(cv, m); return; }
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, U = units(m), v = m.v, ui = m.ui;
        const fmt = { temp: (c) => Math.round(U.temp(c)) + ' ' + U.tempU, dtemp: (c) => Math.round(U.dtemp(c)) + ' ' + U.tempU, press: (b) => X.fix(U.press(b), U.pressD) + ' ' + U.pressU };
        const d = m.limits().verdict(fmt), lw = Math.min(520, Math.round((R - L) * 0.4)), hard = isNum(v.pedal) && v.pedal >= 85;
        caps(cv, L, T0 + 22, 'What holds it back', INFO.bottleneck);
        let y = T0 + 40;
        y += UI.statement(cv, L, y, lw, d.first ? { level: 'bad', text: 'Upgrade first: ' + d.first.label, sub: d.first.upgrade, size: 30 }
            : { level: d.stretches ? 'ok' : 'dim', text: d.stretches ? 'Nothing holds it back yet' : 'Nothing to judge yet', size: 30,
                sub: d.stretches ? 'Amber rows are close to their limit; more hard pulls make it surer.' : 'Every value below is judged only under hard load, never at a cruise.' }) + 18;
        const from = d.stretches ? 'From ' + d.stretches + (d.stretches === 1 ? ' hard pull, ' : ' hard pulls, ') + d.hardSeconds + ' s at full throttle' : 'Waits for a hard pull: full throttle for 3 s or more';
        const FL = linesOf(cv, from, 22, lw);
        fit(cv, from, L, y + 24, 22, ink(0.6), lw);
        y += FL.lines.length * FL.pitch;
        // a hard pull going on: it is being measured now (the driver sees it happen)
        if (hard) { const ML = linesOf(cv, 'measuring this pull', 22, lw); fit(cv, 'measuring this pull', L, y + 24, 22, UI.blackInk(0.75 + 0.25 * Math.sin(t * 6)), lw); y += ML.lines.length * ML.pitch; UI.motion(); }
        y += 20;
        UI.ambLine(cv, L, y, lw);
        // every check, worst first; a tap shows it at the right
        if (!d.checks.some((c) => c.key === ui.bnSel)) ui.bnSel = d.checks[0].key;
        lane(cv, 'dlbn|list', L, y + 4, lw, B - y - 4, d.checks.map((c) => stateRow(cv, L, lw, { lv: BN_LV[c.state], name: c.label, value: X.BN_STATE[c.state], soft: c.state === 'ok' || c.state === 'nodata', bold: c.state === 'limit', sel: c.key === ui.bnSel,
            onTap: () => { ui.bnSel = c.key; }, key: 'dlbn|' + c.key })));
        // the one chosen: why, the evidence, what to do, each hard pull, and its values now
        const x = L + lw + 50, w = R - x, c = d.checks.filter((q) => q.key === ui.bnSel)[0], lv = BN_LV[c.state];
        const pw = UI.quietAction(cv, R, T0, 'Pull check', () => { ui.bnView = 'pull'; }, 'p96button|dlpull');
        const cw0 = caps(cv, x, T0 + 22, c.label, INFO.bottleneckOne);
        void cw0; void pw;
        // the engine bay beside the words, where the page has the room
        const picH = Math.min(230, Math.round((B - T0) * 0.36)), picW = Math.round(picH * 1.7), pic = w >= 700 && B - T0 >= 500 && engineBay(cv, R - picW, T0 + 52, picW, picH);
        const tw = pic ? w - picW - 16 : w;
        y = T0 + 44;
        y += UI.statement(cv, x, y, tw, { level: lv, text: X.BN_STATE[c.state].charAt(0).toUpperCase() + X.BN_STATE[c.state].slice(1), sub: c.words, size: 30 }) + 4;
        const say = (s, col) => { const SL = linesOf(cv, s, 22, tw); fit(cv, s, x, y + 24, 22, col, tw); y += SL.lines.length * SL.pitch + 6; };
        if (c.evidence) say(c.evidence, UI.stateInk('warm'));
        if (c.state !== 'nodata' && c.state !== 'ok') say('What to do: ' + c.upgrade, ink(SOFT));
        if (pic) y = Math.max(y, T0 + 52 + picH + 4);
        // its values now, as they come: at the foot, two across
        const live = (X.BN_LIVE[c.key] || []).filter((q) => m.has(q[0])), lr = Math.ceil(live.length / 2), ly = B - lr * 42 - 2, cw = Math.floor((w - 40) / 2);
        live.forEach((q, i) => pair(cv, q[1], X.bnValue(U, q[2], v[q[0]]), x + (i % 2) * (cw + 40), ly + Math.floor(i / 2) * 42, cw, { rule: Math.floor(i / 2) < lr - 1 }));
        // the judged value, one fine bar a hard pull (newest right), with the watch and limit lines
        const sr = c.state === 'nodata' ? null : m.limits().series(c.key, 24);
        if (sr && sr.values.some(isNum)) {
            const conv = (q) => (sr.kind === 'temp' ? U.temp(q) : sr.kind === 'dtemp' ? U.dtemp(q) : sr.kind === 'press' || sr.kind === 'rail' ? U.press(q) : sr.kind === 'nm' ? U.torque(q) : sr.kind === 'lambda' ? U.mix(q) : q);
            const unit = sr.kind === 'temp' || sr.kind === 'dtemp' ? U.tempU : sr.kind === 'press' || sr.kind === 'rail' ? U.pressU : sr.kind === 'deg' ? '°' : sr.kind === 'pct' ? '%' : sr.kind === 'nm' ? U.torqueU : sr.kind === 'lambda' && U.afr ? 'AFR' : '';
            const vals = sr.values.map((q) => (isNum(q) ? conv(q) : null)), hi = isNum(sr.hi) ? conv(sr.hi) : null, lo = isNum(sr.lo) ? conv(sr.lo) : null;
            const nums = vals.filter(isNum), top = Math.max.apply(null, nums.concat(hi != null ? [hi * 1.15] : [])) || 1;
            const bot = sr.kind === 'temp' || sr.kind === 'nm' ? Math.min.apply(null, nums) * 0.9 : Math.min(0, Math.min.apply(null, nums));
            const last = nums[nums.length - 1];
            const lt = 'last ' + (sr.kind === 'press' ? last.toFixed(U.pressD) : sr.kind === 'deg' ? last.toFixed(1) : Math.round(last)) + (unit ? ' ' + unit : ''), ltw = cv.textWidth(UI.litText(lt), 22, { font: 'bold', literal: true });
            const ct = 'Each hard pull: ' + sr.label + (unit ? ', ' + unit : ''), CL = linesOf(cv, ct, 22, w - ltw - 20);
            const gy = y + 10 + CL.lines.length * CL.pitch + 12, gh = ly - 14 - gy, yOf = (q) => gy + gh - (q - bot) / Math.max(1e-9, top - bot) * gh;
            if (gh < 56) return;
            fit(cv, ct, x, y + 34, 22, ink(0.6), w - ltw - 20); text(cv, lt, R - ltw, y + 34, 22, ink(), { font: 'bold' });
            const pitch = Math.min(26, w / vals.length), bw = Math.max(3, Math.min(8, pitch - 6));
            cv.fillRect(x, gy + gh, w, 1, ink(0.2));
            vals.forEach((q, i) => {
                if (!isNum(q)) return;
                const bx = x + w - (vals.length - i) * pitch + (pitch - bw) / 2, yy = Math.min(gy + gh - 2, yOf(q));
                cv.roundRect(bx, yy, bw, gy + gh - yy, bw / 2, hi != null && q >= hi ? UI.stateInk('bad') : lo != null && q >= lo ? UI.stateInk('warm') : i === vals.length - 1 ? UI.amb(1, true) : ink(0.7));
            });
            [[lo, 'warm'], [hi, 'bad']].forEach((ln) => { if (ln[0] != null && ln[0] > bot && ln[0] < top) cv.fillRect(x, Math.round(yOf(ln[0])), w, 1, UI.withAlpha(UI.stateInk(ln[1]), 0.7)); });
        }
    }
    /** Pull check: is the car ready for a hard pull, was the last one healthy, and the knock counters where the engine gives them. */
    function pullCheckPage(cv, m) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, U = units(m), v = m.v, now = m.lastT || Date.now();
        const kc = v.knockCyl || null, knock = isNum(v.superknock) || !!kc, n = knock ? 3 : 2, G = 44, cw = Math.floor((R - L - (n - 1) * G) / n), x2 = L + cw + G, x3 = x2 + cw + G;
        const bkw = UI.quietAction(cv, R, T0, 'Back', () => { m.ui.bnView = null; }, 'p96button|dlpullback');
        const rowsOf = (x, rows, two) => rows.map((q) => stateRow(cv, x, cw, { lv: PC_LV[q.state] === 'ok' ? null : PC_LV[q.state], name: q.label, words: two ? q.words : null, value: q.value == null ? null : X.bnValue(U, q.kind, q.value) }));
        // is the car ready
        const rd = m.pullReady();
        caps(cv, L, T0 + 22, 'Ready for a hard pull?', INFO.pullReady);
        let y = T0 + 40;
        y += UI.statement(cv, L, y, cw, { level: rd.word === 'READY' ? 'ok' : rd.word ? 'bad' : 'dim', text: rd.word || '--', size: 44,
            sub: rd.why || (rd.rows.some((q) => q.state === 'note') ? 'Nothing in the way, but mind the amber rows.' : 'Every value the car sends is where it should be.'), subLevel: rd.word === 'WAIT' ? 'warm' : null }) + 6;
        lane(cv, 'dlpull|ready', L, y, cw, B - y, rowsOf(L, rd.rows, true));
        // the last pull
        const p = m.lastPull(), top = p && p.rows[0], w2 = n === 2 ? cw - bkw - 16 : cw;
        caps(cv, x2, T0 + 22, 'Last hard pull', INFO.pullLast);
        y = T0 + 40;
        y += UI.statement(cv, x2, y, w2 < cw ? cw : cw, { level: p && p.state ? PC_LV[p.state] : 'dim', text: p && p.state ? X.PC_WORD[p.state] : '--', size: 44,
            sub: !p ? 'Hold full throttle for 3 s or more and its verdict shows here, and in the header for 20 s.'
                : p.state === 'stop' ? 'No more pulls until you know why: ' + top.label : p.state === 'watch' ? 'Over a watch line: ' + top.label : p.state ? 'Nothing over its limit.' : p.rows.length && p.missing && p.missing.length ? 'No verdict, the car did not send: ' + p.missing.join(', ') : 'The car gave nothing to judge it by.',
            subLevel: p && (p.state === 'stop' || p.state === 'watch') ? 'warm' : null }) + 6;
        if (p) {
            const when = X.dayName(p.at, now) + ' ' + X.clock(p.at) + ', ' + p.seconds.toFixed(0) + ' s at full throttle', WL = linesOf(cv, when, 22, cw);
            fit(cv, when, x2, y + 22, 22, ink(0.6), cw); y += WL.lines.length * WL.pitch + 6;
            lane(cv, 'dlpull|last', x2, y, cw, B - y, rowsOf(x2, p.rows, false));
        }
        // the superknock counter and the knock sensors, only where the engine unit gives them
        if (!knock) return;
        const w3 = R - x3;
        caps(cv, x3, T0 + 22, 'Knock', INFO.superknock);
        const fresh = isNum(v.superSince) && v.superSince > 0;
        UI.figure(cv, x3, T0 + 100, isNum(v.superknock) ? String(v.superknock) : '--', '', 56, fresh ? UI.stateInk('bad') : null);
        y = T0 + 112;
        const say = (s, col) => { const SL = linesOf(cv, s, 22, w3); fit(cv, s, x3, y + 24, 22, col, w3); y += SL.lines.length * SL.pitch + 4; };
        say('superknock events, all cylinders, ever', ink(SOFT));
        if (isNum(v.superSince)) say(fresh ? v.superSince + ' new since Datalog started' : 'none new since Datalog started', fresh ? UI.stateInk('bad') : ink(0.6));
        say(kc ? 'Knock sensor against its level, V ms' : 'The knock sensors come while the engine unit answers.', ink(0.6));
        const parts = [];
        for (let i = 0; kc && i < kc.sig.length; i++) {
            const s = kc.sig[i], f = kc.ref[i], both = isNum(s) && isNum(f) && f > 0;
            parts.push({ h: 50, draw: (yy) => pair(cv, 'Cyl ' + (i + 1), X.fix(s, 2) + ' / ' + X.fix(f, 2), x3, yy, w3, { frac: both ? Math.min(1, s / f) : 0, lv: both && s >= f ? 'warm' : null, vc: isNum(s) ? ink() : ink(0.6) }) });
        }
        lane(cv, 'dlpull|knock', x3, y + 4, w3, B - y - 4, parts);
    }

    /* ---------- Engine: every value the engine unit answers, beside the open engine bay ---------- */

    function enginePage(cv, m, t) {
        if (m.ui.engCap || m.ui.engFacts) { X.oldEngine(UI.bigType(cv), m, t); return; }      // the capture list and the car facts keep their own page
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, U = units(m), ui = m.ui, ev = (m.engineView && m.engineView()) || { state: 'WAITING', rows: [] };
        const state = X.LINK_TINT[ev.state] ? ev.state : 'WAITING', tint = X.LINK_TINT[state];
        const rows = ev.rows && ev.rows.length ? ev.rows : Object.keys(X.DME.DIDS).map((k) => ({ id: k, name: X.DME.DIDS[k].name, raw: null, value: null, why: state === 'DEMO' ? 'demo' : state === 'NO LINK' ? 'no link' : 'reading' }));
        const off = ev.engineOff === true;
        // one line over the list: the page's name, the link's state beside it, the actions at the right
        const capW = caps(cv, L, T0 + 22, 'Engine unit, value by value', INFO.engineUnit);
        let rx = R;
        if (m.setting('carFacts') === true) rx -= UI.quietAction(cv, rx, T0 - 8, 'Car facts', () => { ui.engFacts = true; }, 'p96button|dlengfacts') + 12;
        // Capture: every value the car sends, 30 s on a standing car
        rx -= UI.quietAction(cv, rx, T0 - 8, 'Capture 30 s', m.capture && !m.isDemo() ? () => { ui.engCap = true; ui.capRun = (ui.capRun || 0) + 1; m.capture.start(); } : null, 'p96button|dlengcap', !!(m.capture && !m.isDemo())) + 20;
        const sx = L + capW + 50, sw = cv.textWidth(UI.litText(state), 22, { font: 'bold', literal: true });
        let y0 = T0 + 30;
        if (sx + 28 + sw <= rx) { if (tint !== 'dim') UI.stateSign(cv, tint, sx + 10, T0 + 14, 20); else cv.circle(sx + 12, T0 + 14, 4, ink(0.5)); text(cv, state, sx + 28, T0 + 22, 22, tint === 'bad' || tint === 'warm' ? UI.stateInk(tint) : ink(), { font: 'bold' }); }
        else { if (tint !== 'dim') UI.stateSign(cv, tint, L + 10, T0 + 50, 20); else cv.circle(L + 12, T0 + 50, 4, ink(0.5)); text(cv, state, L + 28, T0 + 58, 22, tint === 'bad' || tint === 'warm' ? UI.stateInk(tint) : ink(), { font: 'bold' }); y0 += 36; }
        // every value at once in two columns, each on one line: its name, the identifier, what it reads, the bytes that came (or why none)
        const w = R - L, two = w >= 900, G = 50, cw = two ? Math.floor((w - G) / 2) : w, half = two ? Math.ceil(rows.length / 2) : rows.length, parts = [];
        const tw0 = (q) => cv.textWidth(UI.litText(q), 22, { font: 'label', literal: true });
        const c1 = Math.round(cw * 0.34), c2 = Math.max(Math.round(cw * 0.63), c1 + Math.ceil(tw0('Identifier') + tw0('Reads')) + 16), c3 = c2 + 18;
        const line = (cx, yy, a, b, c, d, o) => {
            fit(cv, a, cx, yy + 28, 22, o.a, c1 - 12);
            text(cv, b, cx + c1, yy + 28, 22, ink(0.5));
            text(cv, c, cx + c2, yy + 28, 22, o.c, { align: 'right', font: o.cf || 'label' });
            fit(cv, d, cx + c3, yy + 28, 22, o.d, cw - c3);
        };
        const hL = (a, d) => Math.max(linesOf(cv, a, 22, c1 - 12).lines.length, linesOf(cv, d, 22, cw - c3).lines.length);
        const one = (q, cx, yy) => {
            const d = X.ENGINE_ROWS[q.name] || [q.name, ''], has = isNum(q.value), bad = !q.raw && (q.why === 'refused' || q.why === 'no answer' || q.why === 'busy');
            line(cx, yy, d[0], q.id, has ? X.engineValue(U, d[1], q.value) : '--', X.engineWhy(q, off), { a: ink(), c: has ? ink() : ink(0.5), cf: has ? 'bold' : 'label', d: bad ? UI.stateInk('warm') : ink(q.raw ? SOFT : 0.5) });
        };
        const hOf = (q) => (q ? 14 + hL((X.ENGINE_ROWS[q.name] || [q.name])[0], X.engineWhy(q, off)) * 28 : 0);
        const hh = 14 + hL('Value', 'Bytes, or why none') * 28;
        parts.push({ h: hh, draw: (yy) => { for (let k = 0; k < (two ? 2 : 1); k++) line(L + k * (cw + G), yy, 'Value', 'Identifier', 'Reads', 'Bytes, or why none', { a: ink(0.5), c: ink(0.5), d: ink(0.5) }); cv.fillRect(L, yy + hh - 1, w, 1, ink(0.3)); } });
        for (let i = 0; i < half; i++) {
            const a = rows[i], b = two ? rows[i + half] : null, h = Math.max(hOf(a), hOf(b));
            parts.push({ h: h, draw: (yy) => { one(a, L, yy); if (b) one(b, L + cw + G, yy); cv.fillRect(L, yy + h - 1, w, 1, ink(0.12)); } });
        }
        if (off) parts.push(PT.text(cv, L, w, 'The engine is off: some values come only while it runs.', UI.stateInk('warm')));
        const total = parts.reduce((a, q) => a + q.h, 0) + 6;
        lane(cv, 'dleng|rows', L, y0, w, B - y0, parts);
        // the engine bay under the list, where the page is high enough to leave it room
    }

    /* ---------- Efficiency: the most economical speed, what each steady speed burned, what else changes it ---------- */

    const ECO = { KIND: { slope: 'Slope', temp: 'Outside', mode: 'Driving mode' }, SLOPES: { h: 'Uphill', f: 'Flat road', d: 'Downhill' }, ORDER: { slope: ['h', 'f', 'd'], temp: ['c', 'm', 'w'] },
        SCOPE: { now: 'In this driving mode and at this temperature, on a flat road.', mode: 'In this driving mode, at any temperature, on a flat road.', all: 'In every driving mode and temperature so far, on a flat road.' } };
    let ecoAgain = 0;
    function economyPage(cv, m) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, U = units(m), e = m.economyView(), BAND = X.ECO_BAND, now = m.lastT || Date.now(), lw = Math.min(500, Math.round((R - L) * 0.4));
        const unit = U.imp ? 'mpg' : 'l/100 km', burn = (p) => (U.imp ? (p > 0 ? 235.215 / p : null) : p), show = (p) => { const b = burn(p); return isNum(b) && b < 1000 ? b.toFixed(1) : '--'; };
        caps(cv, L, T0 + 22, 'Most economical speed', INFO.economy);
        // the foot first: Start over (a second tap within 5 s) and where the answer comes from
        const sure = now - ecoAgain < 5000 && now >= ecoAgain;
        let bw = 0;
        if (!m.isDemo() && e.km > 0) bw = actL(cv, L, B - 48, sure ? 'Tap again' : 'Start over', () => { if (sure) { m.economy().clear(); ecoAgain = 0; } else ecoAgain = now; }, 'p96button|dlecoclear') + 16;
        const foot = 'Learned from ' + (U.mph ? Math.round(e.km * 0.621371) + ' miles' : Math.round(e.km) + ' km') + ' of steady driving. Always within the speed limit.', FL = linesOf(cv, foot, 22, lw - bw);
        const fh = Math.max(bw ? 52 : 0, FL.lines.length * FL.pitch + 6);
        fit(cv, foot, L + bw, B - fh + 24, 22, ink(0.6), lw - bw);
        const parts = [];
        if (e.best) {
            const rg = Math.round(U.speed(e.best.v)) + ' to ' + Math.round(U.speed(e.best.v + BAND)) + ' ' + U.speedU;
            const RL = UI.fitLines(cv, rg, 52, { font: UI.thin(cv, rg, 52), literal: true }, lw);
            parts.push({ h: RL.lines.length * RL.pitch + 14, draw: (y) => UI.fitText(cv, rg, L - 2, y + 52, 52, UI.ambPale(), { font: UI.thin(cv, rg, 52), literal: true }, lw) });
            parts.push(PT.text(cv, L, lw, show(e.best.per100) + ' ' + unit + (e.best.gear ? ', best in gear ' + e.best.gear : ''), ink(), 'bold'));
            parts.push(PT.text(cv, L, lw, ECO.SCOPE[e.scope], ink(SOFT)));
            const v = m.v.speed, b = isNum(v) ? e.bands.filter((q) => v >= q.v && v < q.v + BAND)[0] : null;
            if (b) {
                const more = (b.per100 / e.best.per100 - 1) * 100, same = b === e.best;
                parts.push({ h: 14, draw: (y) => UI.ambLine(cv, L, y + 8, lw) });
                parts.push(PT.text(cv, L, lw, 'At your speed now', ink(0.6)));
                parts.push(PT.text(cv, L, lw, show(b.per100) + ' ' + unit + (same ? ', the best there is' : ', ' + Math.max(1, Math.round(more)) + ' % more fuel'), same ? ink() : UI.stateInk('warm'), 'bold'));
                if (b.gear && isNum(m.v.gear) && b.gear !== m.v.gear) parts.push(PT.text(cv, L, lw, 'Gear ' + b.gear + ' burned least here.', ink(SOFT)));
            }
        } else {
            parts.push({ h: 64, draw: (y) => text(cv, 'Still learning', L - 2, y + 52, 48, ink(0.6), { font: UI.thin(cv, 'Still learning', 48) }) });
            parts.push(PT.text(cv, L, lw, 'Hold a steady speed for a few minutes at different speeds, with the engine warm and Datalog on the screen.', ink(SOFT)));
            parts.push(PT.text(cv, L, lw, 'Speeds still needed: ' + e.learning, UI.stateInk('warm'), 'bold'));
        }
        lane(cv, 'dleco|answer', L, T0 + 36, lw, B - fh - 8 - T0 - 36, parts);
        // right, top: what each steady speed burned, a fine bar a speed; the best one in the ambient light
        const x = L + lw + 50, w = R - x, kinds = ['slope', 'temp', 'mode'].filter((k) => e.change.some((c) => c.kind === k));
        const rowsMost = kinds.reduce((a, k) => Math.max(a, Math.min(4, e.change.filter((c) => c.kind === k).length)), 0), h2 = kinds.length ? 86 + rowsMost * 42 : 110, y2 = Math.max(T0 + 250, B - h2), h1 = y2 - T0 - 8;
        caps(cv, x, T0 + 22, 'Fuel use at a steady speed, ' + unit, INFO.economyBars);
        let bs = e.bands;
        const most = Math.max(5, Math.min(13, Math.floor(w / 64)));
        if (bs.length > most) { const i = e.best ? bs.indexOf(e.best) : 0, a = Math.max(0, Math.min(bs.length - most, i - Math.floor(most / 3))); bs = bs.slice(a, a + most); }
        if (!bs.length) fit(cv, 'Nothing yet. A speed shows after 1 km at it.', x, T0 + 84, 22, ink(SOFT), w);
        else {
            const vals = bs.map((b) => burn(b.per100)).map((q) => (isNum(q) ? q : 0)), top = Math.max.apply(null, vals) * 1.05 || 1, gears = bs.some((b) => b.gear);
            const from = 'From this speed on, ' + U.speedU, FR = linesOf(cv, from, 22, w);
            fit(cv, from, x, T0 + 60, 22, ink(0.6), w);
            const y0 = T0 + 60 + (FR.lines.length - 1) * FR.pitch + 42, base = T0 + h1 - (gears ? 64 : 36), room2 = Math.max(20, base - y0), pitch = Math.min(96, w / bs.length);
            bs.forEach((b, i) => {
                const cx = x + i * pitch + pitch / 2, bh = Math.max(4, UI.glide('dleco|' + b.v, vals[i] / top) * room2), on = e.best && b.v === e.best.v, here = isNum(m.v.speed) && m.v.speed >= b.v && m.v.speed < b.v + BAND;
                if (on) cv.roundRect(cx - 8, base - bh, 16, bh, 8, UI.amb(0.25));
                cv.roundRect(cx - 3, base - bh, 6, bh, 3, on ? UI.amb(1, true) : ink(here ? 0.95 : 0.4));
                cv.text(show(b.per100), cx, base - bh - 10, 22, on ? UI.ambPale() : ink(here ? 1 : SOFT), { font: on || here ? 'bold' : 'label', align: 'center', literal: true });
                cv.text(String(Math.round(U.speed(b.v))), cx, base + 28, 22, ink(here ? 1 : SOFT), { font: here ? 'bold' : 'label', align: 'center', literal: true });
                if (b.gear) cv.text('G' + b.gear, cx, base + 56, 22, ink(0.5), { align: 'center', literal: true });
            });
            cv.fillRect(x, base, w, 1, ink(0.2));
        }
        // right, bottom: what else changes it, at the best speed
        cv.fillRect(x, y2, w, 1, ink(0.14));
        caps(cv, x, y2 + 34, 'What changes it', INFO.economyChange);
        if (!kinds.length) { fit(cv, 'Shows once the best speed was driven on another slope, at another temperature or in another driving mode.', x, y2 + 70, 22, ink(0.6), w); return; }
        const G = 36, cw = Math.floor((w - (kinds.length - 1) * G) / kinds.length), t5 = Math.round(U.temp(5)), t20 = Math.round(U.temp(20));
        const names = { c: 'Under ' + t5 + ' ' + U.tempU, m: t5 + ' to ' + t20 + ' ' + U.tempU, w: 'Over ' + t20 + ' ' + U.tempU };
        kinds.forEach((k, i) => {
            const cx = x + i * (cw + G), rws = e.change.filter((c) => c.kind === k);
            if (ECO.ORDER[k]) rws.sort((a, b) => ECO.ORDER[k].indexOf(a.key) - ECO.ORDER[k].indexOf(b.key)); else rws.sort((a, b) => a.per100 - b.per100);
            const parts2 = [PT.text(cv, cx, cw, ECO.KIND[k], ink(0.6), 'bold')];
            rws.slice(0, 4).forEach((q) => {
                const nm = k === 'slope' ? ECO.SLOPES[q.key] : k === 'temp' ? names[q.key] : q.key, vt = show(q.per100), vw = cv.textWidth(vt, 22, { font: 'bold', literal: true }), NL = linesOf(cv, nm, 22, cw - vw - 14), h = 14 + NL.lines.length * NL.pitch;
                parts2.push({ h: h, draw: (yy) => { fit(cv, nm, cx, yy + 28, 22, ink(SOFT), cw - vw - 14); text(cv, vt, cx + cw - vw, yy + 28, 22, ink(), { font: 'bold' }); cv.fillRect(cx, yy + h - 1, cw, 1, ink(0.12)); } });
            });
            lane(cv, 'dleco|' + k, cx, y2 + 40, cw, B - y2 - 40, parts2);
        });
    }

    /* ---------- Fuel mix: the ethanol in the tank, what to fill for the share wanted, the stations ---------- */

    let stForget = 0;
    function fuelPage(cv, m) {
        if (m.ui.fuelView === 'stations') { stationsPage(cv, m); return; }
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, U = units(m), lw = Math.min(480, Math.round((R - L) * 0.38)), GAL = X.GAL;
        const vol = (l) => (U.imp ? (l / GAL).toFixed(1) + ' gal' : l.toFixed(1) + ' l');
        const inp = X.fuelInputs(m), res = X.FM.blend(inp), eth = X.ethanolNow(m);
        caps(cv, L, T0 + 22, 'Ethanol in the tank', INFO.ethanol);
        const parts = [];
        if (eth != null) {
            const fromMhd = !(m.has('ethanol') && isNum(m.v.ethanol));
            parts.push({ h: 104, draw: (y) => {
                const tx = 'E' + Math.round(UI.glide('dleth', eth));
                cv.text(tx, L - 3, y + 76, 84, ink(), { font: UI.thin(cv, tx, 84), literal: true });
                text(cv, eth.toFixed(1) + ' %', L + lw, y + 76, 24, ink(SOFT), { font: 'bold', align: 'right' });
                level(cv, L, y + 92, lw, eth / 100);
            } });
            parts.push(PT.text(cv, L, lw, fromMhd ? X.mhdLine(m.ui.mhd) : 'Read from the engine unit (an ethanol sensor or a flex fuel kit).', ink(0.6)));
        } else {
            parts.push({ h: 84, draw: (y) => text(cv, '--', L - 3, y + 76, 84, ink(0.5), { font: UI.thin(cv, '--', 84) }) });
            parts.push(PT.text(cv, L, lw, m.ui.mhd ? X.mhdLine(m.ui.mhd) : m.has('ethanol') ? 'The engine unit has not sent the share yet.' : 'This engine does not report the ethanol share. Set what is in the tank in the calculator.', ink(SOFT)));
        }
        // the result of the calculator, under it
        parts.push({ h: 14, draw: (y) => UI.ambLine(cv, L, y + 8, lw) });
        parts.push(PT.text(cv, L, lw, inp.to < 100 ? 'To have E' + Math.round(inp.target) + ' with the tank at ' + inp.to + ' %' : 'To fill up to E' + Math.round(inp.target), ink(SOFT)));
        if (res.reach === 'full') parts.push(PT.text(cv, L, lw, inp.to < 100 ? 'Nothing to add for that level.' : 'The tank is full.', ink(), 'bold'));
        else {
            parts.push({ h: 48, draw: (y) => { text(cv, 'E85', L, y + 34, 24, UI.ambPale(), { font: 'bold' }); text(cv, vol(res.e85), L + lw, y + 34, 30, UI.ambPale(), { font: 'bold', align: 'right' }); cv.fillRect(L, y + 47, lw, 1, ink(0.12)); } });
            parts.push({ h: 48, draw: (y) => { text(cv, 'Petrol', L, y + 34, 24, ink(), { font: 'bold' }); text(cv, vol(res.petrol), L + lw, y + 34, 30, ink(), { font: 'bold', align: 'right' }); cv.fillRect(L, y + 47, lw, 1, ink(0.12)); } });
        }
        const note = res.reach === 'low' ? 'Already over the target: petrol only gets closest.' : res.reach === 'high' ? 'E85 only cannot reach the target.' : '';
        parts.push(PT.text(cv, L, lw, 'Mix after: E' + Math.round(res.result) + (note ? '. ' + note : ''), res.reach === 'ok' || res.reach === 'full' ? ink(0.6) : UI.stateInk('warm')));
        lane(cv, 'dlfuel|tank', L, T0 + 30, lw, B - T0 - 30, parts);
        // right: the inputs, each a slider under its name
        const x = L + lw + 50, w = R - x;
        caps(cv, x, T0 + 22, 'E85 blend calculator', INFO.blend);
        // what each station's E85 held: only where the share can be read
        if (m.isDemo() || eth != null || m.has('ethanol') || m.setting('e85Stations') === true) UI.quietAction(cv, R, T0, 'Stations', () => { m.ui.fuelView = 'stations'; }, 'p96button|dlstations');
        const set = (k, val) => { if (m.settings) m.settings.set(k, val); }, tank = Number(m.setting('tankSize')) || 60;
        // the same row as in Settings: stored in litres, shown and set in whole gallons for Imperial
        const tr = X.APP_ROWS.filter((q) => q.key === 'tankSize')[0], mu = X.UNITS.rowIn(tr, m.setting('units')), row = mu ? mu.row : tr, shown = mu ? mu.show(tank) : tank, f = m.ui.fuel;
        const ins = [{ name: 'Fuel tank', value: Math.round(shown), unit: row.unit, min: row.min, max: row.max, step: row.step, key: 'dlfuel|tank|' + row.unit, on: (nv) => set('tankSize', mu ? mu.store(nv) : nv) }]
            .concat(X.FUEL_IN.map((q) => (q[0] === 'now' && inp.sensor ? { name: q[1], fixed: 'from the engine' } : { name: q[1], value: f[q[0]], unit: '%', min: q[3], max: q[4], step: q[5], key: 'dlfuel|' + q[0], on: (nv) => { f[q[0]] = nv; } })));
        // the fuel quality the engine adapted to, at the foot: the raw numbers as the engine unit sends them, once it did
        const fq = m.v.fuelQ, fa = m.v.fuelAdapt, qt = fq || isNum(fa) ? ['Fuel quality adapted to: ' + (isNum(fa) ? 'raw ' + fa : '--')].concat(fq ? ['History as sent: ' + fq.entries.map((q) => q.q).join('  ') + ', counters ' + fq.counts.join(', ')] : []) : [];
        let qh = 0;
        qt.map((q) => linesOf(cv, q, 22, w)).forEach((Q) => { qh += Q.lines.length * Q.pitch + 2; });
        { let qy = B - qh + 22; qt.forEach((q, i) => { fit(cv, q, x, qy, 22, ink(i ? 0.6 : SOFT), w); qy += linesOf(cv, q, 22, w).lines.length * 28 + 2; }); }
        const avail = B - T0 - 46 - (qh ? qh + 6 : 0), RH0 = 92, per = Math.max(1, Math.floor(avail / RH0)), cols = Math.max(1, Math.min(w >= 620 ? 3 : 1, Math.ceil(ins.length / per))), G = 44, cw = Math.floor((w - (cols - 1) * G) / cols), rowsN = Math.ceil(ins.length / cols);
        const vwOf = (q) => cv.textWidth(UI.litText(q.fixed ? q.fixed : q.value + ' ' + q.unit), 22, { font: 'bold', literal: true });
        const ex = (ins.reduce((a, q) => Math.max(a, linesOf(cv, q.name, 22, cw - vwOf(q) - 14).lines.length), 1) - 1) * 28;      // a name on two lines moves every slider down
        const one = (q, cx, y0) => {
            const vt = q.fixed ? q.fixed : q.value + ' ' + q.unit, vw = vwOf(q), y = y0 + ex;
            fit(cv, q.name, cx, y0 + 30, 22, ink(SOFT), cw - vw - 14);
            text(cv, vt, cx + cw - vw, y0 + 30, 22, q.fixed ? UI.ambPale() : ink(), { font: 'bold' });
            if (!q.fixed) UI.slide(cv, cx + 8, y + 62, cw - 16, q.value, { min: q.min, max: q.max, step: q.step, key: q.key, onChange: q.on });
        };
        const RH = RH0 + ex;
        if (rowsN * RH <= avail) ins.forEach((q, i) => one(q, x + Math.floor(i / rowsN) * (cw + G), T0 + 46 + (i % rowsN) * Math.min(112 + ex, Math.floor(avail / rowsN))));
        else {
            const parts2 = [];
            for (let i = 0; i < rowsN; i++) parts2.push({ h: RH, draw: (y) => { for (let c = 0; c < cols; c++) { const q = ins[i + c * rowsN]; if (q) one(q, x + c * (cw + G), y); } } });
            lane(cv, 'dlfuel|in', x, T0 + 46, w, avail, parts2);
        }
    }
    function stationsPage(cv, m) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, U = units(m), s = m.stations(), on = m.isDemo() || m.setting('e85Stations') === true, now = m.lastT || Date.now(), GAL = X.GAL;
        const lw = Math.round((R - L) * 0.56), x = L + lw + 50, w = R - x, list = on ? s.list() : [];
        caps(cv, L, T0 + 22, 'E85 stations', INFO.stations);
        const head = !list.length ? (on ? 'No E85 fill measured yet. Fill 15 litres or more, then drive with Datalog on the screen.'
            : 'Off. Turned on, Datalog remembers where you filled E85 and works out what it really held. The places stay in the car.') : 'Tap a station to use its share in the calculator.';
        const HL = linesOf(cv, head, 22, lw);
        fit(cv, head, L, T0 + 64, 22, ink(list.length ? 0.6 : SOFT), lw);
        const y0 = T0 + 64 + (HL.lines.length - 1) * HL.pitch + 16;
        lane(cv, 'dlst|list', L, y0, lw, B - y0, list.map((q) => {
            const nm = 'Station ' + q.id + (q.km === null ? '' : ', ' + (U.mph ? (q.km * 0.621371).toFixed(1) + ' miles' : q.km.toFixed(1) + ' km') + ' away');
            const sub = q.n + (q.n === 1 ? ' fill' : ' fills') + ', last ' + X.dayName(q.last, now) + (q.n > 1 ? ', from E' + Math.round(q.lo) + ' to E' + Math.round(q.hi) : '');
            const rw = 230, NL = linesOf(cv, nm, 22, lw - rw, 'bold'), SL = linesOf(cv, sub, 22, lw - rw), h = 18 + NL.lines.length * NL.pitch + SL.lines.length * SL.pitch + 8;
            return { h: h, draw: (y) => {
                fit(cv, nm, L, y + 36, 22, ink(), lw - rw, { font: 'bold' });
                fit(cv, sub, L, y + 36 + NL.lines.length * NL.pitch, 22, ink(SOFT), lw - rw);
                const et = '+/- ' + Math.max(1, Math.round(q.err)) + ' %', ew = text(cv, et, L + lw, y + 44, 22, ink(0.6), { align: 'right' });
                text(cv, 'E' + Math.round(q.avg), L + lw - ew - 18, y + 48, 36, UI.ambPale(), { font: 'bold', align: 'right' });
                cv.fillRect(L, y + h - 1, lw, 1, ink(0.12));
                if (cv.target) cv.target(L - 6, y, lw + 12, h, () => { X.fuelInputs(m); m.ui.fuel.e85 = Math.max(50, Math.min(100, Math.round(q.avg))); m.ui.fuelView = null; }, 'dlstation|' + q.id, 16);
            } };
        }));
        // the newest fill
        caps(cv, x, T0 + 22, 'Last fill', INFO.stations);
        UI.quietAction(cv, R, T0, 'Back', () => { m.ui.fuelView = null; }, 'p96button|dlstback');
        const f = on ? s.last() : null, vol = (l) => (U.imp ? (l / GAL).toFixed(0) + ' gal' : l.toFixed(0) + ' l');
        let fy = B - 48;
        if (!m.isDemo()) {
            const k = actL(cv, x, fy, on ? 'Turn off' : 'Turn on', () => { if (m.settings) m.settings.set('e85Stations', !on, 'user'); }, 'p96button|dlston');
            const sure = now - stForget < 5000 && now >= stForget;          // forgetting asks for a second tap within 5 s
            if (s.fills.length) actL(cv, x + k + 12, fy, sure ? 'Tap again' : 'Forget all', () => { if (sure) { s.clear(); stForget = 0; } else stForget = now; }, 'p96button|dlstforget');
            fy -= 56;
        }
        if (!f) { fit(cv, 'No fill seen yet.', x, T0 + 84, 22, ink(SOFT), w); return; }
        const good = f.state === 'ok' && !f.out, tx = isNum(f.share) ? 'E' + Math.round(f.share) : '--';
        cv.text(tx, x - 3, T0 + 116, 72, good ? ink() : ink(0.5), { font: UI.thin(cv, tx, 72), literal: true });
        const parts = [PT.text(cv, x, w, X.dayName(f.at, now) + ' ' + X.clock(f.at) + ', about ' + vol(f.to - f.from) + ' added', ink(SOFT)), PT.text(cv, x, w, f.out ? 'Left out of the average.' : X.FILL_WORDS[f.state] || '', ink(0.6))];
        if (f.state === 'ok') parts.push({ h: 56, draw: (y) => actL(cv, x, y + 8, f.out ? 'Count it' : 'Leave it out', () => s.leaveOut(), 'p96button|dlstout') });
        lane(cv, 'dlst|last', x, T0 + 128, w, fy + 44 - T0 - 128, parts);
    }

    return { Bottleneck: bottleneckPage, Engine: enginePage, Efficiency: economyPage, 'Fuel mix': fuelPage, Log: logPage, Compare: comparePage, Clips: clipsPage, Dyno: dynoPage, Shifts: shiftsPage, Correction: correctionPage, xDrive: xdrivePage, Steering: steeringPage, Incline: inclinePage, Now: nowPage, 'Warm-up': warmPage, Boost: boostPage, Temps: tempsPage, Runs: runsPage, Tyres: tyresPage };
};
