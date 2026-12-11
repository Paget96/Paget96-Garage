// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';

// Datalog's xDrive page (xdview.js, owner 2026-12-10): only a car whose transfer case answers gets the page, a yes is
// kept across starts and never taken back by a missed read, nothing is read while the page is hidden, and it only reads.
//   node tests/xdview.test.js

const assert = require('assert');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_datalog');
const XV = require(path.join(APP, 'xdview'));
const { check } = require(path.join(__dirname, '..', 'kit', 'runtime', 'readonly-diag'));

let failed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const ID = (hex) => [0x62, 0xF1, 0x50, 0x00].concat(hex.match(/../g).map((h) => parseInt(h, 16)));

/** A fake car: o: { vtg: '0F2A10' | null (no answer), dsc, lmv (1), record } */
function rig(o) {
    o = o || {};
    let t = 1000;
    const asked = [], saved = { v: o.record || null };
    const link = {
        available: true,
        read: (target, did) => {
            check(target, 0x22, [did >> 8, did & 0xFF], false);   // the kit's read-only rule: a 22 read, nothing else
            asked.push(target.toString(16) + ':' + did.toString(16));
            if (target === XV.VTG) return Promise.resolve(o.vtg ? ID(o.vtg) : null);
            if (did === 0xF150) return Promise.resolve(o.dsc ? ID(o.dsc) : null);
            return Promise.resolve([0x62, 0xDB, 0xE1, o.lmv === undefined ? 1 : o.lmv]);
        },
    };
    const x = new XV.XDriveView({ link: () => Promise.resolve(link), now: () => t, start: t,
        record: { get: () => saved.v, set: (r) => { saved.v = r; } } });
    return { x, asked, saved, at: (ms) => { t = ms; }, now: () => t };
}

test('nothing is asked before the first check is due', async () => {
    const r = rig({ vtg: '0F2A10' });
    await r.x.detect();
    assert.strictEqual(r.asked.length, 0);
    assert.strictEqual(r.x.view().has, null);
});

test('a transfer case that answers is xDrive, and the yes is kept', async () => {
    const r = rig({ vtg: '0F2A10' });
    r.at(1000 + XV.FIRST_MS);
    await r.x.detect();
    assert.strictEqual(r.x.view().has, true);
    assert.strictEqual(r.x.view().vtg, '0F2A10');
    assert.deepStrictEqual(r.saved.v, { has: true, vtg: '0F2A10' });
    await r.x.detect();
    assert.strictEqual(r.asked.length, 1, 'settled: not asked again this start');
});

test('a rear wheel drive car: three checks without an answer, a minute apart, hide the page', async () => {
    const r = rig({ vtg: null });
    let t = 1000 + XV.FIRST_MS;
    for (let i = 0; i < XV.NO_ANSWERS; i++) { r.at(t); await r.x.detect(); t += XV.AGAIN_MS; }
    assert.strictEqual(r.x.view().has, false);
    assert.strictEqual(r.asked.length, XV.NO_ANSWERS);
    assert.strictEqual(r.saved.v, null, 'a no is never kept');
});

test('a car that answered once keeps the page when a later start misses the read', async () => {
    const r = rig({ vtg: null, record: { has: true, vtg: '0F2A10' } });
    assert.strictEqual(r.x.view().has, true, 'shown at once from the record');
    let t = 1000 + XV.FIRST_MS;
    for (let i = 0; i < XV.NO_ANSWERS; i++) { r.at(t); await r.x.detect(); t += XV.AGAIN_MS; }
    assert.strictEqual(r.x.view().has, true);
});

test('the DSC is read only while the page is shown', async () => {
    const r = rig({ vtg: '0F2A10', dsc: '0F2850', lmv: 0, record: { has: true, vtg: '0F2A10' } });
    await r.x.poll(false);
    assert.strictEqual(r.asked.length, 0);
    await r.x.poll(true);
    assert.deepStrictEqual(r.asked, ['29:f150', '29:dbe1']);
    assert.strictEqual(r.x.view().state, 'off');
    assert.strictEqual(r.x.view().dsc, '0F2850');
    r.at(r.now() + XV.POLL_MS * 4);
    assert.strictEqual(r.x.view().state, null, 'an old state is no state');
});

test('no DSC read on a car without xDrive', async () => {
    const r = rig({ vtg: null });
    await r.x.poll(true);
    assert.strictEqual(r.asked.length, 0);
});

test('axles: front minus rear only while driving with all four wheels', () => {
    assert.strictEqual(XV.axles({ FL: 50, FR: 50, RL: 50, RR: 50 }, 5), null);
    assert.strictEqual(XV.axles({ FL: 50, FR: 50, RL: 50 }, 50), null);
    const a = XV.axles({ FL: 52, FR: 54, RL: 50, RR: 50 }, 50);
    assert.strictEqual(a.front, 53);
    assert.strictEqual(a.diff, 3);
});

test('rearShare: the car\'s own split only when its qualifier says valid, in % or 0.01 % steps', () => {
    assert.strictEqual(XV.rearShare(60, 2), 60);
    assert.strictEqual(XV.rearShare(100, 10), 100);
    assert.strictEqual(XV.rearShare(6200, 'SIGNALWERT_IST_GUELTIG'), 62);
    assert.strictEqual(XV.rearShare(7000, 'SIGNALWERT_IST_GUELTIG__REKALIBRIERUNGSBEDARF'), 70);
    // not valid, no value, out of range, not a whole number
    assert.strictEqual(XV.rearShare(60, 0), null);
    assert.strictEqual(XV.rearShare(60, 'SIGNALWERT_UNGUELTIG'), null);
    assert.strictEqual(XV.rearShare(60, undefined), null);
    assert.strictEqual(XV.rearShare(0, 2), null);
    assert.strictEqual(XV.rearShare(65535, 2), null);
    assert.strictEqual(XV.rearShare(10001, 2), null);
    assert.strictEqual(XV.rearShare(60.5, 2), null);
    assert.strictEqual(XV.rearShare(undefined, 2), null);
});

(async () => {
    for (const [name, fn] of tests) {
        try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack || e)); }
    }
    console.log(failed ? failed + ' failed' : tests.length + ' tests, 0 failed');
    process.exit(failed ? 1 : 0);
})();
