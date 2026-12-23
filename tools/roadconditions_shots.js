// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Road Conditions' screenshots: the demo values (a cold evening on the motorway), every page drawn through the head
 * unit's software path (record.js Recorder played into canvas.js), written to docs/media/p96_roadconditions/.
 *
 *   node tools/roadconditions_shots.js [out-dir]
 *   node tools/roadconditions_shots.js --film <dir>     the frames of its film (tools/films.py)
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
const M = require('../apps/p96_roadconditions/model');
const P = require('../apps/p96_roadconditions/pages');

const out = process.argv[2] || path.join(__dirname, '..', 'docs', 'media', 'p96_roadconditions');
if (!fs.existsSync(out)) fs.mkdirSync(out, { recursive: true });   // Node 8 throws EEXIST despite recursive

const T0 = new Date(2026, 11, 5, 22, 8, 0).getTime();
// the shots are demo data: Demo data On, the DEMO pill and the DEMO mark on every card (D26)
const st = { page: 'main', tab: 0, topic: 0, settings: Object.assign({}, P.DEFAULTS, { demo: 'on' }), status: 'LIVE', statusColor: 'ok', demo: true, now: T0 };
// Settings, Send a report: the flow as the app makes it (lib/report.js), on the app's own app.json
st.report = new (require('../lib/report').Flow)(() => ({ spec: require('../apps/p96_roadconditions/app.json'), get: () => undefined }));
const act = { tab() {}, help() {}, settings() {}, back() {}, topic() {}, set() {}, demoOff() {} };

function frame(t, popup, pt) {
    if (global.CF) global.CF.tabs = () => [P.TABS, st.tab, st.page];
    const rec = UI.shotRec(Recorder), v = M.Demo.values(st.now);
    v.has = (k) => v[k] !== undefined && v[k] !== null;
    P.draw(rec, v, st, t, act);
    if (popup) UI.infoPopup(rec, popup, pt === undefined ? t : pt);
    const cv = new Canvas(UI.RW, UI.RH + UI.SHOT_EXTRA);
    play(rec.words(), cv);
    return cv.png(9);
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
if (film.on) {
    const drive = (ms) => { st.now += ms * 10; };     // ten seconds of the road in each second
    [3, 3, 3].forEach((secs, tab) => { st.tab = tab; film.scene(secs, frame, drive, true); });
    film.scene(3, (t) => frame(t, P.INFO.wind, t), drive);     // the (i) opens
    film.end();
}
shot('now', {});
shot('ice', { tab: 1 });
shot('wind', { tab: 2 });
shot('popup', { tab: 2 }, 2.4, P.INFO.wind);
shot('help', { page: 'help' }, 2.2);
shot('settings', { page: 'settings' });
console.log('%s: %d pages', out, n);
