// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Electric in the black look: the battery's charge large beside the car, every other value as a figure with its name
 * over it and its words under it, fine columns and fine lines, no boxes. By day the same pages on the light page.
 *
 * Only the drawing is new. Every value and word is the one the other themes' pages have (pages.js gives its own
 * helpers in X), so nothing is read or counted here that is not read or counted there.
 */
module.exports = function (X) {
    const UI = X.UI, C = UI.C, M = X.M, A = X.A, E = X.E, INFO = X.INFO;
    const { ink, SOFT, room, text, fit, linesOf, caps, PT, lane, stateRow, heroCar } = UI.blackParts;
    const isNum = M.isNum, f = X.f, KM = X.KM, dist = X.dist, deg = X.deg, hm = X.hm, money = X.money, U = () => X.U();
    const rule = (cv, x, y, w) => cv.fillRect(x, y, w, 1, ink(0.12));
    const lv = (c) => (c === 'bad' || c === 'warm' ? c : null);
    /** A part's name as a lane part, with its info. */
    const head = (cv, x, title, inf) => ({ h: 48, draw: (y) => {
        const w = caps(cv, x, y + 34, title);
        if (inf) { UI.infoIcon(cv, x + w + 22, y + 28); UI.infoTarget(cv, x + w, y + 4, 46, 44, inf); }
    } });
    /** The page's name at the top of a column, with its info a full press area. */
    function top(cv, x, y, title, inf) {
        const w = caps(cv, x, y + 26, title);
        if (inf) { UI.infoIcon(cv, x + w + 22, y + 20); UI.infoTarget(cv, x + w, y - 4, 46, 48, inf); }
    }
    function cols(part) {
        const r = room(), lw = Math.round((r.R - r.L) * part);
        return { T0: r.T0, B: r.B, L: r.L, R: r.R, lw: lw, x1: r.L + lw + 44, rw: r.R - r.L - lw - 44 };
    }
    /** Words in the middle of a room: nothing to show yet. */
    function waiting(cv, x, y, w, h, title, sub) {
        const T1 = linesOf(cv, title, 30, w, 'light'), my = y + h / 2 - (sub ? 30 : 0);
        fit(cv, title, x + w / 2, my, 30, ink(0.7), w, { font: 'light', align: 'center' });
        if (sub) fit(cv, sub, x + w / 2, my + T1.lines.length * T1.pitch + 6, 22, ink(SOFT), w, { align: 'center' });
    }
    /** Figures two to a row as lane parts. */
    const rows2 = (cv, x, w, gs) => { const out = []; for (let i = 0; i < gs.length; i += 2) out.push(PT.rowOf(x, w, gs.slice(i, i + 2).map((g) => (xx, ww) => PT.figure(cv, xx, ww, g)))); return out; };
    // a cost never stands as a bare number: with no currency chosen in Settings the word says what it is
    const cost = (v) => (X.CUR().code ? money(v) : 'cost ' + money(v));
    const num = (v, d) => (isNum(v) ? v.toFixed(d || 0) : null);

    /** The battery as a fine capsule: filled to soc, a line where the engine starts. */
    function capsule(cv, x, y, w, h, soc, mark, c) {
        const at = (q) => x + 4 + (w - 8) * Math.max(0, Math.min(100, q)) / 100;
        cv.strokeRoundRect(x, y, w, h, h / 2, 2, ink(0.5));
        cv.roundRect(x + w + 5, y + h * 0.3, 6, h * 0.4, 3, ink(0.5));
        const x1 = at(soc);
        if (x1 - x > 12) cv.roundRect(x + 5, y + 5, x1 - x - 5, h - 10, (h - 10) / 2, c);
        if (isNum(mark) && mark > 0) cv.fillRect(at(mark) - 1, y - 8, 3, h + 16, UI.stateInk('warm'));
    }

    // today's driving as one figure: the km (an electric car) or the electric share (a hybrid)
    function todayFig(S) {
        const c = UI.T.carTime(S.now), day0 = UI.T.fromCar(new Date(c.getFullYear(), c.getMonth(), c.getDate()).getTime());
        const today = S.drives ? S.drives.since(day0) : null;
        return S.kind === 'bev'
            ? { head: 'Today', value: today ? num(U().dist(today.km), 1) : null, unit: U().distU, info: INFO.share, sub: today ? f(today.kwh, 1) + ' kWh, ' + today.n + (today.n === 1 ? ' drive' : ' drives') : '' }
            : { head: 'Today electric', value: today ? num(today.share, 0) : null, unit: '%', info: INFO.share, sub: today ? f(U().dist(today.evKm), 1) + ' of ' + dist(today.km, 1) + ', ' + today.starts + ' engine starts' : '' };
    }

    // the battery's power now with its last two minutes
    function powerNow(S) {
        const v = S.v;
        if (!S.has('kw')) return { head: 'Power now', words: 'reading', info: INFO.power };
        const fl = M.flowOf(v.kw, isNum(v.speed) && v.speed > 3);
        return { head: 'Power now', value: num(v.kw, 1), unit: 'kW', info: INFO.power, spark: S.kwHist, minSpan: 10, sparkNote: '-2 min',
            sub: { drive: 'driving', regen: 'regen', charge: 'charging', idle: 'idle' }[fl] || '', ink: fl === 'charge' ? UI.stateInk('ok') : null };
    }

    /* ---------- Range ---------- */

    /** Charging now (power, time to the target, range added) or the last charge, as a figure. */
    function chargeNow(S) {
        const v = S.v, c = S.charge, now = S.now;
        if (S.charging) {
            const target = Number(S.settings.target) || 80, eta = M.chargeEta(v.soc, target, -v.kw, S.kpp);
            const added = c && c.open ? '+' + f(c.to - c.from) + ' %, +' + KM((c.to - c.from) * (S.est ? S.est.kpp : 0)) : '';
            return { head: 'Charging now', value: num(-v.kw, 1), unit: 'kW', info: INFO.lastCharge, ink: UI.stateInk('ok'),
                sub: (isNum(eta) ? hm(eta) + ' to ' + target + ' %' + (v.soc > 75 || target > 80 ? ' (estimate)' : '') : 'to ' + target + ' %') + (added ? ', ' + added : '') };
        }
        if (!c) return { head: 'Last charge', words: 'No charge yet', sub: 'Charges show once the charge rises while the car stands.', info: INFO.lastCharge };
        const kmAdded = (c.to - c.from) * (S.est ? S.est.kpp : 0);
        return { head: c.open ? 'Charging' : 'Last charge', value: '+' + f(c.to - c.from), unit: '%', info: INFO.lastCharge,
            sub: f(c.kwh, 1) + ' kWh, +' + KM(kmAdded) + ', ' + (c.open ? 'still rising' : X.ago(now - c.toT)) };
    }
    /** The charge: the number large, the battery under it with the engine's start marked, the mode beside it. */
    function chargeBlock(cv, S, L, T0, lw, B, label, inf, note) {
        const v = S.v, soc = label ? v.b48.soc : v.soc;
        top(cv, L, T0, label || 'Charge', inf || INFO.charge);
        const low = !label && soc <= S.reserve + 3, col = low ? UI.stateInk('warm') : ink();
        const fs = Math.round(Math.max(96, Math.min(150, (B - T0) * 0.27))), fy = T0 + 44 + Math.round(fs * 0.8);
        const nw = cv.text(f(soc), L - 2, fy, fs, col, { font: 'light', literal: true });
        cv.text('%', L + nw + 10, fy, 40, low ? col : ink(SOFT), { font: 'label', literal: true });
        if (low) UI.stateSign(cv, 'warm', L + nw + 76, fy - 28, 26);
        if (!label && S.has('mode')) {
            // the driving mode beside the number; set by Electric, not by the driver: said under it
            const m = v.mode, rx = L + lw, by = v.modeBy === 'control' && m.name === 'Battery Control' || v.modeBy === 'sport' && m.sport;
            const mw = Math.ceil(cv.textWidth(UI.litText(m.name), 30, { font: 'light', literal: true }));
            text(cv, m.name, rx, T0 + 82, 30, m.electric ? UI.stateInk('ok') : m.sport ? UI.stateInk('warm') : ink(), { font: 'light', align: 'right' });
            if (by) text(cv, 'by Electric', rx, T0 + 112, 22, ink(SOFT), { align: 'right' });
            UI.infoTarget(cv, rx - Math.max(mw, 120), T0 + 48, Math.max(mw, 120), 52, INFO.mode);
        }
        let y = fy + 30;
        const bh = 34, bw = lw - 14;
        capsule(cv, L, y, bw, bh, soc, !label && S.kind === 'phev' ? S.reserve : null, low ? UI.stateInk('warm') : UI.levelInk());
        y += bh + 34;
        [0, 50, 100].forEach((q) => text(cv, q + ' %', L + 4 + (bw - 8) * q / 100, y, 22, ink(SOFT), { align: q === 0 ? 'left' : q === 100 ? 'right' : 'center' }));
        y += 34;
        const line = note || (S.kind === 'phev' ? 'engine starts at ' + f(S.reserve) + ' %' : S.reserve > 0 ? 'range counts to ' + f(S.reserve) + ' %' : 'range counts to empty');
        y += fit(cv, line, L, y, 22, !label && S.kind === 'phev' ? UI.stateInk('warm') : ink(SOFT), lw) * 28;
        if (!label && v.socCar) y += fit(cv, 'from the car, not confirmed', L, y, 22, ink(SOFT), lw) * 28;
        return y;
    }
    function range(cv, S) {
        const k = cols(0.44), T0 = k.T0, B = k.B, L = k.L, lw = k.lw;
        if (S.kind === 'unknown') {
            top(cv, L, T0, 'This car', INFO.charge);
            waiting(cv, L, T0 + 30, k.R - L, B - T0 - 30, 'Looking for the car\'s battery', 'Electric asks the battery unit once the car is awake. Values appear as it answers.');
            return;
        }
        if (!S.has('soc')) { top(cv, L, T0, 'Charge', INFO.charge); waiting(cv, L, T0 + 30, lw, B - T0 - 30, 'reading'); }
        else {
            const y = chargeBlock(cv, S, L, T0, lw, B), ch = B - y;
            if (ch >= 130) heroCar(cv, L + lw / 2, y + ch / 2 - 8, Math.min(lw * 0.8, ch * 1.9), 'side', {});
        }
        const v = S.v, e = S.est || {}, gs = [];
        if (!S.has('soc')) gs.push({ head: 'Electric range', words: 'reading', info: INFO.range });
        else {
            const spread = isNum(e.lo) && isNum(e.hi) ? Math.round(U().dist(e.lo)) + ' to ' + KM(e.hi) : '';
            gs.push({ head: 'Electric range', value: num(U().dist(e.mid), 0), unit: U().distU, info: INFO.range, level: isNum(e.mid) && e.mid < 5 ? 'warm' : null,
                sub: (e.learned ? 'learned from your driving' : 'estimate for ' + deg(v.outside)) + (spread ? ', ' + spread : '') });
        }
        if (v.climate === null || v.climate === undefined) gs.push({ head: 'Climate', value: num(e.auxKw, 1), unit: 'kW', sub: 'climate state not reported', info: INFO.climate });
        else gs.push({ head: 'Climate', value: num(e.auxKw, 1), unit: 'kW', info: INFO.climate,
            sub: v.climate === false ? 'off: the car\'s electrics only' : (v.climate === 'ac' ? 'on with A/C' : 'on') + (isNum(e.climateKm) ? ', costs ' + KM(e.climateKm) : '') + (e.auxLearned ? ', learned' : ', typical') });
        const stored = M.storedKwh(S.kind, v.soc, S.newKwh, S.soh, v.usable, v.stored), holds = M.holdsKwh(S.kind, S.newKwh, S.soh, v.usable);
        if (!isNum(stored)) gs.push({ head: 'Energy', words: 'reading', info: INFO.energy });
        else gs.push({ head: 'Energy', value: num(stored, 1), unit: 'kWh', info: INFO.energy, sub: 'of ' + f(holds, 1) + ' kWh full' + (isNum(S.soh) ? ', health ' + f(S.soh) + ' %' : '') });
        gs.push(chargeNow(S));
        // the room under them: the power now and today's driving, the same figures as on Energy and Drives
        gs.push(powerNow(S), todayFig(S));
        lane(cv, 'elrange', k.x1, T0 - 8, k.rw, B - T0 + 8, rows2(cv, k.x1, k.rw, gs));
    }

    /* ---------- Drives ---------- */

    function drives(cv, S) {
        const k = cols(0.46), T0 = k.T0, B = k.B, L = k.L, lw = k.lw, d = S.drives ? S.drives.latest() : null, bev = S.kind === 'bev';
        top(cv, L, T0, !d || S.drives.cur ? 'This drive' : 'Last drive', INFO.drive);
        if (!d) waiting(cv, L, T0 + 30, lw, B - T0 - 30, 'No drive yet', 'A drive starts when the car moves.');
        else {
            const cost = M.driveCost(d, S.settings.price, bev ? null : S.settings.fuelPrice, bev ? null : S.v.fuelAvg);
            const km = dist(d.km, 1).split(' '), nw = cv.text(km[0], L - 2, T0 + 108, 76, ink(), { font: 'light', literal: true });
            const uw = text(cv, km[1], L + nw + 10, T0 + 108, 26, ink(SOFT));
            text(cv, 'Distance', L + nw + 10 + uw + 18, T0 + 108, 22, ink(SOFT));
            const rows = [];
            if (!bev) {
                rows.push(['On electricity', dist(d.evKm, 1) + ', ' + f(M.shareOf(d)) + ' %', UI.stateInk('ok')]);
                // how long the engine ran, of the drive's own minutes; a drive saved before this was counted has none
                const ran = isNum(d.ms) && d.ms >= 60000 && d.engMs > 0 ? ', ' + Math.max(1, Math.round(d.engMs / 60000)) + ' of ' + Math.round(d.ms / 60000) + ' min' : '';
                rows.push(['Engine', dist(d.km - d.evKm, 1) + ran + ', ' + d.starts + (d.starts === 1 ? ' start' : ' starts') + (d.cold ? ', ' + d.cold + ' cold' : '') + (d.unwarm ? ', ' + d.unwarm + ' stopped before warm' : '')
                    + (d.left ? ', ' + d.left + ' with charge left' : '') + (d.atRes ? ', ' + d.atRes + ' at the reserve' : '')]);
                if (d.socs && d.socs.length) rows.push(['Charge at starts', d.socs.join(', ') + ' %']);
                if (d.temps && d.temps.length) rows.push(['At each start', d.temps.map((q) => 'oil ' + f(U().temp(q[0])) + ', coolant ' + f(U().temp(q[1]))).join('; ') + ' ' + U().tempU]);
            }
            const du = X.useOf(d.kwh, bev ? d.km : d.evKm);
            rows.push(['Battery used', f(d.kwh, 2) + ' kWh' + (isNum(du) ? ', ' + X.useText(du) + (bev ? '' : ' electric') : '')]);
            rows.push(['Regen', f(d.regen, 2) + ' kWh']);
            if (cost) rows.push(['Cost', money(cost.total) + (cost.fuelL !== null ? ' (fuel ' + f(cost.fuelL, 1) + ' l' + (cost.fuelMeasured ? ')' : ', estimate)') : '')]);
            const parts = rows.map((q) => PT.pairLines(cv, L, lw, q[0], q[1], { vc: q[2] || null }));
            if (d.hardCold) parts.push(stateRow(cv, L, lw, { lv: 'warm', name: 'The engine was revved high while still cold: gentler until it is warm' }));
            lane(cv, 'eldrive', L, T0 + 126, lw, B - T0 - 126, parts);
        }
        const x = k.x1, w = k.rw;
        const week = S.drives ? S.drives.since(S.now - 7 * 86400000) : null;
        const gs = [todayFig(S), bev
            ? { head: '7 days', value: week ? num(U().dist(week.km), 0) : null, unit: U().distU, info: INFO.share, sub: week ? f(week.kwh, 1) + ' kWh, regen ' + f(week.regen, 1) + ' kWh' : '' }
            : { head: '7 days electric', value: week ? num(week.share, 0) : null, unit: '%', info: INFO.share, sub: week ? f(U().dist(week.evKm), 0) + ' of ' + dist(week.km, 0) + ', ' + week.starts + ' engine starts' : '' }];
        const parts = rows2(cv, x, w, gs), used = parts.reduce((a, p) => a + p.h, 0);
        // the last drives: the electric share of each (a hybrid), or its use (an electric car), in the Units choice
        const list = S.drives ? S.drives.st.list.slice(-10) : [];
        parts.push(head(cv, x, bev ? 'Last drives, ' + X.useU() : 'Last drives, electric share', INFO.share));
        const bh = Math.max(190, B - T0 + 8 - used - 48 - 8);
        if (!list.length) parts.push({ h: bh, draw: (y) => waiting(cv, x, y, w, bh, 'Drives show here as you drive') });
        else {
            const vals = list.map((q) => (bev ? (q.km > 1 ? X.useOf(q.kwh, q.km) : null) : M.shareOf(q)));
            parts.push({ h: bh, draw: (y) => UI.fineBars(cv, x, y, w, bh - 6, { values: vals, min: 0, max: bev ? null : 100, unit: bev ? (U().miles ? 'mi' : 'kWh') : '%',
                labels: list.map((q) => dist(q.km, 0)), maxBar: 22, ticks: 4 }) });
        }
        lane(cv, 'eldrives', x, T0 - 8, w, B - T0 + 8, parts);
    }

    /* ---------- Efficiency ---------- */

    function efficiency(cv, S) {
        const k = cols(0.5), T0 = k.T0, B = k.B, L = k.L, lw = k.lw, bev = S.kind === 'bev', st = S.settings, use = X.use;
        const list = S.drives ? S.drives.st.list.concat(S.drives.cur ? [S.drives.cur] : []) : [];
        const days = M.effDays(list, S.now, UI.T.carTime).map(use);
        top(cv, L, T0, 'Last 30 days, ' + X.useU(), INFO.eff);
        if (!days.some(isNum)) waiting(cv, L, T0 + 30, lw, B - T0 - 30, 'No drives yet', 'Each day\'s use shows here as you drive.');
        else {
            const labels = days.map((x, i) => (i === 29 ? 'today' : i % 7 === 1 ? '-' + (29 - i) + ' d' : ''));
            // a hybrid's 100 km on electricity against petrol, each from its own drives; left out until one is known
            const cmp = bev ? {} : M.compareCost(list, st.price, st.fuelPrice), parts = [];
            if (isNum(cmp.el)) parts.push(['100 km on electricity', cost(cmp.el) + ', ' + X.useText(use(cmp.kwh100)), UI.stateInk('ok')]);
            if (isNum(cmp.petrol)) parts.push(['100 km on petrol', cost(cmp.petrol) + ', ' + f(cmp.l100, 1) + ' l', null]);
            const ps = parts.map((q) => PT.pairLines(cv, L, lw, q[0], q[1], { vc: q[2] })), low = ps.reduce((a, p) => a + p.h, 0);
            const bh = Math.max(180, B - T0 - 40 - low - 8);
            lane(cv, 'eleff', L, T0 + 36, lw, B - T0 - 36, [{ h: bh, draw: (y) => UI.fineBars(cv, L, y, lw, bh - 6, { values: days, min: 0, labels: labels, maxBar: 10, ticks: 4 }) }].concat(ps));
        }
        const month = list.filter((d) => d.end >= S.now - 30 * 86400000);
        const ef = M.efficiency(month, st.price, bev ? null : st.fuelPrice, bev ? null : S.v.fuelAvg), CUR = X.CUR(), per100 = CUR.code ? CUR.code + '/100 km' : 'cost per 100 km';
        const sum = ef.list.reduce((o, e) => { o.km += e.d.km; o.kwh += Math.max(0, e.d.kwh); o.cost += isNum(e.cost100) ? e.cost100 * e.d.km / 100 : 0; o.l += isNum(e.l100) ? e.l100 * e.d.km / 100 : 0; return o; }, { km: 0, kwh: 0, cost: 0, l: 0 });
        const driveSub = (e) => X.dateText(e.d.end) + ', ' + dist(e.d.km) + ', ' + (U().miles ? X.useText(use(e.kwh100)) : f(e.kwh100, 1) + ' kWh') + (isNum(e.l100) ? ', ' + f(e.l100, 1) + ' l' : '');
        const gs = [{ head: 'Cost per 100 km, 30 days', value: sum.km >= 2 ? num(sum.cost / sum.km * 100, CUR.d) : null, unit: CUR.code || undefined, info: INFO.eff,
            sub: sum.km < 2 ? 'no drives of 2 km or more' : U().miles
                ? X.useText(use(sum.kwh / sum.km * 100)) + (!bev && sum.l > 0 ? ', ' + f(sum.l / sum.km * 100, 1) + ' l per 100 km' : '') + ', ' + dist(sum.km)
                : f(sum.kwh / sum.km * 100, 1) + ' kWh' + (!bev && sum.l > 0 ? ' and ' + f(sum.l / sum.km * 100, 1) + ' l' : '') + ' per 100 km, ' + dist(sum.km) }];
        gs.push(ef.best ? { head: 'Cheapest drive', value: num(ef.best.cost100, CUR.d), unit: per100, info: INFO.eff, sub: driveSub(ef.best) } : { head: 'Cheapest drive', value: '--', info: INFO.eff });
        gs.push(ef.worst ? { head: 'Dearest drive', value: num(ef.worst.cost100, CUR.d), unit: per100, info: INFO.eff, sub: driveSub(ef.worst), ink: UI.stateInk('warm') } : { head: 'Dearest drive', value: '--', info: INFO.eff });
        if (bev) gs.push({ head: 'Regen, 30 days', value: num(month.reduce((a, d) => a + d.regen, 0), 1), unit: 'kWh', info: INFO.regen, sub: 'braking energy back in the battery' });
        else {
            const tk = S.tank || {};
            if (!isNum(tk.days)) gs.push({ head: 'Fuel in the tank', value: isNum(S.v.fuelL) ? num(S.v.fuelL, 0) : null, unit: 'l', info: INFO.fuel, sub: 'no refuel seen yet' });
            else gs.push({ head: 'Fuel in the tank', value: num(tk.days, 0), unit: tk.days === 1 ? 'day old' : 'days old', info: INFO.fuel, level: tk.note ? 'warm' : null,
                sub: tk.note ? 'time for a warm drive and a fresh tank' : f(tk.month, 1) + ' l used this month', subInk: tk.note ? UI.stateInk('warm') : null });
        }
        lane(cv, 'eleff2', k.x1, T0 - 8, k.rw, B - T0 + 8, rows2(cv, k.x1, k.rw, gs));
    }

    /* ---------- Energy ---------- */

    function energy(cv, S) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, W = r.R - r.L, v = S.v, en = S.energy || {};
        const kwhPerKm = S.est && S.est.perKm ? S.est.perKm * S.kpp : (S.kind === 'bev' ? 0.18 : 0.17);
        const gs = [];
        gs.push(powerNow(S));
        gs.push({ head: 'This drive', value: num(en.net, 2), unit: 'kWh', info: INFO.drive,
            sub: 'used ' + f(en.used, 2) + (isNum(en.climate) ? ', to the climate ' + f(en.climate, 2) : '') + ' kWh, peak ' + f(en.peak) + ' kW' });
        gs.push({ head: 'Regen', value: num(en.regen, 2), unit: 'kWh', info: INFO.regen, sub: 'worth ' + KM(M.regenKm(en.regen, kwhPerKm)) + ' of range, peak ' + f(en.peakRegen) + ' kW' });
        const topRow = PT.rowOf(L, W, gs.map((g) => (x, w) => PT.figure(cv, x, w, g)));
        // where the power goes now (seats and wheel not reported yet: '--', never 0 kW as if they were off)
        const e = S.est || {}, comfort = M.comfortRead(v.seats, v.wheel) ? M.comfortKw(v.seats, v.wheel) : null, base = 0.3;
        const clim = v.climate === false ? 0 : Math.max(0, (e.auxKw || 0) - base);
        const total = isNum(v.kw) ? Math.max(0, v.kw) : null, drive = isNum(total) ? Math.max(0, total - clim - (comfort || 0) - base) : null;
        const where = [['Driving', drive], ['Climate', clim], ['Seats and wheel', comfort], ['Car electrics', base]];
        const maxKw = Math.max(1, where.reduce((m, p) => Math.max(m, p[1] || 0), 0));
        const hw = Math.round((W - 44) * 0.46), bx = L + hw + 44, bw = W - hw - 44, bands = S.bands || [];
        const per100 = bands.map((b) => (isNum(b.pctPerKm) ? X.use(b.pctPerKm * S.kpp * 100) : null));
        const lowH = Math.max(48 + where.length * 46 + 8, B - T0 + 8 - topRow.h - 8);
        const low = { h: lowH, draw: (y) => {
            head(cv, L, 'Where the power goes', INFO.where).draw(y);
            where.forEach((p, i) => UI.blackParts.pair(cv, p[0], f(p[1], 1) + ' kW', L, y + 48 + i * 46, hw, { frac: isNum(p[1]) ? p[1] / maxKw : 0 }));
            head(cv, bx, 'Use per speed, ' + X.useU(), INFO.bands).draw(y);
            if (!per100.some(isNum)) waiting(cv, bx, y + 48, bw, lowH - 48, 'Learned as you drive on electricity');
            else UI.fineBars(cv, bx, y + 48, bw, lowH - 56, { values: per100, min: 0, maxBar: 26, ticks: 3,
                labels: bands.map((b) => (b.to ? (b.from ? X.kmh(b.from) + '-' + X.kmh(b.to) : 'to ' + X.kmh(b.to)) : 'over ' + X.kmh(b.from)) + ' ' + U().speedU) });
        } };
        lane(cv, 'elenergy', L, T0 - 8, W, B - T0 + 8, [topRow, low]);
    }

    /* ---------- Battery ---------- */

    function battery(cv, S) {
        const k = cols(0.6), T0 = k.T0, B = k.B, L = k.L, lw = k.lw, v = S.v;
        const cs = M.cellsOf(v.cells), no = (name) => (S.refused && S.refused(name) ? 'not reported' : 'reading'), mm = v.cellMinMax;
        if (!cs && mm) {
            top(cv, L, T0, 'Cells', INFO.cells);
            waiting(cv, L, T0 + 30, lw, B - T0 - 30, 'lowest ' + f(mm.min, 3) + ' V, highest ' + f(mm.max, 3) + ' V', 'spread ' + Math.round((mm.max - mm.min) * 1000) + ' mV. This car gives only its lowest and highest cell.');
        } else if (!cs) {
            top(cv, L, T0, 'Cells', INFO.cells);
            waiting(cv, L, T0 + 30, lw, B - T0 - 30, S.has('cellsAsked') ? 'Not reported' : 'reading', 'This car\'s battery unit gives no cell voltages that Electric knows.');
        } else {
            top(cv, L, T0, 'Cells: ' + cs.n + ', spread ' + cs.spread + ' mV', INFO.cells);
            const lo = Math.floor((cs.min - 0.01) * 100) / 100, hi = Math.ceil((cs.max + 0.005) * 100) / 100;
            // the lowest cell in the warm colour, the highest in the good one: told apart by the line under the chart too
            const inks = v.cells.map((x, i) => (i + 1 === cs.minAt ? UI.stateInk('warm') : i + 1 === cs.maxAt ? UI.stateInk('ok') : ink(0.5)));
            const labels = v.cells.map((x, i) => ((i + 1) % 16 === 0 || i === 0 ? String(i + 1) : ''));
            const said = 'lowest ' + f(cs.min, 3) + ' V (cell ' + cs.minAt + '), highest ' + f(cs.max, 3) + ' V (cell ' + cs.maxAt + ')', F = linesOf(cv, said, 22, lw);
            const sh = F.lines.length * F.pitch + 6;
            UI.fineBars(cv, L, T0 + 40, lw, B - T0 - 40 - sh - 8, { values: v.cells, min: lo, max: hi, unit: 'V', inks: inks, labels: labels, ticks: 3, maxBar: 8 });
            const sl = M.spreadLevel(cs.spread);
            fit(cv, said, L, B - sh + 22, 22, lv(sl) ? UI.stateInk(sl) : ink(SOFT), lw);
        }
        const b = v.batt || {}, gs = [];
        // the colour goes by the real °C
        if (S.has('batt')) gs.push({ head: 'Battery temperature', value: num(U().temp(b.avg), 0), unit: U().tempU, info: INFO.temp, level: b.max >= 45 ? 'bad' : b.max >= 38 || b.min <= 0 ? 'warm' : null,
            sub: 'cells ' + f(U().temp(b.min)) + ' to ' + deg(b.max) + (isNum(v.coolant) ? ', coolant ' + deg(v.coolant) : '') });
        else gs.push({ head: 'Battery temperature', words: no('cellT'), info: INFO.temp });
        const hist = (S.sohHist || []).map((q) => q[1]);
        if (isNum(S.soh)) gs.push({ head: 'State of health', value: num(S.soh, 0), unit: '%', info: INFO.health, level: S.soh >= 80 ? null : S.soh >= 70 ? 'warm' : 'bad',
            sub: 'holds ' + f(M.holdsKwh(S.kind, S.newKwh, S.soh, v.usable), 1) + ' kWh' + (hist.length > 1 ? ', ' + f(hist[0], 1) + ' % in ' + (S.sohHist[0][0] % 100) + '/' + Math.floor(S.sohHist[0][0] / 100) : ''),
            spark: hist.length > 1 ? hist : null, minSpan: 2, sparkNote: hist.length > 1 ? '-' + X.monthsOf(S.sohHist) + ' mo' : null });
        else gs.push({ head: 'State of health', words: no('soh'), info: INFO.health });
        const lm = v.limits || {};
        if (S.has('limits')) gs.push({ head: 'Limits now', value: num(lm.dischargeKw, 0), unit: 'kW out', info: INFO.limits, sub: 'in (charging, regen) ' + f(lm.chargeKw) + ' kW' });
        else gs.push({ head: 'Limits now', words: 'not reported', info: INFO.limits });
        lane(cv, 'elbatt', k.x1, T0 - 8, k.rw, B - T0 + 8, gs.map((g) => PT.figure(cv, k.x1, k.rw, g)));
    }

    /* ---------- Charges ---------- */

    function charges(cv, S) {
        const k = cols(0.52), T0 = k.T0, B = k.B, L = k.L, lw = k.lw, log = S.log || [];
        top(cv, L, T0, 'Charges', INFO.log);
        if (!log.length) waiting(cv, L, T0 + 30, lw, B - T0 - 30, 'No charge yet', 'Every charge is listed here with its kWh, km and cost.');
        else {
            // every charge, the newest first: the list moves with a finger
            const at = [0, lw * 0.5, lw * 0.64, lw * 0.82, lw], soft = ink(SOFT);
            UI.blackParts.cells(cv, ['When', 'Charge', 'kWh', 'Range', 'Cost'].map((h, i) => ({ t: h, at: at[i], right: i > 0, c: soft })), L, T0 + 36);
            rule(cv, L, T0 + 77, lw);
            lane(cv, 'ellog', L, T0 + 78, lw, B - T0 - 78, log.slice().reverse().map((c) => {
                const km = (c.to - c.from) * (S.est ? S.est.kpp : 0);
                return PT.cells(cv, L, lw, [{ t: X.dateText(c.toT), at: at[0] }, { t: f(c.from) + ' to ' + f(c.to) + ' %', at: at[1], right: true },
                    { t: f(c.kwh, 1), at: at[2], right: true, font: 'bold' }, { t: '+' + KM(km), at: at[3], right: true },
                    { t: money(M.chargeCost(c.kwh, S.settings.price)), at: at[4], right: true, font: 'bold', c: UI.stateInk('ok') }]);
            }));
        }
        const x = k.x1, w = k.rw, tot = S.totals || M.logTotals([], S.now, S.settings.price);
        const parts = rows2(cv, x, w, [
            { head: 'This month', value: num(tot.month.kwh, 1), unit: 'kWh', info: INFO.log, sub: tot.month.n + (tot.month.n === 1 ? ' charge, ' : ' charges, ') + cost(tot.month.cost) },
            { head: 'All time', value: num(tot.all.kwh, 0), unit: 'kWh', info: INFO.log, sub: tot.all.n + (tot.all.n === 1 ? ' charge, ' : ' charges, ') + cost(tot.all.cost) }]);
        const used = parts.reduce((a, p) => a + p.h, 0), last = log.length ? log[log.length - 1] : null, hasCurve = !!(last && last.curve && last.curve.length > 1);
        const labels = tot.days.map((q, i) => (i === 13 ? 'today' : i % 3 === 1 ? '-' + (13 - i) + ' d' : ''));
        // with a charge curve both drawings share the room that is left, so neither waits under the edge
        const note = hasCurve ? PT.text(cv, x, w, 'peak ' + f(last.peakKw, 1) + ', average ' + f(last.avgKw, 1) + ' kW' + (isNum(last.tMin) ? ', battery ' + f(U().temp(last.tMin)) + ' to ' + deg(last.tMax) : ''), ink()) : null;
        const room = B - T0 + 8 - used - 48, left = room - 48 - (note ? note.h : 0) - 6, ch = hasCurve ? Math.max(140, Math.round(left * 0.54)) : 0;
        const bh = hasCurve ? Math.max(124, left - ch) : Math.max(180, room - 8);
        parts.push(head(cv, x, 'Last 14 days, kWh', INFO.days));
        parts.push({ h: bh, draw: (y) => UI.fineBars(cv, x, y, w, bh - 6, { values: tot.days.map((q) => q || null), min: 0, max: Math.max(1, Math.max.apply(null, tot.days)), labels: labels, maxBar: 14, ticks: 3 }) });
        if (hasCurve) {
            const pts = last.curve, span = (pts[pts.length - 1][0] - pts[0][0]) / 60000, top0 = Math.max.apply(null, pts.map((q) => q[1])), nr = UI.niceRange(0, top0 || 1, 3), tk = [];
            for (let q = nr.lo; q <= nr.hi + nr.step / 2; q += nr.step) tk.push(Math.round(q * 100) / 100);
            parts.push(head(cv, x, 'Last charge, kW', INFO.curve));
            parts.push({ h: ch, draw: (y) => UI.fineChart(cv, x, y, w, ch - 8, { values: pts.map((q) => q[1]), min: 0, max: nr.hi, ticks: tk, fmt: (q) => String(q), left: '0', right: hm(span), xTicks: [{ at: 0.5, text: hm(span / 2) }] }) });
            parts.push(note);
        }
        lane(cv, 'elcharges', x, T0 - 8, w, B - T0 + 8, parts);
    }

    /* ---------- 48 V ---------- */

    function b48(cv, S) {
        const k = cols(0.4), T0 = k.T0, B = k.B, L = k.L, lw = k.lw, b = S.v.b48, dc = S.v.dc;
        if (!b) { top(cv, L, T0, '48 V battery', INFO.b48); waiting(cv, L, T0 + 30, k.R - L, B - T0 - 30, 'reading', 'The 48 V battery and the converter are asked once the car is awake.'); return; }
        const y = chargeBlock(cv, S, L, T0, lw, B, '48 V battery', INFO.b48, 'charge (unsure, not tried)'), ch = B - y;
        if (ch >= 130) heroCar(cv, L + lw / 2, y + ch / 2 - 8, Math.min(lw * 0.8, ch * 1.9), 'side', {});
        const kw = isNum(b.v) && isNum(b.a) ? b.v * b.a / 1000 : null, bl = E.batteryLevel(S.v.v12);
        const gs = [
            { head: 'Voltage', value: num(b.v, 1), unit: 'V', info: INFO.b48, sub: f(b.a, 1) + ' A, ' + f(kw, 2) + ' kW' + (isNum(b.a) ? (b.a < -1 ? ', charging' : b.a > 1 ? ', supplying' : ', idle') : '') },
            { head: 'State of health', value: num(b.soh, 0), unit: '%', info: INFO.b48, sub: 'temperature ' + deg(b.temp) + (isNum(b.capNow) ? ', ' + f(b.capNow, 1) + ' of ' + f(b.capNom, 1) + ' Ah' : '') },
            dc ? { head: 'Converter', value: M.dcMode(dc.mode), info: INFO.b48, sub: '12 V side ' + f(dc.v12, 1) + ' V, ' + f(dc.a12) + ' A' } : { head: 'Converter', words: 'reading', info: INFO.b48 },
            { head: '12 V battery', value: num(S.v.v12, 2), unit: 'V', level: lv(bl), sub: 'charged from the 48 V side', info: INFO.b48 },
        ];
        lane(cv, 'el48', k.x1, T0 - 8, k.rw, B - T0 + 8, rows2(cv, k.x1, k.rw, gs));
    }

    function none(cv) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, W = r.R - r.L, cx = L + W / 2, tw = Math.min(860, W - 80);
        top(cv, L, T0, 'This car', INFO.none);
        const words = 'Electric shows the battery of a plug-in hybrid, an electric car or a 48 V mild hybrid. This car answered with none, so there is nothing to show. The 12 V battery is in Health.';
        const F = linesOf(cv, words, 22, tw), block = 80 + 60 + F.lines.length * F.pitch, y = T0 + Math.max(40, (B - T0 - block) / 2);
        A.pack(cv, cx - 90, y, 180, 80, 0, ink(0.4));
        fit(cv, 'No high-voltage or 48 V battery', cx, y + 126, 30, ink(), W - 40, { font: 'light', align: 'center' });
        fit(cv, words, cx, y + 166, 22, ink(SOFT), tw, { align: 'center' });
    }

    function readings(cv, S) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, W = r.R - r.L, raws = S.raws || [];
        top(cv, L, T0, 'Readings', INFO.readings);
        if (!raws.length) { waiting(cv, L, T0 + 30, W, B - T0 - 30, 'Nothing asked yet'); return; }
        // every row, each reply on as many lines as it needs; the list moves with a finger. When one column does not
        // hold them all they go two to a row, and a reply of more than 2 lines (the cells' voltages) goes after the
        // short ones, shortest first, so it never pushes the motor and charger rows out of sight (F486)
        const nw = Math.max.apply(null, raws.map((q) => Math.ceil(cv.textWidth(UI.litText(String(q.name)), 22, { font: 'label', literal: true })))) + 28;
        const iw = Math.max.apply(null, raws.map((q) => Math.ceil(cv.textWidth(String(q.id), 22, { font: 'bold', raw: true })))) + 32;
        const row = (q) => (x, w) => {
            const bw = w - nw - iw, F = linesOf(cv, q.txt, 22, bw), h = Math.max(1, F.lines.length) * F.pitch + 14;
            return { h: h, lines: F.lines.length, draw: (y) => {
                text(cv, q.r.name, x, y + 28, 22, ink(SOFT));
                cv.text(String(q.r.id), x + nw, y + 28, 22, ink(), { font: 'bold', raw: true });
                fit(cv, q.txt, x + nw + iw, y + 28, 22, UI.stateInk(q.r.ok ? 'ok' : 'warm'), bw);
                rule(cv, x, y + h - 3, w);
            } };
        };
        const H = B - T0 - 36, all = raws.map((r, i) => { const dv = r.ok ? X.decoded(r) : ''; return { r: r, i: i, txt: r.ok ? (dv ? dv + '   ' : '') + r.bytes : r.why || 'not asked' }; });
        // the motor's, the inverter's and the charger's rows first: they are what this page asks for, the battery unit's follow
        const other = (q) => (/^07 /.test(String(q.r.id)) ? 1 : 0);
        all.sort((a, b) => other(a) - other(b) || a.i - b.i);
        const one = all.map((q) => row(q)(L, W));
        if (one.reduce((a, p) => a + p.h, 0) <= H) { lane(cv, 'elraw', L, T0 + 36, W, H, one); return; }
        const cw = Math.floor((W - 36) / 2);
        all.forEach((q) => { q.need = row(q)(L, cw).lines; });
        all.sort((a, b) => other(a) - other(b) || (a.need > 2) - (b.need > 2) || (a.need > 2 ? a.need - b.need : 0) || a.i - b.i);
        // (a reply of more than 6 lines there, the cells' voltages, takes the whole width after the pairs, six lines to
        // a part, so the lane can always show it whole however long it is)
        const parts = [], short = all.filter((q) => q.need <= 6), long = all.filter((q) => q.need > 6);
        for (let n = 0; n < short.length; n += 2) parts.push(PT.rowOf(L, W, short.slice(n, n + 2).map(row).concat(n + 1 < short.length ? [] : [() => ({ h: 0, draw: () => {} })])));
        long.forEach((q) => {
            const bw = W - nw - iw, F = linesOf(cv, q.txt, 22, bw);
            for (let n = 0; n < F.lines.length; n += 6) {
                const ls = F.lines.slice(n, n + 6), last = n + 6 >= F.lines.length, h = ls.length * F.pitch + (last ? 14 : 0) + (n ? 0 : 6);
                parts.push({ h: h, draw: (y) => {
                    if (!n) { text(cv, q.r.name, L, y + 28, 22, ink(SOFT)); cv.text(String(q.r.id), L + nw, y + 28, 22, ink(), { font: 'bold', raw: true }); }
                    ls.forEach((t, i) => cv.text(t, L + nw + iw, y + (n ? 22 : 28) + i * F.pitch, 22, UI.stateInk(q.r.ok ? 'ok' : 'warm'), { font: 'label', raw: true }));
                    if (last) rule(cv, L, y + h - 3, W);
                } });
            }
        });
        lane(cv, 'elraw', L, T0 + 36, W, H, parts);
    }

    return { 'Range': range, 'Drives': drives, 'Efficiency': efficiency, 'Energy': energy, 'Battery': battery, 'Charges': charges, '48 V': b48, 'This car': none, 'Readings': readings };
};
