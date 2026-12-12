// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// A write goes before the other apps' reads (kit/runtime/link_claim.js): on the owner's G20 the drive mode colours were
// turned away (APP_REQUEST_TEMPORARILY_NOT_ACCEPTED) try after try while other apps read the car, 2026-12-12.
//   node tests/link_claim.test.js
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.MGU_LINK_CLAIMS = fs.mkdtempSync(path.join(os.tmpdir(), 'mgu-link-'));
const LC = require(path.join(__dirname, '..', 'kit', 'runtime', 'link_claim'));
const { Diag } = require(path.join(__dirname, '..', 'kit', 'runtime', 'diag'));

const quiet = { info() {}, warn() {} };
const DIR = process.env.MGU_LINK_CLAIMS;
const other = (at) => fs.writeFileSync(path.join(DIR, '999999'), String(at));
const clear = () => { fs.readdirSync(DIR).forEach((n) => fs.unlinkSync(path.join(DIR, n))); LC.reset(); };
function pretend(sent) {
    return { watch: () => Promise.resolve(), proxy: () => Promise.resolve({}),
        onAvailable(p, fn) { fn(true); return Promise.resolve(); }, on: () => Promise.resolve(),
        call(p, name, q) { sent.push({ sid: q.serviceID, at: Date.now() }); return Promise.resolve('NO_ERROR'); } };
}
async function link(sent) { const d = new Diag(pretend(sent), quiet); await d.init(); d.quiet = true; d.sleep.now = () => Date.now() + 1e9; return d; }

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('a write says so: its claim is there for the other apps, never in its own way', async () => {
    clear();
    const sent = [], d = await link(sent);
    await d.send(0x63, 0x2E, [0xDA, 0x5E, 1], { urgent: true });
    assert.ok(fs.existsSync(path.join(DIR, String(process.pid))), 'no claim written');
    assert.strictEqual(LC.others(), false, 'its own claim held it back');
    const t = Date.now(); await d.send(0x63, 0x22, [0xDA, 0x5E]);
    assert.ok(Date.now() - t < 100, 'own read waited ' + (Date.now() - t) + ' ms');
});
test('a read waits while another app writes, and goes once the write is done', async () => {
    clear(); other(Date.now());
    const sent = [], d = await link(sent);
    setTimeout(() => fs.unlinkSync(path.join(DIR, '999999')), 300);
    const t = Date.now(); await d.send(0x12, 0x22, [0x58, 0x53]);
    const ms = Date.now() - t;
    assert.ok(ms >= 250 && ms < 800, 'waited ' + ms + ' ms');
});
test('a read waits at most a second for a long show', async () => {
    clear();
    const keep = setInterval(() => other(Date.now()), 100); other(Date.now());
    const sent = [], d = await link(sent);
    const t = Date.now(); await d.send(0x12, 0x22, [0x58, 0x53]);
    clearInterval(keep);
    const ms = Date.now() - t;
    assert.ok(ms >= LC.YIELD_MAX_MS - 50 && ms < LC.YIELD_MAX_MS + 300, 'waited ' + ms + ' ms');
    assert.strictEqual(sent.length, 1);
});
test('an old claim (its app stopped) holds nothing back, and a write never waits', async () => {
    clear(); other(Date.now() - LC.FRESH_MS - 500);
    const sent = [], d = await link(sent);
    let t = Date.now(); await d.send(0x12, 0x22, [0x58, 0x53]);
    assert.ok(Date.now() - t < 100, 'waited for a stale claim');
    clear(); other(Date.now());
    t = Date.now(); await d.send(0x63, 0x2E, [0xDA, 0x5E, 1], { urgent: true });
    assert.ok(Date.now() - t < 100, 'a write waited');
});
test('no folder to write in: nothing waits', async () => {
    LC.reset();
    const was = process.env.MGU_LINK_CLAIMS;
    process.env.MGU_LINK_CLAIMS = path.join(DIR, 'no', 'such', 'place');
    LC.touch();
    assert.strictEqual(LC.others(), false);
    process.env.MGU_LINK_CLAIMS = was; LC.reset();
});

(async () => {
    let bad = 0;
    for (const [name, fn] of tests) {
        try { await fn(); console.log('ok   ' + name); } catch (e) { bad++; console.log('FAIL ' + name + '\n     ' + (e && e.stack || e)); }
    }
    clear(); fs.rmdirSync(DIR);
    if (bad) process.exit(1);
})();
