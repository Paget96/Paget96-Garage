// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Active Sound's screenshots: the demo values (pulling through three gears), every page drawn through the head
 * unit's software path (record.js Recorder played into canvas.js), written to docs/media/p96_activesound/.
 *
 *   node tools/activesound_shots.js [out-dir]        the README's pictures
 *   node tools/activesound_shots.js --film <dir>     the frames of its film (tools/films.py)
 *   SHOTS=all node tools/activesound_shots.js <dir>  every state, engine, popup and topic instead (for tools/fits.js)
 */
const fs = require('fs');
const path = require('path');
const RT = path.join(__dirname, '..', 'kit', 'runtime');
const { Recorder, play } = require(path.join(RT, 'record'));
const { Canvas } = require(path.join(RT, 'canvas'));
const UI = require('../lib/ui');
const film = require('./film');
// GARAGE_LAYOUT=standard: the pages as the Standard layout draws them (the car's own title and clock above them)
if (process.env.GARAGE_LAYOUT) UI.setLayout(process.env.GARAGE_LAYOUT);
const M = require('../apps/p96_activesound/model');
const P = require('../apps/p96_activesound/pages');

const out = process.argv[2] || path.join(__dirname, '..', 'docs', 'media', 'p96_activesound');
if (!fs.existsSync(out)) fs.mkdirSync(out, { recursive: true });   // Node 8 throws EEXIST despite recursive

const ALL = process.env.SHOTS === 'all';
const T0 = new Date(2026, 11, 5, 22, 8, 0).getTime();
// the shots are demo data: Demo data On, the DEMO pill and the DEMO mark on every card (D26)
const st = { page: 'main', tab: 0, topic: 0, settings: Object.assign({}, P.DEFAULTS, { demo: 'on' }), status: 'LIVE', statusColor: 'ok', demo: true, now: T0 };
// Settings, Send a report: the flow as the app makes it (lib/report.js), on the app's own app.json
st.report = new (require('../lib/report').Flow)(() => ({ spec: require('../apps/p96_activesound/app.json'), get: () => undefined }));
st.keyName = 'Cancel';
const act = { toggle() {}, listen() {}, engine() {}, step() {}, tab() {}, help() {}, settings() {}, back() {}, topic() {}, set() {}, demoOff() {} };

function frame(t, popup, pt) {
    if (global.CF) global.CF.tabs = () => [P.TABS, st.tab, st.page];
    const rec = UI.shotRec(Recorder), v = M.Demo.values(st.now - T0);
    P.draw(rec, v, st, t, act);
    if (popup) UI.infoPopup(rec, popup, pt === undefined ? t : pt);
    const cv = new Canvas(UI.RW, UI.RH + UI.SHOT_EXTRA);
    play(rec.words(), cv);
    return cv.png(ALL ? 1 : 9);
}
const settle = () => { const e = Date.now() + 520; while (Date.now() < e) { /* the springs jump to their target after 500 ms */ } };
let n = 0;
function shot(name, set, t, popup) {
    settle();
    Object.assign(st, { page: 'main', tab: 0, topic: 0, now: T0 }, set);
    frame(t || 0, popup);     // one frame first: the page sets where things glide to, the next frame draws them there
    settle();
    fs.writeFileSync(path.join(out, name + '.png'), frame(t || 0, popup));
    n++;
}
const set = (o) => ({ settings: Object.assign({}, P.DEFAULTS, { demo: 'on' }, o) });
const ON = { on: true, plays: true, why: 'plays', level: 0.55, phase: 0.03, now: T0 + 2600, demo: false, problem: null };
if (film.on) {
    // pulling through the gears: Sound, then another engine picked, then its volume and tone
    Object.assign(st, { on: true, plays: true, why: 'plays', demo: false }, set({ engine: 'v8' }));
    const drive = (ms) => { st.now += ms; const v = M.Demo.values(st.now - T0); st.phase = (st.phase + v.rpm / 120 / 32 * ms / 1000) % 1; st.level = 0.3 + 0.5 * Math.max(0, v.load); };
    st.phase = 0;
    [[0, 'v8', 4], [1, 'v8', 1.2], [1, 'v12', 1.8], [0, 'v12', 3], [2, 'v12', 2]].forEach((q, i, all) => {
        st.tab = q[0]; st.settings.engine = q[1]; film.scene(q[2], frame, drive, !i || all[i - 1][0] !== q[0]);
    });
    film.end();
}
shot('sound', ON);
shot('quiet', Object.assign({}, ON, { plays: false, why: 'parking', level: 0 }));
shot('engine', Object.assign({}, ON, { tab: 1 }, set({ engine: 'v8' })));
shot('setup', Object.assign({}, ON, { tab: 2 }, set({})));
shot('popup', { tab: 2 }, 2.4, P.INFO.quiet);
shot('help', { page: 'help', topic: 0 }, 2.2);
shot('settings', { page: 'settings', topic: 0 });
if (ALL) {
    const v0 = M.Demo.values;
    ['off', 'call', 'reverse', 'prompt', 'soon', 'engine', 'wait'].forEach((why) => shot('why_' + why, Object.assign({}, ON, { on: why !== 'off', plays: false, why: why, level: 0 })));
    Object.keys(P.PROBLEM).forEach((k) => shot('problem_' + k.replace(' ', '_'), Object.assign({}, ON, { plays: false, problem: k, level: 0 })));
    M.Demo.values = () => ({ rpm: null, load: null, speed: null });
    shot('no_values', Object.assign({}, ON, { on: false, why: 'off', plays: false, demo: false })); shot('no_values_engine', { tab: 1, on: false }); shot('listening', { tab: 1, on: false, listen: true });
    M.Demo.values = v0; st.listen = false;
    M.ENGINES.forEach((e) => shot('engine_' + e.id, Object.assign({}, ON, set({ engine: e.id }))));
    ['sound', 'engine', 'tune'].forEach((k) => shot('popup_' + k, { tab: 0 }, 2.4, P.INFO[k]));
    P.TOPICS.forEach((q, i) => shot('help' + i, { page: 'help', topic: i }, 2.2));
    UI.settingsShow('On and off by a wheel key'); shot('settings_key', { page: 'settings', topic: 0 });
    console.log(out + ': ' + n + ' pages');
    process.exit(process.exitCode || 0);
}
console.log('%s: %d pages', out, n);
