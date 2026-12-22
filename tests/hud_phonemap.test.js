// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** Is there a phone's map for our cluster picture (apps/p96_hud/phonemap.js, T784): node tests/hud_phonemap.test.js */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { PhoneMap, read, EVERY_MS, STALE_MS } = require('../apps/p96_hud/phonemap');

const st = (o) => JSON.stringify(Object.assign({ ev: 'status', state: 'showing', reason: '', cluster: 1, hud: 0 }, o));
const NO = { live: false, inside: false };
assert.deepStrictEqual(read(st({})), { live: true, inside: false });
assert.deepStrictEqual(read(st({ hosted: 1 })), { live: true, inside: true });
assert.deepStrictEqual(read(st({ state: 'starting', reason: 'another app holds the slot' })), { live: true, inside: false }, 'behind our own picture');
assert.deepStrictEqual(read(st({ state: 'starting', reason: 'waiting for the cluster renderer' })), NO);
[{ state: 'idle' }, { state: 'error' }, { state: 'frozen', hosted: 1 }, { cluster: 0 }, { bmw_route: 1 }].forEach((o) => assert.deepStrictEqual(read(st(o)), NO, JSON.stringify(o)));
['', 'x', 'null', '[]', '{'].forEach((s) => assert.deepStrictEqual(read(s), NO));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phonemap-')), S = path.join(dir, 'status.json'), B = path.join(dir, 'probe.txt');
    const m = new PhoneMap(dir);
    m.look(0); await sleep(40); assert.deepStrictEqual(m.state(0), NO, 'Maps on cluster is not there');
    fs.writeFileSync(S, st({ hosted: 1 }) + '\n'); fs.writeFileSync(B, '1');
    m.look(EVERY_MS - 1); await sleep(40); assert.deepStrictEqual(m.state(EVERY_MS), NO, 'not read before its time');
    m.look(EVERY_MS); await sleep(40); assert.deepStrictEqual(m.state(EVERY_MS), { live: true, inside: true });
    m.look(EVERY_MS + STALE_MS); await sleep(40);
    assert.deepStrictEqual(m.state(EVERY_MS + STALE_MS + 1), NO, 'a stopped service leaves its last line: no map');
    fs.utimesSync(B, 5, 5); m.look(40000); await sleep(40); assert.strictEqual(m.state(40000).inside, true, 'it writes again');
    m.look(41000); m.close(); await sleep(40); assert.deepStrictEqual(m.state(41000), NO, 'closed: a late answer is not kept');
    [S, B].forEach((x) => fs.unlinkSync(x)); fs.rmdirSync(dir);
    console.log('ok   hud_phonemap');
})().catch((e) => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
