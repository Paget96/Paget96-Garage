// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Video's screenshots: the demo links, every page drawn through the head unit's software path (record.js Recorder
 * played into canvas.js), written to docs/media/p96_video/, and a GIF of the app (tools/frames_to_gif.py, Pillow).
 *
 *   node tools/video_shots.js [out-dir]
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
const M = require('../apps/p96_video/model');
const YT = require('../apps/p96_video/youtube');
const P = require('../apps/p96_video/pages');

const out = process.argv[2] || path.join(__dirname, '..', 'docs', 'media', 'p96_video');
if (!fs.existsSync(out)) fs.mkdirSync(out, { recursive: true });   // Node 8 throws EEXIST despite recursive

const T0 = new Date(2026, 11, 5, 18, 42, 0).getTime();
const shelf = new M.Shelf(M.Demo.links(), null, YT.Found.demo());
const first = shelf.list[0];
// the shots are demo data: Demo data On, the DEMO pill (D26); parked, the player paused where the link stopped
const S = { links: shelf, status: 'LIVE', statusColor: 'ok', demo: true, now: T0, settings: Object.assign({}, P.DEFAULTS, { demo: 'on' }), park: 'parked',
    phone: { address: 'http://192.168.1.50:8096/add?k=ABCDEFGH', on: true, why: null }, added: null,
    player: { ready: true, id: null, active: false, state: 'paused', at: 0, dur: 0, live: false, says: null },
    yt: { ready: true, busy: false, why: null, query: YT.DEMO_WORDS, searched: true, list: shelf.found.list } };
S.report = new (require('../lib/report').Flow)(() => ({ spec: require('../apps/p96_video/app.json'), get: () => undefined }));
const noop = () => {};
const act = new Proxy({}, { get: () => noop });
const V0 = { page: 'main', tab: 0, filter: 'All', more: 0, topic: 0, sel: null, ask: null, typed: null };
let V = Object.assign({}, V0);

function frame(t, popup, pt) {
    if (global.CF) global.CF.tabs = () => [P.TABS, V.tab, V.page === 'video' || V.page === 'type' ? 'main' : V.page];
    const rec = UI.shotRec(Recorder);
    P.draw(rec, S, V, t, act);
    if (popup) UI.infoPopup(rec, popup, pt === undefined ? t : pt);
    const cv = new Canvas(UI.RW, UI.RH + UI.SHOT_EXTRA);
    play(rec.words(), cv);
    return cv.png(9);
}
const settle = () => { const e = Date.now() + 520; while (Date.now() < e) { /* the springs jump to their target after 500 ms */ } };
let n = 0;
function shot(name, v, t, popup, player) {
    settle();
    V = Object.assign({}, V0, v);
    S.player = Object.assign({ ready: true, id: null, active: false, state: 'paused', at: 0, dur: 0, live: false, says: null }, player);
    frame(t || 0, popup);     // one frame first: the page sets where things glide to, the next frame draws them there
    settle();
    fs.writeFileSync(path.join(out, name + '.png'), frame(t || 0, popup));
    n++;
}
shot('links', {});
shot('add', { tab: 1 }, 1.2);
shot('youtube', { tab: 2 });
shot('type', { page: 'type', typed: { text: 'https://media.example.com/holiday', caps: false, sym: false, why: null, mode: 'link' } });
shot('video', { page: 'video', sel: first.id }, 0, null, { id: first.id, active: true, state: 'paused', at: 673, dur: 1122 });
shot('popup', { tab: 1 }, 2.4, P.INFO.phone);
shot('popup-park', {}, 2.4, P.INFO.park);
shot('help', { page: 'help' }, 2.2);
shot('settings', { page: 'settings' });

// the GIF: 5 frames a second, the three tabs, a link opened, the (i) of the phone
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vidshots-'));
let k = 0;
const put = (t, popup, pt) => fs.writeFileSync(path.join(tmp, ('000' + k++).slice(-4) + '.png'), frame(t, popup, pt));
S.player = { ready: true, id: null, active: false, state: 'paused', at: 0, dur: 0, live: false, says: null };
[0, 1, 2].forEach((tab) => { V = Object.assign({}, V0, { tab: tab }); for (let i = 0; i < 8; i++) put(k / 5); });
V = Object.assign({}, V0, { page: 'video', sel: first.id });
S.player = { ready: true, id: first.id, active: true, state: 'paused', at: 673, dur: 1122, live: false, says: null };
for (let i = 0; i < 10; i++) put(k / 5);
V = Object.assign({}, V0, { tab: 1 });
for (let i = 0; i < 10; i++) put(k / 5, P.INFO.phone, i / 5);
const gif = path.join(out, 'video.gif');
execFileSync(process.env.PYTHON || 'python3', [path.join(__dirname, 'frames_to_gif.py'), tmp, gif, '5'], { stdio: 'inherit', timeout: 300000 });
fs.readdirSync(tmp).forEach((f) => fs.unlinkSync(path.join(tmp, f)));
fs.rmdirSync(tmp);
const size = fs.statSync(gif).size;
if (size > 3 * 1024 * 1024) throw new Error('video.gif is ' + (size >> 10) + ' KiB, over 3 MB');
console.log('%s: %d pages and video.gif (%d frames, %d KiB)', out, n, k, size >> 10);
