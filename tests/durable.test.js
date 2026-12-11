// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';

// A saved file survives a power cut (F215, kit/runtime/durable.js): the data is flushed to the disk before the rename,
// then the folder, no temp file is left behind, a failed write leaves the old file whole, and a file system that cannot
// flush (a fake fs in a test) still gets the whole file.
//   node tests/durable.test.js

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const D = require('../kit/runtime/durable');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p96-durable-'));
const file = path.join(dir, 'state.json');
const left = () => fs.readdirSync(dir).filter((f) => /\.tmp$/.test(f));

// the real fs: the whole text, no temp file, flushed before the rename
const calls = [];
const spy = Object.assign({}, fs, {
    fsyncSync(fd) { calls.push('fsync'); return fs.fsyncSync(fd); },
    renameSync(a, b) { calls.push('rename'); return fs.renameSync(a, b); },
});
D.writeWhole(file, JSON.stringify({ a: 1 }), { fs: spy });
assert.strictEqual(fs.readFileSync(file, 'utf8'), '{"a":1}');
assert.deepStrictEqual(left(), [], 'no temp file left');
assert.strictEqual(calls[0], 'fsync', 'the data is on the disk before the rename');
assert.strictEqual(calls[1], 'rename');

// a Buffer, a mode, and a write over an older file
D.writeWhole(file, Buffer.from('second'), { mode: 0o644 });
assert.strictEqual(fs.readFileSync(file, 'utf8'), 'second');
if (process.platform !== 'win32') assert.strictEqual(fs.statSync(file).mode & 0o777, 0o644);

// a write that fails half way: the old file stays whole, the temp file goes
const broken = Object.assign({}, fs, { fsyncSync() { throw new Error('EIO'); } });
assert.throws(() => D.writeWhole(file, 'third', { fs: broken }), /EIO/);
assert.strictEqual(fs.readFileSync(file, 'utf8'), 'second', 'the old file is whole');
assert.deepStrictEqual(left(), [], 'the half written temp file is gone');

// a file system that cannot flush: written and renamed all the same
const plain = { files: {}, writeFileSync(f, d) { this.files[f] = String(d); }, renameSync(a, b) { this.files[b] = this.files[a]; delete this.files[a]; } };
D.writeWhole('/data/x.json', 'fake', { fs: plain });
assert.deepStrictEqual(plain.files, { '/data/x.json': 'fake' });

// F374: a mode handed to the write is cut by the umask, so the file is set to it after (another app's uid reads it)
const modes = [];
const plain2 = Object.assign({}, plain, { files: {}, chmodSync(f, m) { modes.push([f, m]); } });
D.writeWhole('/tmp/y.json', 'fake', { fs: plain2, mode: 0o644 });
assert.deepStrictEqual(modes.map((x) => x[1]), [0o644], 'the fallback write sets the mode after writing');
// every lib file that writes a file for the other apps (a 0o644 write) sets the mode after it as well
['lib/ambient.js', 'lib/units.js', 'lib/sound.js'].forEach((f) => {
    const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    const writes = (src.match(/writeFileSync\([^;]*0o644/g) || []).length, chmods = (src.match(/chmodSync\(/g) || []).length;
    assert.ok(writes > 0 && chmods >= writes, f + ': ' + writes + ' writes for other apps, ' + chmods + ' chmod');
});

// every save in the kit and lib that keeps something between drives goes through it
const root = path.join(__dirname, '..');
['kit/runtime/engine.js', 'kit/runtime/twin_dme.js', 'kit/runtime/safeboot.js', 'kit/runtime/carclock.js', 'lib/engine.js', 'lib/units.js', 'lib/ambient.js']
    .forEach((f) => assert.ok(/durable/.test(fs.readFileSync(path.join(root, f), 'utf8')), f + ' saves through durable.js'));
assert.ok(/fsyncSync/.test(fs.readFileSync(path.join(root, 'kit/runtime/mgu.js'), 'utf8')), 'the settings are flushed too');

fs.readdirSync(dir).forEach((f) => fs.unlinkSync(path.join(dir, f)));
fs.rmdirSync(dir);
console.log('durable: 8 checks passed');
