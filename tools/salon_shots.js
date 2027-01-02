// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Draws the pages of an app in the Salon look (lib/salonapp.js) in every state, by day and by night, and looks for letters
 * that leave the screen or lie on other letters, for what cannot be pressed with a finger, and for a page the controller
 * cannot walk. Each picture is a <name>.bin for the renderer (p96-renderd --replay, tools/salon_png.sh makes PNG files).
 *
 *   node tools/salon_shots.js [app, else every one] [--out folder] [--only part of a name] [--id8 | --full] [--lang ru] [--day | --night]
 *   --full: the whole-screen page of iDrive 7, where the car's own < lies over the left edge: nothing of ours may be there.
 *   The states of an app are in tools/salon/<app>.js.
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; }, has = (n) => process.argv.indexOf('--' + n) > 0;
if (!process.argv[2] || /^--/.test(process.argv[2])) {             // every app that has the look
    const all = fs.readdirSync(path.join(__dirname, 'salon')).filter((f) => /^p96_/.test(f)).map((f) => f.slice(0, -3));
    process.exit(all.map((a) => require('child_process').spawnSync(process.execPath, [__filename, a].concat(process.argv.slice(2)), { stdio: 'inherit' }).status).some(Boolean) ? 1 : 0);
}
const APP = process.argv[2], OUT = path.resolve(arg('out', path.join(ROOT, 'dist', 'salon', APP))), ONLY = arg('only'), ID8 = has('id8'), WHOLE = has('full');
const record = require('../kit/runtime/record');
const { RenderClient } = require('../kit/runtime/renderd');
const UI = require('../lib/ui');
const I18N = require('../kit/runtime/i18n');
if (arg('lang')) I18N.setLanguage(arg('lang'));
const { HMI7, HMI8, barePlace } = require('../kit/runtime/display');
const SCREEN = ID8 ? HMI8 : HMI7, AREA = SCREEN.area || { x: 0, y: 0, w: SCREEN.screen.w, h: SCREEN.screen.h };
const PLACE = WHOLE ? Object.assign({ x: 0, y: 0, w: 1920, h: 720, full: true, fullEmbed: true }, barePlace(1920, 720, Object.assign({}, SCREEN, { left: 0, status: { h: 88 } }), { rail: 0, top: 0 }))
    : Object.assign({ x: AREA.x, y: AREA.y, w: AREA.w, h: AREA.h, full: true }, barePlace(AREA.w, AREA.h, SCREEN, { rail: 0, top: 0, column: true }));
const { face, states } = require('./salon/' + APP)({ sync: true });
fs.mkdirSync(path.dirname(OUT), { recursive: true }); if (!fs.existsSync(OUT)) fs.mkdirSync(OUT);

let bad = 0, clock = 1e6, n = 0;
/** The letters of a picture, in units: each text's box and the window it is seen through. */
function watch(p, boxes) {
    const text = p.text, within = p.within, large = p.large;
    let c = null;
    p.within = function (x, y, w, h) { c = [x, y, x + w, y + h]; within.apply(this, arguments); c = null; };
    const note = (t, x, y, size, o, w) => { const l = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x; boxes.push({ t: String(t), x0: l, x1: l + w, y0: y - size * 0.7, y1: y + (size > 60 ? 0 : size * 0.12), clip: c }); };
    p.large = function (t, x, y, size) { const was = p.text; p.text = text; large.apply(this, arguments); p.text = was; note(t, x, y, size, {}, this.width(t, size, { w: 900, sp: -0.05 })); if (/[gjpqy]/.test(t)) boxes[boxes.length - 1].y1 += size * 0.15; };
    p.covered = (x, y, w, h) => { for (let i = boxes.length; i--;) if (Math.min(boxes[i].x1, x + w) > Math.max(boxes[i].x0, x) && Math.min(boxes[i].y1, y + h) > Math.max(boxes[i].y0, y)) boxes.splice(i, 1); };   // (a panel over the page)
    p.text = function (t, x, y, size, col, o) { const w = text.apply(this, arguments); if (String(t).trim()) note(t, x, y, size, o || {}, w); return w; };
}
Object.keys(states).forEach((name) => [false, true].forEach((night) => {
    if (ONLY && name.indexOf(ONLY) < 0 || night && has('day') || !night && has('night')) return;
    const file = name + (night ? '-night' : ''), say = (w) => { bad++; console.log(file + ': ' + w); }, boxes = [];
    UI.setTheme(night ? 'dark' : 'light');
    let cv = null, p = null;
    const s = states[name], f = s.make(), begin = face.salon.begin;
    face.pick = face.info = face.topic = face.link = null; face.sec = 0; face.check = false; face.page = f.st.page; face.id = null;
    face.salon.begin = function () { p = begin.apply(this, arguments); boxes.length = 0; watch(p, boxes); return p; };
    for (let i = 0; i < 5; i++) {                                 // still: everything is where it ends
        cv = new record.Recorder(UI.RW, UI.RH, { textScale: PLACE.scale });
        face.paint(cv, PLACE, Object.assign({ t: 2.2 }, f, { night: night, still: s.still !== false, now: clock += 1000, focus: s.focus || null }));
        if (!i && s.then) s.then(face, f);
    }
    face.salon.begin = begin; n++;
    const r = new RenderClient(APP, { info() {}, warn: console.log, error: console.log }, { file: path.join(OUT, file + '.bin'), native: true });
    r.connect(); r.place(PLACE); r.show(true); r.frame(cv); r.close();
    const keys = {};
    cv.targets.forEach((t) => { if (t.key) { if (keys[t.key]) say('two things are called ' + t.key); keys[t.key] = true; } });
    p.hits.forEach((t) => { if (!t.in && (t.h < 64 || t.w < 48)) say(t.key + ' is only ' + Math.round(t.w) + ' x ' + Math.round(t.h)); });
    const at = face.salon.f;
    if (WHOLE) boxes.forEach((b) => { const x = at.x + b.x0 * at.k; if (x < 104) say('"' + b.t.slice(0, 50) + "\" lies under the car's own < (" + Math.round(x) + ')'); });
    boxes.forEach((b, i) => {
        if (!b.clip && (b.x0 < 20 || b.x1 > 1920 - 20 || b.y0 < 0 || b.y1 > p.h - 4)) say('"' + b.t.slice(0, 50) + '" leaves the page');
        if (b.clip && (b.x1 > b.clip[2] + 1 || b.x0 < b.clip[0] - 1)) say('"' + b.t.slice(0, 50) + '" is cut');
        if (/[\u2013\u2014]/.test(b.t)) say('a long dash in "' + b.t.slice(0, 50) + '"');
        boxes.slice(i + 1).forEach((o) => {
            const hid = (q) => q.clip && (q.y1 > q.clip[3] || q.y0 < q.clip[1]);
            if (b.t.length < 2 && o.t.length < 2 && b.y0 === o.y0) return;       // the digits of a clock, each in its own slot
            if (!hid(b) && !hid(o) && Math.min(b.x1, o.x1) - Math.max(b.x0, o.x0) > 2 && Math.min(b.y1, o.y1) - Math.max(b.y0, o.y0) > 2) say('"' + b.t.slice(0, 40) + '" lies on "' + o.t.slice(0, 40) + '"');
        });
    });
}));
console.log(bad ? bad + ' to repair in ' + n + ' pictures' : n + ' pictures in ' + OUT + ', nothing lies on anything');
process.exit(bad ? 1 : 0);
