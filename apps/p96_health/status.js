// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health in the black look (owner 2026-12-23): the Status page and the tyre detail.
 *
 * Data and layout are apart: statusData(S) says what there is to show (the headline, what to do, the wheels, the
 * groups of living figures), only from the model and only what this car gives; the pages below place it. The owner chose
 * the layout with the figures in one row under the car (2026-12-23).
 * A value the car does not give is not in the data, so the row closes up without a hole.
 */
module.exports = function (X) {
    const UI = X.UI, M = X.M, C3 = X.C3, C = UI.C, col = X.col, unitsOf = X.unitsOf, info = X.info;
    const TOP = UI.CONTENT_TOP, X0 = UI.MARGIN, X1 = UI.W - UI.MARGIN;
    const ink = (a) => UI.blackInk(a);
    const SOFT = 0.82;                                  // labels: white at this strength (never small grey text)
    const LEVEL = { bad: 3, warm: 2, ok: 1, dim: 0 };
    // the car from its left front corner, the real model, not mirrored
    const HERO = { yaw: 148, pitch: 70 };

    /* ---------- the data ---------- */

    /** What needs doing, most urgent first: { key, level, title, step, page, spot }. Only what the model says. */
    function findings(S) {
        const out = [], cp = S.caps, has = (k) => M.has(cp, k), u = unitsOf(S.values);
        const fl = S.units ? M.listOf(S.units, 'fault').concat(M.listOf(S.units, 'perm')) : [], act = fl.filter((d) => d.status & 1).length;
        const ty = S.tyres || {}, w = ty.leak || ty.low || ty.under;
        if (has('tpms') && (ty.color === 'warm' || ty.color === 'bad')) out.push({ key: 'tyres', level: ty.color, title: w ? M.WHEEL_NAMES[w] + ' tyre' : 'Tyres', step: ty.text || '', page: 4, spot: w || null });
        if (has('faults') && fl.length) out.push({ key: 'faults', level: act ? 'bad' : 'warm', title: act ? (act === 1 ? '1 fault is active now' : act + ' faults are active now') : (fl.length === 1 ? '1 stored fault, not active' : fl.length + ' stored faults, none active'),
            step: act ? (act === 1 ? 'Open Faults to read it' : 'Open Faults to read them') : (fl.length === 1 ? 'Mention it at the next visit' : 'Mention them at the next visit'), page: 1, spot: 'bonnet' });
        if (S.ready && S.ready.mil) out.push({ key: 'mil', level: 'bad', title: 'The engine light is on', step: 'Have the fault read soon', page: 1, spot: 'bonnet' });
        const b = S.battery || {}, bv = has('volts') && b.rest != null ? M.batteryVerdict(b.rest, S.values && S.values.batteryWarn) : null;
        if (bv && (bv.color === 'warm' || bv.color === 'bad')) out.push({ key: 'battery', level: bv.color, title: '12 V battery', step: bv.text || '', page: 2, spot: 'bonnet' });
        const svc = (S.service || []).filter((q) => q.color === 'warm' || q.color === 'bad')[0];
        if (svc) out.push({ key: 'service', level: svc.color, title: svc.name, step: svc.left || '', page: 3, spot: null });
        const f = S.fluids || {};
        if (f.oilCl != null && f.oilCl < 20) out.push({ key: 'oil', level: 'bad', title: 'Engine oil is low', step: 'Top it up before a longer drive', page: 5, spot: 'bonnet' });
        if (f.coolantLow) out.push({ key: 'coolant', level: 'warm', title: 'Coolant is low', step: 'Top it up when the engine is cold', page: 5, spot: 'bonnet' });
        if (f.washerLow) out.push({ key: 'washer', level: 'warm', title: 'Washer fluid is low', step: 'Top it up soon', page: 5, spot: 'washer' });
        if (has('cc') && S.cc) out.push({ key: 'cc', level: 'warm', title: S.cc === 1 ? '1 Check Control message' : S.cc + ' Check Control messages', step: 'See the instrument cluster', page: 5, spot: null });
        return out.sort((p, q) => LEVEL[q.level] - LEVEL[p.level]);
    }

    /**
     * The headline: what the app knows, never more. It does not say the car is safe to drive: it counts what it found.
     * "Stop" words come only from the model's own verdict (the score's word), which is one tap away with the score.
     */
    function headline(S, F) {
        if (!S.units && !(S.pressures && Object.keys(S.pressures).length) && !(S.battery && S.battery.rest != null)) return { level: 'dim', text: 'Waiting for the car', icon: 'clock' };
        const bad = F.filter((q) => q.level === 'bad').length;
        if (bad) return { level: 'bad', text: bad === 1 ? '1 thing needs attention' : bad + ' things need attention', icon: 'alert' };
        if (F.length) return { level: 'warm', text: F.length === 1 ? '1 thing to look at' : F.length + ' things to look at', icon: 'alert' };
        return { level: 'ok', text: S.units ? 'No faults, nothing to do' : 'Nothing to do', icon: 'check' };
    }

    /** The four wheels as the car gives them: { w, name, press, temp, target, under, life, level } (press null: not sent). */
    function wheels(S) {
        if (!(M.has(S.caps, 'tpms') || M.has(S.caps, 'rdc'))) return [];
        const pr = S.pressures || {}, ty = S.tyres || {}, dev = ty.dev || {}, warn = ((S.values || {}).tyreWarn) || 0.1;
        return M.WHEELS.map((w) => {
            const under = dev[w] != null && dev[w] <= -warn + 1e-9, flag = ty.leak === w || ty.low === w || under;
            return { w: w, name: M.WHEEL_NAMES[w], press: pr[w] == null ? null : pr[w], temp: (S.tyreTemps || {})[w], target: (S.targets || {})[w], under: under ? -dev[w] : null,
                life: (S.tyreLife || {})[w], level: pr[w] == null ? 'dim' : flag ? 'warm' : 'ok' };
        });
    }

    /** The living figures, each a group { key, head, value, unit, sub, subValue, frac, spark, level, page }; absent when the car has none. */
    function groups(S) {
        const out = [], cp = S.caps, has = (k) => M.has(cp, k), u = unitsOf(S.values), f = S.fluids || {};
        const svc = (S.service || [])[0], isBrake = (q) => q.id === 0x02 || q.id === 0x06;
        if (has('cbs') && svc) {
            // by distance: the number; by time: the model's own words ("8 months left"); past its day: said under it
            const km = svc.kmLeft != null, over = km ? svc.kmLeft < 0 : svc.monthsLeft < 0;
            out.push({ key: 'service', head: 'Next service', value: km ? M.fmtThousands(Math.abs(u.dist(svc.kmLeft))) : UI.litText(String(svc.left || '').split(', ')[0]), unit: km ? u.distU : '',
                sub: svc.name, subValue: over ? UI.litText('overdue') : km ? (String(svc.left || '').match(/\d\d\/\d{4}/) || [''])[0] : '', level: svc.color, page: 3 });
        }
        // (brakes that are the next service stand there already)
        const br = (S.service || []).filter((q) => isBrake(q) && q.kmLeft != null && q !== svc);
        if (br.length) out.push({ key: 'brakes', head: br[0].name, value: M.fmtThousands(u.dist(br[0].kmLeft)), unit: u.distU,
            sub: br.length > 1 ? br[1].name : '', subValue: br.length > 1 ? M.fmtThousands(u.dist(br[1].kmLeft)) + ' ' + UI.litText(u.distU) : '', level: br[0].color, page: 3 });
        const b = S.battery || {};
        if (has('volts') && b.rest != null) out.push({ key: 'battery', head: '12 V battery', value: b.rest.toFixed(2), unit: 'V', sub: b.soc != null ? 'At rest, charge' : 'At rest', noComma: true, subValue: b.soc != null ? Math.round(b.soc) + ' %' : '',
            spark: (b.nights || []).map((p) => (Array.isArray(p) ? p[1] : p)).filter((v) => v != null), minSpan: 1, level: M.batteryVerdict(b.rest, S.values && S.values.batteryWarn).color, page: 2 });
        const temp = (v) => String(Math.round(u.temp(v)));
        // (subLevel: the state of the line under the number, where that is what is wrong: the oil's level, not its heat)
        const oilLow = f.oilCl != null && f.oilCl < 20, oilHot = M.tempState('oil', f.oilTemp) === 'bad';
        if (f.oilTemp != null || f.oilCl != null) out.push({ key: 'oil', head: 'Oil', value: f.oilTemp != null ? temp(f.oilTemp) : oilLow ? 'Low' : 'OK', unit: f.oilTemp != null ? u.tempU : 'level',
            sub: f.oilCl != null && f.oilTemp != null ? 'Level' : '', subValue: f.oilCl != null && f.oilTemp != null ? Math.round(f.oilCl) + ' %' : '', frac: f.oilCl != null && f.oilTemp != null ? Math.min(1, f.oilCl / 100) : null,
            level: oilHot || (oilLow && f.oilTemp == null) ? 'bad' : 'ok', subLevel: oilLow && f.oilTemp != null ? 'bad' : null, page: 5 });
        if (f.coolantTemp != null) out.push({ key: 'coolant', head: 'Coolant', value: temp(f.coolantTemp), unit: u.tempU, level: 'ok', subLevel: f.coolantLow ? 'warm' : null, sub: f.coolantLow ? 'Level low' : '', page: 5 });
        if (typeof f.gearboxTemp === 'number') out.push({ key: 'gearbox', head: 'Gearbox', value: temp(f.gearboxTemp), unit: u.tempU, level: 'ok', page: 5 });
        if (has('faults') && S.units) {
            const fl = M.listOf(S.units, 'fault').concat(M.listOf(S.units, 'perm')), act = fl.filter((d) => d.status & 1).length;
            out.push({ key: 'faults', head: 'Faults', value: String(fl.length), unit: 'stored', sub: act + ' active', level: act ? 'bad' : fl.length ? 'warm' : 'ok', page: 1 });
        }
        return out;
    }

    function statusData(S) {
        const F = findings(S), u = unitsOf(S.values);
        return { head: headline(S, F), todo: F, wheels: wheels(S), groups: groups(S), checked: S.checkedText || '', km: S.km != null && S.km > 0 ? M.fmtThousands(Math.round(u.dist(S.km))) + ' ' + u.distU : '',
            score: S.score && S.score.value != null ? S.score : null };
    }

    /* ---------- drawing parts ---------- */

    // (the parts every app in this style uses live in lib/ui.js: here only their short names)
    const stateCol = UI.stateInk, sign = UI.stateSign, ring = UI.spotRing, num = UI.figure, numW = UI.figureW, ambLine = UI.ambLine;
    const group = (cv, g, x, y, w, A) => UI.valueGroup(cv, g, x, y, w, A.tab && g.page != null ? () => A.tab(g.page) : null, 'hs|g|' + g.key);
    /** A tyre's value at its wheel: the pressure, under it the wheel's name and temperature, and how far under target. */
    function wheelTag(cv, q, x, y, u, A, right, maxW) {
        const name = UI.litText(q.name);
        // (where the room is short the temperature waits on the tyre page: the name is never cut)
        UI.spotTag(cv, x, y, { value: q.press == null ? '--' : u.press(q.press).toFixed(u.pressD), unit: u.pressU, level: q.level === 'warm' ? 'warm' : null, right: right, maxW: maxW,
            line: name + (q.temp != null ? '  \u00b7  ' + Math.round(u.temp(q.temp)) + ' ' + u.tempU : ''), short: name,
            note: q.under != null ? u.press(q.under).toFixed(u.pressD) + ' ' + u.pressU + ' ' + UI.litText('under target') : null,
            onTap: A.wheel ? () => A.wheel(q.w) : null, key: 'hs|w|' + q.w });
    }
    /** Where the car shows a finding: a point on the picture, or null. */
    function spotAt(car, spot) {
        if (!spot || !car.w) return null;
        // (the washer's ring only where the pack carries the filler cap's point; today's has none, so its entry in the list says it)
        if (spot === 'washer') return car.at('washer');
        return isWheel(spot) ? wheelAt(car, spot) : car.at(spot);
    }
    const isWheel = (n) => M.WHEELS.indexOf(n) >= 0;
    // (how far the face stands out from the hub point, measured on the renders of the two front corner views: the
    // front wheels' points sit nearer their faces than the rear ones'; the near front wheel is also the larger one)
    const FRONT = { FL: 1, FR: 1 }, wheelAt = (car, w) => C3.wheelFace(car, w, FRONT[w] ? 0.06 : 0.13), wheelK = (w) => (FRONT[w] ? 1.15 : 1);

    /* ---------- the Status page ---------- */

    /** The page's room: top, bottom, left, right. */
    const room = () => ({ T0: TOP - 12, B: TOP + UI.hh(), L: X0 + 4, R: X1 });
    const LEFT_W = 318, BAND_H = 104, CAR_BIG = 1.7;
    // as large as the room over the row of figures lets it stand (a lower screen has a smaller car, never one over the row)
    const carFit = () => { const q = room(); return Math.min(CAR_BIG, CAR_BIG * (q.B - BAND_H - q.T0) / 435) / (C3.hasSet('hero') ? 2 : 1); };
    // (a pack with the large still view, set hero, at twice the side set's scale: the same size on the page, sharp)
    // a wheel on the picture, as parts of the picture's width: seen from a front corner it is a narrow oval
    const WRY = 0.047, wrxOf = (yaw) => WRY * 1.08 * Math.max(0.3, Math.abs(Math.sin(yaw * Math.PI / 180)));
    // the tyre detail's camera: how much nearer, where the wheel comes to stand, the ring against the tyre
    const CAM_Z = 0.4, CAM_X = 0.66, RING_K = 0.92;
    // the far side's wheels are seen from the other front corner
    const yawOf = (right) => (right ? 360 - HERO.yaw : HERO.yaw);
    /**
     * Where the car stands on Status (the tyre detail starts its camera from the same picture). The picture is wider than
     * the car in it, so its box reaches under the lanes beside it: only the car itself has to clear them.
     */
    function carBox() {
        const r = room(), x0 = r.L + LEFT_W, x1 = r.R - 150, y1 = r.B - BAND_H;
        const cx = (x0 + x1) / 2 + 46, cy = (r.T0 + y1) / 2;
        return { x: cx - 600, y: cy - 290, w: 1200, h: 580 };
    }

    function statusPage(cv, S, V, A, t) {
        const D = statusData(S), u = unitsOf(S.values), r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R;
        const bandH = BAND_H, leftW = LEFT_W;
        // the lit scene (UI.look.scene): what holds the page's parts apart
        const AB = UI.look.black && UI.look.scene, day = !!UI.look.day, bandTop = B - bandH - (AB ? 14 : 12);
        // the car, large, on its floor: the ambient light by night; by day a true shadow where it touches the floor,
        // and the ambient colour as a faint light around it
        if (AB && day) UI.floorPool(cv, (carBox().x + carBox().w / 2), bandTop - 60, 420, 96, UI.amb(0.85), 0.75);
        const car = C3.drawCar(cv, carBox(), HERO, Object.assign({ set: 'hero', fit: true, maxFit: carFit(), lift: 6 }, UI.carFloor({ floor: UI.amb(0.85), spread: [0.95, 1.05] })));
        // (laid over the car's shadow, so that the figures stand on clean ground)
        if (AB) {
            // b: the figures on one continuous band; the lane of words stands on the scene, a fine divider beside it (no band where the car has given no figure yet)
            if (D.groups && D.groups.length) UI.sceneBand(cv, L - 16, bandTop, R - L + 32, B - bandTop + 6);
            UI.fineDivider(cv, L + leftW + 26, T0 + 4, 0, bandTop - T0 - 26);
        }
        const wrx = car.w * wrxOf(HERO.yaw), wry = car.w * WRY, seen = {}, sizeOf = (w) => C3.wheelSize(car, w) || { rx: wrx * wheelK(w), ry: wry * wheelK(w) };
        D.todo.forEach((q) => {
            const p = spotAt(car, q.spot);
            if (!p || seen[q.spot]) return;
            seen[q.spot] = 1;
            const w = isWheel(q.spot), rx = w ? sizeOf(q.spot).rx : 13, ry = w ? sizeOf(q.spot).ry : 13;
            ring(cv, p.x, p.y, rx, ry, q.level);
            if (cv.target) cv.target(p.x - rx - 10, p.y - ry - 10, 2 * rx + 20, 2 * ry + 20, () => (w ? A.wheel(q.spot) : A.tab(q.page)), 'hs|spot|' + q.key, 14);
        });
        // the tyres: the two near wheels have theirs beside them, the far side's two stand above the car
        if (car.w && D.wheels.length) {
            const at = {}; M.WHEELS.forEach((w) => { at[w] = wheelAt(car, w); });
            const by = {}; D.wheels.forEach((q) => { if (q.press != null) by[q.w] = q; });      // a wheel that sent nothing has no tag
            const maxY = B - bandH - 46, rx = Math.min(R - 190, at.RL ? at.RL.x + wrx + 34 : R - 190);
            if (at.RL && by.RL) { wheelTag(cv, by.RL, rx, at.RL.y - 8, u, A, false, R - rx); cv.fillRect(at.RL.x + wrx + 6, at.RL.y - 20, rx - at.RL.x - wrx - 14, 1, ink(0.45)); }
            if (at.RL && by.RR) wheelTag(cv, by.RR, rx, Math.max(T0 + 34, at.RL.y - car.h * 0.36), u, A, false, R - rx);
            if (at.FL && by.FL) {
                // (a tag held up by the values below it moves out from under the sill; by day it also clears the car's shadow)
                const yWant = at.FL.y + wry * 0.75, yT = Math.min(maxY - (by.FL.under != null ? 26 : 0), yWant);
                wheelTag(cv, by.FL, at.FL.x + wrx + (AB && day ? 170 : 22) + (AB ? Math.min(60, (yWant - yT) * 1.4) : 0), yT, u, A);
            }
            // (the far side's two wheels stand in the top corners, front at the left as the car's nose is)
            if (by.FR) wheelTag(cv, by.FR, L + leftW + 30, T0 + 34, u, A, false, 230);
        }
        // the left lane: what the app knows, in words, then what to do
        let y = T0 + 30;
        sign(cv, D.head.level, L + 15, y - 10, 30);
        const hl = UI.fitLines(cv, D.head.text, 30, { font: 'light' }, leftW - 44);
        UI.fitText(cv, D.head.text, L + 40, y, 30, ink(), { font: 'light' }, leftW - 44);
        y += 30 + (hl.lines.length - 1) * hl.pitch;
        const cap = (x) => (x ? x.charAt(0).toUpperCase() + x.slice(1) : x);
        const under = [cap(UI.litText(D.checked)), D.km].filter(Boolean).join('  ·  ');
        if (under) { const ul = UI.fitLines(cv, under, 22, { font: 'label', literal: true }, leftW); UI.fitText(cv, under, L, y, 22, ink(SOFT), { font: 'label', literal: true }, leftW); y += 27 + (ul.lines.length - 1) * ul.pitch; }
        {
            // (before the first score: "Score --", so what the score is can still be read from its (i))
            const sw = cv.text(D.score ? UI.litText('Score') + ' ' + D.score.value + ' ' + UI.litText('of 100') : UI.litText('Score') + ' --', L, y, 22, ink(SOFT), { font: 'label', literal: true });
            UI.infoIcon(cv, L + sw + 22, y - 6);
            UI.infoTarget(cv, L - 6, y - 29, sw + 50, 44, info('score'));
            y += 27;
        }
        if (D.todo.length) {
            y += 16;
            cv.text(UI.litText('To do').toUpperCase(), L, y, 22, ink(SOFT), { font: 'label', spacing: 2, literal: true });
            y += 12;
            const tw = leftW - 66, rows = D.todo.map((q) => {
                // (a note of more than two lines is left out: it is on the page a tap opens)
                const a = UI.fitLines(cv, q.title, 22, { font: 'bold' }, tw), b0 = q.step ? UI.fitLines(cv, q.step, 22, { font: 'label' }, tw) : null, b = b0 && b0.lines.length <= 2 ? b0 : null;
                return { q: q, a: a, b: b, h: 14 + a.lines.length * a.pitch + (b ? b.lines.length * b.pitch : 0) + 8 };
            });
            const room2 = Math.max(60, B - bandH - 14 - y);
            // a low screen: where not even two entries fit with their notes, the entries stand without them (the note is on the page a tap opens)
            if (rows.length > 1 && rows[0].h + rows[1].h > room2) rows.forEach((o) => { o.b = null; o.h = 14 + o.a.lines.length * o.a.pitch + 6; });
            const total = rows.reduce((n, o) => n + o.h, 0);
            const sc = UI.scroller(cv, 'hs|todo', L - 6, y, leftW + 4, Math.min(total, room2), total);
            sc.begin();
            let yy = y - sc.off;
            rows.forEach((o) => {
                if (sc.shows(yy, o.h)) {
                    const q = o.q;
                    sign(cv, q.level, L + 13, yy + 26, 26);
                    UI.fitText(cv, q.title, L + 40, yy + 34, 22, ink(), { font: 'bold' }, tw);
                    if (o.b) UI.fitText(cv, q.step, L + 40, yy + 34 + o.a.lines.length * o.a.pitch - 1, 22, stateCol(q.level), { font: 'label' }, tw);
                    if (cv.target) cv.target(L - 6, yy + 2, leftW, o.h, () => (isWheel(q.spot) ? A.wheel(q.spot) : A.tab(q.page)), 'hs|todo|' + q.key, 10);
                }
                yy += o.h;
            });
            sc.end();
        }
        // the living figures: one quiet row under a fine line of the ambient light
        if (!D.groups.length) return;
        const tap = (g) => (A.tab && g.page != null ? () => A.tab(g.page) : null);
        if (AB) UI.valueRow(cv, D.groups, L + 6, B - bandH + 8, R - L - 12, tap, 'hs|g|', { line: false, dividers: bandH - 24 });
        else UI.valueRow(cv, D.groups, L, B - bandH + 8, R - L, tap, 'hs|g|');
    }

    /* ---------- the tyre detail ---------- */

    const WARN_STEPS = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3];
    let camWheel = null;
    const pickWheel = (S, V, W4) => { const fl = (W4.filter((q) => q.level === 'warm')[0] || {}).w; return V.wheel && W4.some((q) => q.w === V.wheel) ? V.wheel : fl || 'RL'; };
    const colX = () => { const r = room(); return r.L + Math.round((r.R - r.L) * 0.385); };
    /**
     * The car under the tyre detail (drawn before the menu, UI.header's under): the camera goes to the wheel. The same
     * kind of picture as on Status, shown larger about the wheel by the renderer (lib/car3d.js o.cam): no new picture is made, so
     * the move never stalls. The far side's wheels are seen from the other front corner.
     */
    function tyreCar(cv, S, V, A, t) {
        const W4 = wheels(S), r = room(), T0 = r.T0, B = r.B, L = r.L, sel = pickWheel(S, V, W4), q = W4.filter((x) => x.w === sel)[0];
        if (camWheel !== sel) { camWheel = sel; UI.animSet('hs|cam', 0); }
        const p = UI.anim('hs|cam', 1, 520), e = p * p * (3 - 2 * p);
        const right = sel === 'FR' || sel === 'RR', view = { yaw: yawOf(right), pitch: HERO.pitch }, cx = colX();
        const rest = e >= 0.999, fa = rest ? UI.anim('hs|floor', 1, 500) : (UI.animSet('hs|floor', 0), 0);
        // (a modest move: the picture is the Status one shown larger, so the nearer it goes the softer it gets; the car's
        // half round the wheel stays whole on the page. Sharp close-ups need their own pictures, see the render order)
        // a pack with this wheel's own close-up (set wheelRL ...): that picture, sharp, coming up out of the black; else
        // the Status picture brought nearer
        // (the wheel's own render: nearly side-on, the wheel in the picture's middle and about 400 px across. It stands at
        // the middle of the room left of the figures, pixel for pixel; the car runs out of the picture, so its edges fade)
        const close = C3.hasSet('wheel' + sel), sub = close ? C3.subject('wheel' + sel) : null, wx = L + (cx - L) * 0.47 - 20, wy = T0 + (B - T0) * 0.5;
        if (close && !UI.look.day) UI.floorPool(cv, wx, wy + 150 * e, 330, 60, UI.amb(0.9), 0.75 * e);
        const car = close
            ? C3.drawCar(cv, { x: wx - 700, y: wy - 400, w: 1400, h: 800 }, { yaw: sub.yaw, pitch: sub.pitch }, { set: sub.set, size: 'L', floor: false })
            : C3.drawCar(cv, carBox(), view, Object.assign({ set: 'hero', fit: true, maxFit: carFit(), lift: 6 }, UI.carFloor({ floor: rest ? UI.amb(0.9) : false, floorA: fa, floorOn: sel, spread: [0.3, 0.62] }), {
                cam: { z: 1 + CAM_Z * e, on: sel, x: L + (cx - L) * CAM_X, y: T0 + (B - T0) * 0.58, e: e } }));
        const h2 = wheelAt(car, sel);
        if (h2) {
            const ws = C3.wheelSize(car, sel), rx = ws ? ws.rx : car.w * wrxOf(HERO.yaw) * wheelK(sel) * RING_K, ry = ws ? ws.ry : car.w * WRY * wheelK(sel) * RING_K;
            // the wheel a little lighter than the render gives it (a dark wheel on a black page says nothing)
            const n = 40, oval = (kx) => { const pts = []; for (let i = 0; i <= n; i++) { const a = i / n * 2 * Math.PI; pts.push([h2.x + Math.cos(a) * rx * kx, h2.y + Math.sin(a) * ry * kx]); } return pts; };
            if (!close) [0.75, 0.45, 0.18].forEach((kx) => cv.stroke(oval(kx), rx * 0.42, ink(0.05 * e)));
            if (q && q.level !== 'dim') ring(cv, h2.x, h2.y, rx, ry, q.level === 'warm' ? 'warm' : 'ok', e);
        }
        // the car fades into the black: under the figures at its right, and under the top line (the page has no frame)
        UI.blackFade(cv, cx - 190, 160, 1);
        UI.blackCover(cv, cx - 30, -300, 2000, 1500);
        UI.blackFade(cv, T0 - 8, 54, -1, true);
        if (close) {
            // the close-up is cut by the picture's own edges: out into the black at the menu's side and at the foot too
            UI.blackFade(cv, L - 30, 150, -1);
            UI.blackCover(cv, -300, -300, L - 30 + 300, 1500);
            // (by day the render's dark ground under the car would stand on the light page as smoke: the page begins right
            // under the tyre, and what stays dark is the shadow under the car, a small one where the tyre stands)
            if (UI.look.day && h2) {
                const ws2 = C3.wheelSize(car, sel), wrx2 = ws2 ? ws2.rx : 110, fy = Math.min(B - 44, h2.y + (ws2 ? ws2.ry : 150) * 0.94);
                UI.blackFade(cv, fy, 30, 1, true); UI.blackCover(cv, L - 30, fy + 29, cx - L + 40, B + 60 - fy);
                // the light floor's own small shadow, where the tyre stands on it
                UI.floorPool(cv, h2.x + wrx2 * 0.1, fy + 9, wrx2 * 1.7, 17, [18, 24, 34], 0.6, true);
            }
            else UI.blackFade(cv, B - 50, 62, 1, true);
        }
    }
    function tyrePage(cv, S, V, A, t) {
        const W4 = wheels(S), u = unitsOf(S.values), ty = S.tyres || {}, r = room(), T0 = r.T0, B = r.B, R = r.R, cx = colX();
        if (!W4.length || !W4.some((w) => w.press != null)) {
            // nothing from the sensors yet: said plainly, the car still there
            sign(cv, 'dim', cx + 13, T0 + 22, 26);
            UI.fitText(cv, 'Waiting for the tyre pressure sensors', cx + 38, T0 + 30, 24, ink(), { font: 'label' }, R - cx - 80);
            UI.fitText(cv, 'They send their values after a few minutes of driving.', cx, T0 + 64, 22, ink(SOFT), { font: 'label' }, Math.min(520, R - cx));
            UI.infoIcon(cv, R - 16, T0 + 22); UI.infoTarget(cv, R - 60, T0 - 4, 60, 52, info('tyres'));
            return;
        }
        const sel = pickWheel(S, V, W4), q = W4.filter((x) => x.w === sel)[0];
        // the wheel chosen, in words and its number
        let y = T0 + 26;
        const warm = q.level === 'warm', midW = Math.round((R - cx) * 0.49) - 26;
        if (warm) sign(cv, 'warm', cx + 12, y - 8, 24);
        const tw = cv.text(UI.litText(q.name + ' tyre'), cx + (warm ? 34 : 0), y, 22, warm ? C.amber : ink(SOFT), { font: 'label', literal: true });
        UI.infoIcon(cv, cx + (warm ? 34 : 0) + tw + 26, y - 7);
        UI.infoTarget(cv, cx - 6, y - 30, tw + 80, 44, info('tyres'));
        y += 72;
        const pv = q.press == null ? '--' : u.press(q.press).toFixed(u.pressD);
        const bw = cv.text(pv, cx - 2, y, 72, ink(), { font: UI.thin(cv, pv, 72), literal: true });
        const uw = cv.text(u.pressU, cx + bw + 10, y, 24, ink(SOFT), { font: 'label', literal: true });
        if (q.under != null) cv.text(u.press(q.under).toFixed(u.pressD) + ' ' + u.pressU + ' ' + UI.litText('under target'), cx + bw + uw + 28, y, 22, C.amber, { font: 'label', literal: true });
        y += 36;
        const mine = sel === (ty.leak || ty.low || ty.under);
        const said = mine && ty.text ? ty.text : q.press == null ? 'No pressure from this wheel yet' : warm ? '' : 'Nothing to do on this wheel';
        if (said) { const l1 = UI.fitLines(cv, said, 24, { font: 'bold' }, midW); UI.fitText(cv, said, cx, y, 24, ink(), { font: 'bold' }, midW); y += l1.lines.length * l1.pitch; }
        if (mine && ty.hint) { const l2 = UI.fitLines(cv, ty.hint, 22, { font: 'label' }, midW); UI.fitText(cv, ty.hint, cx, y, 22, ink(SOFT), { font: 'label' }, midW); y += l2.lines.length * l2.pitch; }
        // the last four weeks, cold: this wheel strong, the other three fine and dim, two marks on the axis
        const cold = S.cold || {}, ser = (w) => (cold[w] || []).map((pt) => u.press(pt[1])), me = ser(sel);
        const ch = { x: cx + 56, y: y + 34, w: midW - 62, h: B - 36 - (y + 34) };
        if (me.length > 1 && ch.h >= 56) {
            const all = M.WHEELS.reduce((a, w) => a.concat(ser(w)), []), lo0 = Math.min.apply(null, all), hi0 = Math.max.apply(null, all), pad = Math.max(0.015, (hi0 - lo0) * 0.12), lo = lo0 - pad, hi = hi0 + pad;
            const yy = (v) => ch.y + ch.h - (v - lo) / (hi - lo) * ch.h, step = (hi - lo) > 0.3 ? 0.2 : (hi - lo) > 0.12 ? 0.1 : 0.05;
            // what the lines are, with a sample of each (the chosen wheel's line is the thick one: told by weight too)
            const lc = warm ? C.amber : ink();
            cv.fillRect(cx, y + 10, 26, 4, lc);
            let lx = cx + 34 + cv.text(UI.litText(q.name), cx + 34, y + 18, 22, ink(SOFT), { font: 'label', literal: true }) + 22;
            cv.fillRect(lx, y + 11, 26, 2, UI.levelInk());
            lx += 34 + cv.text('the other three', lx + 34, y + 18, 22, ink(SOFT), { font: 'label' }) + 22;
            if (lx + cv.textWidth(UI.litText('cold') + ', ' + u.pressU, 22, { font: 'label', literal: true }) <= cx + midW) cv.text(UI.litText('cold') + ', ' + u.pressU, lx, y + 18, 22, ink(SOFT), { font: 'label', literal: true });
            for (let v = Math.ceil(lo / step - 1e-9) * step; v < hi; v += step) { cv.fillRect(ch.x, Math.round(yy(v)), ch.w, 1, ink(0.2)); cv.text(v.toFixed(2), ch.x - 10, yy(v) + 7, 22, ink(SOFT), { font: 'label', align: 'right', literal: true }); }
            const line = (vals, c, lw) => cv.stroke(vals.map((v, i) => [ch.x + ch.w * i / (vals.length - 1), yy(v)]), lw, c);
            M.WHEELS.filter((w) => w !== sel).forEach((w) => { const s = ser(w); if (s.length > 1) line(s, UI.levelInk().slice(0, 3).concat([120]), 1.4); });
            line(me, lc, 3.4);
            cv.circle(ch.x + ch.w, yy(me[me.length - 1]), 5.5, lc);
            cv.text('4 weeks ago', ch.x, B - 8, 22, ink(SOFT), { font: 'label' });
            cv.text('today', ch.x + ch.w, B - 8, 22, ink(SOFT), { font: 'label', align: 'right' });
        }
        // all four wheels, as they stand on the car; a tap takes the camera to that wheel
        const gx = cx + midW + 50, cw = Math.floor((R - gx) / 2), hasLife = W4.some((w) => w.life != null), ch0 = hasLife ? 122 : 100;
        // the column takes the page's whole height: what room is left over goes between its three parts
        const air = Math.max(0, Math.min(40, Math.floor((B - T0 - (2 * ch0 + 176)) / 4))), ch2 = ch0 + air;
        [['FL', 0, 0], ['FR', 1, 0], ['RL', 0, 1], ['RR', 1, 1]].forEach((g) => {
            const w = W4.filter((x) => x.w === g[0])[0];
            if (!w) return;
            const x = gx + g[1] * cw, yy = T0 + 4 + g[2] * ch2, wm = w.level === 'warm', on = w.w === sel;
            if (on) cv.roundRect(x - 14, yy + 4, 4, (hasLife ? 106 : 82), 2, UI.amb(1, true));      // as tall as its block's words
            if (wm) sign(cv, 'warm', x + 11, yy + 13, 20);
            cv.text(UI.litText(w.name), x + (wm ? 28 : 0), yy + 20, 22, wm ? C.amber : ink(on ? 1 : SOFT), { font: 'label', literal: true });
            num(cv, x, yy + 56, w.press == null ? '--' : u.press(w.press).toFixed(u.pressD), u.pressU, 34, wm ? C.amber : null);
            const bits = [w.temp != null ? Math.round(u.temp(w.temp)) + ' ' + u.tempU : null, w.target != null ? UI.litText('target') + ' ' + u.press(w.target).toFixed(1) : null].filter(Boolean).join('  ·  ');
            if (bits) UI.fitText(cv, bits, x, yy + 81, 22, ink(SOFT), { font: 'label', literal: true }, cw - 16);
            if (w.life != null) {
                const lw = cv.text(UI.litText('Sensor'), x, yy + 105, 22, ink(SOFT), { font: 'label', literal: true });
                const bar = lw + 56 + 50 <= cw - 18;       // the small level only where the column has the room
                if (bar) UI.fineLevel(cv, x + lw + 8, yy + 96, 40, w.life / 100);
                cv.text(w.life + ' %', x + lw + (bar ? 56 : 8), yy + 105, 22, w.life <= M.SENSOR_LOW ? C.amber : ink(), { font: 'bold', literal: true });
            }
            if (cv.target && A.wheel) cv.target(x - 14, yy, cw - 6, ch2 - 6, () => A.wheel(w.w), 'hs|tw|' + w.w, 10);
        });
        // the warning limit: the app's own setting (tyreWarn), on a slider
        const sy = T0 + 4 + 2 * ch2 + 2 + air;
        ambLine(cv, gx - 14, sy, R - gx + 14);
        const warnV = ((S.values || V.values || {}).tyreWarn) || 0.1;
        const wl = UI.fitText(cv, 'Warn when a tyre is this much lower', gx, sy + 30, 22, ink(SOFT), { font: 'label' }, R - gx), dy = (wl - 1) * 22;
        const vw = numW(cv, u.press(0.25).toFixed(2), u.pressU, 30) + 6;
        const sl = UI.slide(cv, gx + 8, sy + 62 + dy, R - gx - vw - 36, warnV, { steps: WARN_STEPS, key: 'tyreWarn', onChange: (v) => A.setting('tyreWarn', v) });
        num(cv, R - vw, sy + 73 + dy, u.press(sl.value).toFixed(2), u.pressU, 30);
        // the set on the car; a tap opens the three sets
        const ts = S.tyreSets || {}, onSet = ts.on ? (M.TYRE_SETS.filter((s) => s[0] === ts.on)[0] || [])[1] : null, ly = sy + 116 + dy + air;
        if (ly <= B - 2) {
            UI.drawIcon(cv, 'tyre', gx + 12, ly - 8, 24, ink(), UI.amb());
            UI.fitText(cv, onSet ? onSet + ' tyres on the car' : 'Your tyre sets', gx + 34, ly, 22, ink(), { font: 'label' }, R - gx - 60);
            const sizes = onSet ? M.tyreSetText(ts, ts.on, (S.values || {}).units).replace(/^[^:]*: /, '').split(', ').filter((x) => /R\d/.test(x)).map((x) => UI.litText(x)).join('  ·  ') : '';
            if (sizes && ly + 26 <= B) UI.fitText(cv, sizes, gx + 34, ly + 26, 22, ink(SOFT), { font: 'label', literal: true }, R - gx - 60);
            cv.stroke([[R - 14, ly - 14], [R - 7, ly - 7], [R - 14, ly]], 2, ink(SOFT));
            if (cv.target && A.askTyreSets) cv.target(gx - 6, ly - 30, R - gx + 6, 44, () => A.askTyreSets(), 'hs|sets', 10);
        }
    }

    return { statusData, statusPage, tyrePage, tyreCar, findings, headline, HERO };
};
