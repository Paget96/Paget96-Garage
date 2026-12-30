// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// Datalog's Pull check (T780) and the superknock counter (T787): the verdict of a hard pull by the Bottleneck's limits,
// one odd reading never a verdict, the ready word and what holds it back, the header's word for 20 s, and the engine
// unit's 40 7F and knock sensors read only (22), only from a unit whose reply has the known shape.
//   node tests/p96_datalog_pullcheck.test.js
const assert = require('assert');
const path = require('path');
const ROOT = path.join(__dirname, '..'), APP = path.join(ROOT, 'apps', 'p96_datalog');
const UI = require(path.join(ROOT, 'lib', 'ui'));
const { Bottleneck } = require(path.join(APP, 'bottleneck'));
const PC = require(path.join(APP, 'pullcheck'));
const D = require(path.join(APP, 'dme'));
const { Model } = require(path.join(APP, 'model'));
const P = require(path.join(APP, 'pages'));
const { Recorder } = require(path.join(ROOT, 'kit', 'runtime', 'record'));

const GOOD = { pedal: 100, torque: 400, gear: 3, boost: 1.3, boostTarget: 1.35, wastegate: 30, charge: 34, outside: 20, egt: 800,
    coolant: 95, oil: 100, gearbox: 85, knock: 0.4, lambda: 0.85, rail: 300 };
/** A pull of n seconds, one sample a second, each changed by f(sample, second); returns the Bottleneck. */
function pull(n, f, bn, t0) {
    bn = bn || new Bottleneck({});
    t0 = t0 || 1000000;
    for (let i = 0; i <= n; i++) { const s = Object.assign({ t: t0 + i * 1000, rpm: 3000 + i * 500 }, GOOD); if (f) f(s, i); bn.feed(s); }
    [1, 2, 3, 4].forEach((k) => bn.feed({ t: t0 + (n + k) * 1000, pedal: 0, rpm: 2000 }));
    return bn;
}
const verdict = (n, f, o) => { const bn = pull(n, f); return PC.judge(bn.pulls[bn.pulls.length - 1], o); };
const row = (v, k) => v.rows.filter((r) => r.key === k)[0];

{
    const v = verdict(6);
    assert.strictEqual(v.state, 'ok', JSON.stringify(v.rows));
    assert.strictEqual(v.seconds, 6);
    assert(v.judged >= 8);
    assert.strictEqual(PC.judge(null), null);
    // knock: one reading is no verdict, two are; over the limit line it is a STOP
    assert.strictEqual(verdict(6, (s, i) => { if (i === 3) s.knock = -6; }).state, 'ok', 'one odd reading');
    assert.strictEqual(verdict(6, (s, i) => { if (i > 3) s.knock = -2.6; }).state, 'watch');
    const k = verdict(6, (s, i) => { if (i > 3) s.knock = -4.5; });
    assert.strictEqual(k.state, 'stop'); assert.strictEqual(k.rows[0].key, 'knock', 'the reason first');
    // lambda: a lift over a gear change and one odd reading are not lean; held, it is; never on a diesel
    assert.strictEqual(verdict(6, (s, i) => { s.gear = i < 4 ? 3 : 4; if (i === 4) { s.lambda = 1.4; } if (i === 5) s.lambda = 1.2; }).state, 'ok');
    assert.strictEqual(verdict(6, (s, i) => { if (i > 3) s.lambda = 1.02; }).state, 'stop');
    assert.strictEqual(verdict(6, (s, i) => { if (i > 3) s.lambda = 1.02; }, { petrol: false }).state, 'ok');
    // boost over its target
    assert.strictEqual(verdict(6, (s, i) => { if (i > 3) s.boost = 1.55; }).state, 'watch');
    assert.strictEqual(verdict(6, (s, i) => { if (i > 3) s.boost = 1.65; }).state, 'stop');
    // what only costs power is never a STOP
    const c = verdict(6, (s) => { s.charge = 80; });
    assert.strictEqual(c.state, 'watch'); assert.strictEqual(row(c, 'charge').state, 'watch');
    assert.strictEqual(verdict(6, (s) => { s.boost = 0.5; s.wastegate = 0; }).state, 'watch');
    // nothing to judge by: no verdict
    const bn = new Bottleneck({});
    for (let i = 0; i <= 5; i++) bn.feed({ t: i * 1000, pedal: 100, rpm: 3000 });
    bn.flush();
    assert.strictEqual(PC.judge(bn.pulls[0]).state, null);
    // F568: no OK while knock, lambda or rail pressure never came; what did come can still stop
    const no = (k, x, o) => verdict(6, (s, i) => { delete s[k]; if (x) x(s, i); }, o);
    ['knock', 'lambda', 'rail'].forEach((k) => { const q = no(k); assert.strictEqual(q.state, null, k); assert.strictEqual(q.missing.length, 1, k); assert(q.rows.length > 4, k); });
    assert.strictEqual(no('rail', (s, i) => { if (i > 3) s.knock = -4.5; }).state, 'stop');
    assert.strictEqual(no('knock', (s) => { s.charge = 80; }).state, 'watch');
    assert.strictEqual(no('knock', (s) => { delete s.lambda; }, { petrol: false }).state, 'ok', 'a diesel has neither');
    assert.deepStrictEqual(v.missing, []);
    // a pull kept by an older version has none of the new figures
    const old = Object.assign({}, pull(6).pulls[0]); delete old.lam1; delete old.lam2; delete old.over1; delete old.over2;
    assert.strictEqual(PC.judge(old).state, 'ok');
    console.log('ok   a pull is OK, WATCH or STOP by the Bottleneck limits, never from one odd reading (T780)');
}
{
    const warm = { parts: { oil: { warm: true }, coolant: { warm: true }, gearbox: { warm: true } } }, now = 5e6;
    const v = { rpm: 800, oil: 98, coolant: 92, gearbox: 82, charge: 30, outside: 20, tyres: { p: { FL: 2.4, FR: 2.4, RL: 2.38, RR: 2.4 }, target: { FL: 2.4, FR: 2.4, RL: 2.4, RR: 2.4 } } };
    const go = (x, w, last) => PC.ready({ v: Object.assign({}, v, x), warm: w || warm, last: last || null, now: now });
    assert.strictEqual(go().word, 'READY');
    const cold = go({ oil: 50 }, { parts: { oil: { warm: false }, coolant: { warm: true }, gearbox: { warm: true } } });
    assert.strictEqual(cold.word, 'WAIT'); assert(/Engine oil: still cold/.test(cold.why), cold.why);
    assert(/too hot/.test(go({ oil: 145 }).why));
    assert.strictEqual(go({ rpm: 0 }).word, 'WAIT');
    assert.strictEqual(go({ charge: 46 }).word, 'WAIT', 'heat soaked');
    assert.strictEqual(go({ charge: 37 }).word, 'READY', 'a little warm is a note');
    assert.strictEqual(go({ tyres: { p: { FL: 2.0 }, target: { FL: 2.4 } } }).word, 'WAIT');
    assert.strictEqual(go({}, null, { state: 'stop', end: now - 1000 }).word, 'WAIT');
    assert.strictEqual(go({}, null, { state: 'watch', end: now - 1000 }).word, 'READY');
    assert.strictEqual(go({}, null, { state: 'stop', end: now - PC.LAST_MS - 1 }).word, 'READY', 'a day later');
    assert.strictEqual(PC.ready({ v: { rpm: 800 }, warm: {}, now: now }).word, null, 'no temperature, no word');
    console.log('ok   READY only warm, cool enough and after no STOP; WAIT names the reason (T780)');
}
{
    // the header's word: 20 s after a pull that ended now, never for one kept from another drive; old values judge nothing
    const vals = { units: 'metric' };
    const m = new Model({ settings: { get: (k) => vals[k], set: (k, v) => { vals[k] = v; } }, demo: () => false, live: () => true });
    m.realLimits.pulls = pull(6).pulls.slice();
    let t = 9e6;
    m.tick(t);
    assert.strictEqual(m.pullBadge(), null, 'a kept pull says nothing in the header');
    const step = (v) => { m.v = Object.assign({ tyres: {} }, v); t += 1000; m.lastT = t; m._limitsFeed(t); };
    m.oldKeys = { knock: true };
    for (let i = 0; i <= 5; i++) step(Object.assign({}, GOOD, { rpm: 3000 + 500 * i, knock: -9 }));
    for (let i = 0; i < 4; i++) step({ pedal: 0 });
    assert.strictEqual(m.pullBadge(), null, 'a knock value the unit stopped sending is not judged, and without it there is no OK (F568)');
    assert.deepStrictEqual(m.lastPull().missing, ['knock']);
    m.oldKeys = {};
    for (let i = 0; i <= 5; i++) step(Object.assign({}, GOOD, { rpm: 3000 + 500 * i, knock: -9 }));
    for (let i = 0; i < 4; i++) step({ pedal: 0 });
    assert.strictEqual(m.pullBadge().text, 'PULL: STOP');
    m.lastT = t + PC.HOLD_MS + 5000;
    assert.strictEqual(m.pullBadge(), null, 'gone after 20 s');
    console.log('ok   the verdict stands in the header for 20 s after a pull (T780)');
}

/* ---------- superknock and the knock sensors (T787) ---------- */
const SUPER = (n) => { const r = [0x62, 0x40, 0x7F].concat(new Array(D.SUPER_LEN).fill(0)), i = 3 + D.SUPER_AT; r[i] = n >>> 24; r[i + 1] = (n >> 16) & 255; r[i + 2] = (n >> 8) & 255; r[i + 3] = n & 255; return r; };
assert.strictEqual(D.parseSuper(SUPER(259)), 259);
assert.strictEqual(D.parseSuper(SUPER(259).slice(0, -1)), null, 'another length is another record');
assert.strictEqual(D.parseSuper(SUPER(0xFFFFFFFF)), null, 'no value');
assert.strictEqual(D.parseSuper([0x7F, 0x22, 0x31]), null);
const RAW = Math.round(1.5 * 65536 / 0.05), four = [RAW >>> 24, (RAW >> 16) & 255, (RAW >> 8) & 255, RAW & 255];
const LV = D.KNOCK_SIG.concat(D.KNOCK_REF).map((k) => parseInt(k, 16));
function link(superReply) {
    const sent = [];
    return { sent,
        readMany: (ecu, dids) => {
            sent.push(dids);
            if (LV.indexOf(dids[0]) >= 0) return Promise.resolve([0x62].concat([].concat.apply([], dids.map((d) => [d >> 8, d & 255].concat(four)))));
            return Promise.resolve([0x62, 0x4A, 0x2D, 0x30, 0x00]);
        },
        read: (ecu, did) => { sent.push([did]); return Promise.resolve(did === 0x407F ? superReply : [0x7F, 0x22, 0x31]); } };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const asked = (l) => l.sent.filter((s) => LV.indexOf(s[0]) >= 0);
async function run(reply, o, turns) {
    const l = link(reply), got = [], dme = new D.DmeReader(l, Object.assign({ gapMs: 1, petrol: () => true, cylinders: () => 6, knockShown: () => true, onValues: (v) => got.push(v) }, o));
    dme.start();
    for (let i = 0; i < (turns || 1); i++) { dme.nextSuper = 0; await wait(60); }
    dme.stop();
    return { l, got, dme };
}

(async () => {
    {
        const { l, got } = await run(SUPER(3));
        assert(got.some((v) => v.superknock === 3), 'the counter arrives');
        const k = got.filter((v) => v.knockCyl)[0].knockCyl;
        assert.strictEqual(k.sig.length, 6); assert(Math.abs(k.sig[5] - 1.5) < 0.001, String(k.sig)); assert(Math.abs(k.ref[5] - 1.5) < 0.001);
        assert(asked(l).every((s) => s.length <= 8), 'at most 8 identifiers a request');
        const four4 = await run(SUPER(3), { cylinders: () => 4 });
        assert.deepStrictEqual(asked(four4.l)[0].length, 8, 'four cylinders in one request');
        assert.strictEqual(asked((await run(SUPER(3), { knockShown: () => false })).l).length, 0, 'the sensors only while shown');
        const diesel = await run(SUPER(3), { petrol: () => false });
        assert(!diesel.l.sent.some((s) => s[0] === 0x407F), 'a diesel is not asked');
        const other = await run([0x62, 0x40, 0x7F, 1, 2], {}, D.SINGLE_TRIES + 2);
        assert.strictEqual(other.dme.superk, false, 'another record: given up');
        assert.strictEqual(other.l.sent.filter((s) => s[0] === 0x407F).length, D.SINGLE_TRIES);
        assert.strictEqual(asked(other.l).length, 0, 'and its knock sensors never asked');
        console.log('ok   40 7F and the knock sensors: read only, by their known shape, given up elsewhere (T787)');
    }

    /* ---------- the view, in every size and unit, on the demo cars and on a car that gives little ---------- */
    const draw = (m, W, H) => {
        const r = new Recorder(W, H), out = [], cards = [], text = r.text, card = UI.card;
        r.text = function (s, x, y, size, c, o) {
            const w = text.apply(this, arguments), a = o && o.align, x0 = a === 'center' ? x - w / 2 : a === 'right' ? x - w : x;
            if (String(s).trim()) out.push({ s: String(s), x0, x1: x0 + w, y });
            return w;
        };
        UI.card = function (cv, x, y, w, h) { cards.push({ x, y, w, h }); return card.apply(this, arguments); };
        try { P.draw(r, m, 1); } finally { UI.card = card; }
        // no text drawn over another (a line too long for its card wraps onto the next one)
        out.forEach((a, i) => out.slice(i + 1).forEach((b) => assert(Math.abs(a.y - b.y) > 8 || a.x1 <= b.x0 + 2 || b.x1 <= a.x0 + 2 || a.s === b.s,
            W + ' one text over another: ' + a.s + ' / ' + b.s)));
        out.forEach((q) => {
            assert(q.x0 >= -2 && q.x1 <= W + 2, 'off the screen: ' + q.s);
            const home = cards.filter((c) => q.x0 + 1 >= c.x && q.x0 + 1 <= c.x + c.w && q.y >= c.y && q.y <= c.y + c.h)[0];
            if (home) assert(q.x1 <= home.x + home.w + 2, W + ' runs out of its card: ' + q.s);
        });
        return { all: out.map((q) => q.s).join(' | '), targets: r.targets };
    };
    ['b48', 'b58', 's63', 'b57'].forEach((car) => ['metric', 'imperial'].forEach((units) => {
        const vals = { demo: 'on', demoCar: car, units: units };
        const m = new Model({ settings: { get: (k) => vals[k], set: (k, v) => { vals[k] = v; } }, demo: () => true });
        let t = 2e6;
        for (let i = 0; i < 40; i++) { t += 50; m.tick(t); }
        m.ui.page = 'Bottleneck';
        [[1920, 720], [1440, 540]].forEach(([W, H]) => {
            m.ui.bnView = null;
            const all = new Recorder(W, H); P.draw(all, m, 1);
            const b = all.targets.filter((q) => q.key === 'p96button|dlpull')[0];
            assert(b, 'the Pull check button'); b.run();
            const q = draw(m, W, H);
            assert(/Engine oil/.test(q.all) && (/at full throttle/.test(q.all) || /Hold full throttle/.test(q.all)), q.all);
            assert(/READY|WAIT/.test(q.all), q.all);
            assert.strictEqual(/superknock events/.test(q.all), car !== 'b57', car + ': the Knock card only on a petrol engine');
            q.targets.filter((z) => z.key === 'p96button|dlpullback')[0].run();
            assert.strictEqual(m.ui.bnView, null);
        });
    }));
    {
        const m = new Model({ settings: { get: () => undefined, set() {} }, demo: () => false, live: () => true });
        m.live.torque = 200; m.live.rpm = 800;
        m.tick(3e6);
        m.ui.page = 'Bottleneck'; m.ui.bnView = 'pull';
        const q = draw(m, 1920, 720);
        assert(/No engine temperature/.test(q.all) && !/superknock/.test(q.all), q.all);
    }
    console.log('ok   the Pull check view fits, on every demo car and on a car that gives little (T780, T787)');
    process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
