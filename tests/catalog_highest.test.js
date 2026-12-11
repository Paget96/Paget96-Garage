// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The Store catalog's `highest` (T553, mgu-store #432; tools/publish_catalog.py with_highest()): every component lists
 * the highest version this catalog has ever listed for it, its version now or what the live catalog listed or named as
 * highest before; a version taken back stays listed under the old highest. --if-changed sees a new highest. Needs python3.
 *   node tests/catalog_highest.test.js
 */
const assert = require('assert');
const cp = require('child_process');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let PY = null;
['python3', 'python'].some((p) => { try { cp.execFileSync(p, ['-c', 'pass'], { stdio: 'ignore' }); PY = p; return true; } catch (e) { return false; } });
if (!PY) { console.log('skip catalog_highest.test.js: no python'); process.exit(0); }

function run(now, before) {
    const py = 'import json, sys; sys.path.insert(0, "tools"); import publish_catalog as P\n' +
        'a = json.loads(sys.argv[1]); P.with_highest(a["now"], a["before"])\n' +
        'print(json.dumps({c["id"]: c["highest"] for c in a["now"]}))';
    const out = cp.execFileSync(PY, ['-c', py, JSON.stringify({ now: now, before: before })], { cwd: ROOT }).toString().trim().split('\n');
    return JSON.parse(out[out.length - 1]);
}
const comp = (id, version, highest) => { const c = { id: id, kind: 'app', version: version }; if (highest) c.highest = highest; return c; };

assert.deepStrictEqual(run([comp('p96_a', '1.2.3')], null), { p96_a: '1.2.3' }, 'no live catalog: the version');
assert.deepStrictEqual(run([comp('p96_a', '1.2.4')], { components: [comp('p96_a', '1.2.3')] }), { p96_a: '1.2.4' }, 'a new version');
assert.deepStrictEqual(run([comp('p96_a', '1.2.3')], { components: [comp('p96_a', '1.2.10')] }), { p96_a: '1.2.10' }, 'taken back: the old one, compared as numbers');
assert.deepStrictEqual(run([comp('p96_a', '1.2.3')], { components: [comp('p96_a', '1.2.3', '1.3.0')] }), { p96_a: '1.3.0' }, 'the live highest is kept');
assert.deepStrictEqual(run([comp('p96_a', '1.2.3'), comp('p96_b', '0.1.0')], { components: [comp('p96_b', '0.2.0'), { id: 'x', version: 'bad' }] }),
    { p96_a: '1.2.3', p96_b: '0.2.0' }, 'each id its own, a bad live version ignored');
console.log('ok   highest: the version, or what was listed before when that is higher');

const py2 = 'import sys; sys.path.insert(0, "tools"); import publish_catalog as P\n' +
    'a = {"components": [{"id": "p96_a", "kind": "app", "version": "1.0.0"}]}\n' +
    'b = {"components": [{"id": "p96_a", "kind": "app", "version": "1.0.0", "highest": "1.0.0"}]}\n' +
    'print(P.summary(a) == P.summary(b))';
assert.strictEqual(cp.execFileSync(PY, ['-c', py2], { cwd: ROOT }).toString().trim(), 'False', 'a catalog without highest is published once more');
console.log('ok   --if-changed publishes a catalog that gains highest');
