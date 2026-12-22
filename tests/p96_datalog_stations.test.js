// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// Datalog's E85 stations (T781): what the pump gave from the share before and after a fill, only once the new fuel reached
// the sensor, fills of one place averaged, a petrol fill or a figure that cannot be never counted; Off by default, the
// place never kept while it is Off and never in the log.
//   node tests/p96_datalog_stations.test.js
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..'), APP = path.join(ROOT, 'apps', 'p96_datalog');
const S = require(path.join(APP, 'stations'));
const { Model, DEFAULTS } = require(path.join(APP, 'model'));
const P = require(path.join(APP, 'pages'));
const { Recorder } = require(path.join(ROOT, 'kit', 'runtime', 'record'));
const near = (a, b, d) => assert(Math.abs(a - b) <= d, a + ' is not ' + b);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p96-stations-')), file = path.join(dir, 's.json');
let t = 1.7e12;
/** secs seconds of driving or standing, one sample a second, an ethanol read every ten. */
function go(s, secs, o) { for (let i = 0; i < secs; i++) { t += 1000; s.feed(t, { fuel: o.fuel, speed: o.speed, share: i % 10 === 9 && o.share != null ? o.share : null }); } }
/** Drive in with share a and 10 l, fill to 50 l of a pump of `pump` %, drive off: the head unit starts again. */
function fill(place, a, pump, o) {
    o = Object.assign({ from: 10, to: 50 }, o);
    let s = new S.Stations({ file: file });
    s.position(t, 44.7, 20.3);
    go(s, 60, { fuel: o.from, speed: 60, share: a });
    t += 600000;
    s = new S.Stations({ file: file });                         // off at the pump, awake again
    s.position(t, place[0], place[1]);
    const after = (a * o.from + pump * (o.to - o.from)) / o.to;
    go(s, 40, { fuel: o.to, speed: 0, share: a });              // the old fuel is still at the sensor
    if (!o.short) { go(s, 250, { fuel: o.to, speed: 50, share: a }); go(s, 130, { fuel: o.to, speed: 50, share: after }); }
    return s;
}
{
    near(S.pumped(10, 50, 10, 70).share, 85, 1e-9);
    assert(S.pumped(10, 50, 10, 70).err > 2 && S.pumped(40, 56, 10, 30).err > S.pumped(10, 50, 10, 70).err, 'a small fill is less sure');
    assert.strictEqual(S.pumped(50, 50, 10, 10), null);
    const A = [44.8, 20.4], B = [44.9, 20.5];
    let s = fill(A, 30, 80);
    assert.strictEqual(s.last().state, 'ok', JSON.stringify(s.last()));
    near(s.last().share, 80, 0.5);
    assert.deepStrictEqual(s.last().place, A, 'the place where the car woke up, not where it came from');
    s = fill([44.8005, 20.4005], s.last().after, 74);           // some 70 m away: the same station
    s = fill(B, s.last().after, 68);
    const l = s.list();
    assert.strictEqual(l.length, 2);
    assert.strictEqual(l[0].id, 2, 'nearest first'); near(l[0].avg, 68, 0.6);
    assert.strictEqual(l[1].n, 2); near(l[1].avg, 77, 1.5); near(l[1].lo, 74, 0.6); near(l[1].hi, 80, 0.6);
    s.leaveOut();
    assert.strictEqual(s.list().length, 1, 'a fill from both pumps left out');
    s.leaveOut();
    // petrol, a splash, and a fill before anything was measured count for nothing and keep no place
    s = fill(A, s.last().after, 7);
    assert.strictEqual(s.last().state, 'petrol'); assert.strictEqual(s.last().place, null);
    s = fill(A, s.last().after, 80, { from: 30, to: 40 });
    assert.strictEqual(s.last().state, 'few'); assert.strictEqual(s.last().place, null);
    s = fill(A, 30, 80, { short: true });
    assert.strictEqual(s.last().state, 'wait', 'the new fuel has not reached the sensor yet');
    assert.strictEqual(s.last().share, null, 'so no figure');
    s = fill(A, 30, 80);
    assert.strictEqual(s.fills[s.fills.length - 2].state, 'lost', 'filled again before it was read');
    assert.strictEqual(s.list().length, 2);
    // a gauge that moves about is no fill
    const n = s.fills.length;
    for (let i = 0; i < 120; i++) { t += 1000; s.feed(t, { fuel: 40 + 6 * Math.sin(i / 3), speed: 50, share: null }); }
    assert.strictEqual(s.fills.length, n);
    s.clear();
    assert.strictEqual(s.list().length, 0);
    assert(!/44\.8|20\.4/.test(fs.readFileSync(file, 'utf8')), 'no place left in the file after Forget all');
    console.log('ok   the pump\'s share from a fill, averaged per place, only what was really measured (T781)');
}
{
    assert.strictEqual(DEFAULTS.e85Stations, false, 'Off by default');
    const src = fs.readFileSync(path.join(APP, 'main.js'), 'utf8');
    assert(/if \(!stationsOn\(\)\) \{ L\.ethanolNew = null; return; \}/.test(src), 'Off: nothing is fed');
    assert(/if \(stationsOn\(\)\) m\.realStations\.position\(/.test(src), 'Off: no position is taken');
    assert(!/log\.(info|warn)\([^)]*(place|pos\b|lat|lon)/.test(fs.readFileSync(path.join(APP, 'stations.js'), 'utf8')), 'no place in the log');
    const lines = require(path.join(APP, 'app.json')).signals['de.bmw.infotainment.KombiIF'];
    assert.strictEqual(lines.statusRangeTankStatus, 'rs', 'the tank is in app.json, else it never arrives');
    // the view: the demo's stations, a tap puts the share into the calculator; the real car's Off and On
    const vals = { demo: 'on', demoCar: 'b48', units: 'metric' }, set = { get: (k) => vals[k], set: (k, v) => { vals[k] = v; } };
    const draw = (m) => { const r = new Recorder(1920, 720), out = [], text = r.text; r.text = function (s) { out.push(String(s)); return text.apply(this, arguments); }; P.draw(r, m, 1); return { all: out.join(' | '), hit: (k) => r.targets.filter((q) => q.key === k)[0] }; };
    const m = new Model({ settings: set, demo: () => vals.demo === 'on', live: () => true });
    m.tick(3e6); m.ui.page = 'Fuel mix';
    draw(m).hit('p96button|dlstations').run();
    let q = draw(m);
    assert(/Station 1, 1\.\d km away/.test(q.all) && /E80/.test(q.all) && /3 fills/.test(q.all), q.all);
    q.hit('dlstation|2').run();
    assert.strictEqual(m.ui.fuelView, null); assert.strictEqual(m.ui.fuel.e85, 71);
    vals.demo = 'off';
    const petrol = require(path.join(ROOT, 'lib', 'engine')).demoCar('b48'); m.car = () => petrol;
    m.live.ethanol = 62; m.tick(4e6); m.ui.page = 'Fuel mix'; m.ui.fuelView = 'stations';
    q = draw(m); assert(/Off\. Turned on/.test(q.all), q.all);
    q.hit('p96button|dlston').run();
    assert.strictEqual(vals.e85Stations, true);
    assert(/No E85 fill measured yet/.test(draw(m).all));
    console.log('ok   Off by default, nothing kept while Off, the list and the calculator (T781)');
}
fs.rmSync ? fs.rmSync(dir, { recursive: true, force: true }) : fs.readdirSync(dir).forEach((f) => fs.unlinkSync(path.join(dir, f)));
process.exit(0);
