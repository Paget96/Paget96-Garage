// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Lights: the cabin while driving (apps/p96_lights/driving.js, Company I104, I270): the turn signal's side, day and
 * night, the moment to shift, which lights, and what the colour writer sends for them. Plain node, Node 8 compatible:
 *
 *   node tests/p96_lights_driving.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_lights');
const D = require(path.join(APP, 'driving'));
const P = require(path.join(APP, 'pages'));
const { Lights } = require(path.join(APP, 'lights'));

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const LEFT = { controlIndicateDirection: 1 }, RIGHT = { controlIndicateDirection: 2 }, BOTH = { controlIndicateDirection: 8 }, NONE = { controlIndicateDirection: 0 };

test('every effect is a switch of its own, off by default, and app.json agrees', () => {
    const app = JSON.parse(fs.readFileSync(path.join(APP, 'app.json'), 'utf8'));
    ['turnGlow', 'nightDim', 'shiftFlash'].forEach((k) => {
        assert.strictEqual(P.DEFAULTS[k], 'off', k);
        assert.ok(JSON.stringify(app).indexOf('"' + k + '"') > 0, k + ' in app.json');
    });
});

test('turn signal: a value that goes off and on at every flash is one glow; over GAP_MS after the last off', () => {
    const t = new D.Turn();
    assert.strictEqual(t.side(0), null);
    for (let i = 0; i < 6; i++) { t.feed(LEFT, i * 700); assert.strictEqual(t.side(i * 700), 'left'); t.feed(NONE, i * 700 + 350); assert.strictEqual(t.side(i * 700 + 699), 'left'); }
    const off = 5 * 700 + 350;
    assert.strictEqual(t.side(off + D.GAP_MS - 1), 'left');
    assert.strictEqual(t.side(off + D.GAP_MS), null);
    t.feed(RIGHT, 9000); assert.strictEqual(t.side(9000), 'right');
    t.feed(BOTH, 9500); assert.strictEqual(t.side(9500), 'both');
    t.stop(); assert.strictEqual(t.side(9501), null, 'Stop all');
});

test('turn signal: a car that never says off loses the glow 10 s after its last message; one that does keeps it at a red light', () => {
    const a = new D.Turn();
    a.feed(LEFT, 0);
    assert.strictEqual(a.side(D.LOST_MS - 1), 'left');
    assert.strictEqual(a.side(D.LOST_MS), null);
    const b = new D.Turn();
    b.feed(LEFT, 0); b.feed(NONE, 1000); assert.strictEqual(b.side(3000), null);
    b.feed(LEFT, 4000);
    assert.strictEqual(b.side(94000), 'left', 'a 90 s light');
    assert.strictEqual(b.side(4000 + 180000), null, 'never for ever');
});

test('day and night: the first value counts at once, a change after HOLD_MS, a bridge is no night', () => {
    const d = new D.DayNight();
    assert.strictEqual(d.now(0), null);
    d.feed({ dayNightChangeOver: 1 }, 0); assert.strictEqual(d.now(0), 'day');
    d.feed({ dayNightChangeOver: 2 }, 1000); d.feed({ dayNightChangeOver: 1 }, 3000);
    assert.strictEqual(d.now(60000), 'day');
    d.feed({ dayNightChangeOver: 2 }, 70000);
    assert.strictEqual(d.now(70000 + D.HOLD_MS - 1), 'day');
    assert.strictEqual(d.now(70000 + D.HOLD_MS), 'night');
    [null, undefined, 'x', 0, 3, {}].forEach((v) => assert.strictEqual(D.dayNightOf(v), null));
    assert.strictEqual(D.dayNightOf('NACHT'), 'night');
});

/** An engine climbing by rate (rpm a second) from n0 to n1, a value every 100 ms: the speeds at which it flashed. */
function pull(s, t0, n0, n1, rate, o) {
    const hit = [];
    let t = t0;
    for (let n = n0; rate > 0 ? n <= n1 : n >= n1; n += rate / 10, t += 100) if (s.feed(n, t, o)) hit.push(n);
    return { hit: hit, t: t };
}
test('shift: one flash a gear, a little ahead of the point, and again in the next gear', () => {
    const s = new D.Shift(), o = { point: 6000, nm: 300, moving: true };
    const a = pull(s, 0, 2500, 6400, 1500, o);
    assert.strictEqual(a.hit.length, 1);
    assert.ok(a.hit[0] >= 5400 && a.hit[0] <= 6000, 'at ' + a.hit[0]);
    for (let i = 0; i < 40; i++) assert.ok(!s.feed(6400 + (i % 3) * 40, a.t + i * 100, o), 'held at the limiter');
    const b = pull(s, a.t + 4100, 4300, 6300, 1200, o);
    assert.strictEqual(b.hit.length, 1, 'the next gear');
});

test('shift: nothing standing, coasting, cruising, falling, or without a value or a point', () => {
    const none = (o, n0, n1, rate) => assert.strictEqual(pull(new D.Shift(), 0, n0 || 2500, n1 || 6500, rate || 1500, o).hit.length, 0, JSON.stringify(o));
    none({ point: 6000, nm: 300, moving: false });
    none({ point: 6000, nm: -20, moving: true });
    none({ point: 6000, nm: 300, moving: true }, 2000, 4500, 1500);
    none({ point: 6000, nm: 300, moving: true }, 5900, 5990, 50);
    none({ point: 6000, nm: 300, moving: true }, 6500, 3000, -1500);
    none({ point: NaN, nm: 300, moving: true });
    none(null);
    const s = new D.Shift();
    [null, NaN, undefined, 'x'].forEach((n, i) => assert.ok(!s.feed(n, i * 100, { point: 6000, moving: true })));
    assert.strictEqual(pull(new D.Shift(), 0, 2500, 6400, 1500, { point: 6000, nm: null, moving: true }).hit.length, 1, 'a car that sends no torque');
});

const L = (name, x, more) => Object.assign({ bus: 0, nad: 0, name: name, part: 'upper', x: x, y: 0.3 }, more || {});
const CAR = [L('Dash decor', 0.3), L('Dash left', 0.3), L('Dash centre', 0.5), L('Dash right', 0.8), L('Driver front door line', 0.1), L('Driver front door pocket', 0.1),
    L('Driver rear door line', 0.1), L('Passenger front door line', 0.9), L('Passenger rear door line', 0.9), L('Footwell left', 0.3)].map((l, i) => { l.nad = i + 1; return l; });
const names = (a) => a.map((l) => l.name);
test('sides: the driver sits left, or right in a right hand drive car; hazard both; lights not known one by one: none', () => {
    const drv = ['Driver front door line', 'Driver rear door line'], pas = ['Passenger front door line', 'Passenger rear door line'];
    assert.deepStrictEqual(names(D.sideLights(CAR, 'left', false)), drv);
    assert.deepStrictEqual(names(D.sideLights(CAR, 'right', false)), pas);
    assert.deepStrictEqual(names(D.sideLights(CAR, 'left', true)), pas);
    assert.deepStrictEqual(names(D.sideLights(CAR, 'right', true)), drv);
    assert.deepStrictEqual(names(D.sideLights(CAR, 'both', false)), drv.concat(pas));
    const blind = CAR.map((l) => Object.assign({}, l, { blind: true }));
    assert.deepStrictEqual(D.sideLights(blind, 'both', false), []);
    assert.deepStrictEqual(D.shiftLights(blind), []);
});
test('shift flash: two lights on the dash, else the front door lines; amber where the cabin is red', () => {
    assert.strictEqual(D.shiftLights(CAR).length, 2);
    D.shiftLights(CAR).forEach((l) => assert.ok(/^Dash (left|centre)/.test(l.name), l.name));
    assert.deepStrictEqual(names(D.shiftLights(CAR.filter((l) => !/^Dash/.test(l.name)))), ['Driver front door line', 'Passenger front door line']);
    assert.deepStrictEqual(D.flashColour(null), D.RED);
    assert.deepStrictEqual(D.flashColour({ rgb: [0, 0, 255], bright: 50 }), D.RED);
    assert.notDeepStrictEqual(D.flashColour({ rgb: [255, 0, 0], bright: 50 }), D.RED);
    assert.ok(D.FLASH_MS <= 500);
});
test('soft at night and while the car has not said: a quarter or less', () => {
    ['night', null].forEach((n) => { assert.ok(D.glowBright(n) <= 25); assert.ok(D.flashBright(n) <= 15); });
    assert.ok(D.glowBright('day') <= 60 && D.flashBright('day') <= 50);
});

const rest = (ms) => new Promise((r) => setTimeout(r, ms));
function rig() {
    const sent = [], diag = { physical: (a, sid, data) => { sent.push({ t: Date.now(), d: data.slice() }); return Promise.resolve([sid + 0x40].concat(data.slice(0, 2))); } };
    const l = new Lights({ diag: diag, log: { info() {}, warn() {} }, known: CAR.map((x) => Object.assign({}, x)), checkMs: 200 });
    return { l: l, sent: sent };
}
test('the glow lies over a region colour, also one set after it, and goes off to the colour underneath', () => {
    const l = rig().l, door = l.lights.filter((x) => x.name === 'Driver front door line')[0];
    l.show({ kind: 'solid', upper: { rgb: [0, 0, 255], bright: 40 }, lower: { rgb: [0, 0, 255], bright: 40 } });
    const mine = D.sideLights(l.lights, 'left', false);
    l.overlay('turn', (x) => mine.indexOf(x) >= 0, () => ({ rgb: D.AMBER, bright: 25 }), true);
    l.overlay('reg|doors', (x) => /door/.test(x.name), () => ({ rgb: [0, 255, 0], bright: 40 }), true);
    assert.deepStrictEqual(l.at(door).rgb, D.AMBER);
    l.overlay('turn', null);
    assert.deepStrictEqual(l.at(door).rgb, [0, 255, 0]);
    l.stop();
});
test('a steady glow is a handful of writes, not a stream', () => {
    const r = rig(), mine = D.sideLights(r.l.lights, 'left', false);
    r.l.overlay('turn', (x) => mine.indexOf(x) >= 0, () => ({ rgb: D.AMBER, bright: 25 }), true);
    return rest(2500).then(() => { const n = r.sent.length; r.l.stop(); assert.ok(n >= 1 && n <= 10, n + ' writes'); });
});
test('blink: from the first message at 640 ms; a car that says it at each flash is followed', () => {
    const t = new D.Turn();
    t.feed(LEFT, 1000); t.feed(LEFT, 1080);
    assert.ok(t.lit(1000) && t.lit(1300) && !t.lit(1330) && !t.lit(1630) && t.lit(1650));
    assert.strictEqual(t.next(1000), 320); assert.strictEqual(t.next(1330), 310);
    assert.ok(t.lit(1330, 2) && !t.lit(1700, 2) && t.lit(2290, 2), 'every other flash');
    // its own pace, 700 ms, on and off at each flash
    const b = new D.Turn();
    for (let i = 0; i < 8; i++) { b.feed(RIGHT, i * 700); b.feed(NONE, i * 700 + 350); }
    assert.ok(b.lit(7 * 700 + 10) && b.lit(7 * 700 + 340) && !b.lit(7 * 700 + 360) && b.lit(8 * 700 + 10));
    b.feed(LEFT, 6000); assert.ok(b.lit(6000) && b.lit(6300) && !b.lit(6330), 'the other side starts anew');
});
test('blink: only as many door lines as the writes keep up with', () => {
    const ls = rig().l.lights, names = (b) => b.lights.map((l) => l.name);
    const one = D.blinkLights(ls, 'left', false, 200, 320);
    assert.deepStrictEqual(names(one), ['Driver front door line']); assert.strictEqual(one.every, 1);
    const hazard = D.blinkLights(ls, 'both', false, 200, 320);
    assert.deepStrictEqual(names(hazard), ['Driver front door line', 'Passenger front door line']); assert.strictEqual(hazard.every, 2);
    assert.strictEqual(D.blinkLights(ls, 'left', false, 60, 320).lights.length, D.sideLights(ls, 'left', false).length);
});
test('a blinking overlay writes twice a flash, not at every frame', () => {
    const r = rig(), door = r.l.lights.filter((x) => x.name === 'Driver front door line')[0];
    let lit = true;
    r.l.overlay('turn', (x) => x === door, () => ({ rgb: D.AMBER, bright: lit ? 25 : 0 }), true);
    const iv = setInterval(() => { lit = !lit; r.l.redraw(); }, 300);
    return rest(3000).then(() => { clearInterval(iv); const n = r.sent.length; r.l.stop(); assert.ok(n >= 8 && n <= 13, n + ' writes'); });
});
test('dimmer at night: the still colour is written again at half, once and once more, then rest', () => {
    const r = rig();
    r.l.show({ kind: 'solid', upper: { rgb: [0, 0, 255], bright: 80 }, lower: { rgb: [0, 0, 255], bright: 80 } });
    return rest(1500).then(() => {
        const before = r.sent.length;
        r.l.dim(D.NIGHT_DIM); r.l.dim(D.NIGHT_DIM);
        return rest(1500).then(() => {
            const n = r.sent.length - before;
            r.l.stop();
            assert.ok(n >= 2, 'written and written again: ' + n);
            assert.ok(n <= before + 2, 'no stream: ' + n + ' after ' + before);
        });
    });
});

(async () => {
    let failed = 0;
    for (const t of tests) { try { await t[1](); console.log('ok   ' + t[0]); } catch (e) { failed++; console.log('FAIL ' + t[0] + '\n     ' + (e.stack || e)); } }
    console.log((tests.length - failed) + ' of ' + tests.length + ' passed');
    process.exit(failed ? 1 : 0);
})();
