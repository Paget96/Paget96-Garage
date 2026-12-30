// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health in the black look: the Faults page (owner 2026-12-23: "this with the car", not a table on black).
 *
 * The car is the subject: the place of every unit that holds a fault is lit on it, the chosen fault's place the
 * strongest, with the unit's name standing at it. Beside it one statement (how many faults, how many active now), one
 * quiet line that opens the list of units, and the faults as a short list of large words. A tap on a fault takes the
 * camera to its place and opens what the unit kept about it (the freeze frame as large values).
 *
 * Where a fault is: the unit's place on the car (M.CAR_SPOTS, rough, for a picture), moved by the fault's own words
 * where they name a corner, a door, the boot or the bonnet (proposed (claude): a guess from the words, never a reading).
 */
module.exports = function (X) {
    const UI = X.UI, M = X.M, T = X.T, C3 = X.C3, C = UI.C, col = X.col, info = X.info, memsFor = X.memsFor;
    const TOP = UI.CONTENT_TOP, X0 = UI.MARGIN, X1 = UI.W - UI.MARGIN;
    const ink = (a) => UI.blackInk(a), SOFT = 0.82;
    const HERO = { yaw: 148, pitch: 70 };
    const LW = 670;                                   // the lane of words at the left
    const room = () => ({ T0: TOP - 12, B: TOP + (isFinite(UI.hh()) ? UI.hh() : 392), L: X0 + 4, R: X1 });
    const keyOf = (d) => d.addr + '|' + d.code + '|' + d.mem;
    const stateOf = (d) => (M.isNote(d) ? 'info' : d.mem === 'perm' ? 'perm' : M.faultState(d.status));
    const levelOf = (d) => { const s = stateOf(d); return s === 'active' ? 'bad' : s === 'info' ? 'dim' : 'warm'; };
    const WORD = { active: 'ACTIVE', stored: 'STORED', pending: 'PENDING', history: 'HISTORY', info: 'INFO', perm: 'PERMANENT' };
    const titleOf = (S, d) => T.faultText(d.code, M.unitName(d.addr), S.demo, d.addr, d.mem === 'info');

    /* ---------- where a fault is ---------- */

    /** A fault's place as [front 0..rear 1, left -1..right 1], or a named point of the car, or null (no place known). */
    function placeOf(S, d) {
        const w = String(titleOf(S, d) || '').toLowerCase(), sp = M.CAR_SPOTS[d.addr];
        const left = /\bleft\b/.test(w), right = /\bright\b/.test(w), front = /\bfront\b/.test(w), rear = /\brear\b/.test(w), side = left ? -1 : right ? 1 : null;
        if (/\b(boot|tailgate|trunk|luggage)\b/.test(w)) return 'boot';
        if (/\b(bonnet|hood)\b/.test(w)) return 'bonnet';
        if (/\bdoor\b/.test(w) && side != null) return [rear ? 0.62 : 0.42, side * 0.95];
        if (/\b(wheel|tyre|brake|damper|speed sensor)\b/.test(w) && side != null && (front || rear)) return [front ? 0.17 : 0.78, side];
        if (sp && side != null && Math.abs(sp[1]) < 0.3) return [rear ? Math.max(sp[0], 0.7) : front ? Math.min(sp[0], 0.25) : sp[0], side * 0.8];
        if (!sp) return null;
        // the engine's own units sit under the bonnet
        return sp[0] < 0.3 && Math.abs(sp[1]) < 0.5 ? 'bonnet' : sp;
    }
    const sideOf = (pl) => (Array.isArray(pl) && pl[1] > 0.05 ? 1 : 0);
    /** A place on the picture: between the four wheels as the car stands, lifted from the road to the body. */
    function pointOf(car, pl) {
        if (!pl || !car.w) return null;
        if (typeof pl === 'string') return car.at(pl) || null;
        const fl = car.at('FL'), fr = car.at('FR'), rl = car.at('RL'), rr = car.at('RR');
        if (!fl || !fr || !rl || !rr) return null;
        const u = (pl[0] - 0.17) / 0.61, v = (pl[1] + 1) / 2, mix = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
        const p = mix(mix(fl, rl, u), mix(fr, rr, u), v);
        return { x: p.x, y: p.y - car.w * 0.028 };
    }
    /** The named point the camera goes to for a place (the picture is brought nearer about a point of the pack). */
    function camOn(pl) {
        if (typeof pl === 'string') return pl;
        if (!pl) return 'bonnet';
        return (pl[0] < 0.48 ? 'F' : 'R') + (pl[1] > 0 ? 'R' : 'L');
    }

    /* ---------- the car ---------- */

    const carFit = () => { const q = room(); return Math.min(1.7, 1.7 * (q.B - 60 - q.T0) / 435) * 0.82 / (C3.hasSet('hero') ? 2 : 1); };
    let camKey = null;
    function drawCar(cv, S, V, A, list, sel) {
        const r = room(), x0 = r.L + LW + 10, cx = (x0 + r.R) / 2 + 30, cy = (r.T0 + r.B - 64) / 2 + 6;
        const pl = sel ? placeOf(S, sel) : null, right = sideOf(pl), rear = pl === 'boot' || (Array.isArray(pl) && pl[0] > 0.72), sb = C3.subject((rear ? 'rear' : 'front') + (right ? 'R' : rear ? 'L' : '')), view = { yaw: sb.yaw, pitch: HERO.pitch };
        const dk = V.detail ? keyOf(V.detail) : null;
        if (camKey !== dk) { camKey = dk; if (dk) UI.animSet('hf|cam', 0); }
        const p = UI.anim('hf|cam', dk ? 1 : 0, 520), e = p * p * (3 - 2 * p);
        const car = C3.drawCar(cv, { x: cx - 600, y: cy - 290, w: 1200, h: 580 }, view, Object.assign({ set: 'hero', fit: true, maxFit: carFit(), lift: 6 }, UI.carFloor({ floor: UI.amb(0.85), spread: [0.95, 1.05] }), {
            cam: e > 0.001 ? { z: 1 + 0.26 * e, on: camOn(pl), x: cx - 40, y: cy + 20, e: e } : null }));
        // every unit that holds something in this list: a small light at its place; the chosen one a ring and its name
        const seen = {};
        list.forEach((d) => {
            if (seen[d.addr] || (sel && d.addr === sel.addr)) return;
            seen[d.addr] = 1;
            const q = pointOf(car, placeOf(S, d));
            if (!q) return;
            const c = UI.stateInk(levelOf(d));
            cv.circle(q.x, q.y, 11, UI.withAlpha(c, 0.16)); cv.circle(q.x, q.y, 5, UI.withAlpha(c, 0.9));
            if (cv.target && !V.detail) cv.target(q.x - 20, q.y - 20, 40, 40, () => { V.fsel = keyOf(d); A.mem(V.mem); }, 'hf|spot|' + d.addr, 20);
        });
        const q = sel ? pointOf(car, pl) : null;
        if (sel && V.detail && q) UI.spotRing(cv, q.x, q.y, 22, 22, levelOf(sel) === 'dim' ? 'ok' : levelOf(sel));
        if (sel && !V.detail) {
            const lv = levelOf(sel), n = Math.max(1, list.filter((d) => d.addr === sel.addr && M.isNote(d) === M.isNote(sel)).length), name = UI.litText(M.unitName(sel.addr));
            const sub = UI.litText(M.isNote(sel) ? (n === 1 ? '1 note' : n + ' notes') : (n === 1 ? '1 fault' : n + ' faults'));
            const nw = Math.max(cv.textWidth(name, 24, { font: 'bold', literal: true }), cv.textWidth(sub, 22, { font: 'label', literal: true }));
            if (q) {
                UI.spotRing(cv, q.x, q.y, 22, 22, lv === 'dim' ? 'ok' : lv);
                // its name stands in the corner over the car, a fine line down to the place
                const ty = r.T0 + 30, tx = r.R - nw;
                cv.stroke([[q.x + 14, q.y - 18], [tx - 14, ty + 12]], 1.2, ink(0.5));
                cv.text(name, tx, ty, 24, ink(), { font: 'bold', literal: true });
                cv.text(sub, tx, ty + 27, 22, lv === 'dim' ? ink(SOFT) : UI.stateInk(lv), { font: 'label', literal: true });
            } else {
                // a unit without a place on the picture: said, not drawn somewhere
                cv.text(name, r.R, r.T0 + 30, 24, ink(), { font: 'bold', align: 'right', literal: true });
                cv.text(UI.litText('no place on the picture'), r.R, r.T0 + 57, 22, ink(SOFT), { font: 'label', align: 'right', literal: true });
            }
        }
        // the car fades into the black under the lane of words (the page has no frame)
        UI.blackFade(cv, r.L + LW - 30, 150, -1);
        UI.blackCover(cv, r.L - 20, r.T0 - 40, LW - 9, 1500);
        return car;
    }
    const pick = (S, V) => {
        const all = S.units ? M.listOf(S.units, V.mem) : [], list = V.unit != null ? all.filter((d) => d.addr === V.unit) : all;
        return { all: all, list: list, sel: V.detail || list.filter((d) => keyOf(d) === V.fsel)[0] || list[0] || null };
    };
    /** The car of the Faults page, drawn under the header and the menu (UI.header's under). */
    function faultsCar(cv, S, V, A, t) { const p = pick(S, V); drawCar(cv, S, V, A, p.all, p.sel); }

    /* ---------- the list ---------- */

    function rowParts(cv, S, d, w) {
        const st = stateOf(d), seen = S.seen && S.seen[d.code];
        const how = st === 'info' ? 'kept by the unit for its makers, not a fault' : seen
            ? 'seen ' + (seen.count === 1 ? 'once' : seen.count + ' times') + ', ' + (seen.lastDays != null ? (seen.lastDays === 0 ? 'today' : seen.lastDays + ' days ago') : '') + (seen.km != null ? ', ' + M.distText(seen.km, (S.values || {}).units) : '')
            : M.statusWords(d.status, T.unitStatus(d.addr)).slice(0, 2).join(', ').toLowerCase();
        const pts = Math.round(M.faultCost(d).cost);
        const meta = UI.litText(M.unitName(d.addr)) + '  \u00b7  ' + UI.litText(how), score = st !== 'info' && pts ? '-' + pts + ' score' : '';
        const title = titleOf(S, d), tf = { font: 'bold', literal: true }, mf = { font: 'label', literal: true };
        const tl = UI.fitLines(cv, title, 30, tf, w - 40), ml = UI.fitLines(cv, meta, 22, mf, w - 40);
        return { st: st, title: title, meta: meta, score: score, tf: tf, mf: mf, tl: tl, ml: ml, h: 40 + tl.lines.length * tl.pitch + ml.lines.length * ml.pitch + 14 };
    }
    function row(cv, S, V, A, d, p, x, y, w, on) {
        const lv = levelOf(d), sc = p.st === 'info' ? ink(SOFT) : UI.stateInk(lv);
        if (on) cv.roundRect(x - 12, y + 6, 4, p.h - 14, 2, UI.amb(1, true));
        if (p.st === 'info') { cv.arc(x + 14, y + 18, 9, 11, 0, 360, sc); cv.circle(x + 14, y + 18, 2.6, sc); } else UI.stateSign(cv, lv, x + 14, y + 20, 26);
        const ww = cv.text(UI.litText(WORD[p.st]), x + 40, y + 28, 22, sc, { font: 'bold', spacing: 2, literal: true });
        cv.text(d.code, x + 40 + ww + 18, y + 28, 22, ink(0.7), { font: 'label', spacing: 1, literal: true });
        if (p.score) cv.text(UI.litText(p.score), x + w - 30, y + 28, 22, ink(SOFT), { font: 'label', align: 'right', literal: true });
        cv.stroke([[x + w - 12, y + 13], [x + w - 5, y + 20], [x + w - 12, y + 27]], 2, ink(on ? SOFT : 0.5));
        UI.fitText(cv, p.title, x + 40, y + 40 + p.tl.pitch - 9, 30, ink(on ? 1 : 0.86), p.tf, w - 40);
        UI.fitText(cv, p.meta, x + 40, y + 40 + p.tl.lines.length * p.tl.pitch + p.ml.pitch - 7, 22, ink(SOFT), p.mf, w - 40);
        cv.fillRect(x + 40, y + p.h - 1, w - 40, 1, ink(0.12));
        if (cv.target) cv.target(x - 12, y, w + 12, p.h - 2, () => { V.fsel = keyOf(d); A.detail(d); }, 'fault|' + keyOf(d), 14);
    }

    const memLabel = (S, m) => m[1] + (m[0] === 'history' || m[0] === 'ready' || m[0] === 'car' ? '' : ' (' + M.listOf(S.units, m[0]).length + ')');
    /** The one chooser of the memories (and History, Readiness, the car from above): a capsule that opens the list. */
    function memChooser(cv, x, y, S, V, A, maxW) {
        const ms = memsFor(S), cur = ms.filter((m) => m[0] === V.mem)[0] || ms[0];
        return UI.chooseField(cv, x, y, cur ? memLabel(S, cur) : 'Fault memory', () => UI.choose('Show', ms.map((m) => [m[0], UI.litText(m[1]) + memLabel(S, m).slice(m[1].length)]), V.mem, (v) => A.mem(v)), 'memtabs', maxW);
    }
    function unitChooser(S, V, A) {
        const rows = M.byUnit(S.units);
        UI.choose('By unit', [['', UI.litText('All units')]].concat(rows.map((r) => [String(r.addr), UI.litText(r.name) + '   \u00b7   ' + UI.litText(r.text)])), V.unit == null ? '' : String(V.unit),
            (v) => { const a = v === '' ? null : Number(v); if (a == null ? V.unit != null : V.unit !== a) A.unit(a == null ? V.unit : a); });
    }

    function headline(S, V, all) {
        if (!S.units) return { level: 'dim', text: S.reading ? 'Reading the fault memories...' : 'Scanning when the page opens' };
        const real = V.mem === 'info' ? all : all.filter((d) => !M.isNote(d)), n = real.length, act = real.filter((d) => d.status & 1 && d.mem !== 'info').length;
        if (V.mem === 'info') return { level: 'dim', text: n ? (n === 1 ? '1 note, not a fault' : n + ' notes, not faults') : 'Nothing in the info memory' };
        if (V.mem === 'perm') return { level: n ? 'warm' : 'ok', text: n ? (n === 1 ? '1 permanent emission fault' : n + ' permanent emission faults') : 'No permanent emission faults' };
        if (!n) return { level: 'ok', text: all.length ? (all.length === 1 ? '1 note, not a fault' : all.length + ' notes, not faults') : 'No faults stored' };
        return act ? { level: 'bad', text: n === 1 ? '1 fault, active now' : n + ' faults, ' + act + ' active now' } : { level: 'warm', text: n === 1 ? '1 stored fault, not active' : n + ' stored faults, none active' };
    }

    function faultsPage(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R;
        const pk = pick(S, V), all = pk.all, list = pk.list, sel = pk.sel;
        if (V.detail) return detail(cv, S, V, A, t);
        // the statement
        const H = headline(S, V, all);
        let y = T0 + 30;
        UI.stateSign(cv, H.level, L + 15, y - 10, 30);
        const hl = UI.fitLines(cv, H.text, 30, { font: 'light' }, LW - 44);
        UI.fitText(cv, H.text, L + 40, y, 30, ink(), { font: 'light' }, LW - 44);
        y += (hl.lines.length - 1) * hl.pitch + 34;
        // one quiet line: the units read, which opens their list
        if (S.units) {
            const us = M.byUnit(S.units), clear = us.filter((u) => u.color === 'ok').length;
            const say = V.unit != null ? UI.litText('Only') + ' ' + UI.litText(M.unitName(V.unit)) + '  \u00b7  ' + UI.litText('show all units')
                : UI.litText(us.length + ' units read, ' + clear + ' clear');
            const qw = Math.min(LW - 70, cv.textWidth(say, 22, { font: 'label', literal: true }));
            UI.fitText(cv, say, L, y, 22, ink(SOFT), { font: 'label', literal: true }, LW - 70);
            cv.stroke([[L + qw + 12, y - 13], [L + qw + 18, y - 7], [L + qw + 12, y - 1]], 2, ink(SOFT));
            if (cv.target) cv.target(L - 6, y - 28, qw + 34, 40, () => unitChooser(S, V, A), 'hf|units', 12);
            UI.infoIcon(cv, L + qw + 48, y - 7); UI.infoTarget(cv, L + qw + 28, y - 28, 44, 40, info('byUnit'));
        }
        y += 18;
        // the bottom line: the chooser at the left, the quiet actions at the right; Clear the least loud until there is something to clear
        const by = B - 46, mem = V.mem === 'info' ? 'info' : 'fault', canClear = !!S.units && M.listOf(S.units, mem).length > 0;
        let bx = R;
        bx -= UI.quietAction(cv, bx, by, V.mem === 'info' ? 'Clear info...' : 'Clear faults...', () => A.askClear(), 'clear', canClear) + 10;
        bx -= UI.quietAction(cv, bx, by, 'Save report', A.save, 'save') + 10;
        bx -= UI.quietAction(cv, bx, by, S.reading ? 'Reading...' : 'Read again', A.readAgain, 'readagain') + 10;
        if (!S.demo && A.describe && list.some((d) => !T.known(d.code, d.addr))) bx -= UI.quietAction(cv, bx, by, 'Describe faults...', A.describe, 'describe') + 10;
        const cwMax = Math.max(200, bx - L - 60), cw = memChooser(cv, L, by, S, V, A, cwMax);
        UI.infoIcon(cv, L + cw + 24, by + 22); UI.infoTarget(cv, L + cw + 4, by, 44, 44, info('memories'));
        // what the app has to say about the last action (a report saved, demo data), above the bottom line
        let lb = by - 14;
        if (S.faultMsg) {
            const fl = UI.fitLines(cv, S.faultMsg, 22, { font: 'label', literal: true }, LW);
            UI.fitText(cv, S.faultMsg, L, lb - (fl.lines.length - 1) * fl.pitch, 22, S.faultMsgColor ? col(S.faultMsgColor) : ink(SOFT), { font: 'label', literal: true }, LW);
            lb -= fl.lines.length * fl.pitch + 8;
        }
        // the faults: large words, the chosen one lit; the list scrolls under a finger
        const ps = list.map((d) => rowParts(cv, S, d, LW - 8)), total = ps.reduce((a, p) => a + p.h, 0), lh = lb - y;
        const sc = UI.scroller(cv, 'hf|list|' + V.mem + '|' + V.unit, L - 14, y, LW + 14, lh, total);
        sc.begin();
        let yy = y - sc.off;
        list.forEach((d, i) => { if (sc.shows(yy, ps[i].h)) row(cv, S, V, A, d, ps[i], L, yy, LW - 8, sel && keyOf(d) === keyOf(sel)); yy += ps[i].h; });
        sc.end();
        // room left under a short list: what the memories are, in words (it is behind the (i) as well)
        const note = 'Fault memory: real faults. Info memory: notes the units keep, not faults. Permanent: emission faults only the car can clear.';
        const nl = UI.fitLines(cv, note, 22, { font: 'label' }, LW - 8);
        if (!S.faultMsg && total + 30 + nl.lines.length * nl.pitch <= lh) UI.fitText(cv, note, L, y + total + 42, 22, ink(0.7), { font: 'label' }, LW - 8);
    }

    /* ---------- one fault opened ---------- */

    function detail(cv, S, V, A, t) {
        const d = V.detail, r = room(), T0 = r.T0, B = r.B, L = r.L, w = LW;
        // back, fixed over the lane
        const bl = UI.litText('Back to the list'), bw = Math.ceil(cv.textWidth(bl, 22, { font: 'label', literal: true })) + 66;
        UI.ctlFace(cv, L, T0 + 4, bw, 44, 'ctl');
        cv.stroke([[L + 26, T0 + 18], [L + 18, T0 + 26], [L + 26, T0 + 34]], 2.2, ink());
        cv.text(bl, L + 40, T0 + 33, 22, ink(), { font: 'label', literal: true });
        if (cv.target) cv.target(L, T0 + 4, bw, 44, A.back, 'detailback', 22);
        const lv = levelOf(d), st = stateOf(d), sc0 = st === 'info' ? ink(SOFT) : UI.stateInk(lv);
        const sw0 = cv.textWidth(UI.litText(WORD[st]), 22, { font: 'bold', spacing: 2, literal: true });
        cv.text(UI.litText(WORD[st]), L + w, T0 + 33, 22, sc0, { font: 'bold', spacing: 2, align: 'right', literal: true });
        if (st !== 'info') UI.stateSign(cv, lv, L + w - sw0 - 20, T0 + 26, 22);
        // the rest scrolls where the screen is low: built as blocks, each drawn whole
        const blocks = [], add = (h, fn) => blocks.push({ h: h, fn: fn });
        const words = titleOf(S, d), tf = { font: 'bold', literal: true }, lf = { font: 'label', literal: true };
        const code = d.code + '   ' + UI.litText(M.unitName(d.addr));
        let ts = 28, tl = UI.fitLines(cv, words, ts, tf, w);
        if (tl.lines.length > 2) tl = UI.fitLines(cv, words, ts = 23, tf, w);
        add(30, (y) => cv.text(code, L, y + 22, 22, ink(SOFT), { font: 'label', spacing: 1, literal: true }));
        add(tl.lines.length * tl.pitch + 6, (y) => UI.fitText(cv, words, L, y + tl.pitch - 8, ts, ink(), tf, w));
        const fcd = M.faultCost(d), pts = Math.round(fcd.cost), cost = (pts ? 'Takes ' + pts + ' off the score: ' : 'No effect on the score: ') + fcd.why;
        const cl = UI.fitLines(cv, cost, 22, lf, w);
        add(cl.lines.length * cl.pitch + 8, (y) => UI.fitText(cv, cost, L, y + cl.pitch - 6, 22, ink(SOFT), lf, w));
        // its state in words, on one line while it fits
        const sw = M.statusWords(d.status, T.unitStatus(d.addr)).slice(0, 4), sline = sw.join('  \u00b7  ');
        if (sw.length) { const sl = UI.fitLines(cv, sline, 22, lf, w); add(sl.lines.length * sl.pitch + 14, (y) => UI.fitText(cv, sline, L, y + sl.pitch - 6, 22, ink(), lf, w)); }
        // the freeze frame: large values
        const snap = (S.snapshots || {})[d.code] || (V.context && V.context.rows ? V.context : null);
        const head = snap && snap.raw && snap.rows.length ? 'Freeze frame, raw (its meaning is not public)' : 'Freeze frame (when it was stored)';
        add(40, (y) => { UI.ambLine(cv, L, y + 6, w); cv.text(UI.litText(head).toUpperCase(), L, y + 34, 17, ink(SOFT), { font: 'label', spacing: 2, literal: true }); });
        const say = (txt) => { const l = UI.fitLines(cv, txt, 22, lf, w); add(l.lines.length * l.pitch + 10, (y) => UI.fitText(cv, txt, L, y + l.pitch - 4, 22, ink(SOFT), lf, w)); };
        if (V.context && V.context.reading) say('Reading from ' + UI.litText(M.unitName(d.addr)) + '...');
        else if (snap && snap.wide && snap.rows.length) {
            // every record the unit kept, one per line; records on one identifier also as a line under them
            // (records on one identifier: the first, how many more, and their values as a line; else every record, the list scrolls)
            const tr0 = snap.trend, recs = tr0 && snap.rows.length > 2 ? [snap.rows[0], ['and ' + (snap.rows.length - 1) + ' more records', '']] : snap.rows;
            recs.forEach((rw) => add(34, (y) => {
                const vw = rw[1] ? Math.ceil(cv.textWidth(rw[1], 22, { font: 'bold', literal: true })) : 0;
                UI.fitText(cv, rw[0], L, y + 26, 22, ink(SOFT), lf, Math.max(80, w - vw - 16));
                if (rw[1]) cv.text(rw[1], L + w, y + 26, 22, ink(), { font: 'bold', align: 'right', literal: true });
            }));
            const tr = snap.trend;
            if (tr) add(96, (y) => {
                const nw = Math.ceil(Math.max(cv.textWidth(String(tr.hi), 22, lf), cv.textWidth(String(tr.lo), 22, lf))) + 22, top = y + 28, h = 40;
                const span = tr.hi - tr.lo, px = (i) => L + 8 + (w - nw - 16) * i / (tr.values.length - 1), py = (v) => top + 6 + (h - 12) * (span ? (tr.hi - v) / span : 0.5);
                UI.fitText(cv, tr.label, L, y + 22, 22, ink(SOFT), lf, w);
                cv.text(String(tr.hi), L + w, top + 14, 22, ink(SOFT), { font: 'label', align: 'right', literal: true });
                if (span) cv.text(String(tr.lo), L + w, top + h + 4, 22, ink(SOFT), { font: 'label', align: 'right', literal: true });
                cv.stroke(tr.values.map((v, i) => [px(i), py(v)]), 2.5, UI.levelInk());
                tr.values.forEach((v, i) => { cv.circle(px(i), py(v), 5, ink()); cv.text(String(tr.records[i]), px(i), top + h + 22, 22, ink(SOFT), { font: 'label', align: 'center', literal: true }); });
            });
        } else if (snap && snap.rows && snap.rows.length) {
            // two values beside each other: the name small, the value large under it
            const rows = snap.rows, cw = Math.floor(w / 2);
            for (let i = 0; i < rows.length; i += 2) add(72, (y) => [0, 1].forEach((k) => {
                const rw = rows[i + k];
                if (!rw) return;
                UI.fitText(cv, rw[0], L + k * cw, y + 22, 22, ink(SOFT), lf, cw - 20);
                UI.fitText(cv, rw[1], L + k * cw, y + 54, 28, ink(), { font: UI.thin(cv, rw[1], 28), literal: true }, cw - 20);
            }));
        } else say(d.mem === 'perm' ? 'Permanent faults carry no freeze frame here.' : V.context && V.context.failed ? 'Not read: no answer. Open it again to retry.' : 'The unit kept no freeze frame for it.');
        // when it was seen
        const f = S.log && S.log.faults && S.log.faults[M.fkey(d.addr, d)], evs = f ? f.events.slice(-3) : [];
        const ev = d.mem === 'info' ? 'A note, not a fault: History keeps only faults.' : evs.length ? evs.map((e) => M.EVENT_WORDS[e.kind] + ' ' + M.dayMonth(e.t) + (e.km != null ? ' (' + M.distText(e.km, (S.values || {}).units) + ')' : '')).join('  \u00b7  ') : 'First seen at this scan';
        const el = UI.fitLines(cv, ev, 22, lf, w);
        add(el.lines.length * el.pitch + 16, (y) => { cv.fillRect(L, y + 4, w, 1, ink(0.12)); UI.fitText(cv, ev, L, y + 8 + el.pitch - 4, 22, ink(SOFT), lf, w); });
        const y0 = T0 + 54, total = blocks.reduce((a, b) => a + b.h, 0);
        const sc = UI.scroller(cv, 'hf|detail|' + keyOf(d), L - 8, y0, w + 22, B - y0, total);
        sc.begin();
        let yy = y0 - sc.off;
        blocks.forEach((b) => { if (sc.shows(yy, b.h)) b.fn(yy); yy += b.h; });
        sc.end();
    }

    /* ---------- Readiness (the Faults chooser) ---------- */

    /**
     * The emission monitors, read only: one statement (how many are ready), the engine light and what the unit counted
     * since its last clear at the left, every monitor with its sign and one line of state in a list a finger scrolls.
     */
    function readyPage(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, q = S.ready, by = B - 46;
        const cw = memChooser(cv, L, by, S, V, A, 420);
        UI.infoIcon(cv, L + cw + 24, by + 22); UI.infoTarget(cv, L + cw + 4, by, 44, 44, info('readiness'));
        if (!q) { UI.statement(cv, L, T0, R - L, { level: 'dim', text: 'Reading the readiness from the engine unit...', size: 30 }); return; }
        const lw = 520, left = q.total - q.ready;
        let y = T0 + UI.statement(cv, L, T0, lw, { level: left ? 'warm' : 'ok', size: 30, literal: true,
            text: UI.litText(q.ready + ' of ' + q.total + ' monitors ready'), sub: q.text }) + 26;
        // the engine light: its sign, on or off, and the emission faults behind it
        UI.stateSign(cv, q.mil ? 'warm' : 'ok', L + 13, y + 16, 26);
        cv.text(UI.litText('Engine light ' + (q.mil ? 'ON' : 'off')), L + 40, y + 25, 24, q.mil ? UI.stateInk('warm') : ink(), { font: 'bold', literal: true });
        y += 34 + UI.fitText(cv, q.dtcCount ? q.dtcCount + (q.dtcCount === 1 ? ' emission fault' : ' emission faults') + ' stored' : 'no emission fault stored', L + 40, y + 54, 22, ink(SOFT), { font: 'label', literal: true }, lw - 40) * 26 + 22;
        if (q.since && y + 70 < by) {
            cv.text(UI.litText('Since the last clear').toUpperCase(), L, y + 18, 22, ink(SOFT), { font: 'label', spacing: 2, literal: true });
            UI.fitText(cv, q.since.split(', ').map(UI.litText).join(', '), L, y + 52, 24, ink(), { font: 'label', literal: true }, lw);
        }
        // the monitors
        const mx = L + lw + 50, mw = R - mx, tw = mw - 44, lf = { font: 'label', literal: true };
        const rows = q.rows.map((m) => {
            const nm0 = UI.litText(m.name), nm = nm0.charAt(0).toUpperCase() + nm0.slice(1);
            const say = (m.complete ? 'ready' : 'not ready') + (!q.drive ? '' : m.continuous ? ', checked all the time' : m.drive === 'done' ? ', done this drive'
                : m.complete ? ', from an earlier drive' : m.drive === 'running' ? ', running this drive' : ', not run this drive');
            const a = UI.fitLines(cv, nm, 24, { font: 'bold', raw: true }, tw), b = UI.fitLines(cv, say, 22, lf, tw);
            return { m: m, nm: nm, say: say, a: a, b: b, h: 14 + a.lines.length * a.pitch + b.lines.length * b.pitch + 12 };
        });
        const note = 'Read only. A clear of the engine unit sets these back to not ready. The first three are checked all the time, the others need a drive.';
        const nl = UI.fitLines(cv, note, 22, { font: 'label' }, mw), total = rows.reduce((n, o) => n + o.h, 0) + 16 + nl.lines.length * nl.pitch + 8;
        const sc = UI.scroller(cv, 'hf|ready', mx - 8, T0, mw + 8, B - T0, total);
        sc.begin();
        let yy = T0 - sc.off;
        rows.forEach((o) => {
            if (sc.shows(yy, o.h)) {
                UI.stateSign(cv, o.m.complete ? 'ok' : 'warm', mx + 13, yy + 28, 26);
                UI.fitText(cv, o.nm, mx + 44, yy + 14 + o.a.pitch - 7, 24, ink(), { font: 'bold', raw: true }, tw);
                UI.fitText(cv, o.say, mx + 44, yy + 14 + o.a.lines.length * o.a.pitch + o.b.pitch - 7, 22, o.m.complete ? ink(SOFT) : UI.stateInk('warm'), lf, tw);
                cv.fillRect(mx + 44, yy + o.h - 1, tw, 1, ink(0.12));
            }
            yy += o.h;
        });
        if (sc.shows(yy + 8, nl.lines.length * nl.pitch + 8)) UI.fitText(cv, note, mx, yy + 16 + nl.pitch - 6, 22, ink(0.7), { font: 'label' }, mw);
        sc.end();
    }

    /* ---------- History and the car from above (the Faults chooser) ---------- */

    const L22 = { font: 'label', literal: true };
    const KIND = { first: 'bad', again: 'warm', gone: 'ok', cleared: 'amb' }, kindInk = (k) => (KIND[k] === 'amb' ? UI.amb(1, true) : UI.stateInk(KIND[k]));
    /**
     * Every fault the scans have seen, newest first, each with its eight weeks as a bar (there, gone, cleared); the
     * chosen one's events at the right, one under the other. Both lists scroll under the finger.
     */
    function historyPage(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, now = S.at, by = B - 46, un = (S.values || {}).units;
        const cw = memChooser(cv, L, by, S, V, A, 420);
        UI.infoIcon(cv, L + cw + 24, by + 22); UI.infoTarget(cv, L + cw + 4, by, 44, 44, info('timeline'));
        const rows = M.historyRows(S.log, 40), lw = Math.round((R - L - 50) * 0.6), sel = Math.min(V.histSel || 0, Math.max(0, rows.length - 1));
        if (!rows.length) { UI.statement(cv, L, T0, R - L, { level: 'dim', text: 'No fault history yet: every scan from now on is kept.' }); return; }
        const tw = Math.round(lw * 0.42), px = L + tw + 24, pw = lw - tw - 40, span = 8 * M.WEEK, xAt = (tt) => px + pw * Math.max(0, Math.min(1, 1 - (now - tt) / span));
        [[0, '-8 w', 'left'], [4, '-4 w', 'center'], [8, 'now', 'right']].forEach((q) => cv.text(UI.litText(q[1]), px + pw * q[0] / 8, T0 + 24, 22, ink(SOFT), { font: 'label', align: q[2], literal: true }));
        const top = T0 + 40, area = by - 12 - top;
        const list = rows.map((f) => { const nm = T.faultShort(f.code, S.demo, f.addr) || '', a = UI.fitLines(cv, nm, 24, { font: 'bold', literal: true }, tw - 16); return { f: f, nm: nm, a: a, h: Math.max(84, 30 + a.lines.length * a.pitch + 22) }; });
        const sc = UI.scroller(cv, 'hf|hist', L - 8, top, lw + 12, area, list.reduce((n, q) => n + q.h, 0));
        sc.begin();
        for (let w = 0; w <= 8; w++) cv.fillRect(Math.round(px + pw * w / 8), top, 1, area, ink(w % 4 ? 0.07 : 0.14));
        let y = top - sc.off;
        list.forEach((q, i) => {
            if (sc.shows(y, q.h)) {
                const f = q.f, bY = y + q.h / 2 - 2;
                if (i === sel) { cv.roundRect(L - 6, y + 2, lw + 4, q.h - 8, 12, ink(0.07)); cv.roundRect(L - 6, y + 12, 3, q.h - 28, 1.5, UI.amb(1, true)); }
                cv.text(f.code, L + 8, y + 30, 22, ink(SOFT), { font: 'label', spacing: 1, literal: true });
                UI.fitText(cv, q.nm, L + 8, y + 30 + q.a.pitch, 24, ink(), { font: 'bold', literal: true }, tw - 16);
                // bars: there from first or again to the next event, gone from then to the next (or to now while it is still gone)
                f.events.forEach((e, k) => {
                    const nx = k + 1 < f.events.length ? f.events[k + 1].t : now, there = e.kind === 'first' || e.kind === 'again';
                    if (there || k + 1 < f.events.length) { const x1 = xAt(e.t), x2 = xAt(nx); if (x2 - x1 > 2) cv.roundRect(x1, bY - 4, x2 - x1, 8, 4, UI.withAlpha(UI.stateInk(there ? 'warm' : 'ok'), 0.75)); }
                });
                f.events.forEach((e) => { const ex = xAt(e.t); cv.circle(ex, bY, 10, UI.blackBg(ex, bY)); cv.circle(ex, bY, 7, kindInk(e.kind)); });
                if (cv.target) cv.target(L - 6, y + 2, lw + 4, q.h - 8, () => A.histSel(i), 'hist|' + i, 14);
            }
            y += q.h;
        });
        sc.end();
        // the chosen one: what it is, then each time it came, went or was cleared, and what the colours mean
        const f = rows[sel], x2 = L + lw + 50, w2 = R - x2;
        const h0 = UI.statement(cv, x2, T0, w2, { level: f.present ? 'warm' : 'ok', text: f.code + '  \u00b7  ' + UI.litText(f.present ? 'there now' : 'gone now'), sub: list[sel].nm, literal: true, size: 26 });
        const evs = f.events.slice().reverse(), top2 = T0 + h0 + 18, note = UI.litText('Every scan is kept, so a fault that comes') + ' ' + UI.litText('and goes still shows when and how often.'), nl = UI.fitLines(cv, note, 22, L22, w2 - 8);
        const s2 = UI.scroller(cv, 'hf|histev|' + sel, x2 - 6, top2, w2 + 12, B - top2, evs.length * 74 + 16 + nl.lines.length * nl.pitch + 12);
        s2.begin();
        y = top2 - s2.off;
        evs.forEach((e, i) => {
            if (s2.shows(y, 74)) {
                cv.circle(x2 + 12, y + 18, 7, kindInk(e.kind));
                if (i < evs.length - 1) cv.fillRect(x2 + 11, y + 32, 2, 54, ink(0.16));
                const nth = f.events.slice(0, f.events.indexOf(e) + 1).filter((q) => q.kind === 'first' || q.kind === 'again').length;
                UI.fitText(cv, UI.litText(M.EVENT_WORDS[e.kind] + (e.kind === 'again' && nth > 2 ? ', ' + nth + (nth === 3 ? 'rd' : 'th') + ' time' : '')), x2 + 38, y + 26, 24, ink(), { font: 'label', literal: true }, w2 - 46);
                cv.text(M.dayMonth(e.t) + (e.km != null ? ', ' + M.distText(e.km, un) : ''), x2 + 38, y + 56, 22, ink(SOFT), L22);
            }
            y += 74;
        });
        if (s2.shows(y, 200)) { cv.fillRect(x2, y + 4, w2 - 8, 1, ink(0.12)); UI.fitText(cv, note, x2, y + 16 + nl.pitch - 6, 22, ink(0.7), L22, w2 - 8); }
        s2.end();
        void t;
    }
    /**
     * Where the units with faults sit, from above: a dot on the car for each, its name and count beside the car, and
     * a tap opens that unit's faults. What has no place on the picture is said in words at the left.
     */
    function carPage(cv, S, V, A, t) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, by = B - 46;
        const cw = memChooser(cv, L, by, S, V, A, 420);
        UI.infoIcon(cv, L + cw + 24, by + 22); UI.infoTarget(cv, L + cw + 4, by, 44, 44, info('onCar'));
        const top = T0 + 6, bottom = B - 8, k = Math.min(1.5, (bottom - top) / 305), lane = 330, cx = L + lane + (R - L - lane) / 2, cy = (top + bottom) / 2, hw = 70 * k, hl = 152.5 * k;
        UI.carTop(cv, cx, cy, k * 0.98);
        const cm = M.carMarks(S.units), at = (m) => ({ x: cx + m.s * hw * 0.78, y: cy - hl + m.f * 2 * hl });
        const open = (a) => () => { if (V.unit !== a) A.unit(a); A.mem('fault'); };
        const inkOf = (c) => (c === 'bad' || c === 'warm' ? UI.stateInk(c) : c === 'ok' ? ink() : ink(0.6)), dotOf = (c) => (c === 'bad' || c === 'warm' || c === 'ok' ? UI.stateInk(c) : ink(0.5));
        // the labels: left of the car for units on its left, right for the right, the middle ones to the side with fewer
        const sides = { l: [], r: [] };
        cm.marks.filter((m) => m.label).sort((a, b) => Math.abs(b.s) - Math.abs(a.s)).forEach((m) => { sides[m.s < -0.05 ? 'l' : m.s > 0.05 ? 'r' : sides.l.length <= sides.r.length ? 'l' : 'r'].push(m); });
        const lx = cx - hw - 60, rx = cx + hw + 60;
        ['l', 'r'].forEach((sd) => {
            const list = sides[sd], ys = M.spreadLabels(list.map((m) => at(m).y), 38, top + 16, bottom - 16), room2 = sd === 'l' ? lx - (L + lane) : R - rx;
            list.forEach((m, i) => {
                const p = at(m), x = sd === 'l' ? lx : rx, y = ys[i], tx = UI.litText(m.name) + '  ' + m.faults, F = { font: 'bold', literal: true };
                cv.line(p.x, p.y, x + (sd === 'l' ? 8 : -8), y, 1.5, UI.withAlpha(dotOf(m.color), 0.7));
                const w = Math.min(room2, cv.textWidth(tx, 22, F));
                UI.fitText(cv, tx, x, y + 8, 22, inkOf(m.color), Object.assign({ align: sd === 'l' ? 'right' : 'left' }, F), room2);
                if (cv.target) cv.target(sd === 'l' ? x - w - 8 : x - 8, y - 20, w + 16, 40, open(m.addr), 'carlab|' + m.addr, 10);
            });
        });
        const spots = [];
        cm.marks.forEach((m) => {
            const p = at(m);
            cv.circle(p.x, p.y, m.label ? 10 : 8, UI.blackBg(p.x, p.y));
            cv.circle(p.x, p.y, m.label ? 7 : 5, dotOf(m.color));
            if (S.units) spots.push({ x: p.x, y: p.y, run: open(m.addr), key: 'cardot|' + m.addr, m: m });
        });
        // units that sit too near each other on the car to be pressed one by one: one press there, then a short list of them
        UI.pressSpots(cv, spots, { crowd: (l) => UI.choose('By unit', M.byUnit(S.units).filter((r) => l.some((q) => q.m.addr === r.addr)).map((r) => [String(r.addr), UI.litText(r.name) + '   \u00b7   ' + UI.litText(r.text)]), V.unit == null ? '' : String(V.unit), (v) => open(Number(v))()) });
        // the key, then what is not on the picture: more labels than fit, units without a place
        let y = T0 + 6;
        (S.units ? [] : [['dim', 'not scanned yet']]).concat([['ok', 'no faults'], ['warm', 'stored'], ['bad', 'active']]).forEach((q) => { cv.circle(L + 10, y + 16, 7, dotOf(q[0])); cv.text(UI.litText(q[1]), L + 30, y + 24, 22, ink(SOFT), L22); y += 34; });
        const notes = [];
        if (!S.units) notes.push('Scanning when the page opens');
        if (cm.more) notes.push('+ ' + cm.more + ' more with faults: see the list on the left');
        if (cm.elsewhere.length) notes.push('Not drawn: ' + cm.elsewhere.map((e) => UI.litText(e.name) + ' ' + e.faults).join(', '));
        // every unit that answered, with what it holds (the old look's By unit list): a tap opens that unit's faults
        const rows = S.units ? M.byUnit(S.units) : [], noteH = notes.length ? Math.min(120, 20 + notes.length * 56) : 0;
        const uy = y + 12, uh = by - 14 - noteH - uy, uw = lane - 30;
        if (rows.length && uh >= 60) {
            // (a row: the unit's name, on as many lines as it needs, and what it holds under it)
            const laid = rows.map((q) => { const nm = UI.litText(q.name), fl = UI.fitLines(cv, nm, 22, L22, uw - 46); return { q: q, nm: nm, h: 30 + (fl.lines.length - 1) * fl.pitch + 26 + 10 }; });
            const sc = UI.scroller(cv, 'hf|carunits', L, uy, uw, uh, laid.reduce((a, b) => a + b.h, 0));
            let yy = uy - sc.off;
            sc.begin();
            laid.forEach((r2) => {
                const q = r2.q, y0 = yy; yy += r2.h;
                if (!sc.shows(y0, r2.h)) return;
                cv.circle(L + 10, y0 + 20, 6, dotOf(q.color === 'info' ? 'dim' : q.color));
                UI.fitText(cv, r2.nm, L + 30, y0 + 28, 22, ink(), L22, uw - 46);
                cv.text(UI.litText(q.text), L + 30, y0 + r2.h - 16, 22, ink(SOFT), L22);
                if (cv.target) cv.target(L, y0 + 2, uw - 12, r2.h - 4, open(q.addr), 'carunit|' + q.addr, 8);
            });
            sc.end();
        }
        if (notes.length) UI.sayList(cv, L, by - 14 - noteH + 10, lane - 30, noteH - 10, notes.map((n) => ({ level: 'dim', text: UI.litText(n) })), 'hf|carnotes');
        void t; void col;
    }

    return { faultsPage, faultsCar, memChooser, placeOf, readyPage, historyPage, carPage };
};
