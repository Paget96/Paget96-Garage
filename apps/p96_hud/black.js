// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The HUD app's own pages in the black look, by day on the light page: no boxes, a part's name in small capitals,
 * fine lines between rows, the chosen thing marked in the cabin's light.
 *
 * What the glass shows stays what it is: the layouts' pictures and the road preview are the HUD's own drawing
 * (hud-draw.js, preview.js), always on a dark area, by day too, since the glass is seen that way.
 *
 * Only the drawing is new. Every value, word and press is the one the other themes' pages have (pages.js): the same
 * actions with the same keys. The three places are sliders now: a finger drags the knob and the place is written
 * once, when it lets go, through the same act.nudge and so within the same limits.
 */
module.exports = function (X) {
    const UI = X.UI, C = UI.C, H = X.H, PV = X.PV, VS = X.VS, INFO = X.INFO;
    const { ink, SOFT, room, text, fit, linesOf, caps, PT, lane, action } = UI.blackParts;
    const GLASS = [3, 6, 12, 255];
    const tw = (cv, s, size, font) => Math.ceil(cv.textWidth(UI.litText(String(s)), size || 22, { font: font || 'label', literal: true }));
    const rule = (cv, x, y, w) => cv.fillRect(x, y, w, 1, ink(0.12));
    /** Two columns: the left one part of the width, the right one from x1. */
    function cols(part) {
        const r = room(), lw = Math.round((r.R - r.L) * part);
        return { T0: r.T0, B: r.B, L: r.L, R: r.R, lw: lw, x1: r.L + lw + 44, rw: r.R - r.L - lw - 44 };
    }
    /** A part's name with its info, the info a little larger to press. */
    function head(cv, x, y, title, inf) {
        const w = caps(cv, x, y + 34, title);
        if (inf) { UI.infoIcon(cv, x + w + 22, y + 28); UI.infoTarget(cv, x + w, y + 2, 48, 48, inf); }
    }
    /** The state a line's colour of the other themes stands for. */
    const lvOf = (c) => (c === C.red ? 'bad' : c === C.amber ? 'warm' : c === C.green ? 'ok' : null);
    /** What the glass or the cluster says, as a part: its sign where it is a state, the words on as many lines as they take. */
    function sayPart(cv, x, w, q) {
        const lv = lvOf(q[1]), F = linesOf(cv, q[0], 22, w - 34);
        return { h: F.lines.length * F.pitch + 8, draw: (y) => {
            if (lv) UI.stateSign(cv, lv, x + 12, y + 20, 20); else cv.circle(x + 12, y + 20, 3, ink(0.4));
            fit(cv, q[0], x + 34, y + 28, 22, lv ? UI.stateInk(lv) : ink(SOFT), w - 34);
        } };
    }
    const heightOf = (parts) => parts.reduce((a, p) => a + p.h, 0);
    /** The dark area the glass is seen on. */
    const glass = (cv, x, y, w, h) => cv.roundRect(x, y, w, h, 14, GLASS);

    /* ---------- HUD ---------- */

    function pageHud(cv, f, st, act) {
        const s = st.settings, k = cols(0.41), L = k.L, T0 = k.T0, B = k.B, lw = k.lw;
        head(cv, L, T0, 'On the glass', INFO.glass);
        const says = X.saysOf(st).map((q) => sayPart(cv, L, lw, q)), sh = heightOf(says), top = T0 + 50, foot = B - 58;
        if (s.hudOn === 'test') {
            // the very picture the HUD gets and the seven lines of its state, one photo for a report; a list under the finger
            const im = X.testImg(st), parts = [null];
            (st.diag || []).forEach((ln, i) => {
                const F = linesOf(cv, ln, 22, lw);
                parts.push({ h: F.lines.length * F.pitch + 2, draw: (y) => { fit(cv, ln, L, y + 24, 22, i === 4 && /confirmed/.test(ln) ? UI.stateInk('ok') : ink(), lw); } });
            });
            parts.push(PT.gap(8));
            says.forEach((p) => parts.push(p));
            // the seven lines kept as a file (T387, I342); after a press, where they went, left of the action
            const al = 'Save these lines', aw = tw(cv, al) + 44 + 20, SF = st.snapSaid ? linesOf(cv, st.snapSaid, 22, lw - aw) : null, fh = Math.max(50, SF ? SF.lines.length * SF.pitch + 8 : 0), ay = B - fh;
            if (SF) fit(cv, st.snapSaid, L, ay + 28, 22, ink(), lw - aw);
            action(cv, L + lw, ay, al, act.snapshot, 'p96button|hudsnap', { right: true });
            // the picture takes the room the lines leave, so on a low screen all seven still show at once
            const ph = Math.max(60, Math.min(Math.round(lw * im.h / im.w), 150, ay - top - 6 - heightOf(parts.slice(1)) - 20)), pw = Math.round(ph * im.w / im.h);
            parts[0] = { h: ph + 12, draw: (y) => { cv.roundRect(L, y, pw, ph, 8, [0, 0, 0, 255]); if (cv.image) cv.image(im.id, L, y, pw, ph); } };
            lane(cv, 'hudtest', L, top, lw, ay - top - 6, parts);
        } else {
            // the glass takes the room its lines leave; where long lines on a low screen leave too little, both go under the finger
            const ph = Math.max(120, foot - top - sh - 14);
            const pv = { h: ph + 10, draw: (y) => { glass(cv, L, y, lw, ph); PV.draw(cv, L + 2, y + 2, lw - 4, ph - 4, Object.assign({}, f, { layout: s.hudLayout }), X.placeOf(s)); } };
            if (ph + 10 + sh <= foot - top) { let y = top; [pv].concat(says).forEach((p) => { p.draw(y); y += p.h; }); }
            else lane(cv, 'hudglass', L, top, lw, foot - top - 2, [pv].concat(says));
            // Show an example (T177, I118): a sample turn card and values on the glass for 10 s, to set its place by
            action(cv, L + lw, foot + 8, st.exampleLeft ? 'Example on the HUD: ' + st.exampleLeft + ' s, tap to end' : 'Show an example', act.example, 'p96button|hudexample', { right: true });
        }

        const x = k.x1, w = k.rw, n = 5, gap = 14, cw = Math.floor((w - gap * (n - 1)) / n), ih = Math.round(cw * H.IH / H.IW);
        head(cv, x, T0, 'Layout', INFO.layout);
        const fr = st.tileFrame || f;
        /** A row of layouts as a part: the picture on its glass, the name and what it shows under it. */
        const rowOf = (list, notes) => {
            const nl = list.map((l) => linesOf(cv, l[1], 22, cw)), sl = list.map((l) => (notes ? linesOf(cv, l[2], 22, cw) : null));
            const nh = Math.max.apply(null, nl.map((F) => F.lines.length * F.pitch)), shh = notes ? Math.max.apply(null, sl.map((F) => F.lines.length * F.pitch)) : 0;
            const h = ih + 10 + nh + shh + 14;
            return { h: h, draw: (y) => list.forEach((l, i) => {
                const tx = x + i * (cw + gap), on = s.hudLayout === l[0], id = X.tileImg(l[0], fr);
                cv.roundRect(tx, y, cw, ih, 8, GLASS);
                if (cv.image) cv.image(id, tx, y, cw, ih);
                if (on) { cv.strokeRoundRect(tx - 1, y - 1, cw + 2, ih + 2, 9, 2, UI.amb(1, true)); cv.roundRect(tx, y + ih + 5, cw, 3, 1.5, UI.amb(1, true)); }
                fit(cv, l[1], tx, y + ih + 36, 22, ink(), cw, { font: on ? 'bold' : 'label' });
                if (notes) fit(cv, l[2], tx, y + ih + 36 + nh, 22, ink(SOFT), cw);
                if (cv.target) cv.target(tx - gap / 2, y - 4, cw + gap, h - 4, () => act.set('hudLayout', l[0]), 'hudlay|' + l[0], 10);
            }) };
        };
        const swRow = (name, ctl) => {
            const cwd = ctl.w, F = linesOf(cv, name, 22, w - cwd - 24), h = Math.max(62, F.lines.length * F.pitch + 26);
            return { h: h, draw: (y) => { rule(cv, x, y, w); fit(cv, name, x, y + h / 2 + 8 - (F.lines.length - 1) * F.pitch / 2, 22, ink(), w - cwd - 24); ctl.draw(y + h / 2 + 1); } };
        };
        const ON = [['off', 'Off'], ['on', 'On'], ['test', 'Test']];
        const tail = [
            PT.gap(6),
            swRow('Show on the HUD', { w: UI.fieldWidth(cv, ON), draw: (cy) => UI.segmented(cv, x + w, cy, ON, s.hudOn, (v) => act.set('hudOn', v), 'hudon') }),
            swRow('The next turn while a route runs', { w: 64, draw: (cy) => UI.toggle(cv, x + w, cy, s.navTurn !== false, (v) => act.set('navTurn', v), 'hudnav') }),
        ];
        // I392: the two car settings that leave the turn empty; no app named, as Waze's beta now gives CarPlay its turns
        if (st.navMute) tail.push(sayPart(cv, x, w, ['No arrow: the phone guides but the car gets no turns. In iDrive, keep BMW\'s turn instructions on and the cluster\'s centre area on something other than Off or Assisted Driving View.', C.amber]));
        const rows = [X.LAYOUTS.slice(0, n), X.LAYOUTS.slice(n)], roomH = B - top;
        // what each layout shows stands under its name while all of it has room; else the chosen one's alone, under them
        let grid = rows.map((r) => rowOf(r, true));
        if (heightOf(grid) + heightOf(tail) > roomH) {
            const now = X.LAYOUTS.filter((l) => l[0] === s.hudLayout)[0];
            grid = rows.map((r) => rowOf(r, false));
            if (now) grid.push(PT.text(cv, x, w, X.I18n.lit(now[1]) + ': ' + X.I18n.lit(now[2])));
        }
        lane(cv, 'hudlay', x, top, w, roomH, grid.concat(tail));
    }

    /* ---------- Position ---------- */

    const LIM = { hudSize: [60, 140], hudX: [-200, 200], hudY: [-160, 160] };
    const PLACES = [['hudSize', 'Size', '%'], ['hudX', 'Left and right', 'px'], ['hudY', 'Up and down', 'px']];
    function pagePosition(cv, f, st, act) {
        const s = st.settings, k = cols(0.5), L = k.L, T0 = k.T0, B = k.B, lw = k.lw, top = T0 + 50;
        head(cv, L, T0, 'On the glass', INFO.position);
        const bh = B - top - 6, p = X.placeOf(s), bx = L + 2, bw = lw - 4, by = top + 2, bhh = bh - 4;
        glass(cv, L, top, lw, bh);
        PV.draw(cv, bx, by, bw, bhh, Object.assign({}, f, { layout: s.hudLayout }), p);
        // the picture's frame, so its edge shows while it is moved
        const fw = bw * p.s, fh = fw * H.IH / H.IW;
        cv.strokeRoundRect(bx + bw * p.cx - fw / 2, by + bhh * p.cy - fh / 2, fw, fh, 8, 1.5, UI.withAlpha(UI.amb(1, true), 0.8));

        const x = k.x1, w = k.rw, foot = B - 58;
        head(cv, x, T0, 'Position', INFO.position);
        const small = st.scene && st.scene.w < 480;
        const parts = [PT.text(cv, x, w, st.placeMode ? 'The place in ' + st.placeMode + ': each drive mode keeps its own.' : small ? 'iDrive 8 gives apps one part of the HUD, over its speed: the picture moves inside it.' : 'Set Show on the HUD to Test to see the frame on the glass while you move it.')];
        // the three rows share the room under the words, so all three show at once on a low screen too
        const rh = Math.max(78, Math.min(104, Math.floor((foot - top - 8 - parts[0].h) / 3))), ny = rh >= 96 ? 38 : 30;
        PLACES.forEach((r) => {
            const key = r[0], v = Number(s[key]) || 0, l = LIM[key];
            const say = (q) => (key !== 'hudSize' && q > 0 ? '+' : '') + q + ' ' + r[2];
            parts.push({ h: rh, draw: (y) => {
                rule(cv, x, y + 2, w);
                text(cv, UI.litText(r[1]), x, y + ny, 22, ink(SOFT));
                // the place is written once, when the finger lets go: the step to there through the app's own nudge, which keeps this car's limits
                const q = UI.slide(cv, x + 16, y + rh - 30, w - 32, Math.max(l[0], Math.min(l[1], v)), { min: l[0], max: l[1], step: 10, key: 'hud' + key, onChange: (nv) => { if (nv !== v) act.nudge(key, nv - v); } });
                text(cv, say(q && q.value != null ? q.value : v), x + w, y + ny, 22, ink(), { font: 'bold', align: 'right' });
            } });
        });
        lane(cv, 'hudplace', x, top, w, foot - top - 6, parts);
        action(cv, x + w, foot + 8, 'Back to the middle', act.recentre, 'p96button|hudcentre', { right: true });
    }

    /* ---------- Readings ---------- */

    /**
     * The sets of 4 or 6 values the HUD's own layouts and the cluster's Six values show (valuesets.js). Left the sets, a
     * press shows one; right its values, a press takes one in or out.
     */
    function pageValues(cv, f, st, act) {
        const s = st.settings, k = cols(0.46), L = k.L, T0 = k.T0, B = k.B, lw = k.lw, top = T0 + 50;
        const sets = st.sets || VS.FIRST, at = st.setAt || 0, name = (id) => (VS.byId(id) || {}).label || '';
        const hud = st.setWhere === 'hud', used = hud ? X.hudOwn((q) => s[q]) : s.clusterLook === 'tiles';
        head(cv, L, T0, 'Sets', INFO.values);
        // whose set this page shows and changes
        const WH = [['hud', 'HUD'], ['cluster', 'Cluster']], sw = UI.fieldWidth(cv, WH);
        fit(cv, 'Show the set for', L, top + 36, 22, ink(SOFT), lw - sw - 20);
        UI.segmented(cv, L + lw, top + 28, WH, hud ? 'hud' : 'cluster', act.pickWhere, 'hudsetwhere');
        // the foot: what shows the set, and the way to put it on show while nothing does
        const note = !used ? (hud ? 'Shown on the HUD by Arc, Horizon and Frame.' : 'Shown on the cluster with Six values.') : hud ? 'On the HUD with your layout. A wheel key can step through the sets: By a held key, in Settings.' : 'On the cluster now. A wheel key can step through the sets: By a held key, in Settings.';
        const al = hud ? 'Show on the HUD' : 'Show on the cluster', aw = used ? 0 : tw(cv, al) + 44 + 20;
        const NF = linesOf(cv, note, 22, lw - aw), nh = Math.max(NF.lines.length * NF.pitch, used ? 0 : 44) + 12, fy = B - nh;
        fit(cv, note, L, fy + 26, 22, ink(SOFT), lw - aw);
        if (!used) action(cv, L + lw, fy, al, () => (hud ? act.set('hudLayout', 'arc') : act.set('clusterLook', 'tiles')), 'p96button|hudsetshow', { right: true });
        const ly = top + 62, parts = sets.map((q, i) => {
            const on = i === at, list = q.ids.map((id) => X.I18n.lit(name(id))).join(', '), F = linesOf(cv, list, 22, lw - 16), h = 44 + F.lines.length * F.pitch + 12;
            return { h: h, draw: (y) => {
                rule(cv, L, y, lw);
                if (on) cv.roundRect(L, y + 12, 4, h - 22, 2, UI.amb(1, true));
                fit(cv, q.name, L + 16, y + 36, 22, ink(), lw - 16, { font: 'bold' });
                fit(cv, list, L + 16, y + 36 + 30, 22, ink(SOFT), lw - 16);
                if (cv.target) cv.target(L, y + 2, lw, h - 4, () => act.pickSet(i), 'hudset|' + i, 10);
            } };
        });
        lane(cv, 'hudsets', L, ly, lw, fy - ly - 8, parts);

        const x = k.x1, w = k.rw, ids = st.draft || sets[at].ids, n = 2, gap = 28, cw = Math.floor((w - gap * (n - 1)) / n);
        head(cv, x, T0, sets[at].name);
        const say = !st.draft ? 'Four or six values, in the order you tap them.' : ids.length > 4 ? 'Five picked: one more, or one less.' : 'Pick at least four. The last full set stays on show.';
        const bl = 'As at the start', bwid = tw(cv, bl) + 44 + 20, SF = linesOf(cv, say, 22, w - bwid), sh = Math.max(SF.lines.length * SF.pitch, 44) + 12, sy = B - sh;
        if (st.draft) UI.stateSign(cv, 'warm', x + 12, sy + 18, 20);
        fit(cv, say, x + (st.draft ? 34 : 0), sy + 26, 22, st.draft ? UI.stateInk('warm') : ink(SOFT), w - bwid - (st.draft ? 34 : 0));
        action(cv, x + w, sy, bl, act.firstSet, 'p96button|hudsetfirst', { right: true });
        const vparts = [];
        for (let r = 0; r * n < VS.VALUES.length; r++) {
            const row = VS.VALUES.slice(r * n, r * n + n), h = 58;
            vparts.push({ h: h, draw: (y) => {
                rule(cv, x, y, w);
                row.forEach((v, i) => {
                    const cx = x + i * (cw + gap), q = ids.indexOf(v.id), on = q >= 0, full = !on && ids.length >= 6, my = y + h / 2;
                    // its place in the picture in a disc of the cabin's light; a ring where it is not picked
                    if (on) { cv.circle(cx + 17, my, 15, UI.amb(1, true)); cv.text(String(q + 1), cx + 17, my + 8, 22, UI.look.day ? [255, 255, 255, 255] : [0, 0, 0, 255], { font: 'bold', align: 'center', literal: true }); }
                    else cv.arc(cx + 17, my, 13, 15, 0, 360, ink(full ? 0.25 : 0.5));
                    fit(cv, v.label, cx + 46, my + 8, 22, on ? ink() : ink(full ? 0.6 : SOFT), cw - 50, { font: on ? 'bold' : 'label' });
                    if (cv.target && !full) cv.target(cx, y + 3, cw, h - 6, () => act.flipValue(v.id), 'hudval|' + v.id, 10);
                });
            } });
        }
        lane(cv, 'hudvals', x, top, w, sy - top - 8, vparts);
    }

    /* ---------- Setup ---------- */

    /**
     * The on and off switches the other Garage apps offer (T477): each app's name, its switches two to a row, all of
     * them under the finger. A press asks that app to change its own setting; nothing is sent to the car.
     */
    function pageSetup(cv, f, st, act) {
        const r = room(), L = r.L, T0 = r.T0, B = r.B, w = r.R - r.L, top = T0 + 50;
        head(cv, L, T0, 'Switches of the Garage apps', INFO.setup);
        const rows = X.switchRows(st.switches);
        if (!rows.length) {
            fit(cv, 'No Garage app offers a switch here yet. An app that does shows its on and off settings here once it has been opened since the car started.', L, top + 30, 22, ink(SOFT), Math.min(w, 900));
            return;
        }
        const gap = 56, cw = Math.floor((w - gap) / 2), parts = [PT.text(cv, L, w, 'A switch changes that app\'s own setting, as its Settings would. Nothing is sent to the car.')];
        let pend = [];
        const flush = () => {
            for (let i = 0; i < pend.length; i += 2) {
                const pair = pend.slice(i, i + 2), hs = pair.map((q) => { const F = linesOf(cv, q.label, 22, cw - 84); return Math.max(58, F.lines.length * F.pitch + 24); }), h = Math.max.apply(null, hs);
                parts.push({ h: h, draw: (y) => pair.forEach((q, j) => {
                    const cx = L + j * (cw + gap), id = q.app + '/' + q.key, asked = st.asked && Object.prototype.hasOwnProperty.call(st.asked, id), on = asked ? st.asked[id] : q.value;
                    const F = linesOf(cv, q.label, 22, cw - 84), my = y + h / 2;
                    rule(cv, cx, y, cw);
                    fit(cv, q.label, cx, my + 8 - (F.lines.length - 1) * F.pitch / 2, 22, asked ? ink(0.6) : ink(), cw - 84);
                    // a value the app did not publish is not known: shown as --, never as off (F268, T725)
                    if (on === null) { text(cv, '--', cx + cw, my + 8, 22, ink(SOFT), { align: 'right' }); return; }
                    UI.toggle(cv, cx + cw, my, on, (v) => act.flip(q.app, q.key, v), 'hudsw|' + id);
                }) });
            }
            pend = [];
        };
        rows.forEach((q) => { if (q.head) { flush(); parts.push(PT.head(cv, L, q.head)); } else pend.push(q); });
        flush();
        lane(cv, 'hudsw', L, top, w, B - top, parts);
    }

    return [pageHud, pagePosition, pageValues, pageSetup];
};
