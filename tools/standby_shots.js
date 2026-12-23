// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Standby's screenshots: the demo values on a cold evening, every page drawn through the head unit's software path
 * (record.js Recorder played into canvas.js), written to docs/media/p96_standby/, and a GIF of the app working: the
 * menu fading out, a minute passing, the night colour coming, then Glance, Last drive and How to use
 * (tools/frames_to_gif.py, Pillow).
 *
 *   node tools/standby_shots.js [out-dir]
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const RT = path.join(__dirname, '..', 'kit', 'runtime');
const { Recorder, play } = require(path.join(RT, 'record'));
const { Canvas } = require(path.join(RT, 'canvas'));
const UI = require('../lib/ui');
// GARAGE_LAYOUT=standard: the pages as the Standard layout draws them (the car's own title and clock above them)
if (process.env.GARAGE_LAYOUT) UI.setLayout(process.env.GARAGE_LAYOUT);
const M = require('../apps/p96_standby/model');
const P = require('../apps/p96_standby/pages');
const VL = require('../apps/p96_standby/valet');
const CH = require('../apps/p96_standby/charge');
const WX = require('../apps/p96_standby/weather');
const EV = require('../lib/engine');

// --car <id>: the Glance of one demo car of lib/engine.js (the compatibility gallery), nothing else
let argv = process.argv.slice(2), CAR = null;
if (argv[0] === '--car') { CAR = require('../lib/engine').demoCar(argv[1]); argv = argv.slice(2); }
const out = argv[0] || path.join(__dirname, '..', 'docs', 'media', 'p96_standby');
if (!fs.existsSync(out)) fs.mkdirSync(out, { recursive: true });   // Node 8 throws EEXIST despite recursive

const T0 = new Date(2026, 10, 26, 21, 46, 50).getTime();
const drives = M.Demo.drives(T0);
const hist = { outside: [], volts: [] };
for (let k = 59; k >= 0; k--) { const d = M.Demo.values(T0 - k * 10000); hist.outside.push(M.Demo.values(T0).outside + k * 0.03); hist.volts.push(d.volts); }
function values(t) {
    const v = M.Demo.values(t, st.car || CAR);
    if (v.electric) v.charging = CH.demo(t, v.electric);
    // the Weather page: the app's own sample week, or what a shot says it is
    v.weather = Object.assign(WX.demo(t, M.dayKey), st.wx);
    st.tabs = P.tabsOf(!!v.electric, !!st.wx);
    v.outsideHist = hist.outside; v.voltsHist = hist.volts; v.drives = drives; v.book = M.Demo.book(T0, CAR); v.has = (k) => v[k] !== undefined && v[k] !== null;
    // the Valet tab: the app's own demo log (valet.js demo, an afternoon at a garage)
    v.valet = VL.demo(T0).report();
    // the parking note as the app's demo has it (main.js park()): a Parked here card on Glance, the note on the Clock once written
    v.parked = st.parkNote === undefined ? null : { at: T0 - 25 * 60000, km: 14.2, text: st.parkNote };
    return v;
}
const st = { page: 'main', tab: 0, topic: 0, settings: Object.assign({}, P.DEFAULTS, { demo: 'on' }), status: 'LIVE', statusColor: 'ok',
    demo: true, now: T0, menuA: 1, nightP: 0 };   // the shots are demo data: Demo data On, the DEMO pill and the DEMO mark on every card (D26)
// Settings, Send a report: the flow as the app makes it (lib/report.js), on the app's own app.json
const SET = st.settings;
st.report = new (require('../lib/report').Flow)(() => ({ spec: require('../apps/p96_standby/app.json'), get: () => undefined }));
const act = { tab() {}, help() {}, settings() {}, back() {}, topic() {}, set() {}, wake() {}, demoOff() {} };

// what the search answers for "Zell" (names only; the page draws nothing else of them)
const WX_PLACES = [['Zell am See', 'Salzburg, Austria'], ['Zell am Ziller', 'Tyrol, Austria'], ['Zell', 'Rheinland-Pfalz, Germany'], ['Zell im Wiesental', 'Baden-Wurttemberg, Germany'], ['Zella-Mehlis', 'Thuringia, Germany']]
    .map((p) => ({ name: p[0], area: p[1], lat: 0, lon: 0 }));
// picking the wheel key (lib/keypage.js): one was held and seen
const KEYS = (function () {
    const WK = require('../lib/wheelkey'), { KeyPage } = require('../lib/keypage');
    const kp = new KeyPage({ hold: { supported: true, ready: () => true, watch() {} }, app: 'p96_standby', key: () => WK.CANCEL, save() {}, table: { tmp: os.tmpdir() } });
    kp.open('pick'); kp.heard = true; kp.w.state = 'done'; kp.w.key = { at: 8, down: [1], rest: 0 };
    return kp;
})();
function frame(t, popup) {
    if (global.CF) global.CF.tabs = () => [P.tabsOf(!!st.car, !!st.wx), st.tab, st.page];
    const rec = UI.shotRec(Recorder);
    const v = values(st.now);
    P.draw(rec, v, st, t, act);
    if (popup) UI.infoPopup(rec, popup, t);
    const cv = new Canvas(UI.RW, UI.RH + UI.SHOT_EXTRA);
    play(rec.words(), cv);
    return { rec: rec, png: cv.png(9) };
}
const settle = () => { const e = Date.now() + 520; while (Date.now() < e) { /* the springs jump to their target after 500 ms */ } };
// SHOTS_ONLY=weather,help: only those pages, no GIF
const ONLY = (process.env.SHOTS_ONLY || '').split(',').filter(Boolean);
function shot(name, set, t, popup) {
    if (ONLY.length && ONLY.indexOf(name) < 0) return null;
    settle();
    Object.assign(st, { page: 'main', tab: 0, menuA: 1, nightP: 0, now: T0 + 60000, settings: SET, parkNote: undefined, car: null, wx: null, wxEdit: null, wxFind: null, wxNet: null, keys: null, moving: false }, set);
    frame(t || 0, popup);     // one frame first: the page sets how far the side menu is in, the next frame draws it so
    if (st.wxEdit || st.wxNet || st.keys) settle();     // a dialog fades in
    const r = frame(t || 0, popup);
    fs.writeFileSync(path.join(out, name + '.png'), r.png);
    if (!popup && st.page === 'main' && st.menuA > 0.5 && !r.rec.targets.some((q) => q.key === 'p96tab0' || q.key === 'p96rail|0' || q.key === 'sbwake')) console.warn(name + ': no tab targets (the side menu is drawn by the car frame here)');
    return r;
}

if (CAR) { shot('glance', { tab: 1 }); console.log(CAR.id + ': glance in ' + out); process.exit(0); }
const files = [
    shot('clock', {}),
    shot('clock-quiet', { menuA: 0 }),
    shot('night', { menuA: 0, nightP: 1 }),
    shot('night-seconds', { menuA: 0, nightP: 1, settings: Object.assign({}, st.settings, { under: 'both', secs: 'secs', bright: 25 }) }),
    shot('glance', { tab: 1 }),
    shot('glance-parked', { tab: 1, parkNote: '' }),
    shot('clock-parked', { parkNote: 'Level -2, spot B14, by the lifts' }),
    shot('drive', { tab: 2 }),
    shot('trips', { tab: 3 }),
    shot('popup-trips', { tab: 3 }, 4.2, P.INFO.trips),
    shot('valet', { tab: 4 }),
    shot('charging', { tab: 6, car: EV.demoCar('phev') }),
    shot('charging-ev', { tab: 6, car: EV.demoCar('ev') }),
    shot('popup-charging', { tab: 6, car: EV.demoCar('ev') }, 2.4, P.INFO.charging),
    shot('weather', { tab: 6, wx: { auto: true } }),
    shot('weather-place', { tab: 6, wx: {}, wxEdit: { text: 'Zell' }, wxFind: { found: WX_PLACES } }, 2),
    shot('popup-weather', { tab: 6, wx: {} }, 2.4, P.INFO.weather),
    shot('help', { page: 'help' }, 2.2),
    shot('settings', { page: 'settings' }),
    shot('key', { page: 'settings', keys: KEYS }),
    shot('popup', { tab: 1 }, 2.4, P.INFO.outside),
];

if (ONLY.length) { console.log(out + ': ' + ONLY.join(', ')); process.exit(0); }

// the GIF: 8 frames a second
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sbshots-'));
let k = 0;
const put = (t, popup) => fs.writeFileSync(path.join(tmp, ('000' + k++).slice(-4) + '.png'), frame(t, popup).png);
Object.assign(st, { page: 'main', tab: 0, menuA: 1, nightP: 0, now: T0, settings: SET, car: null });
for (let i = 0; i < 8; i++) put(i / 8);                                         // the clock with its menu
for (let i = 0; i <= 4; i++) { st.menuA = 1 - i / 4; put(1 + i / 8); }          // the menu fades out
for (let i = 0; i < 6; i++) { st.now = T0 + i * 2500; put(2 + i / 8); }         // 21:46 becomes 21:47, nothing moves
for (let i = 0; i <= 5; i++) { st.nightP = i / 5; put(3 + i / 8); }             // night comes
for (let i = 0; i < 3; i++) put(4.2 + i / 8);
st.menuA = 1; st.nightP = 0;
// the pages held most of a second each, the popup and How to use as long: 58 frames keep the GIF under 3 MB
// (the pages grew since December 12 and the Valet tab came; 92 and then 69 frames went over)
[1, 2, 3, 4].forEach((tab) => { st.tab = tab; for (let i = 0; i < 5; i++) put(i / 8); });
st.tab = 1;
for (let i = 0; i < 5; i++) put(i / 8, P.INFO.outside);
st.page = 'help';
for (let i = 0; i < 5; i++) put(i / 8);
const gif = path.join(out, 'standby.gif');
execFileSync(process.env.PYTHON || 'python3', [path.join(__dirname, 'frames_to_gif.py'), tmp, gif, '8'], { stdio: 'inherit', timeout: 300000 });
fs.readdirSync(tmp).forEach((n) => fs.unlinkSync(path.join(tmp, n)));
fs.rmdirSync(tmp);
const size = fs.statSync(gif).size;
if (size > 3 * 1024 * 1024) throw new Error('standby.gif is ' + (size >> 10) + ' KiB, over 3 MB');
console.log('%s: %d pages and standby.gif (%d frames, %d KiB)', out, files.length, k, size >> 10);
