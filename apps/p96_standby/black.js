// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Standby in the black look: what the driver looks at while parked. The time is the page: large light figures alone
 * over a fine line of the cabin's light, the date and the car's values under it. Every other page lies on the black
 * (or, by day, the light) page with no boxes: its name in small capitals, fine lines between the rows.
 *
 * Only the drawing is new. Every value, word and tap is the one the other themes' pages have (pages.js): the same
 * actions with the same keys, so a press does here what it does there.
 */
module.exports = function (X) {
    const UI = X.UI, C = UI.C, M = X.M, A = X.A, INFO = X.INFO, WX = X.WX, NP = X.NP;
    const { ink, SOFT, room, text, fit, linesOf, caps, pair, PT, lane, action, stateRow, heroCar } = UI.blackParts;
    const isNum = M.isNum, f = X.f, hm = X.hm, deg = X.deg, dist = X.dist;
    const tw = (cv, s, size, font) => Math.ceil(cv.textWidth(UI.litText(String(s)), size || 22, { font: font || 'label', literal: true }));
    const rule = (cv, x, y, w) => cv.fillRect(x, y, w, 1, ink(0.12));
    const lvOf = (c) => (c === 'bad' || c === 'warm' || c === 'ok' ? c : null);
    /** Words on as many lines as they take; returns the height. */
    function say(cv, s, x, y, w, c, font, size) {
        const F = linesOf(cv, s, size || 22, w, font);
        fit(cv, s, x, y, size || 22, c || ink(SOFT), w, { font: font || 'label' });
        return F.lines.length * F.pitch;
    }
    /** A part's name as a lane part, its info a little larger to press than the kit's (a lane cuts what it holds to its own edge). */
    const head = (cv, x, title, inf) => ({ h: 48, draw: (y) => {
        const w = caps(cv, x, y + 34, title);
        if (inf) { UI.infoIcon(cv, x + w + 22, y + 28); UI.infoTarget(cv, x + w, y + 4, 46, 44, inf); }
    } });
    /** Two columns: the left one part of the width, the right one from x1. */
    function cols(part) {
        const r = room(), lw = Math.round((r.R - r.L) * part);
        return { T0: r.T0, B: r.B, L: r.L, R: r.R, lw: lw, x1: r.L + lw + 44, rw: r.R - r.L - lw - 44 };
    }
    /** Words in the middle of a room: a page that has nothing to show yet. */
    function waiting(cv, x, y, w, h, title, sub) {
        const T1 = linesOf(cv, title, 30, w, 'light'), my = y + h / 2 - (sub ? 30 : 0);
        fit(cv, title, x + w / 2, my, 30, ink(), w, { font: 'light', align: 'center' });
        if (sub) fit(cv, sub, x + w / 2, my + T1.lines.length * T1.pitch + 6, 22, ink(SOFT), w, { align: 'center' });
    }

    /* ---------- Clock ---------- */

    const hex = X.hex;
    /** The colour of the night clock: the app's own, which is the cabin's light where the theme follows it. On a light page that colour is a dark ink, so the light itself is taken, as pale as the night theme has it. */
    const NIGHT = () => (UI.look.day ? hex(UI.mix(UI.ambRaw(), '#ffffff', 0.62)) : hex(C.accent));
    /** A fine line of the cabin's light, strongest in its middle and gone at both ends. a: how much of it shows. */
    function lightLine(cv, cx, y, w, a) {
        const c = UI.amb(1, true), n = 28, sw = w / n;
        for (let i = 0; i < n; i++) {
            const k = Math.abs((i + 0.5) / n - 0.5) * 2;
            cv.fillRect(Math.round(cx - w / 2 + i * sw), y, Math.ceil(sw), 1, c.slice(0, 3).concat([Math.round(210 * a * (1 - k * k))]));
        }
    }
    /** The time, every digit in its own slot so a new minute moves nothing; returns { cx, w }. off: the dark colon's ink. */
    function bigTime(cv, st, now, cx, base, size, col, small, off) {
        const s = st.settings, tt = M.timeText(now, s.clock), font = 'light';
        const sl = M.digitSlots(tt.text, (ch) => cv.textWidth(ch, size, { font: font }), Math.round(size * 0.03)), x0 = Math.round(cx - sl.w / 2);
        const blink = s.secs === 'colon' && now.getSeconds() % 2 === 1;
        sl.slots.forEach((q) => { if (q.ch !== ' ') cv.text(q.ch, x0 + q.x + Math.round(q.w) / 2, base, size, q.ch === ':' && blink ? off : col, { font: font, align: 'center', literal: true }); });
        const sx = x0 + sl.w + 22;
        if (tt.ampm) cv.text(tt.ampm, sx, base - (s.secs === 'secs' ? size * 0.5 : 6), 30, small, { font: 'label', literal: true });
        if (s.secs === 'secs') cv.text(('0' + now.getSeconds()).slice(-2), sx, base, Math.round(size * 0.3), small, { font: 'light', literal: true });
        return { cx: cx, w: sl.w };
    }
    /** The room the clock stands in: the whole screen once the menu has gone, the page while it shows. */
    function clockRoom(cv) {
        const r = room(), rail = UI.railOn && UI.railOn(cv), gone = rail ? 1 - UI.railShown() : 0;
        const cx = (r.L + r.R) / 2 - (rail ? (UI.railW() / 2) * gone : 0);
        return { cx: Math.round(cx), T0: r.T0, B: r.B, w: r.R - r.L };
    }
    function clock(cv, v, st) {
        const now = UI.T.carTime(st.now), p = X.nightStep(st), s = st.settings, k = clockRoom(cv), H = k.B - k.T0;
        const ground = M.mixColour(X.bgAt(300), '#000000', X.nightDark(st));
        if (X.quiet(st)) {
            // the quiet night clock: only the time, in the cabin's colour as dim as Settings says, on black
            const q = Math.min(1, (p - 0.5) * 2), dim = M.nightFigure(NIGHT(), s.bright);
            // a light page keeps its dark ink while its menu shows, and takes the dim colour as it turns black
            const full = UI.look.day ? M.mixColour(hex(ink()), dim, X.nightDark(st)) : dim, col = M.mixColour(ground, full, q);
            const items = M.nightLine(s.under, v.has).map((n) => (n === 'speed' ? f(X.U().speed(v.speed)) + ' ' + X.U().speedU : deg(v.outside)));
            const size = Math.max(170, Math.min(310, Math.round((H - (items.length ? 120 : 40)) / 0.78)));
            const block = size * 0.72 + (items.length ? 96 : 0), top = k.T0 + Math.max(0, (H - block) / 2), base = Math.round(top + size * 0.72);
            bigTime(cv, st, now, k.cx, base, size, col, col, M.mixColour(ground, full, q * 0.18));
            items.forEach((n, i) => cv.text(n, k.cx + (i - (items.length - 1) / 2) * 300, base + 92, 44, col, { font: 'light', align: 'center', literal: true }));
            return;
        }
        // by night the figures go to the cabin's colour, dimmer; a light page keeps its dark ink (dim figures on a
        // light page would only be harder to read)
        const day = !!UI.look.day, nightBig = day ? hex(ink()) : hex(UI.mix(C.accent, '#000000', 0.28)), nightSmall = day ? hex(ink(SOFT)) : hex(UI.mix(C.accent, '#000000', 0.28));
        const out = s.nightLook === 'full' ? 0 : Math.min(1, p * 2);
        const tone = (d, n) => (s.nightLook === 'full' ? M.mixColour(hex(d), n, p) : M.mixColour(hex(d), ground, out));
        const big = tone(ink(), nightBig), small = tone(ink(SOFT), nightSmall);
        // what stands under the time: the date, then the small values the car reports
        const items = [];
        if (v.has('outside')) { const ice = M.iceRisk(v.outside); items.push([deg(v.outside), 'outside', ice && ice.level !== 'none' && p < 0.5 ? tone(C.blue, nightBig) : big]); }
        if (v.has('volts')) items.push([f(v.volts, 1) + ' V', 'battery', big]);
        else if (v.has('charge')) items.push([f(v.charge, 0) + ' %', 'battery', big]);
        if (v.has('range')) items.push([dist(v.range), 'range', big]);
        if (v.has('electric') && v.electric && isNum(v.electric.soc)) items.push([f(v.electric.soc, 0) + ' %', v.electric.charging ? 'charging' : 'battery charge', big]);
        const note = v.parked && v.parked.text ? v.parked.text : '';
        const under = 62 + (items.length ? 96 : 0), above = note ? 62 : 0;
        const size = Math.max(150, Math.min(260, Math.round((H - under - above - 16) / 0.72)));
        const block = above + size * 0.72 + under, top = k.T0 + Math.max(0, (H - block) / 2), base = Math.round(top + above + size * 0.72);
        bigTime(cv, st, now, k.cx, base, size, big, small, M.mixColour(ground, big, 0.18));
        cv.text(M.dateText(now), k.cx, base + 52, 26, small, { font: 'label', align: 'center', literal: true });
        if (items.length) {
            const gap = Math.min(250, Math.floor(k.w / items.length)), xs = k.cx - (items.length - 1) * gap / 2, a = 1 - (s.nightLook === 'full' ? p * 0.5 : out);
            lightLine(cv, k.cx, base + 76, Math.min(k.w, items.length * gap + 60), a);
            items.forEach((it, i) => {
                cv.text(it[0], xs + i * gap, base + 116, 30, it[2], { font: 'label', align: 'center', literal: true });
                cv.text(it[1], xs + i * gap, base + 144, 22, small, { font: 'label', align: 'center', literal: true });
            });
        }
        // the parking note above the time, while the car stands where it was left: whole, on as many lines as it takes
        if (note) {
            const room0 = Math.min(k.w - 80, 900), F = linesOf(cv, note, 22, room0 - 44, 'bold'), w0 = Math.max.apply(null, F.lines.map((ln) => cv.textWidth(ln, F.size, { font: 'bold', literal: true })));
            const x0 = Math.round(k.cx - (w0 + 44) / 2), ny = base - size * 0.72 - 26 - (F.lines.length - 1) * F.pitch;
            cv.roundRect(x0, ny - 22, 30, 30, 6, tone(X.PARK_BLUE, nightSmall));
            cv.text('P', x0 + 15, ny + 1, 22, tone('#ffffff', day ? '#ffffff' : '#000000'), { font: 'bold', align: 'center', literal: true });
            fit(cv, note, x0 + 44, ny, 22, small, room0 - 44, { font: 'bold', raw: true });
        }
    }

    /* ---------- Glance ---------- */

    /** A card of the other themes as a group of figures of this one. */
    function groupOf(c) {
        const g = c.g, lv = lvOf(g.color);
        return { head: g.label, value: isNum(g.value) ? g.value.toFixed(g.decimals || 0) : '--', unit: g.unit, sub: g.sub || '', level: lv === 'ok' ? null : lv, info: g.info, key: g.label,
            spark: g.history && g.history.length > 1 ? g.history : null, minSpan: g.minSpan == null ? 2 : g.minSpan, sparkNote: g.history && g.history.length > 1 ? g.spanLabel : null, subInk: g.color === 'info' ? C.blue : null };
    }
    /** Three fine pills of a seat's heating, filled up to its level, its name under them. Returns the width. */
    function seat(cv, x, y, lvl, name) {
        for (let i = 0; i < 3; i++) cv.roundRect(x + i * 34, y, 28, 6, 3, i < (lvl || 0) ? UI.levelInk() : ink(0.2));
        text(cv, name, x, y + 32, 22, ink(SOFT));
        return Math.max(110, tw(cv, name) + 24);
    }
    function glance(cv, v, st, act) {
        const cards = X.glanceCards(v, act, st && st.settings ? st.settings.clock : 'car'), r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R;
        if (!cards.length) { waiting(cv, L, T0, R - L, B - T0, 'Waiting for the car', 'Values appear as the car sends them.'); return; }
        const stats = cards.filter((c) => c.kind === 'stat').map(groupOf), words = cards.filter((c) => c.kind === 'word');
        const doors = words.filter((c) => c.raw && c.raw.doors)[0], side = words.filter((c) => c !== doors);
        // the row of figures at the foot, over the whole width; what does not fit there stands in the lane at the right
        const vy = B - 100, shown = stats.length ? UI.valueRow(cv, stats, L, vy, R - L, null, 'sbg|', { measure: true }) : [], rest = stats.slice(shown.length);
        const foot = stats.length ? vy - 24 : B, lane0 = side.length || rest.length;
        const cw = lane0 ? Math.round((R - L) * 0.5) : R - L, x1 = L + cw + 40, rw = R - x1;
        // the car, and over it what it says about itself: is everything closed
        let y = T0 + 6;
        if (doors) {
            const lv = doors.color === 'bad' ? 'bad' : doors.color === 'warm' ? 'warm' : 'ok', open = doors.raw.open.length > 0;
            const dw = open ? 110 : 0;
            caps(cv, L, y + 20, doors.label, doors.info);
            y += 34 + UI.statement(cv, L, y + 34, cw - dw - 10, { level: lv, text: doors.big, sub: doors.sub, subLevel: lv === 'ok' ? null : lv });
            // which one is open: the car from above, as the other themes draw it
            if (open) A.carState(cv, L + cw - 62, T0 + 76, 0.36, { doors: v.doors || [], hood: v.has('hood') ? v.hood : null, trunk: v.has('trunk') ? v.trunk : null });
        }
        const ch = foot - y;
        if (ch >= 120) heroCar(cv, L + cw / 2, y + ch / 2 - 6, Math.min(cw * 0.7, ch * 1.7), 'frontR', {});
        if (stats.length) UI.valueRow(cv, stats, L, vy, R - L, null, 'sbg|');   // after the car: its light on the floor must not lie over the words
        if (!lane0) return;
        const parts = [];
        side.forEach((c) => {
            const q = c.raw || {};
            parts.push(head(cv, x1, c.label, c.info));
            if (q.seats) {
                // the heating: the word, then each seat's level and the wheel, only what the car reports
                const s = q.seats, sit = [['DR', 'driver'], ['PS', 'passenger']];
                parts.push({ h: 104, draw: (yy) => {
                    const on = c.big !== 'off', bw = text(cv, c.big, x1, yy + 30, 30, ink(on ? 1 : 0.6), { font: 'light', literal: false });
                    let bx = x1 + Math.max(150, bw + 40);
                    (UI.rhd() ? sit.slice().reverse() : sit).forEach((n) => { if (isNum(s.s[n[0]])) bx += seat(cv, bx, yy + 14, s.s[n[0]], n[1]); });
                    if (s.wheel) {
                        const lit = !!v.wheel || !!s.wl, word = isNum(s.wl) ? (s.wl ? 'wheel ' + s.wl : 'wheel off') : 'wheel', c0 = lit ? UI.stateInk('warm') : ink(0.5);
                        cv.arc(bx + 14, yy + 14, 10, 14, 0, 360, c0); cv.circle(bx + 14, yy + 14, 4, c0);
                        text(cv, word, bx + 36, yy + 22, 22, lit ? ink() : ink(SOFT));
                    }
                    fit(cv, c.sub, x1, yy + 78, 22, ink(SOFT), rw);
                    rule(cv, x1, yy + 98, rw);
                } });
            } else if (q.park) {
                const p = q.park, words0 = p.empty ? UI.litText('Where did you park?') : p.text, F = linesOf(cv, words0, 22, rw - 46, 'bold');
                const nh = Math.max(34, F.lines.length * F.pitch);
                parts.push({ h: nh + 84, draw: (yy) => {
                    cv.roundRect(x1, yy + 6, 32, 32, 6, X.PARK_BLUE);
                    cv.text('P', x1 + 16, yy + 30, 24, '#ffffff', { font: 'bold', align: 'center', literal: true });
                    fit(cv, words0, x1 + 46, yy + 30, 22, p.empty ? ink(SOFT) : ink(), rw - 46, { font: 'bold', raw: true });
                    const aw = action(cv, x1 + rw, yy + nh + 22, p.label, act && act.noteOpen ? act.noteOpen : null, 'p96button|sbpark', { right: true });
                    fit(cv, c.sub, x1, yy + nh + 51, 22, ink(SOFT), rw - aw - 16);
                    rule(cv, x1, yy + nh + 78, rw);
                } });
            } else parts.push(PT.pair(cv, x1, rw, c.big, c.sub));
        });
        // the figures the row had no room for
        rest.forEach((g) => { parts.push(head(cv, x1, g.head, g.info)); parts.push(PT.pair(cv, x1, rw, g.sub || ' ', g.value + ' ' + UI.litText(g.unit || ''), { vc: g.level ? UI.stateInk(g.level) : null })); });
        lane(cv, 'sbglance', x1, T0, rw, foot - T0, parts);
    }

    /* ---------- Charging ---------- */

    /** The battery as a fine capsule: filled to soc, a mark where this charge began, a line at the charge target. */
    function battery(cv, x, y, w, h, soc, from, target, c) {
        const at = (q) => x + 4 + (w - 8) * Math.max(0, Math.min(100, q)) / 100;
        cv.strokeRoundRect(x, y, w, h, h / 2, 2, ink(0.5));
        cv.roundRect(x + w + 5, y + h * 0.3, 6, h * 0.4, 3, ink(0.5));
        const x1 = at(soc);
        if (x1 - x > 12) cv.roundRect(x + 5, y + 5, x1 - x - 5, h - 10, (h - 10) / 2, c);
        if (isNum(from) && from < soc - 0.5) cv.fillRect(Math.max(at(from), x + 12), y + 5, 2, h - 10, UI.look.day ? [255, 255, 255, 255] : [0, 0, 0, 255]);
        if (isNum(target) && target < 100) cv.fillRect(at(target) - 1, y - 8, 3, h + 16, ink());
    }
    function charging(cv, v, st) {
        const el = v.has('electric') && v.electric && isNum(v.electric.soc) ? v.electric : null, k = cols(0.56), T0 = k.T0, B = k.B, L = k.L, lw = k.lw;
        const s = v.charging, c = s && s.cur, add = c ? s.added() : null, on = !!(el && el.charging), time = (ms) => M.shortTime(ms, st.settings.clock);
        caps(cv, L, T0 + 26, el && el.kind === 'phev' ? 'Hybrid battery' : 'Battery', INFO.charging);
        if (!el) waiting(cv, L, T0, lw, B - T0, 'Waiting for the Electric app');
        else {
            const target = isNum(el.target) ? el.target : null, low = !on && el.soc < 20, col = low ? UI.stateInk('warm') : ink();
            const fs = Math.round(Math.max(110, Math.min(200, (B - T0) * 0.36))), fy = T0 + 46 + Math.round(fs * 0.8);
            const nw = cv.text(f(el.soc), L - 2, fy, fs, col, { font: 'light', literal: true });
            cv.text('%', L + nw + 10, fy, 40, low ? col : ink(SOFT), { font: 'label', literal: true });
            if (low) UI.stateSign(cv, 'warm', L + nw + 76, fy - 28, 26);
            // beside the figure: the power and when the target is reached, or that it is not charging
            const rx = L + lw;
            if (on) {
                UI.stateSign(cv, 'ok', rx - tw(cv, isNum(el.kw) ? f(Math.abs(el.kw), 1) + ' kW' : 'charging', 40, 'light') - 28, T0 + 68, 26);
                text(cv, isNum(el.kw) ? f(Math.abs(el.kw), 1) + ' kW' : 'charging', rx, T0 + 82, 40, ink(), { font: 'light', align: 'right', literal: false });
                if (isNum(el.eta)) {
                    text(cv, hm(el.eta) + ' to ' + (target || 80) + ' %', rx, T0 + 114, 22, ink(), { align: 'right', literal: false });
                    text(cv, 'ready at ' + time(st.now + el.eta * 60000), rx, T0 + 142, 22, ink(SOFT), { align: 'right', literal: false });
                }
            } else text(cv, 'not charging', rx, T0 + 82, 30, ink(SOFT), { font: 'light', align: 'right', literal: false });
            // the battery takes the room the page has, its scale under it, the range on the foot
            const by = fy + 44, bh = Math.max(34, Math.min(90, B - by - 110)), bw = lw - 14;
            battery(cv, L, by, bw, bh, el.soc, on && c ? c.soc0 : null, on ? target : null, on ? UI.stateInk('ok') : low ? UI.stateInk('warm') : UI.levelInk());
            [0, 50, 100].forEach((q) => text(cv, q + ' %', L + 4 + (bw - 8) * q / 100, by + bh + 34, 22, ink(SOFT), { align: q === 0 ? 'left' : q === 100 ? 'right' : 'center' }));
            if (isNum(el.range)) text(cv, (el.kind === 'phev' ? 'electric range ' : 'range ') + dist(el.range), L, by + bh + 84, 26, ink(), { literal: false });
        }
        const x = k.x1, w = k.rw;
        caps(cv, x, T0 + 26, on || !c ? 'This charge' : 'Last charge', INFO.charging);
        if (!c) { waiting(cv, x, T0 + 30, w, B - T0 - 30, 'No charge seen yet'); return; }
        const rows = [['Added', '+' + f(add.soc) + ' %', 'ok']];
        if (isNum(add.range)) rows.push(['Range added', '+' + dist(add.range), 'ok']);
        rows.push(['From', f(c.soc0) + ' %']);
        // while it charges: from where to where it has come
        if (on && isNum(el.soc)) rows.push(['Now', f(el.soc, 0) + ' %']);
        rows.push(['Began', time(c.t0)]);
        if (!on) rows.push(['Ended', time(c.t)]);
        rows.push(['Time', hm(add.ms / 60000)]);
        lane(cv, 'sbcharge', x, T0 + 40, w, B - T0 - 40, rows.map((q) => PT.pair(cv, x, w, q[0], q[1], { vc: q[2] ? UI.stateInk(q[2]) : null })));
    }

    /* ---------- Last drive ---------- */

    /** Even steps for a scale from 0 to max: about four lines. */
    function steps(max) {
        const raw = max / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), st = [1, 2, 2.5, 5, 10].map((q) => q * p).filter((q) => q >= raw)[0] || raw, out = [];
        for (let q = 0; q <= max + 1e-9; q += st) out.push(Math.round(q * 100) / 100);
        return out;
    }
    function drive(cv, v, st) {
        const d = v.drives, now = st.now, s = d ? d.summary(now) : null, day = d ? d.day(now) : null, k = cols(0.42), T0 = k.T0, B = k.B, L = k.L, lw = k.lw, U = X.U();
        caps(cv, L, T0 + 26, s && s.live ? 'This drive' : 'Last drive', INFO.drive);
        if (!s) waiting(cv, L, T0 + 30, lw, B - T0 - 30, 'No drive yet today', 'It starts by itself when the car moves.');
        else {
            const km = dist(s.km, 1).split(' '), nw = cv.text(km[0], L - 2, T0 + 116, 84, ink(), { font: 'light', literal: true });
            const uw = text(cv, km[1], L + nw + 10, T0 + 116, 26, ink(SOFT));
            // the figure keeps its name
            text(cv, 'Distance', L + nw + 10 + uw + 18, T0 + 116, 22, ink(SOFT), { literal: false });
            const rows = [['Time', hm(s.min)]];
            if (isNum(s.avg)) rows.push(['Average', f(U.speed(s.avg), 0) + ' ' + U.speedU]);
            // the average in its band (blue to 9.9, plain to 12.9, yellow to 15.9, red from 16 l/100 km)
            if (isNum(s.fuel)) { const b = M.fuelBand(s.fuel); rows.push(['Fuel (trip computer)', f(s.fuel, 1) + ' l/100 km', b === 'warm' || b === 'bad' ? UI.stateInk(b) : b && b !== 'text' ? C.blue : null]); }
            if (isNum(s.lo)) { const lo = U.temp(s.lo), hi = U.temp(s.hi); rows.push(['Outside', Math.round(lo) === Math.round(hi) ? deg(s.lo) : f(lo) + ' to ' + deg(s.hi)]); }
            rows.push(['Started', M.shortTime(s.start, st.settings.clock) + (s.live ? ', still going' : '')]);
            lane(cv, 'sbdrive', L, T0 + 140, lw, B - T0 - 140, rows.map((q) => PT.pair(cv, L, lw, q[0], q[1], { vc: q[2] || null })));
        }
        const x = k.x1, w = k.rw;
        caps(cv, x, T0 + 26, 'Today', INFO.today);
        if (!day || !day.n) { waiting(cv, x, T0 + 30, w, B - T0 - 30, 'Nothing driven today'); return; }
        text(cv, U.distU, x + tw(cv, 'Today', 17) + 70, T0 + 26, 22, ink(SOFT));
        // the km so far today, on even steps from the first drive's hour to the next hour after now
        const h0 = UI.T.carTime(day.pts[0][0]); h0.setMinutes(0, 0, 0);
        const t0 = UI.T.fromCar(h0.getTime()), hrs = Math.max(4, Math.ceil((now - t0) / 3600000 / 4) * 4), t1 = t0 + hrs * 3600000, N = 181;
        const vals = [], xs = [];
        for (let i = 0; i < N; i++) {
            const t = t0 + (t1 - t0) * i / (N - 1);
            if (t > now + 60000) break;
            let km = 0;
            for (let j = 0; j < day.pts.length && day.pts[j][0] <= t; j++) km = day.pts[j][1];
            vals.push(U.dist(km)); xs.push(i / (N - 1));
        }
        const top = Math.max(5, U.dist(day.km) * 1.15), tk = steps(top), tm = (q) => M.shortTime(t0 + (t1 - t0) * q, st.settings.clock);
        UI.fineChart(cv, x, T0 + 40, w, B - T0 - 78, { values: vals, xs: xs, min: 0, max: tk[tk.length - 1] >= top ? tk[tk.length - 1] : top, ticks: tk, fmt: (q) => String(q),
            left: tm(0), right: tm(1), xTicks: w > 620 ? [0.25, 0.5, 0.75].map((q) => ({ at: q, text: tm(q) })) : [{ at: 0.5, text: tm(0.5) }] });
        fit(cv, day.n + (day.n === 1 ? ' drive, ' : ' drives, ') + dist(day.km, 1) + ', ' + hm(day.min), x, B - 6, 22, ink(), w, { literal: false });
    }

    /* ---------- Trips ---------- */

    const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    /** The months as fine columns: the value over each, its name under it, this month in the cabin's light. */
    function months(cv, x, y, w, h, vals, names) {
        const top = Math.max.apply(null, vals.concat([1])), slot = w / vals.length, ph = h - 64;
        cv.fillRect(x, y + 30 + ph, w, 1, ink(0.16));
        vals.forEach((q, i) => {
            const cx = x + slot * (i + 0.5), bh = q > 0 ? Math.max(4, q / top * ph) : 0, now = i === vals.length - 1;
            if (bh) cv.roundRect(cx - 7, y + 30 + ph - bh, 14, bh, 7, now ? UI.levelInk() : ink(0.4));
            text(cv, q > 0 ? String(Math.round(q)) : '0', cx, y + 22 + ph - bh, 22, now ? ink() : ink(SOFT), { align: 'center', font: now ? 'bold' : 'label' });
            text(cv, names[i], cx, y + h - 4, 22, now ? ink() : ink(SOFT), { align: 'center', literal: false });
        });
    }
    function trips(cv, v, st) {
        const k = cols(0.56), T0 = k.T0, B = k.B, L = k.L, lw = k.lw, U = X.U(), b = v.book, now = st.now, time = (ms) => M.shortTime(ms, st.settings.clock);
        const dst = (km, d) => U.dist(km).toFixed(d) + ' ' + U.distU;
        const cur = v.drives && v.drives.cur && v.drives.cur.km >= 0.05 ? v.drives.cur : null, liveKm = cur ? cur.km : 0, off = st.settings.trips === false;
        caps(cv, L, T0 + 26, 'Trips', INFO.trips);
        const rows = (cur && !off ? [{ s: cur.start, e: Math.max(cur.end, cur.start), km: cur.km, l: null, live: true }] : []).concat(b ? b.list.slice().reverse() : []);
        if (!rows.length) waiting(cv, L, T0 + 30, lw, B - T0 - 30, off ? 'The trip book is off' : 'No trips yet', off ? 'Settings: Trip book' : 'Every drive is written down by itself.');
        else {
            const today = UI.T.carTime(now), same = (a, q) => a.getFullYear() === q.getFullYear() && a.getMonth() === q.getMonth() && a.getDate() === q.getDate();
            // one line a trip where its five parts fit beside each other, two where they do not: nothing is cut
            const list = rows.map((q) => {
                const d = UI.T.carTime(q.s);
                return { q: q, when: UI.litText(same(d, today) ? 'Today' : DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()]),
                    span: UI.litText(time(q.s) + (q.live ? ', driving' : ' to ' + time(q.e))), km: UI.litText(dst(q.km, q.km < 100 ? 1 : 0)), dur: UI.litText(hm((q.e - q.s) / 60000)),
                    // whole litres only, and only from 2 on: one litre up or down is the slope the car stands on
                    lit: q.l !== null && q.l >= 2 ? UI.litText('about ' + Math.round(q.l) + ' l') : '' };
            });
            const mw = (key, font) => Math.max.apply(null, list.map((o) => Math.ceil(cv.textWidth(o[key], 22, { font: font || 'label', raw: true })))), g = 26;
            const W = { when: mw('when'), span: mw('span'), km: mw('km', 'bold'), dur: mw('dur'), lit: mw('lit') };
            const need = W.when + W.span + W.km + W.dur + W.lit + 4 * g, wide = need <= lw, sp = wide ? (lw - need) / 4 : 0, raw = { font: 'label', raw: true };
            const x1 = L + W.when + g + sp, xk = x1 + W.span + g + sp + W.km, xd = xk + g + sp + W.dur;
            lane(cv, 'sbtrips', L, T0 + 40, lw, B - T0 - 40, list.map((o) => {
                const c = o.q.live ? (UI.ambRed() ? ink() : UI.ambPale()) : ink();
                if (wide) return { h: 44, draw: (y) => {
                    cv.text(o.when, L, y + 28, 22, o.q.live ? c : ink(SOFT), raw);
                    cv.text(o.span, x1, y + 28, 22, c, raw);
                    cv.text(o.km, xk, y + 28, 22, c, { font: 'bold', align: 'right', raw: true });
                    cv.text(o.dur, xd, y + 28, 22, c, { font: 'label', align: 'right', raw: true });
                    if (o.lit) cv.text(o.lit, L + lw, y + 28, 22, ink(SOFT), { font: 'label', align: 'right', raw: true });
                    rule(cv, L, y + 41, lw);
                } };
                return { h: 72, draw: (y) => {
                    cv.text(o.when + ', ' + o.span, L, y + 28, 22, c, raw);
                    cv.text(o.km, L + lw, y + 28, 22, c, { font: 'bold', align: 'right', raw: true });
                    cv.text(o.dur + (o.lit ? ', ' + o.lit : ''), L, y + 56, 22, ink(SOFT), raw);
                    rule(cv, L, y + 69, lw);
                } };
            }));
        }
        // the months, and under them what this tank has given; the column scrolls as one where the page is low
        const x = k.x1, w = k.rw, tank = !!(b && b.tank), ms = b ? b.months(now, 6) : [], m = ms[ms.length - 1], parts = [];
        const room0 = B - T0, since = tank ? b.since(liveKm) : null;
        parts.push(head(cv, x, 'By month, ' + U.distU, INFO.months));
        if (m) {
            const line = 'This month: ' + m.n + (m.n === 1 ? ' drive, ' : ' drives, ') + hm(m.min) + (m.per100 !== null ? ', about ' + m.per100.toFixed(1) + ' l/100 km' : '');
            const lh = linesOf(cv, line, 22, w).lines.length * 28 + 10, mh = Math.max(150, Math.min(300, room0 - 46 - lh - (tank ? 46 + (since ? 150 : 44) : 0)));
            parts.push({ h: mh, draw: (y) => months(cv, x, y, w, mh - 8, ms.map((q, i) => U.dist(q.km + (i === ms.length - 1 ? liveKm : 0))), ms.map((q) => MON[q.key % 100 - 1])) });
            parts.push(PT.text(cv, x, w, line));
        }
        if (tank) {
            parts.push(head(cv, x, 'Since refuelling', INFO.refuel));
            if (!since) parts.push(PT.text(cv, x, w, 'Counts from the next time you refuel'));
            else {
                const t = dst(since.km, 0).split(' '), d = UI.T.carTime(since.t);
                const l1 = since.per100 !== null ? 'about ' + since.per100.toFixed(1) + ' l/100 km' : 'l/100 km from 5 litres on';
                const l2 = 'since ' + DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()] + ', ' + Math.round(since.l) + ' l used, ' + since.filled + ' l filled';
                parts.push({ h: 48, draw: (y) => { const nw = cv.text(t[0], x - 1, y + 40, 44, ink(), { font: 'light', literal: true }); text(cv, t[1], x + nw + 8, y + 40, 24, ink(SOFT)); text(cv, l1, x + nw + 8 + tw(cv, t[1], 24) + 24, y + 40, 22, ink(SOFT), { literal: false }); } });
                parts.push(PT.text(cv, x, w, l2));
            }
        }
        lane(cv, 'sbmonths', x, T0, w, room0, parts);
    }

    /* ---------- Valet ---------- */

    function valet(cv, v, st, act) {
        const r = v.valet, time = (ms) => M.shortTime(ms, st.settings.clock);
        if (!r) return;
        if (r.on || !isNum(r.since)) {
            // before the car is handed over, and while it is away: what it does, in words, beside the car
            const k = cols(0.52), T0 = k.T0, B = k.B, L = k.L, lw = k.lw;
            caps(cv, L, T0 + 26, 'Valet log', INFO.valet);
            const lim = r.on ? r.limits : { speed: st.settings.valetSpeed, rpm: st.settings.valetRpm, dist: st.settings.valetDist };
            let y = T0 + 44;
            y += UI.statement(cv, L, y, lw, { level: r.on ? 'warm' : null, text: r.on ? 'On since ' + time(r.since) : 'Off', size: 40 }) + 8;
            y += say(cv, 'Limits: ' + X.limitsWord(lim), L, y + 22, lw, ink()) + 8;
            y += say(cv, r.on ? 'The log shows when your PIN is typed again; that also switches it off.' : 'Before you hand the car over, switch it on with a 4 digit PIN of your choice.', L, y + 22, lw) + 4;
            say(cv, r.on ? 'Top speed, engine speed, the distance driven and every limit passed are noted.' : 'The limits are in Settings. Nothing leaves this head unit.', L, y + 22, lw);
            action(cv, k.R, B - 50, r.on ? 'Valet off' : 'Valet on', r.on ? act.valetOff : act.valetOn, 'p96button|sbvalet', { right: true });
            const ch = B - 70 - T0;
            if (ch >= 140 && k.rw >= 300) heroCar(cv, k.x1 + k.rw / 2, T0 + ch / 2, Math.min(k.rw * 0.9, ch * 1.9), 'side', {});
            return;
        }
        // the log, after the PIN: what happened, then each limit passed
        const k = cols(0.42), T0 = k.T0, B = k.B, L = k.L, lw = k.lw, lim = r.limits, U = X.U(), bad = UI.stateInk('bad');
        caps(cv, L, T0 + 26, 'While you were away', INFO.valet);
        const rows = [['Time', time(r.since) + ' to ' + time(r.until)],
            ['Top speed', r.top.speed === null ? '--' : f(U.speed(r.top.speed)) + ' ' + U.speedU, r.top.speed > lim.speed],
            ['Top engine speed', r.top.rpm === null ? '--' : f(r.top.rpm) + ' rpm', r.top.rpm > lim.rpm],
            ['Driven', dist(r.km, 1), r.km * 1000 > lim.dist]];
        lane(cv, 'sbvalrows', L, T0 + 40, lw, B - T0 - 100, rows.map((q) => PT.pair(cv, L, lw, q[0], q[1], { vc: q[2] ? bad : null })));
        // one row of actions: the log's own at the left, the main one at the right
        action(cv, L, B - 50, 'Clear the log', act.valetClear, 'p96button|sbvalclr', { loud: false });
        action(cv, L + lw, B - 50, 'Valet on', act.valetOn, 'p96button|sbvalet', { right: true });
        const x = k.x1, w = k.rw;
        caps(cv, x, T0 + 26, 'Limits passed');
        if (!r.events.length) {
            UI.statement(cv, x, T0 + 54, w, { level: 'ok', text: 'No limit passed', sub: 'Limits: ' + X.limitsWord(lim) });
            return;
        }
        // the newest first, all of them: the list moves with a finger
        lane(cv, 'sbvalev', x, T0 + 40, w, B - T0 - 40, r.events.slice().reverse().map((e) => { const q = X.valetEvent(e, lim, time); return stateRow(cv, x, w, { lv: 'bad', name: q[0], words: q[1], bold: true }); }));
    }

    /* ---------- Now playing ---------- */

    function playing(cv, v, st) {
        const p = v.playing, r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, H = B - T0, now = st.now || 0;
        caps(cv, L, T0 + 26, 'Now playing', INFO.playing);
        if (!p) { waiting(cv, L, T0 + 30, R - L, H - 30, 'Nothing playing', 'A song from a phone, CarPlay, Android Auto or USB shows here.'); return; }
        const hasCover = !!(p.coverImg && p.coverImg.w > 0 && p.coverImg.h > 0), cols0 = hasCover && p.coverImg.colours ? p.coverImg.colours : p.colours;
        const cw = Math.max(160, Math.min(H - 80, 420, (R - L) * 0.36)), cx = L, cy = T0 + 46 + Math.max(0, (H - 46 - cw) / 2 - 6);
        // the cover stands in its own light: two soft pools of its colours that drift slowly while the song plays
        if (!UI.look.day) {
            const ph = p.playing ? Math.floor(now / 500) / 2 : 0, a = p.playing ? 0.5 : 0.25, rgb = (c) => { const n = parseInt(hex(c).slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
            UI.floorPool(cv, cx + cw * (0.5 + 0.08 * Math.sin(ph / 7)), cy + cw * 0.98, cw * 0.9, cw * 0.2, rgb(cols0[0]), a, true);
        }
        if (hasCover) X.coverArt(cv, cx, cy, cw, p.coverImg); else X.sleeve(cv, cx, cy, cw, p.colours);
        const tx = cx + cw + 44, w = R - tx;
        let y = cy + 24;
        const sw = text(cv, UI.capsText(UI.litText(p.source)), tx, y, 17, ink(SOFT), { spacing: 2 });
        // not playing: said beside the source, in the warm ink
        if (!p.playing && (p.state === 'pause' || p.state === 'stop')) text(cv, p.state === 'pause' ? 'paused' : 'stopped', tx + sw + 18, y, 22, UI.stateInk('warm'), { literal: false });
        y += 52;
        const TL = linesOf(cv, p.title || p.album, 40, w, 'light');
        UI.fitText(cv, p.title || p.album, tx, y, 40, ink(), { font: 'light', raw: true }, w);
        y += (TL.lines.length - 1) * TL.pitch + 42;
        if (p.artist) { const AL = linesOf(cv, p.artist, 26, w); UI.fitText(cv, p.artist, tx, y, 26, ink(), { font: 'label', raw: true }, w); y += (AL.lines.length - 1) * AL.pitch + 34; }
        if (p.album && p.title) UI.fitText(cv, p.album, tx, y, 22, ink(SOFT), { font: 'label', raw: true }, w);
        // how far into the song: a fine line with the time gone and the length; a stream with no length only the time
        const by = cy + cw - 36;
        if (isNum(p.elapsed)) {
            if (isNum(p.total)) {
                const q = Math.max(0, Math.min(1, p.elapsed / p.total));
                cv.roundRect(tx, by, w, 4, 2, ink(0.2));
                if (q > 0) cv.roundRect(tx, by, Math.max(4, w * q), 4, 2, UI.levelInk());
                cv.circle(tx + w * q, by + 2, 6, ink());
                text(cv, NP.clock(p.total), tx + w, by + 36, 22, ink(SOFT), { align: 'right' });
            }
            text(cv, NP.clock(p.elapsed), tx, by + 36, 22, ink(SOFT));
        }
    }

    /* ---------- Weather ---------- */

    const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayName = (key) => { const p = key.split('-'); return DAY_NAMES[new Date(+p[0], +p[1] - 1, +p[2]).getDay()]; };
    const whole = (c) => f(Math.round(X.U().temp(c)) || 0) + '°';   // never "-0"
    function weather(cv, v, st, act) {
        const w = v.weather || {}, U = X.U();
        if (!w.place) {
            const r = room(), cx = (r.L + r.R) / 2, H = r.B - r.T0, ww = Math.min(r.R - r.L, 900);
            caps(cv, r.L, r.T0 + 26, 'Weather', INFO.weather);
            const title = !w.auto ? 'Pick a place' : w.lost ? 'Where you are is not known' : 'Looking for where you are';
            const words = w.auto && w.lost ? 'Our Datalog app tells Standby where the car is: install it and open it once. Or choose a place yourself.'
                : 'The weather shows here, over your phone\'s internet. Where you are is sent only to about a kilometre.';
            const wl = linesOf(cv, words, 22, ww), block = 110 + 44 + wl.lines.length * wl.pitch + 64, top = r.T0 + Math.max(30, (H - block) / 2);
            A.sky(cv, 'partly', cx, top + 50, 110, false);
            fit(cv, title, cx, top + 140, 30, ink(), ww, { font: 'light', align: 'center' });
            fit(cv, words, cx, top + 176, 22, ink(SOFT), ww, { align: 'center' });
            const bw = tw(cv, 'Choose a place') + 44;
            action(cv, cx - bw / 2, top + 176 + wl.lines.length * wl.pitch, 'Choose a place', act.wxOpen || null, 'p96button|sbwxpick');
            return;
        }
        const k = cols(0.46), T0 = k.T0, B = k.B, L = k.L, lw = k.lw;
        caps(cv, L, T0 + 26, 'Weather', INFO.weather);
        // the place, never cut: on a second line when it is long; when the forecast came stands with it always
        const place = w.auto ? UI.litText(w.lost ? 'Where you were last' : 'Where you are') : w.place.name + (w.place.area ? ', ' + w.place.area : '');
        const PLn = linesOf(cv, place, 26, lw, 'bold');
        UI.fitText(cv, place, L, T0 + 68, 26, ink(), { font: 'bold', raw: true }, lw);
        let y = T0 + 68 + (PLn.lines.length - 1) * PLn.pitch;
        const dk = w.at ? M.dayKey(w.at) : '';
        const when = w.at ? UI.litText('Updated') + ' ' + (dk === M.dayKey(st.now) ? '' : UI.litText(dayName(dk)) + ' ') + M.shortTime(w.at, st.settings.clock) : '';
        if (when) { y += 30; cv.text(when, L, y, 22, ink(SOFT), { font: 'label', literal: true }); }
        const by = B - 50;
        if (w.now) {
            const s = WX.sky(w.now.code), today = w.days[0] && w.days[0].date === M.dayKey(st.now) ? w.days[0] : null, rows = [];
            if (isNum(w.now.feels)) rows.push(['Feels like', whole(w.now.feels)]);
            if (isNum(w.now.wind)) rows.push(['Wind', f(U.speed(w.now.wind)) + ' ' + U.speedU]);
            if (today) rows.push(['Today', whole(today.lo) + ' / ' + whole(today.hi)]);
            if (today && isNum(today.rain)) rows.push(['Rain or snow', f(today.rain) + ' %']);
            // the sky and the figure at the left, what goes with them in a narrow column at the right
            const rw = Math.min(310, Math.round(lw * 0.46)), rx = L + lw - rw, room0 = by - 14 - y, my = y + 14 + room0 / 2, sk = Math.max(70, Math.min(170, room0 - 90, (rx - L) * 0.42)), ts = sk >= 150 ? 110 : 84;
            A.sky(cv, s.art, L + sk / 2 + 2, my - 14, sk, !w.now.day);
            cv.text(whole(w.now.t), L + sk + 22, my + 20, ts, ink(), { font: 'light', literal: true });
            fit(cv, s.text, L, my + sk / 2 + 30, 26, ink(), rx - L - 20, { literal: false });
            const ry = my - rows.length * 21;
            rows.forEach((q, i) => pair(cv, q[0], q[1], rx, ry + i * 42 - 10, rw, { rule: i < rows.length - 1 }));
        } else fit(cv, w.busy ? 'Fetching the weather' : 'No forecast yet', L, y + 70, 30, ink(SOFT), lw, { font: 'light' });
        // why nothing new came, and what to do about it: offline, getting online stands in place of a Refresh that cannot help
        const badNow = w.step === 'offline' || w.step === 'error', offl = w.step === 'offline';
        const wa = action(cv, L + lw, by, 'Another place', act.wxOpen, 'p96button|sbwxpick', { right: true });
        const wb = action(cv, L + lw - wa - 14, by, offl ? 'Get online' : 'Refresh', offl ? act.wxNet : w.canRefresh ? act.wxRefresh : null, 'p96button|sbwxnow', { right: true, off: !offl && !w.canRefresh });
        const note = badNow ? w.text : w.busy && w.now ? 'Fetching the weather' : '';
        if (note) { const nw = lw - wa - wb - 40, q = linesOf(cv, note, 22, nw); fit(cv, note, L, by + 29 - (q.lines.length - 1) * q.pitch / 2, 22, badNow ? UI.stateInk('warm') : ink(SOFT), nw); }
        // the six days after today: the name, the sky, the chance of rain, and the day's span on the week's scale
        const x = k.x1, rw = k.rw, src = 'Weather data by Open-Meteo.com', sw = tw(cv, src), capW = caps(cv, x, T0 + 26, 'Next six days');
        const srcUp = capW + 40 + sw <= rw;
        if (srcUp) text(cv, src, x + rw, T0 + 26, 22, ink(SOFT), { align: 'right', literal: false });
        else text(cv, src, x + rw, B - 4, 22, ink(SOFT), { align: 'right', literal: false });
        const days = w.days.filter((d) => d.date > M.dayKey(st.now)).slice(0, 6), top = T0 + 40, bot = srcUp ? B : B - 32;
        if (!days.length) { waiting(cv, x, top, rw, bot - top, w.now ? 'This forecast is over' : 'Nothing to show yet'); return; }
        const lo = Math.min.apply(null, days.map((d) => d.lo)), hi = Math.max.apply(null, days.map((d) => d.hi)), span = Math.max(4, hi - lo);
        const rh = Math.max(44, Math.min(84, (bot - top) / 6));
        const nameW = Math.max.apply(null, DAY_NAMES.map((d) => tw(cv, d, 22, 'bold')));
        const ix = x + nameW + 34, px = ix + 34, bx0 = px + 136, bx1 = x + rw - 58;
        lane(cv, 'sbwxdays', x, top, rw, bot - top, days.map((d, i) => ({ h: rh, draw: (yy) => {
            const m = yy + rh / 2;
            if (i) rule(cv, x, yy, rw);
            text(cv, dayName(d.date), x, m + 8, 22, ink(), { font: 'bold', literal: false });
            A.sky(cv, WX.sky(d.code).art, ix, m, Math.min(48, rh - 8), false);
            if (isNum(d.rain)) { const on = d.rain >= 30, c = on ? C.blue : ink(SOFT); X.drop(cv, px + 6, m + 4, 16, c); text(cv, f(d.rain) + ' %', px + 20, m + 8, 22, on ? ink() : ink(SOFT)); }
            text(cv, whole(d.lo), bx0 - 12, m + 8, 22, ink(SOFT), { align: 'right' });
            if (bx1 - bx0 > 40) {
                const a = bx0 + (bx1 - bx0) * (d.lo - lo) / span, b = bx0 + (bx1 - bx0) * (d.hi - lo) / span;
                cv.roundRect(bx0, m - 3, bx1 - bx0, 6, 3, ink(0.16));
                cv.rampRect(a, m - 3, Math.max(8, b - a), 6, 3, [0, 0.25, 0.5, 0.75, 1].map((q) => X.heatColour(d.lo + (d.hi - d.lo) * q)), a, Math.max(8, b - a));
            }
            text(cv, whole(d.hi), x + rw, m + 8, 22, ink(), { font: 'bold', align: 'right' });
        } })));
    }

    return { clock, glance, charging, drive, trips, valet, playing, weather };
};
