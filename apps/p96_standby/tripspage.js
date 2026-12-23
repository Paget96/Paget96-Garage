// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** The Trips page: the drives, the months and since the last refuelling (trips.js). make(tools) -> { page, art }. */
const UI = (function () { try { return require('./garage_ui'); } catch (e) { return require('../../lib/ui'); } })();
const C = UI.C, lit = { literal: true }, bold = { font: 'bold', literal: true };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const f1 = (v) => v.toFixed(1);

/** Bars with their value on top and a name under each; vals as shown. */
function bars(cv, x, y, w, h, vals, names) {
    const top = Math.max.apply(null, vals.concat([1])), slot = w / vals.length, bw = Math.min(54, slot * 0.6), ph = h - 50;
    vals.forEach((v, i) => {
        const cx = x + slot * (i + 0.5), bh = v > 0 ? Math.max(4, v / top * ph) : 0, now = i === vals.length - 1;
        cv.fillRect(cx - bw / 2, y + 24 + ph, bw, 1, C.hair);
        if (bh) UI.chartBar(cv, cx - bw / 2, y + 24 + ph - bh, bw, bh, now ? C.accent : UI.withAlpha(C.accent, 0.45));
        cv.text(v > 0 ? String(Math.round(v)) : '0', cx, y + 16 + ph - bh, 15, now ? C.text : C.dim, { align: 'center', font: 'bold', literal: true });
        cv.text(names[i], cx, y + h - 4, 15, now ? C.text : C.dim, { align: 'center', literal: true });
    });
}

/**
 * o: { x0, x1, y, h, info: { list, month, fuel }, U (units), hm (minutes in words), carTime, time (ms -> "18:50") }
 */
function draw(cv, v, st, o) {
    const b = v.book, gap = 14, lw = Math.round((o.x1 - o.x0) * 0.54), rx = o.x0 + lw + gap, rw = o.x1 - rx, now = st.now;
    const dist = (km, d) => o.U.dist(km).toFixed(d) + ' ' + o.U.distU;
    const cur = v.drives && v.drives.cur && v.drives.cur.km >= 0.05 ? v.drives.cur : null, liveKm = cur ? cur.km : 0;
    const off = st.settings.trips === false;
    UI.card(cv, o.x0, o.y, lw, o.h, 'Trips', { info: o.info.list });
    const rows = (cur && !off ? [{ s: cur.start, e: Math.max(cur.end, cur.start), km: cur.km, l: null, live: true }] : []).concat(b ? b.list.slice().reverse() : []);
    if (!rows.length) {
        const cx = o.x0 + lw / 2, cy = o.y + o.h / 2;
        cv.text(off ? 'The trip book is off' : 'No trips yet', cx, cy - 10, 28, C.dim, { font: 'bold', align: 'center', literal: true });
        cv.text(off ? 'Settings: Trip book' : 'Every drive is written down by itself.', cx, cy + 24, 16, C.dim, { align: 'center', literal: true });
    } else {
        // the trips scroll with a finger, as the side menu (owner 2026-12-09 05:03)
        const pitch = 46, top = o.y + 50, sc = UI.scroller(cv, 'sbtrips', o.x0 + 14, top, lw - 22, o.h - 62, rows.length * pitch + 12), y0 = top + 28 - sc.off;
        sc.begin();
        const X = [o.x0 + 22, o.x0 + lw * 0.28, o.x0 + lw * 0.6, o.x0 + lw * 0.8, o.x0 + lw - 22];
        const today = o.carTime(now), same = (a, q) => a.getFullYear() === q.getFullYear() && a.getMonth() === q.getMonth() && a.getDate() === q.getDate();
        rows.forEach((r, i) => {
            const y = y0 + i * pitch, d = o.carTime(r.s), col = r.live ? C.accent : C.text;
            if (!sc.shows(y - 28, pitch - 6)) return;
            if (i) cv.fillRect(o.x0 + 22, y - 30, lw - 44, 1, C.hair);
            cv.text(same(d, today) ? 'Today' : DAY[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()], X[0], y, 18, r.live ? C.accent : C.dim, lit);
            cv.text(o.time(r.s) + (r.live ? ', driving' : ' to ' + o.time(r.e)), X[1], y, 18, col, lit);
            cv.text(dist(r.km, r.km < 100 ? 1 : 0), X[2] + 20, y, 20, col, { font: 'bold', align: 'right', literal: true });
            cv.text(o.hm((r.e - r.s) / 60000), X[3] + 10, y, 18, col, { align: 'right', literal: true });
            // whole litres only, and only from 2 on: one litre up or down is the slope the car stands on
            cv.text(r.l !== null && r.l >= 2 ? 'about ' + Math.round(r.l) + ' l' : '', X[4], y, 18, C.dim, { align: 'right', literal: true });
        });
        sc.end();
    }
    // the months; a car without a tank has no second card and gives them the whole height
    const tank = !!(b && b.tank), mh = tank ? Math.round((o.h - gap) * 0.58) : o.h;
    UI.card(cv, rx, o.y, rw, mh, 'By month, ' + o.U.distU, { info: o.info.month });
    const ms = b ? b.months(now, 6) : [], m = ms[ms.length - 1];
    if (m) {
        bars(cv, rx + 14, o.y + 48, rw - 28, mh - 92, ms.map((q, i) => o.U.dist(q.km + (i === ms.length - 1 ? liveKm : 0))), ms.map((q) => MON[q.key % 100 - 1]));
        UI.fitText(cv, 'This month: ' + m.n + (m.n === 1 ? ' drive, ' : ' drives, ') + o.hm(m.min) + (m.per100 !== null ? ', about ' + f1(m.per100) + ' l/100 km' : ''), rx + 20, o.y + mh - 16, 16, C.dim, lit, rw - 40);
    }
    if (!tank) return;
    const fy = o.y + mh + gap, fh = o.h - mh - gap, s = b.since(liveKm);
    UI.card(cv, rx, fy, rw, fh, 'Since refuelling', { info: o.info.fuel });
    if (!s) {
        cv.text('Counts from the next time you refuel', rx + rw / 2, fy + fh / 2 + 20, 18, C.dim, { align: 'center', literal: true });
        return;
    }
    // the number, its consumption right under it (as the line under every card's number), the tank's facts on the foot
    const t = dist(s.km, 0).split(' '), tight = fh < 146, bs = tight ? 36 : 46, big = fy + (tight ? 68 : 86);
    cv.text(t[0], rx + 20, big, bs, C.text, bold);
    cv.text(t[1], rx + 28 + cv.textWidth(t[0], bs, { font: 'bold' }), big, 20, C.dim, lit);
    UI.fitText(cv, s.per100 !== null ? 'about ' + f1(s.per100) + ' l/100 km' : 'l/100 km from 5 litres on', rx + 20, big + (tight ? 21 : 26), 17, s.per100 !== null ? C.sub : C.dim, lit, rw - 40);
    const d = o.carTime(s.t);
    UI.fitText(cv, 'since ' + DAY[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()] + ', ' + Math.round(s.l) + ' l used, ' + s.filled + ' l filled', rx + 20, fy + fh - (tight ? 10 : 16), 16, C.dim, lit, rw - 40);
}

/**
 * The popup's drawing, in two even halves: on the left the drives written into a list one by one, on the right the months
 * as bars, this month's growing by each drive's km.
 */
function art(cv, x, y, w, h, t) {
    const km = [14, 6, 22, 31], n = Math.min(4, Math.floor((t % 6) / 1.2) + 1), half = w / 2, top = y + Math.max(30, (h - 250) / 2);
    let sum = 0;
    // the list: a row per drive, its line, the newest in the accent
    const lx = x + half / 2 - 90, lw = 180;
    km.forEach((k, i) => {
        const yy = top + 36 + i * 46, on = i < n;
        if (i) cv.fillRect(lx, yy - 30, lw, 1, C.hair);
        if (!on) return;
        sum += k;
        cv.circle(lx + 8, yy - 7, 6, i === n - 1 ? C.accent : UI.withAlpha(C.accent, 0.45));
        cv.text(k + ' km', lx + lw, yy, 22, C.text, { font: 'bold', align: 'right', literal: true });
    });
    cv.fillRect(x + half, top, 1, 210, C.hair);
    // the months: four gone by and this one
    const past = [58, 81, 66, 73], vals = past.concat([sum]), slot = Math.min(58, (half - 60) / vals.length), bw = slot * 0.62;
    const bx = x + half + (half - slot * vals.length) / 2, base = top + 186, ph = 140;
    vals.forEach((v, i) => {
        const cx = bx + slot * (i + 0.5), bh = Math.max(4, ph * v / 81), now = i === vals.length - 1;
        cv.roundRect(cx - bw / 2, base - bh, bw, bh, 6, now ? C.accent : UI.withAlpha(C.accent, 0.45));
        if (now) cv.text(String(v), cx, base - bh - 10, 20, C.text, { font: 'bold', align: 'center', literal: true });
    });
    cv.fillRect(bx, base + 1, slot * vals.length, 1, C.hair);
    cv.text('this month', bx + slot * (vals.length - 0.5), base + 26, 15, C.dim, { align: 'right', literal: true });
}

module.exports = { draw, art };
