// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Active Sound's pages: pure drawing from the values, no car wiring, so the same code draws the head unit's screen and
 * the screenshots on a PC. Sound: the switch, the engine at work, what the car sends. Engine: the eight to choose from.
 * Setup: how loud, how open, how much crackle, and what the sound goes quiet for.
 *
 *   draw(cv, v, st, t, act)
 *     v:   { rpm, load (-1..1), speed, by ('torque' | 'rpm' | null) }, each null when the car sends none
 *     st:  { page, tab, topic, settings, status, statusColor, demo, now, date, on, listen, plays, why, problem, level,
 *            phase, report, keyName, keyList, keyTaken, keyPage }
 *     act: { tab(i), help(), settings(), back(), topic(i), set(key, v), demoOff(), toggle(), listen(), engine(id), step(key, d) }
 */
const UI = (function () { try { return require('./garage_ui'); } catch (e) { return require('../../lib/ui'); } })();
const UNITS = (function () { try { return require('./garage_units'); } catch (e) { return require('../../lib/units'); } })();
const M = require('./model');
const Art = require('./art');
let U = UNITS.of();      // the shared Units choice, set each frame by draw(): values stay metric, only the screen converts
const C = UI.C, T = UI.CONTENT_TOP, L = UI.MARGIN, R = UI.W - UI.MARGIN;
const TITLE = 'ACTIVE SOUND';
const TABS = ['Sound', 'Engine', 'Setup'];     // each a name with an icon of its own in lib/ui.js
const lit = { literal: true }, ctr = { align: 'center', literal: true };
const isNum = M.isNum;
const engineOf = (st) => M.ENGINES[M.indexOf((st.settings || {}).engine)];
const park = () => Math.round(U.speed(M.PARK_KMH)) + ' ' + U.speedU;

/* ---------- the words ---------- */

const PROBLEM = {
    service: 'The sound service does not answer. Install Active Sound again from the Store, then restart the head unit.',
    speakers: 'The car does not give the speakers now. Trying again.',
    'not taken': 'The car does not take the sound now. With CarPlay on this can happen: try the car\'s own radio.',
    input: 'The car\'s sound input is busy. Trying again.',
    quiet: 'Not now: a call, the car speaks or the car is in reverse.',
    taken: 'The car needed the speakers for something else several times, so the sound was switched off.',
};
/** The one line under the switch: { word, text, color }. */
function said(st) {
    if (st.problem) return { word: st.on || st.listen ? 'NO SOUND' : 'OFF', text: PROBLEM[st.problem] || '', color: 'warm' };
    if (st.listen) return { word: 'TEST', text: 'A short test run, a few seconds.', color: 'info' };
    if (!st.on) return { word: 'OFF', text: 'Tap to switch it on. It is off again after every start of the car.', color: 'dim' };
    if (st.demo) return { word: 'ON', text: 'Demo data shows numbers only, it plays nothing.', color: 'info' };
    const w = {
        call: ['QUIET', 'Quiet while the phone rings or you talk.'],
        reverse: ['QUIET', 'Quiet in reverse, so you hear the parking beeps.'],
        parking: ['QUIET', 'Quiet after reversing, until you drive faster than ' + park() + '.'],
        prompt: ['QUIET', 'Quiet while the car speaks or warns.'],
        soon: ['QUIET', 'Coming back.'],
        engine: ['WAITING', 'The engine stands still.'],
        wait: ['WAITING', 'No engine speed from the car yet.'],
    }[st.why];
    if (w) return { word: w[0], text: w[1], color: w[0] === 'QUIET' ? 'info' : 'dim' };
    return st.plays ? { word: 'ON', text: 'It plays over your music. The volume knob now moves this sound.', color: 'ok' } : { word: 'STARTING', text: 'The first time after a start this can take up to a minute.', color: 'info' };
}

/* ---------- the illustrations (draw(cv, x, y, w, h, t), t in seconds) ---------- */

const foot = (cv, x, y, w, h, s) => { const fl = UI.fitLines(cv, s, 15, lit, w - 40); fl.lines.forEach((ln, i) => cv.text(ln, x + w / 2, y + h - 18 - (fl.lines.length - 1 - i) * fl.pitch, fl.size, UI.look.black ? UI.blackInk(0.82) : C.dim, ctr)); };
function engineArt(cv, x, y, w, h, t, first) {
    const e = M.ENGINES[(Math.floor(t / 3) + (first || 0)) % M.ENGINES.length];
    Art.engine(cv, x + w * 0.12, y + 40, w * 0.76, h - 130, e, t * 0.7, { heat: 0.9 });
    cv.text(e.name, x + w / 2, y + h - 48, 20, C.text, { font: 'label', align: 'center' });
    foot(cv, x, y, w, h, 'each cylinder makes its own beat');
}
/** The eight as a small table, the choice going from one to the next. */
function chooseArt(cv, x, y, w, h, t) {
    if (UI.look.black) {
        // as the Engine page has them now: the names in two columns, the chosen one marked with the short line of the
        // ambient light, and that engine large beside them
        const on = Math.floor(t / 1.5) % 8, lw = Math.round(w * 0.56), cw = lw / 2, rows = 4, top = y + 24, rh = Math.min(46, (h - 110) / rows);
        M.ENGINES.forEach((e, i) => {
            const tx = x + 26 + Math.floor(i / rows) * cw, ty = top + (i % rows) * rh;
            if (i === on) cv.roundRect(tx - 10, ty + 8, 3, rh - 16, 1.5, UI.amb(1, true));
            UI.fitText(cv, e.name, tx, ty + rh / 2 + 6, 15, UI.blackInk(i === on ? 1 : 0.7), { font: 'label' }, cw - 20);
        });
        Art.engine(cv, x + lw + 10, top, w - lw - 30, rows * rh, M.ENGINES[on], t * 0.7, { heat: 0.9, steel: UI.look.day ? [52, 66, 88] : undefined, ring: UI.look.day ? [236, 240, 246] : undefined });
        foot(cv, x, y, w, h, 'one tap, also while it plays');
        return;
    }
    const g = 10, tw = (w - 60 - g * 3) / 4, th = (h - 120) / 2, on = Math.floor(t / 1.5) % 8;
    M.ENGINES.forEach((e, i) => {
        const tx = x + 30 + (i % 4) * (tw + g), ty = y + 30 + Math.floor(i / 4) * (th + g);
        cv.roundRect(tx, ty, tw, th, 6, UI.withAlpha(C.text, i === on ? 0.14 : 0.06));
        if (i === on) cv.strokeRoundRect(tx + 1, ty + 1, tw - 2, th - 2, 6, 2.5, C.accent);
        Art.engine(cv, tx + 12, ty + 14, tw - 24, th - 74, e, i === on ? t * 0.7 : 0.04, { quiet: i !== on, heat: 0.9 });
        UI.fitText(cv, e.name, tx + tw / 2, ty + th - 32, 17, i === on ? C.text : C.dim, { font: 'label', align: 'center' }, tw - 10);
    });
    foot(cv, x, y, w, h, 'one tap, also while it plays');
}
/** The music's line going lower while the engine's comes in over it. */
function overArt(cv, x, y, w, h, t) {
    const k = Math.min(1, Math.max(0, (t % 6) - 1)) * (t % 6 > 5 ? 6 - t % 6 : 1), line = (cy, amp, f, col, sp) => {
        const pts = [];
        for (let i = 0; i <= 60; i++) pts.push([x + 40 + (w - 80) * i / 60, cy + Math.sin(i * f + t * sp) * amp * (0.6 + 0.4 * Math.sin(i * 0.37 + t))]);
        cv.stroke(pts, 4, col);
    };
    line(y + h * 0.32, 34 - 18 * k, 0.55, C.blue, 3);
    line(y + h * 0.62, 30 * k, 1.1, C.orange, 7);
    cv.text('music', x + 40, y + 34, 16, C.blue, { font: 'label' });
    cv.text('engine', x + 40, y + h * 0.62 - 44, 16, C.orange, { font: 'label' });
    foot(cv, x, y, w, h, 'the music plays on, a little lower');
}
function quietArt(cv, x, y, w, h, t) {
    const items = ['Phone', 'Reverse', 'Voice'], k = Math.floor(t / 1.6) % 4, cw = (w - 80) / 3;
    items.forEach((s, i) => {
        const on = k === i, cx = x + 40 + cw * (i + 0.5), cy = y + h * 0.3;
        if (UI.look.black) { if (on) cv.arc(cx, cy, 32.5, 34, 0, 360, UI.amb(1, true)); }      // no filled discs: a fine ring round the one that is on
        else cv.circle(cx, cy, 34, on ? UI.withAlpha(C.blue, 0.35) : UI.withAlpha(C.text, 0.07));
        if (i === 0) {
            const c = on ? C.blue : C.dim;
            cv.strokeRoundRect(cx - 11, cy - 19, 22, 38, 5, 3, c);
            cv.roundRect(cx - 4, cy + 11, 8, 3, 1.5, c);
            if (on) [-1, 1].forEach((d) => cv.stroke([[cx + d * 18, cy - 9], [cx + d * 21, cy], [cx + d * 18, cy + 9]], 3, c));
        }
        if (i === 1) UI.fitText(cv, 'R', cx, cy + 12, 34, on ? C.blue : C.dim, { font: 'bold', align: 'center' }, 40);
        if (i === 2) UI.drawIcon(cv, 'sound', cx, cy, 38, on ? C.blue : C.dim);
        UI.fitText(cv, s, cx, cy + 62, 17, on ? C.text : C.dim, { font: 'label', align: 'center' }, cw - 10);
    });
    const n = 28, by = y + h - 70, bw = (w - 80) / n;
    for (let i = 0; i < n; i++) { const a = k < 3 ? 4 : 10 + 26 * Math.abs(Math.sin(i * 1.3 + t * 6)); cv.roundRect(x + 40 + i * bw, by - a / 2, bw - 5, a, 3, k < 3 ? C.dim : C.orange); }
    foot(cv, x, y, w, h, 'quiet at once, back a moment after');
}
function tuneArt(cv, x, y, w, h, t) {
    if (UI.look.black) {
        // the three sliders of Setup: a name, its value and the line with its knob
        ['Volume', 'Tone', 'Crackle'].forEach((s, i) => {
            const cy = y + 62 + i * Math.min(92, (h - 130) / 2.2), p = 0.5 + 0.35 * Math.sin(t * 0.8 + i * 2);
            cv.text(s, x + 30, cy - 26, 15, UI.blackInk(0.82), { font: 'label' });
            cv.text(Math.round(p * 20) * 5 + ' %', x + w - 30, cy - 26, 15, UI.blackInk(), { font: 'label', align: 'right', literal: true });
            UI.slideArt(cv, x + 30, cy, w - 60, p, true);
        });
        foot(cv, x, y, w, h, 'crackle comes when you lift off');
        return;
    }
    ['Volume', 'Tone', 'Crackle'].forEach((s, i) => {
        const cy = y + 50 + i * (h - 130) / 2.4, p = 0.5 + 0.35 * Math.sin(t * 0.8 + i * 2), x0 = x + w * 0.38, lw = w * 0.5;
        cv.text(s, x + 40, cy + 6, 19, C.text, { font: 'label' });
        cv.roundRect(x0, cy - 1, lw, 3, 1.5, UI.withAlpha(C.text, 0.28));
        cv.circle(x0 + lw * p, cy, 10, C.accent);
    });
    foot(cv, x, y, w, h, 'crackle comes when you lift off');
}
function switchArt(cv, x, y, w, h, t) {
    const on = t % 4 > 2;
    if (UI.look.black) { BLACK.power(cv, x + w / 2, y + h * 0.42, Math.min(70, h * 0.2), on, on ? 0.4 + 0.4 * Math.abs(Math.sin(t * 5)) : 0); foot(cv, x, y, w, h, 'off after every start of the car'); return; }
    Art.power(cv, x + w / 2, y + h * 0.42, Math.min(80, h * 0.24), on, on ? 0.4 + 0.4 * Math.abs(Math.sin(t * 5)) : 0);
    foot(cv, x, y, w, h, 'off after every start of the car');
}

/* ---------- the info popups, one per card ---------- */

const INFO = {
    sound: { label: 'Sound', title: 'On and off', draw: switchArt,
        text: 'One tap switches it on, one tap off; off fades out at once. It is always off after a start of the car. A held wheel key can do the same: Settings, On and off by a held key.\n\n' +
            'The sound plays over your music, which the car lowers a little. While it plays, the volume knob moves this sound.' },
    engine: { label: 'The engine', title: 'What you see and hear', draw: engineArt,
        text: 'The chosen engine, slowed down so that you see each cylinder fire. The sound is made from the same order, live, from your engine\'s own speed and torque. Nothing is a recording.\n\n' +
            'Load is how hard your engine works: 100 % at the full torque set in Settings, under 0 when the car pushes the engine.' },
    tune: { label: 'Your sound', title: 'Volume, tone, crackle', draw: tuneArt,
        text: 'Volume: how loud against the music. It has an upper limit, for your ears and your speakers.\n\n' +
            'Tone: low is dull, as through a closed cabin; high is open, as with the windows down. Crackle: the pops when you lift off at higher engine speed; 0 is none.' },
    quiet: { label: 'It goes quiet for', title: 'What always comes first', draw: quietArt,
        text: 'A call: from the first ring to the end. Reverse, and after it until you drive on, so that the parking beeps stay clear. A voice or a warning the head unit plays through the front speakers.\n\n' +
            'Beeps that the car makes by itself while you drive forward are not announced to apps. The sound does not lower them, but it plays beside them: keep it moderate.' },
};

/* ---------- Sound ---------- */

function value(cv, x, y, name, val, unit) {
    cv.text(name, x, y - 36, 17, C.dim, { font: 'label' });
    const w = cv.text(val, x, y, 32, val === '--' ? C.dim : C.text, { font: 'num', literal: true });
    if (unit) cv.text(unit, x + w + 8, y, 17, C.dim, lit);
}
function pageSound(cv, v, st, act) {
    const H = UI.hh(), lw = UI.pw(470), ox = L + lw + 14, ow = R - ox, s = said(st), on = !!st.on, e = engineOf(st);
    UI.card(cv, L, T, lw, H, 'Sound', { info: INFO.sound });
    const cx = L + lw / 2, r = 74, cy = T + 58 + r + 14, room = lw - 48;
    Art.power(cv, cx, cy, r, on, st.plays ? st.level : 0);
    if (cv.target) cv.target(cx - r - 16, cy - r - 16, 2 * r + 32, 2 * r + 32, act.toggle, 'aspower', r + 16);
    cv.text(s.word, cx, cy + r + 58, 30, UI.STATUS[s.color] || C.text, { font: 'bold', align: 'center' });
    const ls = UI.fitLines(cv, s.text, 18, { font: 'label' }, room);
    ls.lines.forEach((ln, i) => cv.text(ln, cx, cy + r + 92 + i * ls.pitch, ls.size, C.sub, ctr));
    UI.card(cv, ox, T, ow, H, 'The engine', { info: INFO.engine });
    UI.fitText(cv, e.name, ox + 22, T + 78, 34, C.text, { font: 'label' }, ow * 0.3);
    UI.fitText(cv, e.line, ox + 22, T + 108, 17, C.sub, { font: 'label' }, ow * 0.3);
    UI.button(cv, ox + 22, T + 160, 'Another engine', () => act.tab(1), { key: 'asother' });
    const bx = ox + ow * 0.34;
    Art.engine(cv, bx, T + 46, ow * 0.62, H - 156, e, st.phase || 0, { heat: isNum(v.rpm) && v.rpm > 0 ? 0.45 + 0.55 * Math.max(0, v.load || 0) : 0 });
    // what the car sends, and how loud the sound is
    const y = T + H - 22, cw = (ow - 44) / 4;
    value(cv, ox + 22, y, 'Engine speed', isNum(v.rpm) ? String(Math.round(UI.glide('as|rpm', v.rpm, {}) / 10) * 10) : '--', 'rpm');
    value(cv, ox + 22 + cw, y, 'Load', isNum(v.load) && isNum(v.rpm) ? String(Math.round(UI.glide('as|load', v.load, {}) * 100)) : '--', '%');
    value(cv, ox + 22 + cw * 2, y, 'Speed', isNum(v.speed) ? String(Math.round(U.speed(v.speed))) : '--', U.speedU);
    const mx = ox + 22 + cw * 3, mw = cw - 6, lv = st.plays ? st.level : 0, n = 16;
    cv.text('Loudness', mx, y - 36, 17, C.dim, { font: 'label' });
    for (let i = 0; i < n; i++) cv.roundRect(mx + i * mw / n, y - 22, mw / n - 4, 22, 3, i < Math.round(lv * n) ? (i > n * 0.8 ? C.amber : C.accent) : UI.withAlpha(C.text, 0.12));
}

/* ---------- Engines ---------- */

function pageEngines(cv, v, st, act) {
    const H = UI.hh(), g = 14, foot2 = 66, cols = 4, w = (R - L - g * (cols - 1)) / cols, h = (H - foot2 - g) / 2, cur = M.indexOf((st.settings || {}).engine);
    M.ENGINES.forEach((e, i) => {
        const x = L + (i % cols) * (w + g), y = T + Math.floor(i / cols) * (h + g), on = i === cur;
        if (!UI.osxFace(cv, x, y, w, h, on)) UI.tileFace(cv, x, y, w, h);
        if (on) cv.strokeRoundRect(x + 1, y + 1, w - 2, h - 2, 6, 2.5, C.accent);
        const aw = w * 0.5;
        Art.engine(cv, x + w - aw - 14, y + 18, aw, h - 36, e, on ? st.phase || 0 : 0.04, { quiet: !on, heat: 0.9 });
        const tw = w - aw - 44;
        const n = UI.fitText(cv, e.name, x + 18, y + 42, 23, C.text, { font: 'label' }, tw);
        UI.fitText(cv, e.line, x + 18, y + 72 + (n - 1) * 25, 16, C.sub, { font: 'label' }, tw);
        if (cv.target) cv.target(x, y, w, h, () => act.engine(e.id), 'aseng|' + e.id, 6);
    });
    const by = T + H - 48, moving = isNum(v.speed) && v.speed >= 1;
    const text = st.listen ? 'Playing the test run.' : moving ? 'The test run works only while the car stands.' : 'The test run plays the chosen engine for 8 seconds, without your engine.';
    const a = UI.actionRow(cv, L, R, by, [{ label: st.listen ? 'Stop' : 'Listen', run: act.listen, key: 'aslisten', kind: moving && !st.listen ? '' : 'primary', disabled: moving && !st.listen }]);
    UI.fitText(cv, st.problem && !st.on ? PROBLEM[st.problem] : text, L + 4, by + 28, 18, st.problem && !st.on ? C.amber : C.sub, { font: 'label' }, a.right - L - 24);
}

/* ---------- Setup ---------- */

const SLIDERS = [['volume', 'Volume', 5], ['tone', 'Tone', 10], ['crackle', 'Crackle', 10]];
function pageSetup(cv, v, st, act) {
    const H = UI.hh(), lw = UI.pw(880), ox = L + lw + 14, ow = R - ox, s = st.settings || {};
    UI.card(cv, L, T, lw, H, 'Your sound', { info: INFO.tune });
    const HINT = { volume: 'How loud against the music', tone: 'Low is dull, high is open', crackle: 'The pops when you lift off, 0 is none' };
    SLIDERS.forEach((q, i) => {
        const y = T + 62 + i * ((H - 70) / 3), n = Number(s[q[0]]);
        UI.sliderRow(cv, L + 22, y, lw - 44, { name: q[1], text: n + ' %', part: n / 100, key: 'as' + q[0], onMinus: () => act.step(q[0], -q[2]), onPlus: () => act.step(q[0], q[2]) });
        cv.text(HINT[q[0]], L + 22, y + 78, 16, C.dim, { font: 'label' });
    });
    UI.card(cv, ox, T, ow, H, 'It goes quiet for', { info: INFO.quiet });
    const why = st.on && !st.demo ? st.why : null;
    [['A phone call', 'From the first ring to the end', why === 'call'], ['Reverse', 'And after it, up to ' + park(), why === 'reverse' || why === 'parking'], ['The car\'s voice and warnings', 'Directions, messages, alarms', why === 'prompt']].forEach((q, i) => {
        const y = T + 88 + i * ((H - 80) / 3), tx = ox + 62;
        UI.mark(cv, ox + 36, y - 6, 13, q[2] ? 'watch' : 'ok', q[2] ? 'info' : 'ok');
        const k = UI.fitText(cv, q[0], tx, y, 20, C.text, { font: 'label' }, ow - 84);
        UI.fitText(cv, q[2] ? 'Now' : q[1], tx, y + 28 + (k - 1) * 22, 16, q[2] ? C.blue : C.dim, { font: 'label' }, ow - 84);
    });
}

/* ---------- How to use and Settings ---------- */

const TOPICS = [
    { title: 'What it does', draw: engineArt,
        text: 'Active Sound gives your car the sound of another engine through its own speakers. It follows your engine\'s real speed and torque, so it climbs when you accelerate and drops when you lift off.\n\n' +
            'The sound is made live in the car. It is not a recording and it copies no car.' },
    { title: 'On and off', draw: switchArt,
        text: 'Tap the round button on Sound. It is off after every start of the car. To do it from the wheel, turn on Settings, On and off by a held key, and pick your key there.\n\n' +
            'When it is off, nothing plays and your music is not touched.' },
    { title: 'Over your music', draw: overArt,
        text: 'The music plays on and the car lowers it a little while the engine sound is on. The volume knob moves the engine sound then, not the music.\n\n' +
            'With CarPlay or Android Auto playing, the car may not let the sound through. The page says so.' },
    { title: 'Choose an engine', draw: chooseArt,
        text: 'Eight engines on Engine, from a deep four to a V12. Tap one: it changes at once, also while it plays. Listen plays a short test run of the chosen one while the car stands, also with your engine off.' },
    { title: 'Volume, tone, crackle', draw: tuneArt,
        text: 'On Setup. Start low and find the level at which you still hear everything around you. Tone makes it duller or more open. Crackle is the popping when you lift off; set 0 for none.' },
    { title: 'When it goes quiet', draw: quietArt,
        text: 'At once for a phone call, in reverse and until you drive on, and for the head unit\'s voice and warnings. It comes back by itself.\n\n' +
            'It cannot go quiet for beeps the car makes by itself while you drive forward: they are not announced to apps. Keep it low enough to hear them.\n\n' +
            'New: nobody has tried it in a car yet. The first time, try it standing: play it, let the navigation speak and put the car in reverse. If you do not hear everything as before, leave it off and send a report from Settings.' },
    { title: 'Nothing is changed', draw: overArt,
        text: 'The app writes nothing to the car\'s control units and changes no coding. It asks the head unit to play a sound and gives the speakers back when it is off. It never sets the car\'s volume.\n\n' +
            'Pedestrians and other drivers do not hear it: it plays only inside.' },
    // the shared topic without its Demo car line: the demo here is the same for every engine
    UI.demoTopic({ car: false }),
];
const HELP_TOPICS = TOPICS.concat([UI.REPORT_TOPIC, UI.DATA_TOPIC]);

const NM = [150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700, 750, 800];
const APP_ROWS = [
    { key: 'fullNm', label: 'Your engine\'s full torque', hint: 'From the car\'s papers. The load reads 100 % at this torque', type: 'choice', list: true, default: 400, options: NM.map((n) => [n, n + ' Nm']) },
    // on and off by a held wheel key (lib/wheelkey.js): off until turned on; Cancel, or the one the driver picked
    { key: 'soundKey', group: 'On and off by a wheel key', label: 'On and off by a held key', hint: 'Hold the key for 2 s and let go, also while driving', type: 'choice', default: 'off', options: [['off', 'Off'], ['on', 'On']] },
    { key: 'soundWhich', group: 'On and off by a wheel key', label: 'The key', hint: 'Tap its name to try it, Choose to hold another one', type: 'choice', default: 'try', options: [['try', 'Cancel key'], ['pick', 'Choose']] },
    UNITS.ROW,
];
/** The wheel key's rows as this car has them: the key's own name, and plain words where it cannot be used. */
function keyRow(r, st) {
    if (r.key === 'soundWhich') return Object.assign({}, r, { options: [['try', st.keyName || 'Cancel key'], ['pick', 'Choose']] });
    if (r.key !== 'soundKey') return r;
    if (st.keyList === false) return Object.assign({}, r, { hint: 'This car does not list its wheel keys. The switch stays on the screen' });
    return st.keyTaken ? Object.assign({}, r, { hint: 'Another app answers to this key. Choose another one below' }) : r;
}

/* ---------- the frame ---------- */

/** Three tabs: the bar hugs them (I18), no arrows or dots. */
function tabsWidth(cv) { return TABS.reduce((s, x) => s + Math.ceil(cv.textWidth(x, 20, { font: 'bold' })) + 64, 0) - 8 + 20; }
const PAGES = [pageSound, pageEngines, pageSetup];
// the black look (lib/ui.js setBlack): its pages are in black.js, by day on the light page
UI.setBlack(true, true);
const BLACK = require('./black')({ UI, M, INFO, Art, U: () => U, said, engineOf, park, PROBLEM, SLIDERS });
function draw(cv0, v, st, t, act) {
    const bk = UI.look.black;
    // the shared Settings and How to use pages in the black look: no type under 22
    const cv = bk && (st.page === 'help' || st.page === 'settings') ? UI.bigType(cv0) : cv0;
    U = UNITS.of((st.settings || {}).units);
    if (st.page === 'help') {
        UI.howToUse(cv, HELP_TOPICS, st.topic || 0, t, { title: TITLE, onSelect: act.topic, onBack: act.back, onSettings: act.settings });
    } else if (st.page === 'settings' && st.report && st.report.active()) {
        UI.reportPage(cv, st.report, t, { title: TITLE, onHelp: () => { st.report.close(); act.help(); } });
    } else if (st.page === 'settings') {
        UI.settingsPage(cv, APP_ROWS.map((r) => keyRow(r, st)), st.settings, act.set, { title: TITLE, appLabel: 'Active Sound', onBack: act.back, onHelp: act.help,
            onReport: st.report ? () => st.report.open() : null, onLog: st.report ? () => st.report.openLog() : null });
        UI.dialogHold(cv, 'askey', st.keyPage ? st.keyPage.dialog(UI) : null, t);
    } else {
        UI.background(cv);
        UI.tabs(cv, TABS, st.tab || 0, { w: tabsWidth(cv), onSelect: act.tab });
        UI.title(cv, TITLE, null, null, { clock: false });
        // the small clock under the name, on the app's own time; in the Standard layout the car's own clock shows instead
        if (UI.clock && !(UI.standard && UI.standard(cv))) UI.clock(cv, UI.MARGIN, UI.CLOCK_CY, st.date || st.now);
        UI.header(cv, { status: st.status, statusColor: st.statusColor, demo: !!st.demo, onDemo: act.demoOff, onHelp: act.help, onSettings: act.settings });
        (bk ? BLACK : PAGES)[st.tab || 0](cv, v, st, act);
    }
    UI.overlay(cv, t);
}

/** Every setting's default: the Display block, the app's own rows, and what the pages themselves set. */
const DEFAULTS = {};
UI.DISPLAY_SETTINGS.concat(APP_ROWS).forEach((r) => { DEFAULTS[r.key] = r.default; });
Object.assign(DEFAULTS, { engine: 'six', volume: 40, tone: 50, crackle: 30 });

module.exports = { draw, said, TABS, TOPICS, APP_ROWS, SLIDERS, INFO, DEFAULTS, TITLE, PROBLEM };
