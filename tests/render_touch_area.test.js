// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * On iDrive 7, p96-renderd lets apps claim touch on the whole screen, title strip included, so a tap on an app's own
 * header tab reaches the app. An area that starts below the strip (84,76,1836,644 was one renderer's first value) sends
 * that tap to the HMI under the app, and the HMI closes the app. The area comes from renderer/src/main.c
 * touch_defaults when the conf says touch_area = auto; no shipped conf may set one of its own.
 *   node tests/render_touch_area.test.js
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
let failed = 0;
function check(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + (e && e.message || e)); } }

const main = fs.readFileSync(path.join(ROOT, 'renderer', 'src', 'main.c'), 'utf8');
const defaults = /static void touch_defaults\(int area\[4\]\) \{([\s\S]*?)\n\}/.exec(main);

check('touch_defaults is there and a conf area wins over it', () => {
    assert.ok(defaults, 'touch_defaults not found in main.c');
    assert.ok(/if \(cfg\.touch_area\[2\]\) \{ memcpy\(area, cfg\.touch_area/.test(defaults[1]));
});
check('iDrive 7 (1920 x 720): the whole screen, the title strip included', () => {
    const code = defaults[1].replace(/\/\*[\s\S]*?\*\//g, '');
    assert.ok(/area\[0\] = area\[1\] = area\[2\] = area\[3\] = 0;/.test(code), 'the area starts at 0,0');
    const m = /if \(screen_w == 1920 && screen_h == 720\) \{([^}]*)\}/.exec(code);
    assert.ok(m, 'no iDrive 7 branch');
    assert.ok(/area\[2\] = 1920;/.test(m[1]) && /area\[3\] = 720;/.test(m[1]), 'iDrive 7 area: ' + m[1].trim());
    assert.ok(!/area\[[01]\] =/.test(m[1]), 'the iDrive 7 area moves its corner: ' + m[1].trim());
});
check('no shipped conf sets its own touch_area (auto or none)', () => {
    const confs = [];
    (function walk(d) {
        fs.readdirSync(d).forEach((name) => {
            const p = path.join(d, name);
            if (fs.statSync(p).isDirectory()) { if (name !== 'node_modules' && name !== 'build' && name[0] !== '.') walk(p); }
            else if (/\.conf$/.test(name)) confs.push(p);
        });
    })(path.join(ROOT, 'renderer'));
    assert.ok(confs.length > 0, 'no conf found under renderer/');
    confs.forEach((p) => {
        fs.readFileSync(p, 'utf8').split('\n').forEach((l, i) => {
            const m = /^\s*touch_area\s*=\s*(\S+)/.exec(l);
            if (m) assert.strictEqual(m[1], 'auto', path.relative(ROOT, p) + ':' + (i + 1) + ' sets touch_area ' + m[1]);
        });
    });
});
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
