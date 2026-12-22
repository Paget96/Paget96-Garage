// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The page a Send a report code opens (r/report.js) reads what the car packed (lib/report.js), and opens GitHub with it
 * so that both the browser's form and the GitHub app get the text (owner 2026-12-22: the app got the title only).
 *
 *   node tests/report_page.test.js
 */
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const R = require('../lib/report');
const P = require('../r/report');

const read = (text) => P.read('#' + R.PACKED + R.pack(text));

// way "1" is on cars that are not updated: its dictionary can never change. A new one gets a new number, next to it
assert.strictEqual(R.PACKED, '1');
assert.strictEqual(R.DICT, P.DICT);
assert.ok(/^[\x00-\x7f]*$/.test(R.DICT));
assert.strictEqual(crypto.createHash('sha256').update(R.DICT).digest('hex'), 'b4a2df61ade0421b0eb5c870e113c03a0de66f25db80d6de328f5c50c2f34713');
console.log('ok   the car and the page pack with the same words, and they are the ones already on cars');

const samples = ['Report from X 1\n', 'Report from Health 1.5.34\nApp: Health 1.5.34\n\nLog: no warnings or errors', 'Report from HUD 1\nčćšžđ Привет 日本 😀'];
let seed = 7;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
for (let i = 0; i < 300; i++) {
    // from a few repeated words (matches, the dictionary's too) to noise (stored blocks, every code length)
    let s = 'Report from ' + i + '\n';
    const span = 2 + rnd(90), n = rnd(3000);
    while (s.length < n) s += rnd(4) ? String.fromCharCode(32 + rnd(span)) : R.DICT.substr(rnd(R.DICT.length), rnd(60));
    samples.push(s);
}
samples.forEach((s) => {
    const r = read(s);
    assert.ok(r, 'not read: ' + s.slice(0, 80));
    assert.strictEqual(r.title + '\n' + r.text, s);
});
console.log('ok   ' + samples.length + ' texts read back exactly');

const whole = R.PACKED + R.pack(samples[1]);
['', '#', '#1', '#abc', '#2' + whole.slice(1), '#' + whole.slice(0, -8), '#' + whole.slice(0, -1), '#19999', '#1' + '0000'.repeat(50),
    '#1' + R.pack('something else\nthat is not a report'), '#1' + R.pack('Report from X\n' + 'a'.repeat(30000))]
    .forEach((h) => assert.strictEqual(P.read(h), null, h.slice(0, 40)));
console.log('ok   a cut, foreign or oversized address is refused, not shown');

const q = (url) => { const o = {}; url.split('?')[1].split('&').forEach((kv) => { const i = kv.indexOf('='); o[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); }); return o; };
const evil = P.read('#1' + R.pack('Report from X&template=other#\n<img src=x onerror=alert(1)>&title=y'));
const link = P.issueLink(evil), o = q(link);
assert.strictEqual(link.indexOf(P.NEW_ISSUE + '?template=report.yml&title='), 0);
assert.strictEqual(o.title, 'Report from X&template=other#');
assert.strictEqual(o.report, evil.text);
assert.ok(o.body.indexOf('What happened:') === 0 && o.body.slice(-evil.text.length) === evil.text, 'the GitHub app reads body');
assert.ok(P.issueLink({ title: 'Report from X', text: 'я'.repeat(900) }).length <= 7500);
assert.ok(P.issueLink({ title: 'Report from X', text: 'я'.repeat(9000) }).length <= 7500);
const form = fs.readFileSync(path.join(__dirname, '..', '.github', 'ISSUE_TEMPLATE', 'report.yml'), 'utf8');
assert.ok(/id: report\b/.test(form), 'the form has the field the link fills');
console.log('ok   the link: our own form, the whole text for the browser and for the GitHub app');

const src = fs.readFileSync(path.join(__dirname, '..', 'r', 'report.js'), 'utf8'), html = fs.readFileSync(path.join(__dirname, '..', 'r', 'index.html'), 'utf8');
assert.ok(!/innerHTML|insertAdjacent|document\.write|\beval\b|fetch\(|XMLHttp|sendBeacon|localStorage|cookie/.test(src), 'only text, nothing sent or kept');
assert.ok(/default-src 'none'; script-src 'self'/.test(html) && !/https?:/.test(html));
assert.deepStrictEqual(Object.keys(P.WORDS.en), Object.keys(P.WORDS.ru));
assert.strictEqual(P.WORDS.en.steps.length, P.WORDS.ru.steps.length);
console.log('ok   the page asks nothing of a server, keeps nothing, and says all of it in both languages');
