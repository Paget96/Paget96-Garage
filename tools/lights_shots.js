// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Lights' pages on demo values, as PNGs in docs/media/p96_lights (or the folder named, its film frames then in its frames/): node tools/lights_shots.js [out]
 * With tools/carframe.js preloaded (node -r ./tools/carframe.js) they come in the car's full screen frame.
 */
const fs = require('fs');
const path = require('path');
const RT = path.join(__dirname, '..', 'kit', 'runtime');
const { Recorder, play } = require(path.join(RT, 'record'));
const { Canvas } = require(path.join(RT, 'canvas'));
const UI = require('../lib/ui');
const P = require('../apps/p96_lights/pages');
const PR = require('../apps/p96_lights/presets');
const PF = require('../apps/p96_lights/profiles');

const out = process.argv[2] || path.join(__dirname, '..', 'docs', 'media', 'p96_lights');
if (!fs.existsSync(out)) fs.mkdirSync(out, { recursive: true });
const st = { page: 'main', tab: 0, topic: 0, settings: Object.assign({}, P.DEFAULTS, { demo: 'on' }), status: 'SIMULATED', statusColor: 'warm', demo: true, now: Date.now() };
const act = new Proxy({}, { get: () => () => {} });
const v = { armed: false, moving: false, presets: PF.inGroup('Party', { mine: [] }), preset: 0, group: 'Party', mineCount: 1, view: null, beat: 13, flash: { pattern: 'both', rate: 'normal' },
    ambient: { scene: { kind: 'solid', upper: { rgb: P.COLOURS[5][1], bright: 80 }, lower: { rgb: P.COLOURS[5][1], bright: 80 } } }, lamps: { running: null } };
function shot(name, set, t) {
    Object.assign(st, { page: 'main' }, set);
    if (global.CF) global.CF.tabs = () => [P.TABS, st.tab, st.page];
    // a new page fades in over 260 ms (lib/ui.js pageFade): draw it once, let the fade and the glides end, draw again
    P.draw(UI.shotRec(Recorder), v, st, t || 0, act);
    const until = Date.now() + 320;
    while (Date.now() < until) P.draw(UI.shotRec(Recorder), v, st, t || 0, act);
    const rec = UI.shotRec(Recorder);
    P.draw(rec, v, st, t || 0, act);
    const cv = new Canvas(UI.RW, UI.RH + UI.SHOT_EXTRA);
    play(rec.words(), cv);
    fs.writeFileSync(path.join(out, name + '.png'), cv.png(9));
}
v.ambient.lights = require('../apps/p96_lights/lin').sample().concat(Object.keys(require('../apps/p96_lights/lin').PLACES).map((k) => ({ name: require('../apps/p96_lights/lin').PLACES[k][0] })).filter((l) => /Sunroof|seat back|Console|B-pillar|blade/.test(l.name)));
v.carAmbient = 4; v.ambient.n = v.ambient.lights.length;
shot('ambient', { tab: 0 });
v.modes = Object.assign({}, P.MODE_COLOURS, { on: true }); v.mode = 'sport'; v.modesOpen = true; shot('ambient-modes', { tab: 0 }); v.modes.seen = { plus: true, individual: true }; v.modes.plus = P.MODE_COLOURS.eco; v.mode = 'plus'; shot('ambient-modes-sport', { tab: 0 }); v.modesOpen = false; v.modes = null;
// BMW colours only (slots.js): the car's own menu on its colour 4, colour 7 kept to go back to
v.bmw = { on: true, open: true, slot: 4, before: 7, colours: require('../apps/p96_lights/menu').SEEN.map((c) => ({ front: c[0], floor: c[1] })) };
// the cabin drawn as the car lights it then
{ const armed = v.armed, amb = v.ambient; v.armed = true; v.ambient = Object.assign({}, amb, { ours: false }); v.carMenu = v.bmw.colours[3]; shot('ambient-bmw', { tab: 0 }); v.armed = armed; v.ambient = amb; v.carMenu = null; } v.bmw = null;
// Roof (roof.js): the car's own menu learned, on its colour 8, the nearest to the cabin's blue
{ const wheel = (h) => { const x = Math.round(255 * (1 - Math.abs(h % 2 - 1))); return [[255, x, 0], [x, 255, 0], [0, 255, x], [0, x, 255], [x, 0, 255], [255, 0, x]][Math.floor(h) % 6]; };
    v.roof = { open: true, on: true, slot: 8, learned: 12, colours: Array.from({ length: 12 }, (_, i) => (i === 11 ? [255, 245, 230] : wheel(i * 6 / 11))) };
    shot('ambient-roof', { tab: 0 });
    // nothing learned yet: why the roof does not follow; and the chip that says it is off
    v.roof = { open: true, on: true, slot: 6, learned: 0, colours: [], note: require('../apps/p96_lights/roof').UNKNOWN }; shot('ambient-roof-unknown', { tab: 0 });
    v.roof = { open: false, on: false, slot: 6, learned: 0, colours: [], ours: true }; shot('ambient-roof-off', { tab: 0 });
    v.roof = { open: false, on: true, slot: 8, learned: 12, colours: Array.from({ length: 12 }, (_, i) => wheel(i * 6 / 11)) }; }
// Fade through 3 colours, the second picked (scenes.js 'fade' with scene.colours)
{ const sc = v.ambient.scene, before = Object.assign({}, sc);
    Object.assign(sc, { kind: 'fade', speed: 2, colours: [P.COLOURS[5][1], P.COLOURS[0][1], P.COLOURS[3][1]] }); v.fadeSel = 1;
    shot('ambient-fade', { tab: 0 });
    v.ambient.scene = before; v.fadeSel = 0; }
// the Backlight chip picked (door pockets and handles), its regions in their own colour
v.region = 'backlight'; v.regionColours = { pockets: { rgb: [255, 140, 20], bright: 90 }, handles: { rgb: [255, 140, 20], bright: 90 } };
shot('ambient-backlight', { tab: 0 }); v.region = null; v.regionColours = {};
// Night: the ambient light off, the button on
v.night = true; shot('ambient-night', { tab: 0 }); v.night = false;
// Saved looks (looks.js): three looks, the first on, the second picked
{ const LK = require('../apps/p96_lights/looks'), lt = (rgb) => ({ rgb: rgb, bright: 80 });
    const list = LK.clean([
        LK.of('Night blue', { kind: 'solid', upper: lt(P.COLOURS[5][1]) }, {}, { on: true, comfort: P.COLOURS[5][1], sport: [255, 30, 20], eco: [40, 200, 120] }),
        LK.of('Sunset', { kind: 'fade', upper: lt(P.COLOURS[0][1]), colours: [P.COLOURS[0][1], P.COLOURS[3][1], P.COLOURS[1][1]] }, { pockets: lt([255, 140, 20]) }, {}),
        LK.of('Track', { kind: 'solid', upper: lt([255, 30, 20]) }, {}, {}),
    ]);
    v.looks = { open: true, list: list, sel: 1, on: list.map((l, i) => i === 0) };
    shot('ambient-looks', { tab: 0 }); v.looks = null; }
// a drive mode wearing a saved look, the Power effect, the PIN pad over the page
{ const LK = require('../apps/p96_lights/looks'), lt = (rgb) => ({ rgb: rgb, bright: 80 });
    const list = LK.clean([LK.of('Night blue', { kind: 'solid', upper: lt(P.COLOURS[5][1]) }, {}, {}), LK.of('Track', { kind: 'solid', upper: lt([255, 30, 20]) }, {}, {})]);
    v.looks = { open: false, list: list, sel: 1, on: [] };
    v.modes = Object.assign({}, P.MODE_COLOURS, { on: true, look: { sport: 1, eco: 0 } }); v.mode = 'sport'; v.modesOpen = true; shot('ambient-modes-look', { tab: 0 }); v.modesOpen = false; v.modes = null; v.looks = null;
    const before = v.ambient.scene; v.power = true; v.ambient.scene = Object.assign({}, before, { kind: 'power' }); require('../apps/p96_lights/scenes').setPower(0.75);
    shot('ambient-power', { tab: 0 }); v.ambient.scene = before; v.power = false;
    const { Pin } = require('../lib/pin'); v.lock = new Pin({ now: () => 0, load: () => ({ salt: 'a', hash: 'b' }), save() {} }); v.lock.ask('open'); v.lock.key('1'); v.lock.key('2');
    shot('pin', { tab: 0 }); v.lock = null; }
v.view = { yaw: 35, pitch: 38, roll: 0 }; v.regionColours = { pockets: { rgb: [255, 30, 20], bright: 90 } }; if (P.blackView) P.blackView.cabin = true; shot('ambient-turned', { tab: 0 }, 1); if (P.blackView) P.blackView.cabin = false; v.regionColours = {}; v.view = { yaw: 150, pitch: 35, roll: 0 }; v.beat = 0; v.preset = 6; shot('party', { tab: 1 }, 0.25); v.preset = 0; v.beat = 13; v.view = null;
// a body controller that flashes the high beam only (a BCP_SP21): Flash alone
Object.assign(v, { armed: true, presets: PF.inGroup('Flash', { mine: [] }).filter((q) => q.kind === 'flash' && /both|police/.test(q.pattern)), preset: 0, group: 'Flash', beat: 0, view: { yaw: 150, pitch: 35, roll: 0 }, lamps: { running: null, flashOnly: true } });
shot('shows-high-beam', { tab: 1 }, 0.25);
Object.assign(v, { armed: false, presets: PF.inGroup('Party', { mine: [] }), group: 'Party', beat: 13, view: null, lamps: { running: null } });
{ const store = { mine: [] }; const m = PF.copy(PF.READY[7], store); Object.assign(v, { presets: store.mine, preset: 0, group: 'mine', edit: true, playing: true, beat: 4 });
    shot('party-edit', { tab: 1 }, 0.25); Object.assign(v, { presets: PF.inGroup('Party', { mine: [] }), preset: 0, group: 'Party', edit: false, playing: false, beat: 13 }); void m; }
v.live = { on: true, rows: [['Left headlight, channel 1', '75 %', true], ['Left headlight, channel 9', '41 %', true], ['Right headlight, channel 1', '75 %', true], ['Body controller outputs on', '6', false]] };
shot('outside', { tab: 2 });
// the black look: the car turned to its tail (a tap, or a rear setting touched), the lamps as read, a show seen from behind
if (P.blackView) {
    P.blackView.out = 2; shot('outside-rear', { tab: 2 }); P.blackView.out = 0;
    v.outTab = 1; shot('outside-lamps-now', { tab: 2 }); v.outTab = 0;
    P.blackView.show = 0; v.preset = 3; v.beat = 2; v.playing = true; shot('shows-rear', { tab: 1 }, 0.25); P.blackView.show = 0; v.preset = 0; v.beat = 13; v.playing = false;
}
// the coding read (coding.js): reading, then the codes to photograph
v.coding = { state: { running: true, unit: 'Body controller', done: 1700, total: 12291, found: 38, did: 0x36A4, t0: Date.now() - 300000, d0: 0, plan: [{ k: '40', name: 'Body controller', state: 'search', base: 0, total: 4096, found: 38 }, { k: '43', name: 'Left headlight', state: 'next', base: 0, total: 4096, found: 0 }, { k: '44', name: 'Right headlight', state: 'next', base: 0, total: 4096, found: 0 }, { k: '12', name: 'Engine unit', state: 'next', base: 0, total: 3, found: 0 }] }, list: [{ at: '2026-12-01T16:40:12Z', found: 214 }] };
shot('coding', { page: 'coding', tab: 2 });
v.coding = { state: { running: false, found: 512, dump: { complete: true, units: { 40: { name: 'Body controller', records: {} }, 12: { name: 'Engine unit', records: {} } } } }, saved: 'x',
    list: [{ at: '2026-12-10T08:12:40Z', found: 512 }, { at: '2026-12-10T08:05:02Z', found: 512 }, { at: '2026-12-01T16:40:12Z', found: 214 }],
    changes: [{ unit: '12', name: 'Engine unit', did: '3010', bytes: [{ at: 4, from: '01', to: '00' }] }] };
shot('coding-changes', { page: 'coding', tab: 2 });
v.coding = { state: null, list: [{ at: '2026-12-01T16:40:12Z', found: 214 }], ask: true };
shot('coding-full', { page: 'coding', tab: 2 });
v.coding = { state: null, list: [{ at: '2026-12-01T16:40:12Z', found: 214 }], codes: require('../apps/p96_lights/coding').codesOf({ at: '2026-12-01T16:40:12Z', complete: true, units: { 40: { svk: '0102', records: Object.assign({}, ...Array.from({ length: 200 }, (_, i) => ({ [(0x3000 + i).toString(16).toUpperCase()]: require('crypto').createHash('sha256').update(String(i)).digest('hex').repeat(3) }))) } } }, P.QR_ROOM), page: 0 };
shot('coding-qr', { page: 'coding', tab: 2 });
v.coding = null;
// Night by a held wheel key: the rows as they come, with a key, on a car without the list, taken by another app; its page
{
    const NK = require('../apps/p96_lights/nightkey'), { KeyPage } = require('../lib/keypage'), K = { at: 11, down: [4], rest: 0 };
    const rows = (n, k, on) => { v.nightKey = k; st.settings.nightHold = on ? 'on' : 'off'; UI.settingsShow(NK.GROUP); shot('settings-key' + n, { page: 'settings' }); };
    rows('', { key: null, list: null }); rows('-on', { key: K, list: true }, true); rows('-nolist', { key: null, list: false }); rows('-taken', { key: K, list: true, taken: true }, true);
    let t = 0;
    const hold = { supported: true, ready: () => true, watch() {} }, kp = v.keys = new KeyPage({ hold, app: NK.APP, key: () => K, save() {}, now: () => t, other: NK.OTHER });
    const feed = (b, ms) => { for (let q = 0; q < ms; q += 250) { t += 250; kp.w.feed([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, b]); } };
    v.nightKey = { key: null, list: true }; st.settings.nightHold = 'off'; UI.settingsShow(NK.GROUP);
    kp.open('pick'); feed(0, 750); shot('key-wait', { page: 'settings' });
    feed(4, 2000); feed(0, 250); shot('key', { page: 'settings' });
    hold.supported = false; shot('key-nolist', { page: 'settings' });
    v.keys = null; v.nightKey = { key: K, list: true }; st.settings.nightHold = 'off'; UI.settingsShow('Lights');
}
shot('help', { page: 'help', topic: 1 }, 1); shot('help-night', { page: 'help', topic: 2 }, 3); shot('help-pin', { page: 'help', topic: 7 }, 4.5); [2, 5, 7.4].forEach((at, i) => shot('help-driving' + (i ? '-' + (i + 1) : ''), { page: 'help', topic: 3 }, at)); shot('settings', { page: 'settings' });
// the effects while driving, a section of their own: as it opens, then with Shift flash on (Redline under it)
UI.settingsShow('While driving'); shot('settings-driving', { page: 'settings' });
st.settings.shiftFlash = st.settings.turnGlow = 'on'; UI.settingsShow('While driving'); shot('settings-driving-on', { page: 'settings' }); st.settings.shiftFlash = st.settings.turnGlow = 'off'; UI.settingsShow('Lights');
// with an out folder named, the film frames go beside its pictures (out/frames), else in the repo's .stage/lights-frames
const fr = process.argv[2] ? path.join(out, 'frames') : path.join(__dirname, '..', '.stage', 'lights-frames');
if (!fs.existsSync(fr)) fs.mkdirSync(fr, { recursive: true });
fs.readdirSync(fr).forEach((f) => fs.unlinkSync(path.join(fr, f)));
// the film (tools/films.py makes the moving picture, full colour): colours picked on Ambient, Rainbow, then Flow on the outside
// lamps. The car stands still: a turning car is drawn from its small pictures, a resting one from the sharp ones.
const flowAt = PF.inGroup('Party', { mine: [] }).findIndex((q) => q.id === 'flow');
const FPS = 25, PICK = [5, 0, 7, 6, 1], EACH = 1.1, RAIN = PICK.length * EACH, FLOW = RAIN + 2.4, END = FLOW + 4.8, N = Math.round(END * FPS);
const scene0 = v.ambient.scene;
let was = -1;
for (let i = 0; i < N; i++) {
    const t = i / FPS, part = t < FLOW ? 0 : 1;
    v.view = part ? { yaw: 150, pitch: 35, roll: 0 } : null;
    const c = { rgb: P.COLOURS[PICK[Math.min(PICK.length - 1, Math.floor(t / EACH))]][1], bright: 80 };
    v.ambient.scene = part === 0 && t >= RAIN ? Object.assign({}, scene0, { kind: 'rainbow' }) : { kind: 'solid', upper: c, lower: c };
    v.preset = flowAt;
    v.smoothOf = (q) => q.kind === 'flow';
    v.beatF = ((t - FLOW) * 1000 / 150) % PF.BEATS; if (v.beatF < 0) v.beatF += PF.BEATS;
    v.beat = Math.floor(v.beatF); v.playing = part > 0;
    Object.assign(st, { page: 'main', tab: part ? 1 : 0 });
    if (global.CF) global.CF.tabs = () => [P.TABS, st.tab, st.page];
    if (part !== was) { was = part; const until = Date.now() + 700; while (Date.now() < until) P.draw(UI.shotRec(Recorder), v, st, t, act); }
    const rec = UI.shotRec(Recorder);
    P.draw(rec, v, st, t, act);
    const cv = new Canvas(UI.RW, UI.RH + UI.SHOT_EXTRA);
    play(rec.words(), cv);
    fs.writeFileSync(path.join(fr, ('000' + i).slice(-4) + '.png'), cv.png(1));
}
console.log('6 pictures in ' + out + ', film frames in ' + fr);
