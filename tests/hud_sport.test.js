// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// The HUD's sport layouts (apps/p96_hud/sport.js) and their day or night (daynight.js): which values take the four
// places, nothing invented for a value the car does not send, a night picture that is darker and never flashes to black,
// the same choices everywhere a layout is picked. Plain node: node tests/hud_sport.test.js
const assert = require('assert');
const { Canvas } = require('../kit/runtime/canvas');
const H = require('../apps/p96_hud/hud-draw'), SP = require('../apps/p96_hud/sport'), DN = require('../apps/p96_hud/daynight');
const P = require('../apps/p96_hud/pages'), HK = require('../apps/p96_hud/hudkey'), D = require('../apps/p96_hud/demo'), M = require('../apps/p96_hud/modehud');
const SPORT = ['target', 'wings', 'tape'], names = (l) => l.map((r) => (r.sign ? 'SIGN' : r.label));

// the values: only what the car sends; what must be read keeps its place
const full = { torque: 312, pedal: 64.4, gLat: -0.417, oil: 104, coolant: 92, gearbox: 88 };
const vals = SP.sportValues(full, {}, null);
assert.deepStrictEqual(vals.map((v) => v.label + ' ' + v.value), ['Torque 310', 'Pedal 64', 'Side 0.42', 'Oil 104', 'Water 92', 'Gearbox 88']);
assert.deepStrictEqual(names(SP.cells({ sport: vals })), ['Torque', 'Pedal', 'Side', 'Oil']);
assert.deepStrictEqual(SP.sportValues({ oil: 90 }, {}, null).map((v) => v.label), ['Oil'], 'no value for what the car does not send');
assert.deepStrictEqual(SP.sportValues({}, {}, null), []);
assert.strictEqual(SP.sportValues({ torque: -40 }, {}, null)[0].value, '0', 'no torque below nothing');
const hot = SP.sportValues(full, { coolant: 'hot' }, null);
assert.ok(names(SP.cells({ sport: hot })).indexOf('Water') >= 0, 'hot water takes a place');
const busy = SP.cells({ sport: hot, tyre: { value: '1.9', tone: 'warm', wheels: { FL: 'warm' } }, limit: { limit: 50 } });
assert.deepStrictEqual(names(busy), ['Torque', 'Water', 'Tyre', 'SIGN']);
console.log('ok   the values: four places, what must be read stays');

// the pictures
const base = Object.assign({ gear: 3, rpm: 4700, max: 7000, shift: 6200, redline: 6500, cue: { from: 4900, at: 6200 }, speed: 87, unit: 'km/h', sport: vals }, {});
const paint = (layout, o) => { const cv = new Canvas(H.IW, H.IH); H.draw(cv, Object.assign({}, base, { layout: layout }, o)); return cv.d; };
const light = (d) => { let s = 0; for (let i = 0; i < d.length; i += 4) s += (d[i] * 3 + d[i + 1] * 6 + d[i + 2]) * d[i + 3] / 2550; return s; };
SPORT.forEach((l) => {
    const day = light(paint(l)), night = light(paint(l, { night: true, pulse: 1 }));
    assert.ok(night < day * 0.5, l + ': the night picture gives less than half the light (' + Math.round(100 * night / day) + ' %)');
    // at the shift point the night swells, it never goes dark and stays far under the day
    const now = { rpm: 6300, cue: { from: 4900, at: 6200, shift: true }, night: true }, lo = light(paint(l, Object.assign({ pulse: 0 }, now))), hi = light(paint(l, Object.assign({ pulse: 1 }, now)));
    assert.ok(lo > night * 0.6 && hi > lo && hi < day, l + ': the shift cue swells at night');
    // nothing sent at all: still a picture, no throw, no made up number
    paint(l, { gear: null, rpm: null, speed: null, sport: [], shift: null, redline: null, cue: null });
    [{ engineOff: true }, { hybrid: { ev: true, kw: 40, soc: 60 } }, { around: { } }, { downs: [2, 1] }].forEach((o) => paint(l, o));
});
// the other layouts, the cards and the cluster the same way: a clear day and night, the values staying
const sum = (cv) => light(cv.d), turnNow = { dir: 'RIGHT', dist: '350', unit: 'm', road: 'Main street', eta: '17:42' };
const more = { readouts: [{ label: 'Oil', value: '104' }, { label: 'Boost', value: '1.2' }], turn: turnNow, limit: { limit: 50 } };
['drive', 'track', 'turn', 'minimal'].forEach((l) => {
    [{}, { small: true }].forEach((o) => {
        const day = light(paint(l, Object.assign({}, more, o))), night = light(paint(l, Object.assign({ night: true, pulse: 1 }, more, o)));
        assert.ok(day > 0 && night < day * 0.5, l + (o.small ? ' small' : '') + ': less than half the light by night (' + Math.round(100 * night / day) + ' %)');
    });
});
const PD = require('../apps/p96_hud/panel-draw'), pf = { look: 'theme', speed: 87, speedUnit: 'km/h', rpm: 2900, max: 7000, redline: 6500, oil: 96, coolant: 89, outside: 7, tempUnit: '\u00b0C', limit: { value: 90 } };
Object.keys(PD.REGIONS).forEach((n) => {
    const r = PD.REGIONS[n], day = sum(PD.draw(n, new Canvas(r.w, r.h), pf)), night = sum(PD.draw(n, new Canvas(r.w, r.h), Object.assign({ night: true }, pf)));
    assert.ok(night > 0 && night < day * 0.6, 'cluster ' + n + ': darker by night (' + Math.round(100 * night / day) + ' %)');
});
// the cards over BMW's own cluster: their ground stays, what is written on it is darker; a new look is sent
const ground = (b) => { const cv = new Canvas(b.w, b.h); cv.clear(require('../apps/p96_hud/cluster-look').GROUND); return sum(cv); };
[['turnmark', turnNow, 'CARD', 'TurnMark'], ['regenmark', { state: 'running', minsLeft: 9, progress: 0.4 }, 'CARD', 'RegenMark'], ['coldmark', { oil: 41, unit: '\u00b0C' }, 'MARK', 'ColdMark'],
    ['centre', { cells: [{ label: 'Oil', value: 104, unit: '\u00b0C', warn: false, line: [90, 99, 104] }] }, 'BOX', 'Centre'], ['flapmark', { title: 'Flap open', sub: 'asked' }, 'CARD', 'FlapMark']].forEach((q) => {
    const M1 = require('../apps/p96_hud/' + q[0]), b = M1[q[2]], base0 = q[0] === 'coldmark' ? 0 : ground(b), n = Object.assign({ night: true }, q[1]);
    const day = sum(M1.draw(new Canvas(b.w, b.h), q[1])) - base0, night = sum(M1.draw(new Canvas(b.w, b.h), n)) - base0;
    assert.ok(night > 0 && night < day * 0.7, q[0] + ': darker by night (' + Math.round(100 * night / day) + ' %)');
    const key = new M1[q[3]]({ info() {}, warn() {} }).opt.key; assert.notStrictEqual(key(q[1]), key(n), q[0] + ': a new look is a new picture');
});
console.log('ok   by night less than half the light everywhere, the cue swells and does not flash');

// by night every word can still be read on the glass: on a real car values of (116, 110, 98) could be read, captions of
// (64, 62, 58) in the thin face could not be seen at all (2026-12-23). No text goes under that light, no small one is thin.
const lin = (v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
const lum = (c) => (0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])) * (c.length > 3 ? c[3] / 255 : 1);
const LEAST = lum([116, 110, 98]), LEAST_SMALL = LEAST * 1.3, text0 = Canvas.prototype.text;
/** Every text a picture draws: [words, size, light, font]. */
function wordsOf(paintIt) {
    const got = [];
    Canvas.prototype.text = function (t, x, y, size, c, o) { got.push([String(t), size, lum(c), (o && o.font) || 'label', c.slice(0, 3)]); return text0.apply(this, arguments); };
    try { paintIt(); } finally { Canvas.prototype.text = text0; }
    return got;
}
const { NIGHT } = SP, grey = (c) => String(c) === String(NIGHT.cap.slice(0, 3));
const LANES = D.LANES, seen = {};
const NIGHTS = [{}, { small: true }, { readouts: ['cold', 'warm', 'hot', null].map((t, i) => ({ label: ['Oil', 'Water', 'Boost', 'Intake'][i], value: '88', unit: 'bar', tone: t })), sport: SP.sportValues(full, { oil: 'cold', coolant: 'hot' }, null) },
    { limit: { limit: 50, over: true }, tyre: { value: '1.9', unit: 'bar', tone: 'high', wheels: { FL: 'high' } }, letter: 'D' }, { gear: 5, down: [4, 3], letter: 'M' },
    { cold: { rpm: 4500, word: 'COLD OIL', redline: 6500 }, shift: 4200, redline: 4500 }, { power: { pct: 12, why: 'air' } }, { ready: true }, { engineOff: true, rpm: 0, hybrid: { soc: 8, mode: 'HYBRID' } },
    { rpm: 0, gear: null, letter: 'D', hybrid: { ev: true, kw: 40, soc: 60, drive: 40, regen: 0, mode: 'ELECTRIC' } }, { rpm: 0, gear: null, hybrid: { ev: true, kw: -20, soc: 60, drive: 0, regen: 50 } },
    { rpm: 6600, cue: { from: 4900, at: 6200, limiter: true } }, { rpm: 6300, cue: { from: 4900, at: 6200, shift: true } }, { lap: { name: 'Lap 4', time: '1:42.3', delta: 0.31 } }, { lap: { name: 'Lap 4', time: '1:42.3', delta: -0.42 } },
    { guide: true, turn: Object.assign({}, turnNow, { exit: 2, name: 'Beograd', plates: [{ num: 'E75', kind: 'europe' }, { num: 'A1', kind: 'road' }], lanes: LANES, then: { dir: 'LEFT', text: '90 m' } }) },
    { around: true, slots: [{ kind: 'call', text: '2:41' }, { kind: 'cruise', text: '110', unit: 'km/h' }, { kind: 'cruise', text: '90', dim: true }] }, { around: true, bare: true }, { hold: true }, { hazard: { text: 'Accident', dist: '800', unit: 'm' } },
    { launch: { label: '0 to 100 km/h', time: 5.84, delta: -0.12 } }, { launch: { label: '0 to 100 km/h', time: 5.84, delta: null } }, { warn: { title: 'OIL TEMPERATURE', value: 148, unit: 'C', advice: 'Ease off', flash: true } }, { flap: { title: 'Flap open', sub: 'asked', bad: false } }];
H.LAYOUTS.forEach((l) => NIGHTS.forEach((o, i) => [false, true].forEach((small) => {
    wordsOf(() => paint(l, Object.assign({}, more, { night: true, pulse: 1, small: small }, o))).forEach((w) => {
        // the numbers of Tape's scale fade out at its ends, by day too
        if (l === 'tape' && /^\d$/.test(w[0]) && w[3] === 'bold') return;
        const at = l + (small ? ' small' : '') + ' ' + i + ': "' + w[0] + '" ';
        assert.ok(w[2] >= LEAST * 0.999, at + 'too dark for the glass (' + w[4] + ')');
        // the canvas gets the sizes of the glass (0.7 of the drawing's): what is small there is bold, and a grey one lighter
        if (w[1] < 26) { assert.notStrictEqual(w[3], 'label', at + 'thin'); if (grey(w[4])) assert.ok(w[2] >= LEAST_SMALL, at + 'a small word is lighter'); }
        seen[w[0]] = 1;
    });
})));
['TORQUE', 'OIL', 'PEDAL', 'DELTA', 'then', 'COLD OIL', '17:42', 'E75', 'HYBRID'].forEach((w) => assert.ok(seen[w], w + ' was looked at'));
// the cluster and its cards the same: a screen, never under the values' light
const CL = require('../apps/p96_hud/cluster-look');
['text', 'cap', 'acc', 'amber', 'red', 'good', 'grey'].forEach((k) => assert.ok(lum(CL.NIGHT[k]) >= LEAST, 'cluster ' + k + ' can be read by night'));
[pf, Object.assign({}, pf, { look: 'tiles' })].forEach((q) => Object.keys(PD.REGIONS).forEach((n) => wordsOf(() => PD.draw(n, new Canvas(PD.REGIONS[n].w, PD.REGIONS[n].h), Object.assign({ night: true }, q))).forEach((w) => assert.ok(w[2] >= LEAST * 0.999, 'cluster ' + n + ' "' + w[0] + '" can be read'))));
console.log('ok   by night every word is light enough and bold enough to be read');

// day or night: the car's word after 5 s, the sun until it speaks, the driver's choice before both
let dark = false; const d = new DN.DayNight(() => dark);
assert.strictEqual(d.night('auto', 0), false); dark = true;
assert.strictEqual(d.night('auto', 1000), false, 'the sun is asked once a minute'); assert.strictEqual(d.night('auto', 61000), true);
d.feed(1, 62000); assert.strictEqual(d.night('auto', 62000), false, 'the car first');
d.feed(2, 70000); assert.strictEqual(d.night('auto', 74000), false); d.feed(1, 74500); assert.strictEqual(d.night('auto', 80000), false, 'a bridge changes nothing');
d.feed({ dayNightChangeOver: 'NACHT' }, 90000); assert.strictEqual(d.night('auto', 95000), true);
d.feed(0, 96000); assert.strictEqual(d.night('auto', 101000), true, 'an unknown value changes nothing');
assert.strictEqual(d.night('day', 101000), false); assert.strictEqual(new DN.DayNight(() => false).night('night', 0), true);
console.log('ok   day and night');

// every place that picks a layout knows all of them, and nothing changes for a driver who picks none
const spec = require('../apps/p96_hud/app.json').settings, opt = (k) => spec.filter((s) => s.key === k)[0];
const all = P.LAYOUTS.map((l) => l[0]).sort();
assert.deepStrictEqual(P.LAYOUTS.slice(0, 3).map((l) => l[0]), SPORT);
assert.deepStrictEqual(H.LAYOUTS.slice().sort(), all); assert.deepStrictEqual(HK.ORDER.slice().sort(), all);
assert.deepStrictEqual(opt('hudLayout').options.map((o) => o[0]).sort(), all);
assert.strictEqual(opt('hudLayout').default, 'drive'); assert.strictEqual(opt('hudNight').default, 'auto');
const modes = ['modeComfort', 'modeEco', 'modeSport', 'modeSportPlus'].map(opt);
modes.forEach((s) => { assert.strictEqual(s.default, 'same'); SPORT.concat(H.OWN).forEach((l) => assert.ok(s.options.some((o) => o[0] === l), s.key + ' ' + l)); });
SPORT.concat(H.OWN).forEach((l) => assert.strictEqual(M.layoutFor('sport', { modeSport: l }), l));
assert.ok(D.frameAt(3600, P.DEFAULTS).sport.length >= 4, 'the demo shows them');
console.log('ok   the same ten layouts everywhere, off unless picked');

// Turn with no route: never an arrow (his car, 2026-12-23), the driver's values stand in its place; the gear and the
// revs do not move as a route starts or ends, and no other layout or the cluster's card draws a turn that is not there
const none = { dir: null, dist: null, road: null }, noValues = { readouts: [], limit: null };
const lit = (d, from, to) => { let n = 0; for (let i = from * H.IW * 4; i < to * H.IW * 4; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 30) n++; return n; };
[{}, { small: true }, { night: true, pulse: 1 }, { around: {}, slots: [] }].forEach((o) => {
    const what = JSON.stringify(o), at = (y) => Math.round(y * H.IH / H.DH), top = at(150);
    [none, null, {}].forEach((t) => assert.strictEqual(lit(paint('turn', Object.assign({ turn: t }, noValues, o)), 0, top), 0, 'no route: nothing where the arrow stood ' + what));
    assert.ok(lit(paint('turn', Object.assign({ turn: turnNow }, noValues, o)), 0, top) > 100, 'a route: its arrow ' + what);
    const a = paint('turn', Object.assign({}, more, { turn: none, limit: null }, o)), b = paint('turn', Object.assign({}, more, { limit: null }, o));
    assert.ok(lit(a, 0, top) > 50, 'the values are there without a route ' + what);
    const low = at(188) * H.IW * 4;
    assert.ok(Buffer.from(a.slice(low)).equals(Buffer.from(b.slice(low))), 'the gear and the revs stay in place ' + what);
    H.LAYOUTS.filter((l) => l !== 'turn').forEach((l) => assert.ok(Buffer.from(paint(l, Object.assign({}, more, o))).equals(Buffer.from(paint(l, Object.assign({}, more, { turn: none }, o)))), l + ' draws no turn'));
});
{
    const cv = new Canvas(100, 100);
    cv.clear([0, 0, 0, 255]);
    [null, undefined, ''].forEach((d) => H.bigArrow(cv, 10, 10, 60, d, [255, 255, 255, 255], 8));
    assert.strictEqual(light(cv.d), 0, 'no direction, no arrow');
    H.bigArrow(cv, 10, 10, 60, 'STRAIGHT_ON', [255, 255, 255, 255], 8);
    assert.ok(light(cv.d) > 0);
}
console.log('ok   Turn without a route: no arrow, the values in its place');
