// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
process.env.GARAGE_MENU = 'off';   // the page's own buttons, as tests/report.test.js
/**
 * The whole log to the phone (T794): what is in the file and what never is (lib/logshare.js), the states of the
 * offer, the messages on the wire (lib/render.js), the button and its page (lib/ui.js). The part that serves the file
 * is tested in renderer/test/test_phonefile.c and test_screen.py. Plain node, Node 8 compatible:
 *
 *   node tests/logshare.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const EventEmitter = require('events');
const ROOT = path.join(__dirname, '..');
const S = require(path.join(ROOT, 'lib', 'logshare'));
const R = require(path.join(ROOT, 'lib', 'report'));
const UI = require(path.join(ROOT, 'lib', 'ui'));
const RR = require(path.join(ROOT, 'lib', 'render'));
const renderd = require(path.join(ROOT, 'kit', 'runtime', 'renderd'));
const { Recorder } = require(path.join(ROOT, 'kit', 'runtime', 'record'));

const tests = [];
function test(name, fn) { tests.push([name, fn]); }
const VIN = 'WBA5R31070FH12345';
const hex = (s, sep) => Array.from(Buffer.from(s)).map((b) => ('0' + b.toString(16)).slice(-2).toUpperCase()).join(sep);
const quiet = { info() {}, warn() {}, error() {} };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logshare-'));

/** The renderer as the app sees it. */
class Gpu extends EventEmitter {
    constructor(can) { super(); this.can = can !== false; this.sent = []; }
    phoneCan() { return this.can; }
    phoneFile(words, body) { this.sent.push(words ? { words, body: body.toString() } : null); return this.can; }
}
const share = (g, o) => new S.LogShare(Object.assign({ gpu: () => g, text: () => 'the log\n', name: 'p96_test', log: quiet }, o || {}));

test('a VIN is masked wherever it stands: plain, in any case, as bytes, the car\'s own also by its last seven signs', () => {
    ['vin ' + VIN + ' read', VIN, '"' + VIN.toLowerCase() + '"', 'a=' + VIN + ';'].forEach((t) => {
        const m = S.mask(t);
        assert.ok(m.toUpperCase().indexOf(VIN) < 0 && m.indexOf('<VIN>') >= 0, t);
    });
    [' ', '', ','].forEach((sep) => {
        const m = S.mask('62 F1 90 ' + hex(VIN, sep) + ' end');
        assert.ok(m.indexOf(hex(VIN, sep)) < 0 && m.indexOf('<VIN>') >= 0, 'sep "' + sep + '"');
    });
    assert.strictEqual(S.mask('car FH12345 here', VIN).indexOf('FH12345'), -1);
    assert.ok(S.mask('car FH12345 here').indexOf('FH12345') >= 0, 'seven signs alone are no VIN');
});

test('nothing else is touched: names, times, short answers, other bytes', () => {
    ['2026-12-22T18:31:02.000Z INFO started', 'a_constant_name_of_17', 'ABCDEFGHJKLMNPRST', '62 F6 A0 00 01 02 03',
        '00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00', 'TypeError: x is null'].forEach((t) => assert.strictEqual(S.mask(t), t));
    assert.strictEqual(S.mask(null), '');
});

test('a file\'s newest part, from a line\'s start; no file: nothing', () => {
    const f = path.join(tmp, 'x.log');
    fs.writeFileSync(f, 'one\ntwo\nthree\n');
    assert.strictEqual(S.tail(f, 100), 'one\ntwo\nthree\n');
    const t = S.tail(f, 8);
    assert.ok(/^\(the newest /.test(t) && /\nthree\n$/.test(t) && t.indexOf('two') < 0, t);
    assert.strictEqual(S.tail(path.join(tmp, 'none'), 100), null);
});

test('one text: each part under its name, empty ones left out, never over what the renderer takes', () => {
    const s = S.join([{ title: 'A', text: 'one\n' }, { title: 'B', text: null }, null, { title: 'C', text: VIN }]);
    assert.strictEqual(s, '===== A =====\none\n\n===== C =====\n<VIN>\n');
    const long = new Array(200001).join('a line of the log, 30 bytes..\n'), big = S.join([{ title: 'A', text: 'short' }, { title: 'B', text: long + 'last' }]);
    assert.ok(Buffer.byteLength(big) <= S.MAX, String(Buffer.byteLength(big)));
    assert.ok(big.indexOf('short') > 0 && /last\n$/.test(big) && big.indexOf('oldest lines are left out') > 0);
});

test('the offer: asked, up with an address, opened, sent; done stays done when the renderer says it is over', () => {
    const g = new Gpu(), s = share(g), seen = [];
    s.onChange = () => seen.push(s.state);
    assert.ok(s.start({ title: 'T', button: 'B', note: 'N' }));
    assert.ok(/^p96_test_log_\d{4}-\d\d-\d\d\.txt$/.test(g.sent[0].words[0]));
    assert.deepStrictEqual(g.sent[0].words.slice(1), ['T', 'B', 'N']);
    g.emit('phone', 1, 'http://192.168.5.1:30590/abc');
    assert.strictEqual(s.url, 'http://192.168.5.1:30590/abc');
    assert.ok(Math.abs(s.until - Date.now() - S.LIFE_MS) < 1000);
    g.emit('phone', 2, ''); g.emit('phone', 3, ''); g.emit('phone', 4, '');
    assert.deepStrictEqual(seen, ['wait', 'up', 'opened', 'sent']);
    assert.strictEqual(s.url, null, 'no code on the screen any more');
    s.stop();
    assert.strictEqual(g.sent[1], null, 'taken back');
    g.emit('phone', 1, 'http://late');
    assert.strictEqual(s.state, '', 'a late answer changes nothing');
});

test('the offer: what can go wrong has a name; the connection gone: over', () => {
    [[4, 'over'], [5, 'refused'], [6, 'nowifi'], [7, 'firewall'], [8, 'failed'], [99, 'failed']].forEach((c) => {
        const g = new Gpu(), s = share(g);
        s.start(); g.emit('phone', c[0], '');
        assert.strictEqual(s.state, c[1]);
    });
    const g = new Gpu(), s = share(g);
    s.start(); g.emit('phone', 1, 'http://x'); g.emit('close');
    assert.strictEqual(s.state, 'over');
    assert.strictEqual(share(new Gpu(false)).start(), false);
    const bad = share(new Gpu(), { text: () => { throw new Error('disk'); } });
    assert.strictEqual(bad.start(), false);
    assert.strictEqual(bad.state, 'failed');
});

test('a new renderer connection: the old one is not listened to any more', () => {
    const a = new Gpu(), b = new Gpu(); let now = a;
    const s = share(null, { gpu: () => now });
    s.start(); now = b; s.start();
    assert.strictEqual(a.listenerCount('phone') + a.listenerCount('close'), 0);
    b.emit('phone', 1, 'http://b');
    assert.strictEqual(s.url, 'http://b');
});

test('on the wire: only to our renderer that can, the sizes before the words and the file; none: takes it back', () => {
    const c = new renderd.RenderClient('p96_test', quiet, { native: true }), out = [];
    c._write = (b) => { out.push(b); };
    c._writeParts = (type, head, parts) => { out.push([type, Buffer.concat([head].concat(parts))]); };
    assert.strictEqual(c.phoneFile(['n', 't', 'b', 'x'], Buffer.from('log')), false);
    c.ready = true; c.native = true; c.p96 = { version: 1, caps: 31 };
    assert.strictEqual(c.phoneCan(), false, 'an older p96-renderd');
    c.p96 = { version: 1, caps: 31 | RR.CAP.PHONE };
    assert.strictEqual(c.phoneFile(['n', 'т', 'b\0b', ''], Buffer.from('log')), true);
    const m = out[0][1], head = Buffer.from('n\0т\0bb\0\0');
    assert.strictEqual(out[0][0], 0x50390020);
    assert.strictEqual(m.readUInt32LE(0), head.length);
    assert.strictEqual(m.readUInt32LE(4), 3);
    assert.ok(m.slice(8).equals(Buffer.concat([head, Buffer.from('log')])));
    assert.strictEqual(c.phoneFile(null), true);
    assert.strictEqual(out.length, 2);
    assert.strictEqual(c.phoneFile([new Array(3000).join('a'), '', '', ''], Buffer.from('x')), false);
});

/** An app's own flow, with a log on the disk and one more file. */
function appFlow(g) {
    const dir = fs.mkdtempSync(path.join(tmp, 'app-')), file = path.join(dir, 'more.txt');
    fs.writeFileSync(file, 'one more file ' + VIN + '\n');
    const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps', 'p96_standby', 'app.json'), 'utf8'));
    const settings = { get: () => undefined, on() {}, items: [] };
    const ctx = { spec, dataDir: dir, log: quiet, settings, display: { gpu: g, w: 1920, h: 720 } };
    return R.forApp(ctx, { files: () => [file, path.join(dir, 'not there')] });
}

test('every app: the file carries the app, the facts and the app\'s more files, and no VIN', () => {
    const g = new Gpu(), f = appFlow(g);
    f.open(); f.step = 'log';
    f.openPhone({ title: 'T', button: 'B', note: 'N' });
    assert.strictEqual(f.step, 'phone');
    const t = g.sent[0].body;
    assert.ok(/^===== Standby \d/.test(t), t.slice(0, 80));
    assert.ok(t.indexOf('===== more.txt =====\none more file <VIN>') > 0 && t.indexOf(VIN) < 0);
    f.back();
    assert.strictEqual(f.step, 'log');
    assert.strictEqual(g.sent[1], null, 'Back takes the file back');
    f.openPhone({}); f.close();
    assert.strictEqual(g.sent[3], null, 'closing Settings too');
});

function hits(f) {
    const cv = new Recorder(1920, 720);
    UI.reportPage(cv, f, { title: 'STANDBY', onHelp() {} }, () => {});
    return cv.targets.map((q) => String(q.key).replace('p96button|', ''));
}
test('the button is on the Log page only where the renderer can serve the file', () => {
    const yes = appFlow(new Gpu()), no = appFlow(new Gpu(false)), none = appFlow(null);
    [yes, no, none].forEach((f) => { f.open(); f.step = 'log'; });
    assert.ok(hits(yes).indexOf('logphone') >= 0, hits(yes).join(' '));
    assert.ok(hits(no).indexOf('logphone') < 0);
    assert.ok(hits(none).indexOf('logphone') < 0);
});
test('its page: Done always, New code once the code is over', () => {
    const g = new Gpu(), f = appFlow(g);
    f.open(); f.openPhone({});
    assert.ok(hits(f).indexOf('phonedone') >= 0 && hits(f).indexOf('phonenew') < 0);
    g.emit('phone', 1, 'http://192.168.5.1:30590/0123456789abcdef0123456789abcdef');
    assert.ok(hits(f).indexOf('phonenew') < 0);
    g.emit('phone', 4, '');
    assert.ok(hits(f).indexOf('phonenew') >= 0);
});

let failed = 0;
tests.forEach((t) => { try { t[1](); console.log('ok   ' + t[0]); } catch (e) { failed++; console.log('FAIL ' + t[0] + ': ' + (e && e.stack || e)); } });
try { require('child_process').execFileSync('rm', ['-rf', tmp]); } catch (e) { /* left in the temp folder */ }
console.log(failed ? failed + ' failed' : 'all ' + tests.length + ' passed');
process.exit(failed ? 1 : 0);
