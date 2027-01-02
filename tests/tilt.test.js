// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The controller's tilt (kit/runtime/display.js _toward, after mgu-store PR 264): a place in line (sharing some of
 * the focused place's span across the tilt) comes first, the nearest ahead, so a short last row and a full-width
 * button under narrow tiles are not skipped; a place off the line is still reached when nothing is in line; nothing
 * ahead gives none. Plain node:
 *
 *   node tests/tilt.test.js
 */
const assert = require('assert');
const path = require('path');
const { Display } = require(path.join(__dirname, '..', 'kit', 'runtime', 'display'));

const tests = [];
function test(name, fn) { tests.push([name, fn]); }

/** Places by name: { name: { x, y, w, h } }. Returns go(from, dir) -> the name the tilt lands on, or null. */
function screen(rects) {
    const ring = Object.keys(rects).map((k) => ({ k, tgt: rects[k] }));
    return (from, dir) => {
        const me = { focusKey: from, _ring: () => ring, _rectOf: (p) => p.tgt };
        const to = Display.prototype._toward.call(me, dir, 0);
        return to ? to.k : null;
    };
}

// a grid of 200 x 100 tiles, 5 a row, two full rows, a last row of one, a full-width button under it all
const G = {};
for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) G['t' + r + c] = { x: c * 220, y: r * 120, w: 200, h: 100 };
G.t20 = { x: 0, y: 240, w: 200, h: 100 };
G.wide = { x: 0, y: 360, w: 1080, h: 80 };
const go = screen(G);

test('along a row and down a column, as before', () => {
    assert.strictEqual(go('t00', 'E'), 't01');
    assert.strictEqual(go('t03', 'W'), 't02');
    assert.strictEqual(go('t02', 'S'), 't12');
    assert.strictEqual(go('t12', 'N'), 't02');
    assert.strictEqual(go('t00', 'N'), null, 'nothing ahead');
});

test('up from a full-width button: the short last row first, not the tile above its centre', () => {
    // by centres alone t12 (straight above the button's centre) won over t20 (nearer, but off to the side)
    assert.strictEqual(go('wide', 'N'), 't20');
    assert.strictEqual(go('t20', 'N'), 't10');
});

test('down from the last tiles of a row: the full-width button, it is in line', () => {
    assert.strictEqual(go('t14', 'S'), 'wide');
    assert.strictEqual(go('t20', 'S'), 'wide');
});

test('nothing in line: the nearest off the line still counts (no place a tilt reached before is lost)', () => {
    const far = screen({ a: { x: 0, y: 0, w: 100, h: 50 }, b: { x: 600, y: 400, w: 100, h: 50 } });
    assert.strictEqual(far('a', 'E'), 'b');
    assert.strictEqual(far('b', 'W'), 'a');
    assert.strictEqual(far('a', 'W'), null);
});

/** A display with nothing left of the focus: pushing left (deflection 10) runs onUp, else _back. */
function pushLeft(onUp, states) {
    const seen = { back: 0, repaint: 0, tick: 0 };
    const d = Object.create(Display.prototype);
    Object.assign(d, {
        ccuLast: null, ccuCarLast: null, sheet: null, tabInfo: null, gpu: null, focusKey: 'tgt:first', onUp: onUp,
        tickHandlers: [() => seen.tick++], log: { error: () => {}, info: () => {} },
        _ring: () => [], _toward: () => null, _back: () => seen.back++, _repaint: () => seen.repaint++,
    });
    (states || [10]).forEach((df) => d._ccu({ frontRotaryEncoderOperation: 0, frontRotaryEncoderPushButton: 0, frontRotaryEncoderDeflection: df }));
    seen.focus = d.focusKey;
    return seen;
}

test('F336: pushed left at the edge of a page a level down goes up one level, not out of the app', () => {
    let ups = 0;
    const s = pushLeft(() => { ups++; return true; });
    assert.strictEqual(ups, 1);
    assert.strictEqual(s.back, 0, 'the app stays open');
    assert.strictEqual(s.focus, null, 'the old place is let go: the next turn starts on the page');
    assert.ok(s.tick >= 1, 'the page drawn again');
});

test('F336: at the top level (onUp false, missing or throwing) pushing left still leaves the app', () => {
    assert.strictEqual(pushLeft(() => false).back, 1);
    assert.strictEqual(pushLeft(null).back, 1);
    assert.strictEqual(pushLeft(() => { throw new Error('x'); }).back, 1);
});

test('held left (the long state, 11) leaves the app from any level, once; let go and pushed again goes up a level', () => {
    let ups = 0;
    const up = () => { ups++; return true; };
    assert.deepStrictEqual([pushLeft(up, [0, 10, 11, 11, 0]).back, ups], [1, 1]);
    ups = 0;
    assert.deepStrictEqual([pushLeft(up, [0, 11, 0]).back, ups], [1, 0]);
    ups = 0;
    assert.deepStrictEqual([pushLeft(up, [0, 10, 0, 10, 0]).back, ups], [0, 2]);
    assert.strictEqual(pushLeft(() => false, [0, 10, 11, 0]).back, 1, 'the main menu: left once, not twice');
});

test('F336: lib/ui.js gives the display onUp: up one level while a page a level down is shown, else false', () => {
    const UI = require(path.join(__dirname, '..', 'lib', 'ui'));
    const display = {}, real = [global.setInterval, global.setTimeout];
    global.setInterval = global.setTimeout = () => 0;
    try {
        UI.attach({ settings: { get: () => undefined, set() {}, onChange() {} }, signals: { watch: () => Promise.resolve() },
            log: { info() {}, warn() {} }, spec: { id: 'x', signals: {} }, display });
    } finally { global.setInterval = real[0]; global.setTimeout = real[1]; }
    assert.strictEqual(typeof display.onUp, 'function');
    UI.setUp(null);
    assert.strictEqual(display.onUp(), false, 'the top level: the app is left');
    let ups = 0;
    UI.setUp(() => ups++, 'How to use');
    assert.strictEqual(display.onUp(), true);
    assert.strictEqual(ups, 1);
    UI.setUp(null);
});

let failed = 0;
for (const t of tests) {
    try { t[1](); console.log('ok   ' + t[0]); }
    catch (e) { failed++; console.log('FAIL ' + t[0] + '\n     ' + (e && e.stack || e)); }
}
console.log(tests.length + ' tests, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
