// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health's knock per cylinder, the lowest and highest of a drive and the fuel trims (apps/p96_health/knocks.js), and
 * how the Engine page shows them. Plain node, Node 8 compatible:
 *
 *   node tests/p96_health_knocks.test.js
 */
const assert = require('assert');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_health');
const K = require(path.join(APP, 'knocks'));
const M = require(path.join(APP, 'model'));
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const four = (a, b, c, d) => ({ 1: a, 2: b, 3: c, 4: d }), N4 = [1, 2, 3, 4];

test('the mean is shared out by the angles: one cylinder, all alike, none', () => {
    assert.deepStrictEqual(K.pulledBack(four(18, 15, 18, 18), N4, -0.75), four(0, 3, 0, 0));
    assert.deepStrictEqual(K.pulledBack(four(18, 18, 18, 18), N4, 3), four(3, 3, 3, 3));
    // different angles without any knock control at work are no knock
    assert.deepStrictEqual(K.pulledBack(four(18, 12, 18, 18), N4, 0), four(0, 0, 0, 0));
});
test('a value that was not read gives no degrees, never a guess', () => {
    assert.deepStrictEqual(K.pulledBack({ 1: 18, 2: 15 }, N4, 0.75), {});
    assert.deepStrictEqual(K.pulledBack(four(18, 15, 18, 18), N4, null), {});
    assert.deepStrictEqual(K.pulledBack({ 1: 18 }, [1], 0.75), {});
});
test('one knock is counted once while it lasts, the next after it came back', () => {
    const d = new K.DriveMemory(), round = (mean, second) => d.feed({ knock: mean }, { ignition: four(18, second, 18, 18) }, [{ cylinders: N4, mean: mean }]);
    round(0, 18); round(-0.75, 15); round(-0.75, 15); round(-0.375, 16.5);
    assert.strictEqual(d.view().knock.count[2], 1);
    round(0, 18); round(-1.125, 13.5); round(0, 18);
    const v = d.view();
    assert.strictEqual(v.knock.count[2], 2);
    assert.strictEqual(v.knock.count[1], 0);
    assert.strictEqual(v.knock.most[2], 4.5);
    assert.strictEqual(v.knock.now[2], 0);
    assert.deepStrictEqual(v.range.knock, { lo: 0, hi: 1.125 });
    assert.deepStrictEqual(v.cyl.ignition[2], { lo: 13.5, hi: 18 });
    d.reset();
    assert.deepStrictEqual(d.view(), { range: {}, cyl: { rough: {}, ignition: {} }, knock: { now: {}, most: {}, count: {} } });
});
test('a V8: each bank by its own mean, a bank not read stays unread', () => {
    const d = new K.DriveMemory(), ign = { 1: 18, 2: 15, 3: 18, 4: 18, 5: 20, 6: 20, 7: 20, 8: 14 };
    d.feed({ knock: 0.75 }, { ignition: ign }, [{ cylinders: N4, mean: 0.75 }, { cylinders: [5, 6, 7, 8], mean: null }]);
    assert.strictEqual(d.view().knock.now[2], 3);
    assert.strictEqual(d.view().knock.now[8], undefined);
    d.feed({ knock: 0.75 }, { ignition: ign }, [{ cylinders: N4, mean: 0.75 }, { cylinders: [5, 6, 7, 8], mean: 1.5 }]);
    assert.strictEqual(d.view().knock.now[8], 6);
    assert.strictEqual(M.cylStatus('knock', 6, {}), 'bad');
    assert.strictEqual(M.cylStatus('knock', 3, {}), 'warm');
    assert.strictEqual(M.cylStatus('knock', 1.5, {}), 'ok');
});
test('the sentence names the cylinder with the most', () => {
    assert.ok(/^Not read yet/.test(K.words({})));
    assert.ok(/^No knock/.test(K.words({ count: { 1: 0, 2: 0 }, most: { 1: 0, 2: 0 } })));
    assert.strictEqual(K.words({ count: { 1: 1, 2: 0 }, most: { 1: 1.5, 2: 0 } }), 'Cylinder 1 knocked most: 1 time, up to 1.5 ° this drive.');
});
test('fuel trims: the standard scale and only the ones the unit lists', () => {
    assert.strictEqual(K.trimOf(6, [0x41, 6, 128]), 0);
    assert.strictEqual(K.trimOf(6, [0x41, 6, 0]), -100);
    assert.strictEqual(K.trimOf(7, [0x41, 7, 132]), 3.1);
    assert.strictEqual(K.trimOf(7, [0x7F, 1, 0x12]), null);
    assert.deepStrictEqual(K.trimsListed([0x41, 0, 0x06, 0, 0, 0]).map((q) => q.pid), [6, 7]);
    assert.deepStrictEqual(K.trimsListed([0x41, 0, 0x07, 0x80, 0, 0]).map((q) => q.pid), [6, 7, 8, 9]);
    assert.deepStrictEqual(K.trimsListed([0x41, 0, 0, 0, 0, 0]), []);
    assert.strictEqual(K.trimsListed(null), null);
    assert.deepStrictEqual([0, -10, 12, -25, null].map(K.trimStatus), ['ok', 'ok', 'warm', 'bad', 'dim']);
});
test('fuel trims: read in turn; silence is asked again later, a refusal is none', async () => {
    let asked = [];
    const good = new K.FuelTrims(async (pid) => { asked.push(pid); return pid === 0 ? [0x41, 0, 0x06, 0, 0, 0] : [0x41, pid, pid === 6 ? 130 : 124]; });
    assert.deepStrictEqual(await good.read(0), { trimShort: 1.6, trimLong: -3.1 });
    await good.read(1000);
    assert.deepStrictEqual(asked, [0, 6, 7, 6, 7]);
    asked = [];
    const quiet = new K.FuelTrims(async (pid) => { asked.push(pid); return null; });
    assert.deepStrictEqual(await quiet.read(0), {});
    assert.deepStrictEqual(await quiet.read(1000), {});
    assert.deepStrictEqual(asked, [0]);
    await quiet.read(20000);
    assert.deepStrictEqual(asked, [0, 0]);
    assert.strictEqual(await new K.FuelTrims(async () => [0x7F, 1, 0x11]).read(0), null);
    assert.strictEqual(await new K.FuelTrims(async () => [0x41, 0, 0, 0, 0, 0]).read(0), null);
});
test('the Engine page draws the knock, the trims and this drive\'s highest and lowest, and says when a car has no trim', () => {
    const { Recorder } = require(path.join(__dirname, '..', 'kit', 'runtime', 'record'));
    const UI = require(path.join(__dirname, '..', 'lib', 'ui')), VIEW = require(path.join(APP, 'view')), DEMO = require(path.join(APP, 'demo')), E = require(path.join(__dirname, '..', 'lib', 'engine'));
    const draw = (id, caps, change) => {
        const car = E.demoCar(id), S = DEMO.state(1e12, car);
        S.engine = car; S.eng = DEMO.engineValues(0, car); S.caps = Object.assign({}, M.ALL_CAPS, caps); S.values = {};
        if (change) change(S);
        M.derive(S, {}, () => 'x');
        const out = [], text = Recorder.prototype.text;
        Recorder.prototype.text = function (w) { out.push(String(w)); return text.apply(this, arguments); };
        try { VIEW.draw(UI.shotRec(Recorder), S, { page: 8, mode: 'main', cyl: 'knock', first: 0, dialog: null, values: {} }, new Proxy({}, { get: () => () => {} }), 0); } finally { Recorder.prototype.text = text; }
        return out.join('|');
    };
    const b48 = draw('b48');
    ['Cylinder 2 knocked most: 6 times', '4.9°', 'max 201', 'min 98'].forEach((w) => assert.ok(b48.indexOf(w) >= 0, w + ' in ' + b48));
    // (this low page has room for four figures: the trims stand under the mixture; without the rail they are the fourth)
    assert.ok(/clean; trim \+1\.6, long \+3\.1 %/.test(b48), b48);
    assert.ok(draw('b48', { rail: false }).indexOf('long +3.1 %') >= 0);
    assert.ok(draw('b48', { trim: false, rail: false }, (S) => { delete S.eng.trimShort; delete S.eng.trimLong; }).indexOf('the car gives no reading') >= 0);
    // nothing read yet, and state without this drive's memory: no crash, no made-up number
    assert.ok(draw('b48', {}, (S) => { S.eng = { cyl: {} }; }).indexOf('Not read yet') >= 0);
    const b57 = draw('b57', { ignition: false, knock: false });
    assert.ok(!/trim|knock/i.test(b57), b57);
});
(async () => {
    let failed = 0;
    for (const x of tests) { try { await x[1](); console.log('ok  ' + x[0]); } catch (e) { failed++; console.log('FAIL ' + x[0] + ': ' + (e.stack || e)); } }
    console.log(tests.length - failed + ' of ' + tests.length + ' passed');
    if (failed) process.exit(1);
})();
