// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health's Recorder (T789): the changes of the last 10 minutes, kept with the 2 minutes after on a tap or when the
 * cluster's clock goes to --:--; a car being left is no fault. Plain node: node tests/p96_health_recorder.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_health');
const RC = require(path.join(APP, 'recorder'));
const M = require(path.join(APP, 'model'));

let n = 0, failed = 0;
function t(name, fn) {
    n++;
    try { fn(); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); }
}
const WALL = Date.UTC(2026, 11, 22, 12);
/** A recorder with its own time: go(seconds, what the car says) ticks every 2 s. */
function rig(saved) {
    const r = new RC.Recorder(saved), o = { r: r, now: 1e6, x: { use: true, clock: true, offset: 60, cc: [], engine: true, volts: 14.1, soc: 80, freeMb: 1500, bright: 80, links: { eth1: true } }, saves: 0 };
    o.go = (s, x) => { Object.assign(o.x, x); for (let i = 0; i < s; i += 2) { o.now += 2000; if (r.tick(Object.assign({}, o.x, { now: o.now, wall: WALL + o.now + (o.skew || 0) }))) o.saves++; } return o; };
    o.words = () => r.ring.map((e) => e.w);
    return o;
}

t('a steady car notes nothing but the ignition, and saves nothing', () => {
    const o = rig().go(1200);
    assert.deepStrictEqual(o.r.mark('dim', o.now, WALL).rows, [], 'the ignition is older than 10 minutes by now');
    assert.strictEqual(o.saves, 0);
    assert.deepStrictEqual(rig().go(60).words(), ['Ignition on']);
});
t('the clock at --:-- is kept by itself, with what came before and the 2 minutes after', () => {
    const o = rig().go(60);
    o.go(10, { volts: 11.4 }).go(10, { clock: false });
    assert.strictEqual(o.r.list.length, 1);
    const c = o.r.list[0];
    assert.ok(c.auto && c.open && c.kind === 'clock');
    assert.ok(c.rows.some((x) => x.w === '12 V supply down to 11.4 V' && x.dt < 0));
    assert.strictEqual(RC.says(c)[0].lv, 'bad');
    o.go(20, { clock: true, volts: 13.9 });
    assert.ok(c.rows.some((x) => x.w === 'The cluster\'s clock is back' && x.dt > 0));
    o.go(130).go(4, { cc: [257] });
    assert.ok(!c.open);
    assert.ok(!c.rows.some((x) => /257/.test(x.w)), 'past the 2 minutes it is left alone');
    assert.strictEqual(o.saves, 2, 'saved when kept and when done, no more');
    // gone again soon: the same moment, not a list full of them
    o.go(10, { clock: false });
    assert.strictEqual(o.r.list.length, 1);
});
t('a flicker of the clock is nothing', () => { const o = rig().go(60); o.go(2, { clock: false }).go(10, { clock: true }); assert.strictEqual(o.r.list.length, 0); assert.strictEqual(o.r.ring.length, 1); });
t('leaving the car is no fault: everything goes off with the ignition', () => {
    const o = rig().go(60);
    o.go(60, { use: false, clock: false, links: { eth1: false }, bright: 0, engine: false });
    o.go(60, { use: true, clock: false, bright: 30 });
    assert.strictEqual(o.r.list.length, 0);
    assert.deepStrictEqual(o.words(), ['Ignition on', 'Ignition off', 'Ignition on']);
});
t('a tap: network, memory, screen light, Check Control, a stall and a clock set again', () => {
    const o = rig().go(30);
    o.go(4, { links: { eth1: false }, freeMb: 200, bright: 20, cc: [257] });
    o.now += 30000; o.go(2);
    o.skew = -60000; o.go(2);
    const c = o.r.mark('map', o.now, WALL);
    ['Network eth1 lost', 'Head unit memory low, 200 MB left', 'This screen\'s light from 80 to 20 %', 'Check Control message 257 came on',
        'The head unit stood still for 32 s', 'The head unit\'s clock jumped back by 60 s'].forEach((w) => assert.ok(c.rows.some((x) => x.w === w), w + ' in ' + JSON.stringify(c.rows)));
    assert.ok(RC.says(c).length >= 5);
    assert.ok(/^Recorder: Cluster map gone, 2026-12-22 12:00 UTC$/.test(RC.lines(o.r.list)[0]));
});
t('the dip of an engine start is not called a low supply', () => {
    const o = rig(); o.x.engine = false; o.go(20);
    o.go(4, { engine: true, volts: 10.2 }).go(20, { volts: 14 });
    assert.ok(!o.words().some((w) => /supply/.test(w)), o.words().join());
});
t('nothing known: nothing noted, and it says so', () => {
    const o = rig(); o.x = { use: true }; o.go(60);
    const c = o.r.mark('other', o.now, WALL);
    assert.strictEqual(RC.says(c).length, 1);
    assert.ok(/Nothing the head unit can see/.test(RC.says(c)[0].text));
});
t('bounded, and read back after a restart', () => {
    const o = rig().go(10);
    for (let i = 0; i < 30; i++) { o.go(4, { cc: [i + 1] }); o.r.mark('dim', o.now, WALL + i); }
    assert.strictEqual(o.r.list.length, RC.KEEP);
    assert.ok(o.r.list.every((c) => c.rows.length <= 80));
    assert.strictEqual(o.r.list.filter((c) => c.open).length, 1);
    const b = new RC.Recorder(JSON.parse(JSON.stringify(o.r.save())));
    assert.strictEqual(b.list.length, RC.KEEP);
    assert.ok(!b.list[0].open);
    assert.deepStrictEqual(new RC.Recorder({ list: [null, {}, 5] }).list, []);
});
t('rows to draw: the nearest to the moment, the moment always among them', () => {
    const c = { kind: 'dim', rows: [] };
    for (let i = -20; i <= 20; i++) c.rows.push({ dt: i, w: 'x', lv: 'dim' });
    for (let k = 3; k < 14; k++) { const r = RC.rowsFor(c, k); assert.strictEqual(r.length, k); assert.strictEqual(r.filter((x) => x.moment).length, 1); }
    assert.strictEqual(RC.clock(-95), '-1:35'); assert.strictEqual(RC.clock(8), '+0:08');
});
t('the kernel\'s files: light and wired links only, none where they are missing', () => {
    const files = { '/sys/class/backlight/lcd/max_brightness': '200\n', '/sys/class/backlight/lcd/brightness': '50\n', '/sys/class/net/eth1/operstate': 'up\n', '/sys/class/net/wlan0/operstate': 'down\n' };
    const fake = { readdirSync: (d) => (/backlight/.test(d) ? ['lcd'] : ['lo', 'eth1', 'wlan0', 'eth9']), readFileSync: (p) => { if (!files[p]) throw new Error('ENOENT'); return files[p]; } };
    assert.deepStrictEqual(RC.system(fake), { bright: 25, links: { eth1: true } });
    assert.deepStrictEqual(RC.system({ readdirSync: () => { throw new Error('no'); }, readFileSync: () => '' }), { bright: null, links: null });
    assert.deepStrictEqual([1, 0, 15, undefined].map((v) => RC.clockShown({ statusDisplayClockTimeDate: v })), [true, false, null, null]);
});
t('nothing asked of the car, no new signal, the page always there', () => {
    assert.ok(!/require\(|link\.|reader\./.test(fs.readFileSync(path.join(APP, 'recorder.js'), 'utf8')));
    const main = fs.readFileSync(path.join(APP, 'main.js'), 'utf8'), block = main.slice(main.indexOf('const recorder = '), main.indexOf('---------- Diagnose (T5'));
    assert.ok(block.length > 500 && !/getLink|reader\.read|link\.read/.test(block));
    assert.ok(M.pagesFor({}, {}).indexOf(M.RECORDER_PAGE) >= 0);
    assert.strictEqual(require(path.join(APP, 'view')).TABS[M.RECORDER_PAGE], 'Recorder');
});

t('a held wheel key keeps the moment (T806): off at first, a read only, the same mark as Something else', () => {
    const row = require(path.join(APP, 'view')).APP_ROWS.find((r) => r.key === 'keepKey'), main = fs.readFileSync(path.join(APP, 'main.js'), 'utf8');
    assert.strictEqual(row.default, 'off');
    const block = main.slice(main.indexOf('keep the last 10 minutes by a held wheel key'), main.indexOf('WK.TICK_MS'));
    assert.ok(/recorder\.mark\('other'/.test(block) && RC.KINDS.some((k) => k[0] === 'other' || k.key === 'other' || k === 'other'));
    assert.deepStrictEqual(block.match(/link\.\w+\(/g), ['link.readKey(']);
    assert.ok(/!useDemo\(\) && settings\.get\('keepKey'\) === 'on'/.test(block));
});

console.log((n - failed) + ' of ' + n + ' passed');
if (failed) process.exit(1);
