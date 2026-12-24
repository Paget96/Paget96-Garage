// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Draws Datalog (apps/p96_datalog) on demo data through the head unit's software path (record.js Recorder played
 * into canvas.js), on a clock of its own, so the pages, the popups and the motion come out the same every time:
 *
 *   <out>/<page>.png                       every page, the info popups, How to use, Settings (default .stage/datalog-preview)
 *   <frames>/<gif>/NNNN.png               the frames of the GIFs (tools/frames_to_gif.py turns them into GIFs)
 *
 *   node tools/datalog_preview.js [media dir] [frames dir]
 *   node tools/datalog_preview.js --gifs [frames dir]      only the frames of the films live, drift and laps (tools/films.py)
 *   node tools/datalog_preview.js --popups                 only the check that every info text fits its popup, no pictures
 *
 * Every frame is drawn the way the app draws it (pages.js draw()); the clock only moves the demo and the glides. It also
 * fails when an info text is too long for its popup. The README media come from here too (the emulator capture,
 * datalog_emu_capture.py, still taps the old tab bar).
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
Date.now = () => VT;

const UI = require('../lib/ui');
// GARAGE_LAYOUT=standard: the pages as the Standard layout draws them (the car's own title and clock above them)
if (process.env.GARAGE_LAYOUT) UI.setLayout(process.env.GARAGE_LAYOUT);
const APP = path.join(ROOT, 'apps', 'p96_datalog');
const { Model } = require(path.join(APP, 'model'));
const P = require(path.join(APP, 'pages'));
const { INFO } = require(path.join(APP, 'info'));

// --car <id>: the pages of one demo car of lib/engine.js (the compatibility gallery), no film frames
let argv = process.argv.slice(2), CAR = null;
if (argv[0] === '--car') { CAR = argv[1]; argv = argv.slice(2); }
// --popups: only the check that every info text fits its popup, in seconds (the full run takes more than ten minutes)
const POPUPS = argv[0] === '--popups';
if (POPUPS) argv = argv.slice(1);
const GIFS = argv[0] === '--gifs';
if (GIFS) argv[0] = undefined;
// --subviews [dir]: only the views behind a button (Brakes, its QR code, a run's splits and GPS meter), in a minute
const SUBS = argv[0] === '--subviews';
if (SUBS) argv = argv.slice(1);
const media = path.resolve(argv[0] || path.join(ROOT, '.stage', 'datalog-preview'));
const framesDir = path.resolve(argv[1] || path.join(ROOT, '.stage', 'datalog-frames'));
fs.mkdirSync(media, { recursive: true });

const values = { demo: 'on', demoCar: CAR || 'b48' };
const settings = { get: (k) => values[k], set: (k, v) => { values[k] = v; } };
const m = new Model({ settings, demo: () => true });
const { Stability } = require('../apps/p96_datalog/stability');
m.ds = new Stability({ log: { info() {}, warn() {} }, demo: () => true, on: () => values.dscButtons === true, write: () => null, car: () => null });
values.dscButtons = true;
// the side menu in the car frame (tools/carframe.js preloaded)
if (global.CF) global.CF.tabs = () => { const t = P.tabsFor(m); return [t, t.indexOf(m.ui.page), m.ui.view]; };
// Settings, Send a report: the flow as the app makes it (lib/report.js), on the app's own app.json
m.report = new (require('../lib/report').Flow)(() => ({ spec: require('../apps/p96_datalog/app.json'), get: () => undefined }));

/** Move the clock by ms, stepping the model every 50 ms as the app does. */
function run(ms) { const end = VT + ms; while (VT < end) { VT += 50; m.tick(VT); } }
/** Draw one frame now into a Canvas. */
function frame() {
    // the car's height with the room the other shots tools give (UI.shotRec): the cards end on the picture
    const rec = UI.shotRec(Recorder);
    P.draw(rec, m, (VT - START) / 1000);
    const cv = new Canvas(UI.RW, UI.RH + UI.SHOT_EXTRA);
    play(rec.words(), cv);
    return { cv, rec };
}
/** Let the glides settle (frames at 60 fps for ms), then save a PNG. */
function shot(name, settle) {
    const end = VT + (settle == null ? 600 : settle);
    while (VT < end) { VT += 16; m.tick(VT); frame(); }
    const f = frame();
    fs.writeFileSync(path.join(media, name + '.png'), f.cv.png(9));
    return f.rec;
}
/** Press the target named key in the frame now (as a tap would). */
function press(key) {
    const rec = UI.shotRec(Recorder);
    P.draw(rec, m, (VT - START) / 1000);
    const q = rec.targets.filter((x) => x.key === key)[0];
    if (!q) throw new Error('no target ' + key + ' (have ' + rec.targets.map((x) => x.key).join(', ') + ')');
    q.run();
}

/* ---------- every info text fits its popup (lib/ui.js popupSize, which makes room for a long one) ---------- */

{
    const rec = UI.shotRec(Recorder), long = Object.keys(INFO).filter((k) => UI.popupOver(rec, INFO[k]) > 0).map((k) => k + ' (' + Math.round(UI.popupOver(rec, INFO[k])) + ' px too long)');
    if (long.length) throw new Error('info text too long for its popup: ' + long.join(', '));
    if (POPUPS) { console.log('%d info texts fit their popups', Object.keys(INFO).length); process.exit(0); }
}

/* ---------- film frames: how they are made, and the pages with a film of their own ---------- */

function frames(name, fps, ms, script, fast) {
    const dir = path.join(framesDir, name);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const step = 1000 / fps, n = Math.round(ms / step);
    let k = 0;
    for (let i = 0; i < n; i++) {
        if (script) script(i * step);
        // 60 fps between the frames kept, so the motion is what the car shows
        const end = VT + step * (fast || 1);
        while (VT < end) { VT += 16; m.tick(VT); }
        fs.writeFileSync(path.join(dir, String(k++).padStart(4, '0') + '.png'), frame().cv.png(1));
    }
    return n;
}
/** Drift: a slide with a change of side, as fast as it happens. */
function gifDrift() {
    m.ui.page = 'Drift';
    while (m.demo.phase === 'skid') run(50);
    while (m.demo.phase !== 'skid') run(50);
    for (let i = 0; i < 48; i++) { VT += 16; m.tick(VT); frame(); }
    console.log('drift %d', frames('drift', 25, 8000));
}
/** Laps: from the last lap's end through most of the next one, ten times as fast, then the lap times. */
function gifLaps() {
    m.ui.page = 'Laps';
    for (let i = 0, v = null; i < 24000 && !(v && v.running && m.laps().laps.length >= 3 && v.s < 0.02 * m.laps().track.len); i++) { run(50); v = m.laps().view(m.lapNow()); }
    console.log('laps %d', frames('laps', 25, 11500, (ms) => { if (ms >= 8800) m.ui.page = 'Lap times'; }, 10));
}

/** The film of the app (tools/films.py): Now, the Cockpit, its tile editor, Boost. */
function filmLive() {
    const at = (n) => () => { m.ui.page = P.tabsFor(m).filter((t) => t.toLowerCase() === n)[0]; };
    const plan = [[0, at('now')], [3000, at('cockpit')], [6500, () => { m.ui.cedit = 0; }], [9000, () => { m.ui.cedit = null; }], [9400, at('boost')]];
    let i = 0;
    return frames('live', 25, 12400, (ms) => { while (i < plan.length && plan[i][0] <= ms) plan[i++][1](); });
}

/* ---------- screenshots ---------- */

if (!CAR) values.clipRec = 'on';         // Clip recording on for the Clips page (off again before Settings)
run(5 * 60000);                         // five minutes of demo: a few runs, warm fluids, ten minutes of nothing yet
if (!CAR) {
    // the demo never brakes past the 0.8 g trigger, so its hardest stop is marked by hand: one clip for the Clips page
    let n = 0;
    while (!(m.v.gLong < -0.6) && n++ < 3600) run(50);
    m.demoClipRec.event(VT, 'hard brake');
    while (m.demoClipRec.pending) run(250);
}
if (GIFS) { filmLive(); m.ui.cedit = null; gifDrift(); gifLaps(); process.exit(0); }
// wait for the moment a run has just ended and the car stands again
while (m.log().state !== 'ready') run(250);
if (CAR) {
    const tabs = P.tabsFor(m), shots = [];
    tabs.forEach((tab) => { m.ui.page = tab; shot(tab.toLowerCase()); shots.push(tab.toLowerCase()); });
    if (tabs.indexOf('Boost') >= 0) {
        m.ui.page = 'Boost'; UI.openInfo(INFO.boost); shot('popup-boost', 3200); UI.closeInfo(); run(400); shots.push('popup-boost');
        if (m.has('wastegate')) { UI.openInfo(INFO.wastegate); shot('popup-wastegate', ((5.5 - ((VT - START) / 1000) % 9) + 18) % 9 * 1000); UI.closeInfo(); shots.push('popup-wastegate'); }
    }
    m.ui.view = 'settings'; shot('settings'); shots.push('settings');
    console.log(CAR + ': ' + shots.length + ' pictures in ' + media + ' (' + shots.join(', ') + ')');
    process.exit(0);
}
/** The views behind a button: Brakes and its QR code, a run opened in the Log with its splits, then its GPS meter and QR code. */
function subviews() {
    m.ui.page = 'Runs'; m.ui.runsView = 'brakes'; shot('brakes');
    m.ui.brakesQr = true; shot('brakes-qr'); m.ui.brakesQr = false; m.ui.runsView = 'runs';
    m.ui.page = 'Log'; m.ui.logSession = 0;
    const r = require(path.join(APP, 'maths')).sessions(m.log().runs)[0].runs;
    m.ui.logRun = r[Math.min(1, r.length - 1)].at;
    m.ui.logSplits = true; shot('log-run-splits'); m.ui.logSplits = 'meter'; shot('log-run-meter'); m.ui.logSplits = 'qr'; shot('log-run-qr');
    m.ui.logSplits = false; m.ui.logRun = null;
    // the Engine page with the engine off, as in the photo from his car (2026-12-23), then running, then a capture's list
    {
        const D = require(path.join(APP, 'dme')).DIDS, off = { '580F': ['A0', 72], '59D4': ['38 9A', 66], '4A2D': ['32 91', 1.011], '4201': ['64 C6', 100.8], '4AB0': ['6A 10', 1.061], '5891': ['00 00', 0], '5814': ['00 00', 0], '5896': ['20 81', 559], '5927': ['00', 0], '4AAB': ['FF FF', null], '554C': ['00', 0], '5889': ['FF FF', null] };
        const rows = Object.keys(D).map((k) => (off[k] ? { id: k, name: D[k].name, raw: off[k][0].split(' ').map((h) => parseInt(h, 16)), value: off[k][1], why: off[k][1] === null ? 'out of range' : null } : { id: k, name: D[k].name, raw: null, value: null, why: 'refused', code: 0x31 }));
        const view = m.engineView, capture = m.capture, demo = m.isDemo;
        m.ui.page = 'Engine'; m.isDemo = () => false;
        m.capture = { start() {}, stop() {}, view: () => ({ state: 'done', left: 0, rows: Array.from({ length: 34 }, (q, i) => ({ key: 'CDS.statusEngineSpeed' + i + '.actualValueRPMEngineCrankshaft', first: 800 + i, min: 790, max: 905, texts: [], count: 150 })) }) };
        m.engineView = () => ({ state: 'LIVE', rows: rows, engineOff: true }); shot('engine-off');
        m.engineView = () => ({ state: 'NO ANSWER', rows: rows.map((r, i) => (i % 3 ? r : Object.assign({}, r, { raw: null, value: null, why: ['no answer', 'busy', 'not on this car', 'left out', 'reading'][i / 3] }))) }); shot('engine-why');
        m.ui.engCap = true; shot('engine-capture'); m.ui.engCap = false;
        m.engineView = view; m.capture = capture; m.isDemo = demo;
        UI.openInfo(INFO.engineUnit); shot('popup-engine', 900); UI.closeInfo(); run(400);
    }
    // Car facts, a view behind a button of the Engine page (its switch on only for these)
    values.carFacts = true; m.ui.page = 'Engine'; shot('engine-facts-button');
    m.ui.engFacts = true; shot('car-facts-off');
    {
        const v = { count: 591, wrong: null, answered: 31, refused: 6, asked: 39, left: 2, signals: 64, size: 384000, keys: null };
        m.facts = { view: () => v, keys: () => {} }; shot('car-facts');
        v.keys = 74; shot('car-facts-keys');
    }
    UI.openInfo(INFO.facts); shot('popup-facts', 900); UI.closeInfo(); run(400);
    m.facts = null; m.ui.engFacts = false; values.carFacts = false;
    // xDrive by a held wheel key: the settings as they stand, on, on a car without the list, and the windows of it
    {
        const had = { xd: m.xd, page: m.keyPage }, KP = require('../lib/keypage').KeyPage;
        const xd = (text) => ({ on: true, dscName: () => null, view: () => ({ text: text, off: false }), cancelConfirm() {}, confirmOff() {} });
        const rows = () => { UI.settingsShow('xDrive'); m.ui.view = 'settings'; };
        rows(); shot('settings-xdrive');
        m.ui.xwarn = true; shot('xdrive-warning'); m.ui.xwarn = false;
        m.ui.keyName = 'Wheel key 12-4'; m.xd = xd('DSC DSC_G20. Hold the key 4 s while stopped in P, engine off, ignition on. Back at the next ignition. xDrive: normal.'); rows(); shot('settings-xdrive-on');
        m.ui.keyTaken = 'Exhaust'; rows(); shot('settings-xdrive-taken'); m.ui.keyTaken = null;
        m.xd = xd('This car does not list its wheel keys: xDrive cannot be switched from here.'); rows(); shot('settings-xdrive-nolist');
        m.keyPage = new KP({ hold: { supported: false, ready: () => true, watch() {} }, app: 'p96_datalog', key: () => null, save() {}, now: () => 0, other: 'xDrive is switched only by a wheel key, so it stays as it is in this car. Nothing is sent.' });
        m.keyPage.open('try'); shot('xdrive-key-nolist'); m.keyPage.close();
        m.ui.xmsg = { ask: true, dsc: 'DSC_G30N' }; shot('xdrive-ask'); m.ui.xmsg = null;
        m.xd = had.xd; m.keyPage = had.page; m.ui.keyName = null; m.ui.view = 'main';
    }
}
if (SUBS) { m.ui.page = 'Efficiency'; shot('efficiency'); m.ui.page = 'Temps'; shot('temps'); subviews(); process.exit(0); }
const pages = P.TABS.map((x) => x.toLowerCase());
const page = (name) => P.TABS[pages.indexOf(name)];
// file names without spaces ('Fuel mix' is fuel-mix.png)
pages.forEach((name) => { m.ui.page = page(name); shot(name.replace(/ /g, '-')); });
values.clipRec = 'off';
// the lap timer with the car past the middle of a lap that is ahead of the best one
m.ui.page = 'Laps';
for (let i = 0, v = null; i < 12000 && !(v && v.running && v.s > 0.3 * m.laps().track.len && v.s < 0.65 * m.laps().track.len && v.delta < -0.05); i++) { run(50); v = m.laps().view(m.lapNow()); }
shot('laps', 300);
m.ui.page = 'Lap times'; shot('lap-times', 300);
// Drift in the middle of a slide, the Cockpit with the tiles made of it, the start lights before and after the start
m.ui.page = 'Drift';
while (m.demo.phase === 'skid') run(50);
while (!(m.demo.phase === 'skid' && m.demo.phaseT > 5.6)) { run(50); if (m.demo.phase === 'skid') frame(); }
shot('drift', 300);
{
    const S = P.sets(m), k = S.add();
    S.setTiles(k, ['wheels', 'slip', 'power', 'speed', 'g', 'torque']);
    m.ui.page = 'Cockpit';
    while (!(m.demo.phase === 'skid' && m.demo.phaseT > 1.7)) run(50);
    shot('cockpit-drift', 300);
    S.remove(k); S.select(0);
}
m.ui.page = 'Runs';
while (!(m.log().state === 'ready' && m.demo.phase === 'idle')) run(50);
press('dllights');
while (m.lights.phase !== 'hold') run(50);
shot('start-lights', 100);
while (m.lights.phase !== 'done') { run(16); frame(); }
shot('start-lights-done', 400);
m.lights.cancel();
while (m.log().state !== 'ready') run(250);
// a run opened in the Log
m.ui.page = page('log');
const ses = require(path.join(APP, 'maths')).sessions(m.log().runs);
m.ui.logSession = 0; m.ui.logRun = ses[0].runs[1].at;
shot('log-run');
m.ui.logRun = null;
subviews();
m.ui.page = page('log');
// A and B picked in the Log, then compared right there
m.ui.cmpA = ses[0].runs[0].at; m.ui.cmpB = ses[0].runs[ses[0].runs.length - 1].at;
shot('log-ab');
m.ui.logCompare = true; shot('compare'); m.ui.logCompare = false;
// the info popups
[['boost', 'boost', 'popup-boost', 3200], ['charge', 'correction', 'popup-charge', 900], ['correction', 'correction', 'popup-correction', 2200],
    ['tyresNow', 'tyres', 'popup-tyres', 2600], ['run', 'now', 'popup-run', 2500], ['dyno', 'dyno', 'popup-dyno', 4800], ['wastegate', 'boost', 'popup-wastegate', 4700]].forEach((p) => {
    // (the wastegate popup is caught at the target, its flap part open: 5.5 s into its 9 s cycle)
    const settle = p[0] === 'wastegate' ? ((5.5 - ((VT - START) / 1000) % 9) + 18) % 9 * 1000 : p[3];
    m.ui.page = page(p[1]); UI.openInfo(INFO[p[0]]); shot(p[2], settle); UI.closeInfo(); run(400);
});
// How to use and Settings (topic 0 is Warm-up)
m.ui.view = 'help'; m.ui.topic = 0; shot('help', 2600);
m.ui.topic = require(path.join(APP, 'info')).TOPICS.findIndex((tp) => tp.title === 'Boost'); shot('help-boost', 3000);
m.ui.view = 'settings'; shot('settings');
m.ui.view = 'main'; m.ui.page = 'Now';
// Warm-up after a cold start: the demo's fluids set cold, 40 s of warming for the pace, then put back as they were
{
    const d = m.demo, kept = { oil: d.oil, coolant: d.coolant, gearbox: d.gearbox };
    m.warmTrack.reset(); d.oil = 25; d.coolant = 40; d.gearbox = 18;
    m.ui.page = 'Warm-up'; run(40000); shot('warm-up-cold');
    UI.openInfo(INFO.warmLimit); shot('popup-warm-limit', 4200); UI.closeInfo(); run(400);
    UI.openInfo(INFO.warmEta); shot('popup-warm-eta', 3600); UI.closeInfo(); run(400);
    UI.openInfo(INFO.warmAdvice); shot('popup-warm-advice', 2000); UI.closeInfo(); run(400);
    Object.assign(d, kept); m.warmTrack.reset(); run(2000);
    m.ui.view = 'main'; m.ui.page = 'Now';
}

/* ---------- film frames ---------- */

gifDrift(); gifLaps();
// the walk through: a run from READY on the Runs page, then the other pages
while (m.log().state !== 'ready') run(250);
m.ui.page = 'Runs';
const go = (name) => () => { m.ui.page = page(name); };
const plan = [[0, go('now')], [3500, go('runs')], [17500, go('dyno')], [20000, go('correction')], [22500, go('boost')],
    [25000, () => { UI.openInfo(INFO.boost); }], [30000, () => { UI.closeInfo(); }], [30600, go('tyres')], [33000, go('temps')],
    [35500, go('log')], [38000, () => { m.ui.logCompare = true; }]];
let next = 0;
const nDemo = frames('demo', 25, 41000, (ms) => { while (next < plan.length && plan[next][0] <= ms) { plan[next][1](); next++; } });
m.ui.page = page('boost');
UI.openInfo(INFO.boost);
const nPop = frames('popup-boost', 25, 8000);
UI.closeInfo(); run(400);
m.ui.view = 'help'; m.ui.topic = 0;
const nHelp = frames('help', 12, 10000, (ms) => { m.ui.topic = Math.min(7, Math.floor(ms / 1250)); });
m.ui.view = 'main';
console.log('live %d', filmLive());
console.log('%s: %d screenshots; frames in %s (demo %d, popup-boost %d, help %d)', media, pages.length + 10, framesDir, nDemo, nPop, nHelp);
