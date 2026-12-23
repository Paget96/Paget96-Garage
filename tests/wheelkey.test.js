// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// A wheel key the driver picks (lib/wheelkey.js), its page (lib/keypage.js) and what the flap did (lib/flapshare.js):
// a key is learned only when one byte alone goes down and back, a "no value" byte is never a press, no two apps answer to
// one hold, and the sign says what the car said, never what was only asked.
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const WK = require('../lib/wheelkey');
const { KeyPage } = require('../lib/keypage');
const FS = require('../lib/flapshare');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wheelkey-'));
const ok = (s) => console.log('ok   ' + s);

const REST = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xFD, 0xFD, 0xFD];
const at = (o) => REST.map((b, i) => (o[i] === undefined ? b : o[i]));
function learner() {
    let t = 0;
    const L = new WK.Learn({ now: () => t });
    return { L, feed: (b, ms) => { for (let q = 0; q < ms; q += 250) { t += 250; L.feed(b); } return L.state; } };
}

{
    let x = learner();
    assert.strictEqual(x.feed(REST, 500), 'rest', 'one read of the resting keys is not enough');
    assert.strictEqual(x.feed(REST, 250), 'wait');
    assert.strictEqual(x.feed(at({ 7: 1 }), 500), 'seen');
    assert.strictEqual(x.feed(REST, 250), 'wait', 'a short press picks nothing'); assert.ok(x.L.short);
    x.feed(at({ 7: 1 }), 2000); assert.ok(x.L.held);
    assert.strictEqual(x.feed(REST, 250), 'done');
    assert.deepStrictEqual(x.L.key, { at: 7, down: [1], rest: 0 });
    assert.strictEqual(WK.nameOf(x.L.key), 'Wheel key 8');
    // Cancel as seen on a car: its rocker's other side reads FF meanwhile
    x = learner(); x.feed(REST, 750); x.feed(at({ 5: 1, 2: 0xFF }), 2000);
    assert.strictEqual(x.feed(REST, 250), 'done'); assert.ok(WK.isCancel(x.L.key)); assert.strictEqual(WK.nameOf(x.L.key), 'Cancel key');
    x = learner(); x.feed(REST, 750);
    assert.strictEqual(x.feed(at({ 3: 1, 7: 1 }), 250), 'two');
    x = learner(); x.feed(REST, 750); x.feed(at({ 7: 1 }), 500);
    assert.strictEqual(x.feed(at({ 8: 1 }), 250), 'two', 'one key after the other without letting go');
    x = learner(); x.feed(REST, 750);
    assert.strictEqual(x.feed(at({ 7: 1 }), 9000), 'stuck', 'a switch that stays is no key');
    x = learner(); assert.strictEqual(x.feed(REST, 11000), 'none');
    x = learner(); x.feed(at({ 7: 1 }), 500);
    assert.strictEqual(x.feed(REST, 750), 'wait', 'a key already down when the page opened is not taken');
    ok('learning: one byte down and back, held a second; short, two, stuck and nothing said as such');
}
{
    assert.deepStrictEqual(WK.keyOf(null), WK.CANCEL);
    [{ at: 5 }, { at: 70, down: [1], rest: 0 }, { at: 4, down: [], rest: 0 }, { at: 4, down: [255], rest: 0 }, { at: 4, down: [0], rest: 0 }, 'x'].forEach((k) => assert.deepStrictEqual(WK.keyOf(k), WK.CANCEL, 'a damaged save is Cancel'));
    assert.strictEqual(WK.pressed(WK.CANCEL, at({ 5: 0xFF })), null, 'no value is no press');
    assert.strictEqual(WK.pressed(WK.CANCEL, [0]), null, 'a shorter list');
    const o = { tmp }, k = { at: 7, down: [1], rest: 0 };
    WK.publish('p96_exhaust', 'Exhaust', [{ key: k, from: 1000, to: 3000 }], o);
    WK.publish('p96_datalog', 'Datalog', [{ key: WK.CANCEL, from: 4000 }], o);
    fs.writeFileSync(path.join(tmp, 'p96-wheelkey-bad.json'), '{ broken');
    const u = WK.uses(o);
    assert.strictEqual(u.length, 2);
    assert.strictEqual(WK.refuse(k, u, 'p96_exhaust'), null, 'an app\'s own key');
    assert.strictEqual(WK.refuse(k, u, 'p96_lights'), 'Exhaust', 'a key has one job');
    assert.strictEqual(WK.refuse(WK.CANCEL, u, 'p96_exhaust'), null, 'Cancel 1 to 3 s beside Datalog\'s 4 s');
    assert.strictEqual(WK.refuse(WK.CANCEL, u, 'p96_lights', 3000, 6000), 'Datalog');
    assert.strictEqual(WK.refuse({ at: 2, down: [1], rest: 0 }, [], 'x'), 'resume', 'Resume can set the car moving');
    WK.publish('p96_exhaust', 'Exhaust', [], o);
    assert.strictEqual(WK.uses(o).length, 1, 'switched off: off the table');
    ok('the table of keys: one key one job, Cancel by the length of the hold, Resume never, broken files skipped');
}
{
    let t = 0, saved = null, watched = 'x';
    const hold = { supported: null, up: true, ready() { return this.up; }, watch(w) { watched = w; } };
    const p = new KeyPage({ hold, app: 'p96_exhaust', key: () => WK.CANCEL, save: (k) => { saved = k; }, other: 'OTHER', now: () => t, table: { tmp } });
    const feed = (b, ms) => { for (let q = 0; q < ms; q += 250) { t += 250; if (watched) watched.feed(b); } };
    assert.strictEqual(p.sig(), null);
    p.open('pick'); feed(REST, 750); feed(at({ 7: 1 }), 2000); feed(REST, 250);
    assert.ok(p.view().ok && /voice/.test(p.view().warn), 'a found key says to mind its own job');
    p.close(); assert.strictEqual(saved, null, 'Cancel keeps the old key'); assert.strictEqual(watched, null, 'the keys are not read on');
    p.open('pick'); feed(REST, 750); feed(at({ 7: 1 }), 2000); feed(REST, 250); p.keep();
    assert.deepStrictEqual(saved, { at: 7, down: [1], rest: 0 }); assert.strictEqual(p.mode, 'try', 'OK goes on to trying it');
    saved = null; p.open('pick'); feed(REST, 750); feed(at({ 2: 1 }), 2000); feed(REST, 250); p.keep();
    assert.strictEqual(saved, null, 'Resume cannot be kept');
    p.open('try'); feed(REST, 250); assert.strictEqual(p.view().lamp, 'off'); feed(at({ 5: 1 }), 250); assert.strictEqual(p.view().lamp, 'on'); feed(REST, 250); assert.strictEqual(p.view().lamp, 'ok');
    hold.up = false; assert.ok(/Stand still/.test(p.view().title));
    hold.up = true; hold.supported = false; assert.strictEqual(p.view().text, 'OTHER', 'a car without the list gets the other way');
    hold.supported = null; p.open('try'); t += 7000; assert.ok(/does not answer/.test(p.view().title));
    ok('the page: OK keeps the key, Cancel does not, Resume refused, no list and no answer said as such');
}
{
    const v = (o) => Object.assign({ simulated: false, accepted: true, requested: 'OPEN', confirmed: 'OPEN', error: null }, o);
    const say = (m, views, sent) => { const w = FS.words(FS.result(m, views, sent)); return w.title + ', ' + w.sub; };
    assert.strictEqual(say('OPEN', [v()]), 'Flap: open, confirmed by the car');
    assert.strictEqual(say('OPEN', [v({ confirmed: 'UNKNOWN' })]), 'Flap: open, sent, not read back');
    assert.strictEqual(say('CLOSED', [v({ requested: 'CLOSED' })]), 'Flap: open, the car did not follow', 'what it reads, not what was asked');
    assert.strictEqual(say('AUTO', [v({ requested: 'OEM', confirmed: 'UNKNOWN' })]), 'Flap: auto, the car decides');
    assert.strictEqual(say('AUTO', [v()]), 'Flap: auto, your rule: open now');
    assert.strictEqual(say('OPEN', [v(), v({ accepted: false, error: 'no answer' })]), 'Flap not switched, the car did not answer', 'the worse of two flaps');
    assert.strictEqual(say('OPEN', [v({ accepted: false, error: '7F 2F 22' })]), 'Flap not switched, the car refused');
    assert.strictEqual(say('OPEN', [v()], false), 'Flap not switched, the car did not answer', 'the car was not there');
    assert.strictEqual(say('OPEN', [v({ simulated: true })]), 'Flap: practice, nothing was sent');
    let t = 1e6;
    const o = { tmp, now: () => t }, sh = new FS.FlapShare(o);
    assert.strictEqual(FS.asked(o), null);
    sh.ready({ show: true, sound: true }); assert.deepStrictEqual(FS.asked(o), { show: true, sound: true });
    assert.strictEqual(FS.take(o), null);
    sh.put(FS.result('OPEN', [v()])); assert.strictEqual(FS.take(o).state, 'open');
    t += FS.SHOW_MS; assert.strictEqual(FS.take(o), null, 'gone after 3.5 s'); t -= FS.SHOW_MS + 3000; assert.strictEqual(FS.take(o), null, 'from the future');
    fs.writeFileSync(path.join(tmp, FS.NAME), '{'); assert.strictEqual(FS.take(o), null);
    sh.ready(null); assert.strictEqual(FS.asked(o), null, 'the key off: nobody waits for a sign');
    ok('the sign: what the car says for every outcome, for 3.5 s, and nothing once the key is off');
}
{
    const o = { tmp }, k = { at: 7, down: [1], rest: 0 };
    WK.publish('p96_exhaust', 'Exhaust', [{ key: WK.CANCEL, from: 1000, to: 3000 }], o);
    WK.publish('p96_health', 'Health', [{ key: WK.CANCEL, from: 1000, to: 3000 }], o);
    WK.publish('p96_datalog', 'Datalog', [{ key: WK.CANCEL, from: 4000 }], o);
    const u = WK.uses(o);
    assert.strictEqual(WK.yields(WK.CANCEL, u, 'p96_exhaust'), null, 'the first of two on one key acts');
    assert.strictEqual(WK.yields(WK.CANCEL, u, 'p96_health'), 'Exhaust', 'the later one keeps still and names the first');
    assert.strictEqual(WK.yields(k, u, 'p96_health'), null);
    assert.strictEqual(WK.yields(WK.CANCEL, u, 'p96_datalog', 4000, Infinity), null, '4 s beside 1 to 3 s');
    let t = 0, saved = null, w = null;
    const p = new KeyPage({ hold: { supported: null, ready: () => true, watch(x) { w = x; } }, app: 'p96_datalog', from: 4000, to: Infinity, key: () => WK.CANCEL, save: (x) => { saved = x; }, now: () => t, table: o });
    const feed = (b, ms) => { for (let q = 0; q < ms; q += 250) { t += 250; w.feed(b); } };
    p.open('pick'); feed(REST, 750); feed(at({ 5: 1 }), 2000); feed(REST, 250); p.keep();
    assert.ok(WK.isCancel(saved), 'a 4 s hold may share Cancel with a 1 to 3 s one');
    ok('two apps on one key: only one acts, and a 4 s hold does not meet a short one');
}
{
    let t = 1e6;
    const o = { tmp, now: () => t }, h = new FS.FlapShare(Object.assign({ app: 'p96_health' }, o)), d = new FS.FlapShare(Object.assign({ app: 'p96_datalog' }, o));
    h.ready({ show: true, sound: false }); d.ready({ show: true, sound: true });
    h.put({ state: 'kept', mode: null, why: null });
    assert.strictEqual(FS.words(FS.take(o)).title, 'Last minutes kept');
    assert.strictEqual(FS.take(Object.assign({ sound: true }, o)), null, 'no tone for an app that did not ask for one');
    ['rule', 'busy', 'low'].forEach((k) => { t += 100; h.put({ state: k, mode: null, why: null }); const w = FS.words(FS.take(o)); assert.ok(w.title && w.sub && w.bad, k); });
    t += 500; d.put({ state: 'failed', mode: null, why: null });
    const n = FS.take(Object.assign({ sound: true }, o));
    assert.strictEqual(FS.words(n).title, 'xDrive not switched', 'the newest one'); assert.strictEqual(FS.tone(n), 'failed');
    h.ready(null); d.ready(null); assert.strictEqual(FS.asked(o), null);
    ok('the signs of Health and Datalog: the newest shows, the tone only where it was asked for');
}
fs.readdirSync(tmp).forEach((n) => fs.unlinkSync(path.join(tmp, n))); fs.rmdirSync(tmp);
console.log('6 tests ok');
