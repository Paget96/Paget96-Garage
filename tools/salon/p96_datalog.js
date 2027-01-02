// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** Datalog's states for tools/salon_shots.js, and the pages every app has in common. The values are the app's own demo car. */
const A = '../../apps/p96_datalog/';
// the clock: every Date.now() in the app reads this, so the demo car drives its minutes at once
const START = new Date(2026, 10, 26, 18, 40, 0).getTime();
let VT = START;
Date.now = () => VT;
const { Model } = require(A + 'model');
const { Stability } = require(A + 'stability');
const UI = require('../../lib/ui');
const common = require('./common');

const made = {};
/** A demo car that has driven 90 s: one for each car asked for, its page and what is open made new every time. */
function model(car, cold) {
    const id = (car || 'b48') + (cold ? '|cold' : '');
    if (!made[id]) {
        const values = { demo: 'on', demoCar: car || 'b48', dscButtons: true }, settings = { get: (k) => values[k], set: (k, v) => { values[k] = v; } };
        const m = new Model({ settings, demo: () => true });
        m.ds = new Stability({ log: { info() {}, warn() {} }, demo: () => true, on: () => values.dscButtons === true, write: () => null, car: () => null });
        m.values = values;
        const end = VT + 90000; while (VT < end) { VT += 50; m.tick(VT); }
        if (cold && m.demo) { m.demo.oil = 34; m.demo.coolant = 52; m.demo.gearbox = 28; for (let i = 0; i < 8; i++) { VT += 50; m.tick(VT); } }
        m.ui0 = JSON.stringify(m.ui);
        made[id] = m;
    }
    const m = made[id];
    m.ui = JSON.parse(m.ui0);
    return m;
}
module.exports = (o) => {
    const face = require(A + 'face')(o), act = common.act, out = {};
    const make = (car, cold) => (page, set, more) => () => {
        // (a state's own: what it sets on the model is gone with it)
        const m = Object.create(model(car, cold));
        m.ui.view = 'main'; m.ui.page = page; if (set) set(m);
        // what the app's own settings say, as main.js hands them over
        const st = Object.assign({ page: 'main', tab: page, demo: false, report: null, keys: null, moving: false }, more);
        Object.defineProperty(st, 'settings', { enumerable: true, get: () => { const q = {}; UI.DISPLAY_SETTINGS.concat(require(A + 'model').APP_ROWS).forEach((r) => { q[r.key] = m.setting(r.key); }); return q; } });
        return { v: m, st: st, act: Object.assign({}, act, { tab: (n) => { m.ui.page = n; st.tab = n; } }) };
    };
    const on = make(), cold = make('b48', true), put = (name, mk, x) => { out[name] = Object.assign({ make: mk }, x); };
    /** A state of a live car, not of the demo: some values gone, others as given. */
    put('now', on('Now', null, { demo: true }));
    put('now-focus', on('Now'), { focus: 'tab1' });
    put('now-moving', on('Now', null, { moving: true }));
    put('boost', on('Boost')); put('temps', on('Temps')); put('before-after', on('Temps', (m) => { m.ui.tempsView = 'ba'; }));
    put('tyres', on('Tyres')); put('warm-up', on('Warm-up')); put('warm-up-cold', cold('Warm-up'));
    [['phev', 'phev'], ['ev', 'ev'], ['diesel', 'b57'], ['v8', 's63']].forEach((q) => put('now-' + q[0], make(q[1])('Now')));
    put('boost-v8', make('s63')('Boost'));
    try { require('./p96_datalog_more')(put, { on: on, cold: cold, make: make, face: face, time: () => VT }); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
    face.f = on('Now')();                                          // (which topics there are depends on the car)
    return { face: face, states: Object.assign(out, common.states(on('Now'), null, face)) };
};
