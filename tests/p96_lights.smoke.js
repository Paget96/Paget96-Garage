// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
process.env.GARAGE_MENU = 'off';
/**
 * Lights run whole, on a pretend G20: main.js started with the kit's own modules and a fake head unit whose diagnostic
 * link takes one request at a time (a second one is turned away, as the real one does). Every control is pressed and what
 * reaches the car is checked:
 *
 *   - nothing is refused because two parts of the app ask at once
 *   - Ambient: a colour for all and one for a region; a region's colour is not written over by the other one's; both stay
 *     when the app is left; The car's own colour gives every light back
 *   - Shows: the lamps and the cabin's colour go out, the show goes on past its first round, Stop ends it and the cabin is
 *     back in the colour it had; a flash show flashes the high beam; a moving car starts nothing
 *   - Lamps now reads the headlights while an app next door reads the same unit
 *   - a diagnostic link that is not there at the start is opened later
 *
 *   node tests/p96_lights.smoke.js        (Node 8 or newer; takes about 40 s)
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const RT = path.join(ROOT, 'kit', 'runtime');
const { Recorder } = require(path.join(RT, 'record'));
// the words drawn on the last picture
let drawn = [];
{ const text0 = Recorder.prototype.text; Recorder.prototype.text = function (s) { drawn.push(String(s)); return text0.apply(this, arguments); }; }

// in a folder of its own: an app looks for the others beside it, and the temp folder has thousands of entries
const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'p96li-')), 'p96_lights');
fs.mkdirSync(dir);
const APP = path.join(ROOT, 'apps', 'p96_lights');
fs.readdirSync(APP).filter((f) => /\.js(on)?$/.test(f)).forEach((f) => fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(APP, f))));
fs.readdirSync(path.join(ROOT, 'lib')).filter((f) => /\.js$/.test(f)).forEach((f) => fs.writeFileSync(path.join(dir, 'garage_' + (f === 'cartime.js' ? 'time.js' : f)), fs.readFileSync(path.join(ROOT, 'lib', f))));
fs.mkdirSync(path.join(dir, 'kit'));
fs.symlinkSync(path.join(ROOT, 'salon'), path.join(dir, 'salon'), 'junction');      // the look library, as tools/build.py with_salon puts it
fs.readdirSync(RT).forEach((f) => { if (f !== 'mgu.js') fs.symlinkSync(path.join(RT, f), path.join(dir, 'kit', f)); });
fs.writeFileSync(path.join(dir, 'kit', 'mgu.js'), 'module.exports = { run: (a) => { global.__p96app = a; } };');
fs.mkdirSync(path.join(dir, 'data'));
// the notes the apps share: a folder of this run's own, since /tmp has those of other runs (a colour one of them learned for
// the same drive mode was taken as this car's, 2026-12-16)
const NOTES = path.join(path.dirname(dir), 'tmp');
fs.mkdirSync(NOTES);
process.env.P96_TMP = NOTES;

/* ---------- the pretend car ---------- */
const REQ_MS = 20;                        // a request's time on the link (the real one takes about 200)
const sent = [], refused = [], watchers = {}, frames = [];
let busyUntil = 0, proxyOk = false, session = 1;
const hx = (n) => (n < 16 ? '0' : '') + n.toString(16).toUpperCase();
const cabin = {};                         // 'bus/nad' -> { rgb, bright } | null (the car's own)
const LAMPS = [0x0f, 0x0e, 0x0c, 0x12, 0x10, 0x04];      // bus 1's light places, the second bus has its own
const BUS = [{ read: 'DA5F', write: 'DA5E', locs: LAMPS }, { read: 'E3D1', write: 'E3D1', locs: [0x15, 0x17, 0x13, 0x01] }];
BUS.forEach((b, i) => b.locs.forEach((x, n) => { cabin[i + '/' + (n + 1)] = null; }));
const fnSeen = [], cabinSeen = [];
let rightChannels = 15, wheel = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xFD, 0xFD, 0xFD], wheelReads = 0;
let doorRedLoc = null, carRgb = [30, 20, 10], floorRgb = null, stuckHue = 4095, frontDead = false, lightReads = 0, lightDead = 0;
function reply(target, sid, d) {
    const did = hx(d[0] || 0) + hx(d[1] || 0), echo = [sid + 0x40].concat(d.slice(0, 2));
    if (sid === 0x10) { session = d[0]; return [0x50, d[0]]; }
    if (sid === 0x3E) return [0x7E, 0];
    if (target === 0x40 && sid === 0x22) {
        for (const b of BUS) if (did === b.read) {
            if (frontDead) { lightDead++; return null; }
            lightReads++;                // answered now, in the colour the car has now
            const out = [];
            for (let i = 0; i < 26; i++) out.push.apply(out, i < b.locs.length ? [b.locs[i]].concat(b.locs[i] === doorRedLoc ? [0, 0, 254] : ((c) => [c[2], c[1], c[0]])(floorRgb && b.locs[i] <= 0x04 ? floorRgb : carRgb), [50, 0, 0, 0, 0, 0]) : [0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
            return echo.concat(out);
        }
        if (did === 'F150') return echo.concat([0x0F, 0x26, 0x80]);
        if (did === 'D542') return echo.concat(new Array(20).fill(0));
        if (did === 'E3B9') return echo.concat([0, 1, 0, 1], new Array(61).fill(0));
        if (did === 'E468') return echo.concat([1]);         // the body module's drive mode: Sport (T450)
        if (did === 'E4B4' && wheel) { wheelReads++; return echo.concat(wheel); }
        return [0x7F, 0x22, 0x31];
    }
    if (target === 0x40 && sid === 0x2E) {
        if (did === 'D542') { if (session !== 3) return [0x7F, 0x2E, 0x7F]; fnSeen.push({ fn: d[3], ticks: d[5], at: Date.now() }); return echo; }
        const bus = BUS.findIndex((b) => b.write === did);
        if (bus < 0) return [0x7F, 0x2E, 0x31];
        const keys = d[2] === 0 ? BUS[bus].locs.map((x, n) => bus + '/' + (n + 1)) : [bus + '/' + d[2]];
        keys.forEach((k) => { cabin[k] = d[3] ? { rgb: d.slice(5, 8), bright: d[4], secs: d[8] } : null; });
        cabinSeen.push({ bus: bus, nad: d[2], on: d[3], rgb: d.slice(5, 8).join(), bright: d[4], at: Date.now() });
        return echo;
    }
    if ((target === 0x43 || target === 0x44) && sid === 0x22 && did === 'D6DB') {
        const out = [];
        for (let c = 0; c < (target === 0x44 ? rightChannels : 15); c++) out.push(c === 2 ? 80 : 0, 0, 0, 0, 0);
        return echo.concat(out);
    }
    return [0x7F, sid, 0x31];
}
const answer = (ecu, r) => frames.forEach((h) => h({ udsResponse: Buffer.from([0, 0, 0, 0, 0, 0, ecu, 0, 0].concat(r)) }));
const signals = {
    watch(iface, inst, handlers) {
        // (two parts of the app may watch one signal, as with the kit's: each is told)
        const w = watchers[iface] = watchers[iface] || {};
        Object.keys(handlers).forEach((k) => { const was = w[k]; w[k] = was ? (v) => { was(v); handlers[k](v); } : handlers[k]; });
        return Promise.resolve({ iface: iface, available: true, proxy: { fake: true } }); },
    proxy() { return proxyOk ? Promise.resolve({ fake: true }) : Promise.reject(new Error('the service is not there yet')); },
    on(p, name, fn) { frames.push(fn); return Promise.resolve(); },
    onAvailable(p, fn) { fn(true); return Promise.resolve(); },
    // the car's own Ambient light menu: the place asked for is taken, said, and its own lights have that colour
    set(p, name, v) {
        const n = Number(/\d+$/.exec(v.controlMenuAmbientePanoramicRoofInteriorLighting)[0]);
        // (place 4 is two-tone, as on a G20: the dash white, the floor and the roof in the colour)
        menuSet.push(n); floorRgb = menuColour(n); carRgb = n === 4 ? [255, 250, 245] : menuColour(n);
        setTimeout(() => watchers['de.bmw.infotainment.misc.ComfortFunctionIuK'].statusAmbientLightInteriorColour({ statusHueInteriorLighting: stuckHue, statusMenuAmbientePanoramicRoofInteriorLighting: 'FARBAUSWAHL_' + n }), 50);
        return Promise.resolve();
    },
    call(p, method, req) {
        const d = Array.prototype.slice.call(req.udsData), what = hx(req.targetAddress) + ' ' + hx(req.serviceID) + ' ' + d.map(hx).join(' ');
        // the link is busy until it answers, at most REQ_MS by the clock, as the car's is: a test process held up by a busy
        // PC does not keep it busy longer (that turned the app's own asks again away, F363)
        if (Date.now() < busyUntil) { refused.push(what + ', ' + (Date.now() - busyUntil + REQ_MS) + ' ms after ' + sent[sent.length - 1]); return Promise.resolve('APP_REQUEST_TEMPORARILY_NOT_ACCEPTED'); }
        busyUntil = Date.now() + REQ_MS; sent.push(what);
        // an app next door reads the same unit: its answer comes first, and is not ours
        setTimeout(() => answer(req.targetAddress, [0x62, 0x12, 0x34, 1, 2, 3]), REQ_MS / 2);
        // (free once it has answered too: a timer can fire a millisecond before Date.now() says REQ_MS)
        setTimeout(() => { busyUntil = 0; const r = reply(req.targetAddress, req.serviceID, d); if (r) answer(req.targetAddress, r); }, REQ_MS);
        return Promise.resolve('NO_ERROR');
    },
};
const menuSet = [], menuColour = (n) => (n === 12 ? [255, 250, 245] : [[255, 0, 0], [255, 140, 0], [200, 255, 0], [0, 255, 0], [0, 255, 160], [0, 255, 255], [0, 120, 255], [0, 0, 255], [120, 0, 255], [220, 0, 255], [255, 0, 120]][n - 1]);
const store = {}, infos = [], tail = [];
// the app's last log lines, printed when a run fails (F443: why a show stopped on a busy PC)
let capped = false;          // a show ended early: its 30 s at most (lamps.js PLAY_MS), or the PC stalled the speed 10 s (still.js)
const logged = (s) => { if (/Sequence done \(\d+ s at most\)|Sequence stopped: the car's speed stopped coming/.test(s)) capped = true; tail.push(Date.now() % 100000 + ' ' + s); if (tail.length > 40) tail.shift(); };
const settings = { get: (k) => store[k], set: (k, v) => { store[k] = v; }, onChange() {} };
let lastCv = null, visible = null, renderFn = null;
const ctx = {
    log: { info(s) { logged(s); if (typeof s === 'string' && /drive mode (signal|in the body module)|lights: M (setup|configuration|Hybrid): /.test(s)) infos.push(s); }, warn: logged, error: logged }, settings: settings, signals: signals, dataDir: path.join(dir, 'data'),
    spec: JSON.parse(fs.readFileSync(path.join(APP, 'app.json'), 'utf8')),
    ui: { image: (n, cv) => { lastCv = cv; return Promise.resolve(); }, onClick() {}, onVisible: (f) => { visible = f; }, isVisible: () => true },
    canvas: (w, h) => { drawn = []; return new Recorder(w, h); }, loop: (name, fps, fn) => { renderFn = fn; return { kick() {} }; }, onTab() {}, hideButton() {},
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// the speed as the car gives it: the change, then the app's re-read every 2 s answering the same (pollMs, F342)
let speedNow = null, speedPoll = null;
const speed = (kmh) => {
    speedNow = kmh;
    const send = () => watchers['de.bmw.infotainment.vehicle.Vehicle2'].statusCarSpeed2({ speedVehicleCentreOfGravity: speedNow / 0.015625 });
    send();
    if (!speedPoll) { speedPoll = setInterval(send, 2000); speedPoll.unref(); }
};
async function frame() { lastCv = null; for (const end = Date.now() + 5000; !lastCv && Date.now() < end;) { await sleep(20); await renderFn(); } return lastCv; }
const LISTS = ['lmodeslane', 'lreglane', 'lmorelane', 'lctllane', 'p96set|LIGHTS|Lights'], UIS = require(path.join(dir, 'garage_ui.js'));
async function tap(key) {
    let cv, t; const end = Date.now() + 5000;
    const here = async () => { cv = await frame(); t = cv.targets.filter((q) => (key instanceof RegExp ? key.test(q.key) : q.key === key))[0]; };
    do { await here(); } while (!t && Date.now() < end);
    // out of sight in a list a finger scrolls (no buttons page it): brought in as a finger would, and what is there is pressed
    for (let y = 60; !t && y <= 2400; y += 60) { LISTS.forEach((k) => UIS.scrollTo(k, y)); await here(); }
    assert.ok(t, 'no target ' + key + ' (' + cv.targets.map((q) => q.key).join(',') + ')');
    t.run();
    LISTS.forEach((k) => UIS.scrollTo(k, 0));
}
/** The effect number n (P.EFFECTS): its name where they stand side by side, else out of the list the chosen one opens. */
async function effect(n) {
    const cv = await frame();
    if (cv.targets.some((q) => q.key === 'p96seg|leffect|' + n)) return tap('p96seg|leffect|' + n);
    await tap('p96seg|leffect'); await tap('p96pick|' + n);
}
/** Whether the effect number n is offered, looked up the same way; the list is closed again. */
async function offered(n) {
    let cv = await frame();
    if (cv.targets.some((q) => q.key === 'p96seg|leffect|0')) return cv.targets.some((q) => q.key === 'p96seg|leffect|' + n);
    await tap('p96seg|leffect'); cv = await frame();
    assert.ok(cv.targets.some((q) => q.key === 'p96pick|0'), 'the list of effects is open');
    const has = cv.targets.some((q) => q.key === 'p96pick|' + n);
    await tap('p96pick|0');
    return has;
}
/*
 * Waits end as soon as fn() holds; the limit only decides how long a failing run takes. A drive mode counts after 3 s, then
 * every light fades over and each write waits for its unit: with other tests running that took over 8 s (F359, F363), so
 * 90 s; a shared PC running other lanes' tests at once has been 3 times slower still (F443).
 */
async function until(what, fn, ms) { for (const end = Date.now() + (ms || 90000);Date.now() < end;) { if (fn()) return; await sleep(20); await renderFn(); } assert.fail('never: ' + what + ' (' + sent.length + ' sent, ' + fnSeen.length + ' lamp writes, ' + cabinSeen.length + ' cabin writes, session ' + session + ', last ' + sent[sent.length - 1] + ')'); }
const vals = () => Object.keys(cabin).map((k) => cabin[k]);
const is = (c, rgb) => !!c && c.rgb.every((v, i) => Math.abs(v - Math.min(254, rgb[i])) < 2);
const ok = (s) => console.log('ok   ' + s);

(async function () {
    require(path.join(dir, 'main.js'));
    const P = require(path.join(dir, 'pages.js'));
    await global.__p96app.start(ctx);
    visible('MAIN', true);
    await sleep(300);
    assert.strictEqual(sent.length, 0, 'no link yet');
    proxyOk = true;
    await until('the link opened later and the lights found', () => store.lightsKnown && store.lightsKnown.length === 10, 120000);
    ok('a link missing at the start is opened later');
    // M Drive's raw value is logged once when it changes, not at every re-read (F417, T601); one that names no mode changes nothing
    watchers['de.bmw.infotainment.misc.MDrive'].controlDisplayMSystems({ engine: 'x' });
    watchers['de.bmw.infotainment.misc.MDrive'].controlDisplayMSystems({ engine: 'x' });
    assert.strictEqual(infos.filter((s) => /drive mode signal M Drive: \{"engine":"x"\}/.test(s)).length, 1, 'the raw M Drive value is logged once');
    ok('the raw M Drive value is logged once when it changes');
    // which M setup is on (F536), for the log alone: once a change, and a value that moves all the time not for ever
    { const M = watchers['de.bmw.infotainment.misc.MDrive'], on = (x) => M.controlDisplayMSystemsMDrive({ controlDisplayMSystemsDisclaimerMDrive: x });
        on('M1_AKTIV'); on('M1_AKTIV'); on('KEINE_MKONFIGURATION_AKTIV'); M.statusMConfigurationMDrive({ a: 1 }); M.statusMConfigurationMDrive(undefined);
        for (let i = 0; i < 100; i++) M.statusMHybrid2({ n: i });
        const of = (n) => infos.filter((s) => s.indexOf('lights: ' + n + ': ') === 0).length;
        assert.deepStrictEqual([of('M setup'), of('M configuration'), of('M Hybrid')], [2, 1, 30]); }
    ok('what an M car says of its M setups is logged once a change');
    // the body module's own drive mode (22 E468) read once after a change of either signal, logged (T450, F417)
    await until('the drive mode read from the body module', () => infos.some((s) => /drive mode in the body module \(22 E468\): 1 \(sport\)/.test(s)), 20000);
    ok('the drive mode of the body module is read after a change and logged');

    // Ambient
    const A = P.COLOURS[0][1], B = P.COLOURS[2][1];
    await tap('lcol|0');
    await until('every light in the colour', () => vals().every((c) => is(c, A)));
    // the first region chip (not All, not the Lines or Backlight group)
    const region = P.regionsOf(store.lightsKnown).filter((r) => r[0] !== 'all' && !P.GROUPS.some((g) => g[0] === r[0]))[0][0], inReg = store.lightsKnown.filter((l) => P.regionOf(l) === region).map((l) => l.bus + '/' + l.nad);
    assert.ok(inReg.length && inReg.length < 10, 'a region with some of the lights');
    await tap('lreg|' + region); await tap('lcol|2');
    await until('the region in its own colour', () => inReg.every((k) => is(cabin[k], B)));
    // the last fade and its writes once more (AGAIN_MS) end first: no write for 2.5 s, however busy the PC is
    for (const end = Date.now() + 60000; ;) {
        const last = cabinSeen.length ? cabinSeen[cabinSeen.length - 1].at : 0;
        if (Date.now() - last >= 2500) break;
        assert.ok(Date.now() < end, 'the region\'s colour never settled');
        await sleep(100); await renderFn();
    }
    // A held colour is renewed RENEW_MS (40 s) after its write: on a busy PC the first colour can reach that inside the
    // 7 s below (F443). A renewal writes each light again in the colour it has (and once more AGAIN_MS later); a flash
    // writes the other one's colour over it (a write to a whole bus counts for each of its lights), or keeps writing.
    const n0 = cabinSeen.length;
    await sleep(7000);
    const want = (k) => (inReg.indexOf(k) >= 0 ? B : A), touched = {}, wrong = [];
    cabinSeen.slice(n0).forEach((c) => (c.nad === 0 ? Object.keys(cabin).filter((k) => k.indexOf(c.bus + '/') === 0) : [c.bus + '/' + c.nad]).forEach((k) => {
        touched[k] = (touched[k] || 0) + 1;
        if (!c.on || !is({ rgb: c.rgb.split(',').map(Number) }, want(k)) || touched[k] > 3) wrong.push(k + ' ' + c.rgb);
    }));
    assert.deepStrictEqual(wrong, [], 'two still colours: nothing is written over and over (it flashed the regions); the region ' + inReg.join(' ') + ', written ' + JSON.stringify(cabinSeen.slice(n0)));
    Object.keys(cabin).forEach((k) => assert.ok(is(cabin[k], inReg.indexOf(k) >= 0 ? B : A) && cabin[k].secs >= 60, k));
    ok('a region keeps its colour, held, not written over');
    visible('MAIN', false); await sleep(1500);
    assert.ok(vals().every(Boolean), 'the colours stay when the app is left');
    assert.ok(store.ambientKept && store.ambientKept.regions[region], 'and are kept for the next start');
    visible('MAIN', true);
    ok('the colours stay when the app is left');

    // Shows
    await tap('p96tab1');
    const PF = require(path.join(dir, 'profiles.js')), party = PF.inGroup('Party', { mine: [] }), di = party.findIndex((p) => p.id === 'disco');
    speed(40); await tap('lpre|disco'); fnSeen.length = 0; await tap('p96button|lplay'); await sleep(500);
    assert.strictEqual(fnSeen.length, 0, 'the car moves: nothing starts');
    speed(0); await sleep(100);
    cabinSeen.length = 0; await tap('p96button|lplay');
    // A show stops at 30 s whatever it played: a PC busy enough to slow its beats ends it before a second round, or even
    // before 9 beats (F443). That end is taken as a pass of these two waits and said, the beats it played still checked.
    const beats = () => new Set(cabinSeen.filter((c) => c.on).map((c) => c.rgb)).size;
    await until('lamps and the cabin on the beats', () => (fnSeen.length > 8 && beats() >= 4) || (capped && fnSeen.length > 2 && beats() >= 2), 60000);
    assert.ok(fnSeen.every((f) => f.ticks <= 15), 'never lit more than 150 ms');
    await until('a second round', () => capped || fnSeen.filter((f) => f.ticks).length > party[di].beats.reduce((n, b) => n + b.length, 0) + 4, 60000);
    if (capped) ok('(this PC is so busy that the show ended early: ' + tail.filter((s) => /Sequence (done|stopped)/.test(s)).pop() + ')');
    // (a show that ended early has no Stop left to press)
    const stopKey = (await frame()).targets.filter((q) => q.key === 'p96button|lstop')[0];
    if (stopKey) stopKey.run(); else assert.ok(capped, 'no Stop while the show runs');
    await until('the lamps off', () => session === 1);
    await until('the cabin as it was before the show', () => Object.keys(cabin).every((k) => is(cabin[k], inReg.indexOf(k) >= 0 ? B : A)));
    ok('a show: lamps and the cabin on the beats, round again, Stop, the cabin as it was');
    await tap('p96button|lplay'); await sleep(300);
    await frame();
    const words = drawn.join(' | ');
    assert.ok(/rest \d+ s more/.test(words), 'it says the lights rest: ' + words);
    await sleep(10500);
    await tap('p96seg|lgroup|0'); await tap('lpre|flBoth'); fnSeen.length = 0;
    for (const end = Date.now() + 30000; !fnSeen.length && Date.now() < end;) { await tap('p96button|lplay').catch(() => {}); await sleep(600); }
    assert.ok(fnSeen.length && fnSeen[0].fn === 0x05, 'the high beam flashes');
    visible('MAIN', false);
    await until('leaving stops the flashes', () => session === 1);
    visible('MAIN', true);
    ok('a flash show flashes the high beam, leaving the app stops it');

    // Outside, Lamps now
    await tap('p96tab2'); await tap('p96ttab|louttab|1');
    for (const end = Date.now() + 20000; ;) {
        await frame();
        const w = drawn.join(' | ');
        if (/Left headlight, channel 3/.test(w) && /Right headlight, channel 3/.test(w) && /Body controller outputs on/.test(w)) break;
        assert.ok(Date.now() < end, 'Lamps now: ' + w);
    }
    ok('Lamps now reads both headlights and the body controller');
    rightChannels = 17;
    for (const end = Date.now() + 20000; ;) {
        await frame();
        const w = drawn.join(' | ');
        if (/Left headlight, channel 3/.test(w) && !/Right headlight/.test(w)) break;
        assert.ok(Date.now() < end, 'Lamps now: 17-channel report interpreted as FLM02');
    }
    ok('Lamps now skips a 17-channel report');

    // By drive mode, with a region in its own colour still on
    await tap('p96tab0');
    const drive = (m) => watchers['de.bmw.infotainment.drivingexcitement.FES'].statusFESVehicleDynamicSwitchHMI({ actualValueModeDrivingExperience: m });
    const says = () => { try { return JSON.parse(fs.readFileSync(path.join(NOTES, 'p96-ambient-p96_lights.json'), 'utf8')).ours; } catch (e) { return null; } };
    await tap('p96button|lmodes'); await frame();
    assert.ok(/has not said its drive mode/.test(drawn.join(' | ')), 'it says that no mode came');
    drive('COMFORT'); await tap(/lmodeson/);
    const M = P.MODE_COLOURS;
    await until('Comfort: the whole cabin in its colour, the region too', () => vals().every((c) => is(c, M.comfort)));
    drive('SPORT_DYNAMIC');
    await until('Sport: the whole cabin in its colour', () => vals().every((c) => is(c, M.sport)));
    await until('the card says what the change did', () => /Last change, Sport: its colour sent to the lights/.test(drawn.join(' | ')));
    await until('the other apps are told', () => { const o = says(); return !!o && o.rgb.join() === M.sport.join(); });
    drive('ECO_PRO_EFFICIENT');
    await until('Eco Pro', () => vals().every((c) => is(c, M.eco)));
    await until('the other apps are told Eco Pro', () => { const o = says(); return !!o && o.rgb.join() === M.eco.join(); });
    // a mode of a moment does not colour anything (owner 2026-12-10: every app red for about 7 s with no change)
    const steady = (ms) => (async () => { for (const end = Date.now() + ms; Date.now() < end;) { await sleep(50); await renderFn(); assert.ok(vals().every((c) => is(c, M.eco)), 'a flick to Sport changed the cabin'); const o = says(); assert.ok(!o || o.rgb.join() !== M.sport.join(), 'a flick to Sport was told to the other apps'); } })();
    drive('SPORT_DYNAMIC'); const watch = steady(5000); await sleep(1500); drive('ECO_PRO_EFFICIENT'); await watch;
    // Sport Plus: Sport's colour until it has one of its own, and its row is there once the car has been in it
    assert.ok(!lastCv.targets.some((q) => /lmode\|plus/.test(q.key)), 'no Sport Plus row on a car that never said it');
    drive('SPORT_PLUS'); await until('Sport Plus as Sport', () => vals().every((c) => is(c, M.sport)));
    await tap('lmode|plus|4'); await until('Sport Plus in its own colour', () => vals().every((c) => is(c, [120, 200, 255])));
    drive('ECO_PRO_EFFICIENT'); await until('Eco Pro again', () => vals().every((c) => is(c, M.eco)));
    await tap('p96button|lmodesdone');
    ok('a change of drive mode colours the whole cabin, a region with its own colour too');
    // each signal's raw value is logged once when it changes, not at every re-read (F417, T601)
    const fesLines = infos.filter((s) => /drive mode signal FES: /.test(s));
    assert.ok(fesLines.some((s) => /SPORT_DYNAMIC/.test(s)), 'the raw FES value is logged');
    assert.ok(fesLines.length <= 8, 'logged once per change, not at every read (' + fesLines.length + ')');
    ok('the raw FES value is logged once when it changes');

    // a colour by hand is for now: the next mode has its own, and the colours set for the modes stay as they were
    await tap('lreg|all'); await tap('lcol|2'); await until('by hand', () => vals().every((c) => is(c, B)));
    // every light fades over and each write waits for its unit: on a busy PC that took over 8 s once (F359)
    drive('COMFORT'); await until('the colour of the next mode', () => vals().every((c) => is(c, M.comfort)), 90000);
    assert.ok(!store.modeColours || store.modeColours.eco === undefined || store.modeColours.eco.join() === M.eco.join(), 'Eco Pro keeps its colour');
    ok('a colour picked by hand stays until the next change of mode');
    // the car started in Comfort after a drive in Sport: the mode comes while the car still counts as locked and left, so
    // nothing is written then; once someone is in it, Comfort's colour goes on, not Sport's from the drive before (owner's
    // G20, 2026-12-16: the front stayed red until Stop all)
    const vehicle = (n) => watchers['de.bmw.infrastructure.VehicleCondition'].VehicleCondition({ statusConditionVehicle: n });
    drive('SPORT_DYNAMIC'); await until('Sport before the car is left', () => vals().every((c) => is(c, M.sport)));
    vehicle(1); await sleep(2500);
    const nLeft = cabinSeen.length; drive('COMFORT'); await sleep(5000);
    assert.strictEqual(cabinSeen.length, nLeft, 'locked and left: no colour written');
    vehicle(8);
    await until('the colour of the mode the car started in', () => vals().every((c) => is(c, M.comfort)), 30000);
    ok('a mode that came while the car was left has its colour once someone is in it');

    // Open door red on ours: the car's own warning is looked for before ours blinks, so a car that has it greys the choice
    // (owner 2026-12-16: his G20 blinks the door red itself, and the switch could still be turned on)
    const doorLine = '0/' + (LAMPS.indexOf(0x0c) + 1), openDoor = (on) => watchers['de.bmw.body.DoorsWindowsRoofMirrors'].CentralLockingSystemAndPanelStatus({ statusDoorSwitchPSD: on ? 1 : 0 });
    store.doorRed = 'on';
    openDoor(true);
    await until('a car without the warning: ours blinks after the look', () => store.doorChecked === 1 && is(cabin[doorLine], [255, 0, 0]));
    assert.ok(!store.doorNative, 'not taken for the car\'s own');
    openDoor(false);
    await until('the door shut: its line back in the cabin\'s colour', () => vals().every((c) => is(c, M.comfort)));
    doorRedLoc = 0x0c; openDoor(true);
    await until('the car\'s own red found', () => store.doorNative === true);
    await until('the door\'s line left to the car', () => cabin[doorLine] === null);
    await tap('p96tab0'); await frame();
    assert.ok(!lastCv.targets.some((q) => /ldoorred/.test(q.key)), 'no switch to turn on any more');
    openDoor(false); doorRedLoc = null;
    await until('the door shut again', () => vals().every((c) => is(c, M.comfort)));
    delete store.doorNative; delete store.doorRed; delete store.doorChecked;
    ok('Open door red: the car\'s own warning is found with ours on too, and the switch goes');

    // Night (I510): one press and every light is off, the next and the colour is back; a drive mode changes what comes back
    const dark = () => vals().every((c) => c && c.bright === 0);
    await tap('p96tab0'); await tap('p96button|lnight');
    await until('Night: every light off', dark);
    await frame(); assert.ok(/the ambient light is off/.test(drawn.join(' | ')), 'the page says so');
    drive('SPORT_DYNAMIC'); await until('the drive mode taken', () => tail.some((s) => /lights: sport, its colour/.test(s)), 30000);
    await sleep(2500); assert.ok(dark(), 'a change of drive mode keeps it dark');
    await tap('p96button|lnight');
    await until('the next press: the colour of the mode', () => vals().every((c) => is(c, M.sport) && c.bright > 0));
    // a favourite button: opening the app switches it, only with the setting on
    visible('MAIN', false); await sleep(100); visible('MAIN', true); await sleep(1500);
    assert.ok(vals().every((c) => c.bright > 0), 'opening the app does nothing by default');
    store.openAction = 'night';
    visible('MAIN', false); await sleep(100); visible('MAIN', true);
    await until('opened: off', dark);
    // locked and left ends it: the colour is there once someone is back
    vehicle(1); await sleep(2500); vehicle(8);
    await until('back in the car: the colour again', () => vals().every((c) => is(c, M.sport) && c.bright > 0), 30000);
    delete store.openAction;
    await tap('p96button|lnight'); await until('off again', dark);
    await tap('lcol|2'); await until('a colour picked ends it', () => vals().every((c) => is(c, B) && c.bright > 0));
    drive('COMFORT'); await until('Comfort again', () => vals().every((c) => is(c, M.comfort) && c.bright > 0));
    ok('Night: off with one press, back with the next, a favourite button too');

    // Night by a held wheel key (nightkey.js): not read while off; turning it on asks for the key; then a hold of about 2 s or longer and nothing else
    {
        const UIN = require(path.join(dir, 'garage_ui.js')), key = (at, on) => { wheel[at] = on ? 1 : 0; }, hold = async (at, ms) => { key(at, true); await sleep(ms); key(at, false); await sleep(1500); };
        const table = () => { try { return JSON.parse(fs.readFileSync(path.join(NOTES, 'p96-wheelkey-p96_lights.json'), 'utf8')).uses; } catch (e) { return null; } };
        const shows = (re) => async () => { await frame(); return re.test(drawn.join(' | ')); };
        const seen = async (what, re) => { const f = shows(re); for (const end = Date.now() + 20000; !(await f()); await sleep(100)) assert.ok(Date.now() < end, what + ': ' + drawn.join(' | ')); };
        speed(0); await sleep(1500); assert.strictEqual(wheelReads, 0, 'the keys are not read while it is off');
        await tap('p96settings'); await sleep(600); UIN.settingsShow('Night by a wheel key'); await frame(); await tap('p96seg|set|nightHold|1');
        await seen('asks for the key', /Hold the key you want/);
        assert.notStrictEqual(store.nightHold, 'on', 'not on before a key is picked');
        key(7, true); await seen('seen', /Now let go/); key(7, false); await seen('its name', /Wheel key 8/);
        await tap('p96dlg|2'); await until('kept and on', () => store.nightHold === 'on' && store.nightWheelKey && store.nightWheelKey.at === 7);
        await tap('p96dlg|0'); await sleep(600); await tap('p96settings');
        await until('the other apps are told', () => { const u = table(); return !!u && u[0].key.at === 7; });
        await sleep(1500); await hold(7, 1900); await until('held 2 s: dark', dark);
        await hold(7, 300); assert.ok(dark(), 'a short press does nothing');
        await hold(5, 1900); assert.ok(dark(), 'another key does nothing');
        await hold(7, 4500); assert.ok(!dark(), 'a long hold: once'); await hold(7, 1900); await until('dark again', dark);
        speedNow = 30; await sleep(2500); const n = wheelReads; await hold(7, 1900);
        assert.ok(dark() && wheelReads - n <= 1, 'driving: not read');
        speedNow = 0; await sleep(3500);
        // another app takes the key: Lights leaves it
        const other = path.join(NOTES, 'p96-wheelkey-p96_x.json');
        fs.writeFileSync(other, JSON.stringify({ v: 1, app: 'p96_x', title: 'X', uses: [{ key: { at: 7, down: [1], rest: 0 }, from: 1000, to: 3000 }] }));
        await until('off the table', () => table() === null); await hold(7, 1900); assert.ok(dark(), 'the other app\'s key now');
        fs.unlinkSync(other); await until('back', () => table() !== null); await sleep(1500);
        await hold(7, 1900); await until('held again: the colour is back', () => vals().every((c) => is(c, M.comfort) && c.bright > 0));
        UIN.settingsShow('Lights'); store.nightHold = 'off'; await until('off the table', () => table() === null); await sleep(500); const m = wheelReads; await sleep(1500); assert.strictEqual(wheelReads, m, 'off: not read');
        ok('Night by a held wheel key: the driver picks it, 2 s switch, nothing else does');
    }

    // Saved looks: the cabin saved, another colour picked, the look put on again
    await tap('p96button|llooks'); await tap('p96button|llookssave');
    assert.ok(store.looks && store.looks[0] && store.looks[0].name === 'Look 1' && store.looks[0].modes.on === true, 'saved into the first place');
    await tap('p96button|llooksdone');
    await tap('lcol|0'); await until('another colour', () => vals().every((c) => is(c, A)));
    await tap('p96button|llooks'); await tap('llook|0');
    await until('the look on again', () => vals().every((c) => is(c, M.comfort)));
    await tap('p96button|llooksdone');
    ok('a saved look puts the whole cabin on again');

    // while driving (I104, I270): nothing with the switches off, then the signal's side amber, dimmer at night, one shift flash
    const lit = (re) => Object.keys(cabin).filter((k) => store.lightsKnown.some((l) => l.bus + '/' + l.nad === k && re.test(l.name))).map((k) => cabin[k]);
    const DV = require(path.join(dir, 'driving.js')), amber = (c) => is(c, DV.AMBER) && c.bright > 0, comfortOn = () => vals().every((c) => is(c, M.comfort) && c.bright > 0);
    const indicate = (n) => watchers['de.bmw.body.Light'].StatusFunctionsIndicators({ controlIndicateDirection: n });
    const dayNight = (n) => watchers['de.bmw.infotainment.vehicle.Vehicle'].statusDayNightChangeOver({ dayNightChangeOver: n });
    const pull = async () => { for (let n = 4000; n <= 6600; n += 130) { watchers['de.bmw.infotainment.vehicle.CDS'].statusEngineSpeed2({ actualValueRPMEngineCrankshaft: n * 4 }); await sleep(80); } };
    const since = (n, rgb) => cabinSeen.slice(n).filter((w) => w.on && w.rgb === rgb.map((v) => Math.min(254, v)).join());
    {
        assert.strictEqual(lit(/^Passenger (front|rear) door line$/).length, 2, 'the pretend car has the passenger side\'s door lines');
        store.redline = '6500'; speed(50);
        let n0 = cabinSeen.length;
        indicate(2); await sleep(1500); await pull(); indicate(0); await sleep(2500);
        assert.strictEqual(since(n0, DV.AMBER).length + since(n0, DV.RED).length, 0, 'off by default: nothing');
        store.turnGlow = 'on'; indicate(2);
        await until('the passenger\'s door lines amber', () => lit(/^Passenger (front|rear) door line$/).every(amber));
        assert.ok(!lit(/^Driver|^Dash/).some(amber), 'only that side');
        indicate(0); await until('the colour again after the signal', comfortOn);
        const full = vals()[0].bright;
        dayNight(1); store.nightDim = 'on'; await sleep(500); dayNight(2);
        await until('half as bright at night', () => vals().every((c) => is(c, M.comfort) && Math.abs(c.bright - full / 2) <= 1));
        store.shiftFlash = 'on'; await sleep(300); n0 = cabinSeen.length;
        await pull(); await until('the flash', () => since(n0, DV.RED).length > 0, 5000);
        assert.ok(since(n0, DV.RED).every((w) => w.bright <= 15), 'soft at night');
        await until('and the colour again', comfortOn);
        assert.ok(new Set(since(n0, DV.RED).map((w) => w.bus + '/' + w.nad)).size <= 2, 'two lights only');
        dayNight(1); await until('day: as bright as before', () => vals().every((c) => is(c, M.comfort) && Math.abs(c.bright - full) <= 1));
        ['turnGlow', 'nightDim', 'shiftFlash', 'redline'].forEach((k) => { delete store[k]; });
        speed(0);
        ok('while driving: the signal\'s side, dimmer at night, one shift flash; nothing with the switches off');
    }

    // Fade: from the colour on to the next one of the list and back, written as it goes
    await effect(4);
    const near = (c, rgb) => !!c && c.rgb.every((v, i) => Math.abs(v - rgb[i]) < 40);
    const nextCol = P.COLOURS[(P.COLOURS.findIndex((q) => q[1].join() === M.comfort.join()) + 1) % P.COLOURS.length][1];
    await until('the cabin fades to the next colour', () => vals().every((c) => near(c, nextCol)), 60000);
    await until('and back', () => vals().every((c) => near(c, M.comfort)), 90000);
    await effect(0);
    ok('Fade goes through its colours on the car');

    // a drive mode wearing a saved look (I393): the look's colours come with the mode, the next mode has its own again
    await tap('lcol|2'); await until('blue by hand', () => vals().every((c) => is(c, B)));
    await tap('p96button|llooks'); await tap('p96button|llookssave'); await tap('p96button|llooksdone');
    drive('COMFORT'); await tap('p96button|lmodes'); await tap('lmodelook|eco');
    assert.strictEqual(store.modeColours.look.eco, 0, 'the first saved look');
    drive('SPORT'); await until('Sport in its colour', () => vals().every((c) => is(c, M.sport)), 60000);
    drive('ECO_PRO_EFFICIENT'); await until('Eco Pro in its look', () => vals().every((c) => is(c, B)), 60000);
    drive('COMFORT'); await until('Comfort in its own colour', () => vals().every((c) => is(c, M.comfort)), 60000);
    await tap('lmodelook|eco');
    assert.strictEqual(store.modeColours.look.eco, null, 'after the last look the colour again');
    await tap('p96button|lmodesdone');
    ok('a drive mode wears a saved look, the next one its own colour');

    // Power: offered once the car sent a torque, brighter with the engine's power
    const engine = (nm, rpm) => { watchers['de.bmw.infotainment.drivingexcitement.FES'].statusActualValueTorque2({ actualValueTorqueCrankshaft: (nm + 1023.5) / 0.5 });
        watchers['de.bmw.infotainment.vehicle.CDS'].statusEngineSpeed2({ actualValueRPMEngineCrankshaft: rpm / 0.25 }); };
    await frame();
    assert.ok(!await offered(5), 'no Power effect on a car that sent no torque');
    engine(0, 800); await frame(); await effect(5);
    await until('dim while rolling', () => vals().every((c) => c && c.bright <= 25), 60000);
    { const pull = setInterval(() => engine(400, 5000), 500);
        try { await until('bright and red at full power', () => vals().every((c) => c && c.bright >= 55 && c.rgb[0] >= 250 && c.rgb[2] === 0), 60000); } finally { clearInterval(pull); } }
    await effect(0);
    await until('solid again', () => vals().every((c) => is(c, M.comfort)), 60000);
    ok('the Power effect follows the engine');

    // the PIN lock (lib/pin.js): off by default; on and locked, a colour waits for the PIN, Night does not
    {
        const pin = async (d) => { for (const k of d.split('')) await tap('p96pin|' + k); };
        await tap('p96settings'); await sleep(600); await tap('p96seg|set|pinLock|1');
        await pin('1234'); await tap('p96dlg|1'); await pin('1234'); await tap('p96dlg|1');
        await sleep(400); await tap('p96settings');
        visible('MAIN', false); await sleep(100); visible('MAIN', true); await sleep(600);
        await tap('lcol|2'); await sleep(1500);
        assert.ok(vals().every((c) => is(c, M.comfort)), 'locked: the colour is not sent');
        await pin('1234'); await tap('p96dlg|2');
        await until('the colour tapped, after the PIN', () => vals().every((c) => is(c, B)));
        assert.ok(JSON.stringify(store).indexOf('1234') < 0);
        // off again, with the PIN, and Comfort's colour back for what follows
        await tap('p96settings'); await sleep(600); await tap('p96seg|set|pinLock|0');
        await pin('1234'); await tap('p96dlg|2'); await sleep(400); await tap('p96settings');
        await tap('lcol|' + P.COLOURS.findIndex((q) => q[1].join() === M.comfort.join())); await until('Comfort\'s colour again', () => vals().every((c) => is(c, M.comfort)));
        ok('the PIN lock asks before a change and then does it');
    }

    // Lines: one tap colours every region of the group, the others keep the colour of All
    if (P.regionsOf(store.lightsKnown).some((r) => r[0] === 'lines')) {
        const G = P.COLOURS[7][1], inLines = (k) => P.membersOf('lines', store.lightsKnown).indexOf(P.regionOf(store.lightsKnown.filter((l) => l.bus + '/' + l.nad === k)[0])) >= 0;
        await tap('lreg|lines'); await tap('lcol|7');
        await until('the lines green, the rest as before', () => Object.keys(cabin).every((k) => (inLines(k) ? is(cabin[k], G) : is(cabin[k], M.comfort))));
        await tap('p96button|lregreset');
        await until('the lines back to All', () => vals().every((c) => is(c, M.comfort)));
        await tap('lreg|all');
        ok('Lines colours every region of the group at once');
    } else ok('(this car has no two line regions: no Lines chip)');

    await tap('p96button|lown');
    await until('every light the car\'s own', () => vals().every((c) => c === null));
    assert.strictEqual(store.ambientKept, null);
    await until('the other apps are told it is given back', () => says() === null);
    // the car's own colour is read from the front light, again at a change of the car's menu; the modes are still on
    const UIL = require(path.join(dir, 'garage_ui.js')), reads = () => sent.filter((q) => /^40 22 E3 D1/.test(q)).length;
    // counted by answers: a read already on its way when the car turns green comes back green too
    const n1 = lightReads; carRgb = [40, 220, 90];
    await until('the green the car shows', () => Math.abs(UIL.look.ambient.hue() / 4095 * 360 - 137) < 3);
    assert.ok(lightReads > n1, 'it was read');
    carRgb = [150, 40, 255];
    watchers['de.bmw.infotainment.misc.ComfortFunctionIuK'].statusAmbientLightInteriorColour({ statusMenuAmbientePanoramicRoofInteriorLighting: 'FARBAUSWAHL_3' });
    drive('SPORT_DYNAMIC'); await until('Sport again', () => vals().every((c) => is(c, M.sport)));
    ok('the own colour of the car is read from the light, and the next mode has its colour again');
    // Roof switched on for the first time: the twelve colours are learned at once, ours go on again, and the car's menu
    // goes to the one nearest to the cabin's; off: back where it was (3)
    await tap('lreg|roofmenu'); await tap('p96tog|lroofon');
    await until('the colours learned', () => store.roof && store.roof.full === true, 120000);
    assert.strictEqual(Object.keys(store.roof.known).length, 12);
    assert.deepStrictEqual(store.roof.known[4], menuColour(4), 'a two-tone place by its floor, not by its white dash');
    const H = (c) => require('../lib/ambient').hueOf(c), gap = (a, b) => { const d = Math.abs(H(a) - H(b)); return Math.min(d, 4095 - d); };
    const nearest = Array.from({ length: 11 }, (_, i) => i + 1).sort((a, b) => gap(menuColour(a), M.sport) - gap(menuColour(b), M.sport))[0];
    await until('the menu on the colour nearest to Sport\'s', () => menuSet[menuSet.length - 1] === nearest, 30000);
    await until('the cabin in ours again', () => vals().every((c) => is(c, M.sport)), 30000);
    await tap('p96tog|lroofon'); await until('the menu where the driver had it', () => menuSet[menuSet.length - 1] === 3, 30000);
    await tap('p96button|lroofdone'); carRgb = [150, 40, 255]; floorRgb = null;
    ok('Roof switched on learns the colours by itself, follows the cabin, and off puts the driver\'s back');
    await tap('p96button|lown'); await until('given back', () => vals().every((c) => c === null));
    // BMW colours only: the app goes with the car's colour at each number, also in a car whose hue never changes; the button
    // at the foot brings Lights' own colours back (owner 2026-12-23)
    stuckHue = 0;
    await tap('p96button|lbmw'); await tap('p96tog|lbmwon');
    for (const n of [9, 5, 8]) { await tap('lslot|' + n); await until('the app in the car\'s colour ' + n, () => UIL.look.ambient.hue() === H(menuColour(n)) && says() && says().rgb.join() === menuColour(n).join(), 30000); }
    await tap('p96button|lbmwleave');
    await until('all colours back', () => store.bmwOnly === false && lastCv.targets.some((q) => /^lcol\|/.test(q.key)));
    await until('the colour of the drive mode back with them', () => vals().every((c) => is(c, M.sport)));
    await tap('p96button|lown'); await until('given back after BMW colours', () => vals().every((c) => c === null));
    stuckHue = 4095; floorRgb = null;
    ok('BMW colours only: the app follows each number, and Back to all colours leaves it, the drive mode\'s colour too');
    // (the read every 30 s may already be on its way: the one left unanswered is counted where it is answered, not sent)
    frontDead = true;
    await until('a read without an answer', () => store.frontHung === true, 60000);
    assert.ok(lightDead > 0, 'a read was left unanswered');
    const n3 = reads(); await sleep(3000); drive('COMFORT'); await until('Comfort', () => vals().every((c) => is(c, M.comfort)));
    await tap('p96button|lown'); await sleep(5000);
    assert.strictEqual(reads(), n3, 'not read again after that');
    ok('a light that did not answer is not read again');
    ok('The car\'s own colour gives every light back');
    assert.deepStrictEqual(refused, [], 'no two requests of ours at once');
    ok('no request turned away (' + sent.length + ' sent)');
    process.exit(0);
})().catch((e) => { console.log('FAIL ' + (e.stack || e) + '\nthe app\'s last log lines:\n  ' + tail.join('\n  ')); process.exit(1); });
