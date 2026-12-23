// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** Our picture around BMW's own HUD content (around.js and hud-draw.js): the call, the cruise speed, a content not known. */
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const A = require('../apps/p96_hud/around'), { Call } = require('../apps/p96_hud/call'), H = require('../apps/p96_hud/hud-draw');
const { Canvas } = require('../kit/runtime/canvas');
const quiet = { info() {}, warn() {} };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hudaround-')), file = path.join(dir, 'hudusual.json');
{
    const c = (col, sp) => A.cruiseOf({ ldmSymColor: col, cruiseCtrlSpeedHUD: sp });
    assert.deepStrictEqual(c('LDM_ACTIVE', 90), { on: 'holds', speed: 90 }); assert.deepStrictEqual(c(1, 90), { on: 'holds', speed: 90 });
    assert.deepStrictEqual(c({ name: 'LDM_STANDBY', value: 3 }, 65535), { on: 'waits', speed: null });
    ['LDM_OFF', 0, undefined, 'NEW_WORD'].forEach((x) => assert.strictEqual(c(x, 90).on, null));
    const a = new A.Around(file, quiet);
    assert.deepStrictEqual(a.slots(0, null, 'km/h'), []);
    a.feed({ ldmSymColor: 'LDM_ACTIVE', cruiseCtrlSpeedHUD: 90 }, 0);
    assert.deepStrictEqual(a.slots(0, null, 'km/h'), [{ kind: 'cruise', text: '90', unit: 'km/h', dim: false }]);
    a.feed({ ldmSymColor: 'LDM_STANDBY', cruiseCtrlSpeedHUD: 65535 }, 10);
    assert.deepStrictEqual(a.slots(10, null, 'mph')[0], { kind: 'cruise', text: '90', unit: 'mph', dim: true }, 'the speed it goes back to');
    a.feed({ ldmSymColor: 'LDM_OFF' }, 100); assert.strictEqual(a.slots(200, null).length, 1, 'a moment off does not flicker');
    a.feed({ ldmSymColor: 'LDM_ACTIVE', cruiseCtrlSpeedHUD: 100 }, 300); assert.strictEqual(a.slots(3000, null)[0].text, '100');
    a.feed({ ldmSymColor: 'LDM_OFF' }, 4000); a.feed({ ldmSymColor: 'LDM_OFF' }, 4500); assert.deepStrictEqual(a.slots(4000 + A.OFF_MS, null), []);
    a.feed({ ldmSymColor: 'LDM_STANDBY', cruiseCtrlSpeedHUD: 65535 }, 6000); assert.strictEqual(a.slots(6000, null)[0].text, null, 'off forgets the speed');
    a.reset(); assert.deepStrictEqual(a.slots(6000, null), []);
    console.log('ok   HUD around: cruise');
}
{
    const a = new A.Around(file, quiet), c = new Call(quiet), text = (t) => { const s = a.slots(t, c); return s.length ? s[0].text : undefined; };
    c.feed(0, 0); assert.strictEqual(text(0), undefined);
    c.feed(1, 1000); assert.strictEqual(text(1500), undefined, 'ringing: BMW alone');
    c.feed(2, 5000); assert.strictEqual(text(5000), '0:00'); assert.strictEqual(text(139000), '2:14');
    c.feed(4, 140000); c.feed(2, 150000); assert.strictEqual(text(5000 + 3734000), '1:02:14', 'held and back: one call');
    c.feed(0, 4e6); assert.strictEqual(text(4e6), undefined);
    c.feed(3, 5e6); assert.strictEqual(text(5e6 + 9000), null, 'dialling: no time yet');
    c.feed(2, 5e6 + 10000); assert.strictEqual(text(5e6 + 11000), '0:01');
    const late = new Call(quiet); late.feed(2, 0); assert.strictEqual(a.slots(9000, late)[0].text, null, 'its start was not seen');
    console.log('ok   HUD around: a call');
}
{
    const said = [], log = { info: (s) => said.push(s), warn() {} };
    const T = (ids) => 'dcsm: Dcsm2 available for 300 s\nslot 0x203 status 2: 0x1000999 class 0 map 1\nslot 0x323 status 2: 0x1000400 class 0 map 1\nslot 0x300 status 0: 0x1000888 class 0 map 0'
        + ids.map((x) => '\nslot 0x330 status 2: ' + x + ' class 0 map 1').join('');
    assert.deepStrictEqual(A.contents(T(['0x1000600', '0x1000777'])), ['0x1000777'], 'ours, the pop-up, the cluster and what is not mapped are left out');
    const a = new A.Around(file, log);
    assert.strictEqual(a.unknown(0), false);
    a.table('no table', 0); a.table(T(['0x1000700']), 0); assert.strictEqual(a.unknown(0), false, 'there before us: BMW\'s own');
    a.table(T(['0x1000700', '0x1000701']), 1500); assert.strictEqual(a.unknown(1500), true);
    a.table(T(['0x1000700']), 2000); assert.strictEqual(a.unknown(2000), true, 'gone, a moment more'); assert.strictEqual(a.unknown(1500 + A.CLEAR_MS), false);
    for (let t = 10000; t <= 10000 + A.USUAL_MS; t += 1500) { assert.strictEqual(a.unknown(t), t > 10000); a.table(T(['0x1000701']), t); }
    a.table(T(['0x1000701']), 10000 + A.USUAL_MS); a.table(T(['0x1000701']), 40000);
    assert.strictEqual(a.unknown(40000), false, 'it stays: learned');
    const b = new A.Around(file, log); b.table(T([]), 0); b.table(T(['0x1000701']), 1500); assert.strictEqual(b.unknown(1500), false, 'kept on the disk');
    b.table(T(['0x1000702']), 3000); assert.strictEqual(b.unknown(3001), true); assert.strictEqual(b.unknown(3000 + A.OLD_MS + 1), false, 'no word any more: not held for ever');
    assert.deepStrictEqual(b.lines(), ['BMW\'s own on the HUD: 0x1000700, 0x1000701']);
    let n = 0; for (let t = 0; t < 15000; t += 33) if (b.due(t)) n++; assert.ok(n >= 9 && n <= 10, 'asked every second and a half: ' + n);
    fs.writeFileSync(file, '{broken'); assert.deepStrictEqual(new A.Around(file, quiet).lines(), []);
    console.log('ok   HUD around: a content not known');
}
{
    const r = (l, v) => ({ label: l, value: v, unit: '' }), names = (x) => x.map((q) => q.label).join(' ');
    assert.strictEqual(names(A.readouts([r('Oil', '1'), r('Water', '1'), r('Speed', '50')], [r('Gearbox', '88'), r('Outside', '4')])), 'Oil Water Gearbox Outside');
    assert.strictEqual(names(A.readouts([r('Oil', '1'), r('Outside', '1'), r('Speed', null)], [r('Gearbox', null), r('Outside', '1')])), 'Oil Outside');
}
{
    // nothing of ours lies on BMW's speed and sign (scene x 150..345 from y 325, measured on a photo of a G20)
    const f = { around: true, gear: 5, letter: 'D', rpm: 6400, shift: 5800, redline: 6500, max: 8000, cold: { rpm: 4500, word: 'oil cold', redline: 6500 },
        readouts: ['Oil', 'Water', 'Gearbox', 'Outside'].map((l) => ({ label: l, value: '100', unit: '°C' })), slots: [{ kind: 'call', text: '1:02:14' }, { kind: 'cruise', text: '130', unit: 'km/h' }],
        turn: { dir: 'RIGHT', dist: '350', unit: 'm', road: 'Kralja Petra I', eta: '17:42', lanes: null, then: { dir: 'LEFT', gap: 90, text: '90 m' } }, lap: {}, hybrid: { soc: 64, mode: 'HYBRID', ev: false } };
    H.LAYOUTS.concat(['bare']).forEach((l) => [false, true].forEach((guide) => {
        const cv = new Canvas(H.IW, H.IH);
        H.draw(cv, Object.assign({}, f, { layout: l === 'bare' ? 'drive' : l, bare: l === 'bare', guide: guide }));
        let lit = 0, right = 0;
        for (let y = 205; y < H.IH; y++) for (let x = 30; x < H.IW; x++) { const i = (y * H.IW + x) * 4; if (Math.max(cv.d[i], cv.d[i + 1], cv.d[i + 2]) > 25) { if (x < 225) lit++; else right++; } }
        assert.strictEqual(lit, 0, l + ' lies on BMW\'s row'); assert.strictEqual(right > 0, l !== 'bare', l);
    }));
    console.log('ok   HUD around: BMW\'s row stays free in every layout');
}
