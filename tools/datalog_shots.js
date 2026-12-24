// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Pictures of Datalog's pages, quick: every page of the demo car drawn by the app's own pages (apps/p96_datalog/pages.js)
 * through the head unit's software path, on a clock of its own, one PNG each. For looking at a layout and for the fit
 * check; the README media and the films still come from tools/datalog_preview.js, which takes more than ten minutes.
 *
 *   node tools/datalog_shots.js [out-dir]                  every page as PNG (default .stage/datalog-shots)
 *   node tools/datalog_shots.js --car <id> [out-dir]       the pages of one demo car of lib/engine.js
 *   SHOTS_ONLY='^(now|cockpit)$'                           some pictures alone, by name
 *   node -r ./tools/carframe.js -r ./tools/fits.js tools/datalog_shots.js <out-dir>     in the car's frame, with the fit check
 *
 * A picture's name is its page's name in small letters, spaces as dashes (lap-times.png); settings.png and help.png too.
 * At the end it times a frame of each page (record only).
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const RT = path.join(ROOT, 'kit', 'runtime');
const { Recorder, play } = require(path.join(RT, 'record'));
const { Canvas } = require(path.join(RT, 'canvas'));

// the clock: every Date.now() in the app, the kit and lib/ui.js reads this
const START = new Date(2026, 10, 26, 18, 40, 0).getTime();
let VT = START;
const realNow = Date.now;
Date.now = () => VT;

const UI = require('../lib/ui');
if (process.env.GARAGE_LAYOUT) UI.setLayout(process.env.GARAGE_LAYOUT);
if (process.env.GARAGE_THEME) UI.setTheme(process.env.GARAGE_THEME);
const APP = path.join(ROOT, 'apps', 'p96_datalog');
const { Model } = require(path.join(APP, 'model'));
const P = require(path.join(APP, 'pages'));

let argv = process.argv.slice(2), CAR = null;
if (argv[0] === '--car') { CAR = argv[1]; argv = argv.slice(2); }
const out = path.resolve(argv[0] || path.join(ROOT, '.stage', 'datalog-shots'));
fs.mkdirSync(out, { recursive: true });
const ONLY = process.env.SHOTS_ONLY ? new RegExp(process.env.SHOTS_ONLY) : null;

const values = { demo: 'on', demoCar: CAR || 'b48', dscButtons: true };
const settings = { get: (k) => values[k], set: (k, v) => { values[k] = v; } };
const m = new Model({ settings, demo: () => true });
const { Stability } = require(path.join(APP, 'stability'));
m.ds = new Stability({ log: { info() {}, warn() {} }, demo: () => true, on: () => values.dscButtons === true, write: () => null, car: () => null });
m.report = new (require('../lib/report').Flow)(() => ({ spec: require(path.join(APP, 'app.json')), get: () => undefined }));
// the side menu in the car frame (tools/carframe.js preloaded): the black look's groups, else the list of pages
if (global.CF) global.CF.tabs = () => (UI.look.black && P.groupsFor ? [P.groupsFor(m), P.TABS.indexOf(m.ui.page), m.ui.view, 'groups', P.menuOpt ? P.menuOpt(m) : null] : (() => { const t = P.tabsFor(m); return [t, t.indexOf(m.ui.page), m.ui.view]; })());

/** Move the clock by ms, stepping the model every 50 ms as the app does. */
function run(ms) { const end = VT + ms; while (VT < end) { VT += 50; m.tick(VT); } }
function frame() { const rec = UI.shotRec(Recorder); P.draw(rec, m, (VT - START) / 1000); return rec; }
function png(rec, file) { const cv = new Canvas(UI.RW, UI.RH + UI.SHOT_EXTRA); play(rec.words(), cv); fs.writeFileSync(file, cv.png(9)); }
/** Let the glides settle (frames at 60 fps for ms), then save a PNG. */
function shot(name, setup, settle) {
    if (ONLY && !ONLY.test(name)) return;
    UI.closeInfo();
    m.ui.view = 'main';
    if (setup) setup();
    const end = VT + (settle == null ? 900 : settle);
    while (VT < end) { VT += 16; m.tick(VT); frame(); }
    png(frame(), path.join(out, name + '.png'));
    console.log(name);
}
const fileOf = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-');

// the demo drives for a while first: a run in the log, some laps, warm oil
run(Number(process.env.SHOTS_WARM_MS) || 90000);
// SHOTS_COLD=1: a cold engine for the Warm-up picture (the demo starts warm)
if (process.env.SHOTS_COLD === '1' && m.demo) { m.demo.oil = 34; m.demo.coolant = 52; m.demo.gearbox = 28; run(400); }
const tabs = P.tabsFor(m);
tabs.forEach((n) => shot(fileOf(n), () => { m.ui.page = n; }));
// the views inside the pages (SHOTS_ONLY picks them by these names)
const view = (name, setup, undo, settle) => { try { shot(name, setup, settle); } catch (e) { console.log(name + ' not drawn: ' + e.message); } try { undo(); } catch (e) { /* nothing to put back */ } };
view('runs-brakes', () => { m.ui.page = 'Runs'; m.ui.runsView = 'brakes'; }, () => { m.ui.runsView = null; });
view('runs-rolling', () => { m.ui.page = 'Runs'; m.ui.runsView = 'rolling'; }, () => { m.ui.runsView = null; });
view('runs-lights', () => { m.ui.page = 'Runs'; m.lights.arm(VT, m.setting('lightsKind')); m.lights.tick = () => {}; m.lights.phase = 'hold'; m.lights.lit = 3; }, () => { delete m.lights.tick; m.lights.cancel(); });
view('temps-before-after', () => { m.ui.page = 'Temps'; m.ui.tempsView = 'ba'; }, () => { m.ui.tempsView = null; });
view('drift-slides', () => { m.ui.page = 'Drift'; m.ui.drift = 'list'; }, () => { m.ui.drift = null; });
view('log-run', () => { m.ui.page = 'Log'; const r = m.log().runs; m.ui.logSession = 0; m.ui.logRun = r[r.length - 1].at; }, () => { m.ui.logRun = null; });
view('log-splits', () => { m.ui.page = 'Log'; const r = m.log().runs; m.ui.logRun = r[r.length - 1].at; m.ui.logSplits = true; }, () => { m.ui.logRun = null; m.ui.logSplits = false; });
view('log-compare', () => { m.ui.page = 'Log'; m.ui.logCompare = true; }, () => { m.ui.logCompare = false; });
// Clips with two clips to pick from: made here, in memory only, taken out again after the picture
view('clips-replay', () => {
    const st = m.clipRecorder().store, now = +m.date(), mk = (ago, reason) => {
        const t = [], ch = { speed: [], rpm: [], gLong: [], gLat: [], boost: [] };
        for (let i = 0; i <= 600; i++) { const s = i / 10, br = s > 48 && s < 52; t.push(i * 100); ch.speed.push(br ? 118 - (s - 48) * 24 : s < 48 ? 60 + s * 1.2 : 22 + (s - 52) * 3); ch.rpm.push(2200 + 900 * Math.sin(s / 4)); ch.gLong.push(br ? -0.82 : 0.05); ch.gLat.push(0.12 * Math.sin(s / 3)); ch.boost.push(br ? 0 : 0.4 + 0.3 * Math.sin(s / 5)); }
        const c = { at: now - ago, reason: reason, start: now - ago - 50000, step: 100, t: t, ch: ch };
        st.clips.push(c); return c;
    };
    m.__shotClips = [mk(26 * 3600e3, 'high g'), mk(40 * 60e3, 'hard brake')];
    m.ui.page = 'Clips'; m.ui.clipAt = null; m.ui.clipPlay = { run: false, from: 50.5, t: 0 };
    m.ui.clipAt = m.__shotClips[1].at;
}, () => { const st = m.clipRecorder().store; m.__shotClips.forEach((c) => { const i = st.clips.indexOf(c); if (i >= 0) st.clips.splice(i, 1); }); m.ui.clipAt = null; m.ui.clipPlay = null; });
view('fuel-stations', () => { m.ui.page = 'Fuel mix'; m.ui.fuelView = 'stations'; }, () => { m.ui.fuelView = null; });
view('bottleneck-pull', () => { m.ui.page = 'Bottleneck'; m.ui.bnView = 'pull'; }, () => { m.ui.bnView = null; });
view('engine-facts', () => { m.ui.page = 'Engine'; m.ui.engFacts = true; }, () => { m.ui.engFacts = false; });
// what opens over a page: the Cockpit's dialogs, the warnings before a setting that writes, a QR
view('cockpit-arrange', () => { m.ui.page = 'Cockpit'; m.ui.carr = true; }, () => { m.ui.carr = false; });
view('cockpit-rename', () => { m.ui.page = 'Cockpit'; m.ui.cname = { i: 0, text: 'Set 1' }; }, () => { m.ui.cname = null; });
view('cockpit-edit', () => { m.ui.page = 'Cockpit'; m.ui.cedit = 0; }, () => { m.ui.cedit = null; });
view('runs-brakes-qr', () => { m.ui.page = 'Runs'; m.ui.runsView = 'brakes'; m.ui.brakesQr = true; }, () => { m.ui.runsView = null; m.ui.brakesQr = false; });
view('xdrive-warning', () => { m.ui.view = 'settings'; m.ui.xwarn = true; }, () => { m.ui.xwarn = false; });
view('dsc-warning', () => { m.ui.view = 'settings'; m.ui.dwarn = true; }, () => { m.ui.dwarn = false; });
shot('settings', () => { m.ui.view = 'settings'; });
shot('help', () => { m.ui.view = 'help'; m.ui.topic = 0; }, 2600);
m.ui.view = 'main';

if (process.env.QUICK !== '1') {
    const ms = tabs.map((n) => {
        m.ui.page = n; for (let i = 0; i < 30; i++) { VT += 16; m.tick(VT); frame(); }
        const t0 = realNow(); for (let i = 0; i < 100; i++) { VT += 16; frame().words(); }
        return n + ' ' + ((realNow() - t0) / 100).toFixed(2);
    });
    console.log('ms per frame (record only): ' + ms.join(', '));
}
