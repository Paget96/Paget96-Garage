// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health's head unit storage wear (I459, T551): the eMMC's life_time and pre_eol_info as the JEDEC standard
 * defines them, nothing guessed, never throws, and the report line only when the unit gives a value. Plain node,
 * Node 8 compatible:
 *
 *   node tests/p96_health_storage.test.js
 */
const assert = require('assert');
const path = require('path');
const St = require(path.join(__dirname, '..', 'apps', 'p96_health', 'storage'));
const M = require(path.join(__dirname, '..', 'apps', 'p96_health', 'model'));

let n = 0, failed = 0;
function t(name, fn) {
    n++;
    try { fn(); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); }
}

/** A stand-in for fs: files maps a path to its text; anything else throws like fs does. */
function fakeFs(files) {
    return {
        readFileSync: (p) => {
            if (files && files[p] != null) return files[p];
            const e = new Error('ENOENT: ' + p); e.code = 'ENOENT'; throw e;
        },
    };
}

t('life: the higher of the two cell types', () => {
    assert.strictEqual(St.lifeOf('0x01 0x02\n'), 2);
    assert.strictEqual(St.lifeOf('0x03 0x01'), 3);
    assert.strictEqual(St.lifeOf('0x0a 0x0B'), 11);
});
t('life: one type not given (0x00) counts the other', () => {
    assert.strictEqual(St.lifeOf('0x00 0x04'), 4);
    assert.strictEqual(St.lifeOf('0x05'), 5);
});
t('life: nothing given or not a value: unknown', () => {
    assert.strictEqual(St.lifeOf('0x00 0x00'), null);
    assert.strictEqual(St.lifeOf(''), null);
    assert.strictEqual(St.lifeOf('0x0c 0x0d'), null);
    assert.strictEqual(St.lifeOf('abc'), null);
    assert.strictEqual(St.lifeOf('0x01 0x02 0x03'), null);
    assert.strictEqual(St.lifeOf(null), null);
});
t('pre-EOL: normal, warning, urgent; anything else unknown', () => {
    assert.strictEqual(St.eolOf('0x01\n'), 1);
    assert.strictEqual(St.eolOf('0x02'), 2);
    assert.strictEqual(St.eolOf('3'), 3);
    assert.strictEqual(St.eolOf('0x00'), null);
    assert.strictEqual(St.eolOf('0x04'), null);
    assert.strictEqual(St.eolOf(''), null);
});

t('read: both files there', () => {
    assert.deepStrictEqual(St.read(fakeFs({ [St.LIFE]: '0x01 0x02\n', [St.EOL]: '0x01\n' })), { life: 2, eol: 1 });
});
t('read: nothing there (a laptop, an older unit) never throws', () => {
    assert.deepStrictEqual(St.read(fakeFs({})), { life: null, eol: null });
});
t('read: a reader that throws anything still gives nulls', () => {
    const bad = { readFileSync: () => { throw new TypeError('x'); } };
    assert.deepStrictEqual(St.read(bad), { life: null, eol: null });
});

t('line: both, one, none', () => {
    assert.strictEqual(St.line({ life: 2, eol: 1 }), 'Head unit storage: 10 to 20% of its rated life used, spare blocks normal.');
    assert.strictEqual(St.line({ life: 1, eol: null }), 'Head unit storage: 0 to 10% of its rated life used.');
    assert.strictEqual(St.line({ life: 11, eol: 3 }), 'Head unit storage: past its rated life, spare blocks almost used up.');
    assert.strictEqual(St.line({ life: null, eol: 2 }), 'Head unit storage: spare blocks running low.');
    assert.strictEqual(St.line({ life: null, eol: null }), '');
    assert.strictEqual(St.line(null), '');
});

t('the report carries the line only when the unit gives a value', () => {
    const base = { at: Date.UTC(2026, 11, 11), km: null, score: { value: 90, word: 'Good' }, faults: [] };
    assert.ok(!/storage/i.test(M.report(base)));
    assert.ok(!/storage/i.test(M.report(Object.assign({}, base, { storage: { life: null, eol: null } }))));
    const withS = M.report(Object.assign({}, base, { storage: { life: 3, eol: 1 } }));
    assert.ok(withS.split('\n').indexOf('Head unit storage: 20 to 30% of its rated life used, spare blocks normal.') > 0, withS);
});

console.log((n - failed) + ' of ' + n + ' passed');
if (failed) process.exit(1);
