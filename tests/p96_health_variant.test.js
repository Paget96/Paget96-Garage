// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health's cluster and head unit variant (I146, T206): read from /run/variant/kombi and /proc/cmdline, nothing
 * guessed, never throws, and the report line only when one is known. Plain node, Node 8 compatible:
 *
 *   node tests/p96_health_variant.test.js
 */
const assert = require('assert');
const path = require('path');
const V = require(path.join(__dirname, '..', 'apps', 'p96_health', 'variant'));
const M = require(path.join(__dirname, '..', 'apps', 'p96_health', 'model'));

let n = 0, failed = 0;
function t(name, fn) {
    n++;
    try { fn(); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); }
}

/** A stand-in for fs: dirs maps a path to its names, files a path to its text; anything else throws like fs does. */
function fakeFs(dirs, files) {
    const no = (p) => { const e = new Error('ENOENT: ' + p); e.code = 'ENOENT'; throw e; };
    return {
        readdirSync: (p) => (dirs && dirs[p] ? dirs[p].slice() : no(p)),
        readFileSync: (p) => (files && files[p] != null ? files[p] : no(p)),
    };
}

t('the cluster is the one file name', () => assert.strictEqual(V.clusterOf(['high_4_1']), 'high_4_1'));
t('hidden files are not the cluster', () => assert.strictEqual(V.clusterOf(['.lock', 'ic_box_mid']), 'ic_box_mid'));
t('nicht_aktiv is no cluster variant', () => assert.strictEqual(V.clusterOf(['nicht_aktiv']), null));
t('no file or two files: unknown', () => {
    assert.strictEqual(V.clusterOf([]), null);
    assert.strictEqual(V.clusterOf(['high_35up', 'mid_35up_apix']), null);
});
t('a strange name is not shown', () => assert.strictEqual(V.clusterOf(['a/b;c']), null));

t('hwvariant from the command line', () => {
    assert.strictEqual(V.headUnitOf('console=ttyS0 hwvariant=HIGH quiet'), 'HIGH');
    assert.strictEqual(V.headUnitOf('hwvariant=MID'), 'MID');
    assert.strictEqual(V.headUnitOf('root=/dev/x hwvariant="HIGH F" ro'), 'HIGH F');
});
t('no hwvariant, or one inside another word: unknown', () => {
    assert.strictEqual(V.headUnitOf('console=ttyS0 quiet'), null);
    assert.strictEqual(V.headUnitOf('xhwvariant=HIGH'), null);
    assert.strictEqual(V.headUnitOf(''), null);
});

t('read: both files there', () => {
    const v = V.read(fakeFs({ [V.KOMBI_DIR]: ['high_4_1'] }, { [V.CMDLINE]: 'a=1 hwvariant=HIGH\n' }));
    assert.deepStrictEqual(v, { cluster: 'high_4_1', headUnit: 'HIGH' });
});
t('read: nothing there (a laptop, an older unit) never throws', () => {
    assert.deepStrictEqual(V.read(fakeFs({}, {})), { cluster: null, headUnit: null });
});
t('read: a reader that throws anything still gives nulls', () => {
    const bad = { readdirSync: () => { throw new TypeError('x'); }, readFileSync: () => { throw new TypeError('y'); } };
    assert.deepStrictEqual(V.read(bad), { cluster: null, headUnit: null });
});

t('line: both, one, none', () => {
    assert.strictEqual(V.line({ headUnit: 'HIGH', cluster: 'high_4_1' }), 'Head unit variant HIGH, cluster variant high_4_1.');
    assert.strictEqual(V.line({ headUnit: null, cluster: 'ic_box_mid' }), 'Cluster variant ic_box_mid.');
    assert.strictEqual(V.line({ headUnit: 'MID', cluster: null }), 'Head unit variant MID.');
    assert.strictEqual(V.line({ headUnit: null, cluster: null }), '');
    assert.strictEqual(V.line(null), '');
});

t('the report carries the line only when a variant is known', () => {
    const base = { at: Date.UTC(2026, 11, 11), km: null, score: { value: 90, word: 'Good' }, faults: [] };
    const without = M.report(base);
    assert.ok(!/variant/i.test(without));
    const withV = M.report(Object.assign({}, base, { variant: { headUnit: 'HIGH', cluster: 'high_4_1' } }));
    assert.ok(withV.split('\n').indexOf('Head unit variant HIGH, cluster variant high_4_1.') > 0, withV);
});

console.log((n - failed) + ' of ' + n + ' passed');
if (failed) process.exit(1);
