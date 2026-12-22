// SPDX-License-Identifier: GPL-3.0-only
'use strict';
const { Lamps, playWhy, stealthWhy } = require('../apps/p96_lights/lamps');

async function routing() {
    const assert = require('assert');
    const yes = [0x62, 0xD5, 0x42].concat(new Array(20).fill(0)), no = [0x7F, 0x22, 0x31];
    let time = 0, sent = [], primary = null, gateway = yes, channels = 14, mask = false;
    let busy = false, fail = null, blocked = null, right = null, fle = 0;
    const diag = {
        async physical(at, sid, data, timeout, accept) {
            sent.push([at, sid].concat(data));
            time += 50;
            if (sid === 0x22) {
                if (data[0] === 0xD5 && data[1] === 0x42) {
                    if (at === 0x40) return primary;
                    if (at === 0x10 && busy) { busy = false; return [0x7F, sid, 0x21]; }
                    if (at === 0x10) return gateway;
                }
                if (at === 0x43 || at === 0x44) {
                    if (data[1] === 0xDB) {
                        const n = at === 0x44 && right !== null ? right : channels;
                        return n ? [0x62, 0xD6, 0xDB].concat(new Array(5 * n).fill(0)) : null;
                    }
                    if (fle && data[1] === 0x31) return [0x62, 0xD6, 0x31].concat(new Array(2 * fle).fill(0));
                    if (mask && data[1] === 0x67) return [0x62, 0xD6, 0x67].concat(new Array(24).fill(0));
                }
                return no;
            }
            if (sid === 0x10) {
                if (data[0] === 3 && fail === 'session') return [0x7F, sid, 0x22];
                if (data[0] === 3 && fail === 'echo' && !accept([0x50, 1])) return null;
                return [0x50, data[0]];
            }
            if (sid === 0x31) return [0x71].concat(data.slice(0, 3));
            if (sid === 0x2E && data[5]) {
                if (fail === 'write') throw new Error('transport lost');
                if (fail === 'refused') return [0x7F, sid, 0x22];
                if (fail === 'stop') { l.stop(); await l.find(); }
                if (fail === 'moving') blocked = 'moving';
            }
            return [0x6E, 0xD5, 0x42];
        },
    };
    const asked = [];
    const l = new Lamps({ diag, log: { info() {} }, allowed: (what) => { asked.push(what); return blocked; }, now: () => time, sleep: async (ms) => { time += ms; } });
    const checkRun = async (at, run) => {
        time += 600000;
        sent = [];
        await run();
        const body = sent.filter((r) => r[0] !== 0x43 && r[0] !== 0x44);
        assert.deepStrictEqual(body[0], [at, 0x10, 3]);
        assert.deepStrictEqual(body[body.length - 1], [at, 0x10, 1]);
        assert.strictEqual(body.length, 4, JSON.stringify(body));
        assert.deepStrictEqual(body[1].slice(0, 7), [at, 0x2E, 0xD5, 0x42, 0, 5, 0]);
        assert(body[1][7] > 0 && body[1][7] <= 15);
        assert.deepStrictEqual(body[2], [at, 0x2E, 0xD5, 0x42, 0, 5, 0, 0]);
        assert.strictEqual(l.running, null);
    };

    // A gateway rejection gives the diagnostic client no ECU reply.
    busy = true;
    assert.deepStrictEqual(await Promise.all([l.find(), l.find()]), ['fn', 'fn']);
    assert.strictEqual(sent.filter((r) => r[0] === 0x10).length, 2);
    assert.strictEqual(l.fnAt, 0x10);
    assert.strictEqual(l.mask, null);
    assert.strictEqual(await l.findHeads(), null);
    assert(stealthWhy(l));
    assert.strictEqual(playWhy(l), null);
    assert.strictEqual(await l.findFog(), false);
    assert(!sent.some((r) => r[0] === 0x10 && r[2] !== 0xD5));
    assert(sent.every((r) => r[1] === 0x22));
    await checkRun(0x10, () => l.play([['high']]));
    for (fail of ['write', 'refused', 'stop', 'moving']) {
        if (fail === 'refused') {
            // a lamp refused with NRC 22 is left out and the next one tried; the run ends once every lamp is refused
            time += 600000; sent = [];
            await l.play([['high', 'fog']]);
            assert.deepStrictEqual(sent.filter((r) => r[1] === 0x2E && r[7]).map((r) => r[5]), [5, 8]);
            assert.deepStrictEqual(sent.filter((r) => r[1] === 0x2E && !r[7]).map((r) => r[5]), [5, 8], 'each switched off all the same');
            assert.deepStrictEqual(sent[sent.length - 1], [0x10, 0x10, 1]);
            assert(/refused/.test(l.note), l.note);
            continue;
        }
        await checkRun(0x10, () => l.play([['high', 'fog']]));
        if (fail === 'moving') assert(l.restUntil > time);
        blocked = null;
    }
    fail = 'stop';
    await checkRun(0x10, () => l.start({ pattern: 'both', lights: 'high' }));
    await checkRun(0x10, () => l.show());
    mask = true;
    await l.find();
    await checkRun(0x10, () => l.start({ pattern: 'police' }));
    assert.deepStrictEqual(sent.filter((r) => r[1] === 0x31).map((r) => r.slice(0, 3)), [[0x44, 0x31, 1], [0x44, 0x31, 2]]);
    assert.deepStrictEqual(sent.slice(-3), [[0x43, 0x10, 1], [0x44, 0x10, 1], [0x10, 0x10, 1]]);
    for (fail of ['session', 'echo']) {
        time += 600000;
        sent = [];
        await l.start({ pattern: 'police' });
        assert.deepStrictEqual(sent, [[0x10, 0x10, 3], [0x10, 0x10, 1]]);
    }

    const holds = [];
    l.hold = async (on) => { holds.push(on); if (on) l.stop(); };
    sent = [];
    await l.play([['high']]);
    assert.deepStrictEqual(holds, [true, false]);
    assert.deepStrictEqual(sent, []);
    l.hold = null;
    fail = null;
    mask = false;
    primary = yes;
    sent = [];
    await l.find();
    assert(!sent.some((r) => r[0] === 0x10));
    assert.strictEqual(l.mask, null);
    await checkRun(0x40, () => l.play([['high']]));
    primary = no;
    sent = [];
    assert.strictEqual(await l.find(), null);
    assert(!sent.some((r) => r[0] === 0x10));
    primary = null;
    for (gateway of [no, null, [0x62, 0xD5, 0x42], [0x62, 0xD5, 0x41, 0]]) {
        assert.strictEqual(await l.find(), null);
        assert.strictEqual(l.fnAt, null);
        assert(playWhy(l));
        await l.play([['high']]);
    }
    assert(sent.every((r) => r[1] === 0x22));
    const fn = (n) => [0x62, 0xD5, 0x42].concat(new Array(n - 6).fill(0), [0xFD, 0xFD, 0xFD]);
    for (primary of [fn(22), fn(35)]) assert.strictEqual(await l.find(), 'fn');
    // BCP_SP21: the high beam alone, asked of the gate as a parked run; no headlight unit, no fog outputs asked
    mask = true;
    for (const at of [0x10, 0x40]) {
        primary = at === 0x40 ? fn(33) : null;
        gateway = fn(33);
        sent = [];
        assert.strictEqual(await l.find(), 'fn');
        assert.strictEqual(l.fnAt, at);
        assert.deepStrictEqual(l.only, ['high']);
        assert.strictEqual(l.mask, null);
        assert.strictEqual(await l.findFog(), false);
        assert(sent.every((r) => r[1] === 0x22 && r[2] === 0xD5));
        assert(playWhy(l));
        sent = [];
        await l.start({ pattern: 'alternate' });
        await l.show();
        await l.play([['high', 'cornL', 'cornR']]);
        await l.fogStrobe({ per: 3 });
        assert.deepStrictEqual(sent, []);
        fail = 'stop';
        for (const o of [{ pattern: 'police' }, { pattern: 'both' }, { pattern: 'both', lights: 'high' }, undefined]) {
            asked.length = 0;
            await checkRun(at, () => l.start(o));
            assert(asked.length >= 2 && asked.every((w) => w === 'parked'), JSON.stringify(asked));
        }
        fail = null;
        blocked = 'the car standing still: no';
        time += 600000;
        sent = [];
        await l.start({ pattern: 'police' });
        assert.deepStrictEqual(sent, []);
        assert(/standing still/.test(l.note));
        blocked = null;
    }
    mask = false;
    for (const n of [32, 34]) {
        primary = null; gateway = fn(n);
        assert.strictEqual(await l.find(), null);
        assert(/unverified/.test(playWhy(l)));
        assert.strictEqual(l.fnAt, null);
    }
    primary = fn(33); primary[32] = 0;
    assert.strictEqual(await l.find(), null);
    assert.strictEqual(l.fnAt, null);
    primary = no;
    channels = 15;
    for (right of [0, 14, 17]) {
        assert.strictEqual(await l.find(), null);
        assert.strictEqual(await l.findHeads(), null);
    }
    right = null;
    channels = 17;
    assert.strictEqual(await l.find(), null);
    assert.strictEqual(await l.findHeads(), null);
    fle = 10;
    assert.strictEqual(await l.find(), null);
    assert.strictEqual(await l.findHeads(), null);
    primary = yes;
    await l.find();
    assert.strictEqual(l.mask, null);
    primary = no;
    fle = 7;
    assert.strictEqual(await l.find(), 'fle');
    assert.strictEqual(await l.findHeads(), 'fle');
    fle = 10;
    sent = [];
    await l.show();
    await l.stealth();
    assert(!sent.some((r) => r[1] === 0x31));
    fle = 0;
    channels = 15;
    assert.strictEqual(await l.find(), 'flm2');
    assert.strictEqual(await l.findHeads(), 'flm2');
    assert(stealthWhy(l) && playWhy(l));
}

routing().then(() => console.log('strobe routing: ok'), (e) => { console.error(e); process.exit(1); });
