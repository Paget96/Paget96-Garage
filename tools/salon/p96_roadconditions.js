// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** Road Conditions' states for tools/salon_shots.js, and the pages every app has in common. */
const M = require('../../apps/p96_roadconditions/model');
const P = require('../../apps/p96_roadconditions/pages');
const common = require('./common');
const T0 = new Date(2026, 11, 5, 22, 8, 0).getTime(), MIN = 60000;
module.exports = (o) => {
    const face = require('../../apps/p96_roadconditions/face')(o);
    /** c: the temperature m minutes ago; w: the corrections then, null for a curve */
    const road = (c, w, more) => () => {
        const v = { temps: [], points: [], speed: 84, night: false };
        for (let t = T0 - M.KEEP + M.TEMP_MS; c && t <= T0; t += M.TEMP_MS) v.temps.push({ t: t, c: c((T0 - t) / MIN) });
        for (let t = T0 - M.KEEP + M.WIN; w && t <= T0; t += M.WIN) { const q = w((T0 - t) / MIN); v.points.push({ t: t, straight: q !== null, steerSd: q, latSd: null }); }
        v.outside = v.temps.length ? v.temps[v.temps.length - 1].c : null;
        return v;
    };
    const falling = road((m) => 1.5 + m * 0.07 + 0.1 * Math.sin(m), (m) => (m > 9 && m < 13 ? null : 0.8 + 0.3 * Math.sin(m * 2.1))), demo = () => Object.assign(M.Demo.values(T0), {});
    const gusts = road((m) => 9.5 + m * 0.01, (m) => (m > 9 && m < 13 ? null : m < 3 || (m > 18 && m < 21) ? 3.4 + 0.7 * Math.sin(m * 3) : 0.9 + 0.3 * Math.sin(m * 2.1)));
    const make = (v, st, s) => () => { const q = v(); q.has = (k) => q[k] !== undefined && q[k] !== null; return { v: q, st: Object.assign({ page: 'main', tab: 0, settings: Object.assign({}, P.DEFAULTS, s), now: T0, date: T0, demo: false }, st), act: common.act }; };
    const none = () => ({ temps: [], points: [] });
    return { face: face, states: Object.assign({
        now: { make: make(falling) }, ice: { make: make(falling, { tab: 1 }) }, side: { make: make(falling, { tab: 2 }) },
        'now-red': { make: make(road((m) => -0.5 + m * 0.05, null)) }, 'ice-red': { make: make(road((m) => -2.5 + m * 0.05, null), { tab: 1 }, { units: 'imperial' }) },
        'now-gusty': { make: make(gusts), focus: 'wind' }, 'side-gusty': { make: make(gusts, { tab: 2 }), focus: 'about' },
        'now-colder': { make: make(road((m) => 4.5 + m * 0.08, null)) }, 'now-clear': { make: make(road((m) => 12 - m * 0.02, (m) => 0.8)) },
        'now-wait': { make: make(none) }, 'ice-wait': { make: make(none, { tab: 1 }) }, 'side-wait': { make: make(none, { tab: 2 }) },
        'now-demo': { make: make(demo, { demo: true }, { demo: 'on' }), focus: 'demo' },
        'info-verdict': { make: make(falling), then: (q) => q.p.hits.filter((t) => t.key === 'about')[0].run() },
        'info-ice': { make: make(falling, { tab: 1 }), then: (q) => q.p.hits.filter((t) => t.key === 'about')[0].run() },
        'info-wind': { make: make(falling, { tab: 2 }), then: (q) => q.p.hits.filter((t) => t.key === 'about')[0].run() },
        'pick-ice': { make: make(falling, { tab: 1 }), then: (q) => q.p.hits.filter((t) => t.key === 'line')[0].run() },
    }, common.states(make(falling), P, face)) };
};
