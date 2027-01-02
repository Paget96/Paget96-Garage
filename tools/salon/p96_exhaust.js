// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** Exhaust's states for tools/salon_shots.js, and the pages every app has in common. The values are the app's own demo data. */
const os = require('os');
const A = '../../apps/p96_exhaust/';
const M = require(A + 'model'), R = require(A + 'rules'), F = require(A + 'flap'), DEMO = require(A + 'demo');
const E = require('../../lib/engine'), FS = require('../../lib/flapshare');
const common = require('./common');
const NOW = new Date(2026, 10, 26, 18, 42).getTime();
const act = Object.assign({}, common.act);
['noticeOff', 'signOff', 'flapMode', 'ruleToggle', 'ruleOpen', 'closeDialog', 'openDialog', 'part', 'kind', 'op', 'modeValue', 'setValue', 'action', 'flapOf', 'addAnd', 'dropAnd', 'ruleSave', 'ruleDelete', 'ruleUp', 'setup'].forEach((k) => { act[k] = () => {}; });
const quiet = { info() {}, warn() {} };
/** The app's S for a demo car (main.js build() in demo): q.mode the flap's mode, q.modes by side, q.v values over the demo's, q.s state over the demo's. */
function state(q) {
    const car = q.car ? E.demoCar(q.car) : null, at = q.at || NOW, S = DEMO.state(at, car), caps = Object.assign({}, car ? M.capsForCar(car) : M.ALL_CAPS, q.caps), rules = new R.Rules(q.rules || R.defaults());
    S.v = Object.assign(DEMO.values(at, car), q.v);
    S.caps = caps; S.engine = car || M.engineFor({}, caps, S.setup); S.demo = !!q.demo; S.setup = DEMO.setupFor(car);
    const two = q.two || (car && car.flaps === 2), control = new F.FlapControl({ link: null, armed: () => false, log: quiet });
    control.setUnits(two ? [{ addr: 0x12, el: true }, { addr: 0x13, el: true }] : [{ addr: 0x12, el: true }]);
    rules.tick(Object.assign({ minutes: 18 * 60 + 42 }, S.v));
    S.rules = rules.list; S.held = rules.held; S.active = {};
    const views = {}, decided = {}, sideMode = {};
    control.sides().forEach((s) => {
        const mode = (q.modes && q.modes[s]) || q.mode || 'AUTO', d = F.decide({ mode: mode, rule: rules.pick(s), rpm: S.v.rpm, limit: 4000, armed: false });
        decided[s] = d; sideMode[s] = mode; control.set(s, d.action); views[s] = Object.assign(control.view(s), q.view);
        if (d.rule && d.action === d.rule.action) S.active[s] = d.rule.id;
    });
    S.flap = { sides: control.sides(), views: views, decided: decided, mode: sideMode[control.sides()[0]], sideMode: sideMode, armed: false };
    S.fig = E.filterFigures(S.engine); S.mark = S.fig.mark; S.until = M.untilNext(S.v.load, S.loadsKm, S.mark);
    S.keyList = true; S.keyName = 'Cancel key';
    if (q.regen) S.regen = DEMO.regenNow(q.regen === true ? null : q.regen);
    return Object.assign(S, q.s);
}
module.exports = (o) => {
    const face = require(A + 'face')(o);
    const make = (q, set) => () => ({ v: state(q || {}), st: Object.assign({ page: 'main', tab: M.HOME, settings: Object.assign({ demo: 'off', demoCar: 'b48', theKey: 'try', flapKey: 'try' }, set), demo: !!(q || {}).demo, moving: false, edit: null, dialog: null }, (q || {}).st), act: act });
    const press = (key) => (x) => { const t = x.p.hits.filter((h) => h.key === key)[0]; if (!t) throw new Error('nothing is called ' + key + ': ' + x.p.hits.map((h) => h.key)); t.run(); };
    const on = (tab, q, set) => make(Object.assign({}, q, { st: Object.assign({ tab: tab }, (q || {}).st) }), set);
    const US = { units: 'imperial' }, none = {}; Object.keys(DEMO.values(NOW)).concat(Object.keys(DEMO.values(NOW, E.demoCar('b57')))).forEach((k) => { none[k] = null; });
    const empty = { hist: {}, regens: [], loads: [], soots: [], loadsKm: [], drives: [], ash: [], warm: [], warmWhen: null, warmOutside: null, lightOffs: [], starts: [], flapLog: [], flapWeekLog: [], until: null };
    const long = [{ id: 1, name: 'Below 1 800 rpm, in Efficient', on: true, action: 'CLOSED', when: { kind: 'rpm', op: 'above', value: 1800 }, and: { kind: 'mode', op: 'is', value: 'sport' } }].concat(R.defaults().slice(1), [{ id: 8, name: 'Gear 5', on: true, flap: 'left', action: 'OEM', when: { kind: 'gear', op: 'above', value: 5 } }]);
    const edit = (d, index, more) => on(1, Object.assign({ two: true, st: { edit: R.draft(d), tab: 1 } }, more)), keys = (mode, go) => { const { KeyPage } = require('../../lib/keypage'), WK = require('../../lib/wheelkey'), kp = new KeyPage({ hold: { supported: true, ready: () => true, watch() {} }, app: 'p96_exhaust', key: () => WK.CANCEL, save() {}, table: { tmp: os.tmpdir() } }); kp.open(mode); if (go) go(kp); return kp; };
    const pin = (go) => { const { Pin } = require('../../lib/pin'), k = new Pin({ now: () => 0, load: () => ({ salt: 'a', hash: 'b' }), save() {} }); k.ask('open'); go(k); return k; };
    const states = {
        flap: { make: make() }, 'flap-demo': { make: make({ demo: true }, { demo: 'on' }) }, 'flap-open': { make: make({ mode: 'OPEN' }), focus: 'mode|OPEN' }, 'flap-close': { make: make({ mode: 'CLOSED', v: { rpm: 1200 } }) }, 'flap-limit': { make: make({ mode: 'CLOSED', v: { rpm: 4600 } }) },
        'flap-car': { make: make({ mode: 'OEM' }) }, 'flap-norule': { make: make({ rules: [] }) }, 'flap-two': { make: make({ two: true }) }, 'flap-differ': { make: make({ two: true, modes: { left: 'OPEN', right: 'CLOSED' }, v: { rpm: 1200 } }) },
        'flap-sending': { make: make({ mode: 'OPEN', view: { state: 'sending' } }) }, 'flap-failed': { make: make({ mode: 'OPEN', view: { state: 'failed' } }) }, 'flap-waits': { make: make({ mode: 'OPEN', view: { state: 'waiting' } }) },
        'flap-nothing': { make: make({ v: none, s: empty }) }, 'flap-full': { make: make({ v: { load: 84 } }, US) }, 'flap-v8': { make: make({ car: 's63' }, US) }, 'flap-notice': { make: make({ s: { notice: { kind: 'near', title: 'A regeneration is near', km: 42, text: 'A longer steady drive lets it finish (an estimate).' } } }) },
        'flap-started': { make: make({ car: 'b57', s: { notice: { kind: 'started', title: 'Regeneration started', text: 'Usually about 18 min on this car (from its finished ones). Keep driving steadily if you can.' } } }) },
        'car-diesel': { make: make({ car: 'b57' }) }, 'car-phev': { make: make({ car: 'phev' }) }, 'car-ev': { make: make({ car: 'ev' }) }, 'car-noflap': { make: make({ caps: { flap: false, flap2: false } }) }, 'car-noflap-wait': { make: make({ caps: { flap: false, flap2: false }, v: none, s: empty }) },
        rules: { make: on(1) }, 'rules-none': { make: on(1, { rules: [] }) }, 'rules-long': { make: on(1, { rules: long, two: true }, US) }, 'rules-focus': { make: on(1), focus: 'on|2' }, 'rules-moving': { make: on(1, { st: { moving: true } }) },
        'rule-new': { make: edit(null, -1) }, 'rule-rpm': { make: edit(R.defaults()[1]) }, 'rule-time': { make: edit(R.defaults()[4]) }, 'rule-two': { make: edit(long[0]) }, 'rule-mode': { make: edit(R.defaults()[3]) },
        log: { make: on(2) }, 'log-none': { make: on(2, { s: empty }) },
        filter: { make: on(3) }, 'filter-regen': { make: on(3, { regen: true }) }, 'filter-diesel': { make: on(3, { car: 'b57' }) }, 'filter-diesel-regen': { make: on(3, { car: 'b57', regen: 20 }, US) }, 'filter-asked': { make: on(3, { car: 'b57', v: { regenState: 1 } }) }, 'filter-v8': { make: on(3, { car: 's63', v: { load: 84 } }) }, 'filter-none': { make: on(3, { v: none, s: empty }) }, 'filter-soot': { make: on(3, { caps: { load: false } }) },
        care: { make: on(4) }, 'care-none': { make: on(4, { s: empty }) }, 'care-diesel': { make: on(4, { car: 'b57', v: { filterLeftKm: 84000 } }, US) },
        history: { make: on(8) }, 'history-none': { make: on(8, { s: empty }) }, 'history-soot': { make: on(8, { caps: { load: false } }, US) },
        cold: { make: on(5) }, 'cold-none': { make: on(5, { s: empty }) }, 'cold-noegt': { make: on(5, { caps: { egt: false } }, US) },
        sound: { make: on(6) }, 'sound-v8': { make: on(6, { car: 's63', mode: 'CLOSED' }) }, 'sound-diesel': { make: on(6, { car: 'b57' }) }, better: { make: on(7) }, 'better-none': { make: on(7, { v: none, s: empty }) },
        engine: { make: on(11, { car: 'b57' }) }, 'engine-none': { make: on(11, { car: 'b57', v: none, s: empty }) }, 'engine-warn': { make: on(11, { car: 'b57', v: { inj: [0.1, -0.2, 1.4, 0.2, -0.1, 0.3], sinceKm: 900 } }, US) },
        path: { make: on(0) }, 'path-diesel': { make: on(0, { car: 'b57' }) }, 'path-v8': { make: on(0, { car: 's63' }, US) }, 'path-adblue': { make: on(0, { car: 'b57', v: { adblue: 9, adblueL: 1.9, adblueKm: 900, noxOut: null } }) }, 'path-none': { make: on(0, { v: none }) },
        more: { make: make(), then: press('tab4') }, setup: { make: on(9) }, 'more-diesel': { make: make({ car: 'b57' }), then: press('tab4') }, 'setup-found': { make: on(9, { s: { setupFound: { flaps: 1, opf: true, cat: true } } }) },
        arm: { make: make({ st: { dialog: { open: true, a: 1, d: { label: 'Flap control', title: 'Arm the flap control?', text: 'From now on the app commands the real exhaust flap, the way a workshop tester does: BMW\'s own flap control on the engine unit, OPEN, CLOSE and hand back (CAR).', note: 'Try it standing first. Disarm it before a workshop visit or an emissions test.', buttons: [{ label: 'Cancel', run() {} }, { label: 'Yes, arm it', run() {} }] } } } }) },
        pin: { make: make({ st: { lock: pin((k) => { k.key('1'); k.key('2'); }) } }) },
        'key-try': { make: make({ st: { page: 'settings', keys: keys('try') } }) }, 'key-pick': { make: make({ st: { page: 'settings', keys: keys('pick', (k) => { k.heard = true; k.w.state = 'done'; k.w.key = { at: 8, down: [1], rest: 0 }; }) } }) },
    };
    [['open', 'read'], ['closed', 'taken'], ['auto', 'rule'], ['failed', 'answer'], ['failed', 'high'], ['practice', null]].forEach((x) => { states['sign-' + x[0] + (x[1] ? '-' + x[1] : '')] = { make: make({ s: { sign: FS.words({ state: x[0], why: x[1], mode: 'closed' }) } }) }; });
    // every explanation, from where it opens
    [['flap', null, {}, ['about', 'egt', 'load', 'rpm']], ['rules', 1, {}, ['how']], ['log', 2, {}, ['about', 'ch0']], ['filter', 3, {}, ['about', 'soot', 'ash', 'pft', 'next', 'last', 'dp']], ['care', 4, {}, ['about', 'ashnow']], ['history', 8, {}, ['about', 'chart']], ['cold', 5, {}, ['about', 'chart', 'starts']], ['sound', 6, {}, ['about']],
        ['better', 7, {}, ['about', 'tip|flap']], ['engine', 11, { car: 'b57' }, ['about', 'rail', 'egr', 'air', 'inj', 'fuel', 'since']], ['path', 0, { car: 'b57' }, ['about', 'path', 'f|pf', 'f|adblue', 'f|nox']], ['setup', 9, {}, ['about']]].forEach((g) => g[3].forEach((k) => { states['info-' + g[0] + '-' + k.replace(/\W+/g, '')] = { make: on(g[1] === null ? M.HOME : g[1], g[2]), then: press(k) }; }));
    states['info-ev'] = { make: make({ car: 'ev' }), then: press('about') };
    return { face: face, states: Object.assign(states, common.states(make(), null, face)) };
};
