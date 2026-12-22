// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// kit/runtime/steady.js and what paces itself on it: the head unit's clock set back (GPS or network time) stops nothing.
//   node tests/steady.test.js
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.MGU_LINK_CLAIMS = fs.mkdtempSync(path.join(os.tmpdir(), 'mgu-link-'));
const RT = path.join(__dirname, '..', 'kit', 'runtime');
const Steady = require(path.join(RT, 'steady'));
const real = Date.now;
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
let failed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('reads like Date.now() while the clock is left alone, and follows it forward', () => {
    assert.ok(Math.abs(Steady.now() - real()) < 50);
    const t = Steady.now();
    Date.now = () => real() + 60000;
    assert.ok(Math.abs(Steady.now() - t - 60000) < 50);
});
test('a clock set back, twice: time goes on from where it was, at its own pace', async () => {
    for (const back of [3600000, 400 * 86400000]) {
        const t = Steady.now();
        Date.now = () => real() - back;
        const t1 = Steady.now();
        assert.ok(t1 >= t && t1 - t < 200, 'went ' + (t1 - t));
        await sleep(60);
        const d = Steady.now() - t1;
        assert.ok(d >= 50 && d < 1000, 'went on by ' + d);
    }
});
test('set back while nobody asked: the time in between is not lost', async () => {
    const t = Steady.now();
    await sleep(80);
    Date.now = () => real() - 7200000;
    assert.ok(Steady.now() - t >= 70);
});
test('the sleep guard holds a parked car a minute after the lock, whatever the clock is set to', () => {
    const Sleep = require(path.join(RT, 'sleep')), g = new Sleep.Guard(null);
    g.feed({ statusConditionVehicle: 1 }, Sleep.FIELDS[0]);
    assert.ok(g.parked());
    Date.now = () => real() + 86400000;
    assert.ok(!g.held(), 'a jump forward skipped the grace');
    g.since -= Sleep.GRACE_MS;
    Date.now = () => real() - 86400000;
    assert.ok(g.held(), 'a clock set back kept it asking');
});
test('a write still tells the other apps after the clock went back', () => {
    const LC = require(path.join(RT, 'link_claim')), f = path.join(process.env.MGU_LINK_CLAIMS, String(process.pid));
    LC.touch();
    fs.unlinkSync(f);
    Date.now = () => real() - 3600000;
    const m = Steady.mono();
    LC.clock.mono = () => m + 1000;
    LC.touch();
    assert.ok(fs.existsSync(f), 'no claim after the clock went back');
    assert.strictEqual(LC.others(), false);
    fs.writeFileSync(path.join(process.env.MGU_LINK_CLAIMS, '999999'), String(real()));      // written before the step
    LC.clock.mono = () => m + 2000;
    assert.strictEqual(LC.others(), false, 'a claim from before the step holds every read for the hour');
    LC.clock.mono = Steady.mono;
});
test('a HUD claim left by a stopped app before the clock went back is no claim', () => {
    const src = fs.readFileSync(path.join(RT, 'hud_claim.js'), 'utf8');
    assert.ok(/Math\.abs\(now - fs\.statSync\(f\)\.mtimeMs\) < FRESH_MS/.test(src));
});
test('pacing in the shared code goes by the steady clock: Date.now() only for a saved or shown time', () => {
    // file: how many Date.now() it may have, each a date (saved, shown, read by another app)
    const MAY = { 'kit/runtime/mgu.js': 3, 'kit/runtime/twin_dme.js': 2, 'lib/ui.js': 5, 'kit/runtime/display.js': 0, 'kit/runtime/car.js': 0,
        'kit/runtime/gauges.js': 0, 'kit/runtime/kitpages.js': 0, 'kit/runtime/renderd.js': 0, 'lib/bus.js': 0, 'lib/car3d.js': 0,
        'lib/render.js': 0, 'lib/reads.js': 0, 'lib/report.js': 0 };
    Object.keys(MAY).forEach((f) => {
        const n = fs.readFileSync(path.join(__dirname, '..', f), 'utf8').split('\n').filter((l) => !/^\s*(\*|\/\/)/.test(l)).join('\n').split('Date.now').length - 1;
        assert.ok(n <= MAY[f], f + ': ' + n + ' uses of Date.now, ' + MAY[f] + ' are dates; pace with kit/runtime/steady.js');
    });
});

(async () => {
    for (const [name, fn] of tests) {
        try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e && e.stack || e).split('\n').slice(0, 3).join('\n     ')); }
        Date.now = real;
    }
    process.exit(failed ? 1 : 0);
})();
