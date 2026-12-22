// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';

// lib/ui.js fitLines (2026-12-18): a row that holds a fitText measures it first and grows by its extra lines, so a
// long name never lies on the row under it (Health's Apps by memory, the fault list, Electric's rows).
//   node tests/text_rows.test.js

const assert = require('assert');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const UI = require(path.join(ROOT, 'lib', 'ui'));
const { Recorder } = require(path.join(ROOT, 'kit', 'runtime', 'record'));

let failed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('fitLines says what fitText draws', () => {
    const cv = new Recorder(UI.W, UI.H);
    ['node', 'NavigationBasic (nav_hbnavicore)', 'Charge air pressure: plausibility, too low, after the intercooler on the left bank'].forEach((s) => {
        [120, 186, 400].forEach((w) => {
            const L = UI.fitLines(cv, s, 16, { literal: true }, w);
            assert.strictEqual(UI.fitText(new Recorder(UI.W, UI.H), s, 0, 20, 16, '#fff', { literal: true }, w), L.lines.length, s + ' in ' + w);
            assert.ok(L.pitch > 0 && L.size <= 16 && L.size >= 16 * 0.85 - 0.5);
        });
    });
});

test('a low dialog in Russian: the clear warning ends in its box, the PIN keys above the buttons', () => {
    const I = require(path.join(ROOT, 'kit', 'runtime', 'i18n')), M = require(path.join(ROOT, 'apps', 'p96_health', 'model'));
    const VIEW = require(path.join(ROOT, 'apps', 'p96_health', 'view')), { Pin } = require(path.join(ROOT, 'lib', 'pin'));
    const units = [{ addr: 0x12, dtcs: [{ mem: 'fault', code: '120408', status: 8 }] }], no = () => {};
    const lowest = (body, hh, w) => {
        let low = 0;
        const cv = new Recorder(UI.W, UI.H), text = cv.text, rr = cv.roundRect;
        cv.text = function (s, x, y) { low = Math.max(low, y); return text.apply(this, arguments); };
        cv.roundRect = function (x, y, rw, h) { low = Math.max(low, y + h); return rr.apply(this, arguments); };
        body(cv, 0, 0, w, hh);
        return low;
    };
    I.setLanguage('ru');
    try {
        [230, 250, 290].forEach((hh) => {
            const low = lowest(VIEW.clearDialog(units, [0x12], { tick: no, all: no, cancel: no, run: no }).body, hh, 1168);
            assert.ok(low <= hh + 1, 'clear dialog ' + low + ' in ' + hh);
        });
        const p = new Pin({ now: () => 0, load: () => ({}), save: no });
        p.pad = { mode: 'set', text: '12', msg: '' };
        const body = p.dialog(UI).body;
        [230, 250, 290].forEach((hh) => { const low = lowest(body, hh, 548); assert.ok(low <= hh + 9, 'PIN pad ' + low + ' in ' + hh); });
    } finally { I.setLanguage('en'); }
    assert.ok(M.clearWarning([0x12]));
});

test('a long process name takes two lines in a narrow column, never cut', () => {
    const cv = new Recorder(UI.W, UI.H);
    const L = UI.fitLines(cv, 'NavigationBasic (nav_hbnavicore)', 16, { literal: true }, 160);
    assert.ok(L.lines.length >= 2);
    assert.strictEqual(L.lines.join(' '), 'NavigationBasic (nav_hbnavicore)');
});

(async () => {
    for (const [name, fn] of tests) {
        try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e.message).split('\n')[0]); }
    }
    console.log(failed ? failed + ' failed' : 'all ' + tests.length + ' passed');
    process.exit(failed ? 1 : 0);
})();
