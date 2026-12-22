// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// Health's misfire log (apps/p96_health/misfires.js): what counts as an event, and when a pattern may be named.
const assert = require('assert');
const path = require('path');
const { MisfireLog, Rises, pattern, KEEP } = require(path.join(__dirname, '..', 'apps', 'p96_health', 'misfires'));
const DAY = 86400000, t0 = Date.UTC(2026, 11, 8, 8);
const s = (t, misfire, o) => Object.assign({ t: t0 + t * 1000, misfire: misfire, rpm: 4800.4, load: 88, gear: 3, speed: 120, coolant: 92, drive: t0 }, o);

// the first reading is the start, not an event; a count that grows is one, with its moment
let ml = new MisfireLog();
ml.feed(s(0, [0, 0, 5, 0]));
assert.strictEqual(ml.list.length, 0);
assert.strictEqual(ml.feed(s(3, [0, 0, 5, 0])), false, 'nothing changed: nothing to save');
assert.strictEqual(ml.feed(s(6, [0, 0, 7, 0])), true);
assert.deepStrictEqual(ml.list[0], { t: t0 + 6000, cyl: 3, n: 2, drive: t0, rpm: 4800, load: 88, gear: 3, speed: 120, coolant: 92 });
// again within seconds: the same event; later: a new one
ml.feed(s(9, [0, 0, 8, 0]));
assert.strictEqual(ml.list.length, 1); assert.strictEqual(ml.list[0].n, 3);
ml.feed(s(30, [0, 0, 8, 0])); ml.feed(s(33, [0, 0, 9, 0]));
assert.strictEqual(ml.list.length, 2);
// a cylinder the round left out does not shift the others, a wild jump is no misfire
ml.feed(s(36, [0, undefined, 9, 0])); ml.feed(s(39, [0, 0, undefined, 0])); ml.feed(s(42, [5000, 0, 9, 0]));
assert.strictEqual(ml.list.length, 2);
// the count starting again is no event
ml.feed(s(45, [0, 0, 0, 0]));
assert.strictEqual(ml.list.length, 2);

// kept, and opened again: what the count gained meanwhile is "away", without a moment
const again = new MisfireLog(JSON.parse(JSON.stringify(ml.save())));
again.feed(s(90000, [0, 2, 0, 0]));
assert.deepStrictEqual(again.list[0], { t: t0 + 90000000, cyl: 2, n: 2, away: true });
assert.strictEqual(again.list.length, 3);
// a counter that was reset meanwhile and stands lower: nothing to say
const low = new MisfireLog({ list: [], last: { 1: 9 } });
low.feed(s(0, [4]));
assert.strictEqual(low.list.length, 0);
for (let i = 0; i < KEEP + 50; i++) low.feed(s(20 * (i + 1), [5 + i]));
assert.strictEqual(low.list.length, KEEP);

// the count of the drive (misfireWay 'drive'): read every third sample, nothing between two reads is lost
const d = (t, misfire, o) => s(t, misfire, Object.assign({ misfireWay: 'drive' }, o));
const sum = (l) => l.list.reduce((a, e) => a + e.n, 0);
const dl = new MisfireLog();
dl.feed(d(0, [0, 0, 4, 0]));
assert.deepStrictEqual(dl.list, [{ t: t0, cyl: 3, n: 4, away: true }], 'what the drive had before Health looked');
dl.feed(d(3, [])); dl.feed(d(6, [])); dl.feed(d(9, [0, 0, 9, 0]));
assert.strictEqual(dl.list[0].n, 5); assert.strictEqual(dl.list[0].rpm, 4800); assert.ok(!dl.list[0].away);
// one lower reading is a slip; two in a row are a count that started again, and what it holds is new
dl.feed(d(18, [0, 0, 0, 0])); dl.feed(d(27, [0, 0, 9, 0]));
assert.strictEqual(sum(dl), 9);
dl.feed(d(36, [0, 0, 1, 0])); dl.feed(d(45, [0, 0, 2, 0])); dl.feed(d(54, [0, 0, 3, 0]));
assert.strictEqual(sum(dl), 12);
// one wild reading is nothing, and the count goes on from before it
dl.feed(d(63, [0, 0, 6000, 0])); dl.feed(d(72, [0, 0, 4, 0]));
assert.strictEqual(sum(dl), 13);
// opened again: in the same drive only what was added; in a new one, even with the count as high as before, all of it
const kept = JSON.stringify(dl.save());
const same = new MisfireLog(JSON.parse(kept)); same.feed(d(900, [0, 0, 6, 0], { engineOn: t0 - 60000 }));
assert.strictEqual(sum(same), 15); assert.strictEqual(same.list[0].away, true);
const next = new MisfireLog(JSON.parse(kept)); assert.strictEqual(next.feed(d(86400, [0, 0, 4, 0], { engineOn: t0 + 86000000 })), true);
assert.strictEqual(sum(next), 17);
const twice = new MisfireLog(JSON.parse(JSON.stringify(next.save()))); twice.feed(d(86500, [0, 0, 4, 0], { engineOn: t0 + 86000000 }));
assert.strictEqual(sum(twice), 17, 'never the same ones twice');
// from the live counter to the drive's: the two are never compared
const sw = new MisfireLog({ list: [], last: { 1: 2, 2: 0 } }); sw.feed(d(0, [30, 1])); sw.feed(d(9, [31, 1]));
assert.strictEqual(sum(sw), 1);
assert.deepStrictEqual(new Rises().feed({ t: 1, misfire: [null] }), { list: [], changed: false });

// the pattern
const ev = (days, cyl, n, o) => Object.assign({ t: t0 - days * DAY, cyl: cyl, n: n, drive: days, rpm: 5000, load: 90, coolant: 93 }, o);
assert.ok(/No misfire/.test(pattern([], t0).words));
assert.ok(/Too few/.test(pattern([ev(1, 3, 2)], t0).words));
const p = pattern([ev(1, 3, 2), ev(2, 3, 2), ev(5, 3, 1), ev(6, 1, 1, { rpm: 900, load: 15, coolant: 10 }), ev(120, 2, 50)], t0);
assert.strictEqual(p.total, 6, 'older than 90 days is left out');
assert.strictEqual(p.cyl, 3); assert.strictEqual(p.drives, 4);
assert.strictEqual(p.words, 'Mostly cylinder 3, above 3 500 rpm, at high load: have its plug and coil looked at first.');
assert.strictEqual(pattern([ev(1, 1, 2), ev(2, 2, 2), ev(3, 3, 2), ev(4, 4, 2)], t0).cyl, null);
// many in one moment are not a pattern
assert.strictEqual(pattern([ev(1, 3, 40)], t0).cyl, null);
console.log('ok   misfires: events, away, reset, pattern');
