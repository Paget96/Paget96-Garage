// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * What each unit calls itself (I46, apps/p96_health/idents.js), and the unit names. Plain node, Node 8 compatible:
 *
 *   node tests/p96_health_idents.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_health');
const I = require(path.join(APP, 'idents'));
const M = require(path.join(APP, 'model'));
const T = require(path.join(APP, 'texts'));

let n = 0, failed = 0;
function t(name, fn) { n++; try { fn(); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } }
const rep = (did, d) => [0x62, did >> 8, did & 0xFF].concat(d), txt = (s) => s.split('').map((c) => c.charCodeAt(0));

t('the variant: three bytes, nothing from a refusal, silence, another identifier or an empty one', () => {
    assert.strictEqual(I.variant(rep(0xF150, [0x0F, 0x28, 0x50])), '0F2850');
    [null, [0x7F, 0x22, 0x31], rep(0xF189, [1, 2, 3]), rep(0xF150, [1, 2]), rep(0xF150, [0, 0, 0]), rep(0xF150, [255, 255, 255])].forEach((r) => assert.strictEqual(I.variant(r), null));
});
t('the software: text as it is, raw bytes in hex, a VIN cut to three characters', () => {
    assert.strictEqual(I.software(rep(0xF189, txt('021_040_010').concat([0, 0]))), '021_040_010');
    assert.strictEqual(I.software(rep(0xF189, [0x02, 0x15, 0x0A])), '02150A');
    assert.strictEqual(I.software(rep(0xF189, txt('WBA5R11000FH12345'))), 'WBA...');
    assert.strictEqual(I.software(rep(0xF189, [0, 0])), null);
});
t('asked once per unit, again after 30 days or when the clock went back; a silent unit stays to be asked', () => {
    const now = 1e12, units = [{ addr: 0x12 }, { addr: 0x18 }, { addr: 0x12 }, { addr: 0x29 }];
    const u = I.parse({ [0xF150]: rep(0xF150, [1, 2, 3]), [0xF189]: [0x7F, 0x22, 0x31] }, null, now);
    assert.deepStrictEqual(u, { v: '010203', sw: null, at: now });
    assert.strictEqual(I.parse({ [0xF150]: null, [0xF189]: null }, u, now), null);
    assert.strictEqual(I.parse({ [0xF150]: null, [0xF189]: [0x7F, 0x22, 0x31] }, u, now + 5).v, '010203', 'a miss keeps what was known');
    assert.deepStrictEqual(I.plan({ 0x12: u }, units, now + 1000), [0x18, 0x29]);
    assert.deepStrictEqual(I.plan({ 0x12: u }, units, now + I.AGAIN_MS), [0x12, 0x18, 0x29]);
    assert.deepStrictEqual(I.plan({ 0x12: u }, units, now - 1000), [0x12, 0x18, 0x29]);
});
t('new software (I474): the old version is kept with its day, a first or a missing answer is no change', () => {
    const sw = (s) => ({ [0xF150]: rep(0xF150, [1, 2, 3]), [0xF189]: rep(0xF189, txt(s)) });
    const a = I.parse(sw('021_040'), null, 1e12), b = I.parse(sw('021_050'), a, 1e12 + I.AGAIN_MS);
    assert.ok(!I.changed(null, a) && !('was' in a) && I.changed(a, b));
    assert.deepStrictEqual(b.was, [{ v: '010203', sw: '021_040', at: 1e12 }]);
    const same = I.parse(sw('021_050'), b, 2e12), refused = I.parse({ [0xF189]: [0x7F, 0x22, 0x31] }, b, 2e12);
    assert.ok(!I.changed(b, same) && !I.changed(b, refused) && same.was.length === 1 && refused.was.length === 1);
    assert.ok(!I.changed({ v: null, sw: null, at: 1 }, a), 'a first value');
    let u = a; for (let i = 0; i < 9; i++) u = I.parse(sw('v' + i), u, 1e12 + i);
    assert.strictEqual(u.was.length, I.KEEP); assert.strictEqual(u.was[0].sw, 'v7');
    assert.strictEqual(I.news([0x12], () => 'Engine (DME)', b), 'Engine (DME): new software 021_050');
    assert.strictEqual(I.news([0x12, 0x18], String, b), 'New software in 2 units');
    assert.strictEqual(I.news([], String), '');
    assert.strictEqual(I.lines({ 0x12: b })[1], 'Software 12: 021_040 to 021_050, old one last seen 2001-09-09');
});
t('the report lines: short, every unit once, none without a variant', () => {
    const kept = {};
    for (let a = 0x10; a < 0x30; a++) kept[a] = { v: ('00000' + a.toString(16).toUpperCase()).slice(-6), sw: null, at: 1 };
    kept[0x40] = { v: null, sw: 'x', at: 1 };
    const l = I.lines(kept);
    assert.ok(l.length > 1 && l.every((x) => x.length <= 88) && /^Units: 10 000010, /.test(l[0]));
    assert.strictEqual(l.join(', ').split(', ').length, 32);
    assert.deepStrictEqual(I.lines(undefined), []);
    assert.strictEqual(I.missing({ knock: false, faults: true }), 'This car has no: knock');
    assert.strictEqual(I.missing({}), '');
});
t('main.js asks through the shared reader only, after the scan, and never writes', () => {
    const s = fs.readFileSync(path.join(APP, 'main.js'), 'utf8'), b = s.slice(s.indexOf('async function readIdents'), s.indexOf('function watchZf'));
    assert.ok(/reader\.read\(a, IDS\.DIDS\)/.test(b) && !/link\.|0x2E|0x31/.test(b));
    assert.ok(/=> scan\(\)\).*return readIdents\(\);/.test(s));
});
// on G cars 0x19 is the transfer case and 0x38 the ride height; Health called 0x38 "xDrive" until 1.5.35
t('the units by their right names, counted as units the car drives with', () => {
    assert.strictEqual(M.unitName(0x19), 'xDrive (VTG)');
    assert.strictEqual(M.unitName(0x38), 'Air suspension (EHC)');
    [0x19, 0x38, 0x0F, 0x2B].forEach((a) => assert.strictEqual(M.faultCost({ addr: a, code: '440200', status: 8, mem: 'fault' }).cost, 4, M.unitName(a)));
    Object.keys(M.CAR_SPOTS).forEach((a) => assert.ok(M.UNITS[a], 'a place without a name: ' + a));
});
t('every file of fault words is for a unit Health names', () => {
    fs.readdirSync(path.join(__dirname, '..', 'faults')).filter((f) => /^[0-9A-F]{2}\.json$/.test(f)).forEach((f) => assert.ok(M.UNITS[parseInt(f, 16)], f));
    const w = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'faults', '29.json'), 'utf8'));
    assert.ok(/xDrive/.test(w['480724'][1]), 'the fault an xDrive switched off leaves');
    T.setOnline({ '29': w });
    assert.strictEqual(T.faultShort('480724', false, 0x29), 'xDrive switched off by a request');
    T.setOnline({});
});

console.log((n - failed) + ' of ' + n + ' passed');
if (failed) process.exit(1);
