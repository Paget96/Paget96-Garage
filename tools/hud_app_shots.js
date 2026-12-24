// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The HUD app's own screen on the demo drive, every page through the head unit's software path:
 *   node tools/hud_app_shots.js [out-dir]            the pages, and by day and by night sport.png (the sport layouts), values.png (Arc, Horizon, Frame) and layouts.png
 *                                                    (Drive, Track, Turn, Minimal)
 *   node tools/hud_app_shots.js frames <dir>         12 s of the HUD page, 25 frames a second (tools/films.py)
 */
const fs = require('fs');
const path = require('path');
const RT = path.join(__dirname, '..', 'kit', 'runtime');
const { Recorder, play } = require(path.join(RT, 'record'));
const { Canvas } = require(path.join(RT, 'canvas'));
const UI = require('../lib/ui');
const P = require('../apps/p96_hud/pages');
const D = require('../apps/p96_hud/demo');
const H = require('../apps/p96_hud/hud-draw'), SP = require('../apps/p96_hud/sport');
const film = process.argv[2] === 'frames';
const out = (film ? process.argv[3] : process.argv[2]) || path.join(__dirname, '..', 'docs', 'media', 'p96_hud');
if (!fs.existsSync(out)) fs.mkdirSync(out, { recursive: true });
const st = { page: 'main', tab: 0, topic: 0, settings: Object.assign({}, P.DEFAULTS, { demo: 'on' }), status: 'LIVE', statusColor: 'ok', demo: true };
st.report = new (require('../lib/report').Flow)(() => ({ spec: require('../apps/p96_hud/app.json'), get: () => undefined }));
const act = { tab() {}, help() {}, settings() {}, back() {}, topic() {}, set() {}, nudge() {}, recentre() {}, demoOff() {} };
const settle = () => { const e = Date.now() + 520; while (Date.now() < e) { /* springs */ } };
function shot(name, set, ms) {
    settle();
    Object.assign(st, { page: 'main', tab: 0 }, set);
    for (let i = 0; i < 2; i++) {
        if (global.CF) global.CF.tabs = () => [P.TABS, st.tab, st.page];
        const rec = UI.shotRec(Recorder);
        P.draw(rec, D.frameAt(ms || 3600, st.settings), st, 2, act);
        if (i) { const cv = new Canvas(UI.RW, UI.RH + UI.SHOT_EXTRA); play(rec.words(), cv); fs.writeFileSync(path.join(out, name + '.png'), cv.png(9)); }
    }
}
/** Layouts under each other, the day on the left and the night on the right; more: what a layout needs to have something to show. */
function dayNight(name, list, more) {
    const big = new Canvas(H.IW * 2 + 16, (H.IH + 16) * list.length - 16), base = D.frameAt(3300, st.settings);
    big.clear([34, 37, 42, 255]);
    list.forEach((l, r) => [false, true].forEach((night, k) => {
        const c = new Canvas(H.IW, H.IH);
        H.draw(c, Object.assign({}, base, { layout: l, night: night, pulse: 1 }, more[l]));
        for (let y = 0; y < H.IH; y++) big.d.set(c.d.subarray(y * H.IW * 4, (y + 1) * H.IW * 4), ((r * (H.IH + 16) + y) * big.w + k * (H.IW + 16)) * 4);
    }));
    for (let i = 3; i < big.d.length; i += 4) big.d[i] = 255;
    fs.writeFileSync(path.join(out, name + '.png'), big.png(9));
}
/** The HUD page on the demo drive, four layouts for 3 s each; the clock steps, nothing waits. */
function frames() {
    if (global.CF) global.CF.tabs = () => [P.TABS, 0, 'main'];
    let vt = Date.now();
    Date.now = () => vt;
    for (let i = -20; i < 300; i++) {
        vt += 40;
        const ms = 3000 + Math.max(0, i) * 40, sett = Object.assign({}, st.settings, { hudLayout: ['arc', 'horizon', 'target', 'frame'][Math.floor(Math.max(0, i) / 75)] });
        const rec = UI.shotRec(Recorder);
        P.draw(rec, D.frameAt(ms, sett), Object.assign({}, st, { settings: sett }), 2, act);
        if (i < 0) continue;
        const cv = new Canvas(UI.RW, UI.RH + UI.SHOT_EXTRA);
        play(rec.words(), cv);
        fs.writeFileSync(path.join(out, String(i).padStart(4, '0') + '.png'), cv.png(1));
    }
}
if (film) frames();
else {
    shot('hud', {});
    shot('hud-track', { settings: Object.assign({}, st.settings, { hudLayout: 'track' }) }, 3900);
    shot('position', { tab: 1, settings: Object.assign({}, P.DEFAULTS, { demo: 'on' }) });
    shot('readings', { tab: P.TABS.indexOf('Readings'), settings: Object.assign({}, st.settings, { clusterLook: 'tiles', hudLayout: 'arc' }), setWhere: 'hud', setAt: 1 });
    shot('help', { page: 'help' });
    // states the demo drive does not reach by itself, each with what the page says then
    const DIAG = ['Cluster renderer: connected (wayland)', 'HUD scene: 800 x 400', 'The HUD says: shown', 'Car\'s display: ready', 'Test frame: 496 x 213 at 152, 141, confirmed', 'Last refusal: none', 'Car: standing'];
    const SW = [{ app: 'p96_lights', label: 'Lights', items: [{ key: 'ambient', label: 'Ambient light follows the drive mode', value: true }, { key: 'welcome', label: 'Welcome light', value: false }, { key: 'dim', label: 'Dim at night' }] },
        { app: 'p96_datalog', label: 'Datalog', items: [{ key: 'autoLog', label: 'Log every drive', value: true }] },
        { app: 'p96_exhaust', label: 'Exhaust', items: [{ key: 'quiet', label: 'Quiet start', value: false }, { key: 'rules', label: 'Rules', value: true }] }];
    const MANY = []; for (let i = 0; i < 8; i++) MANY.push({ app: 'p96_app' + i, label: 'App ' + (i + 1), items: [0, 1, 2, 3, 4].map((j) => ({ key: 'k' + j, label: 'Switch ' + (j + 1) + ' of app ' + (i + 1), value: (i + j) % 3 !== 0 })) });
    const base = Object.assign({}, P.DEFAULTS, { demo: 'on' }), clear = { glass: undefined, diag: undefined, snapSaid: undefined, navMute: false, exampleLeft: 0, panel: undefined, placeMode: null, draft: null, switches: undefined, asked: undefined, setWhere: undefined, setAt: 0 };
    shot('new-hud-on', Object.assign({}, clear, { settings: Object.assign({}, base, { hudOn: 'on', hudLayout: 'arc', clusterLook: 'tiles' }), glass: 'shown', panel: 'shown', exampleLeft: 7 }));
    shot('new-hud-says', Object.assign({}, clear, { settings: Object.assign({}, base, { hudOn: 'on', hudLayout: 'turn', clusterLook: 'tiles' }), glass: 'silent', panel: 'flashing', navMute: true }));
    shot('new-test', Object.assign({}, clear, { settings: Object.assign({}, base, { hudOn: 'test' }), glass: 'shown', diag: DIAG }));
    shot('new-test-saved', Object.assign({}, clear, { settings: Object.assign({}, base, { hudOn: 'test' }), glass: 'test: sent', diag: DIAG.map((l, i) => (i === 4 ? 'Test frame: 496 x 213 at 152, 141, no word for 4 s' : l)), snapSaid: 'Saved as diag-2026-12-24-2210.txt' }));
    shot('new-position-mode', Object.assign({}, clear, { tab: 1, settings: Object.assign({}, base, { hudSize: 120, hudX: 40, hudY: -30 }), placeMode: 'Sport' }));
    shot('new-readings-cluster', Object.assign({}, clear, { tab: 2, settings: Object.assign({}, base), setWhere: 'cluster', setAt: 0 }));
    shot('new-readings-draft', Object.assign({}, clear, { tab: 2, settings: Object.assign({}, base, { hudLayout: 'arc' }), setWhere: 'hud', setAt: 2, draft: ['oil', 'coolant', 'gearbox', 'side', 'accel'] }));
    shot('new-setup', Object.assign({}, clear, { tab: 3, settings: base, switches: SW, asked: { 'p96_lights/welcome': true } }));
    shot('new-setup-none', Object.assign({}, clear, { tab: 3, settings: base, switches: [] }));
    shot('new-setup-many', Object.assign({}, clear, { tab: 3, settings: base, switches: MANY, asked: {} }));
    Object.assign(st, clear, { settings: base });
    dayNight('sport', H.SPORT, {});
    dayNight('values', H.OWN, {});
    dayNight('layouts', ['drive', 'track', 'turn', 'minimal'], { track: { lap: { name: 'Lap 4', time: '1:42.3', delta: -0.42 } },
        turn: { turn: { dir: 'RIGHT', dist: '350', unit: 'm', road: 'Kralja Petra I', eta: '17:42' } } });
    console.log('HUD app pictures in ' + out);
}
