// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** Why our picture left the glass (gaps.js), how late the speed is (speedlag.js), the car's own limit (carlimit.js). */
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { Gaps, onHud, short, KEEP } = require('../apps/p96_hud/gaps');
const { SpeedLag, OLD_MS } = require('../apps/p96_hud/speedlag');
const { CarLimit, REPEAT_MS, HOLD_MS } = require('../apps/p96_hud/carlimit');
const quiet = { info() {}, warn() {} };
const TABLE = 'dcsm: Dcsm2 available for 300 s\nslot 0x203 status 2: 0x1000400 class 0 map 1\nslot 0x321 status 2: 0x1000600 class 0 map 1\nslot 0x322 status 0: 0x1000251 class 0 map 0\nslot 0x323 status 2: 0x1000400 class 0 map 1';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hudgaps-')), file = path.join(dir, 'hudgaps.json');
{
    assert.strictEqual(onHud(TABLE), 'pop-up 0x1000600'); assert.strictEqual(onHud(null), '');
    assert.strictEqual(short('waiting (a stock pop-up shows in its place)'), 'BMW pop-up');
    assert.strictEqual(short('waiting (slot locked)'), 'slot locked');
    const g = new Gaps(file, quiet), POP = 'waiting (a stock pop-up shows in its place)';
    assert.strictEqual(g.step(0, true, false, 'idle', 'none'), false, 'the first picture has not come yet: no gap');
    g.step(1000, true, true, 'shown', 'none');
    assert.strictEqual(g.step(2000, true, false, POP, 'none'), true, 'asks at once');
    assert.strictEqual(g.step(2033, true, false, POP, 'none'), false);
    g.table(TABLE); g.table(TABLE);
    assert.strictEqual(g.step(3000, true, false, 'idle', 'none'), true, 'and once a second');
    g.step(3400, true, true, 'shown', 'active');
    assert.strictEqual(g.list.length, 1);
    assert.strictEqual(Gaps.line(g.list[0]), '1.4 s, BMW pop-up > idle, phone none to active, on HUD: pop-up 0x1000600');
    g.step(3500, true, false, POP, 'none'); g.step(3560, true, true, 'shown', 'none');
    assert.strictEqual(g.list.length, 1, 'a frame or two is not seen');
    g.step(4000, true, false, POP, 'none'); g.step(5000, false, false, 'off', 'none'); g.step(6000, true, true, 'shown', 'none');
    assert.strictEqual(g.list.length, 1, 'switched off: no gap');
    assert.strictEqual(new Gaps(file, quiet).list.length, 1, 'kept on the disk');
    let asked = 0;
    for (let t = 7000; t < 60000; t += 33) if (g.step(t, true, false, 'slot locked', 'none')) asked++;
    assert.strictEqual(asked, 8, 'a long gap does not ask for ever');
    for (let i = 0; i < 60; i++) { g.step(60000 + i * 400, true, i % 2 === 0, 'slot locked', 'none'); }
    assert.strictEqual(g.list.length, KEEP);
    assert.strictEqual(g.lines().length, 11); assert.ok(g.lines().every((l) => l.length <= 90));
    fs.writeFileSync(file, '{broken'); assert.deepStrictEqual(new Gaps(file, quiet).lines(), []);
    console.log('ok   HUD gaps: when, how long, why, what BMW showed');
}
{
    const s = new SpeedLag();
    assert.deepStrictEqual(s.lines(), []);
    s.sample(1000, 50); s.sample(1000, 50); s.sample(1100, 50); s.sample(1300, 50); s.sample(9000, 0);
    s.sent(1100, 1110); s.sent(1100, 1500); s.sent(1300, 1330);
    assert.deepStrictEqual(s.lines(), ['Speed from the car every 150 ms, at most 200 ms', 'Speed to the HUD in 20 ms, at most 30 ms']);
    assert.strictEqual(s.old(0, 50, OLD_MS), false); assert.strictEqual(s.old(0, 50, OLD_MS + 1), true, 'an old number is not shown');
    assert.strictEqual(s.old(0, 0, 1e6), false, 'a standing car sends none'); assert.strictEqual(s.old(undefined, 50, 1e6), false);
    console.log('ok   HUD speed: how late it is');
}
{
    const l = new CarLimit(), ev = (n, u) => ({ presentClassLimitSpeed: n, nextClassLimitSpeed: 254, unitOfMeasurementSpeedLimit: u === undefined ? 0 : u });
    assert.strictEqual(l.view(50, 0), null);
    l.feed(ev(10), 0);
    assert.deepStrictEqual(l.view(50.4, 10), { limit: 50, over: false }); assert.deepStrictEqual(l.view(50.6, 10), { limit: 50, over: true });
    assert.deepStrictEqual(l.view(null, 10), { limit: 50, over: false });
    assert.ok(l.view(50, HOLD_MS)); assert.strictEqual(l.view(50, HOLD_MS + 1), null);
    [0, 254, 255, 90, -1, 2.5].forEach((n) => { l.feed(ev(10), 0); l.feed(ev(n), 1); assert.strictEqual(l.view(50, 2), null, 'no limit: ' + n); });
    l.feed(ev(10, 1), 0); assert.strictEqual(l.view(50, 1), null, 'a unit not seen yet is not guessed');
    l.feed(ev(16), 100); l.feed(ev(16), 1100);
    assert.ok(l.view(50, 1100 + REPEAT_MS)); assert.strictEqual(l.view(50, 1101 + REPEAT_MS), null, 'a car that repeats it went quiet');
    l.feed(null, 5000); l.feed('x', 5000); l.reset(); assert.strictEqual(l.view(50, 5000), null);
    console.log('ok   HUD speed limit from the car\'s camera');
}
fs.readdirSync(dir).forEach((f) => fs.unlinkSync(path.join(dir, f))); fs.rmdirSync(dir);
