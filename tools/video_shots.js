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
function shot(name, v, t, popup, player, state) {
    settle();
    const was = Object.assign({}, S);
    Object.assign(S, state);
    V = Object.assign({}, V0, v);
    S.player = Object.assign({ wait: false, ready: true, id: null, active: false, state: 'paused', at: 0, dur: 0, live: false, says: null }, player);
    frame(t || 0, popup);     // one frame first: the page sets where things glide to, the next frame draws them there
    settle();
    fs.writeFileSync(path.join(out, name + '.png'), frame(t || 0, popup));
    n++;
    Object.keys(S).forEach((k) => { if (!(k in was)) delete S[k]; });
    Object.assign(S, was);
}
shot('links', {});
shot('add', { tab: 1 }, 1.2);
shot('youtube', { tab: 2 });
shot('type', { page: 'type', typed: { text: 'https://media.example.com/holiday', caps: false, sym: false, why: null, mode: 'link' } });
shot('video', { page: 'video', sel: first.id }, 0, null, { id: first.id, active: true, state: 'paused', at: 673, dur: 1122 });
// what the page looks like while a video is on its way and when it does not come, long names and the videos' own pictures:
// for the check of the layout (fits.js), not for the README
if (process.argv[2]) {
    const live = { demo: false, settings: Object.assign({}, S.settings, { demo: 'off' }) }, video = { page: 'video', sel: first.id };
    const long = new YT.Found([['Should you buy a USED BMW 3 Series (G20)? What goes WRONG, and what it costs', 'ReDriven', 1352], ['Miligram & Cuba Cabbal: Libela (Official Video 4K)', 'Miligram Official', 201],
        ['BMW 330e (G20): A strong argument for moderate electrification.', 'MotoManTV and a very long name of a channel', 841], ['Short', 'A', 3725], ['Обзор BMW G20 после ста тысяч километров: все проблемы', 'Канал', 1500],
        ['MERCEDES AMG GT 63 vs BMW M5 CS vs AUDI RS7 PERFORMANCE: DRAG RACE ON WET ROAD', 'CARS AND CARS', 61], ['Donaudampfschifffahrtsgesellschaft im Winter', 'B', 9], ['Live now', 'News', 0]]
        .map((q, i) => ({ id: 'yt:aaaaaaaaaa' + i, url: 'https://www.youtube.com/watch?v=aaaaaaaaaa' + i, name: q[0], label: q[1], dur: q[2], live: !q[2], yt: true, kind: 'youtube', pos: 0 })));
    const W2 = 320, H2 = 180, px = new Uint8Array(W2 * H2 * 4);
    for (let i = 0; i < W2 * H2; i++) { const x = i % W2, y = (i / W2) | 0; px[i * 4] = x * 0.7; px[i * 4 + 1] = y; px[i * 4 + 2] = 150 - x * 0.3; px[i * 4 + 3] = 255; }
    require(path.join(RT, 'record')).setImage(77, W2, H2, px);
    const pic = (l) => (/[13]$/.test(l.id) ? null : { image: 77, w: W2, h: H2, back: [30, 25, 40, 255], data: px });
    shot('youtube-long', { tab: 2 }, 0, null, null, Object.assign({ pic: pic, yt: Object.assign({}, S.yt, { list: long.list }) }, live));
    const links = new M.Links();
    long.list.forEach((l) => links.add({ url: l.url, name: l.name }, T0));
    shot('links-long', {}, 0, null, null, Object.assign({}, live, { pic: pic, links: new M.Shelf(links, null, long) }));
    shot('youtube-busy', { tab: 2 }, 0, null, null, Object.assign({}, live, { yt: Object.assign({}, S.yt, { busy: true, waited: 7 }) }));
    const p = { id: first.id, active: true, at: 0, dur: 0 };
    shot('finding', video, 0, null, Object.assign({ state: 'finding', wait: true, waited: 12, says: 'YouTube wanted a sign in. Trying another way, this takes longer...' }, p), live);
    shot('opening', video, 0, null, Object.assign({ state: 'opening', wait: true, waited: 1, says: 'Opening the video...' }, p), Object.assign({ pic: pic }, live));
    shot('retry', video, 0, null, Object.assign({ state: 'retry', wait: true, waited: 41, says: 'The connection went. Trying again in 10 s.' }, p), live);
    shot('failed', video, 0, null, Object.assign({ state: 'failed', says: 'No connection: The server does not give this video to the car. Play tries again.' }, p), live);
    shot('failed-driving', video, 0, null, Object.assign({ state: 'failed', says: 'No connection: The server does not give this video to the car. Play tries again.' }, p), Object.assign({}, live, { park: 'driving' }));
    shot('finding-driving', video, 0, null, Object.assign({ state: 'finding', wait: true, waited: 12, says: 'Finding the video...' }, p), Object.assign({}, live, { park: 'driving' }));
    shot('playing', video, 0, null, Object.assign({}, p, { state: 'playing', at: 73, dur: 1122, file: '/dev/shm/mgu-video-x', vw: 1280, vh: 720 }), live);
    const on = (o) => ({ settings: Object.assign({}, S.settings, { moving: true }, o) });
    const run = { id: first.id, active: true, state: 'playing', at: 673, dur: 1122 };
    shot('whole', video, 0, null, run, on({ shape: 'fit' }));
    shot('driving', video, 0, null, run, Object.assign({ park: 'driving' }, on()));
    shot('driving-says', video, 0, null, Object.assign({ says: 'No sound yet: restart the head unit once after installing.' }, run), Object.assign({ park: 'driving' }, on()));
    shot('driving-remind', video, 0, null, run, Object.assign({ park: 'driving', remind: true }, on()));
    shot('help-driving', { page: 'help', topic: P.TOPICS.findIndex((x) => x.title === 'While driving') }, 2.2);
    shot('help-shape', { page: 'help', topic: P.TOPICS.findIndex((x) => x.title === 'The size of the picture') }, 0.2);
}
shot('popup', { tab: 1 }, 2.4, P.INFO.phone);
shot('popup-park', {}, 2.4, P.INFO.park);
shot('help', { page: 'help' }, 2.2);
shot('settings', { page: 'settings' });
shot('settings-driving', { page: 'settings' }, 0, null, null, { warn: true });
const keyRows = (n, o) => { UI.settingsShow('Play and pause by a wheel key'); shot('settings-key' + n, { page: 'settings' }, 0, null, null, o); };
keyRows('', { keyList: true, keyName: 'Wheel key 12-4' }); keyRows('-nolist', { keyList: false }); keyRows('-taken', { keyTaken: 'Exhaust' });
const nolist = new (require('../lib/keypage').KeyPage)({ hold: { supported: false, ready: () => true, watch() {} }, app: 'p96_video', key: () => null, save() {}, now: () => 0, other: 'Play and pause stay on the screen: tap the picture, then the button.' });
nolist.open('try'); keyRows('-page', { keyList: false, keyPage: nolist });
shot('help-key', { page: 'help', topic: P.TOPICS.findIndex((x) => x.title === 'Pause by a wheel key') }, 2.2);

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
