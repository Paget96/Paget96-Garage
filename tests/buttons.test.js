// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// Any button of the car as an app's button (lib/buttons.js, lib/wheelkey.js Pick and Hold, lib/keypage.js): learned from
// what the head unit announces, never one of the brakes or gears, one job a button, and no signal named in a package
// built away from a head unit (a unit without it would refuse the whole app).
const assert = require('assert');
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const BT = require('../lib/buttons'), WK = require('../lib/wheelkey');
const { KeyPage } = require('../lib/keypage');
const ROOT = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'buttons-'));
process.env.P96_TMP = tmp;
const ok = (s) => console.log('ok   ' + s);
const SW = 'de.bmw.infotainment.controlelements.SteeringWheelPushButton', PK = 'de.bmw.x.ParkPanel', SK = 'operationPushButtonAudioAutomaticTuningSteeringWheel';
const FOUND = { [SW]: ['statusSearchSwitch1', 'statusPTTButton1'], [PK]: ['statusPushButtonParkDistance', 'statusPushButtonParkingBrake', 'statusPushButtonCounter'] };
const REST = [0, 0, 0, 0, 0, 0, 0, 0];

function car(o) {
    o = o || {};
    const c = { t: 0, speed: 0, list: REST.slice(), lists: o.lists !== false, h: {}, open: 0, held: 0, reads: 0, saved: null, logs: [], key: o.key || WK.CANCEL, on: o.on !== false };
    const log = { info: (s) => c.logs.push(s), warn: (s) => c.logs.push('W ' + s) };
    const signals = { foundAll: () => (o.found === undefined ? FOUND : o.found),
        watch: (i, inst, h) => { assert.strictEqual(inst, '1'); c.h[i] = h; c.open++; return Promise.resolve({ available: true, shutdown: () => { c.open--; delete c.h[i]; return Promise.resolve(); } }); } };
    c.hold = new WK.Hold({ log, signals, now: () => c.t, on: () => c.on, key: () => c.key, car: () => ({ speed: c.speed, cond: 7, awake: true }), onHold: () => { c.held++; },
        read: () => { c.reads++; return Promise.resolve(c.lists ? [0x62, 0xE4, 0xB4].concat(c.list) : [0x7F, 0x22, 0x31]); } });
    c.page = new KeyPage({ hold: c.hold, app: 'p96_exhaust', key: () => c.key, save: (k) => { c.saved = c.key = k; }, other: 'OTHER', now: () => c.t, table: { tmp } });
    c.run = async (ms) => { for (let q = 0; q < ms; q += 250) { c.t += 250; await c.hold.tick(); await new Promise((r) => setImmediate(r)); } };
    c.say = (i, f, v) => { if (c.h[i] && c.h[i][f]) c.h[i][f](v); };
    c.pick = async (press, let_go, ms) => { c.page.open('pick'); await c.run(2500); press(); await c.run(ms || 2000); let_go(); await c.run(1500); };
    return c;
}

(async () => {
    {
        const c = car();
        c.page.open('pick'); await c.run(500);
        assert.ok(/Let go/.test(c.page.view().title));
        c.say(SW, 'statusSearchSwitch1', { [SK]: 0 }); c.say(PK, 'statusPushButtonParkDistance', 0);
        await c.run(2000);
        assert.strictEqual(c.page.view().title, 'Hold the button you want');
        c.say(PK, 'statusPushButtonParkDistance', 1); await c.run(500); assert.strictEqual(c.page.view().title, 'Keep holding');
        await c.run(1000); assert.strictEqual(c.page.view().title, 'Seen. Now let go');
        c.say(PK, 'statusPushButtonParkDistance', 0); await c.run(1000);
        const v = c.page.view();
        assert.strictEqual(v.title, 'Button: park distance'); assert.ok(v.ok && /its own job/.test(v.warn));
        c.page.keep();
        assert.deepStrictEqual(c.saved, { sig: PK, field: 'statusPushButtonParkDistance', leaf: '', down: [1], rest: 0 });
        assert.deepStrictEqual(WK.keyOf(JSON.parse(JSON.stringify(c.saved))), c.saved, 'kept over a restart');
        await c.run(500); assert.strictEqual(c.page.view().lamp, 'off');
        c.say(PK, 'statusPushButtonParkDistance', 1); await c.run(250); assert.strictEqual(c.page.view().lamp, 'on');
        c.say(PK, 'statusPushButtonParkDistance', 0); await c.run(250); assert.strictEqual(c.page.view().lamp, 'ok');
        c.page.close();
        const reads = c.reads; await c.run(1000);
        assert.strictEqual(c.open, 1, 'only the picked button\'s signal is listened to');
        c.say(PK, 'statusPushButtonParkDistance', 1); await c.run(1000); assert.strictEqual(c.held, 0); await c.run(3000); assert.strictEqual(c.held, 1, 'one hold, once, while held');
        c.say(PK, 'statusPushButtonParkDistance', 0); await c.run(500);
        c.say(PK, 'statusPushButtonParkDistance', 1); await c.run(500); c.say(PK, 'statusPushButtonParkDistance', 0); await c.run(500); assert.strictEqual(c.held, 1, 'a short press does nothing here');
        c.speed = 5; c.say(PK, 'statusPushButtonParkDistance', 1); await c.run(3000); c.speed = 0; await c.run(3000); assert.strictEqual(c.held, 1, 'driving: nothing, also when it stops with the button down');
        assert.strictEqual(c.reads, reads, 'the diagnostic link is not asked for such a button');
        const L = c.hold.lines().join('\n');
        assert.ok(/Pick \d+ s ago: done Button: park distance \(ParkPanel\.statusPushButtonParkDistance 0 to 1\); changed: ParkPanel\.statusPushButtonParkDistance 0 to 1, /.test(L), L);
        assert.ok(/Buttons this car announces: SteeringWheelPushButton 2, ParkPanel 3/.test(L), L);
        assert.ok(c.logs.some((x) => /^buttons announced: SteeringWheelPushButton statusSearchSwitch1 statusPTTButton1$/.test(x)), c.logs.join('\n'));
        assert.ok(c.logs.some((x) => /^button pick 1: done Button: park distance/.test(x)), 'every pick is in the log');
        c.on = false; await c.run(9000); assert.strictEqual(c.open, 1); await c.run(2000); assert.strictEqual(c.open, 0, 'switched off: nothing listened to');
        ok('a button elsewhere in the car: held, named, kept, tried, one hold one time, standing only');
    }
    {
        const c = car();
        await c.pick(() => { c.list[3] = 2; c.say(SW, 'statusSearchSwitch1', { [SK]: 2 }); }, () => { c.list[3] = 0; c.say(SW, 'statusSearchSwitch1', { [SK]: 0 }); });
        assert.strictEqual(c.page.view().title, 'Skip forward key'); assert.ok(/next track/.test(c.page.view().job));
        c.page.keep(); assert.deepStrictEqual(c.saved, { at: 3, down: [2], rest: 0, as: 'next' }, 'seen both ways: the list, with the name');
        const sig = { sig: SW, field: 'statusSearchSwitch1', leaf: SK, down: [2], rest: 0 };
        assert.ok(WK.same(c.saved, sig), 'the same button from the list and from its signal'); assert.strictEqual(WK.nameOf(sig), 'Skip forward key');
        assert.ok(!WK.same(c.saved, Object.assign({}, sig, { down: [1] })), 'the rocker\'s other side is another button');
        WK.publish('p96_hud', 'HUD', [{ key: sig, from: 1000, to: 3000 }]);
        assert.strictEqual(WK.refuse(c.saved, WK.uses(), 'p96_exhaust'), 'HUD', 'one button, one app'); WK.publish('p96_hud', 'HUD', []);
        ok('a button seen both ways is one button');
    }
    {
        const c = car();
        await c.pick(() => c.say(PK, 'statusPushButtonParkingBrake', 1), () => c.say(PK, 'statusPushButtonParkingBrake', 0));
        assert.strictEqual(c.page.view().title, 'Not this one'); c.page.keep(); assert.strictEqual(c.saved, null);
        ['statusPushButtonDSC', 'operationPaddleSwitchButton', 'operationGearSelectorSwitch', 'statusPushButtonHazardLights', 'statusPushButtonACC', 'statusButtonEngineStart', 'statusPushButtonEPB'].forEach((f) =>
            assert.strictEqual(WK.refuse({ sig: PK, field: f, leaf: '', down: [1], rest: 0 }, [], 'x'), 'risk', f));
        ['statusPushButtonMSA2', 'statusSearchSwitch1', 'operationSteerWheelFAV', 'statusPushButtonParkDistance', 'statusPushButtonCamera'].forEach((f) =>
            assert.strictEqual(WK.refuse({ sig: SW, field: f, leaf: SK, down: [1], rest: 0 }, [], 'x'), null, f));
        const d = car();
        await d.pick(() => { d.list[5] = 1; d.say(PK, 'statusPushButtonParkingBrake', 1); }, () => { d.list[5] = 0; d.say(PK, 'statusPushButtonParkingBrake', 0); });
        assert.strictEqual(d.page.view().title, 'Cancel key', 'the proven key stays allowed');
        ok('brakes, gears, stability, hazard lights, cruise control: refused by name');
    }
    {
        let c = car();
        await c.pick(() => {}, () => {}); await c.run(9000);
        assert.strictEqual(c.page.view().title, 'No button seen'); assert.ok(/favourite button/.test(c.page.view().text));
        c = car(); await c.pick(() => c.say(PK, 'statusPushButtonParkDistance', 1), () => c.say(PK, 'statusPushButtonParkDistance', 0), 500);
        assert.ok(/too short/.test(c.page.view().text)); c.page.close(); assert.ok(/Pick \d+ s ago: closed; changed: ParkPanel/.test(c.hold.lines().join()), 'closed half way: what changed is kept');
        c = car(); await c.pick(() => c.say(PK, 'statusPushButtonParkDistance', 1), () => {}, 9000);
        assert.strictEqual(c.page.view().title, 'This one stays switched');
        c = car(); await c.pick(() => { c.say(SW, 'statusPTTButton1', 2); c.say(SW, 'statusPTTButton1', 15); c.say(PK, 'statusPushButtonParkDistance', 255); }, () => {}); assert.strictEqual(c.page.w.trace.length, 0, 'a resting finger and no value are no press');
        c = car(); c.page.open('pick'); await c.run(500); c.say(PK, 'statusPushButtonParkDistance', 0); c.say(PK, 'statusPushButtonParkDistance', 1); await c.run(2000);
        c.say(PK, 'statusPushButtonParkDistance', 0); await c.run(250); c.say(PK, 'statusPushButtonParkDistance', 1); await c.run(2000); c.say(PK, 'statusPushButtonParkDistance', 0); await c.run(1500);
        assert.strictEqual(c.page.w.key, null, 'what moved with nothing held is no button');
        ok('none, too short, a switch that stays, noise: said as such, and what changed is kept');
    }
    {
        const c = car({ lists: false });
        await c.run(3000); assert.strictEqual(c.hold.supported, null, 'no list, but buttons: not a dead end');
        c.page.open('try'); await c.run(500); assert.strictEqual(c.page.view().text, 'Choose another button instead.');
        await c.pick(() => c.say(PK, 'statusPushButtonParkDistance', 1), () => c.say(PK, 'statusPushButtonParkDistance', 0));
        assert.ok(c.page.view().ok, 'learned without the list');
        const d = car({ lists: false, found: {} }); await d.run(3000); assert.strictEqual(d.hold.supported, false);
        d.page.open('pick'); assert.strictEqual(d.page.view().text, 'OTHER');
        const e = car({ found: {} }); e.page.open('pick'); await e.run(1000); assert.strictEqual(e.page.view().title, 'Hold the key you want', 'no announced button in this build: the wheel\'s list alone');
        assert.strictEqual(e.open, 0);
        [{ sig: 'a b', field: 'x', leaf: '', down: [1], rest: 0 }, { sig: 'a', field: 'x', leaf: '', down: [0], rest: 0 }, { sig: 'a', field: 'x', down: [1], rest: 0 }].forEach((k) => assert.strictEqual(WK.keyOf(k), WK.CANCEL));
        ok('a car without the list, a build without signals, a damaged save');
    }
    {
        let PY = null;
        ['python3', 'python'].some((p) => { try { cp.execFileSync(p, ['-c', 'pass'], { stdio: 'ignore' }); PY = p; return true; } catch (e) { return false; } });
        if (!PY) console.log('skip the build: no python');
        else {
            const f = (n) => ({ getter: { id: 0 }, notifier: { id: n } }), cat = path.join(tmp, 'cat.json');
            fs.writeFileSync(cat, JSON.stringify({ interfaces: {
                [SW]: { fields: { statusSearchSwitch1: f(1), statusRotarySteps: f(2), requestSteerWheelFunctions: f(3), statusPTTButton1: { notifier: { id: 0 } } } },
                [PK]: { fields: { statusPushButtonParkDistance: f(1), temperature: f(2), operationButtonNoNotify: { getter: { id: 5 } } } },
                'x.NoInstance': { fields: { statusPushButtonA: f(1) } }, 'x.Broken': { extends: 'x.Gone', fields: { statusPushButtonB: f(1) } } },
            instanceIDs: { [SW]: { 1: 1 }, [PK]: { 1: 1 }, 'x.NoInstance': { 2: 1 }, 'x.Broken': { 1: 1 } } }));
            const py = ['import json, sys', "sys.path.insert(0, 'kit/tools')", 'import importlib.util', "s = importlib.util.spec_from_file_location('gb', 'tools/build.py'); gb = importlib.util.module_from_spec(s); s.loader.exec_module(gb)",
                'import build', 'out = {}', 'for app in ("p96_exhaust", "p96_hud"):', '    for name, c in (("away", "nowhere.json"), ("unit", sys.argv[1])):',
                '        spec = gb.with_buttons(json.load(open("apps/%s/app.json" % app, encoding="utf-8")))', '        m = build.manifest_for(json.loads(json.dumps(spec))); found = {}',
                '        build.fit_to_unit(m, spec, c, found)', '        out[app + name] = {"p": m["proxies"], "found": found}', 'print(json.dumps(out))'].join('\n');
            const out = JSON.parse(cp.execFileSync(PY, ['-c', py, cat], { cwd: ROOT }).toString());
            const base = (n) => Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, 'apps', n, 'app.json'), 'utf8')).signals);
            ['p96_exhaust', 'p96_hud'].forEach((a) => {
                const p = out[a + 'away'].p;
                assert.ok(!(SW in p) && !('de.bmw.infotainment.ControllerElements' in p), a + ': built elsewhere it names no button');
                base(a).forEach((i) => assert.ok(i in p, i)); assert.deepStrictEqual(out[a + 'away'].found, {});
                assert.ok(!JSON.stringify(p).match(/PushButton|SearchSwitch/));
                assert.deepStrictEqual(out[a + 'unit'].p[SW].attributes, { statusSearchSwitch1: 's' }, 'only listened to, no steps, no id 0, never the request field');
            });
            assert.deepStrictEqual(out.p96_exhaustunit.p[PK], { instances: '1', attributes: { statusPushButtonParkDistance: 's' } }, 'Exhaust looks in every interface');
            assert.deepStrictEqual(out.p96_exhaustunit.found[PK], ['statusPushButtonParkDistance']);
            assert.ok(!(PK in out.p96_hudunit.p) && !('x.NoInstance' in out.p96_exhaustunit.p) && !('x.Broken' in out.p96_exhaustunit.p));
            ok('the build: nothing named away from a head unit; on one, only what it has, only listened to');
        }
    }
    fs.readdirSync(tmp).forEach((n) => fs.unlinkSync(path.join(tmp, n))); fs.rmdirSync(tmp);
    console.log('6 tests ok');
})().catch((e) => { console.error(e); process.exit(1); });
