// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * A timer that throws keeps running (F229): in Lights, Road Conditions and Standby every setInterval body goes through
 * safe(name, fn), which logs a message once and never lets it out (uncaught, the kit ends the app). Plain node, Node 8
 * compatible:
 *
 *   node tests/p96_lights_timers.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const tests = [];
function test(name, fn) { tests.push([name, fn]); }
const APPS = ['p96_lights', 'p96_roadconditions', 'p96_standby'];
const src = (app) => fs.readFileSync(path.join(__dirname, '..', 'apps', app, 'main.js'), 'utf8');

// the safe() of an app, built from its own source with a log that keeps what it is given
function safeOf(app) {
    const m = /const warned = \{\};\s*(const safe = \(name, fn\) => \(\) => \{[\s\S]*?\n\s*\};)/.exec(src(app));
    assert.ok(m, app + ': safe() not found');
    const said = [];
    const log = { warn: (t) => said.push(t) };
    // eslint-disable-next-line no-new-func
    const safe = new Function('log', 'const warned = {};\n' + m[1] + '\nreturn safe;')(log);
    return { safe: safe, said: said };
}

APPS.forEach((app) => {
    test(app + ': every setInterval body goes through safe()', () => {
        const bare = src(app).split('\n').filter((l) => /setInterval\(/.test(l) && !/setInterval\(safe\(/.test(l));
        assert.deepStrictEqual(bare, []);
    });

    test(app + ': a throw is logged once per message and does not leave the timer', () => {
        const s = safeOf(app);
        let n = 0;
        const f = s.safe('tick', () => { n++; throw new Error(n < 3 ? 'broken' : 'other'); });
        assert.doesNotThrow(() => { f(); f(); f(); });
        assert.strictEqual(n, 3);
        assert.deepStrictEqual(s.said, ['tick: broken', 'tick: other']);
    });

    test(app + ': a promise that fails is caught and logged', () => new Promise((done) => {
        const s = safeOf(app);
        s.safe('read', () => Promise.reject(new Error('no answer')))();
        setTimeout(() => { assert.deepStrictEqual(s.said, ['read: no answer']); done(); }, 5);
    }));
});

(async () => {
    let failed = 0;
    for (const [name, fn] of tests) {
        try { await fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack || e)); }
    }
    console.log(tests.length + ' tests, ' + failed + ' failed');
    if (failed) process.exit(1);
})();
