// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// Lights' coding read (apps/p96_lights/coding.js): reads only, every read kept, and the QR codes carry it whole.
const test = require('node:test');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const C = require('../apps/p96_lights/coding');
const QR = require('../lib/qr');

// a car: the body controller answers its SVK and three records, the left headlight one record, the right is absent
function fakeDiag(asked) {
    return {
        async physical(addr, sid, data) {
            asked.push([addr, sid]);
            const did = (data[0] << 8) | data[1];
            if (addr === 0x44 || addr === 0x12) throw new Error('no answer');   // a car without them
            if (data.length > 2) return [0x7F, 0x22, 0x13];        // one identifier at a time only
            if (did === 0xF101) return [0x62, 0xF1, 0x01, 0x01, 0x02, 0x03];
            const have = addr === 0x40 ? [0x3000, 0x3105, 0x37FE] : addr === 0x43 ? [0x3010] : [];
            if (have.indexOf(did) >= 0) return [0x62, data[0], data[1]].concat(Array.from({ length: 40 }, (_, i) => (did + i) & 255));
            return [0x7F, 0x22, 0x31];
        },
    };
}

test('the read asks nothing but ReadDataByIdentifier, and keeps every record that answers', async () => {
    const asked = [];
    const r = C.reader(fakeDiag(asked));
    const dump = await r.run();
    assert.ok(asked.every((a) => a[1] === 0x22), 'only service 22 (units that gave records need no other session)');
    assert.deepStrictEqual(Object.keys(dump.units['40'].records), ['3000', '3105', '37FE']);
    assert.deepStrictEqual(Object.keys(dump.units['43'].records), ['3010']);
    assert.strictEqual(dump.units['44'].missing, true, 'a unit without an SVK answer is not scanned');
    assert.strictEqual(asked.filter((a) => a[0] === 0x44).length, 2, 'its SVK asked twice (a unit may wake slowly), nothing more');
    assert.strictEqual(dump.complete, true);
    assert.strictEqual(r.state.found, 4);
});

test('every read is saved as its own file and none is overwritten', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p96cod-'));
    const dump = await C.reader(fakeDiag([])).run();
    const a = C.saveDump(dir, dump), b = C.saveDump(dir, dump);
    assert.ok(a && b && a !== b);
    assert.strictEqual(C.listDumps(dir).length, 2);
    assert.strictEqual(C.listDumps(dir)[0].found, 4);
});

test('the QR codes fit and join back into the same text', async () => {
    const dump = await C.reader(fakeDiag([])).run();
    // a bigger read, as a real body controller gives
    for (let i = 0; i < 300; i++) dump.units['40'].records[(0x3200 + i).toString(16).toUpperCase()] = Buffer.from(Array.from({ length: 120 }, (_, k) => (i * 7 + k * 13) & 255)).toString('hex').toUpperCase();
    const codes = C.codesOf(dump, 1200);
    assert.ok(codes.length > 1);
    codes.forEach((c) => QR.encode(c, { ecl: 'L', maxVersion: 30 }));      // throws when a code does not fit
    const parts = codes.map((c) => c.split('\n'));
    const crc = parts[0][0].split(' ')[2];
    const z = Buffer.from(parts.map((p) => p[1]).join(''), 'base64');
    assert.strictEqual(C.crc32(z), crc);
    assert.strictEqual(zlib.inflateRawSync(z).toString('utf8'), C.textOf(dump));
});

/* ---------- what was found once is kept (owner, 2026-12-09 00:03) ---------- */
// a unit that answers several identifiers with those it has; asleep() makes it silent
function manyDiag(log, have, o) {
    o = o || {};
    return {
        async physical(addr, sid, data) {
            if (sid !== 0x22) return [0x7F, sid, 0x11];
            const dids = []; for (let i = 0; i < data.length; i += 2) dids.push((data[i] << 8) | data[i + 1]);
            log.push([addr, dids]);
            if (o.asleep && o.asleep()) return null;
            if (addr !== 0x40) return null;
            const all = have.concat([0xF101, 0xF186]), got = dids.filter((d) => all.indexOf(d) >= 0);
            if (!got.length || (o.strict && got.length < dids.length)) return [0x7F, 0x22, 0x31];
            return [0x62].concat(...got.map((d) => [d >> 8, d & 255, d & 7, o.version || 1]));
        },
    };
}
const HAVE = [0x3000, 0x3001, 0x3105, 0x37FE, 0x3C00], opts = (dir, x) => Object.assign({ map: C.loadMap(dir), keep: (m) => C.saveMap(dir, m), waitMs: 1 }, x);
const folder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'p96map-'));
const found = (d) => Object.keys(d.units['40'].records);

test('eight identifiers at once where the unit can, and every record found still', async () => {
    const log = [], d = await C.reader(manyDiag(log, HAVE), null, opts(folder())).run();
    assert.deepStrictEqual(found(d), HAVE.map((x) => x.toString(16).toUpperCase()));
    assert.ok(log.length < 450, 'asked ' + log.length + ' times');
});
test('a unit that refuses eight because of one is asked one by one', async () => {
    const d = await C.reader(manyDiag([], HAVE, { strict: true }), null, opts(folder())).run();
    assert.strictEqual(found(d).length, 5);
});
test('the next read asks only what was found, with its values of now', async () => {
    const dir = folder(), log = [];
    await C.reader(manyDiag([], HAVE), null, opts(dir)).run();
    const d = await C.reader(manyDiag(log, HAVE), null, opts(dir)).run();
    assert.strictEqual(found(d).length, 5); assert.strictEqual(d.complete, true);
    // (one more for each unit that is silent: the body controller's SVK asked to tell a missing unit from a car asleep)
    assert.ok(log.filter((a) => a[0] === 0x40).length <= 9, 'asked ' + log.length);
});
test('a read stopped halfway goes on where it stopped', async () => {
    const dir = folder(), log = []; let r;
    const diag = manyDiag(log, HAVE), own = diag.physical;
    diag.physical = (a, s, d) => { if (((d[0] << 8) | d[1]) >= 0x3200 && d[0] < 0xF0) r.stop(); return own(a, s, d); };
    r = C.reader(diag, null, opts(dir));
    const half = await r.run();
    assert.strictEqual(half.complete, false); assert.strictEqual(found(half).length, 3); assert.ok(/goes on/.test(r.state.note));
    const log2 = [], d = await C.reader(manyDiag(log2, HAVE), null, opts(dir)).run();
    assert.strictEqual(found(d).length, 5);
    assert.ok(!log2.some((a) => a[1].indexOf(0x3150) >= 0), 'searched again');
});
test('the car locked and left stops it; a unit that falls asleep is not taken for empty', async () => {
    let n = 0;
    const r = C.reader(manyDiag([], HAVE), null, opts(folder(), { away: () => ++n > 100 })), d = await r.run();
    assert.strictEqual(d.complete, false); assert.ok(/locked and left/.test(r.state.note));
    const dir = folder(), log = [], q = C.reader(manyDiag(log, HAVE, { asleep: () => log.length > 60 }), null, opts(dir)), e = await q.run();
    assert.strictEqual(e.complete, false); assert.ok(/stopped answering/.test(q.state.note), q.state.note);
    assert.strictEqual(found(await C.reader(manyDiag([], HAVE), null, opts(dir)).run()).length, 5);
});
test('the body controller silent with the ignition on: not called off, said why, marked to read again', async () => {
    const dir = folder(), r = C.reader({ physical: () => Promise.reject(new Error('no answer in 5 s')) }, null, opts(dir, { carOn: () => true })), d = await r.run();
    assert.strictEqual(d.complete, false);
    assert.strictEqual(r.state.retry, true);
    assert.ok(/did not answer \(no answer in 5 s\), with the ignition on/.test(r.state.note), r.state.note);
    assert.ok(!/car was off/.test(C.unitLines(d).join()), C.unitLines(d).join());
    const off = C.reader({ physical: () => Promise.reject(new Error('no answer in 5 s')) }, null, opts(folder(), { carOn: () => false }));
    await off.run();
    assert.ok(/stopped answering/.test(off.state.note) && !off.state.retry, off.state.note);
});
test('switched off in the middle: not Done, the headlights not called missing, the next read finishes', async () => {
    const all = (log, off) => { const d = manyDiag(log, HAVE), own = d.physical; return { physical: (a, s, x) => (off() ? (log.push([a]), Promise.reject(new Error('no answer in 5 s'))) : own(0x40, s, x)) }; };
    const dir = folder(), log = [], r = C.reader(all(log, () => log.length > 300), null, opts(dir)), d = await r.run();
    assert.strictEqual(d.complete, false); assert.ok(/stopped answering/.test(r.state.note), r.state.note);
    const e = await C.reader(all([], () => false), null, opts(dir)).run();
    assert.strictEqual(e.complete, true);
    ['40', '43', '44'].forEach((k) => assert.strictEqual(Object.keys(e.units[k].records).length, 5, k));
    // asleep when the headlights' turn comes
    const dir2 = folder(), seen = []; let off = false;
    const q = C.reader({ physical: (a, s, x) => { if (a === 0x43) off = true; return all(seen, () => off).physical(a, s, x); } }, null, opts(dir2)), f = await q.run();
    assert.strictEqual(f.complete, false); assert.ok(C.unitLines(f).some((l) => /Left headlight: not read yet/.test(l)), C.unitLines(f).join());
    // asleep while what is known is read again
    const g = C.reader(all([], () => true), null, opts(dir2)); assert.strictEqual((await g.run()).complete, false);
    let n = 0; const h = C.reader(all([], () => ++n > 2), null, opts(dir2)); assert.strictEqual((await h.run()).complete, false);
});
test('a read of the version before that went on in a sleeping car is not taken for a whole one', async () => {
    const dir = folder(), dump = { kind: 'p96-coding-read', version: 1, at: '2026-12-08T23:40:00.000Z', complete: true, units: { 40: { name: 'Body controller', svk: '0501', session: 'default', silent: 1903, refused: { 31: 1817 }, records: { 3000: '00', 3001: '01' } }, 43: { name: 'Left headlight', missing: true, records: {} } } };
    C.saveDump(dir, dump);
    const m = C.loadMap(dir).units['40'];
    assert.strictEqual(m.done, false); assert.strictEqual(m.dids.length, 2);
    // and a map already made of it
    fs.writeFileSync(path.join(dir, C.MAP), JSON.stringify({ units: { 40: { svk: '0501', session: 'default', dids: [0x3000], next: 0x4000, done: true } } }));
    assert.strictEqual(C.loadMap(dir).units['40'].done, false);
    assert.strictEqual(found(await C.reader(manyDiag([], HAVE), null, opts(dir)).run()).length, 5);
});
test('driving off stops it with its own words, and it goes on from there', async () => {
    const dir = folder(); let n = 0;
    const r = C.reader(manyDiag([], HAVE), null, opts(dir, { away: () => (++n > 200 ? 'moving' : false) })); await r.run();
    assert.strictEqual(r.state.note, 'moving');
    assert.strictEqual(found(await C.reader(manyDiag([], HAVE), null, opts(dir)).run()).length, 5);
});
test('the full search goes over everything again, to the end, and loses nothing when stopped', async () => {
    const dir = folder(), log = [];
    await C.reader(manyDiag([], HAVE), null, opts(dir)).run();
    const late = HAVE.concat([0x3FFE, 0x3010]), d = await C.reader(manyDiag(log, late), null, opts(dir, { full: true })).run();
    assert.strictEqual(found(d).length, 7);
    assert.ok(log.some((a) => a[1].indexOf(0x3FFF) >= 0));
    const r = C.reader(manyDiag([], late), null, opts(dir, { full: true })); const p = r.run(); r.stop(); await p;
    assert.strictEqual(C.loadMap(dir).units['40'].dids.length, 7);
});
test('other software in the unit: searched anew', async () => {
    const dir = folder(), log = [];
    await C.reader(manyDiag([], HAVE), null, opts(dir)).run();
    const d = await C.reader(manyDiag(log, [0x3020], { version: 2 }), null, opts(dir)).run();
    assert.deepStrictEqual(found(d), ['3020']);
});

test('what changed between two reads: the place a coding app changed, byte by byte (owner 2026-12-10, start-stop)', () => {
    const r = (eng) => ({ units: { 40: { name: 'Body controller', svk: 'A', records: { 3000: 'AABB' } }, 12: { name: 'Engine unit', svk: 'B', records: { 3010: eng, 3011: '00' } } } });
    const ch = C.diffDumps(r('0102030401'), r('0102030400'));
    assert.deepStrictEqual(ch, [{ unit: '12', name: 'Engine unit', did: '3010', bytes: [{ at: 4, from: '01', to: '00' }] }]);
    assert.strictEqual(C.changeLine(ch[0]), 'Engine unit 3010, byte 4: 01 to 00');
    assert.deepStrictEqual(C.diffDumps(r('01'), r('01')), [], 'nothing changed');
    const other = r('02'); other.units[12].svk = 'C';
    assert.deepStrictEqual(C.diffDumps(r('01'), other), [], 'other software: not compared');
    assert.ok(C.UNITS.some((u) => u[0] === 0x12), 'the engine unit is read');
});

/* ---------- the cabin's colours go before the read, and the page says where the read is (owner, 2026-12-11 23:05 and 23:12) ---------- */
test('while Lights writes colours the read asks nothing, and goes on once the writes are done', async () => {
    const asked = [];
    let writing = true;
    const r = C.reader(fakeDiag(asked), null, { yieldTo: () => writing });
    const run = r.run();
    await new Promise((res) => setTimeout(res, 300));
    assert.strictEqual(asked.length, 0, 'nothing asked while the colours were written');
    writing = false;
    const dump = await run;
    assert.strictEqual(dump.complete, true);
    assert.ok(asked.length > 0);
});

test('the page says which unit is read and where, each unit\'s turn, and how long is left', async () => {
    const seen = [];
    const d = fakeDiag([]), own = d.physical;
    let r = null;
    d.physical = async function () { if (r) seen.push(C.progress(r.state, 0)); return own.apply(this, arguments); };
    r = C.reader(d, null, { now: () => 0 });
    await r.run();
    const searching = seen.filter((p) => /^Body controller: searching at 3[0-9A-F]{3}, the range 3000 to 3FFF$/.test(p.now));
    assert.ok(searching.length > 0, 'the body controller searched, with the place it asks');
    const one = searching[searching.length - 1];
    assert.deepStrictEqual(one.units.map((u) => u.name), ['Body controller', 'Left headlight', 'Right headlight', 'Engine unit']);
    assert.ok(one.units[0].on && /^Searching, \d+ %, \d+ found$/.test(one.units[0].says), one.units[0].says);
    assert.deepStrictEqual(one.units.slice(1).map((u) => u.says), ['waiting', 'waiting', 'waiting']);
    assert.ok(one.part > 0 && one.part <= 1 && one.all > 0 && one.all < 1);
    assert.strictEqual(one.left, null, 'no time left said before the pace is known');
    const end = C.progress(r.state, 0);
    assert.deepStrictEqual(end.units.map((u) => u.says), ['Done, 3 found', 'Done, 1 found', 'Not in this car', 'Not in this car']);
    // the pace: 1000 of 5000 asked in 5 min, so 4000 more take 20 min
    const st = { total: 5000, done: 1000, t0: 0, d0: 0, plan: [], found: 9 };
    assert.strictEqual(C.progress(st, 300000).left, 1200000);
    assert.strictEqual(C.leftWords(1200000), 'about 20 min');
    assert.strictEqual(C.leftWords(6600000), 'about 1 h 50 min');
    assert.strictEqual(C.leftWords(30000), 'less than a minute');
    assert.strictEqual(C.leftWords(null), null);
});

/* ---------- faster (owner, 2026-12-23: "jako jako sporo ucitavanje") ---------- */
test('a unit that takes four at most says so, and is asked four at a time, with every record found', async () => {
    const log = [], d = manyDiag(log, HAVE), own = d.physical;
    d.physical = async (a, s, x) => (x.length > 8 ? (log.push([a, []]), [0x7F, 0x22, 0x13]) : own(a, s, x));
    const r = C.reader(d, null, opts(folder())), e = await r.run();
    assert.strictEqual(found(e).length, 5);
    assert.ok(log.length < 1300, 'asked ' + log.length);
    assert.ok(/40:4/.test(C.paceLine(r.state)), C.paceLine(r.state));
});
test('many records side by side are all found', async () => {
    const near = Array.from({ length: 90 }, (_, i) => 0x3040 + i).concat([0x3101, 0x3113]);
    const e = await C.reader(manyDiag([], near), null, opts(folder())).run();
    assert.strictEqual(found(e).length, 92);
});
test('an effect that never stops writing does not hold every ask', async () => {
    const t = Date.now(), r = C.reader(fakeDiag([]), null, { yieldTo: () => true, yieldMs: 300 });
    const run = r.run(); await new Promise((res) => setTimeout(res, 1600)); r.stop(); await run;
    assert.ok(r.state.asks >= 6, r.state.asks + ' asks in ' + (Date.now() - t) + ' ms');
});
