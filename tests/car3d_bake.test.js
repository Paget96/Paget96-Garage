// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The car's pictures are made in turns of their own beside the frames (lib/car3d.js bake). An error out of such a turn
 * is an uncaught one, which ends the app: whatever throws in a picture's making, its end or its failure stays with that
 * picture, and the ones after it are made (T383). In a tool or a test an error still comes out.
 *
 *   node tests/car3d_bake.test.js
 */
const assert = require('assert');
const UI = require('../lib/ui');
const bake = require('../lib/car3d').bake;

const loose = [];
process.on('uncaughtException', (e) => loose.push(e.message));
const boom = (what) => () => { throw new Error(what); };
function* fine() { yield; return 1; }
function* breaks() { yield; throw new Error('gen'); }
function* late(err) { return yield { now: () => 2, later: (cb) => setImmediate(() => (err ? cb(new Error('read')) : cb(null, 2))) }; }
const idle = () => new Promise((ok, no) => {
    const t0 = Date.now();
    (function look() { if (!bake.waiting()) ok(); else if (Date.now() - t0 > 3000) no(new Error('the pictures stopped, ' + bake.waiting() + ' waiting')); else setImmediate(look); })();
});

(async function () {
    // nothing runs live: the error comes out where it was asked for
    assert.throws(() => bake.ask('a', breaks, () => {}, false), /gen/);
    assert.throws(() => bake.ask('b', fine, boom('done'), false), /done/);
    console.log('ok   in a tool an error comes out');

    UI.look.live = true;
    const cases = {
        make: [boom('make'), () => {}],
        gen: [breaks, () => {}],
        done: [fine, boom('done')],
        read: [() => late(true), () => {}],
        'done after a read': [() => late(false), boom('done after a read')],
    };
    for (const name of Object.keys(cases)) {
        for (const second of [null, boom('fail')]) {
            let told = 0, next = 0;
            bake.ask(name, cases[name][0], cases[name][1], false, (e) => { told++; assert.strictEqual(e.message, name); if (second) second(); });
            bake.ask('next', fine, () => { next++; }, false);
            await idle();
            assert.strictEqual(told, 1, name + ': told once, not ' + told);
            assert.strictEqual(next, 1, name + ': the next picture is made');
        }
        console.log('ok   ' + name + ' throws: told once, the next picture is made');
    }
    bake.ask('no fail given', fine, boom('x'), false);
    await idle();
    assert.deepStrictEqual(loose, [], 'nothing reached the app: ' + loose);
    console.log('ok   nothing reached the app');
    process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
