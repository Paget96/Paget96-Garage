// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// Lights' Night by a held wheel key (apps/p96_lights/nightkey.js): off with no key by default, never Cancel by itself, a
// key another app has is left to it, and the settings rows for each case. The reading itself: tests/wheelkey.test.js.
//   node tests/p96_lights_nightkey.test.js
const assert = require('assert');
const NK = require('../apps/p96_lights/nightkey');
const P = require('../apps/p96_lights/pages');
const spec = require('../apps/p96_lights/app.json');

const K = { at: 7, down: [1], rest: 0 }, CANCEL = { at: 5, down: [1], rest: 0 };
assert.strictEqual(P.DEFAULTS.nightHold, 'off');
assert.strictEqual(spec.settings.filter((s) => s.key === 'nightHold')[0].default, 'off');
assert.ok(P.OWN_KEYS.indexOf('nightHold') >= 0 && P.OWN_KEYS.indexOf('nightKey') >= 0, 'behind the PIN lock');

// no key saved is no key, not Cancel; Cancel only when it was picked
[null, undefined, 'x', {}, { at: 99, down: [1], rest: 0 }, { at: 7, down: [], rest: 0 }].forEach((x) => assert.strictEqual(NK.keyOf(x), null));
assert.deepStrictEqual(NK.keyOf(K), K);
assert.deepStrictEqual(NK.keyOf(CANCEL), CANCEL);

// a key of another app
const row = (app, key, from, to) => ({ app: app, title: app, key: key, from: from, to: to || Infinity });
assert.strictEqual(NK.taken(K, []), false);
assert.strictEqual(NK.taken(null, [row('p96_exhaust', CANCEL, 1000, 3000)]), false);
assert.strictEqual(NK.taken(K, [row('p96_lights', K, 1000, 3000)]), false, 'its own row');
assert.strictEqual(NK.taken(K, [row('p96_exhaust', K, 1000, 3000)]), true);
assert.strictEqual(NK.taken(CANCEL, [row('p96_exhaust', CANCEL, 1000, 3000)]), true, 'Exhaust has Cancel');
assert.strictEqual(NK.taken(CANCEL, [row('p96_datalog', CANCEL, 4000)]), false, 'Datalog\'s 4 s is another hold');
assert.deepStrictEqual(NK.use(null), []);
assert.strictEqual(NK.use(K)[0].to, 3000);

// the rows
const get = (k, key) => NK.rows(P.APP_ROWS, k).filter((r) => r.key === key)[0];
assert.strictEqual(get({ key: null, list: null }, 'nightKey').options[0][1], 'None');
assert.strictEqual(get({ key: K, list: true }, 'nightKey').options[0][1], 'Wheel key 8');
assert.strictEqual(get({ key: K, list: true, taken: true }, 'nightKey').hint, NK.TAKEN);
assert.strictEqual(get({ key: null, list: false }, 'nightHold').hint, NK.NO_LIST);
assert.strictEqual(NK.rows(P.APP_ROWS, undefined), P.APP_ROWS);
console.log('p96_lights_nightkey: all passed');
