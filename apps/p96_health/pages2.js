// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health in the black look: Battery, Charging, Gearbox and Drive check.
 *
 * Each page has one large subject and one statement, then a few values of equal weight; what is longer (tips, tables,
 * the drives before) stands under a fine line and scrolls. The data is the same the other themes' pages show (view.js):
 * only what this car gives.
 */
module.exports = function (X) {
    const UI = X.UI, M = X.M, C = UI.C, C3 = X.C3, unitsOf = X.unitsOf, info = X.info, CHGV = X.CHGV, ZF = X.ZF;
    const TOP = UI.CONTENT_TOP, X0 = UI.MARGIN, X1 = UI.W - UI.MARGIN;
    const ink = (a) => UI.blackInk(a), SOFT = 0.82;
    const room = () => ({ T0: TOP - 12, B: TOP + (isFinite(UI.hh()) ? UI.hh() : 392), L: X0 + 4, R: X1 });
    const lev = (c) => (c === 'bad' ? 'bad' : c === 'warm' || c === 'watch' ? 'warm' : c === 'ok' ? 'ok' : 'dim');
    const caps = (cv, x, y, text, inf) => {
        const w = cv.text(UI.litText(text).toUpperCase(), x, y, 17, ink(SOFT), { font: 'label', spacing: 2, literal: true });
        if (inf) { UI.infoIcon(cv, x + w + 22, y - 6); UI.infoTarget(cv, x + w + 2, y - 26, 42, 40, inf); }
        return w;
    };
    /** Values of equal weight in a column, each a valueGroup, spread over the height h. */
    function column(cv, groups, x, y, w, h) {
        if (!groups.length) return;
        const pitch = Math.max(98, Math.min(128, Math.floor(h / groups.length)));
        groups.slice(0, Math.max(1, Math.floor(h / 98))).forEach((g, i) => UI.valueGroup(cv, g, x, y + i * pitch, w, null, 'vg|' + g.head));
    }

    /**
     * The whole car standing in its light in a box, from one of the large views (C3.subject's name); the older set where the
     * pack has no large one. Returns what drawCar returns (at(name), w), or null where there is no room or no pack.
     */
    function carIn(cv, cx, cy, carW, view) {
        if (!C3 || carW < 240) return null;
        // (the picture is wider than the car in it, about 0.6 of it at these angles: the box is the picture's, the car's
        // width is what is asked for; a pack without the large set shows its older one at twice the scale)
        const sub = C3.subject(view), k = cv.__zk || 1, fitK = carW / 0.6 * k / 840 / (C3.hasSet('hero') ? 2 : 1);
        const car = C3.drawCar(cv, { x: cx - 600, y: cy - 290, w: 1200, h: 580 }, { yaw: sub.yaw, pitch: sub.pitch }, Object.assign({ set: 'hero', fit: true, maxFit: fitK, lift: 6 }, UI.carFloor({ floor: UI.amb(0.85), spread: [0.95, 1.05] })));
        return car && car.w ? car : null;
    }
    /** A place between the four wheels (u 0 front axle .. 1 rear axle, v 0 left .. 1 right), lifted from the road to the body. */
    function between(car, u, v, lift) {
        const fl = car.at('FL'), fr = car.at('FR'), rl = car.at('RL'), rr = car.at('RR');
        if (!fl || !fr || !rl || !rr) return null;
        const mix = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }), p = mix(mix(fl, rl, u), mix(fr, rr, u), v);
        return { x: p.x, y: p.y - car.w * (lift == null ? 0.03 : lift) };
    }

    /* ---------- Battery ---------- */

    function batteryPage(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, b = S.battery || {}, warn = (S.values && S.values.batteryWarn) || 12.4, cp = S.caps;
        const volts = M.has(cp, 'volts'), soc = M.has(cp, 'soc'), nights = (b.nights || []).map((p) => p[1]), starts = (b.starts || []).map((p) => p[1]);
        const bv = M.batteryVerdict(b.rest, warn), sv = M.startVerdict(b.startMin), offV = b.rest == null && b.offNow != null ? CHGV.verdict(b.offNow, false) : null;
        // wide enough: the values narrower, the car between them and the nights
        const wide = !!C3 && volts && R - L >= 980, LW = wide ? 310 : 400;
        let y = T0, cx = L + LW + 50;
        // (drawn first, so its light lies under the values)
        if (wide) { const cw = Math.round((R - cx) * 0.46); if (carIn(cv, cx + cw / 2 - 30, (T0 + B) / 2 - 20, cw * 0.92, 'rearL')) cx += cw + 4; }
        if (volts) {
            // the statement: the verdict in a word, its reason under it
            const st = b.rest != null ? { level: lev(bv.color), text: bv.word, sub: bv.text } : offV ? { level: lev(offV.color), text: offV.word, sub: 'Now, with the engine off. The resting voltage comes after a night.' }
                : { level: 'dim', text: 'No resting voltage yet', sub: 'Open Health before you start, after 3 h parked.' };
            y += UI.statement(cv, L, y, LW, Object.assign(st, { info: info('verdict') })) + 22;
            // the number
            const v = b.rest != null ? b.rest : b.offNow, tx = v == null ? '--' : v.toFixed(2);
            caps(cv, L, y + 6, 'Resting voltage', info('rest'));
            const bw = cv.text(tx, L - 2, y + 76, 72, st.level === 'bad' || st.level === 'warm' ? UI.stateInk(st.level) : ink(), { font: UI.thin(cv, tx, 72), literal: true });
            cv.text('V', L + bw + 10, y + 76, 24, ink(SOFT), { font: 'label', literal: true });
            y += 104;
        }
        const groups = [];
        if (volts && b.startMin != null) groups.push({ head: 'Lowest at start', value: b.startMin.toFixed(1), unit: 'V', sub: sv.text, level: lev(sv.color) === 'ok' ? null : lev(sv.color), spark: starts, minSpan: 1, info: info('start') });
        if (soc) groups.push({ head: 'Charge (car)', value: b.soc == null ? '--' : String(Math.round(b.soc)), unit: '%', sub: 'what the car reports', level: b.soc != null && b.soc < 70 ? 'warm' : null, spark: b.socHist, minSpan: 10, info: info('charge') });
        column(cv, groups, L, y + 8, LW, B - y - 8);
        if (!volts) return;
        // the subject: the last 14 nights as one curve, the line under which it wants charging
        // (between the values and the nights stands the car itself, from behind; no mark on it: where the battery sits is not known for every model)
        caps(cv, cx, T0 + 22, 'Resting voltage, last 14 nights', info('nights'));
        UI.fineChart(cv, cx, T0 + 40, R - cx, B - T0 - 44, { values: nights, min: 12.0, max: 12.8, ticks: [12.0, 12.2, 12.4, 12.6, 12.8], fmt: (q) => q.toFixed(1), left: '14 days ago', right: 'today',
            mark: { value: warn, text: warn.toFixed(1) + ' V: charge it', level: 'warm' }, empty: 'The first night comes tomorrow' });
    }

    /* ---------- Charging ---------- */

    const MODE_WORD = { comfort: 'Comfort', sport: 'Sport', eco: 'Eco Pro' };
    function chargingPage(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, c = S.charging || {}, n = c.now, cp = c.caps || {}, U = unitsOf(S.values);
        const v = n ? n.volts : null, vd = CHGV.verdict(v, n ? n.running : false);
        // the subject: the voltage now on a fine arc, what it says in a word
        const gw = 330, gr = Math.min(118, Math.floor((B - T0 - 150) / 2)), gcx = L + gw / 2, gcy = T0 + 46 + gr;
        caps(cv, L, T0 + 22, n && n.running ? 'Charging now' : 'Battery now', info('charging'));
        UI.fineGauge(cv, gcx, gcy, gr, { value: v, min: 11.5, max: 15.5, decimals: 2, unit: 'V', target: 13.6, level: lev(vd.color) === 'bad' ? 'warm' : lev(vd.color) === 'warm' ? 'warm' : null, key: 'chg' });
        UI.statement(cv, L, gcy + gr * 0.72 + 8, gw, { level: lev(vd.color), text: vd.word, sub: n ? vd.text : 'Waiting for the engine unit.', size: 26 });
        // the values beside it, only those the car gave
        const g = [];
        if (cp.current) g.push({ head: 'Battery current', value: n && n.current != null ? (n.batt != null ? Math.abs(n.batt).toFixed(1) : Math.abs(n.current).toFixed(1)) : '--', unit: 'A',
            sub: n && n.batt != null ? (n.batt > 0.5 ? 'into the battery' : n.batt < -0.5 ? 'out of the battery' : 'about nothing') : 'direction: learning', level: n && n.batt != null && n.batt < -0.5 && n.running ? 'warm' : null, info: info('chgcurrent') });
        if (cp.alt) g.push({ head: 'Alternator', value: n && n.alt != null ? n.alt.toFixed(0) : '--', unit: 'A', sub: n && n.running ? 'for the car and the battery' : 'engine off', info: info('chgalt') });
        if (cp.temp) g.push({ head: 'Battery temperature', value: n && n.temp != null ? String(Math.round(U.temp(n.temp))) : '--', unit: U.tempU, sub: n && n.temp != null && n.temp >= 55 ? 'hot' : n && n.temp != null && n.temp <= 0 ? 'cold' : 'normal',
            level: n && n.temp != null && (n.temp >= 55 || n.temp <= 0) ? 'warm' : null, info: info('charge') });
        if (c.soc != null) g.push({ head: 'Charge (car)', value: String(Math.round(c.soc)), unit: '%', sub: c.soc >= 70 ? 'normal: kept below full' : 'low: it charges all the time', level: c.soc >= 70 ? null : 'warm', info: g.some((q) => q.head === 'Battery temperature') ? null : info('charge') });
        const x2 = L + gw + 40, w2 = g.length ? Math.max(280, Math.min(340, Math.ceil(Math.max.apply(null, g.map((q) => UI.valueGroupW(cv, q))) + 44))) : 0;
        column(cv, g, x2, T0 + 6, w2, B - T0 - 6);
        // standing and driving per mode, then what it says
        const x3 = x2 + (w2 ? w2 + 30 : 0), w3 = R - x3, tb = c.table || { idle: {}, drive: {} }, cols = ['comfort', 'sport', 'eco'], c0 = Math.min(170, Math.round(w3 * 0.27)), cw = Math.floor((w3 - c0) / 3);
        caps(cv, x3, T0 + 22, 'Standing and driving', info('chgtable'));
        // (the mode the car is in now: bold, a short line of the ambient light under it)
        cols.forEach((m, i) => { const mw = cv.text(UI.litText(MODE_WORD[m]), x3 + c0 + i * cw, T0 + 56, 22, ink(c.mode === m ? 1 : SOFT), { font: c.mode === m ? 'bold' : 'label', literal: true }); if (c.mode === m) cv.roundRect(x3 + c0 + i * cw, T0 + 63, mw, 3, 1.5, UI.amb(1, true)); });
        [['idle', 'Standing'], ['drive', 'Driving']].forEach((rw, j) => {
            const yy = T0 + 92 + j * 44;
            UI.fitText(cv, rw[1], x3, yy, 22, ink(), { font: 'label' }, c0 - 8);
            cols.forEach((m, i) => {
                const q = tb[rw[0]][m];
                if (!q) { cv.text('--', x3 + c0 + i * cw, yy, 22, ink(0.5), { font: 'label', literal: true }); return; }
                const odd = q.v > CHGV.HIGH || q.v < CHGV.HOLD;
                const vw = UI.figure(cv, x3 + c0 + i * cw, yy, q.v.toFixed(1), 'V', 24, odd ? C.amber : null);
                if (q.a != null && vw + 70 < cw) cv.text((q.a >= 0 ? '+' : '') + q.a.toFixed(0) + ' A', x3 + c0 + i * cw + vw + 10, yy, 22, ink(SOFT), { font: 'label', literal: true });
            });
            cv.fillRect(x3, yy + 14, w3, 1, ink(0.12));
        });
        const y4 = T0 + 92 + 2 * 44 + 8;
        UI.ambLine(cv, x3, y4, w3);
        caps(cv, x3, y4 + 32, 'What it says', info('chgtips'));
        UI.sayList(cv, x3, y4 + 48, w3, B - y4 - 50, (c.tips || []).map((tp) => ({ level: tp.state === 'bad' ? 'bad' : tp.state === 'watch' ? 'warm' : tp.state === 'ok' ? 'ok' : 'dim', text: tp.text })), 'chg|tips');
    }

    /* ---------- Gearbox ---------- */

    function gearboxPage(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, z = S.zf, U = unitsOf(S.values);
        const tv = (q) => (q == null ? '--' : String(Math.round(U.temp(q))));
        const st = !z || z.oil == null ? 'dim' : z.oil > 130 ? 'bad' : z.oil > 120 ? 'warm' : 'ok';
        const gw = 330, gr = Math.min(118, Math.floor((B - T0 - 170) / 2)), gcx = L + gw / 2, gcy = T0 + 46 + gr;
        caps(cv, L, T0 + 22, 'Gearbox oil now', info('zf'));
        UI.fineGauge(cv, gcx, gcy, gr, { value: z && z.oil != null ? U.temp(z.oil) : null, min: U.temp(-20), max: U.temp(150), decimals: 0, unit: U.tempU, level: st === 'bad' || st === 'warm' ? st : null, key: 'zf' });
        const word = !z ? 'Reading...' : z.oil == null ? 'No value' : st === 'bad' ? 'Too hot' : st === 'warm' ? 'Hot' : z.oil < 20 ? 'Cold' : 'Normal';
        const sub = [z ? UI.litText('Electronics ' + tv(z.chip1) + ' and ' + tv(z.chip2) + ' ' + U.tempU) : '', z && z.name ? z.name + (z.hours != null ? ', ' + UI.litText(Math.round(z.hours) + ' h worked') : '') : ''].filter(Boolean).join('  \u00b7  ');
        UI.statement(cv, L, gcy + gr * 0.72 + 8, gw, { level: st, text: UI.litText(word), sub: sub, size: 26, literal: true });
        const g = [
            { head: 'Gear', value: z && z.gear ? z.gear : '--', sub: z && z.selector ? 'lever in ' + z.selector : '' },
            { head: 'Shafts', value: z && z.input != null ? String(z.input) : '--', unit: 'rpm in', sub: [z && z.output != null ? z.output + ' out' : '', z && z.engine != null ? 'engine ' + z.engine : ''].filter(Boolean).join(', ') },
            { head: 'Converter clutch', value: z && z.tcc ? UI.litText(z.tcc.split(',')[0]) : '--', sub: z && z.tcc && z.tcc.indexOf(',') > 0 ? z.tcc.split(', ')[1] : '' }];
        const x2 = L + gw + 40, w2 = Math.max(280, Math.min(400, Math.ceil(Math.max.apply(null, g.map((q) => UI.valueGroupW(cv, q))) + 44)));
        column(cv, g, x2, T0 + 6, w2, B - T0 - 6);
        // what each clutch pack has learned, then the oil's life and what the gearbox says, under it by scrolling
        const x3 = x2 + w2 + 30, w3 = R - x3, f = z && z.fill, c0 = Math.min(200, Math.round(w3 * 0.36)), cw = Math.floor((w3 - c0) / 5);
        const says = ZF.says(z, (q) => Math.round(U.temp(q)) + ' ' + U.tempU).map((tp) => ({ level: tp.state === 'bad' ? 'bad' : tp.state === 'watch' ? 'warm' : tp.state === 'ok' ? 'ok' : 'dim', text: tp.text }));
        if (!z) says.push({ level: 'dim', text: 'Reading from the gearbox...' });
        caps(cv, x3, T0 + 22, 'What it says', info('zfSays'));
        const bandH = z && z.bands ? 108 : 0, sh = Math.max(96, B - T0 - 48 - 212 - bandH);
        UI.sayList(cv, x3, T0 + 40, w3, sh, says, 'zf|says');
        if (bandH) {
            // the oil's whole life in the unit's own temperature bands
            const by = T0 + 40 + sh + 6, n = z.bands.length, gp = 3, bw = (w3 - gp * (n - 1)) / n, top = Math.max(1, Math.max.apply(null, z.bands.map((q) => q.share)));
            z.bands.forEach((q, i) => { const h = Math.max(1, 40 * q.share / top); cv.roundRect(x3 + i * (bw + gp), by + 40 - h, bw, h, 1.5, i >= 15 ? C.amber : i >= 12 ? C.orange : UI.levelInk()); });
            UI.fitText(cv, 'Its oil over its life, by temperature: -40 C on the left, over 160 C on the right', x3, by + 64, 22, ink(SOFT), { font: 'label' }, w3);
        }
        const y4 = T0 + 40 + sh + bandH + 10;
        UI.ambLine(cv, x3, y4, w3);
        caps(cv, x3, y4 + 32, 'Clutch fill, packs A to E', info('zfFill'));
        ['A', 'B', 'C', 'D', 'E'].forEach((k, i) => cv.text(k, x3 + c0 + i * cw, y4 + 62, 22, ink(SOFT), { font: 'bold', literal: true }));
        [['pressure', 'Pressure, mbar'], ['fast', 'Fast fill, ms'], ['evals', 'Times learned']].forEach((rw, j) => {
            const yy = y4 + 94 + j * 32, vals = f && f[rw[0]];
            UI.fitText(cv, rw[1], x3, yy, 22, ink(SOFT), { font: 'label' }, c0 - 8);
            for (let i = 0; i < 5; i++) cv.text(vals ? (rw[0] !== 'evals' && vals[i] > 0 ? '+' : '') + vals[i] : '--', x3 + c0 + i * cw, yy, 24, ink(vals ? 1 : 0.5), { font: 'bold', literal: true });
        });
    }

    /* ---------- Drive check ---------- */

    const DC_GROUPS = [['engine', 'Engine'], ['fuel', 'Fuel and air'], ['electric', 'Electrics'], ['cooling', 'Cooling'], ['mechanics', 'Mechanics']];
    const DC_WORD = { ok: 'in step', watch: 'seen once or twice', out: 'out of step', nodata: 'not reported by this car' };
    const DC_ICON = { engine: 'engine', fuel: 'drop', electric: 'battery', cooling: 'temp', mechanics: 'wrench' };
    function driveCheckPage(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, d = S.dc || { checks: [], findings: [], drives: [] };
        // wide enough: the car stands between the words and the groups, each group lit at its place on it
        const wide = !!C3 && R - L >= 980, LW = Math.round((R - L) * (wide ? 0.37 : 0.56)), nF = d.findings.length;
        const CW = wide ? Math.round((R - L) * 0.33) : 0, car = wide ? carIn(cv, L + LW + 34 + CW / 2, (T0 + B) / 2 - 24, CW * 0.96, 'front') : null;
        const head = d.readings ? (d.driving ? 'This drive: ' : 'Last drive: ') + d.minutes + ' min, ' + d.readings + ' readings, compared in like conditions'
            : 'Starts when the engine runs, while Health is open: reads only, nothing is sent';
        // the statement: how much was found
        const h0 = UI.statement(cv, L, T0, LW, { level: !d.readings ? 'dim' : nF ? 'bad' : 'ok', text: !d.readings ? 'Nothing yet' : nF ? (nF === 1 ? '1 thing out of step' : nF + ' things out of step') : 'Nothing out of step', sub: head, info: info('driveFound') });
        // what was found, large; then what each unit says, then the drives before
        const items = d.findings.map((f) => ({ level: 'bad', text: f.words, sub: f.evidence, subLevel: 'warm', bold: true }))
            .concat((d.units || []).slice(0, 3).map((u) => ({ level: u.state === 'out' ? 'bad' : u.state === 'watch' ? 'warm' : 'ok', text: u.words })))
            .concat((d.drives || []).slice(0, 6).map((q) => ({ level: q.findings.length ? 'warm' : 'ok', text: UI.litText(M.ago(q.at, S.at)) + ', ' + q.minutes + ' ' + UI.litText('min') + '  \u00b7  ' + UI.litText(q.findings.length ? q.findings.length + (q.findings.length === 1 ? ' finding' : ' findings') : 'all in step') })));
        UI.sayList(cv, L, T0 + h0 + 16, LW, B - T0 - h0 - 18, items, 'dc|found');
        // what must agree: the five groups, each with its worst state; a tap lists its checks
        const x2 = L + LW + 50 + CW, w2 = R - x2, groups = DC_GROUPS.map((g) => ({ id: g[0], name: g[1], rows: d.checks.filter((c) => c.group === g[0]) })).filter((g) => g.rows.length);
        caps(cv, x2, T0 + 22, 'What must agree', info('driveCheck'));
        const rh = Math.max(66, Math.min(88, Math.floor((B - T0 - 40) / Math.max(1, groups.length))));
        // where each group lives on the car as it stands (nose left): the engine under the bonnet, the tank under the rear
        // seat, the electrics at the dash, the radiator behind the grille, the running gear at the near front wheel
        const AT = car ? { engine: car.at('engine') || car.at('bonnet') || between(car, 0.02, 0.5, 0.075), fuel: between(car, 0.8, 0.3, 0.075), electric: between(car, 0.36, 0.45, 0.1),
            cooling: between(car, -0.26, 0.5, 0.045), mechanics: car.at('FL') } : {};
        const dcSpots = [];
        groups.forEach((g, i) => {
            const st = g.rows.map((c) => c.state), worst = st.indexOf('out') >= 0 ? 'out' : st.indexOf('watch') >= 0 ? 'watch' : st.indexOf('ok') >= 0 ? 'ok' : 'nodata';
            const n = st.filter((q) => q === worst).length, lv = worst === 'out' ? 'bad' : worst === 'watch' ? 'warm' : worst === 'ok' ? 'ok' : 'dim';
            const open = () => UI.openInfo({ label: 'Drive check', title: g.name, sections: g.rows.map((c) => ({ head: c.label, text: DC_WORD[c.state] })) });
            const hotG = lv === 'bad' || lv === 'warm', p = AT[g.id];
            if (p) {
                // the group on the car: its own icon in a dark disc; a ring in the state's colour round what is out of step
                const c = hotG ? UI.stateInk(lv) : ink(lv === 'dim' ? 0.5 : 0.95);
                cv.circle(p.x, p.y, 17, UI.withAlpha(UI.look.day ? '#ffffff' : '#000000', UI.look.day ? 0.86 : 0.72));
                if (hotG) UI.spotRing(cv, p.x, p.y, 19, 19, lv); else cv.arc(p.x, p.y, 17, 18.3, 0, 360, UI.withAlpha(c, 0.55));
                UI.drawIcon(cv, DC_ICON[g.id], p.x, p.y, 20, c, c);
                dcSpots.push({ x: p.x, y: p.y, run: open, key: 'dc|spot|' + g.id, r: 22 });
            }
            UI.openRow(cv, x2, T0 + 40 + i * rh, w2, rh, { sign: car ? null : lv === 'ok' || lv === 'dim' ? null : lv, icon: DC_ICON[g.id], title: g.name, bold: true,
                // (with the car: the row keeps the icon its place on the car has, in the state's colour, the state's sign at its corner)
                glyph: car && hotG ? (c2, gx, gy) => { UI.drawIcon(c2, DC_ICON[g.id], gx, gy, 28, UI.stateInk(lv), UI.stateInk(lv)); c2.circle(gx + 13, gy - 12, 9, UI.blackBg(gx + 13, gy - 12)); UI.stateSign(c2, lv, gx + 13, gy - 12, 15); } : null,
                sub: worst === 'ok' ? (g.rows.length === 1 ? '1 check in step' : st.filter((q) => q === 'ok').length + ' checks in step') : n + ' ' + DC_WORD[worst], subLevel: lv, key: 'dc|g|' + g.id, onPress: open });
        });
        UI.pressSpots(cv, dcSpots);
    }

    return { batteryPage, chargingPage, gearboxPage, driveCheckPage };
};
