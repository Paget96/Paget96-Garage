// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// Health Drive check (T35): what must agree is compared in like conditions; one odd moment is never a finding.
const assert = require('assert');
const { DriveCheck, condition } = require('../apps/p96_health/drivecheck');
const tests = [];
const test = (n, f) => tests.push([n, f]);
// a steady warm drive, a sample every 2 s; mod(i, s) changes a sample
function drive(n, mod, units) {
    const dc = new DriveCheck({ cylinders: 4, units: units });
    let mis = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
        const w = Math.sin(i / 3);
        const s = { t: i * 2000, rpm: 2600 + 100 * w, load: 45 + 5 * w, coolant: 90, oil: 95, knock: 0.4,
            rough: [0.3 * w, -0.2, 0.4, -0.1 * w], ignition: [18.5 + 0.2 * w, 18.3, 18.6, 18.4], misfire: mis.slice(),
            lambda: 1.0 + 0.005 * w, lambdaTarget: 1.0, vanosIn: 20 + w, vanosInTarget: 20, rail: 200, railTarget: 200, boost: 0.6, boostTarget: 0.62,
            volts: 14.3, speed: 90, outside: 10, intakeAir: 14, chargeAir: 30, gearbox: 80, tyres: [2.4, 2.4, 2.3, 2.3] };
        if (mod) mod(i, s, mis);
        dc.feed(s);
    }
    return dc;
}
test('a healthy drive: no findings, every check ok', () => {
    const dc = drive(300);
    assert.deepStrictEqual(dc.findings(), []);
    dc.checks().filter((c) => c.state !== 'nodata').forEach((c) => assert.strictEqual(c.state, 'ok', c.key + ' ' + c.state));
    assert.strictEqual(dc.checks().filter((c) => c.key === 'vanosEx')[0].state, 'nodata');
    ['charging', 'overheat', 'thermostat', 'intercooler', 'tyres', 'gearbox'].forEach((k) => assert.strictEqual(dc.checks().filter((c) => c.key === k)[0].state, 'ok', k));
});
test('cylinder 3 rough under load, again and again: a finding about cylinder 3', () => {
    const dc = drive(300, (i, s) => { if (i > 100 && i % 10 === 0) s.rough[2] = 25; });
    const f = dc.findings();
    assert.strictEqual(f.length, 1); assert.strictEqual(f[0].cyl, 3); assert.ok(/cylinder 3 runs rougher/i.test(f[0].words), f[0].words);
    assert.ok(f[0].times >= 3);
});
test('one odd moment is not a finding', () => {
    const dc = drive(300, (i, s) => { if (i === 150) s.rough[1] = 30; });
    assert.deepStrictEqual(dc.findings(), []);
    assert.strictEqual(dc.checks()[0].state, 'watch');
});
test('a cylinder that is always a little different is learned, not flagged', () => {
    // cylinder 2 always 5° later: reported on the first long drive, then learned; on a later drive with what was
    // learned (kept between drives) it is not reported again
    const first = drive(2500, (i, s) => { s.ignition[1] = 13.5; });
    assert.ok(first.findings().some((f) => f.check === 'ignition' && f.cyl === 2));
    const L = first.learned();
    const dc2 = new DriveCheck({ cylinders: 4, learned: L });
    for (let i = 0; i < 300; i++) dc2.feed({ t: i * 2000, rpm: 2600, load: 45, coolant: 90, ignition: [18.5, 13.5, 18.6, 18.4] });
    assert.ok(!dc2.findings().some((f) => f.check === 'ignition'), JSON.stringify(dc2.findings()));
});
test('the mixture off its target for long: a finding; for one sample: none', () => {
    const lean = drive(200, (i, s) => { if (i > 50 && i < 120) s.lambda = 1.12; });
    assert.ok(lean.findings().some((f) => f.check === 'lambda' && /leaner/.test(f.words)));
    const blip = drive(200, (i, s) => { if (i === 60) s.lambda = 1.2; });
    assert.ok(!blip.findings().some((f) => f.check === 'lambda'));
});
test('misfires counted per cylinder', () => {
    const dc = drive(200, (i, s, mis) => { if (i % 12 === 0 && i > 0) mis[3]++; s.misfire = mis.slice(); });
    assert.ok(dc.findings().some((f) => f.check === 'misfire' && f.cyl === 4));
});
test('the drive count, in every third sample only: its rises are found, and what came before the first look', () => {
    const dc = drive(200, (i, s, mis) => { if (i % 12 === 0 && i > 0) mis[3]++; s.misfireWay = 'drive'; s.misfire = i % 3 ? [] : mis.slice(); });
    assert.ok(dc.findings().some((f) => f.check === 'misfire' && f.cyl === 4), JSON.stringify(dc.findings()));
    const before = drive(20, (i, s) => { s.misfireWay = 'drive'; s.misfire = [0, 40, 0, 0]; });
    assert.strictEqual(before.checks().filter((c) => c.key === 'misfire')[0].state, 'watch');
});
test('a cylinder missing from a sample: misfires still go by cylinder, never by place in the list (F200)', () => {
    // counters steady, each sample misses another cylinder: no misfire may be found
    const gaps = drive(200, (i, s) => { s.misfire = [10, 20, 30, 40]; s.misfire[i % 2] = null; });
    assert.ok(!gaps.findings().some((f) => f.check === 'misfire'), JSON.stringify(gaps.findings()));
    // cylinder 1 never reported, cylinder 4 misfires: the finding names cylinder 4
    const one = drive(200, (i, s, mis) => { if (i % 12 === 0 && i > 0) mis[3]++; s.misfire = mis.slice(); s.misfire[0] = null; });
    const f = one.findings().filter((x) => x.check === 'misfire');
    assert.ok(f.length > 0 && f.every((x) => x.cyl === 4), JSON.stringify(f));
});
test('a cold engine is not judged', () => {
    const dc = drive(200, (i, s) => { s.coolant = 40; if (i % 10 === 0) s.rough[0] = 30; });
    assert.ok(!dc.findings().some((f) => f.check === 'rough'));
});
test('electrics: not charged while driving is a finding', () => {
    const dc = drive(120, (i, s) => { if (i > 30) s.volts = 12.4; });
    assert.ok(dc.findings().some((f) => f.check === 'charging' && /not charged/.test(f.words)));
});
test('cooling: too hot, and a thermostat that stays open', () => {
    assert.ok(drive(120, (i, s) => { if (i > 40) s.coolant = 118; }).findings().some((f) => f.check === 'overheat'));
    assert.ok(drive(900, (i, s) => { s.coolant = 62; }).findings().some((f) => f.check === 'thermostat'));
});
test('air: the intercooler; mechanics: a tyre that loses pressure', () => {
    assert.ok(drive(120, (i, s) => { if (i > 30) { s.chargeAir = 70; s.load = 75; } }).findings().some((f) => f.check === 'intercooler'));
    const dc = drive(300, (i, s) => { s.tyres = [2.4, 2.4, 2.3 - i * 0.002, 2.3]; });
    assert.ok(dc.findings().some((f) => f.check === 'tyres' && /rear left/.test(f.words)));
});
test('no speed signal at all is not driving: the intercooler is not judged (F249)', () => {
    const dc = drive(120, (i, s) => { s.speed = null; if (i > 30) { s.chargeAir = 70; s.load = 75; } });
    assert.ok(!dc.findings().some((f) => f.check === 'intercooler'), JSON.stringify(dc.findings()));
    assert.strictEqual(dc.checks().filter((c) => c.key === 'intercooler')[0].state, 'nodata');
});
// F199: the app read only the boost target, so on a car mixture, fuel pressure and camshafts could never be judged.
// Here the engine unit answers every identifier Health reads, decoded the way main.js does it.
test('every actual and its target come from the engine unit (F199)', () => {
    const M = require('../apps/p96_health/model');
    const { TRACK } = require('../apps/p96_health/drivecheck');
    const reply = (d, v) => {
        let raw = Math.round((v - (d.off || 0)) / d.k);
        const one = d.t === 'u8' || d.t === 's8';
        if (raw < 0) raw += one ? 0x100 : 0x10000;
        return [0x62, d.did >> 8, d.did & 0xFF].concat(one ? [raw] : [raw >> 8, raw & 0xFF]);
    };
    const decode = (table, car) => {
        const x = {};
        Object.keys(table).forEach((k) => {
            if (car[k] == null) return;
            const v = M.decodeNum(table[k], table[k].did, reply(table[k], car[k]));
            if (v != null) x[k] = v;
        });
        return x;
    };
    assert.ok(M.DRIVE_DIDS, 'model.js lists what the Drive check reads');
    function run(n, exLag) {
        const dc = new DriveCheck({ cylinders: 4 });
        for (let i = 0; i < n; i++) {
            const w = Math.sin(i / 3);
            const car = { knock: 0.375, vanosIn: 20 + w, vanosInTarget: 20, vanosEx: -15 + (i > 40 ? exLag : 0), vanosExTarget: -15,
                lambda: 1.0 + 0.005 * w, lambdaTarget: 1.0, rail: 200, railTarget: 200,
                load: 45 + 5 * w, intakeAir: 15, chargeAir: 30, manifold: 1.6, ambient: 1.0, boostTargetAbs: 1.62 };
            const x = Object.assign({ t: i * 3000, rpm: 2600 + 100 * w, coolant: 90, oil: 95, speed: 90, volts: 14.3 },
                decode(M.ENGINE_DIDS, car), decode(M.DRIVE_DIDS, car));
            if (x.manifold != null && x.ambient != null) x.boost = x.manifold - x.ambient;
            if (x.boostTargetAbs != null && x.ambient != null && x.boostTargetAbs > x.ambient) x.boostTarget = x.boostTargetAbs - x.ambient;
            dc.feed(x);
        }
        return dc;
    }
    const dc = run(200, 0);
    const rows = {};
    dc.checks().forEach((c) => { rows[c.key] = c.state; });
    Object.keys(TRACK).forEach((k) => assert.strictEqual(rows[k], 'ok', k + ' is ' + rows[k]));
    assert.deepStrictEqual(dc.findings(), []);
    // a camshaft that stays 15 degrees off its target is found
    assert.ok(run(200, 15).findings().some((f) => f.check === 'vanosEx'), 'the exhaust camshaft off its target');
});
test('the target identifiers decode as the engine unit sends them', () => {
    const M = require('../apps/p96_health/model');
    const D = M.DRIVE_DIDS;
    const near = (v, want) => assert.ok(v != null && Math.abs(v - want) < 1e-9, v + ' is not ' + want);
    near(M.decodeNum(D.vanosInTarget, 0x452B, [0x62, 0x45, 0x2B, 0x00, 0xC8]), 20);
    near(M.decodeNum(D.vanosExTarget, 0x452A, [0x62, 0x45, 0x2A, 0xFF, 0x6A]), -15);
    near(M.decodeNum(D.lambdaTarget, 0x5816, [0x62, 0x58, 0x16, 0x10, 0x00]), 1);
    near(M.decodeNum(D.railTarget, 0x5837, [0x62, 0x58, 0x37, 0x9C, 0x40]), 200);
    near(M.decodeNum(D.intakeAir, 0x580F, [0x62, 0x58, 0x0F, 84]), 15);
    assert.strictEqual(M.decodeNum(D.lambdaTarget, 0x5816, [0x62, 0x58, 0x16, 0xFF, 0xFF]), null);   // no value
    // F308: the boost target at its ceiling (FFFF reads 2.56 bar abs, inside the range) is no value
    assert.strictEqual(M.decodeNum(D.boostTargetAbs, 0x4AB0, [0x62, 0x4A, 0xB0, 0xFF, 0xFF]), null);
    near(M.decodeNum(D.boostTargetAbs, 0x4AB0, [0x62, 0x4A, 0xB0, 0xFF, 0xFE]), 0xFFFE * 0.0390625 / 1000);
    near(M.decodeNum(D.vanosExTarget, 0x452A, [0x62, 0x45, 0x2A, 0xFF, 0xFF]), -0.1);   // a signed value without invalid keeps FFFF
});
test('the words and the evidence follow the driver\'s Units; metric without them (T524)', () => {
    const U = require('../lib/units');
    const leak = (i, s) => { s.tyres = [2.4, 2.4, 2.3 - i * 0.002, 2.3]; };
    const hot = (i, s) => { if (i > 40) s.coolant = 118; };
    const boost = (i, s) => { s.boost = 1.0; s.boostTarget = 0.6; };
    const of = (dc, k) => dc.findings().filter((f) => f.check === k)[0];
    const m = of(drive(300, leak), 'tyres'), p = of(drive(300, leak, U.of('metric_psi')), 'tyres');
    assert.ok(/\(\d\.\d\d bar this drive\)/.test(m.words) && / bar off$/.test(m.evidence), m.words + ' | ' + m.evidence);
    assert.ok(/\(\d+\.\d psi this drive\)/.test(p.words) && / psi off$/.test(p.evidence) && !/bar/.test(p.words + p.evidence), p.words + ' | ' + p.evidence);
    const hm = of(drive(120, hot), 'overheat'), hf = of(drive(120, hot, U.of('imperial')), 'overheat');
    assert.ok(/\(118 °C\)/.test(hm.words) && /8°C off$/.test(hm.evidence), hm.words + ' | ' + hm.evidence);
    assert.ok(/\(244 °F\)/.test(hf.words) && /14\.4°F off$/.test(hf.evidence), hf.words + ' | ' + hf.evidence);
    const b = of(drive(60, boost, U.of('imperial')), 'boost');
    assert.ok(/up to 5\.8 psi off$/.test(b.evidence), b.evidence);
    assert.ok(/up to 0\.4 bar off$/.test(of(drive(60, boost), 'boost').evidence), 'metric');
});
test('conditions: idle, bands', () => {
    assert.strictEqual(condition({ rpm: 750, load: 15 }), 'idle');
    assert.strictEqual(condition({ rpm: 3000, load: 70 }), 'mid|full');
});
(async function () {
    let failed = 0;
    for (const [name, fn] of tests) { try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack || e)); } }
    console.log(tests.length + ' tests, ' + failed + ' failed');
    process.exit(failed ? 1 : 0);
})();
test('a hybrid that drove on electricity is not told its thermostat is stuck', () => {
    const d = new DriveCheck({ cylinders: 4 });
    for (let t = 0; t < 60000; t += 5000) d.feed({ t: t, rpm: 1800, coolant: 40, speed: 60, outside: 15 });
    for (let t = 25 * 60000; t < 27 * 60000; t += 5000) d.feed({ t: t, rpm: 1800, coolant: 45, speed: 60, outside: 15 });
    assert.ok(!d.findings().some((f) => f.check === 'thermostat'));
    for (let t = 27 * 60000; t < 50 * 60000; t += 5000) d.feed({ t: t, rpm: 1800, coolant: 60, speed: 60, outside: 15 });
    assert.ok(d.findings().some((f) => f.check === 'thermostat'), 'a really cold engine is still said');
});
