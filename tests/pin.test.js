// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// The optional PIN in front of what changes the car (lib/pin.js), and which of Lights' controls it covers.
const test = require('node:test');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Pin, fileLock, WAIT_MS, FORGOT_MS } = require('../lib/pin');

function make(saved) {
    const m = { t: 1000, saved: saved || null, runs: [] };
    m.lock = () => new Pin({ load: () => m.saved, save: (j) => { m.saved = JSON.parse(JSON.stringify(j)); }, now: () => m.t });
    m.l = m.lock();
    m.type = (p) => { p.split('').forEach((k) => m.l.key(k)); m.l.ok(); };
    m.on = () => { m.l.set('on'); m.type('1234'); m.type('1234'); };
    return m;
}

test('off by default: everything runs at once', () => {
    const m = make(), act = m.l.guard({ colour: (c) => m.runs.push(c) }, []);
    act.colour(1);
    assert.deepStrictEqual(m.runs, [1]); assert.strictEqual(m.l.pad, null);
});
test('a new PIN is typed twice, kept as a hash, and holds after a restart', () => {
    const m = make();
    m.l.set('on'); m.type('12'); assert.strictEqual(m.l.pad.msg, 'Four digits');
    m.type('34'); assert.strictEqual(m.l.pad.mode, 'again');
    m.type('9999'); assert.strictEqual(m.l.pad.msg, 'The two differed'); assert.strictEqual(m.l.on, false);
    m.type('1234'); m.type('1234');
    assert.strictEqual(m.l.on, true); assert.strictEqual(m.l.locked, false, 'whoever chose it is in');
    assert.ok(JSON.stringify(m.saved).indexOf('1234') < 0);
    m.l = m.lock();
    assert.strictEqual(m.l.locked, true);
});
test('locked: a change waits for the PIN and is then done once; what is free is not asked; leaving locks again', () => {
    const m = make(); m.on(); m.l.hidden();
    const act = m.l.guard({ colour: (c) => m.runs.push(c), stop: () => m.runs.push('stop') }, ['stop']);
    act.stop(); act.colour('red');
    assert.deepStrictEqual(m.runs, ['stop']);
    m.type('0000'); assert.strictEqual(m.l.pad.msg, 'Wrong PIN'); assert.deepStrictEqual(m.runs, ['stop']);
    m.type('1234'); assert.deepStrictEqual(m.runs, ['stop', 'red']);
    act.colour('blue'); assert.deepStrictEqual(m.runs, ['stop', 'red', 'blue']);
    m.l.hidden(); act.colour('green'); m.l.cancel(); m.l.hidden();
    assert.strictEqual(m.runs.length, 3, 'cancelled: not done');
    m.l.ask('open'); m.type('1234'); assert.strictEqual(m.runs.length, 3, 'and not later either');
});
test('5 wrong tries wait a minute, over a restart too', () => {
    const m = make(); m.on(); m.l.hidden(); m.l.ask('open');
    for (let i = 0; i < 5; i++) m.type('0000');
    assert.strictEqual(m.l.waitS(), 60);
    m.type('1234'); assert.strictEqual(m.l.locked, true, 'not even the right one');
    m.t += 30000; m.l = m.lock(); assert.strictEqual(m.l.waitS(), 60);
    m.l.ask('open'); m.t += WAIT_MS; m.type('1234'); assert.strictEqual(m.l.locked, false);
});
test('turning it off needs the PIN; a forgotten one is dropped after 30 minutes, not when the PIN came back', () => {
    const m = make(); m.on();
    m.l.set('off'); m.type('0000'); assert.strictEqual(m.l.on, true);
    m.type('1234'); assert.strictEqual(m.l.on, false); assert.deepStrictEqual(m.saved, {});
    m.on(); m.l.hidden(); m.l.ask('open'); m.l.forgot(); assert.strictEqual(m.l.forgotMin(), 30);
    m.type('1234'); m.t += FORGOT_MS + 1; m.l.tick(); assert.strictEqual(m.l.on, true);
    m.l.hidden(); m.l.ask('open'); m.l.forgot(); m.t += FORGOT_MS - 1000; m.l.tick(); assert.strictEqual(m.l.on, true);
    m.t += 1000; m.l.tick(); assert.strictEqual(m.l.on, false); assert.strictEqual(m.l.pad, null);
});
test('a file that is missing or broken is no lock', () => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'p96pin-')), 'pin.json');
    assert.strictEqual(fileLock(f, () => 0).on, false);
    fs.writeFileSync(f, '{"salt":'); assert.strictEqual(fileLock(f, () => 0).on, false);
    const l = fileLock(f, () => 0); l.set('on'); ['1', '2', '3', '4'].forEach((k) => l.key(k)); l.ok(); ['1', '2', '3', '4'].forEach((k) => l.key(k)); l.ok();
    assert.strictEqual(fileLock(f, () => 0).locked, true);
});
