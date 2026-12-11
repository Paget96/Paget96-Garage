// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** Lights' BMW colours only (apps/p96_lights/slots.js): the backup first, one write at a time, and Back to. */
const assert = require('assert');
const path = require('path');
const SL = require(path.join(__dirname, '..', 'apps', 'p96_lights', 'slots'));
let failed = 0;
const tests = [];
function test(name, fn) { tests.push([name, fn]); }
const tick = () => new Promise((res) => setImmediate(res));

function make(o) {
    const sent = [], kept = [];
    let t = 0;
    const s = new SL.Slots(Object.assign({ log: { info() {}, warn() {} }, now: () => t,
        keep: (n) => kept.push(n), set: (r) => { sent.push(r); return Promise.resolve(); } }, o || {}));
    return { s, sent, kept, at: (ms) => { t = ms; } };
}

test('the place from the car: FARBAUSWAHL_n, a number or the status struct', () => {
    assert.strictEqual(SL.slotOf('FARBAUSWAHL_7'), 7);
    assert.strictEqual(SL.slotOf(12), 12);
    assert.strictEqual(SL.slotOf({ statusMenuAmbientePanoramicRoofInteriorLighting: 'FARBAUSWAHL_3' }), 3);
    assert.strictEqual(SL.slotOf('FARBAUSWAHL_13'), null);
    assert.strictEqual(SL.slotOf('SIGNAL_UNGUELTIG'), null);
    assert.strictEqual(SL.slotOf(0), null);
    assert.strictEqual(SL.slotOf(null), null);
});

test('the set names the place only and leaves the rest not filled', () => {
    const r = SL.request(4);
    assert.strictEqual(r.controlMenuAmbientePanoramicRoofInteriorLighting, 'FARBAUSWAHL_4');
    assert.strictEqual(r.controlModeAmbientePanoramicRoofInteriorLighting, 'SIGNAL_UNBEFUELLT');
    assert.strictEqual(r.controlHueInteriorLighting, 4095);
    assert.strictEqual(r.controlBrightnessValueBrightnessOffsetAmbientePanoramicRoofInteriorLighting, 255);
});

test('nothing is written before the car said its place: there would be nothing to go back to', async () => {
    const m = make();
    assert.strictEqual(m.s.pick(5), 'the car has not said its colour yet');
    await tick();
    assert.strictEqual(m.sent.length, 0);
    assert.deepStrictEqual(m.kept, []);
});

test('the gate: nothing in the demo or while locked and left', async () => {
    const m = make({ may: () => 'the car is locked and left' });
    m.s.heard({ statusMenuAmbientePanoramicRoofInteriorLighting: 'FARBAUSWAHL_2' });
    assert.strictEqual(m.s.pick(5), 'the car is locked and left');
    await tick();
    assert.strictEqual(m.sent.length, 0);
});

test('the first change keeps the place the car was on, then writes; one at a time with the gap', async () => {
    const m = make();
    m.s.heard('FARBAUSWAHL_2');
    assert.strictEqual(m.s.pick(5), null);
    assert.deepStrictEqual(m.kept, [2], 'the backup is kept before the write');
    await tick(); await tick();
    assert.strictEqual(m.sent.length, 1);
    assert.strictEqual(m.sent[0].controlMenuAmbientePanoramicRoofInteriorLighting, 'FARBAUSWAHL_5');
    m.s.heard('FARBAUSWAHL_5');
    // a second change keeps the first backup and waits for the gap
    m.s.pick(8);
    await tick(); await tick();
    assert.strictEqual(m.sent.length, 1, 'not before MIN_GAP_MS');
    assert.strictEqual(m.s.before, 2);
    m.at(SL.MIN_GAP_MS);
    await new Promise((res) => setTimeout(res, SL.MIN_GAP_MS + 50));
    assert.strictEqual(m.sent.length, 2);
    assert.deepStrictEqual(m.kept, [2]);
    m.s.stop();
});

test('a place the car shows already is not written', async () => {
    const m = make();
    m.s.heard(6);
    m.s.pick(6);
    await tick(); await tick();
    assert.strictEqual(m.sent.length, 0);
});

test('Back to: the kept place written, and the backup let go once the car shows it', async () => {
    const m = make({ before: 'FARBAUSWAHL_3' });
    assert.strictEqual(m.s.before, 3, 'a backup kept from an earlier start');
    m.s.heard(9);
    assert.strictEqual(m.s.back(), null);
    await tick(); await tick();
    assert.strictEqual(m.sent.length, 1);
    assert.strictEqual(m.sent[0].controlMenuAmbientePanoramicRoofInteriorLighting, 'FARBAUSWAHL_3');
    assert.strictEqual(m.s.before, null);
    assert.deepStrictEqual(m.kept, [null]);
    assert.strictEqual(m.s.back(), 'nothing to go back to');
});

test('a refused write is said, and the backup stays', async () => {
    const m = make({ set: () => Promise.reject(new Error('timeout')) });
    m.s.heard(2);
    m.s.pick(4);
    await tick(); await tick(); await tick();
    assert.strictEqual(m.s.error, 'timeout');
    assert.strictEqual(m.s.before, 2);
    assert.strictEqual(m.s.busy, false);
});

(async () => {
    for (const [name, fn] of tests) {
        try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); }
    }
    if (failed) { console.log(failed + ' failed'); process.exit(1); }
})();
