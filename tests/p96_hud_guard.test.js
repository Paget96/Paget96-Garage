// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// The HUD's timers, guarded (F286): an error never leaves the timer, the log stays short, five errors in 10 s of the
// glass stop the HUD and the cluster until the driver turns it off and on.
const assert = require('assert');
const { Guard, words, TRIP_N, TRIP_MS, LOG_EVERY_MS } = require('../apps/p96_hud/guard');

let t = 1000;
const lines = [];
const g = new Guard({ warn: (s) => lines.push(s) }, () => t);
const boom = () => { throw new Error('bad frame'); };

// an error stays inside, the value of a good call comes back
assert.strictEqual(g.wrap('ok', () => 7)(), 7);
assert.doesNotThrow(() => g.wrap('speed limit', boom)());
assert.strictEqual(lines.length, 1);
assert.ok(/^hud: speed limit failed: bad frame/.test(lines[0]), lines[0]);

// the same timer failing every tick: one line a minute, with the count
const lim = g.wrap('speed limit', boom);
for (let i = 0; i < 300; i++) { t += 500; lim(); }
assert.strictEqual(lines.length, 1 + Math.floor(300 * 500 / LOG_EVERY_MS));
assert.ok(/more since the last line/.test(lines[1]), lines[1]);
// a timer that does not count never stops the HUD
assert.strictEqual(g.tripped(), false);

// the glass: four errors spread out do not stop it, five in 10 s do
const glass = g.wrap('glass', boom, true);
for (let i = 0; i < TRIP_N - 1; i++) { t += TRIP_MS / 2; glass(); }
assert.strictEqual(g.tripped(), false, 'spread out');
for (let i = 0; i < TRIP_N; i++) { t += 100; glass(); }
assert.strictEqual(g.tripped(), true, 'five in 10 s');
assert.ok(lines.some((s) => /nothing more goes on the HUD or the cluster/.test(s)));
// it stays stopped by itself
t += 3600000;
assert.strictEqual(g.tripped(), true);
// the driver turns it off: clean again, and one more error does not stop it
g.reset();
assert.strictEqual(g.tripped(), false);
glass();
assert.strictEqual(g.tripped(), false);

// a clock set back never trips it by itself
const g2 = new Guard({ warn() {} }, () => t);
const gl2 = g2.wrap('glass', boom, true);
for (let i = 0; i < TRIP_N - 1; i++) { t += 20000; gl2(); }
t -= 200000; gl2();
assert.strictEqual(g2.tripped(), false, 'clock set back');

// the place in the app's files is named
const e = new Error('x'); e.stack = 'Error: x\n    at f (/opt/apps/p96_hud/limit.js:42:7)';
assert.strictEqual(words(e), 'x (limit.js:42)');
assert.strictEqual(words('plain'), 'plain');

// an async timer (the engine search): its rejection is caught and logged too, never left unhandled
const g3lines = [];
const g3 = new Guard({ warn: (s) => g3lines.push(s) }, () => t);
let unhandled = 0;
const onUnhandled = () => { unhandled++; };
process.on('unhandledRejection', onUnhandled);
const p = g3.wrap('engine', async () => { throw new Error('no link'); })();
assert.ok(p && typeof p.then === 'function', 'the promise comes back');
setImmediate(() => {
    process.removeListener('unhandledRejection', onUnhandled);
    assert.strictEqual(unhandled, 0, 'no unhandled rejection');
    assert.strictEqual(g3lines.length, 1);
    assert.ok(/^hud: engine failed: no link/.test(g3lines[0]), g3lines[0]);
    console.log('ok   p96_hud guard: errors stay inside, one line a minute, five in 10 s stop the glass until turned off, async ones too');
});
