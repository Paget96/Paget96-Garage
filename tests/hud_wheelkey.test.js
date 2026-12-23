// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// The HUD from a wheel key (apps/p96_hud/hudkey.js): off and without a key nothing is read; a held key switches the HUD
// once; a key another app answers to does nothing here; the picked key is kept. Plain node: node tests/hud_wheelkey.test.js
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const HK = require('../apps/p96_hud/hudkey'), WK = require('../lib/wheelkey'), P = require('../apps/p96_hud/pages'), FL = require('../apps/p96_hud/flapmark');
const { Canvas } = require('../kit/runtime/canvas');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hudkey-')), table = { tmp: dir }, file = path.join(dir, 'wheelkey.json');
const KEY = { at: 7, down: [1], rest: 0 }, quiet = { info() {}, warn() {} };

(async () => {
    let t = 0, bytes = new Array(9).fill(0), reads = 0, action = 'off', speed = 0, ignition = 10;
    const ran = [];
    const make = () => new HK.HudKey({ log: quiet, file, fs, table, now: () => t, action: () => action, demo: () => false, live: () => true, run: (a) => ran.push(a),
        car: () => ({ speed, cond: ignition, awake: true }), read: () => { reads++; return Promise.resolve([0x62, 0xE4, 0xB4].concat(bytes)); } });
    let k = make();
    const run = async (ms, down, at) => { for (let q = 0; q < ms; q += 250) { t += 250; bytes = bytes.map((x, i) => (down && i === (at || 7) ? 1 : 0)); await k.tick(); } };
    const hold = async (ms) => { await run(1000, false); await run(ms, true); await run(750, false); };

    await run(3000, false); assert.strictEqual(reads, 0, 'off: not read');
    action = 'onoff';
    await run(3000, true); assert.strictEqual(reads, 0, 'no key picked: not read');
    console.log('ok   off, or no key picked: nothing is read');

    k.open('try'); assert.strictEqual(k.page.mode, 'pick', 'without a key the window picks one');
    await run(1000, false); await run(2000, true); await run(500, false);
    assert.strictEqual(k.page.view().ok, true); k.page.keep(); k.page.close();
    assert.deepStrictEqual(k.key, KEY); assert.deepStrictEqual(ran, [], 'picking switches nothing');
    k.tell(); assert.strictEqual(WK.uses(table).filter((u) => u.app === 'p96_hud').length, 1, 'the others see it');
    k = make(); assert.deepStrictEqual(k.key, KEY, 'kept over a restart');
    console.log('ok   the driver picks the key, it is kept and told to the others');

    await hold(2000); assert.deepStrictEqual(ran, ['onoff']);
    await hold(500); assert.strictEqual(ran.length, 1, 'a tap is not ours');
    speed = 90; await hold(2000); assert.strictEqual(ran.length, 2, 'driving too'); ran.pop();
    speed = null; await hold(2000); assert.strictEqual(ran.length, 2, 'and with the speed not known'); ran.pop(); speed = 0;
    await hold(5000); assert.strictEqual(ran.length, 2, 'a long hold: once'); ran.pop();
    ignition = 5; await hold(2000); assert.strictEqual(ran.length, 1, 'the ignition off: nothing'); const r0 = reads; await run(3000, true); assert.strictEqual(reads, r0, 'nor read'); ignition = 10;
    console.log('ok   one hold, parked or driving, however long: once; a tap, the ignition off: nothing');

    WK.publish('p96_exhaust', 'Exhaust', [{ key: KEY, from: WK.HOLD_MS, to: WK.LONG_MS }], table);
    k.tell(); assert.strictEqual(k.clash, 'Exhaust');
    await hold(2000); assert.strictEqual(ran.length, 1, 'one key, one job');
    assert.strictEqual(WK.uses(table).filter((u) => u.app === 'p96_hud').length, 0, 'and no longer claimed');
    WK.publish('p96_exhaust', 'Exhaust', [], table); k.tell();
    await hold(2000); assert.strictEqual(ran.length, 2, 'free again');
    console.log('ok   a key another app took does nothing here');

    assert.ok(k.lines().length > 2 && /HUD by a held key: on/.test(k.lines()[0]), 'in the report');
    const on = { hudOn: 'on', hudLayout: 'drive' }, n = HK.next;
    assert.deepStrictEqual([n('onoff', { hudOn: 'off' }).value, n('onoff', on).value, n('onoff', { hudOn: 'test' }).value], ['on', 'off', 'off']);
    let l = 'drive'; const seen = []; for (let i = 0; i < 10; i++) { l = n('layout', { hudOn: 'on', hudLayout: l }).value; seen.push(l); }
    assert.deepStrictEqual(seen, ['track', 'turn', 'minimal', 'target', 'wings', 'tape', 'arc', 'horizon', 'frame', 'drive']);
    assert.strictEqual(n('layout', { hudOn: 'off', hudLayout: 'drive' }).key, undefined, 'HUD off: the layout stays');
    assert.strictEqual(n('off', on), null);
    const vals = n('values', { values: true, set: 'Track' }), none = n('values', { values: false, set: 'Track' });
    assert.ok(vals.values && !vals.key && vals.words.title === 'Track', 'the next set named');
    assert.ok(!none.values && none.words.bad, 'the cluster shows no values: said, nothing changed');
    ['hudKey', 'openAction'].forEach((x) => { const r = P.APP_ROWS.filter((q) => q.key === x)[0]; assert.ok(r.default === 'off' || r.default === 'none', x + ' off at the start'); });
    // every sign inside the cluster's card, in English and Russian
    const i18n = require('../kit/runtime/i18n'), signs = [n('onoff', { hudOn: 'off' }), n('onoff', on), n('layout', { hudOn: 'off' }), none].concat(require('../apps/p96_hud/valuesets').FIRST.map((q) => n('values', { values: true, set: q.name })));
    HK.ORDER.forEach((x) => [{}, { route: true }, { modeHas: true }].forEach((o) => signs.push(n('layout', Object.assign({ hudOn: 'on', hudLayout: x }, o)))));
    ['en', 'ru'].forEach((lng) => { i18n.setLanguage(lng); const cv = new Canvas(FL.CARD.w, FL.CARD.h);
        signs.forEach((s) => [[s.words.title, 28, 'bold'], [s.words.sub, 24]].forEach((q) => {
            const said = i18n.lit(q[0]), w = cv.textWidth(said, q[1], { font: q[2], literal: true });
            assert.ok(lng === 'en' || said !== q[0], 'no Russian: ' + q[0]);
            assert.ok(22 + w <= FL.CARD.w - 8, lng + ' "' + said + '" is ' + Math.round(w) + ' wide');
        }));
    });
    console.log('ok   HUD on and off, the layouts in turn, off at the start, the signs fit');
})().catch((e) => { console.error(e); process.exit(1); });
