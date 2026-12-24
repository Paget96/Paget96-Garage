// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Lights in the black look: the lit car is the page. It stands at the left, large, its cabin and its lamps in the
 * colours chosen; what is chosen for it stands beside it with no boxes: the region, the colour (a run of colours and a
 * run to white, each a slider that writes once when the finger lifts), the effect, how bright.
 *
 * Only the drawing is new. Every value, word and tap is the one the other themes' pages have (pages.js): the same
 * actions with the same arguments, so nothing here writes to the car in a way those pages do not.
 */
module.exports = function (X) {
    const UI = X.UI, C = UI.C, PF = X.PF, PR = X.PR, LK = X.LK, INFO = X.INFO, COLOURS = X.COLOURS;
    const { ink, SOFT, room, text, fit, linesOf, caps, level, PT, lane, chosen, heroCar, action } = UI.blackParts;
    const C3 = () => X.car3d();
    const tw = (cv, s, font) => Math.ceil(cv.textWidth(UI.litText(String(s)), 22, { font: font || 'label', literal: true }));
    /** A page colour of the other themes as a state of this one. */
    const lvOf = (c) => (c === C.red ? 'bad' : c === C.amber ? 'warm' : c === C.green ? 'ok' : null);
    const inkOf = (c, soft) => { const lv = lvOf(c); return lv ? UI.stateInk(lv) : ink(soft == null ? SOFT : soft); };
    const rule = (cv, x, y, w) => cv.fillRect(x, y, w, 1, ink(0.12));
    /** Words on as many lines as they take; returns the height. */
    function say(cv, s, x, y, w, c, font) {
        const F = linesOf(cv, s, 22, w, font);
        fit(cv, s, x, y, 22, c || ink(SOFT), w, { font: font || 'label' });
        return F.lines.length * F.pitch;
    }
    /** The columns of a page: the car at the left (cw wide), the rest from x1. */
    // Ambient gives the car a little less: three columns of controls stand beside it
    const AMB_PART = 0.38;
    function cols(part) {
        const r = room(), cw = Math.round((r.R - r.L) * (part || 0.42));
        return { T0: r.T0, B: r.B, L: r.L, R: r.R, cw: cw, x1: r.L + cw + 22 };
    }
    /** Stop all, in the words of a warning: on every page while anything of ours runs. Right edge at right. */
    function stopAll(cv, v, right, y, act) {
        const busy = (v.lamps && v.lamps.running) || (v.ambient && v.ambient.ours);
        return busy ? action(cv, right, y, 'Stop all', act.stopAll, 'lstopall', { right: true, level: 'bad' }) : 0;
    }
    /** The reason something is held back, under the page's name. Returns the height it took. */
    function gate(cv, v, what, x, y, w) {
        const g = X.gateLine(v, what);
        return g ? say(cv, g[0], x, y, w, inkOf(g[1])) : 0;
    }

    /* ---------- the colour: a run of colours and a run to white ---------- */

    const tone = (h, white) => X.hsv(h).map((c) => Math.round(c + (255 - c) * white));
    /** A colour as a dot. By day a pale one gets a fine rim, or white would be lost on the light page. */
    function dot(cv, cx, cy, r, rgb, a) {
        cv.circle(cx, cy, r, rgb.slice(0, 3).concat([a == null ? 255 : a]));
        if (UI.look.day && Math.min(rgb[0], rgb[1], rgb[2]) > 170) cv.arc(cx, cy, r - 1.2, r, 0, 360, ink(0.45));
    }
    /** The ink of what is on now (a mode, a unit being read): the ambient colour's readable shade, plain ink under a red ambient, where red would read as a fault. */
    const NOW = () => (UI.ambRed() ? ink() : UI.ambPale());
    function hueOf(rgb) {
        const mx = Math.max(rgb[0], rgb[1], rgb[2]), mn = Math.min(rgb[0], rgb[1], rgb[2]), d = mx - mn;
        if (d < 10) return null;
        const h = mx === rgb[0] ? ((rgb[1] - rgb[2]) / d) % 6 : mx === rgb[1] ? (rgb[2] - rgb[0]) / d + 2 : (rgb[0] - rgb[1]) / d + 4;
        return (h * 60 + 360) % 360;
    }
    const whiteOf = (rgb) => { const mx = Math.max(1, rgb[0], rgb[1], rgb[2]); return Math.min(rgb[0], rgb[1], rgb[2]) / mx; };
    // the colour under the finger while a slider is held: the car on the page shows it, the car itself gets it on release
    const PICK = { hue: 220, seen: null };
    function hueTrack(cv, x, cy, w) {
        const n = 48, sw = w / n;
        cv.roundRect(x - 3, cy - 4, 8, 8, 4, X.hsv(0).concat([255])); cv.roundRect(x + w - 5, cy - 4, 8, 8, 4, X.hsv(359).concat([255]));
        for (let i = 0; i < n; i++) cv.fillRect(x + i * sw, cy - 4, sw + 0.6, 8, X.hsv((i + 0.5) * 360 / n).concat([255]));
    }
    const whiteTrack = (h) => (cv, x, cy, w) => {
        const n = 24, sw = w / n;
        cv.roundRect(x - 3, cy - 4, 8, 8, 4, tone(h, 0).concat([255])); cv.roundRect(x + w - 5, cy - 4, 8, 8, 4, [255, 255, 255, 255]);
        for (let i = 0; i < n; i++) cv.fillRect(x + i * sw, cy - 4, sw + 0.6, 8, tone(h, (i + 0.5) / n).concat([255]));
    };

    /* ---------- Ambient ---------- */

    const VIEW = { cabin: false, show: 0, out: 0, outAuto: null };
    const HAS = (set) => !!(C3().hasSet && C3().hasSet(set));
    /** Where a finger turns the cabin (main.js asks): only while the cabin from above is shown. */
    function viewBox(tab) {
        const k = cols(AMB_PART);
        if (!VIEW.cabin || !HAS('cabin')) return { x: 0, y: 0, w: 0, h: 0 };
        return { x: k.L, y: k.T0 + 84, w: k.cw, h: k.B - k.T0 - 140 };
    }
    const GROUPS_OF = { dash: ['dash'], frontDoors: ['frontDoors'], rearDoors: ['rearDoors'], pockets: ['pockets'], handles: ['handles'], console: ['console'], seats: ['seatBacks'], pillars: ['bPillars'], roof: ['roof'] };

    function ambient(cv, v, st, t, act) {
        const k = cols(AMB_PART), T0 = k.T0, B = k.B, L = k.L, R = k.R, cw = k.cw, x1 = k.x1;
        const A = X.ambientState(v, t), s = A.s, up = A.up, shown = A.shown, rc = A.rc, rf = A.rf, roofReal = A.roofReal, am = v.ambient || {};
        const reg = v.region || 'all', lit = Object.assign({}, A.lit);
        // the colour under a held slider, on the region it will go to
        if (PICK.seen && !v.night) {
            const gs = reg === 'all' ? Object.keys(GROUPS_OF).filter((g) => g !== 'roof') : X.membersOf(reg, shown);
            gs.forEach((g) => (GROUPS_OF[g] || []).forEach((n) => { lit[n] = PICK.seen.concat([Math.min(1.6, ((rc[g] || up).bright || 70) / 60)]); }));
        }
        // the car, standing in the cabin's own light; or the cabin from above, turned by a finger, where a single strip is picked
        const first = lit.dash || lit.frontDoors || lit[Object.keys(lit)[0]];
        if (VIEW.cabin && HAS('cabin')) {
            const slant = HAS('cab45'), f = X.cabinFrame(slant, slant ? X.cabinView(v.view) : null, slant ? null : X.cabinSpin(v.view));
            C3().drawCar(cv, f.box, f.view, Object.assign({ lit: lit }, f.opts));
            if (C3().cabinPoint && !v.night) X.stripMarks(cv, f, shown, rc);
        } else {
            // (seen from outside through the glass the cabin's lines are thin: lit stronger, so the colour reads at a glance)
            const strong = {};
            Object.keys(lit).forEach((g) => { strong[g] = lit[g].slice(0, 3).concat([lit[g][3] * 3]); });
            heroCar(cv, L + cw / 2, T0 + (B - T0) * 0.52, cw * 0.98, 'front', { lit: strong, floor: first ? first.slice(0, 3) : null });
        }
        caps(cv, L, T0 + 22, 'Ambient light', INFO.ambient);
        let ty = T0 + 56;
        const carSet = v.carAmbient != null ? 'In the car now: ' + v.carAmbient : null;
        const found = am.blind ? 'Lights not listed by the car: one colour for the whole cabin' : am.n ? am.n + (am.n === 1 ? ' light found' : ' lights found') : null;
        (v.night ? ['Night: the ambient light is off'] : [carSet, found]).forEach((f) => { if (f) ty += say(cv, f, L, ty, cw - 20, v.night ? ink() : ink(SOFT)); });
        // the foot of the car's column: what holds it back, then what can be done about it
        const g = X.gateLine(v, 'ambient');
        if (g) { const F = linesOf(cv, g[0], 22, cw - 20); say(cv, g[0], L, B - 62 - (F.lines.length - 1) * F.pitch, cw - 20, inkOf(g[1])); }
        let ax = L;
        const again = v.armed && (am.state === 'none' || am.hung) && !am.looking && !am.comfort, tryBmw = v.armed && am.blind && !am.comfort && !(v.bmw && (v.bmw.on || v.bmw.open));
        if (again) ax += action(cv, ax, B - 44, 'Look again', act.lookAgain, 'p96button|llook') + 12;
        if (tryBmw) ax += action(cv, ax, B - 44, 'Try BMW colours', () => act.bmwOpen(true), 'p96button|lbmwtry') + 12;
        const sw = stopAll(cv, v, L + cw - 16, B - 44, act);
        if (HAS('cabin') && !again && !tryBmw) action(cv, ax, B - 44, VIEW.cabin ? 'The whole car' : 'Cabin from above', () => { VIEW.cabin = !VIEW.cabin; }, 'lcabview', { loud: false });
        // beside the car: a panel opened from the list, else the regions and the colour
        const px = x1, pw = R - x1;
        if (v.bmw && v.bmw.open) return bmw(cv, v, px, pw, k, act);
        if (rf && rf.open) return roof(cv, v, px, pw, k, act);
        if (v.modesOpen) return modes(cv, v, px, pw, k, act);
        if (v.looks && v.looks.open) return looks(cv, v, px, pw, k, act);
        // three columns beside the car, all in sight without a scroll on a plain colour: where, the colour, and the rest
        const listed = !!(am.lights && am.lights.length), rwid = Math.round(pw * 0.25), mw = Math.round(pw * 0.3), x2 = x1 + rwid + 26, w2 = R - mw - 30 - x2, mx = R - mw;
        const regs = X.withStrips(X.regionsOf(shown).filter((q) => q[0] !== 'roof' || roofReal || !rf), v.strips, rc, shown).concat(rf ? [['roofmenu', roofReal ? 'Roof console' : rf.ours && !rf.on ? 'Roof: off' : 'Roof']] : []);
        const rparts = regs.map((q) => {
            const menu = q[0] === 'roofmenu', shows = menu && rf.on && rf.slot && rf.colours ? rf.colours[rf.slot - 1] : null;
            const own = menu ? (shows ? { rgb: shows } : null) : X.chipOwn(q[0], rc, shown), on = q[0] === reg;
            const F = linesOf(cv, q[1], 22, rwid - 30, on ? 'bold' : 'label'), h = Math.max(44, F.lines.length * F.pitch + 16);
            return { h: h, draw: (y) => {
                if (on) chosen(cv, x1, y, h);
                if (own) dot(cv, x1 + 12, y + h / 2, 6, own.rgb); else cv.arc(x1 + 12, y + h / 2, 4.5, 6, 0, 360, ink(0.3));
                fit(cv, q[1], x1 + 30, y + h / 2 + 8 - (F.lines.length - 1) * F.pitch / 2, 22, on ? ink() : ink(SOFT), rwid - 30, { font: on ? 'bold' : 'label' });
                if (cv.target) cv.target(x1 - 6, y, rwid + 6, h, () => (menu ? act.roofOpen(true) : act.region(q[0])), 'lreg|' + q[0], 12);
            } };
        });
        if (!listed) rparts.push(PT.gap(8), PT.text(cv, x1, rwid, 'BMW\'s set of regions until the car lists its own', ink(0.6)));
        lane(cv, 'lreglane', x1, T0 + 2, rwid, B - T0 - 2, rparts);

        // the colour of the region picked
        const fadeCs = s.kind === 'fade' && !s.own && reg === 'all' && Array.isArray(s.colours) && s.colours.length >= 2 ? s.colours : null;
        const fsel = fadeCs ? Math.max(0, Math.min(fadeCs.length - 1, v.fadeSel || 0)) : 0;
        const regOwn = reg === 'all' ? null : X.chipOwn(reg, rc, shown);
        const cur = fadeCs ? fadeCs[fsel] : ((regOwn || (reg === 'all' ? up : null)) || {}).rgb;
        const named = cur ? COLOURS.filter((c) => X.same(c[1], cur))[0] : null;
        const h0 = cur ? hueOf(cur) : null;
        if (h0 != null) PICK.hue = Math.round(h0 / 5) * 5 % 360;
        const hueNow = PICK.hue, whiteNow = cur ? Math.round(whiteOf(cur) * 20) * 5 : 0;
        const write = (h, wt) => { PICK.hue = h; PICK.seen = null; act.customPick(tone(h, wt / 100)); };
        let held = null;
        const one = w2 / COLOURS.length * (cv.__zk > 0 ? cv.__zk : 1) >= 48, DOT = one ? { per: COLOURS.length, rows: 1, pitch: 54 } : { per: Math.ceil(COLOURS.length / 2), rows: 2, pitch: 48 };
        // two rows of colours take 40 more: the rows under them stand a little closer, so that a fade's speed and the brightness stay in sight
        const TIGHT = DOT.rows > 1 ? 4 : 0;
        const parts = [
            { h: 36 - TIGHT, draw: (y) => {
                caps(cv, x2, y + 24, 'Colour');
                const nm = s.own && reg === 'all' ? 'Car\'s own' : named ? X.colourName(named[0]) : cur ? 'Custom' : null;
                if (nm) text(cv, nm, x2 + w2, y + 26, 22, ink(), { align: 'right' });
            } },
            // the colours: in one row where each then has 48 px of the screen to press, else in two (owner's rule: 76 px
            // where there is room, never under 48; eight in one row of this column had 43)
            { h: DOT.rows * DOT.pitch + (DOT.rows > 1 ? 2 : 4), draw: (y) => {
                const dw = w2 / DOT.per, rr = Math.min(DOT.rows > 1 ? 17 : 19, dw / 2 - 7);
                COLOURS.forEach((c, i) => {
                    const cx = x2 + dw * (i % DOT.per + 0.5), cy = y + (DOT.rows > 1 ? 25 : 29) + Math.floor(i / DOT.per) * DOT.pitch, sel = !s.own && !!cur && X.same(cur, c[1]);
                    dot(cv, cx, cy, rr, c[1]);
                    if (sel) cv.arc(cx, cy, rr + 4, rr + 6.5, 0, 360, ink());
                    if (cv.target) cv.target(cx - dw / 2, cy - DOT.pitch / 2, dw, DOT.pitch, () => act.colour(c[1]), 'lcol|' + i, 12);
                });
            } },
            { h: 54 - 2 * TIGHT, draw: (y) => { y -= TIGHT;
                const q = UI.slide(cv, x2 + 18, y + 27, w2 - 36, hueNow, { min: 0, max: 355, step: 5, key: 'lhue', track: hueTrack, knob: (h) => tone(h, whiteNow / 100).concat([255]), onChange: (h) => write(h, whiteNow) });
                if (q.value !== hueNow) held = tone(q.value, whiteNow / 100);
            } },
            { h: 54 - 2 * TIGHT, draw: (y) => { y -= TIGHT;
                const q = UI.slide(cv, x2 + 18, y + 27, w2 - 36, whiteNow, { min: 0, max: 100, step: 5, key: 'lwhite', track: whiteTrack(hueNow), knob: (wv) => tone(hueNow, wv / 100).concat([255]), onChange: (wv) => write(hueNow, wv) });
                if (q.value !== whiteNow) held = tone(hueNow, q.value / 100);
            } },
        ];
        // the effect: its names side by side where they fit, else the one chosen, which opens the list
        const effects = v.power ? X.EFFECTS : X.EFFECTS.filter((e) => e[0] !== 'power'), kind = s.kind || 'solid';
        parts.push({ h: 54 - TIGHT, draw: (y) => { y -= TIGHT / 2;
            const lw = tw(cv, 'Effect'), fw = UI.fieldWidth(cv, effects);
            text(cv, 'Effect', x2, y + 34, 22, ink(SOFT));
            if (fw <= w2 - lw - 16) UI.segmented(cv, x2 + w2, y + 27, effects, kind, act.effect, 'leffect');
            else {
                const nm = (effects.filter((e) => e[0] === kind)[0] || effects[0])[1], fwid = Math.min(w2 - lw - 16, tw(cv, nm) + 62);
                UI.chooseField(cv, x2 + w2 - fwid, y + 5, nm, () => UI.choose('Effect', effects, kind, act.effect), 'p96seg|leffect', fwid);
            }
        } });
        if (fadeCs) {
            parts.push({ h: 32 - TIGHT, draw: (y) => { y -= TIGHT; text(cv, 'Fade through', x2, y + 27, 22, ink(SOFT)); } });
            parts.push({ h: 50, draw: (y) => {
                const n = Math.min(LK.FADE_MAX, fadeCs.length + 1), rr = 15, step = Math.max(40, Math.min(52, w2 / n));
                for (let i = 0; i < n; i++) {
                    const cx = x2 + step * (i + 0.5), cy = y + 24;
                    if (i < fadeCs.length) {
                        dot(cv, cx, cy, rr, fadeCs[i]);
                        if (i === fsel) cv.arc(cx, cy, rr + 3.5, rr + 6, 0, 360, ink());
                    } else {
                        cv.arc(cx, cy, rr - 1.5, rr, 0, 360, ink(SOFT));
                        cv.fillRect(cx - 7, cy - 1, 14, 2, ink(SOFT)); cv.fillRect(cx - 1, cy - 7, 2, 14, ink(SOFT));
                    }
                    if (cv.target) cv.target(cx - step / 2, y, step, 48, () => act.fadeSlot(i), 'lfade|' + i, rr);
                }
            } });
            parts.push({ h: 54 - TIGHT, draw: (y) => { y -= TIGHT / 2;
                const lw = tw(cv, 'Speed'), sp = s.speed || 2;
                text(cv, 'Speed', x2, y + 34, 22, ink(SOFT));
                if (UI.fieldWidth(cv, X.SPEEDS) <= w2 - lw - 16) UI.segmented(cv, x2 + w2, y + 27, X.SPEEDS, sp, act.fadeSpeed, 'lspeed');
                else {
                    const nm = (X.SPEEDS.filter((e) => e[0] === sp)[0] || X.SPEEDS[0])[1], fwid = Math.min(w2 - lw - 16, tw(cv, nm) + 62);
                    UI.chooseField(cv, x2 + w2 - fwid, y + 5, nm, () => UI.choose('Speed', X.SPEEDS, sp, act.fadeSpeed), 'p96seg|lspeed|', fwid);
                }
            } });
        }
        const bNow = (regOwn || up).bright;
        parts.push({ h: 34 - TIGHT, draw: (y) => { y -= TIGHT; text(cv, 'Brightness', x2, y + 28, 22, ink(SOFT)); text(cv, (PICK.bright != null ? PICK.bright : bNow) + ' %', x2 + w2, y + 28, 22, ink(), { align: 'right', font: 'bold' }); } });
        parts.push({ h: 48, draw: (y) => {
            const q = UI.slide(cv, x2 + 18, y + 22, w2 - 36, bNow, { min: 10, max: 100, step: 10, key: 'lbright', onChange: (nv) => act.bright(nv - bNow) });
            PICK.bright = q.value !== bNow ? q.value : null;
        } });
        if (reg !== 'all' && X.membersOf(reg, shown).some((g2) => rc[g2])) parts.push({ h: 52, draw: (y) => { action(cv, x2, y + 2, 'Same as All', () => act.regionReset(reg), 'p96button|lregreset'); } });
        const more = [];
        const row = (o) => { const h = UI.openRowH(cv, mw, o, 54); more.push({ h: h, draw: (y) => UI.openRow(cv, mx, y, mw, h, o) }); };
        const onOff = (on) => ({ word: on ? 'On' : 'Off', wordLevel: on ? 'ok' : 'dim' });
        if (act.looksOpen) row({ title: 'Saved looks', onPress: () => act.looksOpen(true), key: 'p96button|llooks' });
        row(Object.assign({ title: 'By drive mode', onPress: () => act.modesOpen(true), key: 'p96button|lmodes' }, onOff(!!(v.modes && v.modes.on))));
        if (act.bmwOpen) row({ title: 'BMW colours', onPress: () => act.bmwOpen(true), key: 'p96button|lbmw' });
        row({ title: 'The car\'s own colour', sign: s.own ? 'ok' : null, onPress: act.carOwn, cue: false, key: 'p96button|lown' });
        if (act.night && (v.nightMay || v.night)) row(Object.assign({ title: 'Night', onPress: act.night, cue: false, key: 'p96button|lnight' }, onOff(!!v.night)));
        // Open door red on this page too, not only in Settings (owner 2026-12-11); greyed, no switch, on a car that warns by itself
        const dOn = ((st && st.settings && st.settings.doorRed) || 'car') === 'on';
        const dWord = v.doorNative ? 'The car\'s own' : null, room2 = mw - (dWord ? 0 : 86);
        const DF = linesOf(cv, 'Open door red', 24, room2), DW = dWord ? linesOf(cv, dWord, 22, mw) : null, dh = Math.max(54, DF.lines.length * DF.pitch + (DW ? DW.lines.length * DW.pitch : 0) + 22);
        more.push({ h: dh, draw: (y) => {
            fit(cv, 'Open door red', mx, y + 35, 24, dWord ? ink(0.6) : ink(), room2);
            if (dWord) fit(cv, dWord, mx, y + 35 + DF.lines.length * DF.pitch, 22, ink(0.6), mw);
            else UI.toggle(cv, mx + mw, y + 27, dOn, (on) => act.set('doorRed', on ? 'on' : 'car'), 'ldoorred');
        } });
        lane(cv, 'lmorelane', mx, T0 + 2, mw, B - T0 - 2, more);
        lane(cv, 'lctllane', x2, T0 + 2, w2, B - T0 - 2, parts);
        PICK.seen = held;
        if (held && UI.motion) UI.motion();
        return sw;
    }

    /* ---------- the panels beside the car: Saved looks, By drive mode, BMW colours, Roof ---------- */

    /** A switch with its words, as a lane part. */
    const switchPart = (cv, x, w, words, on, fn, key) => {
        const F = linesOf(cv, words, 24, w - 90), h = Math.max(54, F.lines.length * F.pitch + 22);
        return { h: h, draw: (y) => { fit(cv, words, x, y + 35, 24, ink(), w - 90); UI.toggle(cv, x + w, y + 27, on, fn, key); } };
    };

    function looks(cv, v, x, w, k, act) {
        const L8 = v.looks || {}, list = L8.list || [], sel = L8.sel, T0 = k.T0, B = k.B, cwid = (w - 28) / 2;
        caps(cv, x, T0 + 22, 'Saved looks', INFO.looks);
        // all eight places in sight at once: the state line first, each place one line (name, its effect, its colours)
        const onNow = (L8.on || []).indexOf(true);
        const line = L8.note ? [L8.note, C.amber] : onNow >= 0 && list[onNow] ? ['On now: ' + list[onNow].name + '. Up to 8 looks; pick one to save over it, rename or delete it.', C.green]
            : ['Up to 8 looks. Save the cabin puts what it shows now into the place picked, else the first empty one.', C.dim];
        const parts = [PT.text(cv, x, w, line[0], inkOf(line[1])), PT.gap(4)], RH = 52;
        const cell = (i, cx, y) => {
            const lk = list[i], on = !!(L8.on && L8.on[i]);
            if (sel === i) chosen(cv, cx + 6, y, RH - 2);
            if (!lk) text(cv, 'Empty', cx + 8, y + 34, 22, ink(0.5));
            else {
                const cs = LK.colours(lk);
                if (on) UI.stateSign(cv, 'ok', cx + 18, y + 27, 20);
                const eff = lk.scene.own ? 'Car\'s own' : (X.EFFECTS.filter((e) => e[0] === lk.scene.kind)[0] || [null, lk.scene.kind === 'fade' ? 'Fade' : ''])[1];
                const show = eff && (lk.scene.own || lk.scene.kind !== 'solid'), ew = show ? tw(cv, eff) + 12 : 0;
                const nx = cx + (on ? 36 : 8), room2 = cwid - (on ? 36 : 8) - cs.length * 24 - 14 - ew, nw2 = Math.min(room2, tw(cv, String(lk.name), 'bold'));
                fit(cv, String(lk.name), nx, y + 34, 22, ink(), room2, { font: 'bold' });
                if (show) text(cv, eff, nx + nw2 + 12, y + 34, 22, ink(0.6));
                cs.forEach((c, q) => dot(cv, cx + cwid - 12 - (cs.length - 1 - q) * 24, y + 27, 9, c));
            }
            rule(cv, cx, y + RH - 1, cwid);
            if (cv.target) cv.target(cx - 2, y, cwid + 4, RH, () => act.looksPick(i), 'llook|' + i, 12);
        };
        for (let r = 0; r < 4; r++) parts.push({ h: RH, draw: (y) => { cell(r * 2, x, y); cell(r * 2 + 1, x + cwid + 28, y); } });
        lane(cv, 'llookslane', x, T0 + 34, w, B - 54 - (T0 + 34), parts);
        const by = B - 44, filled = sel != null && !!list[sel];
        action(cv, x, by, 'Done', () => act.looksOpen(false), 'p96button|llooksdone', { loud: false });
        let br = x + w;
        br -= action(cv, br, by, filled ? 'Save over it' : 'Save the cabin', act.looksSave, 'p96button|llookssave', { right: true }) + 10;
        br -= action(cv, br, by, 'Rename', act.looksRename, 'p96button|llooksname', { right: true, loud: false, off: !filled }) + 10;
        action(cv, br, by, 'Delete', act.looksDelete, 'p96button|llooksdel', { right: true, loud: false, off: !filled });
    }

    function modes(cv, v, x, w, k, act) {
        const m = v.modes || X.MODE_COLOURS, rows = X.modeRows(m), T0 = k.T0, B = k.B;
        caps(cv, x, T0 + 22, 'Colour by drive mode', INFO.modes);
        // the switch on the heading's line (the heading says what it switches), so every mode is in sight without a scroll
        UI.toggle(cv, x + w, T0 + 14, !!m.on, act.modes, 'lmodeson');
        const parts = [];
        // what the car says, so a car that names its modes otherwise can be told from one that says nothing
        if (!v.mode) parts.push(PT.text(cv, x, w, v.modeRaw == null ? 'The car has not said its drive mode yet' : 'A drive mode Lights does not know: ' + String(v.modeRaw).slice(0, 30), UI.stateInk('warm')));
        else if (v.modeLast) {
            const ml = v.modeLast, err = (v.ambient && v.ambient.error) || v.modeLink, name = (X.MODE_ROWS.filter((r) => r[0] === ml.m)[0] || [ml.m, ml.m])[1];
            parts.push(PT.text(cv, x, w, 'Last change, ' + name + ': ' + ml.what + (err ? '. The lights: ' + X.plainErr(err) : ''), err ? UI.stateInk('warm') : ink(0.6)));
        }
        const list = (v.looks && v.looks.list) || [], lookW = act.modeLook && list.some(Boolean) ? 190 : 0, nw = Math.min(230, Math.round(w * 0.3));
        // as tall as the room allows, never under 50: five modes still stand in sight together
        const RH = Math.max(50, Math.min(66, Math.floor((B - 54 - (T0 + 42) - 62) / Math.max(1, rows.length))));
        rows.forEach((r) => {
            parts.push({ h: RH, draw: (y) => {
                const own = !!m[r[0]], rgb = X.modeRgb(m, r[0]), now = v.mode === r[0], li = lookW ? LK.lookOf(m, r[0], list) : -1, under = now ? 'now' : own ? null : 'Same as Sport';
                const dw = (w - nw - (lookW ? lookW + 12 : 0)) / COLOURS.length, rr = Math.min(15, dw / 2 - 5), cy = y + RH / 2;
                fit(cv, r[1], x, y + RH / 2 + (under ? -4 : 8), 22, now ? NOW() : ink(), nw - 10, { font: 'bold' });
                if (under) fit(cv, under, x, y + RH / 2 + 19, 22, now ? NOW() : ink(0.6), nw - 10);
                COLOURS.forEach((c, j) => {
                    const cx = x + nw + dw * (j + 0.5), on = li < 0 && X.same(rgb, c[1]);
                    dot(cv, cx, cy, rr, c[1], m.on && li < 0 ? 255 : 120);
                    if (on) cv.arc(cx, cy, rr + 4, rr + 6.5, 0, 360, own ? ink() : ink(0.5));
                    if (cv.target) cv.target(cx - dw / 2, y + 1, dw, RH - 2, () => act.modeColour(r[0], c[1]), 'lmode|' + r[0] + '|' + j, 12);
                });
                if (lookW) {
                    const lx = x + w - lookW, word = li >= 0 ? String(list[li].name) : UI.litText('Look');
                    UI.ctlFace(cv, lx, y + RH / 2 - 20, lookW, 40, 'field');
                    fit(cv, word, lx + 12, y + RH / 2 + 8, 22, li >= 0 ? ink() : ink(SOFT), lookW - 24);
                    if (cv.target) cv.target(lx, y + 1, lookW, RH - 2, () => act.modeLook(r[0]), 'lmodelook|' + r[0], 12);
                }
                rule(cv, x, y + RH - 1, w);
            } });
        });
        lane(cv, 'lmodeslane', x, T0 + 42, w, B - 54 - (T0 + 42), parts);   // (8 lower: the switch's press area ends above the first row's)
        const dw2 = action(cv, x, B - 44, 'Done', () => act.modesOpen(false), 'p96button|lmodesdone', { loud: false });
        // the cross fade beside Done, always in sight
        if (act.modesCross) {
            const words = 'Fade into the new colour (1.5 s)', room2 = w - dw2 - 24 - 86, ww = Math.min(room2, tw(cv, words));
            fit(cv, words, x + w - 86 - ww, B - 14, 22, ink(SOFT), room2);
            UI.toggle(cv, x + w, B - 22, m.cross !== false, act.modesCross, 'lmodescross');
        }
    }

    /** The twelve places of the car's own menu as open numerals, two rows of six; o: { slot, colours, dot, pick, key, off }. */
    function slotParts(cv, x, w, o) {
        const gw = w / 6, out = [];
        for (let r = 0; r < 2; r++) out.push({ h: 62, draw: (y) => {
            for (let i = 0; i < 6; i++) {
                const n = r * 6 + i + 1, cx = x + gw * (i + 0.5), on = o.slot === n, c = o.colours && o.colours[n - 1];
                cv.text(String(n), cx - (c ? 14 : 0), y + 42, 30, on ? ink() : ink(SOFT), { font: on ? 'bold' : 'light', align: 'center', literal: true });
                if (c) o.dot(cv, cx + 18, y + 31, c);
                if (on) cv.roundRect(cx - 24, y + 53, 48, 3, 1.5, UI.amb(1));
                if (cv.target && !o.off) cv.target(cx - gw / 2 + 2, y + 2, gw - 4, 58, () => o.pick(n), o.key + n, 12);
            }
        } });
        return out;
    }

    function bmw(cv, v, x, w, k, act) {
        const b = v.bmw || {}, T0 = k.T0, B = k.B;
        caps(cv, x, T0 + 22, 'BMW colours', INFO.bmw);
        const line = b.note ? ['Not sent: ' + b.note, C.amber] : b.error ? ['The car did not take it: ' + b.error, C.amber] : b.busy ? ['Sending to the car...', C.dim]
            : b.slot ? ['In the car now: colour ' + b.slot + ' of its menu', C.green] : ['The car has not said its colour yet', C.dim];
        const parts = [switchPart(cv, x, w, 'BMW colours only', !!b.on, act.bmwOnly, 'lbmwon')]
            .concat(slotParts(cv, x, w, { slot: b.slot, colours: b.colours, dot: X.menuDot, pick: act.bmwSlot, key: 'lslot|' }),
                [PT.gap(6), PT.text(cv, x, w, line[0], inkOf(line[1])),
                    PT.text(cv, x, w, 'Lights writes no colour of its own. Tap one of the car\'s own colours and the car does the rest, its white entry light and reading light too.', ink(SOFT)),
                    PT.text(cv, x, w, 'Which colour each number is depends on your car, as in its own Ambient light menu.', ink(0.6))]);
        lane(cv, 'lbmwlane', x, T0 + 34, w, B - 54 - (T0 + 34), parts);
        if (!b.on) action(cv, x, B - 44, 'Done', () => act.bmwOpen(false), 'p96button|lbmwdone', { loud: false });
        else action(cv, x, B - 44, 'Back to all colours', act.bmwLeave, 'p96button|lbmwleave');
        if (b.before && b.before !== b.slot) action(cv, x + w, B - 44, 'Back to colour ' + b.before, act.bmwBack, 'p96button|lbmwback', { right: true, loud: false });
    }

    function roof(cv, v, x, w, k, act) {
        const r = v.roof, T0 = k.T0, B = k.B, ln = r.learning;
        caps(cv, x, T0 + 22, 'Roof', INFO.roof);
        const line = ln ? ['Reading colour ' + Math.max(1, ln.n) + ' of 12', null] : r.note ? [r.note.charAt(0).toUpperCase() + r.note.slice(1), C.amber] : r.busy ? ['Sending to the car...', C.dim]
            : r.waits ? ['You chose colour ' + r.slot + ' in the car\'s menu: it stays until the next cabin colour', C.dim]
                : r.slot ? ['In the car now: colour ' + r.slot + ' of its menu', C.green] : ['The car has not said its colour yet', C.dim];
        const dot = (c2, cx, cy, c) => { c2.circle(cx, cy, 10, UI.withAlpha([0, 0, 0], 0.45)); c2.circle(cx, cy, 8, X.vivid(c)); };
        const parts = [switchPart(cv, x, w, 'Roof follows the cabin\'s colour', !!r.on, act.roofOn, 'lroofon')]
            .concat(slotParts(cv, x, w, { slot: r.slot, colours: r.colours, dot: dot, pick: act.roofPick, key: 'lroof|', off: !!ln }),
                [PT.gap(6), PT.text(cv, x, w, line[0], line[1] ? inkOf(line[1]) : ink()),
                    PT.text(cv, x, w, 'The car colours the lights by the reading lights itself, in one of twelve colours. Lights picks the nearest one.', ink(SOFT)),
                    PT.text(cv, x, w, r.learned ? 'A number that looks better for the colour on now: tap it, Lights remembers it.' : 'Learn the colours first, or put a colour on the cabin and tap the number that suits it.', ink(0.6))]);
        lane(cv, 'lrooflane', x, T0 + 34, w, B - 54 - (T0 + 34), parts);
        if (!ln) action(cv, x, B - 44, 'Done', () => act.roofOpen(false), 'p96button|lroofdone', { loud: false });
        action(cv, x + w, B - 44, ln ? 'Stop' : r.learned ? 'Learn again' : 'Learn the colours', act.roofLearn, 'p96button|lrooflearn', { right: true });
    }

    /* ---------- Shows ---------- */

    // the car goes round by its large pictures: a tap takes the next one
    const ROUND = ['front', 'side', 'rearL', 'rearR', 'frontR'], REAR = { brake: 1, reverse: 1, rearFog: 1 };
    const turnWord = (cv, right, y, fn) => action(cv, right, y, 'Turn the car', fn, 'lcarturn', { right: true, loud: false });

    function shows(cv, v, st, t, act) {
        const list = v.presets || PF.READY, p = list[v.preset || 0] || list[0] || PF.READY[0];
        if (v.edit && p && !p.ready) return editor(cv, v, p, act);
        const k = cols(), T0 = k.T0, B = k.B, L = k.L, R = k.R, cw = k.cw, x = k.x1, w = R - x;
        // this moment of the show: flashing, each beat's lamps full on; smooth, each beat fading into the next
        const smooth = v.smoothOf ? v.smoothOf(p) : false, bf = v.beatF != null ? v.beatF : v.beat || 0, now = PF.at(p, bf, smooth), on = {};
        Object.keys(now.lamps).forEach((fn) => { on[fn] = (X.LAMP_COL[fn] || [255, 255, 240]).concat([now.lamps[fn]]); });
        // (no show playing: the cabin as it is now, not the first beat's colour)
        const rests = !!v.armed && !v.playing && v.paused == null && !(v.lamps && v.lamps.running);
        const amb = rests ? null : now.amb, ambB = Math.round(100 * now.ambLevel);
        const al = rests ? X.cabinLit(v, t) : {};
        if (rests) { /* as it is */ } else if (p.kind === 'flow') {
            const fw = PF.flowW(bf), rgb = (v.ambient && v.ambient.scene && v.ambient.scene.upper && v.ambient.scene.upper.rgb) || [120, 200, 255];
            Object.keys(X.GROUP_REGION).forEach((g) => { const b = X.CVW.flowAt(0.28 + 0.44 * X.REGION_Y[X.GROUP_REGION[g]], fw); if (b > 0.04) al[g] = rgb.concat([Math.min(2.4, b * 2.6)]); });
        } else if (amb && ambB >= 5) Object.keys(X.GROUP_REGION).forEach((g) => { al[g] = amb.concat([Math.min(1.6, ambB / 60)]); });
        // the end of the car the show's lamps are on, until a tap turns it
        const used = {};
        (p.beats || []).forEach((b) => (b || []).forEach((fn) => { used[fn] = 1; }));
        const fns = Object.keys(used), rearOnly = fns.length > 0 && fns.every((fn) => REAR[fn]);
        const view = ROUND[((rearOnly ? 2 : 0) + VIEW.show) % ROUND.length];
        heroCar(cv, L + cw / 2, T0 + (B - T0) * 0.5, cw * 0.98, view, { lamps: on, lit: al, pools: true });
        if (cv.target) cv.target(L + 30, T0 + 96, cw - 60, B - T0 - 220, () => { VIEW.show++; }, 'lcarturn|car', 30);
        turnWord(cv, L + cw - 16, T0 - 6, () => { VIEW.show++; });
        caps(cv, L, T0 + 22, p.name, p.kind === 'flash' ? INFO.flash : INFO.party);
        gate(cv, v, 'sequence', L, T0 + 56, cw - 20);
        // the beats under the car: the one playing now lit
        const bw = (cw - 20) / PF.BEATS;
        for (let i = 0; i < PF.BEATS; i++) cv.roundRect(L + i * bw + 2, B - 62, bw - 4, 6, 3, i === (v.beat || 0) ? UI.amb(1) : p.beats[i].length || PF.ambAt(p, i) ? UI.withAlpha(UI.amb(1), 0.4) : ink(0.14));
        // one action row under the car: Play first, then Stop or the editing; Stop all and Read coding at its right end
        const only = !!(v.lamps && v.lamps.flashOnly), unknown = !!(v.lamps && v.lamps.unknown), mine = v.group === 'Yours';
        const running = v.lamps && (v.lamps.running === 'sequence' || v.lamps.running === 'strobe'), paused = v.paused != null, going = running || (v.playing && !v.armed);
        let ax = L;
        if (!unknown) ax += action(cv, ax, B - 44, going ? 'Pause' : paused ? 'Go on' : 'Play', going ? act.pause : act.play, 'p96button|lplay') + 10;
        if (running || paused || v.playing) ax += action(cv, ax, B - 44, 'Stop', act.stop, 'p96button|lstop', { loud: false }) + 10;
        else if (act.edit && !only) ax += action(cv, ax, B - 44, p.ready ? 'Copy and edit' : 'Edit', act.edit, 'p96button|ledit', { loud: false }) + 10;
        const sw = stopAll(cv, v, L + cw - 16, B - 44, act);
        // the same Read coding as on Outside (owner 2026-12-04 03:31): where the row has room for it, else above the list's foot
        const rcw = act.coding ? tw(cv, 'Read coding') + 12 : 0, rcIn = rcw && ax + rcw <= L + cw - 16 - (sw ? sw + 10 : 0);
        if (rcIn) action(cv, L + cw - 16 - (sw ? sw + 10 : 0), B - 44, 'Read coding', act.coding, 'p96button|lcoding2', { right: true, loud: false });

        // right: the shows, ready made or yours; a ready one is copied into Yours to be edited
        const groups = PF.GROUPS.concat([['Yours', 'Yours (' + (v.mineCount || 0) + ')']]), gw = UI.fieldWidth(cv, groups);
        if (only) say(cv, 'This car flashes the high beam only', x, T0 + 26, w, ink(SOFT));
        else if (gw <= w) UI.segmented(cv, x + gw, T0 + 20, groups, v.group || 'Party', act.group, 'lgroup');
        else {
            const nm = (groups.filter((g) => g[0] === (v.group || 'Party'))[0] || groups[0])[1];
            UI.chooseField(cv, x, T0 - 2, nm, () => UI.choose('Light shows', groups, v.group || 'Party', act.group), 'p96seg|lgroup', w);
        }
        // the foot: how fast it goes (every show, a ready made one too), and from beat to beat a flash or a fade
        const ms = v.msOf ? v.msOf(p) : p.beatMs, seg = p.kind !== 'flow' && p.kind !== 'flash' ? [['flash', 'Flash'], ['smooth', 'Smooth']] : null;
        const sgw = seg ? UI.fieldWidth(cv, seg) : 0, lw = tw(cv, 'Beat'), vw = 104;
        const oneRow = !seg || w - lw - 36 - vw - sgw - 24 >= 200, fy = B - 24, extra = (rcw && !rcIn) || !oneRow ? 52 : 0;
        text(cv, 'Beat', x, fy + 8, 22, ink(SOFT));
        const swid = w - lw - 36 - vw - (seg && oneRow ? sgw + 24 : 0);
        const q = UI.slide(cv, x + lw + 36, fy, swid - 18, ms, { min: PF.MIN_MS, max: PF.MAX_MS, step: PF.STEP_MS, key: 'lspd', onChange: (nv) => act.speed(Math.round((nv - ms) / PF.STEP_MS)) });
        text(cv, q.value + ' ms', x + lw + 36 + swid + vw - 8, fy + 8, 22, ink(), { align: 'right', font: 'bold' });
        const sm = (kk) => act.smooth(kk === 'smooth');
        if (seg && oneRow) UI.segmented(cv, x + w, fy, seg, smooth ? 'smooth' : 'flash', sm, 'lsmooth');
        else if (seg) UI.segmented(cv, x + w, fy - 52, seg, smooth ? 'smooth' : 'flash', sm, 'lsmooth');
        if (rcw && !rcIn) action(cv, x, fy - 74, 'Read coding', act.coding, 'p96button|lcoding2', { loud: false });
        // the list, in two columns
        const y0 = T0 + 50, lh = B - 56 - extra - y0, cwid = (w - 28) / 2, per = Math.ceil(list.length / 2), parts = [];
        if (mine && !list.length) parts.push(PT.text(cv, x, w, 'None yet: pick a ready made show and tap Copy and edit', ink(SOFT)));
        for (let r = 0; r < per; r++) {
            const pair = [r, r + per].filter((i) => i < list.length).map((i) => ({ i: i, q: list[i], sel: i === (v.preset || 0), ms: (v.msOf ? v.msOf(list[i]) : list[i].beatMs) + ' ms' }));
            pair.forEach((c) => { c.mw = tw(cv, c.ms) + 14; c.F = linesOf(cv, c.q.name, 22, cwid - 10 - c.mw, c.sel ? 'bold' : 'label'); });
            const h = Math.max.apply(null, pair.map((c) => Math.max(46, c.F.lines.length * c.F.pitch + 18)));
            parts.push({ h: h, draw: (y) => pair.forEach((c, col) => {
                const cx = x + col * (cwid + 28);
                if (c.sel) chosen(cv, cx + 6, y, h);
                fit(cv, c.q.name, cx + 10, y + h / 2 + 8 - (c.F.lines.length - 1) * c.F.pitch / 2, 22, c.sel ? ink() : ink(SOFT), cwid - 10 - c.mw, { font: c.sel ? 'bold' : 'label' });
                text(cv, c.ms, cx + cwid, y + h / 2 + 8, 22, ink(0.6), { align: 'right' });
                rule(cv, cx, y + h - 1, cwid);
                if (cv.target) cv.target(cx, y, cwid, h, () => act.pick(c.i), 'lpre|' + (c.q.id || c.i), 12);
            }) });
        }
        lane(cv, 'lshowlane', x, y0, w, lh, parts);
    }

    /** A show of yours, beat by beat: a row per light and one for the cabin's colour, tap a beat to switch it. */
    function editor(cv, v, p, act) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, w = R - L;
        caps(cv, L, T0 + 22, 'Edit: ' + p.name, INFO.edit);
        // its speed, and the way out
        let rx = R;
        rx -= action(cv, rx, T0 - 8, 'Done', act.done, 'p96button|ldone', { right: true }) + 10;
        rx -= action(cv, rx, T0 - 8, 'Delete', act.remove, 'p96button|ldel', { right: true, loud: false }) + 20;
        const q = UI.slide(cv, rx - 104 - 240, T0 + 14, 222, p.beatMs, { min: PF.MIN_MS, max: PF.MAX_MS, step: PF.STEP_MS, key: 'lspeed', onChange: (nv) => act.speed(Math.round((nv - p.beatMs) / PF.STEP_MS)) });
        text(cv, q.value + ' ms', rx, T0 + 22, 22, ink(), { align: 'right', font: 'bold' });
        text(cv, 'Beat', rx - 104 - 240 - 30, T0 + 22, 22, ink(SOFT), { align: 'right' });
        const rows = [['amb', 'Cabin colour']].concat(PR.LIGHTS), lab = Math.min(250, Math.round(w * 0.2)), cwid = (w - lab) / PF.BEATS, rh = 44;
        const parts = rows.map((rw) => ({ h: rh, draw: (y) => {
            const amb = rw[0] === 'amb';
            fit(cv, rw[1], L, y + 29, 22, ink(SOFT), lab - 12);
            for (let b = 0; b < PF.BEATS; b++) {
                const cx = L + lab + b * cwid, on = amb ? PF.ambAt(p, b) : p.beats[b].indexOf(rw[0]) >= 0;
                if (b && b % 4 === 0) cv.fillRect(Math.round(cx), y, 1, rh, ink(0.16));
                cv.roundRect(cx + 3, y + 5, cwid - 6, rh - 10, 6, amb ? (on ? [on[0], on[1], on[2], 235] : ink(0.1)) : on ? (X.LAMP_COL[rw[0]] || UI.amb(1)).slice(0, 3).concat([255]) : ink(0.1));
                if (b === (v.beat || 0) && v.playing) cv.strokeRoundRect(cx + 2, y + 4, cwid - 4, rh - 8, 7, 2, ink());
                if (cv.target) cv.target(cx, y, cwid, rh, () => act.cell(b, rw[0]), 'lcell|' + rw[0] + '|' + b, 6);
            }
        } }));
        lane(cv, 'leditlane', L, T0 + 46, w, B - (T0 + 46), parts);
    }

    /* ---------- Outside: the coding settings ---------- */

    // the end of the car a setting is about: the car turns to it when the setting is touched
    const FOCUS = { rearFog: 2, tipBlink: 0, lightsOff: 0, drlRear: 2, drlBright: 0 };

    function outside(cv, v, st, t, act) {
        const k = cols(), T0 = k.T0, B = k.B, L = k.L, R = k.R, cw = k.cw, x = k.x1, w = R - x;
        const o = v.outside || {}, want = v.outsideWant || {};
        const pick = (kk, d) => (want[kk] != null ? want[kk] : o[kk] != null ? o[kk] : d);
        const drl = pick('drlBright', 'std') === 'low' ? 0.6 : pick('drlBright', 'std') === 'high' ? 1 : 0.8;
        const lamps = { parkL: [235, 242, 255, drl], parkR: [235, 242, 255, drl] };
        if (pick('drlRear', 'off') === 'on') lamps.brake = [255, 40, 40, 0.55];
        lamps.rearFog = [255, 40, 30, 0.9];
        // the tap indicator: N flashes, then a pause (a tap on the stalk)
        const n = Number(pick('tipBlink', '3')) || 3, ph = (t * 1.5) % (n + 2);
        if (ph < n && ph % 1 < 0.5) lamps.indL = [255, 170, 30, 1];
        heroCar(cv, L + cw / 2, T0 + (B - T0) * 0.5, cw * 0.98, ROUND[VIEW.out % ROUND.length], { lamps: lamps, oneRearFog: pick('rearFog', 'one') !== 'both', pools: true });
        if (cv.target) cv.target(L + 30, T0 + 96, cw - 60, B - T0 - 220, () => { VIEW.out++; }, 'lcarturn|car', 30);
        caps(cv, L, T0 + 22, 'Outside lights', INFO.outside);
        turnWord(cv, L + cw - 16, T0 - 6, () => { VIEW.out++; });
        gate(cv, v, 'outside', L, T0 + 56, cw - 20);
        action(cv, L, B - 44, 'Read coding', act.coding, 'p96button|lcoding');
        UI.textTabs(cv, x, T0 - 4, w, ['Settings', 'Lamps now'], v.outTab || 0, act.outTab, 'louttab');
        const parts = [];
        if (!v.outTab) {
            X.OUTSIDE.forEach((rw) => {
                const cur = o[rw.key], hint = cur == null ? rw.hint : 'In the car now: ' + cur, fw = UI.fieldWidth(cv, rw.options), inline = tw(cv, rw.label, 'bold') + fw + 20 <= w;
                const NL = linesOf(cv, rw.label, 22, inline ? w - fw - 16 : w, 'bold'), HL = linesOf(cv, hint, 22, w), top = inline ? Math.max(50, NL.lines.length * NL.pitch + 20) : NL.lines.length * NL.pitch + 20 + 50;
                parts.push({ h: top + HL.lines.length * HL.pitch + 12, draw: (y) => {
                    fit(cv, rw.label, x, y + 34, 22, ink(), inline ? w - fw - 16 : w, { font: 'bold' });
                    UI.segmented(cv, inline ? x + w : x + Math.min(w, fw), inline ? y + 27 : y + top - 24, rw.options, want[rw.key] || null, (val) => { VIEW.out = FOCUS[rw.key] || 0; act.outside(rw.key, val); }, 'lout|' + rw.key);
                    fit(cv, hint, x, y + top + 22, 22, cur == null ? ink(0.6) : ink(SOFT), w);
                    rule(cv, x, y + top + HL.lines.length * HL.pitch + 11, w);
                } });
            });
            parts.push(PT.gap(8), PT.text(cv, x, w, 'Kept, not sent yet: writing needs this car\'s coding read first, then each change gets a backup, a read back and an undo.', UI.stateInk('warm')));
        } else {
            const live = v.live || {}, rows = live.rows || [];
            if (!rows.length) parts.push(PT.text(cv, x, w, live.note || 'Reading...', ink(SOFT)));
            rows.forEach((rw) => parts.push(PT.pair(cv, x, w, rw[0], rw[1], { vc: rw[2] ? UI.stateInk('ok') : ink(SOFT) })));
        }
        lane(cv, 'loutlane|' + (v.outTab || 0), x, T0 + 48, w, B - (T0 + 48), parts);
    }

    /* ---------- Reading the coding (coding.js): reads only, every read kept ---------- */

    function coding(cv, v, st, t, act) {
        const r = room(), T0 = r.T0, B = r.B, L = r.L, R = r.R, c = v.coding || {}, s = c.state, CD = X.coding(), by = B - 44;
        if (c.codes) {
            // a code as big as the page allows, dark on white with its quiet zone, then how to send them
            const code = c.codes[c.page], q = X.qr().encode(code, { ecl: 'L', maxVersion: 30 });
            const n = q.size + 8, px = Math.max(2, Math.floor((B - T0 + 8) / n)), side = n * px, qx = L, qy = T0 - 8 + Math.round((B - T0 + 8 - side) / 2), x = L + side + 44;
            cv.roundRect(qx, qy, side, side, Math.min(18, 3 * px), '#ffffff');
            X.qr().draw(cv, q, qx, qy, px, { light: null });
            caps(cv, x, T0 + 22, 'Code ' + (c.page + 1) + ' of ' + c.codes.length);
            say(cv, 'Take a photo of each code, in any order, and send the photos. Together they hold the whole read; nothing leaves the car any other way.', x, T0 + 62, R - x, ink());
            action(cv, x, by, 'Done', act.codingClose, 'p96button|lcdone', { loud: false });
            const nw = action(cv, R, by, 'Next', () => act.codingPage(1), 'p96button|lcnext', { right: true });
            action(cv, R - nw - 10, by, 'Previous', () => act.codingPage(-1), 'p96button|lcprev', { right: true, loud: false });
            return;
        }
        const run = s && s.running;
        if (c.ask && !run) {
            // the full search has its own page: what it does, then Start
            caps(cv, L, T0 + 22, 'Full search');
            lane(cv, 'lcasklane', L, T0 + 34, R - L, by - 10 - (T0 + 34), [
                PT.text(cv, L, R - L, 'Searches everything from the beginning: every place in the body controller, both headlight units and the engine unit, also the ones that were searched before.', ink()),
                PT.text(cv, L, R - L, 'It is the slow one. Use it when something seems to be missing, or after the car was coded or updated. Read now is enough otherwise: it reads what is known already and goes on where the search stopped.', ink(SOFT)),
                PT.text(cv, L, R - L, 'Nothing in the car changes, and nothing found before is lost. You can stop it at any time and go on later.', ink(SOFT))]);
            action(cv, L, by, 'Back', () => act.codingAsk(false), 'p96button|lcaskback', { loud: false });
            action(cv, R, by, 'Start the full search', act.codingFull, 'p96button|lcfullgo', { right: true });
            return;
        }
        const lw = Math.round((R - L) * 0.58), x = L + lw + 40, w = R - x, parts = [];
        caps(cv, L, T0 + 22, run && s.full ? 'Full search: everything from the beginning' : 'Read the coding');
        const pr = run ? CD.progress(s) : null, note = c.note || (s && s.note);
        if (pr) {
            // while it reads (owner 2026-12-11 23:12): what it reads now, each unit's turn, how far, how long is left
            const left = CD.leftWords(pr.left), nameW = Math.min(240, lw * 0.36);
            parts.push(PT.text(cv, L, lw, pr.now, ink()), { h: 22, draw: (y) => level(cv, L, y + 6, lw, pr.all) },
                PT.text(cv, L, lw, 'All four units: ' + Math.round(pr.all * 100) + ' %, ' + s.found + ' records found, ' + (left ? left + ' left at most' : 'working out how long it takes'), ink()));
            pr.units.forEach((u) => {
                const F = linesOf(cv, u.says, 22, lw - nameW);
                parts.push({ h: F.lines.length * F.pitch + 8, draw: (y) => {
                    fit(cv, u.name, L, y + 26, 22, u.on ? NOW() : ink(0.6), nameW - 12, { font: u.on ? 'bold' : 'label' });
                    fit(cv, u.says, L + nameW, y + 26, 22, u.on ? ink() : ink(0.6), lw - nameW);
                } });
            });
            if (note) parts.push(PT.text(cv, L, lw, note, UI.stateInk('warm')));
            parts.push(PT.text(cv, L, lw, 'Reads only, nothing in the car changes. Stay parked with the ignition on.', ink(0.6)));
        } else {
            if (s && s.dump) {
                parts.push(PT.text(cv, L, lw, (s.dump.complete === false ? 'So far: ' : 'Done: ') + s.found + ' records read' + (c.saved ? ', kept in the app' : ''), UI.stateInk(s.found ? 'ok' : 'warm')));
                // how each unit answered, so a read that found little says why
                CD.unitLines(s.dump).slice(0, 4).forEach((ln) => parts.push(PT.text(cv, L, lw, ln, ink(0.6))));
            }
            if (note) parts.push(PT.text(cv, L, lw, note, UI.stateInk('warm')));
            parts.push(PT.text(cv, L, lw, 'Reads the coding of the body controller, both headlight units and the engine unit, reads only: nothing in the car changes. Stay parked with the ignition on. What was found once is remembered: the next read skips the search and goes on where it stopped.', ink()),
                PT.text(cv, L, lw, 'Every read is kept in the app as a backup: a change to the coding, when it comes, starts from it and can always go back to it.', ink(SOFT)));
        }
        lane(cv, 'lcodelane', L, T0 + 34, lw, by - 10 - (T0 + 34), parts);
        action(cv, L, by, 'Back', act.codingClose, 'p96button|lcback', { loud: false });
        if (run || c.waiting) action(cv, L + lw, by, c.waiting ? 'Cancel' : 'Stop', act.codingStop, 'p96button|lcstop', { right: true });
        else {
            const rw = action(cv, L + lw, by, 'Read now', act.codingRead, 'p96button|lcread', { right: true });
            if (act.codingAsk) action(cv, L + lw - rw - 10, by, 'Full search', () => act.codingAsk(true), 'p96button|lcfull', { right: true, loud: false });
        }
        // right: what changed since the read before, then the reads kept, newest first, and the codes to send the newest
        caps(cv, x, T0 + 22, 'Kept in the app');
        const ch = c.changes, list = c.list || [], kept = [];
        if (!list.length) kept.push(PT.text(cv, x, w, 'No read yet', ink(SOFT)));
        list.forEach((d) => kept.push(PT.cells(cv, x, w, [{ t: String(d.at || '').replace('T', ' ').slice(0, 16), at: 0 }, { t: d.found == null ? '' : d.found + ' records', at: w, right: true, c: ink(SOFT) }])));
        if (ch && !run) {
            // how a setting's place is found: read, change it with a coding app, read again
            kept.push(PT.gap(8), PT.text(cv, x, w, ch.length ? 'Changed since the read before' : 'Nothing changed since the read before', ch.length ? UI.stateInk('ok') : ink(SOFT), 'bold'));
            ch.slice(0, 4).forEach((cc) => kept.push(PT.text(cv, x, w, CD.changeLine(cc), ink())));
            if (ch.length > 4) kept.push(PT.text(cv, x, w, 'and ' + (ch.length - 4) + ' more, in the app\'s log', ink(0.6)));
        }
        const showQr = list.length && !run;
        lane(cv, 'lkeptlane', x, T0 + 34, w, (showQr ? by - 10 : B) - (T0 + 34), kept);
        if (showQr) action(cv, R, by, 'Show as QR codes', act.codingShow, 'p96button|lcshow', { right: true });
    }

    return { PAGES: [ambient, shows, outside], coding: coding, viewBox: viewBox, VIEW: VIEW };
};
