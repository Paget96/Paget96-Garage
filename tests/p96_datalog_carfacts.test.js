// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// Car facts (apps/p96_datalog/carfacts.js, catalogread.js) and the PC script that reads the file (tools/drive_answers.js):
// off by default, reads only, bounded, nothing about a place or a person in the file.
//   node tests/p96_datalog_carfacts.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_datalog');
const CF = require(path.join(APP, 'carfacts')), CR = require(path.join(APP, 'catalogread'));
const DA = require('../tools/drive_answers');
const make = () => { const out = []; const c = new CF.CarFacts({ write: (t) => out.push(t), version: '1.0', date: () => '2026-12-23 10:00 UTC' }); c.start(0); c.out = out; return c; };
const on = { getter: true, notifier: true, setter: null };
const CAT = { interfaces: {
    'a.b.Base': { fields: { currentDisplayLanguage: on } }, 'a.b.HMIContext': { extends: 'a.b.Base', fields: { other: { getter: null, notifier: true, setter: true } }, methods: { go: {} } },
    'de.bmw.body.antitheft.AntiTheft': { fields: { statusDwa: on } }, 'x.Other': { fields: { currentSpeedLimit: on, foo: on } }, 'x.Nothing': { fields: { foo: on } },
}, instanceIDs: { 'a.b.HMIContext': { HMI_CID: 3 }, 'de.bmw.body.antitheft.AntiTheft': { 1: 5 }, 'x.Other': { 1: 1 } }, types: { E: { A: 0, B: 1 } } };

(async () => {
    {
        const r = CR.extract(JSON.stringify(CAT));
        assert(r.ok && r.count === 5);
        assert(r.lines.indexOf('mem a.b.HMIContext f currentDisplayLanguage:rs other:sw m go e -') >= 0, r.lines.join('\n'));
        assert(r.lines.indexOf('if a.b.HMIContext @HMI_CID') >= 0);
        assert(r.lines.indexOf('hit x.Other currentSpeedLimit:rs') >= 0);
        assert(!r.lines.some((l) => /^hit x.Nothing/.test(l)));
        assert(r.lines.some((l) => l === 'def types E {"A":0,"B":1}'));
        assert.strictEqual(CR.extract('nonsense').ok, false); assert.strictEqual(CR.extract({}).ok, false);
        const big = { interfaces: {}, instanceIDs: {} };
        for (let i = 0; i < 6000; i++) big.interfaces['de.bmw.some.long.name.of.an.interface.Number' + i] = { fields: { speedLimitOfSomething: on } };
        const t = CR.extract(big).lines.join('\n');
        assert(t.length < CR.MAX_TEXT + 100 && /left out for size: \d+ lines$/.test(t));
        const loop = { interfaces: { 'x.CDS2': { extends: 'x.CDS2', fields: {} } }, instanceIDs: {} };
        assert(/base x.CDS2 missing/.test(CR.extract(loop).lines.join('\n')), 'a loop ends');
        console.log('ok   the head unit\'s own list: wanted names with inherited members and access, topics, a size limit');
    }
    {
        const c = make();
        c.value('Vehicle2.statusOilDipstick2', { level: 12, state: 'OK' }, 0);
        c.value('Vehicle2.statusOilDipstick2', { level: 12, state: 'OK' }, 5000);
        c.value('Vehicle2.statusOilDipstick2', { level: 13, state: 'OK' }, 9000);
        c.value('Positioning.currentLocation', { latitude: 45.38123, longitude: 20.39123 }, 1);
        c.value('SatellitePositioning.currentData', { latitudeWGS84: 45.38123, longitudeWGS84: 20.39123, altitude: 80, speed: 13.9, speedLongitudinal: 3.5, course: 90, fixStatus: 'FIX_3D' }, 1);
        c.value('GPSData.latitude', 45.38123, 1); c.value('GPSData.position', { value: 45.38123 }, 1);
        c.value('SessionManager.currentUserAccountReference', 'Danijel-1234567', 1);
        c.value('DisplayDataServer.functionalLibraryData', { road: 'E75', limit: 50 }, 1);
        c.value('KombiIF.x', { a: 'Bulevar', vin: 'WBA5F31000AA12345', b: [1, 2, 255] }, 1);
        c.value('UDS from 12', [1, 2], 1);
        c.save(); const t = c.out[0];
        assert(t.indexOf('0.0 val Vehicle2.statusOilDipstick2: level=12 state=OK') > 0, t);
        assert(t.indexOf('9.0 chg Vehicle2.statusOilDipstick2: level=13\n') > 0, 'only what changed');
        assert(/speed=13.9/.test(t) && /course=90/.test(t) && /fixStatus=FIX_3D/.test(t));
        ['45.38', '20.39', '3.5', 'Danijel', 'E75', 'Bulevar', 'WBA5F', '=80'].forEach((x) => assert(t.indexOf(x) < 0, x + ' is in the file'));
        assert(/limit=50/.test(t) && /b=01 02 FF/.test(t) && !/UDS/.test(t));
        assert(t.indexOf('rate Vehicle2.statusOilDipstick2 3 times') > 0);
        const n = c.log.length;
        for (let i = 0; i < 100000; i++) c.value('CDS.statusEngineSpeed2', i, 10000 + i * 50);
        assert(c.log.length - n <= CF.VALUES);
        for (let i = 0; i < 9000; i++) c.add('x'.repeat(100));
        assert(c.size <= CF.LOG_MAX && c.text().length < 512 * 1024);
        console.log('ok   what the car sends: changes only, no place, name, road or VIN, bounded');
    }
    {
        const c = make(), sent = [];
        const read = (u, d) => { sent.push([u, d]); return Promise.resolve(d === 0x5656 ? [0x7F, 0x22, 0x31] : d === 0x4521 ? [0x7F, 0x22, 0x21] : u === 0x76 ? null : [0x62, d >> 8, d & 255, 1, 2]); };
        const D = { speed: 60, rpm: 1800, gLong: 0, fuelL: 40 };
        let now = 0;
        const go = async (v, s) => { for (let i = 0; i < s * 3; i++) { await c.step(read, v, now); now += 350; } };
        await c.step(null, D, now); assert.strictEqual(sent.length, 0, 'not on the screen: nothing asked');
        await go(Object.assign({ hold: true }, D), 20); assert.strictEqual(sent.length, 0, 'a measurement runs: nothing asked');
        await go({ speed: 0, rpm: 3000 }, 5); assert.strictEqual(sent.length, 0);
        await go(D, 600);
        const most = {}; CF.READS.forEach((r) => { most[r.unit + ':' + parseInt(r.did, 16)] = r.states.drive || 0; });
        CF.READS.forEach((r) => { const k = parseInt(r.did, 16), n = sent.filter((s) => s[0] === r.unit && s[1] === k).length;
            if (k === 0x5656) assert.strictEqual(n, 1, 'refused: dropped'); else if (r.unit === 0x76) assert(n <= CF.SILENT); else if (k !== 0x4521) assert.strictEqual(n, most[r.unit + ':' + k], r.did); });
        assert(sent.length * CF.GAP_MS <= now, 'paced');
        assert(c.log.some((l) => /did 0x12 583B drive 01 02 \| 60.0 km\/h, 1800 rpm, 0.000 g along, 40 l fuel/.test(l)), c.log.slice(0, 9).join('\n'));
        assert(!sent.some((s) => s[1] === 0xD071 || s[1] === 0x3F06));
        assert.deepStrictEqual([{ rpm: 0 }, { rpm: 700, speed: 0 }, { rpm: 1500, speed: 50, gLong: -0.3 }, { rpm: 1500, speed: 50 }, { speed: 50 }].map(CF.stateOf), ['on', 'idle', 'brake', 'drive', null]);
        const v = c.view(now); assert(v.answered > 30 && v.refused >= 1);
        assert(c.lines().every((l) => l.length <= 90));
        // the wheel keys
        let b = [0, 0, 0]; const kr = (u, d) => { assert(u === 0x40 && d === 0xE4B4); return Promise.resolve([0x62, 0xE4, 0xB4].concat(b)); };
        c.keys(now); await c.step(kr, { speed: 0, rpm: 0 }, now += 1000); b = [0, 2, 0]; await c.step(kr, { speed: 0, rpm: 0 }, now += 1000);
        assert(c.log.some((l) => / keys 1:00>02$/.test(l)));
        await c.step(kr, { speed: 9, rpm: 900 }, now += 1000); assert.strictEqual(c.keyRun, null, 'ends when the car moves');
        // the next start goes on in the same file
        c.catalog(CR.extract(CAT)); c.save();
        const d = make(); assert(d.load(c.out[c.out.length - 1])); assert.strictEqual(d.count, 5);
        assert(d.text().indexOf('keys 1:00>02') > 0); assert.strictEqual(d.load('else'), false);
        console.log('ok   reads: one at a time, a few a state, refused and silent ones dropped, the keys, the next start');

        const f = DA.parse(c.out[c.out.length - 1]);
        assert.strictEqual(f.has('HMIContext', 'currentDisplayLanguage')[0].instances[0], 'HMI_CID');
        const a = DA.answers(f), by = (id) => a.filter((x) => x.rows.indexOf(id) >= 0)[0];
        assert.strictEqual(by('T180').state, 'name'); assert.strictEqual(a.filter((x) => x.q === 'Fuel rate')[0].state, 'partly'); assert.strictEqual(by('T193').state, 'no');
        const s = DA.signals(f);
        assert.deepStrictEqual(s['de.bmw.body.antitheft.AntiTheft'], { _optional: 'Car facts, a build for one car', statusDwa: 'rs' });
        assert.strictEqual(s['a.b.HMIContext']._instances, 'HMI_CID');
        const spec = { signals: { 'de.bmw.body.antitheft.AntiTheft': { _optional: 'x', other: 'r' } } }, extra = DA.apply(spec, s);
        assert.deepStrictEqual(spec.signals['de.bmw.body.antitheft.AntiTheft'], { _optional: 'x', other: 'r', statusDwa: 'rs' });
        assert(extra.some((x) => x.join() === 'a.b.HMIContext,HMI_CID,currentDisplayLanguage'));
        assert(DA.TABLE.every((q) => q.rows.length && q.decide), 'every question says how it is decided');
        const dids = CF.READS.map((r) => r.did); DA.TABLE.forEach((q) => (q.dids || []).forEach((x) => assert(dids.indexOf(x) >= 0, x + ' is asked')));
        console.log('ok   the script: an answer a row, and the lines for a build for one car');
    }
    {
        const spec = JSON.parse(fs.readFileSync(path.join(APP, 'app.json'), 'utf8')), row = require(path.join(APP, 'model')).APP_ROWS.filter((r) => r.key === 'carFacts')[0];
        assert(row && row.default === false && spec.settings.filter((s) => s.key === 'carFacts')[0].default === false, 'off by default');
        assert(!fs.existsSync(path.join(APP, 'carfacts_extra.json')), 'signals for one car never ship');
        const C = JSON.parse(fs.readFileSync(path.join(__dirname, 'p96_datalog_dids.json'), 'utf8')).carFacts;
        assert.deepStrictEqual(CF.READS.map((r) => '0x' + r.unit.toString(16) + ' ' + r.did).sort(), C.reads);
        console.log('ok   off by default, every identifier in the contract, no one-car file in the repo');
    }
    console.log('all passed'); process.exit(0);
})().catch((e) => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
