// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// A plug-in hybrid on the HUD (apps/p96_hud/hybrid.js, T799): which car it is, the charge, the mode, EV and the electric
// power; the lane model for the yellow arrow (lanemodel.js, T797); a watch only while it is wanted (watchwhile.js).
const assert = require('assert');
const { Hybrid, modeWord, PHEV_MODES, MODES, NEEDLE_MS, SOC_MS, OFF_MS } = require('../apps/p96_hud/hybrid');
const { LaneModel, EVERY_MS, FRESH_MS } = require('../apps/p96_hud/lanemodel');
const { watchWhile, RETRY_MS } = require('../apps/p96_hud/watchwhile');
const Ind = require('../apps/p96_hud/indicator');
const EM = require('../apps/p96_electric/model');
const H = require('../apps/p96_hud/hud-draw');
const P = require('../apps/p96_hud/pages');
const { Canvas } = require('../kit/runtime/canvas');

const needle = (d, r) => ({ displayActualValuePowerRelative: [{ displayActualValuePowerRelativeDrivingElectric: d, displayActualValuePowerRelativeRecuperation: r }] });
const soc = (n) => [{ displayChargingConditionHighVoltageStorage: n }];

{
    // nothing says plug-in: nothing shows, also with the engine off (a mild hybrid coasts too)
    const h = new Hybrid(null, {});
    h.power(needle(40, 0), 0); h.charge(soc(120), 0);
    assert.strictEqual(h.view(0, { rpm: 0, mode: 4 }), null); assert.strictEqual(h.view(9000, { rpm: 0, mode: 'COMFORT' }), null);
    const v = h.view(9500, { rpm: 0, mode: 20 });
    assert.deepStrictEqual(v, { soc: 60, mode: 'ELECTRIC', ev: false, drive: 40, regen: 0, kw: null }, 'its own driving mode says it is one');
    assert.strictEqual(h.view(9500 + OFF_MS, { rpm: 0, mode: 4 }).ev, true, 'and it stays one; EV after a moment at 0 rpm');
    assert.strictEqual(h.view(13000, { rpm: 900, mode: 4 }).ev, false); assert.strictEqual(h.view(30000, { rpm: null, mode: 4 }).ev, false, 'no value is not a stopped engine');
    console.log('ok   hud hybrid: only a car that says it is a plug-in; EV once the engine has stopped');
}
{
    let share = { kind: 'phev', soc: 63.6 }, batt = { readings: { hvV: 350, hvA: -100 } };
    const h = new Hybrid(null, { share: () => share, batt: () => batt });
    h.view(0, { rpm: 0 }); h.charge(soc(100), 0); h.power(needle(42, 0), OFF_MS);
    let v = h.view(OFF_MS, { rpm: 0, mode: 'PHEV_HYBRID_STANDARD' });
    assert.deepStrictEqual(v, { soc: 64, mode: 'HYBRID', ev: true, drive: 42, regen: 0, kw: 35 }, 'Electric\'s charge first; the needle says which way');
    h.power(needle(0, 30), OFF_MS + 100); assert.strictEqual(h.view(OFF_MS + 100, { rpm: 0 }).kw, -35);
    batt = null; share = null; v = h.view(OFF_MS + 2000, { rpm: 0 });
    assert.strictEqual(v.kw, null); assert.strictEqual(v.soc, 50, 'Electric closed: the car\'s own charge'); assert.strictEqual(v.regen, 30);
    v = h.view(OFF_MS + 100 + Math.max(NEEDLE_MS, SOC_MS), { rpm: 0 });
    assert.deepStrictEqual([v.soc, v.drive, v.regen], [null, null, null], 'old values go');
    // no value codes, and a provider that throws
    h.power(needle(255, 255), 90000); h.charge(soc(255), 90000);
    h.src.share = () => { throw new Error('x'); }; v = h.view(90001, { rpm: 0 });
    assert.deepStrictEqual([v.soc, v.drive], [null, null]);
    [null, undefined, 5, 'x', {}, [], [null]].forEach((x) => { h.power(x, 1); h.charge(x, 1); });
    const bev = new Hybrid(null, { share: () => ({ kind: 'bev', soc: 80 }) });
    assert.strictEqual(bev.view(0, { rpm: null }).ev, true, 'an electric car has no engine');
    assert.strictEqual(new Hybrid(null, { share: () => ({ kind: 'none', soc: 80 }) }).view(0, { rpm: 0 }), null);
    console.log('ok   hud hybrid: charge, kW and the needle, each only while fresh');
}
{
    // the same modes as the Electric app knows
    Object.keys(PHEV_MODES).concat(Object.keys(MODES)).forEach((k) => {
        const e = EM.driveModeOf(k), w = modeWord(k);
        assert.ok(e, 'Electric knows mode ' + k);
        assert.strictEqual(e.sport, /SPORT|BOOST/.test(w), k); assert.strictEqual(e.electric, w === 'ELECTRIC', k); assert.strictEqual(e.hybrid, /^HYBRID/.test(w), k);
    });
    [null, undefined, '', 0, 99, 'constructor'].forEach((k) => assert.strictEqual(modeWord(k), null));
    console.log('ok   hud hybrid: the driving modes as the Electric app has them');
}
{
    const draw = (layout, o) => { const c = new Canvas(H.IW, H.IH); H.draw(c, Object.assign({ layout: layout, gear: 4, rpm: 0, shift: 6000, redline: 6500, max: 7500, readouts: [], turn: {} }, o)); return Buffer.from(c.d); };
    H.LAYOUTS.forEach((l) => {
        const hy = { soc: 64, mode: 'ELECTRIC', ev: true, drive: 40, regen: 0, kw: 30 }, off = draw(l, { engineOff: true });
        assert.ok(draw(l, { engineOff: true, hybrid: null }).equals(off), l + ': without the setting as before');
        const a = draw(l, { hybrid: hy });
        assert.ok(!a.equals(off)); assert.ok(!a.equals(draw(l, { hybrid: Object.assign({}, hy, { drive: 0, regen: 40, kw: -20 }) })), l + ': recuperation the other way');
        draw(l, { hybrid: { soc: null, mode: null, ev: true, drive: null, regen: null, kw: null } });
    });
    ['hybridHud', 'oncomingArrow'].forEach((k) => assert.strictEqual(P.APP_ROWS.filter((r) => r.key === k)[0].default, false, k + ' off by default'));
    console.log('ok   hud hybrid: every layout, and nothing new without the setting');
}
{
    const side = (type, there, sure) => [{ laneType: type, lane_existence_probability: there, lane_type_existence_probability: sure }];
    const said = [], m = new LaneModel({ info: (s) => said.push(s) }), none = { left: false, right: false };
    assert.strictEqual(m.known(), false); assert.deepStrictEqual(m.oncoming(0), none);
    [null, undefined, 3, [], {}, [{}]].forEach((v) => m.feed(v, 0)); assert.strictEqual(m.known(), false, 'nothing usable: not known');
    m.feed([{ laneLeft: side(3, 0.9, 0.8), laneRight: side(1, 0.9, 0.9) }], 1000);
    assert.strictEqual(m.known(), true); assert.deepStrictEqual(m.oncoming(1100), { left: true, right: false });
    m.feed([{ laneLeft: side(1, 0.9, 0.9) }], 1000 + EVERY_MS - 1); assert.strictEqual(m.oncoming(1300).left, true, 'one in ' + EVERY_MS + ' ms is read');
    assert.deepStrictEqual(m.oncoming(1000 + FRESH_MS), none, 'an old one says nothing');
    const one = (l) => { const q = new LaneModel(null); q.feed({ laneRight: l }, 5); return q.oncoming(5).right; };
    assert.strictEqual(one(side('LANE_TYPE_ONCOMING', 0.6, 0.6)), true); assert.strictEqual(one(side({ name: 'ONCOMING' }, 0.6, 0.6)), true);
    assert.strictEqual(one(side(3, 0.4, 0.9)), false); assert.strictEqual(one(side(3, 0.9, 0.4)), false); assert.strictEqual(one(side(3, 0.9)), false, 'not said how sure: no');
    assert.strictEqual(one([{ lane_laneType: 3, x_lane_existence_probability: 1, x_lane_type_existence_probability: 1 }]), true, 'a name with its struct in front');
    assert.strictEqual(said.length, 2); m.feed([{ laneLeft: side(3, 0.7, 0.8), laneRight: side(1, 0.9, 0.9) }], 9000); assert.strictEqual(said.length, 2, 'each kind once in the log');
    const s = { arrowColor: 'green' }, on = { left: true, right: false }, col = (v, o) => Ind.arrowsOf(v, s, false, o).color;
    assert.deepStrictEqual(col({ side: 'left', lit: true }, on), Ind.COLORS.yellow); assert.deepStrictEqual(col({ side: 'right', lit: true }, on), Ind.COLORS.green);
    assert.deepStrictEqual(col({ side: 'both', lit: true }, on), Ind.COLORS.green, 'hazard lights keep their colour'); assert.deepStrictEqual(col({ side: 'left', lit: true }, null), Ind.COLORS.green);
    console.log('ok   hud oncoming lane: only when the car is sure, fresh, and only the arrow towards it');
}
(async () => {
    const tick = () => new Promise((r) => setImmediate(r));
    let t = 0, starts = 0, stops = 0, fail = true;
    const step = watchWhile(() => { starts++; return Promise.resolve(fail ? { error: 'no config' } : { shutdown: () => { stops++; return Promise.resolve(); } }); }, null, 'x', () => t);
    step(false); await tick(); assert.strictEqual(starts, 0, 'not wanted: nothing');
    step(true); step(true); await tick(); await tick(); assert.strictEqual(starts, 1);
    step(true); await tick(); assert.strictEqual(starts, 1, 'a failed one waits'); t = RETRY_MS; fail = false;
    step(true); await tick(); await tick(); step(true); await tick(); assert.strictEqual(starts, 2, 'then once');
    step(false); await tick(); await tick(); step(false); await tick(); assert.strictEqual(stops, 1, 'let go once');
    step(true); await tick(); await tick(); assert.strictEqual(starts, 3);
    console.log('ok   hud watch while wanted: one start, one stop, a failure retried later');
})().catch((e) => { console.error(e); process.exit(1); });
