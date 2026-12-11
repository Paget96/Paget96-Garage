// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The disk every Garage app reserves on the head unit (T541, F379, F322). The app manager takes each app's maxDiskUsage
 * from one budget for all apps, and when the apps together reserve more than it holds, every install and update fails,
 * the Store's own included (mgu-store #417). It also refuses an update whose maxDiskUsage is not over twice the package
 * (idrive7-apps #10, #12). Each app is built once as a preview (tools/build.py --preview-only) and:
 *   - its maxDiskUsage is over twice its package, with 1 MiB to spare for the SDK the unit adds and its data;
 *   - the build says no WARNING about it;
 *   - all apps together reserve at most SUM_MAX: a raise past it (a map folder in the HUD, T462) is a choice for the
 *     owner, not something a commit does by the way.
 * Needs python3 (or python).
 *   node tests/disk_budget.test.js
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const cp = require('child_process');

const ROOT = path.join(__dirname, '..');
const SUM_MAX = 256 * 1048576, SPARE = 1048576;
let PY = null;
['python3', 'python'].some((p) => { try { cp.execFileSync(p, ['-c', 'pass'], { stdio: 'ignore' }); PY = p; return true; } catch (e) { return false; } });
if (!PY) { console.log('skip disk_budget.test.js: no python'); process.exit(0); }

const apps = fs.readdirSync(path.join(ROOT, 'apps')).filter((d) => fs.existsSync(path.join(ROOT, 'apps', d, 'app.json'))).sort();
const out = cp.execFileSync(PY, [path.join(ROOT, 'tools', 'build.py')].concat(apps, ['--preview-only']),
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 << 20, timeout: 900000 }).toString();
assert.ok(!/WARNING: maxDiskUsage/.test(out), 'a build warns about its disk limit:\n' + out.split('\n').filter((l) => /WARNING: maxDiskUsage/.test(l)).join('\n'));
const disk = out.split('\n').filter((l) => /^\s*disk: /.test(l)).map((l) => { const m = /disk: (\d+) bytes unpacked, maxDiskUsage (\d+)/.exec(l); return { unpacked: +m[1], limit: +m[2] }; });
assert.strictEqual(disk.length, apps.length, 'one disk line per app');
let sum = 0;
apps.forEach((a, i) => {
    const d = disk[i];
    assert.ok(d.limit > 2 * d.unpacked + SPARE, a + ': maxDiskUsage ' + d.limit + ' is not over twice its package (' + d.unpacked + ' bytes) and 1 MiB');
    const own = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps', a, 'app.json'), 'utf8')).maxDiskUsage;
    if (own !== undefined) assert.strictEqual(d.limit, own, a + ': the package takes the app.json limit');
    sum += d.limit;
    console.log('ok   ' + a + ': ' + (d.unpacked / 1048576).toFixed(1) + ' MiB package, ' + (d.limit / 1048576).toFixed(1) + ' MiB reserved');
});
assert.ok(sum <= SUM_MAX, 'the Garage apps reserve ' + (sum / 1048576).toFixed(1) + ' MiB together, over ' + (SUM_MAX / 1048576) + ' MiB');
console.log('ok   all ' + apps.length + ' apps reserve ' + (sum / 1048576).toFixed(1) + ' MiB together (at most ' + (SUM_MAX / 1048576) + ')');
