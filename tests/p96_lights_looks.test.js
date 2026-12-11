// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
process.env.GARAGE_MENU = 'off';
/**
 * Lights, Saved looks (looks.js and the card in pages.js): a look keeps the whole cabin, reads back safe, knows when the
 * cabin is it, and the card's places, buttons and dialogs are targets. Plain node, Node 8 compatible:
 *
 *   node tests/p96_lights_looks.test.js
 */
const assert = require('assert');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_lights');
const LK = require(path.join(APP, 'looks'));
const P = require(path.join(APP, 'pages'));
const { Recorder } = require(path.join(__dirname, '..', 'kit', 'runtime', 'record'));

const tests = [];
function test(name, fn) { tests.push([name, fn]); }
const sc = (rgb, kind) => ({ kind: kind || 'solid', upper: { rgb: rgb, bright: 70 }, lower: { rgb: rgb, bright: 70 }, speed: 2 });

test('looks: a look is a copy of the whole cabin; the cabin is it until something changes', () => {
    const scene = sc([30, 80, 255]), regions = { handles: { rgb: [150, 40, 255], bright: 60 } }, modes = { on: true, comfort: [30, 80, 255], sport: [255, 30, 20], eco: [40, 220, 90] };
    const lk = LK.of('  Night   drive ', scene, regions, modes);
    assert.strictEqual(lk.name, 'Night drive');
    regions.handles.rgb[0] = 0; scene.upper.bright = 10;
    assert.deepStrictEqual(lk.regions.handles.rgb, [150, 40, 255], 'a copy');
    assert.strictEqual(lk.scene.upper.bright, 70);
    assert.ok(LK.same(lk, sc([30, 80, 255]), { handles: { rgb: [150, 40, 255], bright: 60 } }, modes));
    assert.ok(!LK.same(lk, sc([30, 80, 255], 'breathing'), { handles: { rgb: [150, 40, 255], bright: 60 } }, modes), 'another effect');
    assert.ok(!LK.same(lk, sc([30, 80, 255]), {}, modes), 'a region less');
    assert.ok(!LK.same(lk, sc([30, 80, 255]), { handles: { rgb: [150, 40, 255], bright: 60 } }, { on: false }), 'drive mode colours off');
    // with the drive mode colours off, their colours do not matter
    const off = LK.of('x', scene, {}, { on: false, comfort: [1, 2, 3] });
    assert.ok(LK.same(off, scene, {}, { on: false, comfort: [9, 9, 9] }));
    assert.deepStrictEqual(LK.colours(lk), [[30, 80, 255], [150, 40, 255]]);
    assert.deepStrictEqual(LK.colours(LK.of('r', sc([1, 2, 3], 'rainbow'), {}, {})), [], 'Rainbow has no colours of its own');
});
test('looks: the kept list reads back safe: 8 places, odd entries empty, values in range', () => {
    const list = LK.clean([LK.of('A', sc([255, 0, 0]), {}, {}), 'x', { name: 'B' }, { name: 'C', scene: { kind: 'disco', upper: { rgb: [300, -4, 7.6], bright: 140 } }, regions: { 'bad key!': { rgb: [1, 2, 3], bright: 5 }, dash: { rgb: [1, 2], bright: 5 } } }]);
    assert.strictEqual(list.length, LK.MAX);
    assert.strictEqual(list[0].name, 'A');
    assert.strictEqual(list[1], null); assert.strictEqual(list[2], null);
    assert.deepStrictEqual(list[3].scene, { kind: 'solid', upper: { rgb: [255, 0, 8], bright: 100 }, lower: { rgb: [255, 0, 8], bright: 100 }, speed: 2, own: false });
    assert.deepStrictEqual(list[3].regions, {});
    assert.ok(list.slice(4).every((x) => x === null));
    assert.strictEqual(LK.clean(null).length, LK.MAX);
    assert.strictEqual(LK.clean(JSON.parse(JSON.stringify(list)))[0].name, 'A', 'through JSON');
});
test('looks: the name keyboard types, spaces once, deletes and stops at 16', () => {
    let t = '';
    ['N', 'I', 'G', 'H', 'T', 'space', 'space', '2'].forEach((k) => { t = LK.press(t, k); });
    assert.strictEqual(t, 'NIGHT 2');
    assert.strictEqual(LK.press(t, 'delete'), 'NIGHT ');
    for (let i = 0; i < 30; i++) t = LK.press(t, 'A');
    assert.strictEqual(t.length, LK.NAME_MAX);
    assert.strictEqual(LK.nameOf('a\nb'), 'a b');
});

/* ---------- the card ---------- */
const nop = () => {};
function draws(looks, extra) {
    const calls = [];
    const act = new Proxy({}, { get: (o, k) => (k === 'then' ? undefined : (a) => calls.push([k, a])) });
    const v = Object.assign({ armed: true, moving: false, ambient: { state: 'ok', n: 0, lights: [], scene: sc([30, 80, 255]), ours: true }, modes: P.MODE_COLOURS, regionColours: {}, region: 'all',
        view: { yaw: 0, pitch: 30, roll: 0 }, looks: looks, lamps: {}, presets: [], flash: {}, live: { rows: [] }, coding: {}, bmw: {} }, extra || {});
    const st = { page: 'main', tab: 0, topic: 0, settings: Object.assign({}, P.DEFAULTS), status: 'LIVE', statusColor: 'ok', now: 0 };
    const texts = [];
    let rec;
    for (let i = 0; i < 30; i++) {
        rec = new Recorder(1600, 520);
        const t0 = rec.text.bind(rec);
        texts.length = 0;
        rec.text = (s, x, y, z, c, o) => { texts.push(String(s)); return t0(s, x, y, z, c, o); };
        P.draw(rec, v, st, 1 + i / 60, act);
    }
    return { rec: rec, calls: calls, texts: texts };
}
test('looks card: Saved looks on the Colour card opens it; its places, Done, Save, Rename and Delete are targets', () => {
    const list = LK.clean([LK.of('Night drive', sc([30, 80, 255]), {}, {}), LK.of('Track', sc([255, 30, 20], 'wave'), {}, {})]);
    const closed = draws({ open: false, list: list, on: [] });
    const b = closed.rec.targets.filter((q) => q.key === 'p96button|llooks')[0];
    assert.ok(b, 'Saved looks button'); b.run();
    assert.deepStrictEqual(closed.calls.pop(), ['looksOpen', true]);
    const open = draws({ open: true, list: list, sel: 1, on: [true, false] });
    assert.ok(open.texts.indexOf('Night drive') >= 0 && open.texts.indexOf('Track') >= 0 && open.texts.filter((s) => s === 'Empty').length === 6, open.texts.join(' | '));
    assert.ok(open.texts.some((s) => /^On now: Night drive/.test(s)));
    for (let i = 0; i < 8; i++) assert.ok(open.rec.targets.some((q) => q.key === 'llook|' + i), 'place ' + i);
    open.rec.targets.filter((q) => q.key === 'llook|1')[0].run();
    assert.deepStrictEqual(open.calls.pop(), ['looksPick', 1]);
    ['llooksdone', 'llookssave', 'llooksname', 'llooksdel'].forEach((k) => assert.ok(open.rec.targets.some((q) => q.key === 'p96button|' + k), k));
    // an empty place picked: Save, and no Rename or Delete to press (button words are drawn in layers, not read here)
    const empty = draws({ open: true, list: list, sel: 5, on: [] });
    assert.ok(empty.rec.targets.some((q) => q.key === 'p96button|llookssave'));
    assert.ok(!empty.rec.targets.some((q) => q.key === 'p96button|llooksname' || q.key === 'p96button|llooksdel'));
});
test('looks card: the name keyboard and the Delete question cover the page', () => {
    const list = LK.clean([LK.of('Calm', sc([120, 200, 255]), {}, {})]);
    const named = draws({ open: true, list: list, sel: 0, name: { text: 'CALM' }, on: [] });
    assert.strictEqual(named.rec.targets.filter((q) => /^lkkey\|/.test(q.key)).length, 37 + 2);
    assert.ok(!named.rec.targets.some((q) => /^llook\|/.test(q.key)), 'the places under it are not pressable');
    named.rec.targets.filter((q) => q.key === 'lkkey|Q')[0].run();
    assert.deepStrictEqual(named.calls.pop(), ['looksKey', 'Q']);
    const ask = draws({ open: true, list: list, sel: 0, ask: true, on: [] });
    assert.ok(ask.texts.indexOf('Delete Calm?') >= 0, ask.texts.join(' | '));
    ask.rec.targets.filter((q) => q.key === 'p96dlg|1')[0].run();
    assert.deepStrictEqual(ask.calls.pop(), ['looksDeleteYes', undefined]);
});

let failed = 0;
tests.forEach((t) => {
    try { t[1](); console.log('ok   ' + t[0]); }
    catch (e) { failed++; console.log('FAIL ' + t[0] + '\n     ' + (e && e.stack || e)); }
});
console.log(tests.length + ' tests, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
