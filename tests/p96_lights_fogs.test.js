// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/* The front fogs one side at a time (strobe.js fogStrobe, BDC_G05): what is sent, the first flash checked, everything given back. */
const assert = require('assert');
const { Strobe, NSW_L, NSW_R } = require('../apps/p96_lights/strobe');

function car(o) {
    const sent = [], outs = {};
    const diag = {
        physical: async (t, sid, data) => {
            sent.push([sid].concat(data).map((b) => b.toString(16).padStart(2, '0')).join(' '));
            if (sid === 0x10) return [0x50, data[0]];
            if (sid === 0x22 && data[0] === 0xE3 && data[1] === 0xB9) {
                if (o.timeout) return null;
                if (o.bcp) return [0x62, 0xE3, 0xB9].concat(new Array(44).fill(0));
                if (o.notG05) return [0x7F, 0x22, 0x31];
                const r = [0x62, 0xE3, 0xB9, 0x00]; for (let el = 1; el <= 64; el++) r.push(o.deaf ? 0 : outs[el] || 0); return r;
            }
            if (sid === 0x2F) { if (data[2] === 0x03) outs[data[3]] = data[4]; else outs[data[3]] = 0; return [0x6F].concat(data.slice(0, 4)); }
            return null;
        },
    };
    let t = 0;
    const why = o.why || (() => null);
    const s = new Strobe({ diag, log: { info() {}, warn() {} }, allowed: why, now: () => t, sleep: async (ms) => { t += ms; } });
    const orig = diag.physical; diag.physical = async (...a) => { t += 200; return orig(...a); };
    return { s, sent, outs };
}
const tests = [];
const test = (n, f) => tests.push([n, f]);

test('found only on a BDC_G05', async () => {
    assert.strictEqual(await car({}).s.findFog(), true);
    assert.strictEqual(await car({ notG05: true }).s.findFog(), false);
    assert.strictEqual(await car({ bcp: true }).s.findFog(), false);
    const { s } = car({ timeout: true });
    const log = [];
    s.log.info = (m) => log.push(m);
    assert.strictEqual(await s.findFog(), false);
    assert(log.some((m) => /unconfirmed/.test(m)));
});
test('three flashes left, then three right, the outputs given back and the session left', async () => {
    const c = car({});
    await c.s.findFog();
    let n = 0; c.s.allowed = () => (++n > 16 ? 'you stopped it' : null);
    await c.s.fogStrobe({ per: 3 });
    const writes = c.sent.filter((x) => x.startsWith('2f e3 b5 03'));
    const els = writes.slice(0, 12).map((x) => x.split(' ')[4]);
    assert.deepStrictEqual(els, ['0b', '0b', '0b', '0b', '0b', '0b', '0c', '0c', '0c', '0c', '0c', '0c']);
    assert.ok(c.sent.indexOf('2f e3 b5 00 0b 00') >= 0 && c.sent.indexOf('2f e3 b5 00 0c 00') >= 0, 'both given back');
    assert.strictEqual(c.sent[c.sent.length - 1], '10 01');
    assert.ok(!c.outs[NSW_L] && !c.outs[NSW_R]);
    assert.ok(/stopped: you stopped it/.test(c.s.note), c.s.note);
});
test('a fog that does not follow stops it at once', async () => {
    const c = car({ deaf: true });
    await c.s.findFog();
    await c.s.fogStrobe({});
    assert.ok(/did not follow/.test(c.s.note), c.s.note);
    assert.strictEqual(c.sent.filter((x) => x.startsWith('2f e3 b5 03 0b 01')).length, 1);
});
test('not on another car, and not when the gate says no', async () => {
    const c = car({ notG05: true });
    await c.s.findFog(); await c.s.fogStrobe({});
    assert.ok(/only for a G05 or G06/.test(c.s.note));
    const d = car({ why: (w) => (w === 'fogs' ? 'the engine is running' : null) });
    await d.s.findFog(); await d.s.fogStrobe({});
    assert.ok(/not started: the engine is running/.test(d.s.note), d.s.note);
    assert.ok(!d.sent.some((x) => x.startsWith('2f')), 'nothing written');
});
(async () => {
    let failed = 0;
    for (const t of tests) { try { await t[1](); console.log('ok   ' + t[0]); } catch (e) { failed++; console.log('FAIL ' + t[0] + '\n     ' + (e && e.stack || e)); } }
    console.log(tests.length + ' tests, ' + failed + ' failed');
    process.exit(failed ? 1 : 0);
})();
