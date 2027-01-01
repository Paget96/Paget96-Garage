'use strict';
// The boost on the screen follows the car (it came 1 to 2 s late): what was read is handed over at once, the values
// asked on their own take turns with the shared request, and the link carries no more than before.
// Run: node tests/p96_datalog_live.test.js
const assert = require('assert');
const { DmeReader, DIDS } = require('../apps/p96_datalog/dme');
const { RunLog } = require('../apps/p96_datalog/runs');
const GL = require('../apps/p96_datalog/glide');

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn) => { const t0 = process.hrtime(); while (!fn()) { if (process.hrtime(t0)[0] >= 5) return false; await wait(2); } return true; };

/** An engine unit: every identifier answered in its own length, the ones in `gone` left out; notes every request, never two at once. */
function unit(o) {
    o = o || {};
    const u = { log: [], open: 0, most: 0, stats: o.stats };
    const go = (kind, dids, uds) => {
        u.log.push({ kind, dids }); u.open++; u.most = Math.max(u.most, u.open);
        return new Promise((res) => setTimeout(() => { u.open--; res(uds); }, o.ms || 3));
    };
    const hex = (d) => d.toString(16).toUpperCase().padStart(4, '0');
    u.readMany = (t, dids) => {
        const out = [0x62];
        dids.filter((d) => (o.gone || []).indexOf(hex(d)) < 0).forEach((d) => out.push.apply(out, [d >> 8, d & 255].concat((DIDS[hex(d)] || {}).bytes === 1 ? [0x30] : [0x30, 0x00])));
        return go('many', dids.map(hex), out);
    };
    u.read = (t, d, ms) => { u.lastMs = ms; return go('one', [hex(d)], (o.gone || []).indexOf(hex(d)) >= 0 ? [0x7F, 0x22, 0x31] : [0x62, d >> 8, d & 255, 0x30, 0x00]); };
    u.physical = (t, sid, data, ms) => { u.lastMs = ms; return go('obd', [sid].concat(data), [0x7F, sid, 0x12]); };
    u.cancel = () => {};
    return u;
}

test('what the shared request read is handed over before anything else is asked', async () => {
    const u = unit({ gone: ['5889', '58EF'] });
    const at = [];
    const dme = new DmeReader(u, { gapMs: 1, petrol: () => true, onValues: (v) => { if (v.manifold != null) at.push(u.log.length); } });
    dme.start();
    await until(() => u.log.length > 60);
    dme.stop();
    const shared = u.log.map((r, i) => (r.kind === 'many' && r.dids[0] !== undefined && r.dids.indexOf('4A2D') >= 0 ? i + 1 : 0)).filter(Boolean);
    assert(at.length > 20, 'boosts: ' + at.length);
    at.forEach((n, i) => assert.strictEqual(n, shared[i], 'boost ' + i + ' came ' + (n - shared[i]) + ' requests late'));
});

test('the values asked on their own take turns: never two in a row, never two requests at once', async () => {
    const u = unit({ gone: ['5889', '58EF', '554C'] });
    const dme = new DmeReader(u, { gapMs: 1, petrol: () => true, onValues: () => {} });
    dme.start();
    await until(() => u.log.length > 80);
    dme.stop();
    const fast = u.log.map((r) => r.kind === 'many' && r.dids.indexOf('4A2D') >= 0);
    assert(fast.some((f) => !f), 'the others are asked');
    for (let i = 1; i < fast.length; i++) assert(fast[i] || fast[i - 1], 'two slow ones in a row at ' + i);
    assert.strictEqual(u.most, 1);
});

test('the target and the pedal are in every shared request once the unit gave them, at most 8 identifiers', async () => {
    const u = unit();
    const dme = new DmeReader(u, { gapMs: 1, onValues: () => {} });
    dme.start();
    await until(() => u.log.filter((r) => r.kind === 'many').length > 12);
    dme.stop();
    const many = u.log.filter((r) => r.kind === 'many' && r.dids.indexOf('4A2D') >= 0).map((r) => r.dids);
    many.slice(4).forEach((d) => {
        ['4AB0', '5814', '5891'].forEach((k) => assert(d.indexOf(k) >= 0, k + ' missing: ' + d));
        assert(d.length <= 8 && new Set(d).size === d.length, String(d));
    });
});

test('a unit without the target is never asked for it in the other requests', async () => {
    const u = unit({ gone: ['4AB0'] });
    const dme = new DmeReader(u, { gapMs: 1, onValues: () => {} });
    dme.start();
    await until(() => u.log.filter((r) => r.kind === 'many').length > 12);
    dme.stop();
    u.log.filter((r) => r.kind === 'many' && r.dids.length < 8).forEach((r) => assert(r.dids.indexOf('4AB0') < 0, String(r.dids)));
});

test('stop() sends nothing more and lets go of what waits for its turn', async () => {
    const u = unit({ gone: ['5889', '58EF'] });
    const dme = new DmeReader(u, { gapMs: 1, petrol: () => true, onValues: () => {} });
    dme.start();
    await until(() => dme.turns.length > 0 && u.log.length > 5);
    dme.stop();
    const n = u.log.length;
    assert.strictEqual(dme.turns.length, 0);
    assert.strictEqual(await dme.side.read(0x12, 0x1234, 1500), undefined, 'one asked after stop() is not sent');
    await wait(40);
    assert.strictEqual(u.log.length, n);
    dme.start();                       // and it reads again
    assert(await until(() => u.log.length > n + 20));
    dme.stop();
});

test('a silent value asked on its own gets a shorter wait once the pace of the link is known, a long one its own', async () => {
    const go = async (stats, ms) => { const u = unit({ stats }); await new DmeReader(u, {}).side.read(0x12, 1, ms); return u.lastMs; };
    assert.strictEqual(await go({ ms: 400, timed: 10 }, 1500), 1500, 'too few answers');
    assert.strictEqual(await go({ ms: 8000, timed: 100 }, 1500), 800);
    assert.strictEqual(await go({ ms: 30000, timed: 100 }, 1500), 1200);
    assert.strictEqual(await go({ ms: 90000, timed: 100 }, 1500), 1500, 'never longer');
    assert.strictEqual(await go({ ms: 8000, timed: 100 }, 3000), 3000, 'the superknock counter keeps its own');
});

test('the time from one boost to the next is counted for the report, a pause is not', () => {
    const dme = new DmeReader(unit(), {});
    const S = require('../kit/runtime/steady'), real = S.now;
    try {
        let t = 1000; S.now = () => t;
        [0, 100, 300, 20000, 100].forEach((d) => { t += d; dme.give({ manifold: 1000 }); });
        dme.give({ fuelRate: 3 });
    } finally { S.now = real; }
    assert.deepStrictEqual([dme.pace.n, dme.pace.ms, dme.pace.max], [3, 500, 300]);
});

test('a value asked on its own is marked old after 6 s, the boost after 4 s as before', () => {
    const Live = require('../lib/live'), v = new Live.Values({ oldOf: require('../apps/p96_datalog/dme').OLD_OF });
    v.put('fuelRate', 2, 0); v.put('manifold', 1, 0);
    assert.deepStrictEqual([v.state('fuelRate', 5000), v.state('manifold', 5000), v.state('fuelRate', 6000), v.state('fuelRate', 15000)], ['fresh', 'old', 'old', 'gone']);
});

test('a slow reading is never held back by more than 150 ms on its way to the screen', () => {
    const g = new GL.Glide();
    assert.strictEqual(GL.MAX_MS, 150);
    assert(GL.QUIET_MS > GL.MAX_MS && g);
});

test('a frame is drawn from the newest readings, not from the clock\'s last step (revs, speed, boost late, 2027-01-01)', () => {
    const { Model } = require('../apps/p96_datalog/model');
    const m = new Model({ settings: { get: () => 'off', set() {} }, demo: () => false }), L = m.live;
    Object.assign(L, { rpm: 2000, speed: 50, torque: 200, manifold: 1.5, ambient: 1, gLat: undefined });
    m.tick();
    const v = m.v;
    assert.strictEqual(m.fresh(), v, 'nothing new: the same object');
    Object.assign(L, { rpm: 3000, speed: 55, manifold: 2, gLat: 0.3 });
    const f = m.fresh();
    assert.deepStrictEqual([f.rpm, f.speed, f.torque], [3000, 55, 200]);
    assert(Math.abs(f.boost - 1) < 1e-9 && Math.abs(f.power - 200 * 3000 / 9549.3) < 1e-9, 'boost and power follow');
    assert.deepStrictEqual([v.rpm, v.speed], [2000, 50], 'the clock\'s values, which runs and logs use, stay');
    assert.strictEqual(f.gLat, undefined, 'a value the model holds back stays away');
    L.rpm = undefined;
    assert.strictEqual(m.fresh().rpm, 2000, 'no reading: the model decides when it is gone');
    m.v = { demo: true, rpm: 1 }; assert.strictEqual(m.fresh(), m.v, 'the demo\'s are its own');
});

test('revs the car sends are at most 100 ms late on the needle, before 340 ms (tools/bench_pushed.js)', () => {
    const out = require('child_process').execFileSync(process.execPath, [require('path').join(__dirname, '..', 'tools', 'bench_pushed.js')]).toString();
    const late = (gap) => Number(new RegExp('every ' + gap + ' ms: ring late (\\d+) ms').exec(out)[1]);
    assert(late(40) <= 85 && late(70) <= 100 && late(100) <= 100, out);
});

test('the report says how often new revs come and how soon a frame has them', () => {
    const { RevLag } = require('../apps/p96_datalog/tolearn'), r = new RevLag();
    assert.strictEqual(r.text(), null);
    for (let i = 0; i < 60; i++) { r.feed(1000 + i * 50, 2000 + i * 10); r.feed(1010 + i * 50, 2000 + i * 10); r.drawn(1020 + i * 50); r.drawn(1040 + i * 50); }
    assert.strictEqual(r.text(), 'Revs: every 50 ms, drawn 20 ms later, longest 20 ms');
    r.feed(9000, 900); r.hidden(); r.drawn(20000);
    assert.strictEqual(r.text(), 'Revs: every 50 ms, drawn 20 ms later, longest 20 ms', 'a hidden screen is not late');
    assert(require('../apps/p96_datalog/selftest').lines({ live: {}, revLag: r, now: 1 }).indexOf(r.text()) > 0);
});

test('the revs are asked for only while Datalog shows the car', () => {
    const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'apps', 'p96_datalog', 'main.js'), 'utf8');
    assert(/car\.fastRpm\(shown && !m\.isDemo\(\)\)/.test(src));
});

test('a run is timed right also when every speed comes a second late', () => {
    const run = (late) => {
        const done = [], log = new RunLog({ length: () => 402, onDone: (r) => done.push(r) });
        for (let t = 100000; t < 130000 && !done.length; t += 50) {
            const v = Math.max(0, (t - late - 103000) / 1000) * 5 * 3.6;
            log.sample(t, { speed: v, rpm: 3000, speedAt: t });
            log.idle(t);
        }
        return done[0].result;
    };
    const now = run(0), late = run(1000);
    assert(now['0-100'] > 5 && now.d402 > 12, JSON.stringify(now));
    assert.deepStrictEqual(late, now);
});

(async () => {
    for (const [name, fn] of tests) { await fn(); console.log('ok   ' + name); }
    console.log('all ' + tests.length + ' passed');
})().catch((e) => { console.error(e); process.exit(1); });
