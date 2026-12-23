// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Screenshots and the demo GIF of Health, drawn by the app's own view (apps/p96_health/view.js) with its demo data,
 * through the head unit's software path (a record.js Recorder played into canvas.js), on a virtual clock so every
 * glide and animation moves as it does at 60 fps:
 *
 *   node tools/health_shots.js [out-dir]          every page, dialog and info popup as PNG (docs/media/p96_health/)
 *   node tools/health_shots.js --gif <frames-dir>  the frames of the demo GIF (tools/frames_to_gif.py makes the GIF)
 *
 * It also checks what it draws: a dialog or popup leaves only its own buttons pressable, every card has an (i)
 * target, and it times a frame of each page.
 */
const fs = require('fs');
const path = require('path');
const RT = path.join(__dirname, '..', 'kit', 'runtime');
const { Recorder, play } = require(path.join(RT, 'record'));
const { Canvas } = require(path.join(RT, 'canvas'));

// a virtual clock: UI glides and the kit's springs read Date.now()
let clock = Date.UTC(2026, 10, 26, 17, 40);
const realNow = Date.now;
Date.now = () => clock;

const APP = path.join(__dirname, '..', 'apps', 'p96_health');
const UI = require('../lib/ui');
// GARAGE_LAYOUT=standard: the pages as the Standard layout draws them (the car's own title and clock above them)
if (process.env.GARAGE_LAYOUT) UI.setLayout(process.env.GARAGE_LAYOUT);
if (process.env.GARAGE_THEME) UI.setTheme(process.env.GARAGE_THEME);
const VIEW = require(path.join(APP, 'view'));
const DEMO = require(path.join(APP, 'demo'));
const M = require(path.join(APP, 'model'));
const T = require(path.join(APP, 'texts'));

let args = process.argv.slice(2);
// --car <id>: the pages of one demo car of lib/engine.js (the compatibility gallery), nothing else
const E = require('../lib/engine');
let CAR = null;
if (args[0] === '--car') { CAR = E.demoCar(args[1]); args = args.slice(2); }
const gifDir = args[0] === '--gif' ? args[1] : null;
const out = gifDir || args[0] || path.join(__dirname, '..', 'docs', 'media', 'p96_health');
fs.mkdirSync(out, { recursive: true });

const ONLY = process.env.SHOTS_ONLY ? new RegExp(process.env.SHOTS_ONLY) : null;      // some pictures alone, by name
const demo = DEMO.state(clock, CAR);
let ipLong = false;      // Share with three networks, for its one picture
let diagOwn = null;      // Diagnose with a Freeze in it, for its one picture
let KEYS = null;         // the wheel key's rows and its page, for their pictures
let pinLock = null;      // the PIN lock's pad, for its one picture
function state() {
    const S = M.derive(Object.assign({}, demo, { at: clock, demo: true, live: false, engine: CAR || E.demoCar('b48'), eng: DEMO.engineValues(clock, CAR || E.demoCar('b48')), dc: DEMO.driveCheck(clock, CAR || E.demoCar('b48')), misfires: DEMO.misfires(clock, CAR || E.demoCar('b48')), events: DEMO.events(clock, CAR || E.demoCar('b48')) }), Object.assign({}, UI.DISPLAY_DEFAULTS,
        { batteryWarn: 12.4, tyreWarn: 0.1, nightly: 'on', units: 'metric', intervals: 'strict' }), (c, a) => (T.known(c, a, true) ? T.faultShort(c, true, a) : ''));
    S.checkedText = 'checked 2 min ago';
    S.downBecause = 'the rear left tyre and the stored charge air fault.';
    S.lock = pinLock;
    if (ipLong) {
        S.ip = [['wlan_bridge', '172.16.222.97', '255.255.255.224', 27], ['vlan77', '160.48.199.225', '255.255.255.224', 27], ['vlan73', '160.48.199.99', '255.255.255.224', 27]].map((q) => ({ name: q[0], address: q[1], mask: q[2], bits: q[3] }));
        S.ipSeen = [{ name: 'wlan_bridge', address: '172.16.222.105' }, { name: 'vlan77', address: '160.48.199.226' }, { name: 'vlan73', address: '160.48.199.16' }];
        const at = S.report.split('\n');
        S.report = at.slice(0, 3).concat(['801C7D', 'CD043D', 'CD0468', 'CD0BFF', 'CD1410', 'CD990B'].map((c) => '  ' + c + ' Fault words of this code (gateway), seen 11 times.'), ['  and 8 more.'], at.slice(-6)).join('\n');
    }
    if (diagOwn) S.diag = diagOwn;
    Object.assign(S, KEYS);
    S.tyreSets = TYRE_SETS;   // the driver's own sets (main.js puts them in with the demo on too)
    return S;
}
// a summer and a winter set kept, summer on the car: the Tyres page's tile and the Tyre sets dialog (T231)
const TYRE_SETS = { on: 'summer', sets: {
    summer: { front: { p: 2.4, w: 225, a: 45, r: 18 }, rear: { p: 2.6, w: 255, a: 40, r: 18 } },
    winter: { front: { p: 2.5, w: 205, a: 55, r: 16 }, rear: { p: 2.6, w: 205, a: 55, r: 16 } } } };
const V = { page: 0, mode: 'main', mem: 'fault', unit: null, first: 0, detail: null, histSel: 0, dialog: null, helpSel: 0,
    // the shots are demo data: Demo data On, so the header shows the DEMO pill and every card says DEMO (D26)
    values: { demo: 'on', demoCar: (CAR || E.demoCar('b48')).id } };
// Settings, Send a report: the flow as the app makes it (lib/report.js), on the app's own app.json
V.report = new (require('../lib/report').Flow)(() => ({ spec: require('../apps/p96_health/app.json'), get: () => undefined }));
// the side menu in the car frame (tools/carframe.js preloaded): the pages, the one shown
if (global.CF) global.CF.tabs = () => [VIEW.TABS, V.page, V.mode];
const noop = () => {};
const A = new Proxy({}, { get: (o, k) => (k === 'pick' ? (p) => { const d = V.dialog.d; const i = d.pick.indexOf(p); if (i >= 0) d.pick.splice(i, 1); else d.pick.push(p); } : noop) });

let t0 = clock;
function frame() {
    const rec = UI.shotRec(Recorder);
    VIEW.draw(rec, state(), V, A, (clock - t0) / 1000);
    return rec;
}
function png(rec, file, scale) {
    const cv = new Canvas(UI.RW, UI.RH + UI.SHOT_EXTRA);
    play(rec.words(), cv);
    if (!scale) { fs.writeFileSync(file, cv.png(9)); return; }
    fs.writeFileSync(file, cv.png(1));
}
/** Let everything glide to rest (2 s of 60 fps frames), then draw one more. */
function settle(ms) { for (let i = 0; i < (ms || 2000) / 16; i++) { clock += 16; frame(); } return frame(); }

const shots = [];
function shot(name, setup, check) {
    if (ONLY && !ONLY.test(name)) { setup(); return null; }
    Object.assign(V, { page: 0, mode: 'main', mem: 'fault', unit: null, first: 0, detail: null, histSel: 0, dialog: null, helpSel: 0, diagSel: null, diagSetup: false });
    UI.closeInfo(); settle(400);
    setup();
    settle(name === 'help' ? 2600 : 1600);
    clock += 60000 - ((clock - t0) % 60000) + 59200;
    settle(50);
    const rec = frame();
    png(rec, path.join(out, name + '.png'));
    if (check) check(rec);
    shots.push(name);
    return rec;
}
const onlyDialogButtons = (n) => (rec) => {
    if (rec.targets.length !== n) throw new Error('a dialog must leave only its ' + n + ' buttons pressable, found ' + rec.targets.map((q) => q.key).join(','));
};
const popupOnly = (rec) => { if (rec.targets.map((q) => q.key).join(',') !== 'p96popx,p96popok') throw new Error('popup: the page can still be pressed'); };
const S0 = state();
const clearUnits = S0.units.filter((u) => u.dtcs.some((d) => d.mem === 'fault'));
const dlg = (d) => { V.dialog = { d: d, open: true, a: 1 }; };
/** The Clear faults dialog as the app builds it, with these units ticked (default: as it opens, the engine unit not ticked). */
const clearDlg = (ticked) => VIEW.clearDialog(clearUnits, ticked || M.clearDefaults(clearUnits), { tick: noop, all: noop, cancel: noop, run: noop });

if (CAR) {
    const pages = M.pagesFor(state().caps, state());
    pages.forEach((i) => shot(VIEW.TABS[i].toLowerCase().replace(/ /g, '-'), () => { V.page = i; }));
    if (pages.indexOf(8) >= 0) ['rough', 'ignition'].forEach((k) => shot('engine-' + k, () => { V.page = 8; V.cyl = k; }));
    shot('help-engine', () => { V.mode = 'help'; V.helpSel = T.TOPICS.findIndex((tp) => /per cylinder/.test(tp.title)); });
    if (pages.indexOf(8) >= 0) { Object.assign(V, { page: 8, mode: 'main', dialog: null }); UI.closeInfo(); settle(300); UI.openInfo(VIEW.info('misfire')); settle(2600); png(frame(), path.join(out, 'popup-misfire.png')); shots.push('popup-misfire'); UI.closeInfo(); }
    console.log('%s: %d pictures in %s (%s)', CAR.id, shots.length, out, shots.join(', '));
} else if (!gifDir) {
    // pages
    const infos = (rec) => { if (!rec.targets.some((q) => /^p96info/.test(q.key))) throw new Error('no (i) on the page'); };
    VIEW.TABS.forEach((tab, i) => shot(tab.toLowerCase().replace(/ /g, '-'), () => { V.page = i; }, infos));
    shot('faults-info', () => { V.page = 1; V.mem = 'info'; });
    shot('faults-permanent', () => { V.page = 1; V.mem = 'perm'; });
    shot('faults-history', () => { V.page = 1; V.mem = 'history'; });
    shot('faults-unit', () => { V.page = 1; V.unit = 0x40; });
    shot('faults-readiness', () => { V.page = 1; V.mem = 'ready'; });
    // Faults, Car: every unit that answered the scan where it sits in the car
    shot('faults-car', () => { V.page = 1; V.mem = 'car'; });
    shot('fault-details', () => { V.page = 1; V.detail = M.listOf(S0.units, 'fault')[0]; });
    // words on two lines (his car 2026-12-23), a raw freeze frame, and a note without words
    const DME8 = require('../faults/60.json');
    shot('fault-two-lines', () => { T.setOnline({ 60: DME8 }); V.page = 1; V.detail = { addr: 0x60, code: 'E12C3B', status: 0x27, mem: 'fault' }; V.context = M.contextRows({ records: [{ record: 1, did: 0x1750, data: [1, 2, 0x51, 0x19, 9, 9, 0x17, 0, 4, 4, 0x85, 0x17, 3, 3] }], snapshot: { record: 1, did: 0x1750, data: [1, 2, 0x51, 0x19, 9, 9, 0x17, 0, 4, 4, 0x85, 0x17, 3, 3] } }); });
    shot('fault-note', () => { T.setOnline({}); V.context = null; V.page = 1; V.mem = 'info'; V.detail = { addr: 0x5D, code: '5D006B', status: 0x2F, mem: 'info' }; });
    // Share with three networks and fourteen faults: more than the room holds
    shot('share-long', () => { V.page = VIEW.TABS.indexOf('Share'); ipLong = true; }); ipLong = false;
    shot('fault-records', () => { V.page = 1; V.mem = 'info'; V.detail = M.listOf(S0.units, 'info').filter((d) => d.code === '482FE1')[0]; });
    // Diagnose: a kept moment drawn, and the garage test's choices
    const DG = require('../apps/p96_health/diagnose'), diagAt = () => DG.demoDiag(clock).view(clock);
    shot('diagnose-timeline', () => { V.page = M.DIAG_PAGE; const l = diagAt().caught, c = l.filter((q) => q.check === 'boost' && q.data.boost.length > 140)[0] || l[1]; V.diagSel = c.id + '|' + c.t; });
    // a Freeze of the driver's own, as the app opens it; its own drive, so the other pictures stay as they are
    shot('diagnose-freeze', () => { V.page = M.DIAG_PAGE; const d = new DG.Diag({ demo: true }), v = new DG.Drive(clock - 172000); for (let t = clock - 172000; t < clock; t += 100) d.sample(v.step(t)); d.freeze(clock); diagOwn = d.view(clock); V.diagSel = VIEW.diagKey(diagOwn.caught[0]); });
    diagOwn = null;
    shot('diagnose-test', () => { V.page = M.DIAG_PAGE; V.diagSetup = true; });
    // the clear dialog: its two buttons, "All but the engine" and one tick per unit stay pressable
    shot('clear', () => { V.page = 1; dlg(clearDlg()); }, onlyDialogButtons(2 + 1 + clearUnits.length));
    // the PIN lock over the confirmation it was asked from (T264)
    { const { Pin } = require('../lib/pin'); pinLock = new Pin({ now: () => 0, load: () => ({ salt: 'a', hash: 'b' }), save() {} }); pinLock.ask('open'); pinLock.key('1'); pinLock.key('2');
        shot('clear-pin', () => { V.page = 1; dlg(clearDlg()); }); pinLock = null; }
    shot('clear-engine', () => { V.page = 1; dlg(clearDlg(clearUnits.map((u) => u.addr))); }, onlyDialogButtons(2 + 1 + clearUnits.length));
    shot('cleared', () => {
        V.page = 1;
        dlg({ label: 'Fault memory cleared', labelColor: 'warm', h: 420, title: 'Cleared 2 of 2 units', text: VIEW.clearedText([0x12], [], true),
            buttons: [{ label: 'OK', run: noop }, { label: 'See readiness', kind: 'primary', run: noop }] });
    }, onlyDialogButtons(2));
    shot('service-add', () => {
        V.page = 3;
        const d = { label: 'Add a part', title: 'Pick what you plan to change', w: 1080, h: 460, pick: ['Air filter', 'Cabin filter'] };
        d.body = VIEW.addPartBody(state(), { dialog: d }, A);
        d.buttons = [{ label: 'Cancel', run: noop }, { label: 'Add 2', kind: 'primary', run: noop }];
        dlg(d);
    });
    shot('service-reset', () => {
        V.page = 3;
        dlg({ label: 'Reset service item', labelColor: 'warm', h: 360, title: 'Reset brake fluid?',
            text: 'Only after the work was done. The car then counts this item down again from today, as after a workshop service.\n\nNow: 8 months left.',
            note: 'Only with the engine off and the ignition on.', buttons: [{ label: 'Cancel', run: noop }, { label: 'Yes, reset', kind: 'bad', run: noop }] });
    }, onlyDialogButtons(2));
    // Tyres, Your tyre sets: the dialog as the app opens it (main.js askTyreSets), the set on the car picked
    shot('tyre-sets', () => {
        V.page = 4;
        const h = { sel: () => TYRE_SETS.on, pick: noop, step: noop, onCar: noop };
        dlg({ label: 'Tyre sets', title: 'Your tyre sets', h: 470, body: VIEW.tyreSetsBody(() => TYRE_SETS, () => 'metric', h),
            buttons: [{ label: 'Close', kind: 'primary', run: noop }] });
    });
    shot('reminder', () => {
        dlg({ label: 'Reminder', labelColor: 'warm', h: 330, title: '2 things coming up',
            text: 'Engine oil (our interval): 2 800 km\n\nLosing about 0.03 bar a week while the others hold.', buttons: [{ label: 'OK', kind: 'primary', run: noop }] });
    });
    // Clear pressed on a list read with the engine running, and the engine unit's own refusal (his car 2026-12-23)
    shot('clear-read-again', () => { const s = M.clearStop({ ran: true, car: 5 }); dlg({ label: 'Clear fault memory', labelColor: 'warm', title: s.title, text: s.text, h: 420, buttons: [{ label: 'Cancel', run: noop }, { label: 'Read again', kind: 'primary', run: noop }] }); });
    shot('clear-ignition-off', () => { const s = M.clearStop({ car: 5 }); dlg({ label: 'Clear fault memory', labelColor: 'warm', title: s.title, text: s.text, h: 420, buttons: [{ label: 'Cancel', run: noop }, { label: 'Clear anyway...', run: noop }, { label: 'Read again', kind: 'primary', run: noop }] }); });
    shot('clear-code-22', () => dlg({ label: 'Clear fault memory', labelColor: 'warm', title: 'Fault memory cleared, 1 not cleared', text: VIEW.clearedText([0x60], [{ addr: 0x12, why: 'code 22: conditions not right' }], false, [], 5), h: 420, buttons: [{ label: 'OK', kind: 'primary', run: noop }] }));
    // Describe faults: every code still without words, under its unit
    shot('describe-left', () => dlg(VIEW.wordsDialog([[0x10, 21], [0x12, 3], [0x40, 6], [0x60, 2], [0x61, 1], [0x63, 1]].map((q) => ({ addr: q[0], name: M.unitName(q[0]), codes: Array.from({ length: q[1] }, (_, i) => (0x100100 + q[0] * 4096 + i).toString(16).toUpperCase()) })), noop)));
    // Describe faults without internet: what the uplink says is missing, in a dialog whose OK stays readable on any accent
    shot('describe-offline', () => {
        const w = require('../lib/uplink').why(path.join(out, 'no-uplink-status.json'));
        dlg({ label: 'Describe faults', labelColor: 'warm', h: 420, title: w.title, text: w.text, buttons: [{ label: 'Cancel', run: noop }, { label: 'Install Internet uplink', kind: 'primary', run: noop }] });
    }, onlyDialogButtons(2));
    shot('describe-phone', () => {
        const w = require('../lib/uplink').why(path.join(__dirname, '..', 'tests', 'fixtures', 'uplink-searching.json'));
        dlg({ label: 'Describe faults', labelColor: 'warm', h: 420, title: w.title, text: w.text, buttons: [{ label: 'OK', kind: 'primary', run: noop }] });
    }, onlyDialogButtons(1));
    shot('help', () => { V.mode = 'help'; });
    shot('settings', () => { V.mode = 'settings'; });
    const keyRows = (n, o) => shot('settings-key' + n, () => { UI.settingsShow('Recorder by a wheel key'); V.mode = 'settings'; KEYS = o; });
    keyRows('', { keyList: true, keyName: 'Wheel key 12-4' }); keyRows('-nolist', { keyList: false }); keyRows('-taken', { keyTaken: 'Exhaust' });
    const nolist = new (require('../lib/keypage').KeyPage)({ hold: { supported: false, ready: () => true, watch() {} }, app: 'p96_health', key: () => null, save() {}, now: () => 0, other: /^ *other: '(.*)' }\);/m.exec(fs.readFileSync(path.join(APP, 'main.js'), 'utf8'))[1].replace(/\\'/g, '\'') });
    nolist.open('try'); keyRows('-page', { keyList: false, keyPage: nolist }); KEYS = null;
    shot('help-recorder', () => { V.mode = 'help'; V.helpSel = T.TOPICS.findIndex((tp) => tp.title === 'Recorder'); });
    shot('recorder-kept', () => { V.page = M.RECORDER_PAGE; V.dialog = { open: true, a: 1, d: { label: 'Recorder', title: 'Last minutes kept', text: 'What changed in the last 10 minutes, and the 2 minutes from now, is on the Recorder page.', h: 330, labelColor: 'ok', buttons: [{ label: 'OK', kind: 'primary', run: noop }] } }; });
    // every info popup, from the page its card is on
    const PAGE_OF = { score: 0, faults: 0, battery12: 0, oil: 0, service: 0, tyres: 0, cc: 0, byUnit: 1, memories: 1, timeline: 1, readiness: 1, rest: 2, start: 2, charge: 2,
        verdict: 2, nights: 2, cbs: 3, ours: 3, parts: 3, pressure: 4, trend: 4, levels: 5, warmup: 5, hist: 6, changes: 6, qr: 7, huCpu: 12, huMemory: 12, huOurs: 12, huUp: 12, huApps: 12, huSays: 12 };
    fs.mkdirSync(path.join(out, 'popups'), { recursive: true });
    Object.keys(T.INFO).forEach((k) => {
        Object.assign(V, { page: PAGE_OF[k] || 0, mode: 'main', mem: k === 'timeline' ? 'history' : k === 'readiness' ? 'ready' : 'fault', dialog: null, detail: null });
        UI.closeInfo(); settle(300);
        UI.openInfo(VIEW.info(k));
        settle(2600);
        // the animations loop every 4, 5 or 6 s: show them near the end of a loop, where they are complete
        clock += 60000 - ((clock - t0) % 60000) + 59200;
        const rec = frame();
        png(rec, path.join(out, 'popups', k + '.png'));
        popupOnly(rec);
        shots.push('popups/' + k);
    });
    // the README's main picture of the popup
    fs.copyFileSync(path.join(out, 'popups', 'rest.png'), path.join(out, 'popup.png'));
    UI.closeInfo(); settle(300);
    // a frame's cost, per page (the part the GPU path pays every frame)
    const ms = VIEW.TABS.map((tab, i) => {
        Object.assign(V, { page: i, mode: 'main', mem: 'fault', dialog: null, detail: null });
        settle(300);
        const s = realNow(), n = 60;
        for (let k = 0; k < n; k++) { clock += 16; frame(); }
        return tab + ' ' + ((realNow() - s) / n).toFixed(2);
    });
    console.log('%d pictures in %s\nms per frame (record only, with the state built): %s', shots.length, out, ms.join(', '));
} else {
    // the demo GIF: 960 px wide frames at 12.5 per second, the app used as a person would
    let n = 0;
    const take = (secs) => { for (let i = 0; i < secs * 12.5; i++) { for (let k = 0; k < 5; k++) { clock += 16; if (k < 4) frame(); } png(frame(), path.join(out, 'f' + ('0000' + (n++)).slice(-4) + '.png'), true); } };
    Object.assign(V, { page: 0 });
    // the score fills from 0: start the ring from nothing
    const S1 = state();
    take(0.1);
    take(2.2);
    V.page = 1; take(1.6);
    V.detail = M.listOf(S1.units, 'fault')[0]; take(1.6);
    V.detail = null; V.mem = 'history'; take(1.6);
    V.mem = 'ready'; take(1.8);
    V.mem = 'fault';
    dlg(clearDlg());
    const fadeIn = (secs) => { const steps = secs * 12.5; for (let i = 0; i < steps; i++) { V.dialog.a = Math.min(1, (i + 1) / 3); take(0.08); } };
    fadeIn(1.6);
    V.dialog.d = clearDlg(clearUnits.map((u) => u.addr)); take(2.0);
    V.dialog = null;
    V.page = 2; take(1.4);
    UI.openInfo(VIEW.info('rest')); take(3.4); UI.closeInfo(); take(0.4);
    V.page = 3; take(1.6);
    V.page = 4; take(1.4);
    V.page = 5; take(1.2);
    V.page = 6; take(1.2);
    V.page = 7; take(1.6);
    V.mode = 'help'; take(2.4);
    V.mode = 'settings'; take(1.4);
    console.log('%d GIF frames in %s', n, out);
}
