// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// The HUD's layouts for the driver's own values (apps/p96_hud/valuelooks.js: Arc, Horizon, Frame): what they show, by day
// and by night, on a small HUD and in Russian, with every mark over them. Plain node: node tests/hud_valuelooks.test.js
const assert = require('assert');
const { Canvas } = require('../kit/runtime/canvas'), i18n = require('../kit/runtime/i18n');
const H = require('../apps/p96_hud/hud-draw'), V = require('../apps/p96_hud/valuesets'), P = require('../apps/p96_hud/pages'), D = require('../apps/p96_hud/demo');
const HK = require('../apps/p96_hud/hudkey'), VF = require('../apps/p96_hud/valuefonts'), U = require('../lib/units').of('metric');
const LOOKS = ['arc', 'horizon', 'frame'];
assert.deepStrictEqual(H.OWN, LOOKS);
VF.NAMES.forEach((n) => assert.ok(VF.there(n), 'the letters ' + n + ' are in the package'));

const car = { oil: 104, coolant: 96, gearbox: 86, torque: 312, rpm: 5020, boost: 0.9, gLat: 0.42, gLong: 0.31, outside: -7 };
const pk = new V.Peaks(); [0, 1].forEach(() => pk.feed({ oil: 112, coolant: 101, gearbox: 92, torque: 410, rpm: 6320, boost: 1.3, gLat: 0.91, gLong: 0.6 }));
const tiles = (ids, x) => V.tilesOf({ ids: ids }, Object.assign({}, car, x), pk, U);
const SIX = ['boost', 'torque', 'power', 'side', 'oil', 'gearbox'], FOUR = ['power', 'torque', 'boost', 'oil'];
const text0 = Canvas.prototype.text;
/** The picture and every text in it: { d, words: [[text, size, colour, font, x, y, align, width]] }, places in the design space. */
function paint(l, o) {
    const cv = new Canvas(H.IW, H.IH), words = [], k = H.IW / H.DW;
    Canvas.prototype.text = function (t, x, y, z, c, q) { const w = this.textWidth(String(t), z, q) / k, a = (q && q.align) || 'left', x0 = x / k - (a === 'right' ? w : a === 'center' ? w / 2 : 0);
        words.push({ t: String(t), z: z, c: c, font: (q && q.font) || 'label', x: x0, r: x0 + w, y: y / k }); return text0.apply(this, arguments); };
    try { H.draw(cv, Object.assign({ layout: l, t: 1000, pulse: 1, blink: true, rpm: 5020, gear: 4, speed: 87 }, o)); } finally { Canvas.prototype.text = text0; }
    return { d: cv.d, words: words };
}
const said = (p) => p.words.map((w) => w.t);
const light = (d) => { let s = 0; for (let i = 0; i < d.length; i += 4) s += (d[i] * 3 + d[i + 1] * 6 + d[i + 2]) * d[i + 3] / 2550; return s; };
/** lit points in a box of the design space */
const lit = (d, x0, y0, x1, y1) => { const k = H.IW / H.DW; let n = 0; for (let y = Math.ceil(y0 * k); y < Math.min(H.IH, y1 * k); y++) for (let x = Math.ceil(x0 * k); x < Math.min(H.IW, x1 * k); x++) { const i = (y * H.IW + x) * 4; if (d[i] + d[i + 1] + d[i + 2] > 24 && d[i + 3] > 24) n++; } return n; };

LOOKS.forEach((l) => {
    const p = paint(l, { tiles: tiles(SIX) }), s = said(p);
    ['0.9', '312', '0.42', '104', '86'].forEach((v) => assert.ok(s.indexOf(v) >= 0, l + ' shows ' + v));
    ['1.3', '410', '112', '92', '0.91'].forEach((v) => assert.ok(s.indexOf(v) >= 0, l + ': the highest ' + v));
    const z = (v) => Math.max.apply(null, p.words.filter((w) => w.t === v).map((w) => w.z));
    ['312', '104', '86'].forEach((v) => assert.ok(z('0.9') > z(v) * 1.4, l + ': the first value is the large one'));
    // a value the car does not send leaves no hole and no number; none at all: the Drive layout
    const some = said(paint(l, { tiles: tiles(SIX, { boost: null, gearbox: null }) }));
    assert.ok(some.indexOf('BOOST') < 0 && some.indexOf('GEARBOX') < 0 && some.indexOf('312') >= 0, l + ': only what the car sends');
    const f0 = { tiles: V.tilesOf({ ids: SIX }, {}, null, U), readouts: [{ label: 'Oil', value: '88', unit: '°C' }] };
    assert.ok(Buffer.from(paint(l, f0).d).equals(Buffer.from(paint('drive', f0).d)), l + ': no value at all shows Drive');
    assert.ok(Buffer.from(paint(l, { readouts: f0.readouts }).d).equals(Buffer.from(paint('drive', { readouts: f0.readouts }).d)));
    // hot is red, warm amber, by the shared limits
    const col = (o) => paint(l, { tiles: tiles(['torque', 'oil', 'coolant', 'power'], { oil: o }) }).words.filter((w) => w.t === String(o))[0].c;
    const hot = col(150), warm = col(require('../lib/engine').TEMPS.oil.warm + 1);
    assert.ok(hot[0] > 180 && hot[1] < 110, l + ': hot is red ' + hot); assert.ok(String(warm) !== String(hot) && String(warm) !== String(col(100)), l + ': warm has its own colour');
    // the shift point and the limiter light the whole look
    const calm = light(p.d), a = paint(l, { tiles: tiles(SIX), cue: { shift: true } }), r = paint(l, { tiles: tiles(SIX), cue: { shift: true, limiter: true } });
    assert.ok(!Buffer.from(a.d).equals(Buffer.from(p.d)) && !Buffer.from(a.d).equals(Buffer.from(r.d)) && light(a.d) > calm * 0.7, l + ': the cue shows');
    // the set's name after a change, away while words of the moment stand there
    const T1 = { tiles: tiles(SIX), setName: 'Track' };
    assert.ok(said(paint(l, T1)).indexOf('TRACK') >= 0, l + ' says the set');
    assert.ok(said(paint(l, Object.assign({ hold: true }, T1))).indexOf('TRACK') < 0, l + ': Auto Hold comes first');
});
console.log('ok   the values, the first one large, the highest beside them, nothing invented');

// read by night, calm: the limits of a real windscreen (tests/hud_sport.test.js)
const lin = (v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
const lum = (c) => (0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])) * (c.length > 3 ? c[3] / 255 : 1), LEAST = lum([116, 110, 98]);
const ARROWS = { left: 'lit', right: 'lit', color: [60, 220, 90], dim: [20, 60, 30] }, TYRE = { value: '1.9', unit: 'bar', tone: 'high', wheels: { FL: 'high' } };
const CASES = [{ tiles: tiles(SIX) }, { tiles: tiles(FOUR) }, { tiles: tiles(['rpm', 'brake', 'accel', 'side', 'coolant', 'outside'], { gLong: -0.4, oil: 30 }), setName: 'Everyday' }, { tiles: tiles(['oil', 'coolant', 'gearbox', 'outside'], { oil: 150, coolant: 140, outside: -28 }) },
    { tiles: tiles(SIX), cue: { shift: true } }, { tiles: tiles(SIX), tyre: TYRE, limit: { limit: 120, over: true }, arrows: ARROWS, hold: true }, { tiles: tiles(FOUR), limit: { limit: 50 }, blind: { left: 'warn', right: 'acute' }, arrows: ARROWS, hazard: { text: 'Traffic jam ahead', dist: '1.2', unit: 'km' } }];
['en', 'ru'].forEach((lng) => {
    i18n.setLanguage(lng);
    LOOKS.forEach((l) => CASES.forEach((o, i) => [false, true].forEach((small) => {
        const at = [l, lng, i, small ? 'small' : 'whole'].join(' ') + ': ', day = paint(l, Object.assign({ small: small }, o)), night = paint(l, Object.assign({ small: small, night: true }, o));
        // (i 3: hot oil and coolant in red, which stays strong by night; the small HUD has fewer lines to take away)
        assert.ok(light(night.d) < light(day.d) * (i === 3 ? 0.62 : small ? 0.52 : 0.5), at + 'about half the light by night at most (' + Math.round(100 * light(night.d) / light(day.d)) + ' %)');
        night.words.forEach((w) => { assert.ok(lum(w.c) >= LEAST * 0.999, at + '"' + w.t + '" is too dark for the glass (' + w.c + ')'); if (w.z < 26) assert.notStrictEqual(w.font, 'label', at + '"' + w.t + '" is thin'); });
        [day, night].forEach((p) => {
            // BMW's own row under the picture stays free, and nothing runs out of the glass
            assert.strictEqual(lit(p.d, 51, 297, 320, 343), 0, at + 'BMW\'s row is free'); assert.strictEqual(lit(p.d, 400, 301, 800, 338), 0, at + 'the slots are free');
            p.words.forEach((w) => assert.ok(w.x >= 40 && w.r <= 760 && w.y <= 292, at + '"' + w.t + '" inside: ' + [w.x, w.r, w.y].map(Math.round)));
            // words beside each other never touch (the same line: the baselines closer than 9)
            p.words.forEach((a, n) => p.words.slice(n + 1).forEach((b) => { if (Math.abs(a.y - b.y) < 9) assert.ok(a.r <= b.x + 1 || b.r <= a.x + 1, at + '"' + a.t + '" runs into "' + b.t + '"'); }));
        });
    })));
});
i18n.setLanguage('en');
console.log('ok   day and night, small, Russian, with every mark: readable, apart, BMW\'s row free');

// the driver's units and set reach the picture; the app knows when a look is picked; the key says the set or that none shows
const f = P.shown(Object.assign(D.frameAt(3600), { set: { name: 'x', ids: ['oil', 'torque', 'boost', 'power'] } }), require('../lib/units').of('imperial'));
assert.deepStrictEqual(f.tiles.map((q) => q.id), ['oil', 'torque', 'boost', 'power']); assert.strictEqual(f.tiles[0].unit, '°F'); assert.strictEqual(f.tiles[1].unit, 'lb-ft');
assert.deepStrictEqual(P.shown({ vals: {}, set: V.FIRST[0], peaks: pk }, 'metric').tiles.map((q) => q.value), [null, null, null, null, null, null], 'a silent car: no numbers');
assert.strictEqual(P.hudOwn((k) => ({ hudLayout: 'drive', modeSport: 'frame' })[k]), true); assert.strictEqual(P.hudOwn(() => 'same'), false);
assert.strictEqual(HK.next('values', { values: true, set: 'Track' }).words.title, 'Track'); assert.ok(HK.next('values', {}).words.bad);
console.log('ok   the driver\'s units and set');
