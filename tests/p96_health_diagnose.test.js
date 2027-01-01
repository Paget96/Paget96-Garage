// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health's Diagnose (T5, the Diagnose app folded into Health): a line learned per condition, a sample far off it is an
 * anomaly only once it lasts, the third time it repeats, what went off first comes first, tests compared by the noise
 * rule, the made-up drive's fault found with the boost first, everything read back after a restart, nothing asked of a
 * unit, and the page draws. Plain node, Node 8 compatible:
 *
 *   node tests/p96_health_diagnose.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_health');
const DG = require(path.join(APP, 'diagnose'));
const M = require(path.join(APP, 'model'));

let n = 0, failed = 0;
function t(name, fn) {
    n++;
    try { fn(); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + (e && e.stack || e)); }
}

const channels = [{ id: 'x', minSpread: 1 }, { id: 'y', minSpread: 0.05 }, { id: 'z', minSpread: 1 }];
const mk = () => new DG.Analyser({ channels, checks: [{ id: 'xy', x: 'x', y: 'y', bucket: (v) => (v.z > 50 ? 'high' : 'low'), minSpread: 0.05 }] });
const noise = (i) => 0.01 * Math.sin(i * 1.7);

t('analyser: a line learned, an anomaly only once it lasts, per condition, the third time repeats', () => {
    const A = mk();
    let tm = 0;
    for (let i = 0; i < 300; i++) { tm += 100; A.push(tm, { x: 100 + (i % 50), y: 0.002 * (100 + (i % 50)) + noise(i), z: 10 }); }
    const st = A.state('xy');
    assert.ok(st.level === 'ok' && st.n >= DG.LEARN_N && Math.abs(st.expected - st.actual) < 0.03);
    assert.strictEqual(A.events.length, 0);
    A.push(tm += 100, { x: 120, y: 0, z: 10 });
    assert.strictEqual(A.events.length, 0, 'one sample far off is not yet an anomaly');
    for (let i = 0; i < 6; i++) A.push(tm += 100, { x: 120, y: 0, z: 10 });
    assert.ok(A.events.length === 1 && A.events[0].bucket === 'low' && A.events[0].peakZ < -4);
    assert.strictEqual(A.state('xy').level, 'odd');
    A.push(tm += 100, { x: 120, y: 0, z: 80 });
    assert.strictEqual(A.state('xy').level, 'learning', 'another condition learns on its own');
    const back = () => { for (let i = 0; i < 40; i++) A.push(tm += 100, { x: 100 + (i % 50), y: 0.002 * (100 + (i % 50)), z: 10 }); };
    back();
    for (let k = 0; k < 2; k++) { for (let i = 0; i < 8; i++) A.push(tm += 100, { x: 120, y: 0, z: 10 }); back(); }
    assert.ok(A.events.length === 3 && !A.events[1].repeat && A.events[2].repeat);
});

t('analyser: what went off first, the biggest mover, baselines saved and back, no drift against itself', () => {
    const A = mk();
    let tm = 0;
    for (let i = 0; i < 300; i++) { tm += 100; A.push(tm, { x: 100 + (i % 50), y: 0.002 * (100 + (i % 50)) + noise(i), z: 10 + noise(i) }); }
    for (let i = 0; i < 10; i++) A.push(tm += 100, { x: 120, y: 0, z: 10 });
    for (let i = 0; i < 10; i++) A.push(tm += 100, { x: 120, y: 0, z: 40 });
    const fm = A.firstMovers(tm, 30000).filter((m) => m.at !== null);
    assert.ok(fm[0].kind === 'check' && fm[0].id === 'xy' && fm.some((m) => m.id === 'z' && m.at > fm[0].at));
    assert.strictEqual(A.movers(tm, 2000)[0].id, 'z');
    const B = mk();
    B.restore(JSON.parse(JSON.stringify(A.snapshot())));
    B.push(tm += 100, { x: 120, y: 0.24, z: 10 });
    assert.strictEqual(B.state('xy').level, 'ok', 'a restored baseline judges at once');
    const H = A.healthy();
    assert.ok(H.xy.low.n >= DG.LEARN_N);
    assert.ok(Math.abs(A.drift(H, { xy: 120 })[0].spreads) < 1e-6);
    B.restore({ lines: { xy: { low: 'nonsense' } } });   // a damaged file: a fresh line, never a throw
    B.push(tm += 100, { x: 120, y: 0.24, z: 10 });
    assert.strictEqual(B.state('xy').level, 'learning');
});

t('tests compared: within the spread is the same, a clear rise better, a clear fall worse', () => {
    const pts = (f, nz) => { const o = []; for (let r = 1000; r < 6000; r += 20) o.push([r, f(r) + nz * Math.sin(r)]); return o; };
    let c = DG.compareTests({ points: pts((r) => r / 1000, 0.2) }, { points: pts((r) => r / 1000 + 0.05, 0.2) }, 8, true);
    assert.ok(c.verdict === 'same' && c.same === 8);
    c = DG.compareTests({ points: pts((r) => r / 1000, 0.05) }, { points: pts((r) => r / 1000 + 0.5, 0.05) }, 8, true);
    assert.ok(c.verdict === 'better' && c.better === 8);
    c = DG.compareTests({ points: pts((r) => r / 1000, 0.05) }, { points: pts((r) => r / 1000 - 0.5, 0.05) }, 8, true);
    assert.strictEqual(c.verdict, 'worse');
});

t('the made-up drive: the fault found each time, the boost first, kept, Freeze, a test with a held value, findings, read back', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'health-diag-'));
    try {
        const t0 = 1.7e12, d = new DG.Drive(t0), E = new DG.Diag({ fs, dir });
        let tm = t0;
        for (; tm < t0 + 1000000; tm += 100) E.sample(d.step(tm));
        const pull = E.caught.filter((c) => c.check === 'pull'), boost = E.caught.filter((c) => c.check === 'boost');
        assert.ok(pull.length >= 5 && boost.length >= 5, 'pull ' + pull.length + ', boost ' + boost.length);
        assert.strictEqual(E.caught.filter((c) => c.check !== 'pull' && c.check !== 'boost').length, 0, 'nothing else on a normal drive');
        const first = pull[0].movers.find((m) => m.kind === 'check');
        assert.ok(first && first.id === 'boost', 'first off: ' + (first && first.id));
        assert.ok(pull[0].data.gLong.length > 100 && pull[0].data.gLong[0][0] < -20000, 'its 30 s, from 25 s before');
        assert.ok(E.A.events.some((e) => e.repeat));
        const kept = JSON.parse(fs.readFileSync(path.join(dir, 'diagnose-caught.json'), 'utf8'));
        assert.strictEqual(kept.caught.length, E.caught.length);
        assert.ok(fs.existsSync(path.join(dir, 'diagnose.json')), 'the lines saved within 5 min');
        const fz = E.freeze(tm);
        assert.ok(fz.name === 'Freeze' && fz.data.speed.length > 100);
        E.testStart({ x: 'rpm', y: 'boost', hold: 'speed', band: 5 });
        for (let i = 0; i < 300; i++) E.sample(d.step(tm += 100));
        const T1 = E.testStop(tm);
        assert.ok(T1 && T1.points.length > 100 && T1.hold.broke && T1.name === 'Test 1');
        E.testStart({ x: 'rpm', y: 'boost', hold: 'none' });
        for (let i = 0; i < 300; i++) E.sample(d.step(tm += 100));
        assert.strictEqual(E.testStop(tm).name, 'Test 2');
        E.testStart({ x: 'rpm', y: 'boost', hold: 'none' });
        assert.strictEqual(E.testStop(tm), null, 'too short to keep');
        assert.ok(['better', 'same', 'worse'].indexOf(E.lastTwo().cmp.verdict) >= 0);
        const f = E.findings();
        assert.ok(f.length >= 2 && f.some((x) => x.what === 'Less boost than usual' && /^\d+ times$/.test(x.seen)) && f.some((x) => x.what === 'The car pulled less than usual'), f.map((x) => x.text).join(' / '));
        E.saveHealthy(tm);
        const E2 = new DG.Diag({ fs, dir });
        assert.ok(E2.tests.length === 2 && E2.caught.length === E.caught.length && Object.keys(E2.A.lines).length >= 3 && E2.healthyAt === tm);
        assert.ok(E.caught.length <= DG.CAUGHT_MAX);
        // kept by rule 2, with the steering angle read wrongly (F597): only what was learned of the steering goes
        const old = JSON.parse(fs.readFileSync(path.join(dir, 'diagnose.json'), 'utf8'));
        assert.ok(old.analyser.lines.steer && old.healthy.steer && old.analyser.lines.boost, 'the drive teaches the steering too');
        old.v = 2; old.analyser.fired['steer|40 km/h'] = 3;
        fs.writeFileSync(path.join(dir, 'diagnose.json'), JSON.stringify(old));
        const E4 = new DG.Diag({ fs, dir });
        assert.ok(!E4.A.lines.steer && !E4.healthy.steer && !('steer|40 km/h' in E4.A.fired), 'the steering starts again');
        assert.ok(E4.A.lines.boost && E4.healthy.boost && Object.keys(E4.A.fired).length >= 1 && E4.caught.every((x) => !x.old), 'the rest stays');
        fs.writeFileSync(path.join(dir, 'diagnose.json'), '{ not json');
        fs.writeFileSync(path.join(dir, 'diagnose.json.bak'), 'nor this');
        const E3 = new DG.Diag({ fs, dir });
        assert.ok(E3.tests.length === 0 && E3.caught.length === E.caught.length, 'a damaged file: starts learning again, the anomalies kept');
    } finally {
        fs.readdirSync(dir).forEach((x) => fs.unlinkSync(path.join(dir, x)));
        fs.rmdirSync(dir);
    }
});

t('demo: learned once, never saved, its pages full; nothing asked of a unit', () => {
    const now = Date.now(), d = DG.demoDiag(now), v = d.view(now);
    assert.ok(d.demo && v.checks.length === 5 && v.caught.length >= 3 && v.findings.length >= 2 && v.healthyAt && v.lastTwo);
    assert.ok(v.checks.some((c) => c.level === 'ok'));
    assert.strictEqual(DG.demoDiag(now + 1000), d, 'built once');
    assert.ok(d.lastT >= now + 900);
    const src = fs.readFileSync(path.join(APP, 'diagnose.js'), 'utf8');
    assert.ok(!/link\.|reader\.|readMany|sendTasu/.test(src));
    const main = fs.readFileSync(path.join(APP, 'main.js'), 'utf8');
    const block = main.slice(main.indexOf('const diagValues'), main.indexOf('const diagView'));
    assert.ok(block.length > 100 && !/link\.|reader\.read/.test(block));
    assert.ok(M.pagesFor({}, {}).indexOf(M.DIAG_PAGE) >= 0);
});

t('page: the demo draws the checks, what was found, what moved first and the findings', () => {
    const VIEW = require(path.join(APP, 'view'));
    const texts = [];
    const cv = new Proxy({ textScale: 1, w: 1600, h: 520, extra: 0 }, { get: (o, k) => {
        if (k in o) return o[k];
        if (k === 'text') return (x) => { texts.push(String(x)); return String(x).length * 8; };
        // a button is a cached layer (UI.actionRow): its word reaches this canvas as a measure, so those count as drawn
        if (k === 'textWidth') return (x, size) => { texts.push(String(x)); return String(x).length * (size || 16) * 0.5; };
        return () => 0;
    } });
    const now = Date.now();
    const S = { demo: true, caps: M.ALL_CAPS, diag: DG.demoDiag(now).view(now), values: {}, cards: [], score: {} };
    VIEW.draw(cv, S, { page: M.DIAG_PAGE, mode: 'main', values: {} }, new Proxy({}, { get: () => () => {} }), 0);
    const all = texts.join(' | ');
    ['Torque against forward g', 'Torque against boost', 'Freeze', 'Save as healthy', 'Start test'].forEach((w) => assert.ok(all.indexOf(w) >= 0, w + ' in ' + all));
    assert.ok(/Less boost than usual, 3000 rpm: seen \d+ times/.test(all) && /0\.\d+ g, usually 0\.\d+ g/.test(all) && /First: boost not as usual/.test(all) && !/REPEATS|spreads/.test(all), all);
    assert.strictEqual(VIEW.TABS[M.DIAG_PAGE], 'Diagnose');
});

/* ---------- Freeze and the healthy baseline (T795) ---------- */

const drive = (ms, o) => {
    const t0 = 1.7e12, d = new DG.Drive(t0), E = new DG.Diag(Object.assign({ demo: true }, o));
    let tm = t0;
    for (; tm < t0 + ms; tm += 100) E.sample(d.step(tm));
    return { E, d, end: tm - 100 };
};
t('Freeze: the full 30 s up to the tap, also after the engine stopped, nothing without a drive', () => {
    assert.strictEqual(new DG.Diag({ demo: true }).freeze(1.7e12), null, 'no drive yet');
    const r = drive(120000, { date: (x) => x + 5000 }), a = r.E.freeze(r.end), ms = a.data.speed.map((p) => p[0]);
    assert.ok(ms[0] <= -29700 && ms[ms.length - 1] >= -200 && ms.every((x) => x <= 0), ms[0] + ' to ' + ms[ms.length - 1]);
    assert.ok(a.from === -30000 && a.to === 0 && a.bucket === 'the last 30 s' && a.t === r.end + 5000, 'the date to show, not the clock that only goes on');
    assert.ok(a.movers.every((m) => m.at <= 0));
    // the engine stopped four minutes ago: the drive's last 30 s, once however often it is tapped
    const b = r.E.freeze(r.end + 240000);
    assert.ok(b.bucket === 'before the engine stopped' && b.data.speed.length === a.data.speed.length);
    r.E.freeze(r.end + 250000);
    assert.strictEqual(r.E.caught.filter((c) => c.check === 'freeze').length, 1);
    assert.strictEqual(r.E.freeze(r.end + 11 * 60000), null, 'too old to be the moment');
});
t('Freeze: a full list drops what Health found first, the last 8 of the driver\'s own stay', () => {
    const E = new DG.Diag({ demo: true }), put = (check, i) => E._keep({ id: check + i, check: check, t: i });
    for (let i = 0; i < 10; i++) put('freeze', i);
    for (let i = 0; i < 40; i++) put('pull', i);
    const own = E.caught.filter((c) => c.check === 'freeze');
    assert.strictEqual(E.caught.length, DG.CAUGHT_MAX);
    assert.deepStrictEqual(own.map((c) => c.t), [2, 3, 4, 5, 6, 7, 8, 9]);
    assert.strictEqual(own.length, DG.FREEZE_KEEP);
    assert.strictEqual(E.caught[E.caught.length - 1].t, 39, 'the newest is there');
});
t('the healthy baseline: not saved with nothing learned, then says what moved since and draws it', () => {
    const E = new DG.Diag({ demo: true });
    assert.strictEqual(E.saveHealthy(1), false);
    assert.ok(E.health() === null && !E.healthyAt);
    const r = drive(300000);
    assert.strictEqual(r.E.saveHealthy(r.end), true);
    const h = r.E.health();
    assert.ok(h.at === r.end && h.moved.length === 0 && h.same > 0, JSON.stringify(h));
    r.E.drift = () => [{ check: 'oil', spreads: 2.4 }, { check: 'boost', spreads: -3.1 }, { check: 'pull', spreads: 0.2 }];
    const m = r.E.health();
    assert.deepStrictEqual([m.same, m.moved.map((x) => x.check)], [1, ['boost', 'oil']]);
    const VIEW = require(path.join(APP, 'view')), day = M.dayMonthYear(r.end);
    assert.deepStrictEqual(VIEW.healthLine({ health: m }), ['Since healthy on ' + day + ': ' + DG.CK.boost.name + ' moved away, 1 more too', 'warm']);
    assert.deepStrictEqual(VIEW.healthLine({ health: h }), ['As when healthy on ' + day, 'ok']);
    assert.ok(/nothing to compare yet/.test(VIEW.healthLine({ health: { at: r.end, same: 0, moved: [] } })[0]));
    assert.ok(/^No healthy baseline yet/.test(VIEW.healthLine({ health: null })[0]));
});
t('a Freeze\'s Timeline runs from -30 s to the tap', () => {
    const VIEW = require(path.join(APP, 'view')), r = drive(120000), it = r.E.freeze(r.end), texts = [];
    const cv = new Proxy({ textScale: 1, w: 1600, h: 520, extra: 0 }, { get: (o, k) => (k in o ? o[k] : k === 'text' ? (x) => { texts.push(String(x)); return String(x).length * 8; }
        : k === 'textWidth' ? (x, size) => String(x).length * (size || 16) * 0.5 : () => 0) });
    VIEW.draw(cv, { demo: true, caps: M.ALL_CAPS, diag: r.E.view(r.end), values: {}, cards: [], score: {} },
        { page: M.DIAG_PAGE, mode: 'main', values: {}, diagSel: VIEW.diagKey(it) }, new Proxy({}, { get: () => () => {} }), 0);
    ['-30 s', '-15 s', 'the moment', 'Freeze, the last 30 s'].forEach((w) => assert.ok(texts.indexOf(w) >= 0, w + ' in ' + texts.join(' | ')));
    assert.ok(texts.indexOf('+5 s') < 0);
});

/* ---------- the Timeline, the test's choices, the report (I489) ---------- */

t('lanes: what went off first, then the value it follows, then what moved, each with room and its own start', () => {
    const line = (f) => { const a = []; for (let ms = -25000; ms <= 5000; ms += 200) a.push([ms, f(ms)]); return a; };
    const it = { id: 1, t: 1, check: 'boost', data: { boost: line((ms) => (ms > -600 ? 0.2 : 0.9)), torque: line(() => 300), rpm: line((ms) => 2000 + ms / 25), oil: line(() => 90), gear: [[0, 3]] },
        movers: [{ kind: 'channel', id: 'rpm', at: -2000 }, { kind: 'check', id: 'boost', at: -500 }] };
    const l = DG.lanes(it, 4);
    assert.deepStrictEqual(l.map((x) => x.id), ['boost', 'torque', 'rpm', 'oil']);     // one gear reading draws no line
    assert.strictEqual(l[0].at, -500); assert.strictEqual(l[1].at, null); assert.strictEqual(l[2].at, -2000);
    assert.ok(l[1].hi > l[1].lo, 'a still value has a scale too');
    assert.strictEqual(DG.laneAt(l[0], 0), 0.2);
    assert.strictEqual(DG.laneAt({ pts: [[-9000, 5]] }, 0), null, 'an old value is not the value then');
    assert.deepStrictEqual(DG.lanes(null, 4), []);
    // a freeze has no check of its own; the steering stands for the turn it asks for
    assert.deepStrictEqual(DG.lanes({ check: 'freeze', data: { oil: line(() => 90), speed: line((ms) => ms / 1000) }, movers: [] }, 4).map((x) => x.id), ['speed', 'oil']);
    assert.strictEqual(DG.lanes({ check: 'steer', data: { gLat: line(() => 0), steer: line(() => 0) }, movers: [] }, 4)[1].id, 'steer');
});
t('the garage test: Health\'s own by default, never a value against itself or held while it changes', () => {
    assert.deepStrictEqual(DG.testOf(undefined), DG.TEST);
    assert.deepStrictEqual(DG.testOf({ x: 'nope', y: 7, hold: 'constructor' }), DG.TEST);
    DG.TEST_X.forEach((x) => DG.TEST_Y.forEach((y) => Object.keys(DG.TEST_HOLD).forEach((h) => {
        const p = DG.testOf({ x: x, y: y, hold: h });
        assert.ok(p.x !== p.y && p.hold !== p.x && p.hold !== p.y, JSON.stringify(p));
    })));
    assert.deepStrictEqual(DG.pickTest(null, 'y', 'rpm'), { x: 'speed', y: 'rpm', hold: 'oil' });     // the new choice stays
    assert.deepStrictEqual(DG.pickTest(null, 'x', 'boost').x, 'boost');
    assert.strictEqual(DG.pickTest({ x: 'speed', y: 'gLong', hold: 'gear' }, 'hold', 'speed').hold, 'gear');
});
t('two tests of a value where more is not better say higher or lower; a hold that broke is told', () => {
    const d = new DG.Diag({ demo: true });
    const run = (add, oil) => { d.lastT = 0; d.testStart(DG.testOf({ x: 'rpm', y: 'coolant', hold: 'outside' })); d.test.hold.start = 20; for (let i = 0; i < 80; i++) d._testSample({ t: i * 100, rpm: 1000 + i * 40, coolant: 90 + add, outside: oil }); return d.testStop(1); };
    run(0, 20); run(6, 20);
    assert.ok(d.findings().some((f) => /coolant by engine speed\): higher\.$/.test(f.text) && f.level === 'ok'), JSON.stringify(d.findings()));
    run(0, 30);
    assert.ok(d.findings().some((f) => /outside did not stay where it was/.test(f.text) && f.level === 'warm'));
    assert.ok(d.lines(2).length === 2 && d.lines().every((l) => /^Diagnose: /.test(l)));
    assert.deepStrictEqual(new DG.Diag({ demo: true }).lines(), []);
});
t('page: a tap on a kept moment draws its Timeline, Start test asks what to compare', () => {
    const VIEW = require(path.join(APP, 'view')), now = Date.now(), g = DG.demoDiag(now).view(now);
    const drawn = (more) => {
        const texts = [], keys = [];
        const cv = new Proxy({ textScale: 1, w: 1600, h: 520, extra: 0 }, { get: (o, k) => (k in o ? o[k] : k === 'text' ? (x) => { texts.push(String(x)); return String(x).length * 8; }
            : k === 'textWidth' ? (x, size) => { texts.push(String(x)); return String(x).length * (size || 16) * 0.5; } : k === 'target' ? (x, y, w, h, fn, id) => { keys.push([id, fn]); } : () => 0) });
        const got = [], A = new Proxy({}, { get: (o, k) => function () { got.push([k].concat(Array.from(arguments))); } });
        // (the black look: every list is under the finger, so the page is drawn again further down its lists until all of it was seen)
        const UIK = require(path.join(__dirname, '..', 'lib', 'ui')), lists = ['diagfound', 'diag|checks', 'diag|setup'].concat(more.diagSel ? ['diag|lanes|' + more.diagSel] : []);
        for (let y = 0; y <= 2400; y += 300) { lists.forEach((k) => UIK.scrollTo(k, y)); VIEW.draw(cv, { demo: true, caps: M.ALL_CAPS, diag: g, values: {}, cards: [], score: {} }, Object.assign({ page: M.DIAG_PAGE, mode: 'main', values: {} }, more), A, 0); }
        lists.forEach((k) => UIK.scrollTo(k, 0));
        return { all: texts.join(' | '), keys: keys, got: got };
    };
    const one = drawn({}), key = one.keys.filter((k) => /^diagc\|/.test(k[0]))[0][0].slice(6);
    one.keys.filter((k) => k[0] === 'diagc|' + key)[0][1]();
    assert.deepStrictEqual(one.got.pop(), ['diagSel', key]);
    const tl = drawn({ diagSel: key });
    ['the moment', 'Back to the checks', 'Boost', 'Engine torque'].forEach((w) => assert.ok(tl.all.indexOf(w) >= 0, w + ' in ' + tl.all));
    const set = drawn({ diagSetup: true });
    ['You change', 'What answers', 'Must stay the same', 'Start', 'Cancel'].forEach((w) => assert.ok(set.all.indexOf(w) >= 0, w + ' in ' + set.all));
    assert.ok(!set.keys.some((k) => k[0] === 'diagp|y|rpm') && set.keys.some((k) => k[0] === 'diagp|y|kW'));
});

console.log((n - failed) + ' of ' + n + ' passed');
if (failed) process.exit(1);
