// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
process.env.GARAGE_MENU = 'off';
/**
 * Health and Video run whole with a fake head unit whose body unit lists the wheel's keys (T806):
 *   - off (the default) no request for the keys goes out; on, a 2 s hold while standing does the job once, moving nothing
 *   - the settings page opens the window that picks a key; the key held there becomes the app's, and is saved
 *   - a parked car with the engine off, which says its speed once and then nothing: the hold works (F554)
 *   - Video asks for the keys only while a video plays or is paused
 *
 *   node tests/wheelkey_apps.smoke.js       (about 40 s)
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const name = process.argv[2];
if (!name) {
    const { spawn } = require('child_process');
    let left = 2, bad = 0;
    ['p96_health', 'p96_video'].forEach((n) => spawn(process.execPath, [__filename, n], { stdio: 'inherit' }).on('close', (c) => { if (c) bad = 1; if (!--left) process.exit(bad); }));
} else {
    const ROOT = path.join(__dirname, '..'), RT = path.join(ROOT, 'kit', 'runtime'), APP = path.join(ROOT, 'apps', name);
    const { Recorder } = require(path.join(RT, 'record'));
    const top = fs.mkdtempSync(path.join(os.tmpdir(), 'p96wk-')), dir = path.join(top, name);
    process.env.P96_TMP = top;
    fs.mkdirSync(dir);
    fs.readdirSync(APP).filter((f) => /\.js(on)?$/.test(f)).forEach((f) => fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(APP, f))));
    const map = /^LIB = \{([^}]*)\}/m.exec(fs.readFileSync(path.join(ROOT, 'tools', 'build.py'), 'utf8'))[1], re = /'([^']+)': '([^']+)'/g;
    let m;
    while ((m = re.exec(map))) fs.writeFileSync(path.join(dir, m[2]), fs.readFileSync(path.join(ROOT, 'lib', m[1])));
    fs.mkdirSync(path.join(dir, 'kit'));
    fs.symlinkSync(path.join(ROOT, 'salon'), path.join(dir, 'salon'), 'junction');      // the look library, as tools/build.py with_salon puts it
    fs.readdirSync(RT).forEach((f) => { if (f !== 'mgu.js') fs.symlinkSync(path.join(RT, f), path.join(dir, 'kit', f)); });
    fs.writeFileSync(path.join(dir, 'kit', 'mgu.js'), 'module.exports = { run: (a) => { global.__p96app = a; } };');
    fs.mkdirSync(path.join(dir, 'data'));

    /* ---------- the pretend car: standing or moving, and one key down or none ---------- */
    const keyAsks = [], tasu = [], watchers = {}, warned = [];
    let down = null, kmh = 0, quiet = false;
    const signals = {
        watch(iface, inst, handlers) {
            const w = watchers[iface] = watchers[iface] || {};
            Object.keys(handlers).forEach((f) => { (w[f] = w[f] || []).push(handlers[f]); });
            return Promise.resolve({ iface: iface, available: true });
        },
        watchFound: () => Promise.resolve({ available: false }),
        proxy: () => Promise.resolve({ fake: true }),
        on(p, n, fn) { tasu.push(fn); return Promise.resolve(); },
        onAvailable(p, fn) { setTimeout(() => fn(true), 10); return Promise.resolve(); },
        call(p, method, req) {
            if (!req || !req.udsData) return Promise.resolve('NO_ERROR');
            const d = Array.prototype.slice.call(req.udsData), body = req.targetAddress === 0x40 && d[0] === 0xE4 && d[1] === 0xB4;
            assert.ok([0x22, 0x19, 0x0A, 0x09, 0x01, 0x06].indexOf(req.serviceID) >= 0, 'only reads: ' + req.serviceID.toString(16));
            const keys = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
            if (down !== null) keys[down] = 1;
            if (body) keyAsks.push(Date.now());
            const r = body ? [0x62, 0xE4, 0xB4].concat(keys) : [0x7F, req.serviceID, 0x31];
            setTimeout(() => tasu.forEach((h) => h({ udsResponse: Buffer.from([0, 0, 0, 0, 0, 0, req.targetAddress, 0, 0].concat(r)) })), 5);
            return Promise.resolve('NO_ERROR');
        },
    };
    const store = {}, changes = [];
    const settings = { get: (k) => store[k], set: (k, v) => { store[k] = v; changes.forEach((f) => f(k)); }, onChange: (f) => changes.push(f) };
    let lastCv = null, visible = null, renderFn = null;
    const bad = (s) => warned.push(String(s));
    const ctx = {
        log: { info() {}, warn: bad, error: bad }, settings: settings, signals: signals, dataDir: path.join(dir, 'data'),
        spec: JSON.parse(fs.readFileSync(path.join(APP, 'app.json'), 'utf8')),
        ui: { image: (n, cv) => { lastCv = cv; return Promise.resolve(); }, onClick() {}, onVisible: (f) => { visible = f; }, isVisible: () => false },
        canvas(w, h) { const r = new Recorder(w, h), text = r.text; r.words_ = []; r.text = function (s) { r.words_.push(String(s)); return text.apply(this, arguments); }; return r; },
        loop: (n, fps, fn) => { renderFn = fn; return { kick() {} }; },
        onTab() {}, hideButton() {},
    };
    const send = (iface, field, v) => { const w = watchers[iface]; if (w && w[field]) w[field].forEach((f) => f(v)); };
    setInterval(() => {
        if (quiet) return;
        send('de.bmw.infotainment.vehicle.Vehicle2', 'statusCarSpeed2', { speedVehicleCentreOfGravity: kmh / 0.015625 });
        send('de.bmw.infotainment.vehicle.CDS', 'statusEngineSpeed2', { actualValueRPMEngineCrankshaft: 800 * 4 });
    }, 200);
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const frame = async () => { lastCv = null; for (const end = Date.now() + 5000; !lastCv && Date.now() < end;) { await sleep(20); await renderFn(); } return lastCv; };
    const tapped = async (re2) => {
        let cv;
        for (let i = 0; i < 40; i++) { cv = await frame(); const t = cv && cv.targets.filter((q) => re2.test(q.key))[0]; if (t) { t.run(); return; } }
        throw new Error('no target ' + re2 + ' (' + (cv ? cv.targets.map((q) => q.key).join(',') : 'no frame') + ')');
    };
    const says = async (re2) => { let s = ''; for (let i = 0; i < 60; i++) { const cv = await frame(); s = cv ? cv.words_.join(' | ') : ''; if (re2.test(s)) return; await sleep(100); } throw new Error(re2 + ' not on the page: ' + s); };
    const hold1 = async (k, ms) => { down = null; await sleep(1500); down = k; await sleep(ms); down = null; await sleep(1500); };
    // The job is done on the release; a busy machine reads the keys too seldom and the hold is dropped, so it is held again.
    const hold = async (k, ms, done) => { for (let i = 0; i < (done ? 5 : 1); i++) { await hold1(k, ms); if (done && done()) return; } };

    const HEALTH = name === 'p96_health', KEY = HEALTH ? 'keepKey' : 'playKey', WHICH = HEALTH ? 'keepWhich' : 'playWhich';
    (async () => {
        let player = null, did = () => 0, toggles = 0;
        if (HEALTH) {
            const RC = require(path.join(dir, 'recorder.js')), mark = RC.Recorder.prototype.mark;
            RC.Recorder.prototype.mark = function (kind, now, wall, auto) { if (!auto) { assert.strictEqual(kind, 'other'); toggles++; } return mark.apply(this, arguments); };
            did = () => toggles;
        } else {
            const PL = require(path.join(dir, 'player.js')), tick = PL.Player.prototype.tick;
            PL.Player.prototype.tick = function () { player = this; return tick.apply(this, arguments); };
            PL.Player.prototype.toggle = function () { toggles++; this.state = this.state === 'playing' ? 'paused' : 'playing'; };
            did = () => toggles;
        }
        require(path.join(dir, 'main.js'));
        await global.__p96app.start(ctx);
        if (visible) visible('MAIN', true);
        await sleep(1500);
        if (player) player.state = 'paused';
        await hold(5, 2000);
        assert.strictEqual(keyAsks.length, 0, 'off: the keys are not asked for');
        assert.strictEqual(did(), 0);
        if (player) player.state = 'idle';
        settings.set(KEY, 'on');
        await sleep(2500);
        if (player) { assert.strictEqual(keyAsks.length, 0, 'no video: not asked for'); player.state = 'paused'; await sleep(500); }
        await hold(5, 2000, () => did() > 0);
        assert.ok(keyAsks.length > 0, 'on: asked for');
        assert.strictEqual(did(), 1, 'one hold, one job');
        kmh = 5; await sleep(2000);
        const n = keyAsks.length;
        await hold(5, 2000);
        assert.strictEqual(keyAsks.length, n, 'moving: not asked for');
        kmh = 0;
        if (HEALTH) { await says(/Last minutes kept/); visible('MAIN', false); visible('MAIN', true); }
        await tapped(/^p96settings$/);
        await tapped(/^p96sec\|settings\|.*by a wheel key$/);
        await tapped(new RegExp('^p96seg\\|set\\|' + WHICH + '\\|1$'));
        await says(/Hold the key you want/);
        down = 7; await says(/Now let go/); down = null;
        await says(/Wheel key 8/);
        await tapped(/^p96dlg\|2$/);
        await sleep(600);
        const table = JSON.parse(fs.readFileSync(path.join(top, 'p96-wheelkey-' + name + '.json'), 'utf8'));
        assert.strictEqual(table.uses[0].key.at, 7, 'the new key is on the table');
        visible('MAIN', false); await sleep(300);
        const was = did();
        await hold(5, 2000); assert.strictEqual(did(), was, 'Cancel no longer does it');
        await hold(7, 2000, () => did() > was); assert.strictEqual(did(), was + 1, 'the picked key does, behind another screen too');
        quiet = true;
        send('de.bmw.infrastructure.VehicleCondition', 'VehicleCondition', { statusConditionVehicle: 7 });
        await sleep(11000);
        const parked = did();
        await hold(7, 2000, () => did() > parked); assert.strictEqual(did(), parked + 1, 'a silent parked car: the hold still does it');
        assert.deepStrictEqual(warned.filter((w) => /wheel key|blocked .*40/i.test(w)), []);
        console.log('ok   smoke: ' + name + ', a held wheel key does its one job, picked and saved');
        process.exit(0);

    })().catch((e) => { console.log('FAIL smoke ' + name + '\n     ' + (e && e.stack || e)); process.exit(1); });
}
