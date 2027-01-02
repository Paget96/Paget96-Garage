// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** More of Datalog's states for tools/salon/p96_datalog.js: every view inside a page, the empty ones, the app's own questions. */

module.exports = (put, h) => {
    const { on } = h;
    const ui = (o) => (m) => Object.assign(m.ui, o);
    /** The run log as it is in another moment. */
    const logged = (o, more) => (m) => { const l = Object.create(m.log()); Object.keys(o).forEach((k) => Object.defineProperty(l, k, { value: o[k], writable: true })); m.log = () => l; if (more) more(m); };
    put('runs', on('Runs', logged({ state: 'idle' }))); put('runs-ready', on('Runs', logged({ state: 'ready' }))); put('runs-going', on('Runs', logged({ state: 'run' })));
    put('runs-none', on('Runs', logged({ state: 'idle', runs: [], last: null }, (m) => { m.sessionRuns = () => []; m.brakes = () => ({ stops: [], best: () => null, fade: () => null }); })));
    put('runs-brakes-none', on('Runs', (m) => { m.ui.runsView = 'brakes'; m.brakes = () => ({ stops: [], best: () => null, fade: () => null }); })); put('runs-rolling-none', on('Runs', (m) => { m.ui.runsView = 'rolling'; m.rolls = () => ({ times: [], best: () => null }); }));
    put('log-none', on('Log', logged({ runs: [], last: null }))); put('runs-brakes', on('Runs', ui({ runsView: 'brakes' }))); put('runs-brakes-qr', on('Runs', ui({ runsView: 'brakes', brakesQr: true }))); put('runs-rolling', on('Runs', ui({ runsView: 'rolling' })));
    ['count', 'go', 'done', 'early', 'missed'].forEach((k) => put('runs-lights-' + k, on('Runs', (m) => { m.lights = { phase: k, kind: 'f1', n: 5, lit: 3, busy: k === 'count', result: k === 'early' ? { early: 0.124 } : { total: 0.412, you: 0.241, car: 0.171, foot: true }, drawn() {}, cancel() {}, arm() {} }; })));
    put('dyno', on('Dyno')); put('dyno-motion', on('Dyno', ui({ dynoSrc: 'motion' })));
    put('dyno-none', on('Dyno', (m) => { m.shownPull = () => null; }));
    put('shifts', on('Shifts')); ['kick', 'oil', 'pull'].forEach((k) => put('shifts-' + k, on('Shifts', ui({ shiftsView: k }))));
    put('correction', on('Correction'));
    put('log', on('Log')); put('log-sessions', on('Log', ui({ logList: 'sessions' })));
    const first = (o) => (m) => { const r = m.log().runs; Object.assign(m.ui, { logRun: r[r.length - 1].at }, o); };
    put('log-run', on('Log', first())); put('log-run-splits', on('Log', first({ logSplits: true }))); put('log-run-meter', on('Log', first({ logSplits: 'meter' }))); put('log-run-qr', on('Log', first({ logSplits: 'qr' })));
    put('log-compare', on('Log', ui({ logCompare: true })));
    put('laps', on('Laps')); put('laps-new', on('Laps', ui({ lapnew: true })));
    put('lap-times', on('Lap times')); put('lap-times-track', on('Lap times', ui({ lapView: 'track' })));
    const { Laps } = require('../../apps/p96_datalog/laps'), none = () => new Laps({});
    put('laps-off', on('Laps', (m) => { const l = none(); m.laps = () => l; })); put('lap-times-off', on('Lap times', (m) => { const l = none(); m.laps = () => l; }));
    put('drift', on('Drift')); put('drift-list', on('Drift', ui({ drift: 'list' }))); put('drift-play', on('Drift', (m) => { const s = m.slide(), q = s.list.concat(s.best || []).filter((k) => s.tape(k.at))[0]; m.ui.drift = q ? q.at : 'list'; }));
    put('steering', on('Steering'));
    // two clips made here: the demo car records none
    const mk = (now, ago, reason) => {
        const t = [], ch = { speed: [], rpm: [], gLong: [], gLat: [], boost: [] };
        for (let i = 0; i <= 600; i++) { const s = i / 10, br = s > 48 && s < 52; t.push(i * 100); ch.speed.push(br ? 118 - (s - 48) * 24 : s < 48 ? 60 + s * 1.2 : 22 + (s - 52) * 3); ch.rpm.push(2200 + 900 * Math.sin(s / 4)); ch.gLong.push(br ? -0.82 : 0.05); ch.gLat.push(0.12 * Math.sin(s / 3)); ch.boost.push(br ? 0 : 0.4 + 0.3 * Math.sin(s / 5)); }
        return { at: now - ago, reason: reason, start: now - ago - 50000, step: 100, t: t, ch: ch };
    };
    const two = (more) => (m) => { const now = +m.date(), l = [mk(now, 26 * 3600e3, 'high g'), mk(now, 40 * 60e3, 'hard brake')], get = m.setting; m.clips = () => l; m.setting = (k) => (k === 'clipRec' ? 'on' : get.call(m, k)); if (more) more(m, l); };
    put('clips', on('Clips', two())); put('clips-open', on('Clips', two((m, l) => { m.ui.clipAt = l[1].at; m.ui.clipOpen = true; m.ui.clipPlay = { run: false, from: 50.5, t: 0 }; })));
    // the same slide in the middle, and a live one with its points
    const DH = require('../../apps/p96_datalog/drifthud'), SD = require('../../apps/p96_datalog/slide'), taped = (s) => s.list.concat(s.best || []).filter((k) => s.tape(k.at))[0];
    put('drift-play-mid', on('Drift', (m) => { const s = m.slide(), q = taped(s); DH.open(m, q.at); DH.seek(s.tape(q.at), 5200); DH.play.run = false; }));
    put('drift-live', on('Drift', (m) => {
        const s = m.slide(), q = taped(s), d = SD.tapeAt(s.tape(q.at), 5200), w = Object.create(s);
        Object.defineProperty(w, 'now', { value: { angle: d.angle, front: d.front, rear: d.rear, counter: 12, turn: 31, g: d.g, steady: 0.8 } });
        Object.defineProperty(w, 'live', { value: { points: 8450, mult: 3 } });
        m.slide = () => w;
    }));
    put('clips-none', on('Clips', (m) => { m.clips = () => []; }));
    // the cockpit: the ready sets, an empty one, and the pages that change them
    const CKS = require('../../apps/p96_datalog/cockpit'), sets = (i, more) => (m) => { m.cockpit = new CKS.Sets(null); m.cockpit.sel = i || 0; if (more) more(m, m.cockpit); };
    put('cockpit', on('Cockpit', sets(0))); put('cockpit-engine', on('Cockpit', sets(1))); put('cockpit-track', on('Cockpit', sets(2)));
    put('cockpit-full', on('Cockpit', sets(0, (m, s) => { s.list[0].tiles = ['tyres', 'wheels', 'g', 'slip', 'power']; }))); put('cockpit-plain', on('Cockpit', sets(0, (m, s) => { s.list[0].tiles = ['speed', 'gear', 'oil', 'coolant', 'intake', 'charge', 'outside', 'gearbox']; })));
    put('cockpit-empty', on('Cockpit', sets(0, (m, s) => { s.add(); }))); put('cockpit-many', on('Cockpit', sets(0, (m, s) => { for (let i = 0; i < 5; i++) { const k = s.add(); s.rename(k, 'A long name ' + i); } s.sel = 0; })));
    put('cockpit-arrange', on('Cockpit', sets(0, ui({ carr: true })))); put('cockpit-values', on('Cockpit', sets(0, ui({ cedit: 0 })))); put('cockpit-values-new', on('Cockpit', sets(0, (m, s) => { m.ui.cedit = s.add(); })));
    put('cockpit-rename', on('Cockpit', sets(0, ui({ cname: { i: 1, text: 'Engine' } }))));
    // the car
    put('bottleneck', on('Bottleneck')); put('bottleneck-pull', on('Bottleneck', ui({ bnView: 'pull' })));
    put('bottleneck-one', on('Bottleneck', (m) => { const d = m.limits().verdict(); m.ui.bnSel = (d.checks.filter((c) => c.state !== 'nodata')[0] || d.checks[0]).key; m.ui.bnOpen = true; }));
    put('bottleneck-none', on('Bottleneck', (m) => { const b = new (require('../../apps/p96_datalog/bottleneck').Bottleneck)({}); m.limits = () => b; }));
    put('efficiency', on('Efficiency')); put('efficiency-none', on('Efficiency', (m) => { m.economyView = () => ({ best: null, bands: [], change: [], km: 0, learning: 3, scope: 'now' }); }));
    put('fuel', on('Fuel mix')); put('fuel-stations', on('Fuel mix', ui({ fuelView: 'stations' })));
    const real = (more) => (m) => { const car = m.car(), has = m.has; m.isDemo = () => false; m.car = () => car; m.has = (k) => has.call(m, k); more(m); };
    put('fuel-sensor', on('Fuel mix', real((m) => { m.v = Object.assign({}, m.v, { ethanol: 31.4, fuelAdapt: 12, fuelQ: { entries: [{ q: 3 }, { q: 4 }, { q: 4 }], counts: [2, 5] } }); const has = m.has; m.has = (k) => k === 'ethanol' || has(k); })));
    put('xdrive', on('xDrive')); put('incline', on('Incline')); put('engine', on('Engine'));
    put('incline-none', on('Incline', real((m) => { m.incline = { view: () => ({ has: true, pitch: null, roll: null, old: false, zero: null, why: null }), zero: () => null }; })));
    put('xdrive-off', on('xDrive', real((m) => { m.xdv = { view: () => ({ has: true, vtg: '0F2A10', dsc: '0F2850', state: 'off', front: 0, frontOpen: true, braking: ['FL'], weak: ['RR'], wheels: { FL: 31, FR: 32, RL: 33, RR: 33 } }) }; m.v = Object.assign({}, m.v, { wheels: null, rearShare: null, speed: 32 }); })));
    put('engine-capture', on('Engine', (m) => { m.ui.engCap = true; m.capture = { stop() {}, view: () => ({ state: 'done', left: 0, rows: ['Vehicle.Speed', 'Engine.Info.Temperature.oil', 'Driving.SteeringWheel'].map((k, i) => ({ key: k, first: 12.5 * i, min: i, max: 40 * i + 1, count: 30 + i, texts: [] })) }) }; }));
    put('engine-capturing', on('Engine', (m) => { m.ui.engCap = true; m.capture = { stop() {}, view: () => ({ state: 'running', left: 21, rows: [] }) }; }));
    put('engine-facts', on('Engine', (m) => { m.ui.engFacts = true; m.facts = { keys() {}, view: () => ({ count: 1840, wrong: false, answered: 31, asked: 44, left: 13, refused: 9, signals: 612, size: 245000, keys: null }) }; }));
};
