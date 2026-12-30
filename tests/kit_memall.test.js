// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// The memory of every running program in the log when the car closes an app (kit/runtime/memall.js, I531).
//   node tests/kit_memall.test.js
const assert = require('assert'), path = require('path');
const M = require(path.join(__dirname, '..', 'kit', 'runtime', 'memall'));
const F = { '/proc/meminfo': 'MemTotal:  2048000 kB\nMemFree: 1 kB\nMemAvailable:  102400 kB\n' };
const add = (pid, name, mb, cmd) => { F['/proc/' + pid + '/status'] = 'Name:\t' + name + '\nVmRSS:\t ' + mb * 1024 + ' kB\n'; F['/proc/' + pid + '/cmdline'] = cmd || ''; };
add(10, 'MainApp', 300); add(20, 'node', 96, 'node\0--max-old=64\0/opt/apps/p96_hud/main.js\0--token=secret\0'); add(21, 'node', 40, '/usr/bin/node\0/opt/apps/other/src/index.js\0');
F['/proc/22/status'] = 'Name:\tkthread\n';
for (let i = 30; i < 50; i++) add(i, 'small' + i, 1);
const fs = { readFileSync: (f) => { if (!(f in F)) throw new Error('ENOENT'); return F[f]; }, readdirSync: () => ['meminfo', 'self', '10', '20', '21', '22', '99'].concat(Array.from({ length: 20 }, (_, i) => String(30 + i))) };
const s = M.line({ fs: fs });
assert(s.indexOf('memory at the stop: 100 MB free of 2000; largest: MainApp 300, node p96_hud 96, node other 40, small') === 0, s);
assert(s.indexOf('secret') < 0, 'no argument of a program is written');
assert.strictEqual(s.split('largest: ')[1].split(', ').length, M.MOST);
let t = 0;
assert(M.line({ fs: fs, now: () => (t += 50) }).indexOf('100 MB free') > 0, 'out of time: what was read by then');
assert.strictEqual(M.line({ fs: { readFileSync() { throw new Error('no'); } } }), null);
console.log('ok   memory of all programs at the stop (I531)');
