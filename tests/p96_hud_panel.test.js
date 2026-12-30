// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// Our picture on the instrument cluster (apps/p96_hud/panel.js, panel-draw.js; I96, I276, D71): BMW's gear and messages
// cut out before anything is drawn, nothing without a renderer that cuts, nothing before the display is up two minutes,
// only what changed after the first pictures, the whole ones a second apart, and nothing small.
const assert = require('assert');
const EventEmitter = require('events');
const { Canvas } = require('../kit/runtime/canvas');
const D = require('../apps/p96_hud/panel-draw');
const PN = require('../apps/p96_hud/panel');

const f = { look: 'theme', speed: 87, speedUnit: 'km/h', limit: { value: 90 }, rpm: 2900, max: 7000, redline: 6500, cold: { rpm: 4200 },
    oil: 62, coolant: 89, outside: 7, tempUnit: '°C', mode: 'Sport' };

// every region draws, opaque, and nothing of ours in BMW's places
['theme', 'tiles'].forEach((look) => {
    const q = Object.assign({}, f, { look: look, tiles: [{ label: 'Oil', value: 104, unit: '°C', kind: 'arc', k: 0.6 }], tyres: { p: { FL: 2.4, FR: 2.4, RL: 2.1, RR: 2.4 }, target: { FL: 2.4, FR: 2.4, RL: 2.4, RR: 2.4 }, unit: 'bar' } });
    Object.keys(D.REGIONS).forEach((n) => {
        const r = D.REGIONS[n], cv = new Canvas(r.w, r.h);
        D.draw(n, cv, q);
        let lit = 0;
        for (let i = 0; i < cv.d.length; i += 4) { assert.strictEqual(cv.d[i + 3], 255, n + ': opaque'); if (cv.d[i] + cv.d[i + 1] + cv.d[i + 2] > 200) lit++; }
        assert.ok(lit > 500, look + ' ' + n + ': draws something');
        // nothing lit where BMW's gear is (the cut-out shows it): our pixels there would be cut anyway, but none are meant
        D.CUTS.forEach((c) => {
            for (let y = Math.max(c.y, r.y); y < Math.min(c.y + c.h, r.y + r.h); y++) for (let x = Math.max(c.x, r.x); x < Math.min(c.x + c.w, r.x + r.w); x++) {
                const i = ((y - r.y) * r.w + (x - r.x)) * 4;
                assert.ok(cv.d[i] + cv.d[i + 1] + cv.d[i + 2] < 120, look + ' ' + n + ': nothing bright in BMW\'s place at ' + x + ',' + y);
            }
        });
    });
});
console.log('ok   p96_hud panel: every region draws, opaque, BMW\'s places left dark');

// F243 (T323): pure black from y 636 down on the panel, the faint glow behind the dials too
['theme', 'tiles'].forEach((look) => Object.keys(D.REGIONS).forEach((n) => {
    const r = D.REGIONS[n], cv = D.draw(n, new Canvas(r.w, r.h), Object.assign({}, f, { look: look, speed: 250, rpm: 6900 }));
    for (let y = Math.max(0, D.FLOOR_Y - r.y); y < r.h; y++) for (let x = 0; x < r.w; x++) {
        const i = (y * r.w + x) * 4;
        assert.ok(cv.d[i] + cv.d[i + 1] + cv.d[i + 2] === 0, look + ' ' + n + ': black at ' + (r.x + x) + ',' + (r.y + y));
    }
}));
assert.strictEqual(D.FLOOR_Y, 636);
console.log('ok   p96_hud panel: nothing of ours below y 636');

// nothing small: every text at least 24 px and every line at least 3 px (owner 2026-12-10)
{
    const sizes = [], widths = [];
    const spy = (r) => { const cv = new Canvas(r.w, r.h), t = cv.text.bind(cv), l = cv.line.bind(cv); cv.text = (s, x, y, size, c, o) => { sizes.push(size); return t(s, x, y, size, c, o); }; cv.line = (a, b, c2, d, w, c) => { widths.push(w); return l(a, b, c2, d, w, c); }; return cv; };
    ['theme', 'tiles'].forEach((look) => Object.keys(D.REGIONS).forEach((n) => D.draw(n, spy(D.REGIONS[n]), Object.assign({}, f, { look: look, tiles: [{ label: 'Side g', value: 0.4, decimals: 2, unit: 'g', kind: 'bar', k: 0.3, warn: true, note: 'high' }] }))));
    assert.ok(sizes.length > 20 && Math.min.apply(null, sizes) >= D.MIN_TEXT, 'text at least 24 px, smallest ' + Math.min.apply(null, sizes));
    assert.ok(Math.min.apply(null, widths) >= D.MIN_LINE, 'lines at least 3 px');
    console.log('ok   p96_hud panel: nothing small on the cluster');
}

// an unknown value is left out, never a number made up
{
    const cv = new Canvas(D.REGIONS.centre.w, D.REGIONS.centre.h), seen = [];
    const t = cv.text.bind(cv); cv.text = (s, x, y, size, c, o) => { seen.push(String(s)); return t(s, x, y, size, c, o); };
    D.draw('centre', cv, { look: 'tiles', tiles: [{ label: 'Torque', value: null, unit: 'Nm' }, { label: 'Oil', value: 90, unit: '°C' }] });
    assert.ok(seen.indexOf('Oil') >= 0 && seen.indexOf('Torque') < 0, 'a tile with no value is not drawn');
    console.log('ok   p96_hud panel: unknown values left out');
}

function fakeRenderer(cuts) {
    const cr = new EventEmitter(), live = new Set(), cutouts = [], sent = [];
    let ref = 0;
    Object.assign(cr, { ready: false, targets: 'panel:1920x720 hud:800x480', cuts: cuts, connect() {}, close() {}, set() {}, status() {},
        image(o) { live.add(++ref); sent.push(['image', ref, o]); return ref; }, host(r, src, card) { sent.push(['host', r, src, card]); }, unhost() { cr.hostedNow = false; sent.push(['unhost']); }, drop(r) { live.delete(r); },
        pixels(r, rects, px) { sent.push(['pixels', r, rects ? rects.length : 'whole', px.length]); return true; },
        cutout(c) { cutouts.push(c.id); sent.push(['cutout', c.id]); }, uncut(c) { cutouts.splice(cutouts.indexOf(c.id), 1); } });
    return { cr, live, cutouts, sent, come() { cr.ready = true; cr.emit('ready'); } };
}
// the cut-outs go before any layer; nothing before the display is up two minutes; whole pictures a second apart
{
    const p = new PN.Panel({ info() {}, warn() {} }), r = fakeRenderer(true);
    p._client = () => r.cr;
    p.show(true, f, 1000); r.come();
    r.cr.emit('status', 'dcsm: Dcsm2 available for 40 s'); p.show(true, f, 1100);
    assert.strictEqual(r.live.size, 0, 'the display up 40 s: nothing yet');
    assert.strictEqual(p.says(), 'wait');
    r.cr.emit('status', 'dcsm: Dcsm2 available for 125 s'); p.show(true, f, 1200);
    assert.strictEqual(r.sent[0][0], 'cutout', 'the cut-outs first'); assert.strictEqual(r.sent[1][0], 'cutout');
    assert.deepStrictEqual(r.cutouts.sort(), [1, 2, 3]);
    assert.strictEqual(r.live.size, 4, 'the black under it and three regions');
    let whole = () => r.sent.filter((s) => s[0] === 'pixels' && s[2] === 'whole' && s[1] !== 1).length;
    assert.strictEqual(whole(), 1, 'one whole region picture at a time');
    p.show(true, f, 1300); assert.strictEqual(whole(), 1);
    p.show(true, f, 2300); p.show(true, f, 3400); assert.strictEqual(whole(), 3, 'the three a second apart');
    const n = r.sent.length;
    p.show(true, Object.assign({}, f, { speed: 88 }), 3500);
    const after = r.sent.slice(n);
    assert.ok(after.length === 1 && after[0][2] !== 'whole' && after[0][3] < 300000 && after[0][2] > 1, 'a new speed sends only the left picture\'s changed boxes');
    p.show(false);
    assert.strictEqual(r.live.size, 0); assert.strictEqual(r.cutouts.length, 0, 'off: the cut-outs go too');
    console.log('ok   p96_hud panel: cut-outs first, waits for the display, sends a little at a time');
}
// a renderer that cannot cut out: nothing at all, and the page says why
{
    const p = new PN.Panel({ info() {}, warn() {} }), r = fakeRenderer(false);
    p._client = () => r.cr;
    p.show(true, f, 0); r.come(); r.cr.emit('status', 'dcsm: Dcsm2 available for 300 s');
    for (let t = 100; t < 5000; t += 100) p.show(true, f, t);
    assert.strictEqual(r.sent.length, 0, 'no layer, no cut-out');
    assert.strictEqual(p.says(), 'nocut');
    console.log('ok   p96_hud panel: no cut-outs, no picture');
}
// the region keys: a region is drawn again only when what it shows changes
assert.strictEqual(PN.keyOf('right', Object.assign({}, f, { rpm: 2910 })), PN.keyOf('right', Object.assign({}, f, { rpm: 2920 })));
assert.notStrictEqual(PN.keyOf('left', f), PN.keyOf('left', Object.assign({}, f, { speed: 88 })));
assert.strictEqual(PN.keyOf('left', f), PN.keyOf('left', Object.assign({}, f, { oil: 70 })));
console.log('ok   p96_hud panel: regions drawn only when theirs change');
// the tyres' last answer (I235): shown while it is under 3 minutes old, then left out until the car answers again
{
    const ty = { p: { FL: 2.4, FR: 2.4, RL: 2.6, RR: 2.6 }, target: null, t: null, at: 1000 };
    assert.strictEqual(PN.freshTyres(ty, 1000), ty);
    assert.strictEqual(PN.freshTyres(ty, 1000 + PN.TYRES_STALE_MS - 1), ty);
    assert.strictEqual(PN.freshTyres(ty, 1000 + PN.TYRES_STALE_MS), null);
    assert.strictEqual(PN.freshTyres({ p: null, at: 1000 }, 1000), null, 'no pressures');
    assert.strictEqual(PN.freshTyres({ p: ty.p, at: null }, 1000), null, 'never heard');
    console.log('ok   p96_hud panel: tyres older than 3 minutes left out');
}

// T317 (I241): the red-line attack on at 98 % and off only under 93 %; SHIFT drawn outside BMW's gear and over the floor
{
    assert.strictEqual(D.attackOf(false, 6300, 6500), false, 'under 98 %: off');
    assert.strictEqual(D.attackOf(false, 6370, 6500), true, '98 %: on');
    assert.strictEqual(D.attackOf(true, 6100, 6500), true, 'between 93 and 98 %: stays on');
    assert.strictEqual(D.attackOf(true, 6000, 6500), false, 'under 93 %: off');
    assert.strictEqual(D.attackOf(true, null, 6500), false, 'no revs: off');
    const r = D.REGIONS.right, plain = D.draw('right', new Canvas(r.w, r.h), Object.assign({}, f, { rpm: 6400 }));
    const hot = D.draw('right', new Canvas(r.w, r.h), Object.assign({}, f, { rpm: 6400, attack: true }));
    let redder = 0;
    for (let i = 0; i < hot.d.length; i += 4) {
        const x = (i / 4) % r.w + r.x, y = Math.floor(i / 4 / r.w) + r.y;
        const inGear = D.CUTS.some((c) => x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h);
        if (inGear) assert.ok(hot.d[i] + hot.d[i + 1] + hot.d[i + 2] < 120, 'nothing bright in BMW\'s gear at ' + x + ',' + y);
        if (hot.d[i] > 200 && hot.d[i + 1] < 90 && !(plain.d[i] > 200 && plain.d[i + 1] < 90)) redder++;
    }
    assert.ok(redder > 300, 'SHIFT drawn in red');
}
console.log('ok   p96_hud panel: red-line attack with hysteresis, SHIFT under BMW\'s gear');

// T281 (I212): the drive mode in its colour, sport red, comfort silver, eco teal
{
    assert.deepStrictEqual(D.modeColour('sport'), require('../apps/p96_hud/cluster-look').DAY.red);
    assert.notDeepStrictEqual(D.modeColour('comfort'), D.modeColour('eco'));
    assert.notDeepStrictEqual(D.modeColour(null), D.modeColour('sport'));
    const r = D.REGIONS.centre, a = D.draw('centre', new Canvas(r.w, r.h), Object.assign({}, f, { modeClass: 'sport' }));
    const b = D.draw('centre', new Canvas(r.w, r.h), Object.assign({}, f, { modeClass: 'eco' }));
    assert.notDeepStrictEqual(Buffer.from(a.d), Buffer.from(b.d), 'the mode name changes colour');
}
console.log('ok   p96_hud panel: the drive mode name in its colour');

// T456 (I404): Dial colour, a fixed light or the drive mode's; an unknown name is our blue; the speed sweep takes it and
// a new colour is a new picture for every region
{
    assert.deepStrictEqual(D.accentOf('ice', 'sport'), D.COLOURS.ice);
    assert.deepStrictEqual(D.accentOf('amber', 'sport'), D.COLOURS.amber);
    assert.deepStrictEqual(D.accentOf('mode', 'sport'), D.modeColour('sport'));
    assert.deepStrictEqual(D.accentOf('mode', 'eco'), D.modeColour('eco'));
    assert.deepStrictEqual(D.accentOf('nonsense', null), D.COLOURS.ice);
    assert.deepStrictEqual(D.accentOf(undefined, null), D.COLOURS.ice);
    const r = D.REGIONS.left, sum = (cv) => { let g = 0, b = 0; for (let i = 0; i < cv.d.length; i += 4) { g += cv.d[i + 1]; b += cv.d[i + 2]; } return [g, b]; };
    const ice = sum(D.draw('left', new Canvas(r.w, r.h), Object.assign({}, f, { speed: 200 })));
    const amber = sum(D.draw('left', new Canvas(r.w, r.h), Object.assign({}, f, { speed: 200, accent: D.COLOURS.amber })));
    assert.ok(amber[1] < ice[1], 'the amber sweep holds less blue than the ice one');
    ['left', 'right', 'centre'].forEach((n) => assert.notStrictEqual(PN.keyOf(n, Object.assign({}, f, { accent: D.COLOURS.green })), PN.keyOf(n, f), n + ': a new colour redraws'));
    assert.ok(D.COLOURS.amber[0] + D.COLOURS.amber[1] + D.COLOURS.amber[2] > 200 && D.COLOURS.white[2] > 200, 'every colour bright enough to read');
}
console.log('ok   p96_hud panel: Dial colour, fixed or by drive mode');

// T317 (I241): one 230 ms flash on a change between two numbered gears, never through P, R or N
{
    const st = { gear: null, until: 0 };
    assert.strictEqual(D.gearSlam(st, 'P', 0), false);
    assert.strictEqual(D.gearSlam(st, 1, 100), false, 'P to 1: no flash');
    assert.strictEqual(D.gearSlam(st, 2, 1000), true, '1 to 2: flash');
    assert.strictEqual(D.gearSlam(st, 2, 1200), true, 'still within 230 ms');
    assert.strictEqual(D.gearSlam(st, 2, 1231), false, 'over after 230 ms');
    assert.strictEqual(D.gearSlam(st, 'N', 2000), false);
    assert.strictEqual(D.gearSlam(st, 3, 2100), false, 'N to 3: no flash');
    const r = D.REGIONS.right, a = D.draw('right', new Canvas(r.w, r.h), f), b = D.draw('right', new Canvas(r.w, r.h), Object.assign({}, f, { slam: true }));
    assert.notDeepStrictEqual(Buffer.from(a.d), Buffer.from(b.d), 'the ring flashes');
}
console.log('ok   p96_hud panel: gear slam only between numbered gears');

// F295: a cluster that keeps taking our picture away: 5 times in 5 s, down 5 minutes, tried once more, then down until
// the drive mode changes; the page says why
{
    const g = new PN.FlashGuard();
    for (let i = 0; i < PN.FLASH_N - 1; i++) g.hit(1000 + i * 500, 'sport');
    assert.strictEqual(g.held(3000, 'sport'), false, 'four times: still up');
    g.hit(3100, 'sport');
    assert.strictEqual(g.held(3100, 'sport'), true, 'five times in 5 s: down');
    assert.strictEqual(g.held(3100 + PN.HOLD_MS - 1, 'sport'), true);
    assert.strictEqual(g.held(3100 + PN.HOLD_MS, 'sport'), false, 'tried once more after 5 minutes');
    g.hit(3100 + PN.HOLD_MS + 2000, 'sport');
    assert.strictEqual(g.held(3100 + 3 * PN.HOLD_MS, 'sport'), true, 'taken away again: down while the mode stays');
    assert.strictEqual(g.held(3100 + 3 * PN.HOLD_MS, 'comfort'), false, 'a new drive mode starts over');
    const slow = new PN.FlashGuard();
    for (let i = 0; i < 20; i++) slow.hit(i * 2000, 'sport');
    assert.strictEqual(slow.held(40000, 'sport'), false, 'once every 2 s is not flashing');
    const later = new PN.FlashGuard();
    for (let i = 0; i < 5; i++) later.hit(i * 100, 'sport');
    later.hit(400 + 2 * PN.HOLD_MS + 1, 'sport');
    assert.strictEqual(later.held(400 + 2 * PN.HOLD_MS + 2, 'sport'), false, 'up 5 minutes after the rest: one loss is a new story');
    // the panel: refused cut-outs over and over take it down, and nothing is made again while it rests
    const p = new PN.Panel({ info() {}, warn() {} }), r = fakeRenderer(true), fs2 = Object.assign({}, f, { modeClass: 'sport' });
    p._client = () => r.cr;
    p.show(true, fs2, 0); r.come(); r.cr.emit('status', 'dcsm: Dcsm2 available for 300 s');
    let t = 100;
    for (let i = 0; i < PN.FLASH_N; i++) { p.show(true, fs2, t); r.cr.emit('refused', 'cutout', 0, 'no'); t += 100; }
    const made = r.sent.filter((s) => s[0] === 'image').length;
    for (let i = 0; i < 30; i++) { p.show(true, fs2, t); t += 100; }
    assert.strictEqual(r.sent.filter((s) => s[0] === 'image').length, made, 'resting: no layer made again');
    assert.strictEqual(r.live.size, 0);
    assert.strictEqual(p.says(), 'flashing');
    p.show(true, Object.assign({}, fs2, { modeClass: 'comfort' }), t + 1000);
    assert.strictEqual(p.says(), 'flashing', 'the 5 minute rest is not ended by a mode change');
    console.log('ok   p96_hud panel: taken away again and again, it rests (F295)');
}

// T784: the phone's map between the dials: asked for only when there is one, the centre clear only while it is drawn there
{
    const p = new PN.Panel({ info() {}, warn() {} }), r = fakeRenderer(true), sets = [];
    r.cr.set = (ref, o) => sets.push([ref, o]); r.cr.hosts = true;
    p._client = () => r.cr;
    const centreHole = () => p.cur.prev.centre.d[((200) * D.REGIONS.centre.w + 256) * 4 + 3];
    const run = (from, to, map) => { for (let t = from; t < to; t += 100) p.show(true, Object.assign({ map: map }, f), t); };
    const NOMAP = { live: false, inside: false }, LIVE = { live: true, inside: false }, IN = { live: true, inside: true };
    const count = (n) => r.sent.filter((s) => s[0] === n).length;
    p.show(true, f, 0); r.come(); r.cr.emit('status', 'dcsm: Dcsm2 available for 300 s');
    run(100, 4000, NOMAP);
    assert.strictEqual(count('host'), 0, 'no map: no place asked for'); assert.strictEqual(p.mapSays(), 'none'); assert.strictEqual(centreHole(), 255);
    run(4000, 5000, LIVE);
    assert.strictEqual(count('host'), 1, 'asked once'); assert.deepStrictEqual(sets, [[1, { exclusive: true }]], 'over our black picture, not under it');
    assert.strictEqual(centreHole(), 255, 'not drawn there yet: the values stay'); assert.strictEqual(p.mapSays(), 'wait');
    r.cr.hostedNow = true; run(5000, 5500, LIVE); assert.strictEqual(centreHole(), 255, 'the place given, no map in it yet');
    run(5500, 6500, IN); assert.strictEqual(centreHole(), 0, 'the map shows through'); assert.strictEqual(p.mapSays(), 'on');
    run(6500, 7500, NOMAP); assert.strictEqual(count('unhost'), 1); assert.strictEqual(centreHole(), 255, 'the phone gone: the values again');
    assert.deepStrictEqual(sets[sets.length - 1], [1, { exclusive: false }]);
    run(7500, 8500, LIVE); assert.strictEqual(count('host'), 2);
    r.cr.emit('refused', 'host', 0, 'no'); run(8500, 9500, LIVE); assert.strictEqual(count('host'), 2, 'refused: not asked again'); assert.strictEqual(p.mapSays(), 'old');
    p.show(false); assert.strictEqual(r.live.size, 0);
    console.log('ok   p96_hud panel: the phone\'s map between the dials');
}
// its place: inside the centre region, clear of what BMW keeps, the picture's own shape; off: taken back
{
    const m = D.MAP.at, s = D.MAP.src, c = D.REGIONS.centre, k = D.MAP.card;
    assert.ok(m.x >= c.x && m.y >= c.y && m.x + m.w <= c.x + c.w && m.y + m.h <= c.y + c.h);
    D.CUTS.concat([{ x: 730, y: 0, w: 460, h: 128 }]).forEach((q) => assert.ok(m.x + m.w <= q.x || q.x + q.w <= m.x || m.y + m.h <= q.y || q.y + q.h <= m.y, 'clear of BMW\'s places'));
    assert.strictEqual(m.w / m.h, s.w / s.h); assert.ok(s.x + s.w <= 1088 && s.y + s.h <= 480);
    assert.ok(k.card_x - k.card_w / 2 >= m.x && k.card_x + k.card_w / 2 <= m.x + m.w && k.card_top >= m.y && k.card_bottom <= m.y + m.h);
    const line = D.mapLine({ look: 'tiles', tiles: [{ label: 'Oil', value: 90, unit: '°C' }, { label: 'Coolant', value: 118, unit: '°C', warn: true }, { label: 'Torque', value: null }],
        tyres: { p: { FL: 2.4, FR: 2.1, RL: 2.4, RR: 2.4 }, target: { FL: 2.4, FR: 2.4, RL: 2.4, RR: 2.4 }, unit: 'bar' } });
    assert.deepStrictEqual(line, [['Tyre', '2.1 bar', 1], ['Coolant', '118 °C', 2], ['Oil', '90 °C', 0]]);
    const P2 = new PN.PanelRender('x'), said = []; P2._send = (o) => said.push(o);
    P2._event({ ev: 'hello', targets: 'panel:1920x720', cutout: 1, host_layers: 1 }); P2.host(m, s, k);
    assert.deepStrictEqual(said.pop(), { op: 'host', into: 'panel', target: 'map', shown: 1, x: 704, y: 128, w: 512, h: 384, src_x: 224, src_y: 0, src_w: 640, src_h: 480 });
    P2._event({ ev: 'hosting', target: 'map', state: 'live' }); assert.strictEqual(P2.hostedNow, true);
    P2.unhost(); assert.strictEqual(P2.hostedNow, false); assert.deepStrictEqual(said.pop(), { op: 'unhost', into: 'panel', target: 'map' });
    P2._event({ ev: 'hello', targets: 'panel:1920x720', cutout: 1 }); assert.strictEqual(P2.hosts, false, 'an older renderer');
    console.log('ok   p96_hud panel: the map\'s place and what stays under it');
}

// F574: a refused region takes all of ours away, so BMW's dials show; tried again after 10 s, three times, then with the mode
{
    const p = new PN.Panel({ info() {}, warn() {} }), r = fakeRenderer(true), q = Object.assign({}, f, { modeClass: 'sport' });
    p._client = () => r.cr;
    p.show(true, q, 0); r.come(); r.cr.emit('status', 'dcsm: Dcsm2 available for 300 s');
    let t = 100;
    for (let i = 0; i < PN.FULL_N; i++) {
        p.show(true, q, t); assert.strictEqual(r.live.size, 4, 'try ' + (i + 1));
        r.cr.emit('refused', 'layer', p.cur.layers.right, 'pixel memory');
        assert.strictEqual(r.live.size, 0, 'nothing black is left'); assert.strictEqual(r.cutouts.length, 0);
        p.show(true, q, t + PN.FULL_GAP_MS - 100); assert.strictEqual(r.live.size, 0, 'not at once');
        t += PN.FULL_GAP_MS + 100;
    }
    p.show(true, q, t + 60000); assert.strictEqual(r.live.size, 0); assert.strictEqual(p.says(), 'full');
    p.show(true, Object.assign({}, q, { modeClass: 'comfort' }), t + 61000); assert.strictEqual(r.live.size, 4, 'a new drive mode tries again');
    r.cr.emit('refused', 'set', p.cur.layers.right, 'exclusive'); assert.strictEqual(r.live.size, 4, 'an unknown property is no missing picture');
    console.log('ok   p96_hud panel: a refused region never leaves black');
}
// F575: the display restarted under our picture with the engine running: off until BMW's own is picked on a standing car
{
    const dir = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'p96rest-')), file = require('path').join(dir, 'n');
    const run = (g, second) => {
        const p = new PN.Panel({ info() {}, warn() {} }), r = fakeRenderer(true); let hit = 0;
        p.onRestart = () => hit++; p._client = () => r.cr;
        p.show(true, g, 0); r.come(); r.cr.emit('status', 'dcsm: Dcsm2 available for 300 s'); p.show(true, g, 100);
        assert.strictEqual(r.live.size, 4);
        p.show(true, g, 30000); r.cr.emit('status', second);
        return hit;
    };
    assert.strictEqual(run(f, 'dcsm: Dcsm2 available for 330 s'), 0, 'the same start');
    assert.strictEqual(run(f, 'dcsm: Dcsm2 available for 4 s'), 1);
    assert.strictEqual(run(f, 'dcsm: Dcsm2 not available'), 1);
    assert.strictEqual(run(f, 'nothing known'), 0, 'a renderer that does not tell');
    assert.strictEqual(run(Object.assign({}, f, { rpm: 0, speed: 0 }), 'dcsm: Dcsm2 not available'), 0, 'the engine off: the car goes to sleep');
    const a = new PN.RestartRest(file, { warn() {} });
    assert.strictEqual(a.on, false); a.hit();
    const b = new PN.RestartRest(file, { warn() {} });
    assert.strictEqual(b.on, true, 'kept over a restart');
    b.step(false, 0); b.step(true, 50); b.step(true, undefined); assert.strictEqual(b.on, true);
    b.step(true, 0); assert.strictEqual(b.on, false); assert.strictEqual(new PN.RestartRest(file, { warn() {} }).on, false);
    require('fs').rmdirSync(dir);
    console.log('ok   p96_hud panel: a restarted display keeps ours off (F575)');
}
