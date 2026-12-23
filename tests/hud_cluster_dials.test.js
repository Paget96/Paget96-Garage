// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// The three dial looks on the instrument cluster (apps/p96_hud/cluster-dials.js): BMW's places dark, day and night, unknown
// values left out, the regions joined without a seam, the still picture made in short steps, and within the byte budget.
const assert = require('assert');
const EventEmitter = require('events');
const { Canvas } = require('../kit/runtime/canvas');
const I18n = require('../kit/runtime/i18n');
const D = require('../apps/p96_hud/panel-draw');
const X = require('../apps/p96_hud/cluster-dials');
const PN = require('../apps/p96_hud/panel');
const P = require('../apps/p96_hud/pages');

const LOOKS = Object.keys(X.LOOKS), NAMES = Object.keys(D.REGIONS);
const f = { speed: 87, speedUnit: 'km/h', limit: { value: 90 }, rpm: 4100, max: 7000, redline: 6500, cold: null, oil: 102, coolant: 91, outside: 7, tempUnit: '°C', mode: 'Sport', modeClass: 'sport' };
const w = (o) => Object.assign({}, f, o);
const pic = (n, q) => D.draw(n, new Canvas(D.REGIONS[n].w, D.REGIONS[n].h), q);
const sum = (cv) => { let s = 0; for (let i = 0; i < cv.d.length; i += 4) s += cv.d[i] + cv.d[i + 1] + cv.d[i + 2]; return s; };
const same = (a, b) => Buffer.compare(Buffer.from(a.d.buffer), Buffer.from(b.d.buffer)) === 0;
const LAMPS = { x: 730, y: 0, w: 460, h: 128 };

assert.deepStrictEqual(LOOKS, ['steel', 'classic', 'modern']);
// Settings offers them in the app and in its package alike, off as before
{
    const row = require('../apps/p96_hud/app.json').settings.filter((s) => s.key === 'clusterLook')[0], names = row.options.map((o) => o[0]);
    assert.strictEqual(row.default, 'off'); assert.strictEqual(P.DEFAULTS.clusterLook, 'off');
    assert.deepStrictEqual(names.slice(1).sort(), D.LOOKS.slice().sort());
    console.log('ok   cluster dials: in Settings, off until picked');
}
// opaque, black under y 636, nothing of ours in BMW's places, whatever is shown; night far darker than day
LOOKS.forEach((look) => {
    [{}, { night: true }, { speed: 259, rpm: 6900, attack: true, slam: true, cold: { rpm: 4200 } }, { night: true, attack: true, slam: true, rpm: 6900 }, { speedUnit: 'mph', tempUnit: '°F', oil: 216, coolant: 196, max: 8000, redline: 7200 }].forEach((o) => NAMES.forEach((n) => {
        const r = D.REGIONS[n], cv = pic(n, w(Object.assign({ look: look }, o)));
        for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
            const i = (y * r.w + x) * 4, px = x + r.x, py = y + r.y, v = cv.d[i] + cv.d[i + 1] + cv.d[i + 2];
            if (cv.d[i + 3] !== 255) assert.fail(look + ' ' + n + ': not opaque');
            if (v && py >= D.FLOOR_Y) assert.fail(look + ' ' + n + ': lit at ' + px + ',' + py);
            if (v > 120 && D.CUTS.concat([LAMPS]).some((c) => px >= c.x && px < c.x + c.w && py >= c.y && py < c.y + c.h)) assert.fail(look + ' ' + n + ': bright in BMW\'s place at ' + px + ',' + py);
        }
    }));
    NAMES.forEach((n) => assert.ok(sum(pic(n, w({ look: look, night: true }))) < 0.55 * sum(pic(n, w({ look: look }))), look + ' ' + n + ': night far darker'));
});
console.log('ok   cluster dials: opaque, BMW\'s places dark, night far darker than day');
// the plate between the dials runs over the regions' edges without a step
['steel', 'classic'].forEach((look) => {
    const q = w({ look: look }), l = pic('left', q), c = pic('centre', q), r = pic('right', q), R = D.REGIONS;
    const at = (cv, n, x, y) => cv.d[((y - R[n].y) * R[n].w + x - R[n].x) * 4];
    let step = 0, n = 0;
    for (let y = 170; y < 540; y++) { step += Math.abs(at(l, 'left', 703, y) - at(c, 'centre', 704, y)) + Math.abs(at(c, 'centre', 1215, y) - at(r, 'right', 1216, y)); n += 2; }
    assert.ok(step / n < 1.6, look + ': no seam, mean step ' + (step / n).toFixed(2));
    assert.ok(at(l, 'left', 703, 200) > 2, look + ': the plate is there');
    // with the phone's map between them there is no plate to cut off
    assert.strictEqual(at(pic('left', w({ look: look, window: true })), 'left', 703, 200), 0);
});
console.log('ok   cluster dials: no seam between the regions, no plate beside the phone\'s map');
// an unknown value is left out: no dial for it, no needle, never a number made up; the picture draws all the same
LOOKS.forEach((look) => {
    const none = { look: look, speed: null, rpm: null, max: null, redline: null, limit: null, cold: null, oil: null, coolant: null, outside: null, mode: null };
    NAMES.forEach((n) => pic(n, none)); pic('left', { look: look });
    assert.strictEqual(X.specOf(none).red, null, 'no red line known: no red');
    const spec = X.specOf(w({ look: look, coolant: null })), full = pic('centre', w({ look: look }));
    assert.ok(spec.oil && !spec.coolant);
    assert.ok(sum(pic('centre', w({ look: look, coolant: null }))) < sum(full), look + ': one temperature, one dial');
    assert.ok(!same(pic('right', w({ look: look })), pic('right', w({ look: look, rpm: null }))));
    // cold oil: the revs over the safe limit amber, and the oil's number
    assert.ok(!same(pic('right', w({ look: look })), pic('right', w({ look: look, cold: { rpm: 4200 } }))) && !same(pic('centre', w({ look: look })), pic('centre', w({ look: look, cold: { rpm: 4200 } }))));
    // the drive mode, a flap's sign and the red line's word show here too
    assert.ok(!same(full, pic('centre', w({ look: look, mode: 'Comfort', modeClass: 'comfort' }))) && !same(full, pic('centre', w({ look: look, flap: { title: 'Open', sub: 'x' } }))));
    assert.ok(!same(pic('right', w({ look: look })), pic('right', w({ look: look, attack: true }))) && !same(pic('right', w({ look: look })), pic('right', w({ look: look, slam: true }))));
});
// the red of the temperatures is the one every app judges by
{
    const T = require('../lib/engine').TEMPS;
    X.HEAT.forEach((q) => { assert.strictEqual(q.limit, T[q.key].limit); assert.strictEqual(q.warm, T[q.key].warm); assert.ok(q.hi > q.limit); });
}
console.log('ok   cluster dials: unknown values left out, every sign of Our dials here too');
// the same picture whatever was drawn before it, and miles and the language in the face
{
    const a = Buffer.from(pic('left', w({ look: 'steel' })).d); pic('left', w({ look: 'steel', speed: 230 }));
    assert.strictEqual(Buffer.compare(a, Buffer.from(pic('left', w({ look: 'steel' })).d)), 0);
    const k = (o) => X.keyOfSpec(X.specOf(w(Object.assign({ look: 'steel' }, o))));
    [{ speedUnit: 'mph' }, { tempUnit: '°F' }, { night: true }, { max: 8000 }, { redline: 6000 }, { oil: null }, { look: 'modern' }].forEach((o) => assert.notStrictEqual(k(o), k({}), JSON.stringify(o)));
    [{ speed: 10 }, { rpm: 900 }, { oil: 90 }, { limit: null }, { mode: 'Comfort' }, { outside: 3 }, { cold: { rpm: 4000 } }].forEach((o) => assert.strictEqual(k(o), k({}), 'no new face for ' + JSON.stringify(o)));
    const en = k({}), texts = pic('right', w({ look: 'steel' }));
    I18n.setLanguage('ru'); assert.notStrictEqual(k({}), en); assert.ok(!same(texts, pic('right', w({ look: 'steel' })))); I18n.setLanguage('en');
    console.log('ok   cluster dials: a face for what it depends on, not for a value');
}
// a face is made in short steps; until it is there the one before it is drawn with; two are kept
{
    const F = new X.Faces(D.REGIONS), day = w({ look: 'steel' }), night = w({ look: 'steel', night: true });
    assert.strictEqual(F.step(day, 0), null, 'none yet'); let n = 1; while (!F.step(day, 0)) n++;
    assert.ok(n > 500, 'cut into ' + n + ' steps'); assert.ok(F.ready(day));
    const d = F.step(day, 0); assert.strictEqual(F.step(night, 0), d, 'the day face meanwhile'); while (!F.ready(night)) F.step(night, 5);
    assert.strictEqual(F.step(day, 0), d, 'day again at once'); assert.ok(F.ready(night));
    F.now(w({ look: 'modern' })); assert.strictEqual(F.done.length, 2); F.forget(); assert.strictEqual(F.done.length, 0);
    console.log('ok   cluster dials: a face in ' + n + ' steps, the last two kept');
}

function fakeRenderer() {
    const cr = new EventEmitter(), live = new Set(), sent = [];
    let ref = 0;
    Object.assign(cr, { ready: false, targets: 'panel:1920x720', cuts: true, connect() {}, close() {}, set() {}, status() {}, host() {}, unhost() {}, image() { live.add(++ref); return ref; }, drop(r) { live.delete(r); },
        pixels(r, rects, px) { sent.push([r, rects, px.length]); return true; }, cutout() {}, uncut() {} });
    return { cr, live, sent, come() { cr.ready = true; cr.emit('ready'); } };
}
// on the panel: nothing is put up before its face is made, the wait for the display is used to make it, a strong pull keeps
// within our byte cap and keeps moving, and a look picked while Our dials are up never freezes them
LOOKS.forEach((look) => {
    const p = new PN.Panel({ info() {}, warn() {} }), r = fakeRenderer();
    p._client = () => r.cr;
    const q = w({ look: look });
    p.show(true, q, 0); r.come(); r.cr.emit('status', 'dcsm: Dcsm2 available for 300 s');
    p.show(true, q, 100); assert.strictEqual(r.live.size, 0, look + ': no face, no picture');
    let t = 200; while (!p.faces.ready(q)) { p.show(true, q, t); t += 67; }
    for (let i = 0; i < 50; i++, t += 67) p.show(true, q, t);
    assert.strictEqual(r.live.size, 4); assert.strictEqual(r.sent.filter((s) => !s[1]).length, 4, 'the ground and three whole pictures');
    // a strong pull: 12 km/h and 1200 rpm more each second, a gear change on the way
    r.sent.length = 0;
    let shown = 0;
    for (let i = 0; i < 90; i++, t += 67) { const n = r.sent.length; p.show(true, w({ look: look, speed: 60 + i * 0.8, rpm: 2500 + (i * 80) % 4000, limit: null }), t); if (r.sent.length > n) shown++; }
    const kbs = r.sent.reduce((s, e) => s + e[2], 0) / 1024 / (90 * 0.067);
    assert.ok(kbs < PN.OWN_KBS, look + ': ' + Math.round(kbs) + ' KB/s'); assert.ok(shown >= 80, look + ': moves in ' + shown + ' of 90 turns');
    p.show(false); assert.ok(p.warm(q), 'kept for the next time'); p.rest(); assert.ok(!p.warm(q), 'given back');
    console.log('ok   cluster dials: ' + look + ', a strong pull sends ' + Math.round(kbs) + ' KB/s of ' + PN.OWN_KBS + ', ' + shown + ' of 90 pictures');
});
{
    const p = new PN.Panel({ info() {}, warn() {} }), r = fakeRenderer();
    p._client = () => r.cr;
    p.show(true, w({ look: 'theme' }), 0); r.come(); r.cr.emit('status', 'dcsm: Dcsm2 available for 300 s');
    let t = 100; for (; t < 4000; t += 67) p.show(true, w({ look: 'theme' }), t);
    const n = r.sent.length; p.show(true, w({ look: 'steel', speed: 95 }), t);
    assert.ok(r.sent.length > n, 'the new speed at once, on the old dials');
    // the wait for the display makes the face
    const p2 = new PN.Panel({ info() {}, warn() {} }), r2 = fakeRenderer(); p2._client = () => r2.cr;
    p2.show(true, w({ look: 'steel' }), 0); r2.come(); r2.cr.emit('status', 'dcsm: Dcsm2 available for 20 s');
    for (t = 100; t < 60000 && !p2.faces.ready(w({ look: 'steel' })); t += 67) p2.show(true, w({ look: 'steel' }), t);
    assert.ok(p2.faces.ready(w({ look: 'steel' }))); assert.strictEqual(p2.says(), 'wait'); assert.strictEqual(r2.live.size, 0);
    console.log('ok   cluster dials: never a frozen picture while a face is made, made while the display is waited for');
}
// whatever changes, never more boxes than the renderer's client takes (more go as one whole picture), and every changed
// pixel is in one of them
{
    const W = 624, H = 660, a = new Uint8Array(W * H * 4), b = new Uint8Array(W * H * 4);
    let r = 7; const rnd = (n) => { r = (r * 1103515245 + 12345) % 2147483648; return r % n; };
    for (let i = 0; i < 60; i++) b[(rnd(H) * W + rnd(W)) * 4 + 1] = 9;
    const rs = PN.cellBoxes(a, b, W, H);
    assert.ok(rs.length <= 16 && rs.length > 1, rs.length + ' boxes');
    for (let i = 0; i < W * H; i++) if (b[i * 4 + 1]) { const x = i % W, y = (i - x) / W; assert.ok(rs.some((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h), 'a changed pixel left out'); }
    assert.strictEqual(PN.cellBoxes(a, a, W, H).length, 0);
    console.log('ok   cluster: at most 16 boxes, nothing that changed left out');
}
