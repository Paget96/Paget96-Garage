// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The signed speed map list (lib/mapsig.js, tools/speedmaps_index.js sign, speedmaps.yml; F338): our signature of the
 * exact bytes is taken, a changed byte, another key's signature, an empty or broken signature are not, and the tool
 * refuses a key that is not ours. Plain node; the parts that make a key need Node 10.12 or later and are skipped
 * on Node 8, where verify() itself still runs:
 *
 *   node tests/mapsig.test.js
 */
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const SIG = require(path.join(__dirname, '..', 'lib', 'mapsig'));
const IDX = require(path.join(__dirname, '..', 'tools', 'speedmaps_index'));

const tests = [];
function test(name, fn) { tests.push([name, fn]); }
const canMake = typeof crypto.generateKeyPairSync === 'function';
const pair = () => crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1',
    publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const LIST = '{\n "version": 1,\n "packs": [{"id": "rs", "sha256": "ab12"}]\n}\n';

test('our public key is a P-256 key in PEM, and the signature file is maps.json.sig', () => {
    assert.ok(/^-----BEGIN PUBLIC KEY-----\n[A-Za-z0-9+/=\n]+-----END PUBLIC KEY-----\n$/.test(SIG.PUBLIC_KEY));
    assert.strictEqual(SIG.SIG_FILE, 'maps.json.sig');
    if (crypto.createPublicKey) {
        const k = crypto.createPublicKey(SIG.PUBLIC_KEY);
        assert.strictEqual(k.asymmetricKeyType, 'ec');
        assert.strictEqual(k.asymmetricKeyDetails.namedCurve, 'prime256v1');
    }
});

test('nothing usable as a signature is taken, and verify never throws', () => {
    [undefined, null, 5, '', '   ', 'not base64 !', 'AAAA', 'A'.repeat(400), '<html>404</html>'].forEach((s) => {
        assert.strictEqual(SIG.verify(LIST, s), false, String(s));
    });
    assert.strictEqual(SIG.verify(null, 'AAAA'), false);
    assert.strictEqual(SIG.verify(LIST, 'AAAA', 'not a key'), false);
});

test('a signature of the exact bytes is taken, with line ends around it; one changed byte is not', () => {
    if (!canMake) return;
    const k = pair(), s = SIG.sign(LIST, k.privateKey);
    assert.strictEqual(SIG.verify(LIST, s, k.publicKey), true);
    assert.strictEqual(SIG.verify(Buffer.from(LIST), s + '\n', k.publicKey), true);
    assert.strictEqual(SIG.verify(LIST.replace('ab12', 'ab13'), s, k.publicKey), false);
    assert.strictEqual(SIG.verify(LIST.replace(/\n$/, ''), s, k.publicKey), false);
});

test("another key's signature is never ours", () => {
    if (!canMake) return;
    const k = pair(), s = SIG.sign(LIST, k.privateKey);
    assert.strictEqual(SIG.verify(LIST, s), false);
    assert.strictEqual(SIG.verify(LIST, s, pair().publicKey), false);
});

test('speedmaps_index.js sign: a key that is not ours is refused, so a wrong secret never publishes', () => {
    if (!canMake) return;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mapsig-'));
    const f = path.join(dir, 'maps.json');
    fs.writeFileSync(f, LIST);
    try {
        assert.throws(() => IDX.sign(f, pair().privateKey), /does not match/);
        const tool = path.join(__dirname, '..', 'tools', 'speedmaps_index.js');
        const env = Object.assign({}, process.env);
        delete env.SPEEDMAPS_SIGN_KEY;
        let r = cp.spawnSync(process.execPath, [tool, 'sign', f], { env: env, encoding: 'utf8' });
        assert.strictEqual(r.status, 3);
        assert.strictEqual(r.stdout, '');
        env.SPEEDMAPS_SIGN_KEY = pair().privateKey;
        r = cp.spawnSync(process.execPath, [tool, 'sign', f], { env: env, encoding: 'utf8' });
        assert.strictEqual(r.status, 4);
        assert.strictEqual(r.stdout, '');
        assert.ok(r.stderr.indexOf('PRIVATE') < 0, 'the key is never printed');
    } finally {
        fs.unlinkSync(f);
        fs.rmdirSync(dir);
    }
});

test('the workflow signs the list it uploads and never uploads a stale signature', () => {
    const y = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'speedmaps.yml'), 'utf8');
    assert.ok(/SPEEDMAPS_SIGN_KEY: \$\{\{ secrets\.SPEEDMAPS_SIGN_KEY \}\}/.test(y));
    assert.ok(y.indexOf('node tools/speedmaps_index.js sign maps.json > maps.json.sig') > 0);
    assert.ok(y.indexOf('gh release upload maps maps.json maps.json.sig --clobber') > 0);
    assert.ok(y.indexOf('gh release delete-asset maps maps.json.sig') > 0);
});

let failed = 0;
tests.forEach(([name, fn]) => {
    try { fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n' + (e && e.stack)); }
});
if (!canMake) console.log('(Node ' + process.version + ': no key making, the signing parts skipped)');
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
