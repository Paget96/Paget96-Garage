// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** The pages every app has in common (lib/salonapp.js), as states for tools/salon_shots.js. */
const { Flow } = require('../../lib/report');
const act = {};
['tab', 'help', 'settings', 'back', 'topic', 'set', 'demoOff'].forEach((k) => { act[k] = () => {}; });
/** make(): the app's f; P: its pages.js */
function states(make, P, face) {
    const out = {}, at = (st) => () => { const f = make(); Object.assign(f.st, st); f.st.report = new Flow(() => ({ spec: { id: 'p96_test', title: face.o.name, version: '1.0.0' }, get: () => undefined, vin: 'WBA00000000000000' })); return f; };
    const press = (key) => (q) => { const t = q.p.hits.filter((h) => h.key === key)[0]; if (!t) throw new Error('nothing is called ' + key); t.run(); };
    out.help = { make: at({ page: 'help' }), focus: 'topic1' };
    face.topics().forEach((t, i) => { out['help-' + (i + 1)] = { make: at({ page: 'help' }), then: (q) => { q.topic = i; } }; });
    face.f = make();                                             // (its own rows can depend on what the car has)
    face.sections().forEach((s, i) => { out['set-' + s.n.toLowerCase().replace(/[^a-z]+/g, '-')] = { make: at({ page: 'settings' }), then: (q) => { q.sec = i; } }; });
    out['about-link'] = { make: at({ page: 'settings' }), then: (q) => { q.sec = q.sections().length - 1; q.link = 1; }, focus: 'link1' };
    out['report'] = { make: at({ page: 'settings' }), then: (q, f) => f.st.report.open() };
    out['report-qr'] = { make: at({ page: 'settings' }), then: (q, f) => { f.st.report.open(); f.st.report.drawn && f.st.report.drawn(); f.st.report.makeQr(); } };
    out['report-log'] = { make: at({ page: 'settings' }), then: (q, f) => { f.st.report.openLog(); } };
    return out;
}
module.exports = { act, states };
