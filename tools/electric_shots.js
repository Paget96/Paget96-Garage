// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Electric's screenshots: the demo values of a plug-in hybrid (the 330e), an electric car and a 48 V mild hybrid,
 * every page drawn through the head unit's software path (record.js Recorder played into canvas.js), written to
 * docs/media/p96_electric/.
 *
 *   node tools/electric_shots.js [out-dir]
 *   node tools/electric_shots.js --film <dir>     the frames of its film (tools/films.py)
 */
const fs = require('fs');
const path = require('path');
const RT = path.join(__dirname, '..', 'kit', 'runtime');
const { Recorder, play } = require(path.join(RT, 'record'));
const { Canvas } = require(path.join(RT, 'canvas'));
const UI = require('../lib/ui');
const film = require('./film');
if (process.env.GARAGE_LAYOUT) UI.setLayout(process.env.GARAGE_LAYOUT);
const P = require('../apps/p96_electric/pages');

const out = process.argv[2] || path.join(__dirname, '..', 'docs', 'media', 'p96_electric');
if (!fs.existsSync(out)) fs.mkdirSync(out, { recursive: true });

const T0 = new Date(2026, 11, 2, 18, 30, 0).getTime();
const settle = () => { const e = Date.now() + 520; while (Date.now() < e) { /* the springs reach their target */ } };
function frame(S, V, t, popup) {
    if (global.CF) global.CF.tabs = () => [P.tabsFor(S), V.tab, V.page];
    const rec = UI.shotRec(Recorder);
    P.draw(rec, S, V, t, P.NOOP);
    if (popup) UI.infoPopup(rec, popup, t);
    const cv = new Canvas(UI.RW, UI.RH + UI.SHOT_EXTRA);
    play(rec.words(), cv);
    return cv.png(9);
}
function shot(name, S, V, t, popup) {
    settle();
    frame(S, V, t || 0, popup);
    fs.writeFileSync(path.join(out, name + '.png'), frame(S, V, t || 0, popup));
}
const report = new (require('../lib/report').Flow)(() => ({ spec: require('../apps/p96_electric/app.json'), get: () => undefined }));
const S = (kind, demo, set) => { const s = P.sample(T0, kind, demo === undefined ? true : demo, Object.assign({ demo: 'on' }, set || {})); s.report = report; return s; };
const main = (tab) => ({ page: 'main', tab: tab, topic: 0 });

if (film.on) {
    let ms = 0, kind = null;
    const draw = (tab, popup) => (t) => { const s = P.sample(T0 + ms, 'phev', true, { demo: 'on' }); s.report = report; if (kind) kind(s); return frame(s, main(tab), t, popup); };
    const go = (secs, tab, popup) => film.scene(secs, draw(tab, popup), (d) => { ms += d; }, !popup);
    [0, 1, 2, 3, 4].forEach((tab) => go(2, tab));
    kind = (s) => { s.charging = true; s.v.kw = -7.2; s.v.speed = 0; s.charge = { from: 22, to: s.v.soc, fromT: T0 - 3600000, toT: T0, kwh: 4, open: true }; };
    go(2.6, 0);
    film.end();
}
const phev = S('phev');
['range', 'drives', 'efficiency', 'energy', 'battery', 'charges'].forEach((n, i) => shot('phev-' + n, phev, main(i)));
const charging = S('phev');
charging.charging = true; charging.v.kw = -7.2; charging.v.speed = 0;
charging.charge = { from: 22, to: charging.v.soc, fromT: T0 - 3600000, toT: T0, kwh: 4, open: true };
shot('phev-charging', charging, main(0));
// Battery Control, switched on by Electric at the start
const control = S('phev', true, { bcStart: true });
control.v.mode = require('../apps/p96_electric/model').driveModeOf(22); control.v.modeBy = 'control';
shot('phev-battery-control', control, main(0));
const ev = S('bev', true, { demoCar: 'ev' });
['range', 'drives', 'efficiency', 'energy', 'battery', 'charges'].forEach((n, i) => shot('ev-' + n, ev, main(i)));
shot('mhev-48v', S('mhev', true, { demoCar: 'mhev' }), main(0));
shot('none', S('none'), main(0));
shot('wait', S('unknown', false, { demo: 'off' }), main(0));
shot('phev-readings', S('phev', true, { readings: true }), main(6));
// a car found as a hybrid with nothing read or saved yet: every page's waiting words
const fresh = S('phev', false, { demo: 'off' });
['range', 'drives', 'efficiency', 'energy', 'battery', 'charges'].forEach((n, i) => shot('new-' + n, fresh, main(i)));
// the Readings page with more rows than one column holds, a long reply among them
const many = S('phev', true, { readings: true });
many.raws = [
    { name: 'soc', id: '07 DDBC', ok: true, bytes: '62 DD BC 02 47' }, { name: 'energy', id: '07 E5C7', ok: false, why: 'refused (NRC 31)' },
    { name: 'hvV', id: '07 DDB4', ok: true, bytes: '62 DD B4 8A AC' }, { name: 'hvI', id: '07 DD69', ok: true, bytes: '62 DD 69 00 00 04 10' },
    { name: 'cellT', id: '07 DDC0', ok: true, bytes: '62 DD C0 06 A4 07 D0 07 08' }, { name: 'coolant', id: '07 DD6C', ok: false, why: 'refused (NRC 31)' },
    { name: 'cells', id: '07 DDBF', ok: true, bytes: '62 DD BF ' + Array.from({ length: 48 }, (q, i) => '0E ' + (0x70 + i % 9).toString(16).toUpperCase()).join(' ') },
].concat(many.raws || []);
shot('phev-readings-many', many, main(6));
shot('help', phev, { page: 'help', topic: 0 }, 2.2);
shot('settings', phev, { page: 'settings' });
shot('popup', phev, main(0), 2.4, P.INFO.range);
console.log(out + ': pictures written');
