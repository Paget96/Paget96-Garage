// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
const test = require('node:test');
const assert = require('assert');
const path = require('path');
const { Stalk, Beams } = require(path.join(__dirname, '..', 'apps', 'p96_lights', 'stalk'));

// pulls: [on at, off at] in ms; returns what the stalk said at each change
function play(s, pulls) {
    const out = [];
    pulls.forEach((p) => { [s.feed(true, p[0]), s.feed(false, p[1])].forEach((r) => { if (r) out.push(r); }); });
    return out;
}

test('three quick pulls start the flashes, two do not', () => {
    assert.deepStrictEqual(play(new Stalk({ pulls: 3 }), [[2000, 2200], [2600, 2800], [3200, 3400]]), ['start']);
    assert.deepStrictEqual(play(new Stalk({ pulls: 3 }), [[2000, 2200], [2600, 2800]]), []);
});
test('a pull held too long, or pulls too far apart, are not a set', () => {
    assert.deepStrictEqual(play(new Stalk({ pulls: 3 }), [[2000, 2200], [2600, 4400], [4800, 5000], [5400, 5600]]), [], 'the long one breaks the set and the next two are only two');
    assert.deepStrictEqual(play(new Stalk({ pulls: 2 }), [[2000, 2200], [4000, 4200]]), [], '1.8 s apart');
});
test('the first pull needs the beam off a moment before it; nothing counts right after a set', () => {
    const s = new Stalk({ pulls: 2 });
    s.feed(true, 1000); s.feed(false, 3000);          // the beam held, then let go
    assert.deepStrictEqual(play(s, [[3300, 3400], [3700, 3800]]), [], 'the first came 0.3 s after the beam went off');
    const q = new Stalk({ pulls: 2 });
    assert.deepStrictEqual(play(q, [[2000, 2100], [2400, 2500], [3000, 3100], [3300, 3400]]), ['start'], 'the two right after the set are not a new one');
});
test('while it flashes, the stalk held 2 s stops it; the flashes themselves do not', () => {
    const s = new Stalk({ pulls: 2 });
    s.running(true, 0);
    // the flashes as the car reports them: 300 ms on, 300 ms off
    for (let t = 0; t < 3000; t += 600) { assert.strictEqual(s.feed(true, t), null); assert.strictEqual(s.feed(false, t + 300), null); }
    assert.strictEqual(s.feed(true, 3000), null);
    assert.strictEqual(s.feed(true, 4000), null);
    assert.strictEqual(s.feed(true, 5100), 'stop');
});
test('the hold is the driver\'s choice, and a hold let go too soon does not make the next one longer', () => {
    const s = new Stalk({ pulls: 2, hold: 1000 });
    s.running(true, 0);
    s.feed(true, 100); s.feed(false, 250);
    s.feed(true, 400); assert.strictEqual(s.feed(true, 1300), null); s.feed(false, 1410);     // 1.01 s seen late: let go
    s.feed(true, 2000); assert.strictEqual(s.feed(true, 3050), 'stop');
    assert.ok(/hold needed 1\.0 s/.test(s.seen()), s.seen());
    const q = new Stalk({ pulls: 2 }); q.running(true, 0);
    q.feed(true, 0); q.feed(false, 1500);
    q.feed(true, 2000); assert.strictEqual(q.feed(true, 4050), 'stop', 'still 2 s');
});
test('a hold that the flashes break for a moment still stops them (F519)', () => {
    [1000, 2000].forEach((hold) => {
        const s = new Stalk({ pulls: 3, hold: hold });
        s.running(true, 0);
        const said = [];
        // 1.2 s of the flashes alone, then the hand: on, with 60 ms off in every 400; read every 20 ms
        for (let t = 0; t < 6000 && !said.length; t += 20) {
            const on = t < 1200 ? t % 400 < 150 : t % 400 >= 60;
            if (s.feed(on, t)) said.push(t);
        }
        assert.ok(said.length === 1 && said[0] >= 1200 + hold && said[0] <= 1200 + hold + 200, hold + ': ' + said);
    });
});
test('flashes that keep the signal on most of the time do not stop themselves, a steady hold does', () => {
    const s = new Stalk({ pulls: 3, hold: 1000 });
    s.running(true, 0);
    for (let t = 0; t < 8000; t += 20) assert.strictEqual(s.feed(t % 200 < 170, t), null, 'at ' + t);
    let at = null;
    for (let t = 8000; t < 11000 && at === null; t += 100) if (s.feed(true, t)) at = t;
    assert.ok(at >= 8800 && at <= 9200, String(at));
});
test('the same state fed again is enough to notice a hold; the pulls that started the run are not one', () => {
    const s = new Stalk({ pulls: 2, hold: 500 });
    assert.deepStrictEqual(play(s, [[2000, 2400], [2600, 3000]]), ['start']);
    s.running(true, 3000);
    assert.strictEqual(s.feed(false, 3100), null);
    assert.strictEqual(s.feed(true, 3200), null);
    assert.strictEqual(s.feed(true, 3600), null);
    assert.strictEqual(s.feed(true, 3700), 'stop');
});
test('a car whose flasher status stays off: its main beam counts, until the flasher comes on once', () => {
    const b = new Beams();
    assert.strictEqual(b.flasher(false), false); assert.strictEqual(b.on, false);
    b.main('ON_MAB_MODE_1'); assert.strictEqual(b.on, true);
    b.main('SIGNAL_UNGUELTIG'); assert.strictEqual(b.on, true, 'no word changes nothing');
    b.main({ value: 1 }); assert.strictEqual(b.on, false);
    assert.strictEqual(b.flasher(true), true); assert.strictEqual(b.on, true);
    b.main('OFF_MAB'); assert.strictEqual(b.on, true, 'the flasher from now on');
    b.flasher(false); b.main('ON_MAB_MODE_2'); assert.strictEqual(b.on, false);
});
