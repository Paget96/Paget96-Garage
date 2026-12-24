// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health's pages in the black look (owner 2026-12-23: every page in the style of Status): no boxed cards, open rows with
 * a fine line under them, large values, one page with a scroll instead of a list of links. Each page shows what the
 * page of the other themes shows, from the same model; the parts are the shared ones of lib/ui.js.
 */
module.exports = function (X) {
    const UI = X.UI, M = X.M, unitsOf = X.unitsOf, info = X.info;
    const TOP = UI.CONTENT_TOP, X0 = UI.MARGIN, X1 = UI.W - UI.MARGIN;
    const ink = (a) => UI.blackInk(a), C3 = X.C3;
    const SVC_KEY = 'p96health|service';

    /** The words of a list's foot note, in the pale ink or a state's colour. Returns the height it took. */
    function note(cv, x, y, w, text, level) {
        const L = UI.fitLines(cv, UI.litText(text), 22, { font: 'label', literal: true }, w);
        UI.fitText(cv, UI.litText(text), x, y + 18, 22, level ? UI.stateInk(level) : ink(0.82), { font: 'label', literal: true }, w);
        return L.lines.length * L.pitch + 8;
    }

    /* ---------- Service: the car's list, your intervals, the parts; under them the levels and the warm-up ---------- */

    /** A service item of the car as a row: the distance large where the car counts one, else its words. */
    function carRow(S, it, A) {
        const u = unitsOf(S.values), km = it.kmLeft != null && it.kmLeft >= 0, parts = String(it.left || '').split(', ');
        // the second half of the car's words ("due 09/2027") under the name when the distance stands large beside it
        const rest = km && parts.length > 1 ? parts.slice(1).join(', ') : null, restT = rest ? UI.litText(rest) : null;
        const whole = !km || (rest && restT === rest && UI.litText('Service') !== 'Service');
        return { icon: X.serviceIcon(it.name), title: it.name, sub: whole ? it.left : rest || '', subLevel: it.color,
            value: km ? M.fmtThousands(u.dist(it.kmLeft)) : null, unit: km ? u.distU : null, wordLevel: it.color,
            frac: it.frac == null ? null : it.frac, fracLevel: it.color, key: 'cbs|' + it.id, onPress: () => A.askReset(it) };
    }
    function oursRow(o, A) {
        return { icon: X.serviceIcon(o.name), title: o.name, sub: String(o.everyText || '').split(',')[0], value: o.leftText, valueSize: 24, wordLevel: o.color,
            frac: o.frac == null ? null : o.frac, fracLevel: o.color, key: 'ours|' + o.key, onPress: () => A.askDone(o) };
    }
    /** The levels as rows: [name, part 0..1, words, level]. The same four the Fluids page of the other themes shows. */
    function levelRows(S) {
        const fl = S.fluids || {}, cp = S.caps, fluid = (S.service || []).filter((s) => s.id === 0x03)[0];
        return [
            M.has(cp, 'oilLevel') && ['Engine oil level', fl.oilCl == null ? null : Math.min(1, fl.oilCl / 100), fl.oilCl == null ? 'not read yet' : fl.oilCl < 20 ? 'low, top up now' : 'OK, ' + (fl.oilCl / 100).toFixed(2) + ' l above min', fl.oilCl == null ? 'dim' : fl.oilCl < 20 ? 'bad' : 'ok', 'drop'],
            M.has(cp, 'cc') && ['Coolant level', fl.coolantLow == null ? null : 1, fl.coolantLow == null ? 'no word from the car' : fl.coolantLow ? 'low: the car warns' : 'OK, no warning', fl.coolantLow ? 'bad' : fl.coolantLow == null ? 'dim' : 'ok', 'temp'],
            M.has(cp, 'cc') && ['Washer fluid', fl.washerLow == null ? null : fl.washerLow ? 0.15 : 1, fl.washerLow == null ? 'no word from the car' : fl.washerLow ? 'low, top up soon' : 'OK, no warning', fl.washerLow ? 'warm' : fl.washerLow == null ? 'dim' : 'ok', 'drop'],
            fluid && ['Brake fluid', fluid.frac, 'due in ' + fluid.left.replace(' left', ''), fluid.color, 'drop'],
        ].filter(Boolean);
    }

    /* ---------- Service: the road ahead ---------- */

    // A thing due by date only has no distance of its own: it stands on the road where this many km a year would bring
    // it: the car's own yearly average once its odometer was read over 60 days (S.kmYear), else a fixed 15 000, and the
    // page says which (owner 2026-12-24).
    let KM_YEAR = M.KM_YEAR_GUESS;
    /** Everything that comes, nearest first: { key, src ('car' | 'yours'), name, at (km from now), byDate, value, sub, level, frac, open }. */
    function ahead(S, A) {
        const u = unitsOf(S.values), out = [];
        KM_YEAR = S.kmYear || M.KM_YEAR_GUESS;
        (S.service || []).forEach((it) => {
            const km = it.kmLeft != null, parts = String(it.left || '').split(', ');
            out.push({ key: 'cbs|' + it.id, src: 'car', name: it.name, byDate: !km, at: km ? Math.max(0, it.kmLeft) : it.monthsLeft != null ? Math.max(0, it.monthsLeft) * KM_YEAR / 12 : null,
                value: km && it.kmLeft >= 0 ? M.fmtThousands(u.dist(it.kmLeft)) + ' ' + UI.litText(u.distU) : UI.litText(parts[0]), sub: km && parts.length > 1 ? parts.slice(1).join(', ') : km && it.kmLeft < 0 ? parts[0] : '',
                big: km && it.kmLeft >= 0 ? [M.fmtThousands(u.dist(it.kmLeft)), u.distU] : [UI.litText(parts[0]), ''], level: it.color, frac: it.frac, open: () => A.askReset(it), spot: /brake/i.test(it.name) ? (/rear/i.test(it.name) ? 'RR' : 'FR') : /oil|engine|spark|plug|coolant|air/i.test(it.name) ? 'bonnet' : null });
        });
        (S.ours || []).forEach((o) => {
            const isKm = o.every >= 500;
            out.push({ key: 'ours|' + o.key, src: 'yours', name: o.name, byDate: !isKm, at: o.left == null ? null : isKm ? Math.max(0, o.left) : Math.max(0, o.left) * KM_YEAR,
                value: UI.litText(o.leftText), sub: String(o.everyText || '').split(',')[0], big: [UI.litText(o.leftText), ''], level: o.color, frac: o.frac, open: () => A.askDone(o),
                spot: /oil|plug|coolant|air/i.test(o.name) ? 'bonnet' : null });
        });
        return out.sort((p, q) => (p.at == null ? 1e9 : p.at) - (q.at == null ? 1e9 : q.at));
    }
    const glyphOf = (q) => (cv, cx, cy) => UI.roadMark(cv, cx, cy, q.src === 'car' ? 'dot' : 'diamond', q.byDate, q.level, 7);

    function servicePage(cv, S, V, A, t) {
        // (a canvas that gives no room below the page: the drawing's own height)
        const T0 = TOP - 12, B = TOP + (isFinite(UI.hh()) ? UI.hh() : 392), W = X1 - X0, gap = 44, H1 = B - T0, u = unitsOf(S.values);
        const all = ahead(S, A), onRoad = all.filter((q) => q.at != null), first = all[0];
        const parts = (S.parts || []).map((p) => [p, true]).concat((S.partsOff || []).map((p) => [p, false]));
        const canReset = (S.service || []).some((it) => it.resettable);
        const msg1 = S.serviceMsg || (canReset ? 'Tap an item for its detail, or to reset it after the work.' : 'From the car (CBS). Tap an item for its detail.');
        // under the road, by scrolling: everything in one list (two columns), the parts beside it; then the levels
        const w3 = 250, lw2 = Math.floor((W - w3 - 2 * gap) / 2), half = Math.ceil(all.length / 2);
        const rowsOf = all.map((q) => ({ glyph: glyphOf(q), title: q.name, sub: q.sub, subLevel: q.level, value: q.value, valueSize: 24, wordLevel: q.level, frac: q.frac == null ? null : q.frac, fracLevel: q.level, key: q.key, onPress: q.open }));
        const hs = rowsOf.map((r) => UI.openRowH(cv, lw2, r, 66)), sum = (a) => a.reduce((p, q) => p + q, 0);
        const listH = Math.max(sum(hs.slice(0, half)), sum(hs.slice(half))), colH = Math.max(listH + 96, parts.length * 52 + 170) + 14;
        const levels = levelRows(S), cp = S.caps, warmCol = M.has(cp, 'oilTemp') || M.has(cp, 'coolantTemp'), md = M.has(cp, 'mdiff');
        const lowH = levels.length || warmCol || md ? Math.max(levels.length * 70 + 54, warmCol ? 330 : 0, md && !warmCol ? 200 : 0) + (md && warmCol ? 190 : 0) : 0;
        const sc = UI.scroller(cv, SVC_KEY, X0 - 8, T0, W + 16, B - T0, H1 + 30 + colH + (lowH ? 28 + lowH : 0));
        sc.begin();
        let y = T0 - sc.off;
        if (sc.shows(y, H1)) {
            // the car at now, looking down its road; the part the next thing is about lit on it
            const rows2 = H1 >= 500 ? 2 : 1, yr = y + H1 - (rows2 > 1 ? 196 : 138), carH = yr - (rows2 > 1 ? 150 : 92) - y;
            // (what is under the bonnet, the oil, the plugs, the filters: the open engine bay where the pack has it, the
            // engine lit; it runs out of its picture at the top and the right, so it fades into the black there)
            if (C3 && first && first.spot === 'bonnet' && C3.hasSet('engine')) {
                // (made smaller where the room over the line of what comes is lower than the picture)
                const sub = C3.subject('engine'), ex = X0 + 250, bh = carH + 36, ey = y - 4 + bh / 2;
                UI.floorPool(cv, ex + 10, ey + bh * 0.4, Math.min(420, bh * 1.2), Math.min(70, bh * 0.2), UI.amb(0.8), 0.7);
                const car = C3.drawCar(cv, { x: ex - 450, y: y - 4, w: 900, h: bh }, { yaw: sub.yaw, pitch: sub.pitch }, { set: sub.set, size: bh >= 400 ? 'L' : 'S', floor: false });
                const hw = car.w / 2, hh = car.h / 2;
                UI.blackFade(cv, ex + hw - 110, 112, 1, false, [ey - hh - 4, ey + hh + 4], true);
                UI.blackFade(cv, ey - hh - 2, 70, -1, true, [ex - hw - 4, ex + hw + 4], true);
                UI.blackFade(cv, ey + hh - 40, 42, 1, true, [ex - hw - 4, ex + hw + 4], true);
                UI.blackFade(cv, ex - hw - 2, 60, -1, false, [ey - hh - 4, ey + hh + 4], true);
                const sp = car.at('engine');
                if (sp) UI.spotRing(cv, sp.x, sp.y, car.w * 0.085, car.w * 0.05, first.level === 'bad' || first.level === 'warm' ? first.level : 'ok');
            } else if (C3) {
                const car = C3.drawCar(cv, { x: X0 - 130, y: y - 50, w: 800, h: carH + 110 }, { yaw: C3.subject('side').yaw, pitch: 70 }, Object.assign({ set: 'hero', fit: true, maxFit: Math.min(1.05, carH / 178) / (C3.hasSet('hero') ? 2 : 1), lift: 4 }, UI.carFloor({ floor: UI.amb(0.8), spread: [0.9, 1] })));
                const sp = first && first.spot && car.w ? (first.spot === 'bonnet' ? car.at('bonnet') : C3.wheelFace(car, first.spot, 0.08)) : null;
                if (sp) UI.spotRing(cv, sp.x, sp.y, first.spot === 'bonnet' ? 16 : car.w * 0.036, first.spot === 'bonnet' ? 16 : car.w * 0.05, first.level === 'bad' || first.level === 'warm' ? first.level : 'ok');
            }
            // the one statement: what comes next, large
            const sx = X0 + 560, sw = X1 - sx;
            if (first) {
                const hot = first.level === 'bad' || first.level === 'warm';
                cv.text(UI.litText('Next').toUpperCase(), sx, y + 26, 22, ink(0.82), { font: 'label', spacing: 2, literal: true });
                if (hot) UI.stateSign(cv, first.level, sx + 14, y + 56, 28);
                UI.fitText(cv, first.name, sx + (hot ? 38 : 0), y + 66, 30, ink(), { font: 'light' }, Math.min(sw, 560) - (hot ? 38 : 0));
                const bs = cv.textWidth(first.big[0], 64, { font: UI.thin(cv, first.big[0], 64), literal: true }) > Math.min(sw, 560) - 80 ? 44 : 64;
                const bw = cv.text(first.big[0], sx - 2, y + 80 + bs * 0.86, bs, hot ? UI.stateInk(first.level) : ink(), { font: UI.thin(cv, first.big[0], bs), literal: true });
                if (first.big[1]) cv.text(UI.litText(first.big[1]), sx + bw + 10, y + 80 + bs * 0.86, 24, ink(0.82), { font: 'label', literal: true });
                const under = [first.sub ? UI.litText(first.sub) : '', UI.litText(first.src === 'car' ? 'the car counts it' : 'your interval')].filter(Boolean).join('  \u00b7  ');
                UI.fitText(cv, under, sx, y + 80 + bs * 0.86 + 34, 22, ink(0.82), { font: 'label', literal: true }, Math.min(sw, 420));
                // the two that follow, quieter, in the room beside it: name, what is left, the same shape as on the road
                const tx = sx + 440, then = onRoad.filter((q) => q !== first).slice(0, 2), beside = then.length && X1 - tx >= 260 && !S.serviceMsg;
                // (its press area ends before theirs)
                if (cv.target) cv.target(sx - 8, y + 6, beside ? tx - 14 - (sx - 8) : Math.min(sw, 560), 180, first.open, 'svc|next', 12);
                if (then.length && X1 - tx >= 260 && !S.serviceMsg) {
                    cv.text(UI.litText('Then').toUpperCase(), tx, y + 26, 22, ink(0.82), { font: 'label', spacing: 2, literal: true });
                    then.forEach((q, i) => {
                        const yy = y + 62 + i * 84, lv = q.level === 'bad' || q.level === 'warm' ? q.level : null;
                        UI.roadMark(cv, tx + 9, yy - 8, q.src === 'car' ? 'dot' : 'diamond', q.byDate, lv, 7);
                        UI.fitText(cv, q.name, tx + 30, yy, 24, ink(0.86), { font: 'label' }, X1 - tx - 30);
                        cv.text(q.value, tx + 30, yy + 36, 30, lv ? UI.stateInk(lv) : ink(), { font: 'light', literal: true });
                        if (cv.target && q.open) cv.target(tx - 6, yy - 30, X1 - tx, 78, q.open, 'svc|then|' + q.key, 8);
                    });
                }
            } else UI.fitText(cv, M.has(S.caps, 'cbs') ? 'Waiting for the car\'s service list' : 'Nothing counted yet', sx, y + 66, 30, ink(), { font: 'light' }, sw);
            if (S.serviceMsg) UI.fitText(cv, S.serviceMsg, sx + 600 > X1 - 200 ? sx : sx + 600, sx + 600 > X1 - 200 ? yr - (rows2 > 1 ? 150 : 92) : y + 66, 22, S.serviceMsgColor ? UI.stateInk(S.serviceMsgColor === 'bad' ? 'bad' : S.serviceMsgColor === 'warm' ? 'warm' : 'ok') : ink(0.82), { font: 'label', literal: true }, Math.max(200, X1 - sx - 600));
            // the road: now at the left, everything at its distance; the car's things as dots above, yours as diamonds below
            const far = onRoad.length ? onRoad[onRoad.length - 1].at : 10000, stepKm = far > 45000 ? 10000 : far > 18000 ? 5000 : 2000, max = Math.min(60000, Math.max(stepKm * 2, Math.ceil(far / stepKm) * stepKm));
            UI.roadAhead(cv, X0 + 8, yr, W - 16, { max: max, tick: stepKm, tickText: (v) => M.fmtThousands(u.dist(v)) + (v >= max ? ' ' + UI.litText(u.distU) : ''), now: 'Now', rows: rows2, labels: 5,
                items: onRoad.map((q) => ({ at: q.at, name: q.name, value: q.value, shape: q.src === 'car' ? 'dot' : 'diamond', hollow: q.byDate, level: q.level, onTap: q.open, key: q.key })) });
            // what the shapes are, and how a thing due by date got its place
            const ly = y + H1 - 12, hasCar = M.has(S.caps, 'cbs'), hasOurs = (S.ours || []).length > 0, anyDate = onRoad.some((q) => q.byDate);
            let lx = X0 + 8;
            const key = (shape, hollow, words, inf) => {
                UI.roadMark(cv, lx + 8, ly - 7, shape, hollow, null, 6);
                const tw = cv.text(UI.litText(words), lx + 24, ly, 22, ink(0.82), { font: 'label', literal: true });
                if (inf) { UI.infoIcon(cv, lx + 24 + tw + 20, ly - 7); UI.infoTarget(cv, lx - 4, ly - 28, tw + 64, 40, inf); }
                lx += 24 + tw + (inf ? 62 : 34);
            };
            if (hasCar) key('dot', false, 'the car counts', info('cbs'));
            if (hasOurs) key('diamond', false, 'your intervals', info('ours'));
            if (anyDate) { UI.roadMark(cv, lx + 8, ly - 7, 'dot', true, null, 6); UI.fitText(cv, UI.litText(S.kmYear ? 'due by date: placed by your own' : 'due by date: placed as if you drive') + ' ' + M.fmtThousands(u.dist(KM_YEAR)) + ' ' + UI.litText(u.distU) + ' ' + UI.litText('a year'), lx + 24, ly, 22, ink(0.82), { font: 'label', literal: true }, X1 - lx - 30); }
        }
        y += H1 + 30;
        if (sc.shows(y - 14, 2)) UI.ambLine(cv, X0, y - 14, W);
        const x2 = X0 + lw2 + gap, x3 = X1 - w3;
        if (sc.shows(y, 30)) UI.sectionHead(cv, X0, y, lw2 * 2 + gap, 'Everything ahead');
        let ya = y + 44, yb = y + 44;
        rowsOf.forEach((r, i) => {
            const leftCol = i < half, yy = leftCol ? ya : yb;
            if (sc.shows(yy, hs[i])) UI.openRow(cv, leftCol ? X0 : x2, yy, lw2, hs[i], r);
            if (leftCol) ya += hs[i]; else yb += hs[i];
        });
        if (!all.length) note(cv, X0, y + 44, lw2, 'Waiting for the car\'s service list');
        if (sc.shows(y + 44 + listH + 8, 30)) note(cv, X0, y + 44 + listH + 8, lw2 * 2 + gap, msg1, S.serviceMsgColor);
        if (sc.shows(y, 30)) UI.sectionHead(cv, x3, y, w3, 'Parts', info('parts'));
        parts.forEach((p, i) => {
            const cy = y + 44 + 30 + i * 52;
            if (!sc.shows(cy - 26, 52)) return;
            UI.pick(cv, x3, cy, p[1], p[0], () => A.togglePart(p[0]), 'part|' + p[0], w3);
            cv.fillRect(x3, cy + 25, w3, 1, ink(0.12));
        });
        let ay = y + 44 + parts.length * 52 + 30;
        if (!parts.length) ay += note(cv, x3, y + 52, w3, 'Nothing planned yet');
        if (sc.shows(ay - 24, 96)) {
            UI.textAction(cv, x3, ay, '+', 'Add a part', A.addPart, 'addpart', w3);
            UI.textAction(cv, x3, ay + 48, '+', 'Modifications', A.askMods, 'mods', w3);
        }
        if (lowH) {
            y += colH + 28;
            if (sc.shows(y - 14, 2)) UI.ambLine(cv, X0, y - 14, W);
            const lw = warmCol || md ? Math.round(W * 0.42) : W;
            if (levels.length) {
                if (sc.shows(y, 30)) UI.sectionHead(cv, X0, y, lw, 'Levels', info('levels'));
                levels.forEach((r, i) => { const yy = y + 46 + i * 70; if (sc.shows(yy, 70)) UI.openRow(cv, X0, yy, lw, 70, { icon: r[4], title: r[0], word: r[2], wordLevel: r[3], frac: r[1] == null ? 0 : r[1], fracLevel: r[3] }); });
            }
            const wx = levels.length ? X0 + lw + gap : X0;
            if (warmCol && sc.shows(y, 320)) X.warmChart(cv, S, wx, y - 14, X1 - wx, 330);
            if (md) { const my = y + (warmCol ? 330 : 0); if (sc.shows(my, 180)) X.mdiffCard(cv, S, wx, my, X1 - wx, 180); }
        }
        sc.end();
    }
    /** Open Service at its levels (Fluids of the other themes, and Status' entries about a level). */
    function serviceAtLevels() { UI.scrollTo(SVC_KEY, 1e6); }

    return { servicePage, serviceAtLevels, levelRows };
};
