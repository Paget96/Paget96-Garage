// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// Health's engine events (apps/p96_health/events.js): what is kept, with the moment and the seconds before it.
const assert = require('assert');
const path = require('path');
const { EventLog, KEEP } = require(path.join(__dirname, '..', 'apps', 'p96_health', 'events'));
const t0 = Date.UTC(2026, 11, 11, 8);
const s = (sec, o) => Object.assign({ t: t0 + sec * 1000, rpm: 3000, load: 50, gear: 3, speed: 90, coolant: 92, misfire: [0, 0, 0, 0], knock: 0, lambda: 1 }, o);

// a quiet drive keeps nothing
let ev = new EventLog();
for (let i = 0; i < 10; i++) assert.strictEqual(ev.feed(s(i * 3)), false);
assert.strictEqual(ev.list.length, 0);

// a misfire count that grows is an event with its cylinder, its moment and the 20 s before it
ev = new EventLog();
for (let i = 0; i <= 10; i++) ev.feed(s(i * 3, { rpm: 2800 + i * 240, load: 40 + i * 5, knock: i > 7 ? 2 : 0 }));
assert.strictEqual(ev.feed(s(33, { rpm: 5300, load: 95, misfire: [0, 0, 2, 0], knock: 2.4 })), true);
let e = ev.list[0];
assert.strictEqual(e.kind, 'misfire'); assert.strictEqual(e.cyl, 3); assert.strictEqual(e.n, 2); assert.strictEqual(e.level, 'warm');
assert.strictEqual(e.at.rpm, 5300); assert.strictEqual(e.at.gear, 3);
assert.ok(e.before.length >= 7 && e.before[e.before.length - 1].dt === 0 && e.before[0].dt >= -20, 'the 20 s before, ending at the moment');
assert.ok(/^Full throttle in gear 3, from /.test(e.words), e.words);
assert.ok(/Knock control pulled the timing back 2\.4/.test(e.words), e.words);

// the same cylinder again within seconds grows the same event; later it is a new one, "again"
ev.feed(s(36, { misfire: [0, 0, 3, 0] }));
assert.strictEqual(ev.list.length, 1); assert.strictEqual(ev.list[0].n, 3);
ev.feed(s(90, { misfire: [0, 0, 3, 0] })); ev.feed(s(93, { misfire: [0, 0, 4, 0], load: 90 }));
assert.strictEqual(ev.list.length, 2); assert.ok(/Cylinder 3 again\./.test(ev.list[0].words), ev.list[0].words);

// a count that grew across a gap (Health closed) or a wild jump is no event
ev = new EventLog();
ev.feed(s(0)); ev.feed(s(60, { misfire: [0, 5, 0, 0] })); ev.feed(s(63, { misfire: [0, 5000, 0, 0] }));
assert.strictEqual(ev.list.length, 0);

// the drive's own count is not in every sample: a rise is still found, over the samples without it
ev = new EventLog();
ev.feed(s(0, { misfire: [0, 0, 7, 0], misfireWay: 'drive' })); ev.feed(s(3, { misfire: [] })); ev.feed(s(6, { misfire: [] }));
assert.strictEqual(ev.list.length, 0, 'what came before the first look has no moment');
assert.strictEqual(ev.feed(s(9, { misfire: [0, 0, 9, 0], misfireWay: 'drive' })), true);
assert.strictEqual(ev.list[0].cyl, 3); assert.strictEqual(ev.list[0].n, 2);

// knock: from 3 ° back, bad from 6; lean only warm and under load, never on a diesel; rich only against a target
ev = new EventLog();
ev.feed(s(0)); ev.feed(s(3, { knock: 2.9 }));
assert.strictEqual(ev.list.length, 0);
ev.feed(s(6, { knock: 4.1 })); ev.feed(s(9, { knock: 6.5 }));
assert.strictEqual(ev.list.length, 1); assert.strictEqual(ev.list[0].kind, 'knock'); assert.strictEqual(ev.list[0].level, 'bad'); assert.strictEqual(ev.list[0].peak, 6.5);
ev.feed(s(40, { lambda: 1.09, load: 20 })); ev.feed(s(43, { lambda: 1.09, coolant: 40, load: 60 }));
assert.strictEqual(ev.list.length, 1, 'no lean at light load or cold');
ev.feed(s(46, { lambda: 1.09, load: 60 }));
assert.strictEqual(ev.list[0].kind, 'lean');
ev.feed(s(80, { lambda: 0.86, load: 95 }));
assert.strictEqual(ev.list[0].kind, 'lean', 'full load rich without a target is on purpose');
ev.feed(s(83, { lambda: 0.86, lambdaTarget: 1 }));
assert.strictEqual(ev.list[0].kind, 'rich');
const dz = new EventLog(null, { diesel: true });
dz.feed(s(0, { lambda: 1.8, load: 60 })); dz.feed(s(3, { lambda: 1.8, load: 60 }));
assert.strictEqual(dz.list.length, 0);

// rail short of its target, a hot engine
ev = new EventLog();
ev.feed(s(0, { rail: 100, railTarget: 150 }));
assert.strictEqual(ev.list[0].kind, 'rail');
ev.feed(s(3, { coolant: 117 }));
assert.strictEqual(ev.list[0].kind, 'hot'); assert.strictEqual(ev.list[0].level, 'bad');

// kept as JSON, at most KEEP
ev = new EventLog();
for (let i = 0; i < KEEP + 20; i++) ev.feed(s(i * 20, { knock: 4 }));
assert.strictEqual(ev.list.length, KEEP);
const back = new EventLog(JSON.parse(JSON.stringify(ev.save())));
assert.strictEqual(back.list.length, KEEP);
console.log('events: ok');
