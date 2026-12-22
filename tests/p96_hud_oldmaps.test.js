// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// apps/p96_hud/oldmaps.js: the maps an earlier HUD left in the car go at the start, nothing else in the folder does.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { clear } = require('../apps/p96_hud/oldmaps');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oldmaps-')), maps = path.join(dir, 'maps'), said = [];
const log = { info: (t) => said.push(t), warn: (t) => said.push('! ' + t) };
fs.mkdirSync(maps);
['rs.p96l', 'gr.p96l.gz', 'at.part', 'at.tmp', 'maps.json', 'maps.json.sig', 'notes.txt'].forEach((n) => fs.writeFileSync(path.join(maps, n), 'x'.repeat(100)));
fs.writeFileSync(path.join(dir, 'limitfix.json'), '{}');
fs.writeFileSync(path.join(dir, 'settings.json'), '{"hudOn":"on"}');
assert.strictEqual(clear(dir, log), 602);
assert.deepStrictEqual(fs.readdirSync(maps), ['notes.txt'], 'a file that is not ours stays');
assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['maps', 'settings.json'], 'the settings stay');
assert.strictEqual(said.length, 1);
// nothing left: silent, and the empty folder goes
fs.unlinkSync(path.join(maps, 'notes.txt'));
assert.strictEqual(clear(dir, log), 0);
assert(!fs.existsSync(maps));
assert.strictEqual(clear(null, log), 0);
assert.strictEqual(said.length, 1);
fs.unlinkSync(path.join(dir, 'settings.json')); fs.rmdirSync(dir);
console.log('ok   old maps deleted, everything else stays');
