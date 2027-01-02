// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Datalog in the Salon look: Now is the boost in one number with the dial beside it, and the words of the head row are Now,
 * Gauges, Runs, Track and Car. Each of the last four holds its own pages, whose names then stand in the head row; the arrow
 * leads back to Now. Which page is open is m.ui.page as ever, so what main.js reads only while a page is shown stays so.
 *
 * The pages: facegauges.js, facecockpit.js, faceruns.js, facetrack.js, facecar.js; what they share is facekit.js, what every
 * app has in common is lib/salonapp.js.
 *   f.v   the app's model (model.js), its values as this frame shows them        f.act   tab(name), help, settings, back, set, demoOff
 *   f.st  page (m.ui.view), tab (m.ui.page), settings, demo, report, keys, moving
 */
const Q = require('./facekit');
const { S, UI, P, X, say, cap } = Q;
/** What the other look's topic says about its tiles, as it is here. */
const SETS = { title: 'Cockpit sets', draw: null, text: 'Cockpit has your own sets of values. The round bar above them shows another set.\n\n' +
    'Arrange puts the sets in order, renames or deletes them, makes a new one and opens the values of a set: a tap on the right puts a value in, the minus takes it out, the arrows move it.\n\n' +
    'The first of speed, boost, revs, torque, power, gear and slip angle stands large. The next three stand under it, the others at the right.' };
const DRAW = Object.assign({}, require('./facegauges'), require('./facecockpit'), require('./faceruns'), require('./facetrack'), require('./facecar'));

/** The words of the head row and the pages behind each, in the order a driver looks for them. */
const GROUPS = [['Now', ['Now']], ['Gauges', ['Cockpit', 'Boost', 'Temps', 'Tyres', 'Warm-up']], ['Runs', ['Runs', 'Dyno', 'Shifts', 'Correction', 'Log']], ['Track', ['Laps', 'Lap times', 'Drift', 'Steering', 'Clips']],
    ['Car', ['Bottleneck', 'Efficiency', 'Fuel mix', 'xDrive', 'Incline', 'Engine']]];
const WORD = { Runs: 'Last run', Shifts: 'Shift times' };
const MORE = { xDrive: ['branch', 'How the drive is split between the axles'], Incline: ['car', 'How far the car leans and climbs'], Engine: ['bolt', 'Every value the engine unit answers'] };
const groupsOf = (m) => { const tabs = P.tabsFor(m); return GROUPS.map((g) => ({ name: g[0], pages: g[1].filter((n) => tabs.indexOf(n) >= 0) })).filter((g) => g.pages.length); };
const SAID = { 'PULL OK': 'Pull is fine', 'PULL: WATCH': 'Pull: keep an eye', 'PULL: STOP': 'Pull: stop' };
/** What is on now, at the right of the head row on every page: xDrive off, a warning of the driver's own, the verdict of a pull. */
function marks(p, f) {
    const m = f.v, out = [], pb = m.pullBadge ? m.pullBadge() : null;
    if (m.ui.xdOff) out.push({ key: 'xdoff', text: 'xDrive is off', c: p.c.bad, run: () => f.act.tab('xDrive') });
    if (P.warnOn(m)) out.push({ key: 'warned', text: 'Warning', c: p.c.warn, run: () => f.act.tab('Now') });
    else if (pb) out.push({ key: 'pull', text: SAID[pb.text] || pb.text, c: Q.tint(p, pb.color), run: () => { f.act.tab('Bottleneck'); m.ui.bnView = 'pull'; } });
    return out;
}
Q.top = (p, f, face) => { const g = groupsOf(f.v).filter((q) => q.pages.indexOf(f.st.tab) >= 0)[0]; face.head(p, { name: g && g.name !== 'Now' ? g.name : null, marks: marks(p, f) }); };

/** The app's own question over everything (pages.js: xDrive, DSC), as a page of its own. */
function asked(d) {
    return (p, f, face) => face.message(p, { name: d.label, title: d.title, text: d.text.split('\n\n')[0], more: d.text.split('\n\n').slice(1).map((t) => [t, p.c.ink, 32]).concat(d.note ? [[d.note, p.c.warn, 32, 800]] : []),
        buttons: d.buttons.slice().reverse().map((b, i) => ({ key: 'do' + i, text: b.label, quiet: i > 0, run: b.run })) });
}
const question = (m) => (m.ui.xwarn ? X.xdriveWarning(m) : m.ui.dwarn ? X.dscWarning(m) : m.ui.xmsg ? X.xdriveMessage(m) : m.ui.lapnew ? X.LP.newSession(m) : null);

module.exports = (o) => {
    let open = false, was = null;                                // the list behind More is open
    const last = {};                                             // the page each word was left on
    const split = (g) => (g.pages.length <= 5 ? { words: g.pages, rest: [] } : { words: g.pages.slice(0, 4), rest: g.pages.slice(4) });
    const more = (rest) => (p, f, face) => {
        face.room(p, 'g');
        Q.top(p, f, face);
        face.list(p, 'more', rest.map((n) => face.row(p, { key: 'more|' + n, text: n, icon: MORE[n] && MORE[n][0], sub: MORE[n] && MORE[n][1], end: { icon: 'right' }, run: () => { open = false; f.act.tab(n); } })));
    };
    const face = new S.Face(Object.assign({ title: 'DATALOG', name: 'Datalog', hue: '#E5007D', car: true, rows: (f) => X.rowsFor(f.v).concat([S.PANEL_ROW]),
        words: { 'DSC OFF': 'DSC off', RUNNING: 'Running', READY: 'Ready', LIVE: 'Live', WAITING: 'Waiting' },
        topics: (f) => X.topicsFor(f ? f.v : face.f.v).filter((t) => t !== UI.REPORT_TOPIC && t !== UI.DATA_TOPIC).map((t) => (t.title === SETS.title ? Object.assign({}, t, SETS) : t)),
        pages: (f) => {
            const m = f.v, d = question(m), gs = groupsOf(m);
            if (d) return [{ text: '', on: true, draw: asked(d) }];
            if (P.tabsFor(m).indexOf(m.ui.page) < 0) { m.ui.page = 'Now'; f.st.tab = 'Now'; }
            const tab = f.st.tab, g = gs.filter((q) => q.pages.indexOf(tab) >= 0)[0] || gs[0];
            if (tab !== was) { was = tab; open = false; }
            last[g.name] = tab;
            if (g.name === 'Now') return gs.map((q) => ({ text: q.name, on: q === g, draw: DRAW.Now, run: () => f.act.tab(q.pages.indexOf(last[q.name]) >= 0 ? last[q.name] : q.pages[0]) }));
            const w = split(g), list = w.words.map((n) => ({ text: WORD[n] || n, draw: DRAW[n], on: !open && n === tab, run: () => { open = false; home(m); f.act.tab(n); } }));
            if (w.rest.length) list.push({ text: 'More', on: open || w.rest.indexOf(tab) >= 0, draw: open ? more(w.rest) : DRAW[tab], run: () => { open = true; } });
            return list;
        },
        where: (f) => { const u = f.v.ui, d = question(f.v); return [d ? d.title : '', open, u.runsView, u.brakesQr, u.bnView, u.tempsView, u.fuelView, u.logRun, u.logSplits, u.logCompare, u.drift, u.cedit, u.carr, u.cname ? 'name' : '', u.engFacts, u.engCap, u.capRun, u.bnOpen && u.bnSel, u.clipOpen, u.logList, u.shiftsView, u.lapView].join('|'); },
        up: (f) => {
            const m = f.v, d = question(m), tab = f.st.tab, g = groupsOf(m).filter((q) => q.pages.indexOf(tab) >= 0)[0];
            if (d) d.buttons[0].run();                            // (the first of the other look's buttons is always the one that changes nothing)
            else if (home(m, tab)) { /* a page inside the page is closed */ }
            else if (g && !open && split(g).rest.indexOf(tab) >= 0) open = true;
            else if (g && g.name !== 'Now') { open = false; f.act.tab('Now'); } else return false;
            return true;
        },
    }, o));
    return face;
};
/** What is open inside a page, one step at a time: true when something was closed. */
const INSIDE = { Runs: [['brakesQr', false], ['runsView', null]], Temps: [['tempsView', null]], Cockpit: [['cname', null], ['cedit', null], ['carr', false]], Log: [['logSplits', false], ['logCompare', false], ['logRun', null]], Drift: [['drift', null]], Clips: [['clipOpen', false]], Bottleneck: [['bnOpen', false], ['bnView', null]],
    'Fuel mix': [['fuelView', null]], Engine: [['engCap', false], ['engFacts', false]] };
function home(m, tab) {
    const l = INSIDE[tab || m.ui.page] || [], q = l.filter((k) => m.ui[k[0]] !== undefined && m.ui[k[0]] !== null && m.ui[k[0]] !== false)[0];
    if (tab) { if (q && q[0] === 'engCap' && m.capture) m.capture.stop(); if (q) m.ui[q[0]] = tab === 'Drift' && m.ui.drift !== 'list' ? 'list' : q[1]; return !!q; }
    l.forEach((k) => { if (k[0] === 'engCap' && m.ui.engCap && m.capture) m.capture.stop(); m.ui[k[0]] = k[1]; });
    return false;
}
