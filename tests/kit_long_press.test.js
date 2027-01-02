// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The controller's long press on a page target (kit/runtime/display.js, I444): a target with long() acts on release
 * for a short press and runs long() once the press is held 800 ms or the car sends its long press state; a target
 * without long() still acts on press down, as before. A finger held on such a target does the same (the page's <).
 *
 *   node tests/kit_long_press.test.js
 */
const assert = require('assert');
const path = require('path');
const { Display } = require(path.join(__dirname, '..', 'kit', 'runtime', 'display'));

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** A display focused on one page target; returns { d, seen, ccu(pb) }. */
function screen(withLong) {
    const seen = { run: 0, long: 0, lit: 0 };
    const tgt = { key: 'a', x: 0, y: 0, w: 100, h: 100, run: () => { seen.run++; } };
    if (withLong) tgt.long = () => { seen.long++; };
    const ring = [{ k: 'tgt:a', tgt }];
    const d = Object.create(Display.prototype);
    Object.assign(d, {
        ccuLast: null, ccuCarLast: null, ccuHold: null, sheet: null, tabInfo: null, gpu: null, focusKey: 'tgt:a',
        tickHandlers: [], log: { error: () => {}, info: () => {} },
        _ring: () => ring, _tabList: () => ({ tabs: [], sel: -1, settings: 0 }), _press: () => { seen.lit++; }, own: () => true,
    });
    const ccu = (pb) => d._ccu({ frontRotaryEncoderOperation: 0, frontRotaryEncoderPushButton: pb, frontRotaryEncoderDeflection: 0 });
    ccu(0);
    return { d, seen, ccu };
}

test('no long(): acts on press down, nothing more on release', async () => {
    const { seen, ccu } = screen(false);
    ccu(1);
    assert.strictEqual(seen.run, 1);
    ccu(0);
    await wait(900);
    assert.strictEqual(seen.run, 1);
});
test('long(): a short press acts on release', async () => {
    const { seen, ccu } = screen(true);
    ccu(1);
    assert.strictEqual(seen.run, 0, 'nothing on press down');
    await wait(100);
    ccu(0);
    assert.deepStrictEqual([seen.run, seen.long], [1, 0]);
    await wait(900);
    assert.deepStrictEqual([seen.run, seen.long], [1, 0], 'no long() after a release');
});
test('long(): held 800 ms runs long() once, the release runs nothing', async () => {
    const { seen, ccu } = screen(true);
    ccu(1);
    await wait(900);
    assert.deepStrictEqual([seen.run, seen.long], [0, 1]);
    ccu(2);
    ccu(0);
    assert.deepStrictEqual([seen.run, seen.long], [0, 1]);
});
test("long(): the car's long press state runs long() at once", () => {
    const { d, seen, ccu } = screen(true);
    ccu(1);
    ccu(2);
    assert.deepStrictEqual([seen.run, seen.long], [0, 1]);
    ccu(0);
    assert.deepStrictEqual([seen.run, seen.long], [0, 1]);
    assert.strictEqual(d.ccuHold, null);
});
test('long(): a sheet opened while held takes neither', async () => {
    const { d, seen, ccu } = screen(true);
    ccu(1);
    d.sheet = { move() {}, press() {}, back() {} };
    d._paintSheet = () => {}; d._sheetResult = () => {};
    ccu(0);
    assert.deepStrictEqual([seen.run, seen.long], [0, 0]);
});

/** The same with a finger: { d, seen, at(phase, x) }; two targets, a (0 to 100, long()) and b (200 to 300, none). */
function glass() {
    const seen = { run: 0, long: 0, other: 0, tap: 0 }, d = Object.create(Display.prototype);
    Object.assign(d, {
        place: { scale: 1, ox: 0, oy: 0, x: 0, h: 700 }, sheet: null, tabs: [], tabDown: -1, barOff: 0, log: { error: () => {}, info: () => {} },
        pageTargets: [{ key: 'a', x: 0, y: 0, w: 100, h: 100, run: () => { seen.run++; }, long: () => { seen.long++; } }, { key: 'b', x: 200, y: 0, w: 100, h: 100, run: () => { seen.other++; } }],
        own: () => true, buttons: () => [], barH: () => 0, _press: () => {}, onTap: () => { seen.tap++; },
    });
    return { d, seen, at: (phase, x) => d._touch(phase, x, 50) };
}
test('a finger on long(): a tap is run() on release, as on any target', async () => {
    const { seen, at } = glass();
    at(1, 50); await wait(100); at(2, 52); at(3, 52);
    assert.deepStrictEqual([seen.run, seen.long], [1, 0]);
    await wait(900);
    assert.deepStrictEqual([seen.run, seen.long], [1, 0]);
});
test('a finger held 800 ms: long() once while it is down, lifting it does nothing more', async () => {
    const { seen, at } = glass();
    at(1, 50); await wait(400); at(2, 55); await wait(500);
    assert.deepStrictEqual([seen.run, seen.long], [0, 1]);
    await wait(900); at(2, 50); at(3, 50);
    assert.deepStrictEqual(seen, { run: 0, long: 1, other: 0, tap: 0 });
    at(1, 50); at(3, 50);
    assert.strictEqual(seen.run, 1, 'the next tap works');
});
test('a finger moved off it, or a sheet opened meanwhile: no long()', async () => {
    const { d, seen, at } = glass();
    at(1, 50); at(2, 150); await wait(900); at(3, 150);
    assert.deepStrictEqual([seen.run, seen.long], [0, 0]);
    at(1, 50); d.sheet = {}; await wait(900);
    assert.strictEqual(seen.long, 0);
});
test('a finger held on a target without long(): a tap, as before', async () => {
    const { seen, at } = glass();
    at(1, 250); await wait(900); at(3, 250);
    assert.deepStrictEqual([seen.other, seen.long], [1, 0]);
});

(async function () {
    let failed = 0;
    for (const t of tests) {
        try { await t[1](); console.log('ok   ' + t[0]); } catch (e) { failed++; console.log('FAIL ' + t[0] + '\n     ' + (e && e.stack || e)); }
    }
    console.log(tests.length + ' tests, ' + failed + ' failed');
    process.exit(failed ? 1 : 0);
})();
