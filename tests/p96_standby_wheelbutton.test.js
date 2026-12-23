// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// A held wheel key as Standby's button (apps/p96_standby/wheelbutton.js): off until turned on, only on the screen, never a key another app has.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_standby');
const { WheelButton, OTHER } = require(path.join(APP, 'wheelbutton'));
const WK = require('../lib/wheelkey');
const P = require(path.join(APP, 'pages'));
const spec = JSON.parse(fs.readFileSync(path.join(APP, 'app.json'), 'utf8'));
const tests = [], test = (n, f) => tests.push([n, f]);

function make(o) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sbkey-'));
    const s = Object.assign({ action: 'page', shown: true, speed: 0, cond: 7, awake: true, down: null, did: [], reads: 0, saves: 0, t: 1e6, tmp }, o);
    s.b = new WheelButton({ action: () => s.action, shown: () => s.shown, car: () => ({ speed: s.speed, cond: s.cond, awake: s.awake }), live: () => true,
        read: () => { s.reads++; const u = [0x62, 0xE4, 0xB4].concat(new Array(15).fill(0)); if (s.down !== null) u[3 + s.down] = 1; return Promise.resolve(s.none ? [0x7F, 0x22, 0x31] : u); },
        saved: s.saved, save: () => { s.saves++; }, act: (a) => s.did.push(a), log: { info() {}, warn() {} }, now: () => s.t, table: { tmp } });
    s.run = async (ms) => { for (let k = 0; k < ms / 250; k++) { s.t += 250; await s.b.tick(); } };
    s.press = async (at, ms) => { s.down = null; await s.run(1500); s.down = at; await s.run(ms); s.down = null; await s.run(1000); };
    return s;
}

test('held for 2 s it does what is set, a long one does it once, a short press nothing', async () => {
    const s = make();
    await s.press(5, 2000); assert.deepStrictEqual(s.did, ['page']);
    await s.press(5, 500); assert.strictEqual(s.did.length, 1);
    await s.press(5, 5000); assert.strictEqual(s.did.length, 2); s.did.pop();
    s.action = 'heat'; await s.press(5, 2000); assert.deepStrictEqual(s.did, ['page', 'heat']);
});
test('no read at all: Off, hidden, driving, ignition off, a car gone quiet', async () => {
    for (const o of [{ action: 'off' }, { action: undefined }, { shown: false }, { speed: 30 }, { speed: null }, { cond: 5 }, { awake: false }]) {
        const s = make(o); await s.press(5, 2000);
        assert.strictEqual(s.reads, 0, JSON.stringify(o)); assert.strictEqual(s.did.length, 0);
    }
});
test('a key another app answers to is left to it, and given back once that app lets go', async () => {
    const s = make();
    WK.publish('p96_exhaust', 'Exhaust', [{ key: WK.CANCEL, from: 1000, to: 3000 }], { tmp: s.tmp });
    await s.press(5, 2000);
    assert.strictEqual(s.did.length, 0); assert.strictEqual(s.reads, 0); assert.strictEqual(s.b.taken, 'Exhaust');
    assert.deepStrictEqual(WK.uses({ tmp: s.tmp }).map((u) => u.app), ['p96_exhaust'], 'Standby claims nothing');
    s.b.turnedOn(); assert.strictEqual(s.b.page.mode, 'pick', 'turning it on asks for another key'); s.b.page.close();
    WK.publish('p96_exhaust', 'Exhaust', [], { tmp: s.tmp });
    await s.press(5, 2000); assert.deepStrictEqual(s.did, ['page']);
    assert.deepStrictEqual(WK.uses({ tmp: s.tmp }).map((u) => [u.app, u.title]), [['p96_standby', 'Standby']]);
    s.action = 'off'; await s.run(1500); assert.strictEqual(WK.uses({ tmp: s.tmp }).length, 0);
});
test('a key picked: held, seen, OK; kept in the file, and it works', async () => {
    const s = make({ action: 'page' });
    s.b.page.open('pick'); await s.press(8, 2000);
    assert.strictEqual(s.did.length, 0, 'no action while a key is picked');
    assert.strictEqual(s.b.page.view().ok, true);
    s.b.page.keep(); s.b.page.close();
    assert.strictEqual(s.saves, 1); assert.deepStrictEqual(s.b.toJSON(), { at: 8, down: [1], rest: 0 }); assert.strictEqual(s.b.name(), 'Wheel key 9');
    await s.press(5, 2000); assert.strictEqual(s.did.length, 0);
    await s.press(8, 2000); assert.deepStrictEqual(s.did, ['page']);
    assert.strictEqual(make({ saved: s.b.toJSON() }).b.name(), 'Wheel key 9');
    assert.strictEqual(make({ saved: { at: 'x' } }).b.toJSON(), undefined, 'a broken save is Cancel');
});
test('a car without the list: said once, not asked again', async () => {
    const s = make({ none: true }); await s.press(5, 2000);
    assert.strictEqual(s.b.listed, false); assert.strictEqual(s.reads, WK.REFUSALS);
    s.b.page.open('try'); assert.strictEqual(s.b.page.view().text, OTHER);
});
test('Settings: off by default, the heating only on a car that has it, the reason when it cannot work', () => {
    assert.strictEqual(P.DEFAULTS.heldKey, 'off');
    assert.strictEqual(spec.settings.filter((x) => x.key === 'heldKey')[0].default, 'off');
    const row = (st, k) => P.rowsFor(st).filter((r) => r.key === (k || 'heldKey'))[0];
    assert.deepStrictEqual(row({}).options.map((o) => o[0]), ['off', 'page']);
    assert.deepStrictEqual(row({ hasWheel: true }).options.map((o) => o[0]), ['off', 'page', 'heat']);
    assert.ok(/does not list/.test(row({ keyListed: false }).hint)); assert.ok(/Another app/.test(row({ keyTaken: 'Exhaust' }).hint));
    assert.strictEqual(row({ keyName: 'Wheel key 9' }, 'theKey').options[0][1], 'Wheel key 9');
});

(async () => {
    let bad = 0;
    for (const t of tests) { try { await t[1](); console.log('ok   ' + t[0]); } catch (e) { bad++; console.log('FAIL ' + t[0] + '\n' + e.stack); } }
    console.log(bad ? bad + ' failed' : tests.length + ' tests ok'); process.exit(bad ? 1 : 0);
})();
