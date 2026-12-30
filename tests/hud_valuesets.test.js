'use strict';
/** The HUD's and the cluster's value sets (apps/p96_hud/valuesets.js). node tests/hud_valuesets.test.js */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const V = require('../apps/p96_hud/valuesets'), UN = require('../lib/units'), E = require('../lib/engine');
const ok = (name, f) => { f(); console.log('ok   ' + name); };
const M = UN.of('metric'), I = UN.of('imperial');
const S = { oil: 102, coolant: 91, gearbox: 88, torque: 300, rpm: 4000, boost: 0.9, gLat: -0.45, gLong: -0.3, outside: 7 };
const all = { name: 'x', ids: V.VALUES.map((v) => v.id) };
const by = (list, id) => list.filter((q) => q.id === id)[0];

ok('every value in the driver\'s units, with its scale', () => {
    const t = V.tilesOf(all, S, new V.Peaks(), M), w = (id) => by(t, id).value + ' ' + by(t, id).unit;
    assert.deepStrictEqual(t.map((q) => q.id), all.ids);
    assert.deepStrictEqual([w('oil'), w('torque'), w('boost'), w('side'), w('accel'), w('brake'), w('outside')], ['102 °C', '300 Nm', '0.9 bar', '0.45 g', '0.00 g', '0.30 g', '7 °C']);
    assert.strictEqual(Math.round(V.byId('power').read(S)), 126);
    assert.strictEqual(w('power'), '169 hp');
    t.forEach((q) => assert(q.id === 'outside' ? q.k === null && q.max === null : q.k >= 0 && q.k <= 1, q.id));
    const u = V.tilesOf(all, S, null, I);
    assert.strictEqual(by(u, 'oil').value + by(u, 'oil').unit, '216°F');
    assert.strictEqual(by(u, 'torque').unit, 'lb-ft');
});
ok('a value the car does not send is dark, never a number', () => {
    [{}, null, undefined, { oil: NaN, torque: null, rpm: 'x' }].forEach((s) => V.tilesOf(all, s, new V.Peaks(), M).forEach((q) => assert(q.value === null && q.k === null && !q.warn)));
    assert.strictEqual(by(V.tilesOf(all, { torque: 200 }, null, M), 'power').value, null, 'no power without the revs');
});
ok('the engine braking shows no power, torque or minus nothing', () => {
    const t = V.tilesOf(all, { torque: -60, rpm: 3000, gLat: 0, gLong: 0, boost: -0.02, oil: -0.2 }, null, M);
    ['power', 'torque', 'boost', 'side', 'oil'].forEach((id) => assert(!/^-/.test(by(t, id).value), id + ' ' + by(t, id).value));
    assert.strictEqual(by(V.tilesOf(all, { boost: -0.6 }, null, M), 'boost').value, '-0.6');
});
ok('warm and hot at Garage\'s shared limits', () => {
    ['oil', 'coolant', 'gearbox'].forEach((id) => {
        const tone = (x) => V.byId(id).tone(x), T = E.TEMPS[id];
        assert.deepStrictEqual([tone(T.warm - 1), tone(T.warm), tone(T.limit - 1), tone(T.limit)], [null, 'warm', 'warm', 'hot']);
    });
    assert.strictEqual(V.byId('oil').tone(30), 'cold');
    assert.strictEqual(V.byId('coolant').tone(30), null);
});
ok('the highest: not from one spike, both ways apart, on the scale', () => {
    const p = new V.Peaks(), T = (x) => p.feed({ torque: x });
    [100, 390, 120, 250, 260, 100].forEach(T);
    assert.strictEqual(p.of('torque'), 250);
    p.feed({}); p.feed({ torque: 380 }); assert.strictEqual(p.of('torque'), 250, 'a gap is no neighbour');
    T(650); T(640);
    const q = V.tilesOf({ ids: ['torque'] }, { torque: 320 }, p, M)[0];
    assert.deepStrictEqual([q.max, q.k, q.pk], ['640', 0.5, 1], 'the scale grows for a stronger car');
    assert.strictEqual(p.of('outside'), null);
});
ok('a stop for fuel keeps the highest, a new drive starts them again', () => {
    const p = new V.Peaks(), fill = () => { p.feed(S); p.feed(S); };
    fill(); p.ignition(true, 0); p.ignition(false, 1000); p.ignition(false, 2000); p.ignition(null, 3000); p.ignition(true, 1000 + E.DRIVE_GAP_MS);
    assert.strictEqual(p.of('oil'), 102);
    p.ignition(false, 0); p.ignition(true, E.DRIVE_GAP_MS + 1);
    assert.strictEqual(p.of('oil'), null);
});
ok('sets: the HUD and the cluster each step through them, kept on the disk', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p96-sets-')), o = { file: path.join(dir, 's.json'), fs: fs };
    try {
        const a = new V.Sets(o);
        assert.deepStrictEqual(a.of('hud'), V.FIRST[0]);
        assert.strictEqual(a.next('hud').name, V.FIRST[1].name);
        assert.strictEqual(a.of('cluster').name, V.FIRST[0].name);
        a.pick('cluster', 3); assert.strictEqual(a.next('cluster').name, V.FIRST[0].name, 'round again'); a.pick('cluster', 2);
        assert(a.change(1, { name: ' My set ', ids: ['boost', 'oil', 'side', 'power'] }));
        const b = new V.Sets(o);
        assert.deepStrictEqual([b.of('hud'), b.at.cluster], [{ name: 'My set', ids: ['boost', 'oil', 'side', 'power'] }, 2]);
        assert.strictEqual(V.FIRST[1].name, 'Engine', 'the first ones are never changed');
        [{ ids: ['oil'] }, { ids: ['oil', 'oil', 'side', 'power'] }, { ids: ['oil', 'nope', 'side', 'power'] }, { ids: 'oil' }, { name: '  ' }, { ids: ['oil', 'side', 'power', 'boost', 'brake'] }].forEach((q) => assert.strictEqual(b.change(1, q), false));
        assert.strictEqual(b.change(9, { name: 'x' }), false);
        assert.strictEqual(b.pick('hud', 9).name, 'My set');
    } finally { fs.readdirSync(dir).forEach((f) => fs.unlinkSync(path.join(dir, f))); fs.rmdirSync(dir); }
});
ok('sets: a broken file, or one broken set, never stops the app', () => {
    const of = (text) => new V.Sets({ file: 'f', fs: { readFileSync: () => text } });
    ['', 'null', '7', '[]', '{"sets":7,"at":7}', '{"at":{"hud":-1,"cluster":99}}', '{"at":{"hud":"1"}}'].forEach((s) => { const q = of(s); assert.deepStrictEqual([q.of('hud'), q.of('cluster')], [V.FIRST[0], V.FIRST[0]]); });
    const q = of(JSON.stringify({ sets: [{ name: 'A', ids: ['oil', 'side', 'power', 'boost'] }, { name: 'B', ids: ['constructor'] }] }));
    assert.deepStrictEqual(q.list.map((x) => x.name), ['A', 'Engine', 'Track', 'Heat']);
    const said = [], w = new V.Sets({ file: '/nowhere/at/all/s.json', fs: fs, log: { warn: (x) => said.push(x) } });
    assert.strictEqual(w.next('hud').name, 'Engine'); assert.strictEqual(said.length, 1);
});
// I533: the weekday, the day and the month, only once the car's clock is known
{
    const V = require('../apps/p96_hud/valuesets'), U0 = require('../lib/units').of('metric'), set = { ids: ['date', 'oil'] };
    const q = V.tilesOf(set, { date: new Date(2026, 11, 30), oil: 90 }, new V.Peaks(), U0)[0];
    assert.deepStrictEqual([q.label, q.value, q.unit, q.k, q.max], ['Wednesday', '30', 'Dec', null, null]);
    assert.strictEqual(V.tilesOf(set, { date: null }, null, U0)[0].value, null);
}
