// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** Lights' roof (apps/p96_lights/roof.js): the car's menu moved to the nearest of its twelve colours, the driver's kept. */
const assert = require('assert');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_lights');
const { Roof, UNKNOWN, NONE_NEAR, START_MS, TAKE_MS, HOLD_MS, TRIES } = require(path.join(APP, 'roof'));
const { Slots } = require(path.join(APP, 'slots'));
const AMB = require(path.join(__dirname, '..', 'lib', 'ambient'));
const LIN = require(path.join(APP, 'lin'));
const { Lights } = require(path.join(APP, 'lights'));
const tests = [], test = (n, f) => tests.push([n, f]);
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };
const RED = [255, 0, 0], GREEN = [0, 255, 0], BLUE = [0, 0, 255];
// the twelve colours of a pretend car: 1 red, 2 orange, ... round the wheel, 12 white
const wheel = (n) => { if (n === 12) return [255, 250, 245]; const h = (n - 1) * 30 / 60, x = Math.round(255 * (1 - Math.abs(h % 2 - 1))); return [[255, x, 0], [x, 255, 0], [0, 255, x], [0, x, 255], [x, 0, 255], [255, 0, x]][Math.floor(h) % 6]; };

/** A car whose menu moves when set (deaf: it does not), time by hand. */
function rig(o) {
    o = o || {};
    const c = { t: 100000, on: o.start || 4, sent: [], kept: undefined, before: null, heard: [], deaf: false };
    let roof = null;
    const log = { info() {}, warn() {} };
    const slots = new Slots({ log, before: o.before, now: () => c.t, keep: (n) => { c.before = n; }, may: () => null,
        set: (r) => { const n = Number(/\d+/.exec(r.controlMenuAmbientePanoramicRoofInteriorLighting)[0]); c.sent.push(n); if (!c.deaf) { c.on = n; c.say(n); } return Promise.resolve(); } });
    c.say = (n) => { c.on = n; const was = slots.slot; slots.heard(n); if (slots.slot !== was) c.heard.push(roof.heard(slots.slot)); };
    roof = new Roof({ slots, log, saved: o.saved, keep: (s) => { c.kept = JSON.parse(JSON.stringify(s)); }, hueOf: AMB.hueOf, white: AMB.WHITE, now: () => c.t, sleep: async (ms) => { c.t += ms; await flush(); } });
    c.slots = slots; c.roof = roof;
    c.run = async (rgb, ms, may) => { for (const end = c.t + ms; c.t < end;) { roof.tick(rgb, may !== false); await flush(); c.t += 500; } };
    if (o.start !== 0) c.say(c.on);
    return c;
}
const known = {}; for (let n = 1; n <= 12; n++) known[n] = wheel(n);

test('off by default: nothing is sent', async () => {
    const c = rig({ saved: { by: 'floor', known } });
    await c.run(RED, 5000);
    assert.deepStrictEqual(c.sent, []);
});
test('on: the nearest colour once it holds, the driver\'s kept, and put on again when ours are off', async () => {
    const c = rig({ saved: { by: 'floor', on: true, known } });
    c.roof.tick(RED, true); await flush(); assert.deepStrictEqual(c.sent, [], 'not before it holds');
    await c.run(RED, HOLD_MS + 1000);
    assert.deepStrictEqual(c.sent, [1]); assert.strictEqual(c.before, 4);
    assert.deepStrictEqual(c.heard, [false, true], 'our own move is known as ours');
    await c.run([0, 0, 250], 4000);
    assert.deepStrictEqual(c.sent, [1, 9]);
    await c.run(null, 4000);
    assert.deepStrictEqual(c.sent, [1, 9, 4]); assert.strictEqual(c.slots.before, null);
    assert.strictEqual(c.kept.moved, false);
    await c.run(null, 20000); assert.strictEqual(c.sent.length, 3, 'once');
});
test('switched off: the driver\'s colour again; white goes to the white one', async () => {
    const c = rig({ saved: { by: 'floor', on: true, known } });
    await c.run([255, 252, 250], 3000); assert.deepStrictEqual(c.sent, [12]);
    c.roof.turn(false); await c.run([255, 252, 250], 3000);
    assert.deepStrictEqual(c.sent, [12, 4]);
});
test('nothing while it may not (left, demo, BMW colours only)', async () => {
    const c = rig({ saved: { by: 'floor', on: true, known } });
    await c.run(RED, 9000, false); assert.deepStrictEqual(c.sent, []);
});
test('no colour known near: nothing sent', async () => {
    const c = rig({ saved: { by: 'floor', on: true, known: { 1: RED } } });
    await c.run(BLUE, 5000); assert.deepStrictEqual(c.sent, []);
});
test('on with nothing known: nothing sent, and it says why; one number by hand and it follows', async () => {
    const c = rig({ saved: { by: 'floor', on: true } });
    assert.strictEqual(c.roof.bare(), true);
    await c.run(BLUE, 5000); assert.deepStrictEqual(c.sent, []); assert.strictEqual(c.roof.note, UNKNOWN);
    assert.strictEqual(c.roof.pick(9), null); await c.run(BLUE, 3000);
    assert.strictEqual(c.roof.bare(), false); assert.strictEqual(c.roof.note, null); assert.deepStrictEqual(c.sent, [9]);
    await c.run(RED, 3000); assert.strictEqual(c.roof.note, NONE_NEAR); assert.deepStrictEqual(c.sent, [9]);
});
test('a menu read to the end but with few colours: the nearest of them, however far', async () => {
    const few = { 1: RED, 2: GREEN, 3: [255, 250, 245] }, cyan = [0, 120, 255];
    const part = rig({ saved: { by: 'floor', on: true, known: few } }); await part.run(BLUE, 5000); assert.deepStrictEqual(part.sent, []);
    const all = rig({ saved: { by: 'floor', on: true, known: few, full: true } }); await all.run(cyan, 5000); assert.strictEqual(all.sent.length, 1); assert.strictEqual(all.roof.note, null);
});
test('the car names its place again just after a start (the driver\'s profile): no choice of the driver\'s, the roof follows', async () => {
    const c = rig({ start: 1, before: 4, saved: { by: 'floor', on: true, moved: true, known } });
    c.t += 8000; c.say(6); await c.run(BLUE, 4000);
    assert.strictEqual(c.roof.waits, false); assert.strictEqual(c.slots.before, 6); assert.deepStrictEqual(c.sent, [9]);
});
test('the driver chooses in BMW\'s menu: it stays, and is the one to go back to; the next colour follows again', async () => {
    const c = rig({ saved: { by: 'floor', on: true, known } });
    await c.run(RED, 3000); c.t += START_MS; c.say(7);
    await c.run(RED, 10000); assert.deepStrictEqual(c.sent, [1]); assert.strictEqual(c.slots.before, 7);
    await c.run(GREEN, 4000); assert.deepStrictEqual(c.sent, [1, 5]);
    await c.run(null, 4000); assert.deepStrictEqual(c.sent, [1, 5, 7]);
});
test('the car moves its menu with a new drive mode: ours goes on again', async () => {
    const c = rig({ saved: { by: 'floor', on: true, known } });
    await c.run(RED, 3000); c.t += 20000; c.roof.again(); c.say(6);
    await c.run(RED, 3000); assert.deepStrictEqual(c.sent, [1, 1]); assert.strictEqual(c.slots.before, 6);
});
test('after a restart the first word of the car is no choice: the driver\'s colour kept from before stays', async () => {
    const c = rig({ start: 1, before: 4, saved: { by: 'floor', on: true, moved: true, known } });
    assert.strictEqual(c.slots.before, 4);
    await c.run(null, 4000); assert.deepStrictEqual(c.sent, [4]);
});
test('a car that does not take it is asked a few times, then told', async () => {
    const c = rig({ saved: { by: 'floor', on: true, known } }); c.deaf = true;
    await c.run(RED, TAKE_MS * (TRIES + 3));
    assert.strictEqual(c.sent.length, TRIES); assert.ok(/stays on its colour 4/.test(c.roof.note));
});
test('by hand: remembered for that colour, before the learned one; none without a colour of ours', async () => {
    const c = rig({ saved: { by: 'floor', known } });
    await c.run(null, 1000); assert.ok(/put a colour/.test(c.roof.pick(3))); assert.deepStrictEqual(c.sent, []);
    await c.run(RED, 1000); assert.strictEqual(c.roof.pick(2), null); await flush();
    assert.strictEqual(c.roof.on, true);
    await c.run(RED, 5000); assert.deepStrictEqual(c.sent, [2]);
    await c.run(BLUE, 4000); await c.run(RED, 4000);
    assert.deepStrictEqual(c.sent, [2, 9, 2]);
    const again = rig({ saved: c.kept }); assert.deepStrictEqual(again.roof.placeFor(RED), { n: 2, by: 'hand' });
});
const carOf = (c, o) => Object.assign({ ok: () => null, begin: async () => { c.began = true; }, read: async () => ({ lights: [{ loc: AMB.FRONT[0], rgb: wheel(c.on), bright: 60 }] }),
    colourOf: (l) => l[0].rgb, hung: () => { c.hung = true; }, end: async () => { c.ended = true; c.roof.release(); await flush(); } }, o);
test('learned by reads: twelve colours, and the driver\'s back at the end', async () => {
    const c = rig(); await c.roof.learn(carOf(c));
    assert.strictEqual(Object.keys(c.roof.known).length, 12); assert.deepStrictEqual(c.roof.known[9], wheel(9)); assert.strictEqual(c.roof.full, true);
    c.t += 3000; await new Promise((r) => setTimeout(r, 1600)); await flush();
    assert.ok(c.began && c.ended); assert.strictEqual(c.on, 4); assert.strictEqual(c.roof.learning, null);
});
test('learning ends when the car moves, stops, hangs or shows one colour for all', async () => {
    let n = 0; const a = rig(); await a.roof.learn(carOf(a, { ok: () => (n++ > 30 ? 'the car is moving' : null) }));
    assert.strictEqual(a.roof.note, 'the car is moving'); assert.ok(a.ended);
    const b = rig(); await b.roof.learn(carOf(b, { read: async () => ({ hung: true }) }));
    assert.ok(b.hung && b.ended); assert.deepStrictEqual(b.roof.known, {});
    const d = rig(); await d.roof.learn(carOf(d, { read: async () => ({ lights: [{ rgb: RED }] }) }));
    assert.deepStrictEqual(d.roof.known, {}); assert.ok(/one colour for every number/.test(d.roof.note));
    const e = rig({ start: 0 }); await e.roof.learn(carOf(e)); assert.ok(!e.began && /not said/.test(e.roof.note));
});
test('a car that takes no other number: said, and the one colour is not taken for the whole menu', async () => {
    const c = rig(); c.deaf = true; await c.roof.learn(carOf(c));
    assert.ok(/did not take/.test(c.roof.note)); assert.strictEqual(c.roof.full, false);
});
test('a damaged setting is not taken over', () => {
    const r = rig({ saved: { by: 'floor', on: 'yes', known: { 0: RED, 3: 'x', 13: RED, 5: RED }, hand: [{ n: 99, rgb: RED }, null, { n: 2, rgb: RED }] } }).roof;
    assert.strictEqual(r.on, false); assert.deepStrictEqual(Object.keys(r.known), ['5']); assert.strictEqual(r.hand.length, 1);
});

/* ---------- lin.js and lights.js, changed with it ---------- */
const LOCS = [0x15, 0x13, 0x17, 0x05, 0x0c, 0x11];
const reply = (size) => { const out = [0x62].concat(LIN.BUSES[0].read); for (let i = 0; i < 26; i++) out.push.apply(out, [i < 6 ? LOCS[i] : 0xff, 200, 100, 50, 80].concat(Array.from({ length: size - 5 }, () => 0))); return out; };
test('a reply of 10 or of 11 bytes a record gives the same lights', () => {
    [10, 11].forEach((size) => {
        assert.strictEqual(LIN.recordSize(reply(size)), size);
        const l = LIN.parseStatus(0, reply(size));
        assert.deepStrictEqual(l.map((q) => q.loc), LOCS); assert.deepStrictEqual(l[5].rgb, [50, 100, 200]);
    });
});
test('all lights of a bus one colour: one write; one light different: a write a light, the oldest first', () => {
    const mk = (nad, y) => ({ bus: 0, nad, loc: nad, name: 'Light', part: 'upper', x: 0.5, y });
    const l = new Lights({ diag: {}, log: { info() {}, warn() {} }, known: [mk(1, 0.7), mk(2, 0.3), mk(3, 0.1)] });
    l._kick = () => {};
    const c = (rgb) => ({ rgb, bright: 80 });
    l.show({ kind: 'solid', upper: c(RED), lower: c(RED), speed: 2 });
    assert.deepStrictEqual(l._plan(0).map((q) => q.nad), [0]);
    l.overlay('x', (q) => q.nad === 2, () => c(BLUE), true);
    assert.deepStrictEqual(l._plan(0).map((q) => q.nad), [3, 2, 1], 'front to back while none is written');
    l._last.set(l.lights[2], { rgb: RED, bright: 80, at: 50, hold: 60 }); l._last.set(l.lights[1], { rgb: RED, bright: 80, at: 10, hold: 60 });
    assert.deepStrictEqual(l._plan(0).map((q) => q.nad), [1, 2, 3]);
    assert.deepStrictEqual(l._plan(0)[1].want.rgb, BLUE);
    l.stop();
});

(async () => {
    let bad = 0;
    for (const [n, f] of tests) { try { await f(); console.log('ok   ' + n); } catch (e) { bad++; console.log('FAIL ' + n + '\n     ' + (e && e.stack || e)); } }
    process.exit(bad ? 1 : 0);
})();

test('colours read from the dash by an older version: the two-tone four are left out, the roof goes on with the others', () => {
    const known = {}; for (let n = 1; n <= 12; n++) known[n] = n === 8 ? BLUE : n === 9 ? [254, 254, 254] : RED;
    const r = rig({ saved: { on: true, full: true, known } }).roof;
    assert.deepStrictEqual(Object.keys(r.known).map(Number), [1, 2, 3, 5, 7, 8, 10, 12]);
    assert.deepStrictEqual(r.placeFor(BLUE), { n: 8, by: 'learned' });
});
