// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health, what his car showed on 2026-12-23: a clear the engine unit refused, a list read with the engine running, the
 * misfires' words, which app a "node" process is, and a list that follows the iDrive controller. Plain node:
 *   node tests/p96_health_clear.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_health');
const M = require(path.join(APP, 'model')), VIEW = require(path.join(APP, 'view')), MF = require(path.join(APP, 'misfires')), DG = require(path.join(APP, 'diagnose'));
const { HealthLink } = require(path.join(APP, 'diaglink'));
const UI = require('../lib/ui'), Running = require('../kit/runtime/running'), HU = require(path.join(APP, 'headunit'));
const tests = [];
const test = (n, f) => tests.push([n, f]);
const main = fs.readFileSync(path.join(APP, 'main.js'), 'utf8');

async function linkOf(answer) {
    const fake = { proxy: async () => ({}), on: async () => {}, onAvailable: async (p, fn) => fn(true), call: async () => 'NO_ERROR' };
    const link = new HealthLink(fake, { info() {}, warn() {}, error() {} }, { engineStopped: () => true, notNowWait: 5, takeWait: 5 });
    await link.init();
    link.setShown(true);
    const sent = [];
    link._send = async (kind, a, sid, data) => { sent.push([a, sid, data[0]]); return answer(a, sid, data, sent); };
    return { sent, link, clear: (units) => link.clearFaults(link.grant('clear', { confirmed: true, reportSaved: true }), units) };
}
test('the engine unit answers code 22: asked again after a wait, always back in the default session, and every answer kept', async () => {
    let l = await linkOf((a, sid, d) => (sid === 0x10 ? [0x50, d[0]] : a === 0x12 ? [0x7F, 0x14, 0x22] : [0x54]));
    let r = await l.clear([0x12, 0x60]);
    assert.deepStrictEqual(r.cleared, [0x60]);
    assert.deepStrictEqual(r.failed, [{ addr: 0x12, why: 'code 22: conditions not right' }]);
    assert.deepStrictEqual(r.tries[0x12], ['22', 'x22', '22', 'x22', '22', 'x22']);
    const s12 = l.sent.filter((q) => q[0] === 0x12);
    assert.deepStrictEqual(s12[s12.length - 1], [0x12, 0x10, 0x01], 'the last request puts it back');
    assert.strictEqual(s12.filter((q) => q[1] === 0x10 && q[2] === 3).length, s12.filter((q) => q[1] === 0x10 && q[2] === 1).length);
    // it gives in on the second round: cleared
    let n = 0;
    l = await linkOf((a, sid, d) => (sid === 0x10 ? [0x50, d[0]] : ++n < 3 ? [0x7F, 0x14, 0x22] : [0x54]));
    r = await l.clear([0x12]);
    assert.deepStrictEqual([r.cleared, r.tries[0x12]], [[0x12], ['22', 'x22', '54']]);
    // any other unit is not asked for minutes
    l = await linkOf((a, sid, d) => (sid === 0x10 ? [0x50, d[0]] : [0x7F, 0x14, 0x22]));
    r = await l.clear([0x60]);
    assert.deepStrictEqual(r.tries[0x60], ['22', 'x22']);
});
test('a unit whose request the car did not take is asked again after the others, and the reason is kept in words', async () => {
    // his car, 2026-12-23 evening: the engine unit given up after one request the busy link turned away
    let n = 0;
    const busy = () => { throw new Error('transport refused: APP_REQUEST_TEMPORARILY_NOT_ACCEPTED'); };
    let l = await linkOf((a) => (a === 0x12 && ++n < 3 ? busy() : [0x54]));
    let r = await l.clear([0x12, 0x60]);
    assert.deepStrictEqual([r.cleared, r.failed, r.tries[0x12]], [[0x12, 0x60], [], ['!busy', '!busy', '54']]);
    assert.deepStrictEqual(l.sent.map((q) => q[0]), [0x12, 0x60, 0x12, 0x12], 'the others first, and a cleared one never again');
    // never taken: three times in all, then it says why
    l = await linkOf(busy);
    r = await l.clear([0x12]);
    assert.strictEqual(l.sent.length, 3);
    assert.deepStrictEqual(r.failed, [{ addr: 0x12, why: 'the car was busy with other requests' }]);
    // the unit said 22, then the link was busy: what the unit said stays the reason, and it is still asked again
    l = await linkOf((a, sid) => (sid === 0x10 ? busy() : [0x7F, 0x14, 0x22]));
    r = await l.clear([0x12]);
    assert.deepStrictEqual(r.failed, [{ addr: 0x12, why: 'code 22: conditions not right' }]);
    assert.strictEqual(l.link.clearing, null);
});
test('while a clear runs Health reads nothing itself, and the other apps are told to wait the whole time', async () => {
    const Claim = require('../kit/runtime/link_claim'), was = Claim.touch;
    let touched = 0, done, read = 0;
    Claim.touch = () => { touched++; };
    try {
        const l = await linkOf(() => new Promise((res) => { done = () => res([0x54]); }));
        const c = l.clear([0x60]);
        const p = l.link._calm(() => { read++; return 'x'; });
        await new Promise((res) => setTimeout(res, 1200));
        assert.strictEqual(read, 0); assert.ok(touched >= 3, String(touched));
        done(); await c;
        assert.strictEqual(await p, 'x'); assert.strictEqual(l.link._calm(() => 'now'), 'now');
        const t = touched; await new Promise((res) => setTimeout(res, 700)); assert.strictEqual(touched, t, 'the claim ends with the clear');
    } finally { Claim.touch = was; }
});
test('a scan, one unit, the permanent faults and the kept values wait for a clear too, and a clear lets a read end first', async () => {
    const l = await linkOf((a, sid) => new Promise((res) => setTimeout(() => res(sid === 0x14 ? [0x54] : [0x7F, sid, 0x11]), 150)));
    const fake = l.link._send; delete l.link._send;            // the real _send, only what goes out is made up
    l.link.opts.car = (a, sid, data) => fake('', a, sid, data);
    const first = l.link.readFaultsOf(0x60, 0x0D);
    const c = l.clear([0x12, 0x60]);
    await new Promise((res) => setTimeout(res, 20));
    const later = [l.link.readFaultsOf(0x12, 0x0D), l.link.readPermanent(), l.link.readContext(0x12, '1F0104')];
    await first; await c; await Promise.all(later);
    const sids = l.sent.map((q) => q[1]);
    assert.deepStrictEqual(sids.slice(0, 3), [0x19, 0x14, 0x14], 'the read that was there, then only the clear: ' + sids);
    assert.ok(sids.length >= 6 && sids.slice(3).every((q) => q !== 0x14));
    assert.strictEqual(l.link.going.size, 0);
});
test('Readiness: the particulate filter by its name, what the engine unit counted since its last clear, and an earlier drive said', () => {
    // his photo, 21:08: misfire, fuel, components, catalyst, filter, oxygen sensors, heaters, VVT; catalyst and sensors not ready
    const r01 = M.parseReadiness([0x41, 0x01, 0, 0x07, 0xF1, 0x21], 1), r41 = M.parseReadiness([0x41, 0x41, 0, 0x07, 0xB1, 0xB1], 0x41, 'spark');
    const r = M.readiness(r01, r41);
    assert.deepStrictEqual(r.rows.filter((q) => !q.complete).map((q) => q.key), ['catalyst', 'o2']);
    assert.ok(r.rows.some((q) => q.key === 'gpf' && q.name === 'Gasoline particulate filter' && q.complete));
    assert.strictEqual(M.parseSinceClear([0x41, 0x31, 0x01, 0x9C], 0x31), 412);
    assert.strictEqual(M.parseSinceClear([0x41, 0x30, 0x1F], 0x30), 31);
    assert.strictEqual(M.parseSinceClear([0x7F, 0x01, 0x12], 0x31), null);
    assert.strictEqual(M.parseSinceClear(null, 0x4E), null);
    assert.strictEqual(M.sinceClearText({ km: 412, min: 560, warm: 1 }, {}), '412 km, 9 h 20 min');
    assert.strictEqual(M.sinceClearText({ min: 5, warm: 1 }, {}), '5 min, 1 warm-up');
    assert.strictEqual(M.sinceClearText({ km: 0, min: 0 }, {}), '0 km, 0 min');
    assert.strictEqual(M.sinceClearText(null), '');
});
test('the result says what to do about code 22, by whether the ignition was on, and nothing about it without one', () => {
    const f = [{ addr: 0x12, why: 'code 22: conditions not right' }];
    assert.ok(/The ignition was off/.test(VIEW.clearedText([], f, false, [], 5)));
    assert.ok(/does not say which condition/.test(VIEW.clearedText([], f, false, [], 7)));
    assert.ok(!/ignition|condition/.test(VIEW.clearedText([], [{ addr: 0x40, why: 'no answer' }], false, [], 5)));
});
test('Clear waits for a list that is still true: read with the engine running, or with the ignition off', () => {
    const s = (o) => M.clearStop(o), t = (o) => (s(o) || {}).title;
    assert.strictEqual(s({ ran: false, running: false, car: 7, scanCar: 7 }), null);
    assert.strictEqual(s({}), null, 'a car that tells no state is not held back');
    assert.strictEqual(t({ ran: true, car: 7, scanCar: 10 }), 'Read the faults again first');
    assert.ok(!s({ ran: true, car: 7 }).anyway, 'never past a list read with the engine running');
    assert.ok(/The ignition is off too/.test(s({ ran: true, car: 5 }).text) && !/ignition/.test(s({ ran: true, car: 7 }).text));
    assert.deepStrictEqual([t({ running: true, ran: true }), s({ running: true }).running], ['The engine is running', true]);
    assert.ok(t({ car: 5, scanCar: 5 }) === 'The ignition is off' && s({ car: 5 }).anyway);
    assert.strictEqual(t({ car: 7, scanCar: 5 }), 'Read the faults again first');
    // wired: the engine marks the list, a scan clears the mark, askClear asks before its list of units is shown
    assert.ok(/ranSinceStart = true; ranSinceScan = true;/.test(main) && /if \(done\) \{ ranSinceScan = live\.rpm > 0 && !engineStopped\(\); scanCar = carState; \}/.test(main));
    const ask = main.slice(main.indexOf('askClear: (anyway)'), main.indexOf('askClear: (anyway)') + 6000);
    assert.ok(ask.indexOf('M.clearStop(') > 0 && ask.indexOf('M.clearStop(') < ask.indexOf('doClearInfo'), 'before anything can be cleared');
});
test('Faults has a Read again button, and says it reads while it does', () => {
    const drawn = (reading) => {
        const texts = [], keys = [];
        const cv = new Proxy({ textScale: 1, w: 1600, h: 520, extra: 0 }, { get: (o, k) => (k in o ? o[k] : k === 'text' ? (x) => { texts.push(String(x)); return String(x).length * 8; }
            : k === 'textWidth' ? (x, size) => String(x).length * (size || 16) * 0.5 : k === 'target' ? (x, y, w, h, fn, id) => keys.push([id, x, w, fn]) : () => 0) });
        const S = M.derive(Object.assign(require(path.join(APP, 'demo')).state(Date.now()), { at: Date.now() }), {}, () => ''), got = [];
        S.reading = reading;
        VIEW.draw(cv, S, { page: 1, mode: 'main', values: {} }, new Proxy({}, { get: (o, k) => function () { got.push(k); } }), 0);
        return { texts, keys, got };
    };
    const d = drawn(false), k = d.keys.filter((q) => q[0] === 'readagain')[0];
    assert.ok(k, d.keys.map((q) => q[0]).join());
    k[3](); assert.deepStrictEqual(d.got.slice(-1), ['readAgain']);
    assert.ok(/dialogButton\(cv, bx, by, S\.reading \? 'Reading\.\.\.' : 'Read again', null\)/.test(fs.readFileSync(path.join(APP, 'view.js'), 'utf8')) && drawn(true).keys.length);
    const row = d.keys.filter((q) => ['save', 'readagain', 'clear', 'nowords'].indexOf(q[0]) >= 0).sort((a, b) => a[1] - b[1]);
    row.forEach((q, i) => assert.ok(!i || row[i - 1][1] + row[i - 1][2] <= q[1], 'the buttons do not touch'));
});

test('misfires: what Health saw itself points at a cylinder also when the rest came while it was closed', () => {
    const now = 1e12, e = (cyl, n, away, i) => ({ t: now - i * 3600000, cyl: cyl, n: n, away: away, drive: i });
    const p = MF.pattern([e(1, 9, true, 1), e(2, 8, true, 2), e(3, 2, false, 3), e(3, 2, false, 4), e(3, 2, false, 5), e(4, 9, true, 6)], now);
    assert.strictEqual(p.cyl, 3); assert.ok(/those Health saw itself were mostly cylinder 3/.test(p.words), p.words);
    const q = MF.pattern([e(1, 9, true, 1), e(2, 8, true, 2), e(3, 2, false, 3), e(4, 2, false, 4)], now);
    assert.strictEqual(q.cyl, null, 'too few to say');
});

test('an event is told in Russian to the last sentence', () => {
    const EV = require(path.join(APP, 'events')), I = require('../kit/runtime/i18n');
    I.setLanguage('ru');
    try {
        const at = [{ rpm: 2200, load: 40, gear: 3, coolant: 90 }, { rpm: 800, coolant: 90 }, { rpm: 5000, load: 90, gear: 3, coolant: 90, lambda: 0.8 }, { rpm: 900, coolant: 20 }, { rpm: 2200, coolant: 108, lambda: 1.2 }, { rpm: 3000, load: 85, coolant: 90 }];
        ['misfire', 'knock', 'lean', 'rich', 'rail', 'hot'].forEach((kind) => at.forEach((a) => [[], [{ rpm: 1000, knock: 3 }]].forEach((before) => [2, 20].forEach((n) => {
            const e = { kind: kind, cyl: 3, n: n, at: a, t: 9, before: before, peak: 4 }, w = VIEW.eventWords(EV.describe(e, [{ kind: 'misfire', cyl: 3, t: 1 }]));
            assert.ok(!/[A-Za-z]{2}/.test(w.replace(/Health/g, '').replace(/°C/g, '')), w);
        }))));
    } finally { I.setLanguage('en'); }
});

test('Diagnose: a healthy turbo that answers late on every pull is not a find; a leak is', () => {
    // 1 Hz pulls with the boost up to 1.2 s behind the torque, the way a real one comes in
    const run = (leak) => {
        const d = new DG.Diag({ demo: true }); let t = 1.7e12, seed = 7, boost = 0;
        const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        for (let k = 0; k < 260; k++) {
            const top = 180 + rnd() * 160, rpm0 = 1700 + rnd() * 1500;
            for (let i = 0; i < 60; i++, t += 100) {
                const tq = i < 40 ? top * Math.min(1, i / 6) : 20, want = Math.max(0, tq / 400) * 1.0 * (leak && k > 200 ? 0.55 : 1);
                boost += (want - boost) * 0.12;
                d.sample({ t: t, rpm: rpm0 + i * 8, speed: 70 + i * 0.1, gear: 5, torque: tq, boost: boost + (rnd() - 0.5) * 0.02, coolant: 90, oil: 95 });
            }
        }
        return d.view(t).caught.filter((c) => c.check === 'boost' && !c.old);
    };
    assert.strictEqual(run(false).length, 0);
    assert.ok(run(true).length > 0, 'a real loss is still found');
});

test('which app a node process is: its own mark, only while that process lives; the rest by the script they run', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'garage-run-'));
    try {
        assert.ok(Running.mark('p96_health', { dir: dir }));
        assert.strictEqual(Running.ids(null, dir)[process.pid], 'p96_health');
        fs.writeFileSync(path.join(dir, String(process.pid)), 'p96_health 1');
        assert.deepStrictEqual(Running.ids(null, dir), {}, 'the number belongs to another process now');
        assert.strictEqual(Running.mark('p96_health', { dir: '/proc/nowhere' }), false);
        assert.strictEqual(Running.mark('../x', { dir: dir }), false);
        assert.deepStrictEqual(Running.ids(null, dir + '/none'), {});
    } finally { fs.rmdirSync ? fs.readdirSync(dir).forEach((f) => fs.unlinkSync(path.join(dir, f))) : 0; fs.rmdirSync(dir); }
    const cmd = { 5: 'node\0/opt/idrive/oap_1234/start.js', 7: 'node\0/opt/idrive/oap_99/start.js', 9: 'node\0--max-old-space-size=64\0/opt/connected/voicepilot/index.js', 11: 'node\0/opt/x/oap_7/player/main.js' };
    const files = { '/proc/stat': 'cpu  1 0 0 9 0 0 0 0\n', '/proc/meminfo': 'MemTotal: 4096000 kB\nMemAvailable: 2048000 kB\n', '/proc/uptime': '7200 1' };
    Object.keys(cmd).forEach((p) => { files['/proc/' + p + '/stat'] = p + ' (node) S 1 1 1 0 -1 4 0 0 0 0 10 0 0 0 20 0 1 0 ' + p + '00 1000000 25600 1 1 1'; files['/proc/' + p + '/cmdline'] = cmd[p] + '\0'; });
    const fake = { readFileSync(p) { if (p in files) return files[p]; throw new Error('ENOENT'); }, readdirSync() { return Object.keys(cmd); } };
    let marks = {};
    const h = new HU.HeadUnit(null, { fs: fake, os: { cpus: () => [1], loadavg: () => [1, 1, 1] }, pid: 7, running: () => marks });
    let d = h.read(0);
    assert.deepStrictEqual(d.apps.map((a) => a.name).sort(), ['App (node)', 'Health', 'player (node)', 'voicepilot (node)'], 'one row each');
    marks = { 5: 'p96_datalog' };
    d = h.read(10000);
    assert.deepStrictEqual(d.apps.filter((a) => a.ours).map((a) => a.name).sort(), ['Datalog', 'Health'], 'an app that says who it is later is named too');
});

test('a list longer than its room follows the iDrive controller, row after row, to the last one and back', () => {
    let clock = 1e6; const real = Date.now; Date.now = () => clock;
    try {
        const disp = { focusKey: null }, rows = 20, Z = UI.ZOOM || 1;       // the targets stand on the screen in its own pixels
        UI.look.disp = disp;
        const frame = () => {
            const r = { targets: [] }, cv = new Proxy({ __raw: r, textScale: 1 }, { get: (o, k) => (k in o ? o[k] : () => 0) });
            const sc = UI.scroller(cv, 'test-knob', 0, 100, 300, 300, rows * 64);
            sc.begin();
            for (let i = 0; i < rows; i++) { const y = 100 + i * 64 - sc.off; if (y + 64 > 100 && y < 400) r.targets.push({ x: 0, y: y * Z, w: 300, h: 60 * Z, key: 'r|' + i, run() {} }); }
            sc.end();
            return r.targets;
        };
        const settle = () => { let t; for (let i = 0; i < 90; i++) { clock += 33; t = frame(); } return t; };
        let t = settle(), at = 0;
        const turn = (step) => {
            const i = t.findIndex((q) => q.key === 'r|' + at), next = t[i + step];
            assert.ok(i >= 0 && next, 'the next row is there from ' + at);
            at = Number(next.key.slice(2)); disp.focusKey = 'tgt:' + next.key; t = settle();
            const q = t.filter((x) => x.key === next.key)[0];
            assert.ok(q && Math.abs(q.h - 60 * Z) < 0.01, 'row ' + at + ' is whole');
        };
        disp.focusKey = 'tgt:r|0'; t = settle();
        for (let i = 0; i < rows - 1; i++) turn(1);
        assert.strictEqual(at, rows - 1);
        for (let i = 0; i < rows - 1; i++) turn(-1);
        assert.strictEqual(at, 0);
    } finally { Date.now = real; UI.look.disp = null; }
});

(async () => {
    let bad = 0;
    for (const [n, f] of tests) { try { await f(); console.log('ok   ' + n); } catch (e) { bad++; console.log('FAIL ' + n + '\n' + (e && e.stack || e)); } }
    console.log(tests.length + ' tests, ' + bad + ' failed');
    if (bad) process.exit(1);
})();
