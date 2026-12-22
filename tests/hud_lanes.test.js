// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// The lanes and the turn after the next one (apps/p96_hud/lanes.js) on the HUD's Turn card and the cluster's card,
// and the roundabout's exit: drawn only with their setting, the window of lanes, the distance between two turns.
const assert = require('assert');
const { Canvas } = require('../kit/runtime/canvas');
const Lanes = require('../apps/p96_hud/lanes');
const H = require('../apps/p96_hud/hud-draw');
const TM = require('../apps/p96_hud/turnmark');
const D = require('../apps/p96_hud/demo');
const Nav = require('../apps/p96_hud/nav');
const P = require('../apps/p96_hud/pages');

const lane = (follow, hi, others, info) => ({ follow: follow || 'NONE', follows: follow ? [follow] : [], others: others || [], hi: !!hi, info: info || 'NONE' });
const turn = { dir: 'RIGHT', dist: '350', unit: 'm', road: 'Berliner Ring', eta: '17:42', exit: null, lanes: D.LANES, then: { dir: 'LEFT', gap: 90, text: '90 m' } };
const pic = (t, o) => { const c = new Canvas(H.IW, H.IH); H.draw(c, Object.assign({ layout: 'turn', gear: 4, rpm: 2000, shift: 6000, redline: 6500, max: 7500, turn: t }, o)); return Buffer.from(c.d); };

{
    assert.strictEqual(Lanes.has(null), false); assert.strictEqual(Lanes.has({ lanes: null, then: null }), false);
    assert.strictEqual(Lanes.has({ lanes: { lanes: [] }, then: null }), false);
    assert.strictEqual(Lanes.has(turn), true); assert.strictEqual(Lanes.has({ lanes: null, then: { dir: 'LEFT' } }), true);
    // highlighted lanes win; then the recommended one; then every lane with an arrow for the route
    assert.deepStrictEqual(Lanes.shown({ rec: 0, lanes: [lane('LEFT'), lane('RIGHT', true)] }).map((q) => q.good), [false, true]);
    assert.deepStrictEqual(Lanes.shown({ rec: 0, lanes: [lane('LEFT'), lane('RIGHT')] }).map((q) => q.good), [true, false]);
    assert.deepStrictEqual(Lanes.shown({ rec: null, lanes: [lane('LEFT'), lane(null)] }).map((q) => q.good), [true, false]);
    // a wide road: six lanes at most, the ones to take always among them
    for (let a = 0; a < 10; a++) {
        const w = Lanes.shown({ rec: null, lanes: Array.from({ length: 10 }, (x, i) => lane('STRAIGHT_ON', i === a)) });
        assert.strictEqual(w.length, Lanes.MOST); assert.strictEqual(w.filter((q) => q.good).length, 1, 'lane ' + a + ' to take is shown');
    }
    assert.strictEqual(Lanes.shown({ rec: 0, lanes: [lane(null, false, [], 'BLOCKED')] })[0].blocked, true);
    console.log('ok   hud lanes: which lanes show, and which are to take');
}

{
    assert.strictEqual(Nav.gapText(92, { unit: 'm' }), '90 m'); assert.strictEqual(Nav.gapText(92, { unit: 'km' }), '90 m');
    assert.strictEqual(Nav.gapText(92, { unit: 'mi', uk: true }), '100 yd'); assert.strictEqual(Nav.gapText(92, { unit: 'mi', uk: false }), '300 ft');
    assert.strictEqual(Nav.gapText(2, { unit: 'm' }), '10 m');
    [null, 0, -5, NaN].forEach((g) => assert.strictEqual(Nav.gapText(g, { unit: 'm' }), null));
    console.log('ok   hud lanes: the way between two turns in the phone\'s own unit');
}

{
    const bare = Object.assign({}, turn, { lanes: null, then: null });
    assert.ok(pic(turn).equals(pic(bare)), 'off: no lanes and no turn after');
    assert.ok(!pic(turn, { guide: true }).equals(pic(bare, { guide: true })), 'on: they are there');
    assert.ok(!pic(Object.assign({}, bare, { exit: 2 })).equals(pic(bare)), 'a roundabout\'s exit always');
    const row = P.APP_ROWS.filter((r) => r.key === 'navLanes')[0];
    assert.strictEqual(row.default, false, 'off until the driver turns it on');
    // every direction the car knows draws, on both cards
    ['STRAIGHT_ON', 'LEFT', 'SLIGHT_LEFT', 'HARD_LEFT', 'RIGHT', 'SLIGHT_RIGHT', 'HARD_RIGHT', 'UTURN_RIGHT', 'UTURN_LEFT', 'DESTINATION', 'NEW_ONE'].forEach((d) => {
        const t = Object.assign({}, turn, { lanes: { rec: null, lanes: [lane(d, true), lane(null)] }, then: { dir: d, text: null } });
        assert.ok(!pic(t, { guide: true }).equals(pic(bare, { guide: true })), d);
        TM.draw(new Canvas(TM.TALL.w, TM.TALL.h), t);
    });
    console.log('ok   hud lanes: drawn only with the setting; the exit of a roundabout always');
}

{
    assert.strictEqual(TM.TALL.y + TM.TALL.h, TM.CARD.y + TM.CARD.h, 'the taller card ends in the same place');
    assert.ok(TM.TALL.y >= 80 && TM.TALL.x === TM.CARD.x && TM.TALL.w === TM.CARD.w, 'inside the map slot');
    const m = new TM.TurnMark({ info() {}, warn() {} }), key = () => m.opt.key(turn), k0 = key();
    assert.strictEqual(m.cv.h, TM.CARD.h); assert.strictEqual(JSON.parse(k0).pop(), null);
    m.guide(true); assert.strictEqual(m.cv.h, TM.TALL.h); assert.notStrictEqual(key(), k0, 'a changed lane sends the card again');
    let dropped = 0; m._drop = () => { dropped++; };
    m.guide(true); assert.strictEqual(dropped, 0, 'no new layer without a change');
    m.guide(false); assert.strictEqual(dropped, 1); assert.strictEqual(key(), k0);
    console.log('ok   hud lanes: the cluster\'s card a line taller, its layer made again only on a change');
}
