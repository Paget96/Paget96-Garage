// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Exhaust in the Salon look: the flap is the page, in one word, with why it stands so, and the tail pipes beside it. The words
 * of the head row are Flap, Rules, Filter, Sound and More; a car without a flap opens on the exhaust itself. Which page is open
 * is main.js' V.page as ever, so what it reads only while a page is shown stays so.
 *
 * Every value, word and action is the one of view.js and model.js; what every app has in common is lib/salonapp.js.
 *   f.v   the app's S (view.js)         f.act   its A
 *   f.st  page (V.mode), tab (V.page), settings, demo, report, keys, lock, edit and editPart (the rule being changed), dialog
 */
const lib = (built, repo) => { try { return require(built); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require(repo); } };
const S = lib('./garage_salon', '../../lib/salonapp');
const UI = lib('./garage_ui', '../../lib/ui');
const M = require('./model');
const R = require('./rules');
const ART = require('./art');
const VIEW = require('./view');
const X = VIEW.shared, tr = UI.shared.tr, say = S.say, sense = S.sense, cap = S.cap, line = S.line;
const isNum = (n) => typeof n === 'number' && isFinite(n), heavy = { w: 800, sp: -0.01 }, RAW = { raw: true };
const PATH = 0, RULES = 1, LOG = 2, FILTER = 3, CARE = 4, COLD = 5, SOUND = 6, BETTER = 7, HISTORY = 8, SETUP = 9, HOME = M.HOME, ENGINE = M.ENGINE;
const WORD = { OPEN: 'Open', CLOSED: 'Closed', OEM: 'Car decides' };
let U = null;

const has = (f, k) => X.has(f.v, k), val = (f, k) => (has(f, k) && isNum((f.v.v || {})[k]) ? f.v.v[k] : null);
const whole = (n) => (isNum(n) ? R.thousands(Math.round(n)) : '--');
const deg = (c) => ({ value: isNum(c) ? String(Math.round(U.temp(c))) : '--', unit: U.tempU });
const far = (km, step) => { const q = X.dist(km, step).split(' '); return { value: q.slice(0, -1).join(' '), unit: q[q.length - 1] }; };
/** "By rule" texts come as they stand in the other look, in the middle of a line: here they are a sentence. */
const sentence = (t) => { const q = cap(t); return /[.!?]$/.test(q) ? q : q + '.'; };
/** The drawings of the other look, in this one's tones: what has a meaning (heat, soot, AdBlue) keeps its colour. */
const tones = (night) => (night ? { BODY: [40, 48, 62], GREY: [150, 161, 180], PIPE: [70, 80, 98], INNER: [70, 80, 98], DIM: [120, 131, 150], DOT: [150, 161, 180], DOT2: [200, 208, 222], GRID: [52, 60, 76], LINE: [70, 80, 98] }
    : { BODY: [255, 255, 255], GREY: [84, 94, 110], PIPE: [196, 203, 214], INNER: [214, 220, 229], DIM: [120, 131, 150], DOT: [110, 120, 136], DOT2: [84, 94, 110], GRID: [214, 220, 229], LINE: [170, 179, 193] });
const toned = (face, q) => (q.draw ? Object.assign({}, q, { draw: function () { const a = arguments; return ART.inTones(tones(face.f.night), () => q.draw.apply(null, a)); } }) : q);
/** What a card of the other look explains; a value of the diesel engine page has no drawing of its own there, only an example of another one. */
const info = (face, key) => { const q = X.info(key); return /^(rail|boost|egr|airMass)$/.test(key) ? Object.assign({}, q, { draw: null }) : toned(face, q); };
const ex = (face, key, live, lead) => () => face.explain(info(face, key), live, lead);
/** What an engine speed shows: it moves at most five times a second, a figure that flickers cannot be read. */
const rpmOf = (p, f) => X.heldDigits('salon|rpm', val(f, 'rpm'), p.m.now);

/* ---------- the values more pages than one show ---------- */
const egtSays = (c) => (!isNum(c) ? null : c > 500 ? 'Hot, driving' : c >= 250 ? 'Warm' : 'Warming up');
function rpmValue(p, f, face) {
    const load = val(f, 'engLoad'), gear = has(f, 'gear') ? (f.v.v || {}).gear : null;
    return { key: 'rpm', value: whole(rpmOf(p, f)), unit: 'rpm', text: 'Engine', run: () => face.recent(info(face, 'engine'), () => (isNum(load) ? [['Load', whole(load) + ' %']] : []).concat(gear ? [['Gear', String(gear)]] : []), { name: 'Engine', list: (f.v.hist || {}).rpm, unit: 'rpm', from: '1 min ago', least: 200 }) };
}
function egtValue(p, f, face) {
    const c = val(f, 'egt');
    return Object.assign({ key: 'egt', text: 'Exhaust temperature', run: () => face.recent(info(face, 'egt'), () => (isNum(c) ? [['Now', tr(egtSays(c))]] : []), { name: 'Exhaust after cat', list: X.temps((f.v.hist || {}).egt), unit: U.tempU, from: '1 min ago', least: U.dtemp(20) }) }, deg(c));
}
/** How full the filter is, or the soot of a car that says only that. */
function loadValue(p, f, face) {
    const l = val(f, 'load'), live = () => [].concat(isNum(l) ? [['Regeneration', tr(l >= 80 ? 'soon' : 'not needed')]] : [], val(f, 'soot') !== null ? [['Soot', val(f, 'soot').toFixed(1) + ' ' + sense('g')]] : [], val(f, 'ash') !== null ? [['Ash', whole(val(f, 'ash')) + ' ' + sense('g')]] : []);
    if (!has(f, 'load')) return { key: 'load', value: val(f, 'soot') === null ? '--' : val(f, 'soot').toFixed(1), unit: sense('g'), text: X.fname() + ' soot', run: ex(face, 'opfLoad', live) };
    return { key: 'load', value: whole(l), unit: '%', text: X.fname() + ' load', c: l >= 80 ? p.c.warn : null, run: () => face.recent(info(face, 'opfLoad'), live, { name: X.fname() + ' load', list: (f.v.hist || {}).load, unit: '%', from: '1 min ago', least: 4 }) };
}
const filtered = (f) => has(f, 'load') || has(f, 'soot');

/* ---------- Flap ---------- */
/** Why the flap stands as it does, and what the car said about the last command. */
function why(f) {
    const q = f.v.flap || {}, side = q.sides[0], d = q.decided && q.decided[side], view = q.views[side], now = VIEW.flapShown(f.v), out = [];
    if (has(f, 'flap2') && VIEW.flapShown(f.v, 1) !== now) out.push(say('Left: {0}. Right: {1}.', WORD[now], WORD[VIEW.flapShown(f.v, 1)]));
    if (d && d.why) out.push(sentence(d.reason));
    else if (q.mode === 'AUTO') out.push(d && d.rule ? say('Your rule: {0}.', d.rule.name) : tr('No rule holds now.'));
    else out.push(tr(q.mode === 'OEM' ? 'Auto starts your rules.' : 'Set by hand.'));
    const told = VIEW.flapSays(view, now).replace(/^, /, '');
    if (told) out.push(sentence(told));
    return out.join(' ');
}
function flap(p, f, face) {
    const now = VIEW.flapShown(f.v), log = (f.v.flapLog || [])[0], q = f.v.flap || {};
    face.room(p, 't');
    face.thing(p, 'exhaust', 1240, 540, 400);
    face.head(p);
    const live = () => [[has(f, 'flap2') ? 'Flaps' : 'Flap', tr(WORD[now])]].concat(log ? [['Last change', M.clock(log.t) + ', ' + tr(WORD[log.action])]] : []);
    face.one(p, { big: { text: WORD[now], size: 270, lines: now === 'OEM' ? 2 : 1 }, says: why(f), about: ex(face, 'flapCard', live, () => why(f)),
        values: [has(f, 'egt') ? egtValue(p, f, face) : null, filtered(f) ? loadValue(p, f, face) : null, has(f, 'rpm') ? rpmValue(p, f, face) : null].filter(Boolean) });
    // left to the car (a new install) none of the three is lit: no rule runs until Auto is picked
    const cells = [['AUTO', 'Auto'], ['OPEN', 'Open'], ['CLOSED', 'Close']].map((m) => ({ key: 'mode|' + m[0], text: m[1], on: q.mode === m[0], run: () => f.act.flapMode(m[0]) }));
    p.choice(1848 - p.choice(0, 0, cells, { id: 'mode', high: 88, w: 480 }, true), p.h - 112, cells, { id: 'mode', high: 88, w: 480 });
}
/** An electric car: no exhaust, nothing to read (the app says so). */
function none(p, f, face) {
    face.room(p, 't');
    face.thing(p, 'electric', 1270, 556, 430);
    face.head(p);
    face.one(p, { big: { text: 'No exhaust', size: 190, lines: 2 }, size: 33, says: 'An electric car has no engine and no exhaust, so there is nothing to show here.', about: ex(face, 'noEngine') });
}

/* ---------- Rules ---------- */
/** What a rule does, in the language shown. */
const does = (r) => R.pieces(r).map((a) => say.apply(null, a)).join('');
/** A rule: its name and what it does, its switch; the one that holds now says so. The row opens it, the switch turns it. */
function ruleRow(p, f, face, r, n, holds) {
    const c = p.c, w = 1776, calm = f.st.moving, text = p.lines(n + '  ' + tr(r.name), 32, w - 330, Object.assign({}, heavy, RAW), 2), subs = p.lines(does(r), 27, w - 330, RAW, 2), inner = text.length * 38 + 4 + subs.length * 32, h = Math.max(108, inner + 34), on = 'on|' + r.id, open = 'rule|' + r.id;
    return { high: h, keys: [open, on], draw: (x, y) => {
        p.cv.roundRect(x, y, w, h, 30, c.night ? c.soft : [255, 255, 255, 200]);
        const ty = p.block(text, x + 30, y + (h - inner) / 2, 32, 38 / 32, c.ink, heavy);
        p.block(subs, x + 30, ty + 4, 27, 32 / 27, c.mute);
        const sx = x + w - 122, k = p.m.to('sw-' + r.id, r.on ? 1 : 0, 220);
        if (holds) p.text('Now', sx - 40, y + h / 2 + 11, 31, c.ok, Object.assign({ align: 'right' }, heavy));
        p.faded(calm ? 0.4 : 1, () => { p.cv.roundRect(sx, y + h / 2 - 27, 92, 54, 27, r.on ? c.pill : c.line); p.cv.circle(sx + 27 + 38 * k, y + h / 2, 21, r.on ? c.onPill : [255, 255, 255]); });
        if (calm) return;
        p.ring(on, sx - 16, y + h / 2 - 42, 124, 84, 42); p.press(sx - 24, y, 146, h, on, () => f.act.ruleToggle(r.id), 42);
        p.ring(open, x, y, w - 160, h, 30); p.press(x, y, w, h, open, () => f.act.ruleOpen(r.id), 30);
    } };
}
const PARKED = 'Rules can be changed when you park.';
function rules(p, f, face) {
    const q = f.v, list = q.rules || [], active = q.active || {}, auto = (q.flap || {}).mode === 'AUTO', foot = p.h - 104;
    face.room(p, 'g');
    face.head(p);
    const items = list.map((r, i) => ruleRow(p, f, face, r, i + 1, auto && Object.keys(active).some((s) => active[s] === r.id)));
    if (!items.length) items.push(face.words(p, 'none', 'No rules yet: the car decides.', 1700, { size: 36, w: 800 }));
    face.list(p, 'rules', items, { bottom: foot - 16 });
    const x = p.pills(72, foot, [{ key: 'add', text: 'Add a rule', icon: 'plus', off: f.st.moving, run: () => f.act.ruleOpen(null) }, { key: 'log', text: 'Flap log', quiet: true, run: () => f.act.tab(LOG) }, { key: 'how', text: 'How rules work', icon: 'info', quiet: true, run: ex(face, 'rules') }]);
    const note = p.lines(f.st.moving ? PARKED : 'The top rule that holds wins.', 27, 1848 - x - 10);
    p.block(note, x + 10, foot + 40 - note.length * 16, 27, 32 / 27, p.c.mute);
}
/** The rule being added or changed: each thing it says in a row of its own, and the whole rule in words over them. */
function editor(p, f, face) {
    const d = f.st.edit, act = f.act, kinds = M.kindsFor(f.v.caps), foot = p.h - 104, n = (f.v.rules || []).findIndex((r) => r.id === d.id), items = [];
    p.stage.room('g');
    face.sub(p, d.id == null ? 'New rule' : say('Rule {0}: {1}', n + 1, d.name));
    items.push(face.words(p, 'whole', does(d), 1700, { size: 40, w: 900, gap: 18, raw: true }));
    const row = (key, label, hint, options, v, set) => items.push(face.setting(p, { key: key, label: label, hint: hint, type: 'choice', options: options }, { [key]: v }, (k, x) => set(x)));
    const cond = (part, first) => {
        const c = d[part], K = R.KINDS[c.kind], mine = (run) => (x) => { act.part(part); run(x); };
        row(part + 'kind', first, null, kinds.map((k) => [k, R.KINDS[k].label]), c.kind, mine(act.kind));
        if (c.kind === 'mode') { row(part + 'mode', 'Is', null, K.choices, c.value, mine(act.modeValue)); return; }
        if (c.kind === 'time') {
            ['From', 'To'].forEach((t, i) => { const s = R.slideOf(c, i); row(part + 't' + i, t, null, s.steps.map((m) => [m, R.hhmm(m)]), s.at, mine((m) => act.setValue(Number(m), i))); });
            return;
        }
        const s = R.slideOf(c), back = R.hystOf(c);
        row(part + 'op', 'Above or below', null, [['above', 'Above'], ['below', 'Below']], c.op, mine(act.op));
        items.push(face.setting(p, { key: part + 'val', label: 'The value', type: 'number', steps: s.steps, min: s.steps[0], max: s.steps[s.steps.length - 1], step: s.steps[1] - s.steps[0], unit: R.amountText(c.kind, c.value).replace(/^[-\d\s.,]+/, ''),
            hint: back ? say(c.op === 'above' ? 'Back after it drops {0}, so the flap does not click on and off' : 'Back after it rises {0}, so the flap does not click on and off', R.amountText(c.kind, back, true)) : null }, { [part + 'val']: s.at }, (k, x) => mine((m) => act.setValue(Number(m)))(x)));
    };
    cond('when', 'When');
    row('action', 'The flap', null, [['OPEN', 'Open'], ['CLOSED', 'Close'], ['OEM', 'Car decides']], d.action, act.action);
    if (f.v.flap && f.v.flap.sides.length > 1) row('flap', 'Which flap', null, [['both', 'Both flaps'], ['left', 'Left'], ['right', 'Right']], d.flap || 'both', act.flapOf);
    if (d.and) { items.push(face.heading(p, 'And only')); cond('and', 'When'); items.push(face.row(p, { key: 'drop', icon: 'bin', text: 'Remove the second condition', run: act.dropAnd })); } else items.push(face.row(p, { key: 'addand', icon: 'plus', text: 'Add a second condition', sub: 'For example: and in Sport mode', run: act.addAnd }));
    face.list(p, 'edit', items, { bottom: foot - 16 });
    p.pills(72, foot, [{ key: 'save', text: d.id == null ? 'Save rule' : 'Save', icon: 'check', run: act.ruleSave }, { key: 'cancel', text: 'Cancel', quiet: true, run: act.closeDialog }]
        .concat(d.id != null && n > 0 ? [{ key: 'upper', text: 'Move up', icon: 'up', quiet: true, run: act.ruleUp }] : [], d.id != null ? [{ key: 'gone', text: 'Delete', icon: 'bin', quiet: true, run: act.ruleDelete }] : []));
}
function log(p, f, face) {
    const q = f.v, wk = M.flapWeek(q.flapWeekLog || q.flapLog, q.at), share = (k) => Math.round(100 * wk.ms[k] / wk.total), part = (k, text) => { const h = wk.ms[k] / 3600000; return { key: 'wk|' + k, value: h >= 1 ? h.toFixed(1) : whole(h * 60), unit: h >= 1 ? 'h' : 'min', text: text, run: about }; };
    const about = ex(face, 'week', () => (wk.total ? Object.keys(WORD).map((k) => [WORD[k], M.hm(wk.ms[k]) + ', ' + share(k) + ' %']) : []));
    face.room(p, 'g');
    face.head(p);
    if (wk.total) face.one(p, { big: { text: String(share('OPEN')), unit: '%', size: 270 }, w: 740, says: 'Of the time this week the flap was open.', values: [part('OPEN', 'Open'), part('CLOSED', 'Closed'), part('OEM', 'Car decides')], about: about });
    else face.one(p, { big: { text: 'Nothing yet', size: 150, lines: 2, c: p.c.mute }, w: 740, says: 'Every change of the flap shows here, with why.', about: about });
    const w = 908, ch = (q.flapLog || []).slice(0, 5), items = [face.heading(p, 'Last changes')];
    ch.forEach((c, i) => items.push(line(p, { key: 'ch' + i, name: M.clock(c.t) + '  ' + cap(c.rule || c.reason), raw: true, sub: c.detail, big: WORD[c.action], run: ex(face, 'changes') }, w)));
    if (!ch.length) items.push(face.words(p, 'noch', 'No change yet: every change shows here, with why.', w));
    items.push(face.heading(p, 'By rule, this week'));
    wk.rules.slice(0, 4).forEach((r, i) => items.push(line(p, { key: 'wr' + i, name: r.name, big: M.hm(r.ms), run: about }, w)));
    if (!wk.rules.length) items.push(face.words(p, 'norule', 'No rule held the flap this week.', w));
    face.list(p, 'log', items, { x: 920, w: w });
}

/* ---------- the exhaust itself ---------- */
const turn = (s) => (s === 'OPEN' ? 0 : s === 'CLOSED' ? 90 : 45);
/** The pipes from the engine to the tail pipe, as this car has them; the gas runs with the engine and stands while the car drives. */
function pipes(p, f, x0, x1, cy) {
    const q = f.v, v = q.v || {}, one = has(f, 'flap') ? VIEW.flapShown(q) : 'OEM', two = has(f, 'flap2') ? VIEW.flapShown(q, 1) : null, cat = val(f, 'catT1');
    if (!f.still) p.m.busy = true;
    return ART.inTones(tones(p.c.night), () => ART.exhaustPath(p.cv, x0, x1, cy, { setup: q.setup, engine: q.engine, temps: { cat: cat === null ? val(f, 'egt') : cat, opf: val(f, 'pfTemp') }, flap: one, flapAngle: p.m.to('angle', turn(one), 500), flap2: two, flapAngle2: two ? p.m.to('angle2', turn(two), 500) : undefined,
        t: f.t, rpm: f.still || !isNum(v.rpm) ? null : v.rpm, boost: M.boostBar(v.boost, v.ambient), key: 'ex|salon', labels: false, numbers: false }));
}
/** Everything the car says about the exhaust: what it is called, its value, and what belongs to it. */
function facts(f, face) {
    const v = f.v.v || {}, out = [], put = (key, name, big, sub, info, c) => out.push({ key: key, name: name, big: big, sub: sub, info: info, c: c }), d = (c) => X.deg(c);
    const egt = val(f, 'egt'), cat = val(f, 'catT1'), bank = val(f, 'catT2'), pf = val(f, 'pfTemp');
    if (has(f, 'egt')) put('egt', 'After the catalyst', egt === null ? '--' : d(egt), 'Estimated by the car', 'egt');
    if (cat !== null) put('cat', 'Catalyst', d(cat), bank === null ? 'Its own temperature' : say('Bank 2: {0}', d(bank)), 'catTemp');
    if (has(f, 'pfTemp')) put('pf', X.fname() + ' temp', pf === null ? '--' : d(pf), 'At the filter', 'pfTemp');
    if (has(f, 'adblue') || has(f, 'adblueKm')) {
        const left = val(f, 'adblueKm'), pct = has(f, 'adblue'), level = M.adblueLevel(v.adblue, left), low = level !== 'ok';
        const sub = [isNum(v.adblueL) ? U.vol(v.adblueL).toFixed(1) + ' ' + U.volU + '.' : '', pct && left !== null ? say('Lasts about {0}.', X.dist(left, 10)) : v.adblue == null && left === null ? tr('Reading.') : '', low ? tr(level === 'now' ? 'Top up now.' : 'Top up soon.') : ''].filter(Boolean).join(' ');
        put('adblue', pct ? 'AdBlue tank' : 'AdBlue lasts', pct ? whole(v.adblue) + ' %' : left === null ? '--' : X.dist(left, 10), sub || tr('For the SCR catalyst'), 'adblue', level === 'now' ? 'bad' : low ? 'warn' : null);
    }
    if (has(f, 'noxOut')) {
        const a = val(f, 'noxIn'), b = val(f, 'scrClean'), sub = v.noxOut == null ? tr('The sensor is warming up') : [a !== null ? say('Before it {0} ppm.', whole(Math.max(0, a))) : '', b !== null ? say('Cleans {0} % on average.', whole(b)) : ''].filter(Boolean).join(' ');
        put('nox', 'NOx after the SCR', v.noxOut == null ? '--' : whole(Math.max(0, v.noxOut)) + ' ppm', sub, 'nox');
    }
    return out;
}
/** The first page of a car without a flap, and the exhaust path of every car: the hottest thing it knows is the big one. */
function exhaust(first) {
    return (p, f, face) => {
        const list = facts(f, face), lead = list.filter((q) => q.key === 'egt' || q.key === 'cat' || q.key === 'pf')[0], c = lead && { egt: val(f, 'egt'), cat: val(f, 'catT1'), pf: val(f, 'pfTemp') }[lead.key], live = () => list.map((q) => [q.name, q.big]);
        const values = [filtered(f) ? loadValue(p, f, face) : null, has(f, 'rpm') ? rpmValue(p, f, face) : null].filter(Boolean), load = val(f, 'engLoad');
        face.room(p, first ? 't' : 'g');
        face.head(p);
        if (first) face.thing(p, 'exhaust', 1270, 556, 430);
        else p.rise(face.t0 + 60, (dy) => { const two = ART.pipeRows(f.v.engine, f.v.setup) === 2; pipes(p, f, 930, 1850, 210 + (two ? 10 : 0) + dy); p.press(900, 116, 948, 200, 'path', ex(face, 'path'), 30); p.ring('path', 900, 116, 948, 200, 30); });
        const pct = lead ? deg(c) : { value: whole(rpmOf(p, f)), unit: 'rpm' };
        if (load !== null) values.push({ key: 'engload', value: whole(load), unit: '%', text: 'Engine load', run: ex(face, 'engine') });
        face.one(p, { big: { text: pct.value === '--' ? 'Waiting' : pct.value, unit: pct.value === '--' ? null : pct.unit, size: pct.value === '--' ? 190 : 270, c: pct.value === '--' ? p.c.mute : p.c.ink }, w: 720, values: values.slice(0, 3),
            says: !lead ? (c === null ? null : 'The engine, now.') : [tr(lead.name) + (isNum(c) ? ':' : '.'), isNum(c) ? sentence(egtSays(c)).replace(/^./, (ch) => ch.toLowerCase()) : ''].join(' ').trim(), about: ex(face, lead ? { egt: 'egt', cat: 'catTemp', pf: 'pfTemp' }[lead.key] : 'engine', live) });
        if (first) return;
        const rest = list.filter((q) => q !== lead);
        if (!has(f, 'flap') || rest.length < 4) rest.push({ key: 'setup', name: 'What is fitted', sub: 'The drawing follows it', big: null, go: () => f.act.tab(SETUP) });
        face.list(p, 'path', rest.map((q) => line(p, { key: 'f|' + q.key, name: q.name, sub: q.sub, big: q.big, c: q.c ? p.c[q.c] : null, run: q.go || ex(face, q.info) }, 908)), { x: 920, w: 908, top: 334 });
    };
}

/* ---------- the filter ---------- */
/** How the last ones went, one in a line of its own. */
function regenRow(p, f, face, r, i, w) {
    const q = f.v, ago = cap(M.ago(r.start, q.at)), km = isNum(r.km) && isNum(q.kmNow) ? say('{0} ago', X.dist(Math.max(0, q.kmNow - r.km))) : '', how = r.unseen ? 'Complete, with the app closed: noticed by the car\'s counter.' : r.cut ? 'Cut short: engine switched off, finished later.' : r.partial ? 'Part of the soot burnt off.' : 'Complete.';
    return line(p, { key: 'regen' + i, name: ago + (km ? ', ' + km : ''), raw: true, sub: r.unseen ? how : [M.burntText(r) ? tr(M.burntText(r)) + '.' : '', say('Peak {0}.', X.deg(r.peak)), tr(how)].filter(Boolean).join(' '), big: r.unseen ? null : r.mins + ' min', c: r.cut ? p.c.warn : null, run: ex(face, 'regens') }, w);
}
function until(f) {
    const q = f.v, v = q.v || {}, u = q.until, byCar = M.untilByAverage(v.sinceKm, v.gapKm), bySoot = byCar == null ? M.untilBySoot(v.soot, v.sinceKm, v.lastSootTo, v.lastSootFrom) : null;
    if (byCar != null) return { km: byCar, big: byCar ? X.dist(byCar) : 'Due', sub: 'By the car\'s own average' };
    if (bySoot != null) return { km: bySoot, big: bySoot ? X.dist(bySoot) : 'Due', sub: 'From the soot, an estimate' };
    if (u && u.km != null) return { km: u.km, big: X.dist(u.km), sub: 'If you drive like the last weeks' };
    return u ? { big: Math.round(u.left) + ' %', sub: 'More load until then' } : { big: '--', sub: 'Watching the filter' };
}
function filter(p, f, face) {
    const q = f.v, v = q.v || {}, rn = q.regen, l = val(f, 'load'), asked = M.regenAsked(v.regenState), w = 908, foot = p.h - 104, mark = q.mark || 80, values = [], rows = [], put = (key, name, big, sub, info) => rows.push(line(p, { key: key, name: name, big: big, sub: sub, run: ex(face, info || 'regen') }, w));
    if (val(f, 'soot') !== null && l !== null) values.push({ key: 'soot', value: v.soot.toFixed(1), unit: sense('g'), text: 'Soot', run: ex(face, 'opfLoad') });
    if (val(f, 'ash') !== null) values.push({ key: 'ash', value: whole(v.ash), unit: sense('g'), text: 'Ash', run: ex(face, 'ash') });
    if (val(f, 'pfTemp') !== null) values.push(Object.assign({ key: 'pft', text: 'At the filter', run: ex(face, 'pfTemp') }, deg(v.pfTemp)));
    const next = until(f), says = rn ? 'Regenerating now. Keep driving steadily, above 2 000 rpm.' : asked ? 'The car asks for a regeneration. A steady 15 minutes helps.' : q.until ? say('Not regenerating. The next one in about {0} % more load.', Math.round(q.until.left)) : 'Not regenerating. Watching the filter.';
    face.room(p, 'g');
    face.head(p);
    face.one(p, { big: l === null && val(f, 'soot') === null ? { text: 'Waiting', size: 190, c: p.c.mute } : l !== null ? { text: whole(l), unit: '%', size: 270, c: l >= 80 ? p.c.warn : p.c.ink } : { text: v.soot.toFixed(1), unit: sense('g'), size: 270 }, w: 740, says: says, values: values,
        about: ex(face, 'opf', () => (has(f, 'load') ? [['It regenerates near', say('{0} % (estimate)', mark)]] : []).concat([['Regeneration', tr(rn ? 'Now' : asked ? 'Asked for' : 'Not now')]])) });
    if (rn) {
        const rate = rn.calibrating ? tr('Rate: calibrating.') : isNum(rn.rate) ? say('{0} g a minute.', rn.rate.toFixed(2)) : '';
        put('run', 'Running for', rn.mins + ' min', say('The filter is at {0}.', X.deg(rn.temp)));
        put('burnt', 'Soot burnt so far', isNum(rn.burnt) ? rn.burnt.toFixed(1) + ' ' + sense('g') : '--', [isNum(rn.from) && isNum(rn.to) ? say('{0} g to {1} g.', rn.from.toFixed(1), rn.to.toFixed(1)) : '', rate].filter(Boolean).join(' '));
        if (rn.target != null) put('left', say('Left, down to about {0} g', rn.target), rn.calibrating || !isNum(rn.minsLeft) ? '--' : Math.max(1, Math.round(rn.minsLeft)) + ' min',
            [isNum(rn.progress) ? say('{0} % done.', Math.round(rn.progress * 100)) : '', rn.calibrating ? tr('Calibrating: a minute of samples first.') : isNum(rn.minsLeft) ? (isNum(rn.kmLeft) ? say('About {0}, an estimate.', X.dist(Math.max(1, rn.kmLeft))) : tr('An estimate.')) : tr('The soot is not falling now.')].filter(Boolean).join(' '));
        put('keep', 'Do not switch off now', null, rn.target != null ? 'If you can avoid it.' : 'If you can avoid it: 10 to 15 more minutes, steady.');
    } else {
        const last = (q.regens || [])[0], gap = M.averageGap(q.regens), burnt = M.lastBurnt(v.lastSootFrom, v.lastSootTo);
        put('next', 'Until the next one', next.big, next.sub);
        put('last', 'Last one', isNum(v.sinceKm) ? X.dist(v.sinceKm) : last && !last.unseen ? last.mins + ' min' : null, isNum(v.sinceKm) ? [tr('Counted by the car.'), burnt ? tr(burnt) + '.' : ''].filter(Boolean).join(' ') : last ? cap(M.ago(last.start, q.at)) + '.' + (M.burntText(last) ? ' ' + tr(M.burntText(last)) + '.' : '') : 'None seen yet', 'regens');
        put('gap', 'Average between two', isNum(v.gapKm) ? X.dist(v.gapKm, 10) : gap ? Math.round(gap.days) + ' days' : '--', isNum(v.gapKm) ? 'Counted by the car' : gap ? (gap.km != null ? say('About {0}', X.dist(gap.km, 10)) : '') : 'After two, here');
        put('helps', 'What helps it finish', null, '15 min of steady driving, above 2 000 rpm');
    }
    if (val(f, 'dp1') !== null) put('dp', 'Pressure across the filter', X.dpText(v.dp1), val(f, 'dp2') !== null ? say('Bank 2: {0}', X.dpText(v.dp2)) : null, 'opf');
    const list = (q.regens || []).slice(0, 5);
    rows.push(face.heading(p, 'Last 5 regenerations'));
    list.forEach((r, i) => rows.push(regenRow(p, f, face, r, i, w)));
    if (!list.length) rows.push(face.words(p, 'noregen', 'None seen yet: the app keeps every one it sees.', w));
    const pages = M.pagesFor(q.caps, q.engine), more = [[CARE, 'care', 'Filter care'], [HISTORY, 'hist', 'Eight weeks']].filter((m) => pages.indexOf(m[0]) >= 0);
    face.list(p, 'filter', rows, { x: 920, w: w, bottom: foot - 16 });
    p.pills(920, foot, more.map((m) => ({ key: m[1], text: m[2], quiet: true, run: () => f.act.tab(m[0]) })));
}

/** Bars from real counts or illustrated levels: [{ at: 0 to 1, top: text, foot: text, c }]. */
function bars(p, x, y, w, h, list, t0) {
    const cw = w / list.length, k = t0 === undefined ? 1 : p.m.since(t0, 500);
    list.forEach((q, i) => {
        const bh = Math.max(4, q.at * h * k), bw = Math.min(84, cw - 22), bx = x + i * cw + (cw - bw) / 2;
        p.cv.roundRect(bx, y + h - bh, bw, bh, Math.min(16, bh / 2), q.c || p.c.ink);
        p.text(q.top, x + (i + 0.5) * cw, y + h - bh - 14, 30, p.c.ink, Object.assign({ align: 'center' }, heavy));
        p.lines(q.foot, 25, cw - 8, { w: 600 }, 3).forEach((t, j) => p.text(t, x + (i + 0.5) * cw, y + h + 34 + j * 29, 25, p.c.mute, { w: 600, align: 'center', raw: true }));
    });
    p.cv.fillRect(x, y + h, w, 2, p.c.line);
}
function care(p, f, face) {
    const q = f.v, dv = M.drives(q.drives, q.at), ash = has(f, 'ash'), af = ash ? M.ashFuture(q.ash, M.ASH_FULL) : null, byCar = (q.v || {}).filterLeftKm, left = isNum(byCar) ? byCar : af && af.kmLeft, max = Math.max(1, Math.max.apply(null, dv.counts));
    const drives = () => face.explain(Object.assign({}, info(face, 'drives'), { salon: null, chart: (pp, x, y, w, h) => { pp.text('Your drives this week, by minutes', x, y - 46, 28, pp.c.mute); bars(pp, x, y + 30, w, h - 30, dv.counts.map((n, i) => ({ at: n / max, top: String(n), foot: dv.labels[i].replace(' min', ''), c: i < 2 ? pp.c.warn : pp.c.ok })), face.t0); } }), () => [['Under 10 min', dv.short + ' / ' + dv.total]]);
    const life = () => {
        const s = (q.ash || []).filter((a) => a && isNum(a[0]) && isNum(a[1])), km = Math.max(1000, q.kmNow || 1000), hi = 60;
        face.explain(Object.assign({}, info(face, 'ash'), s.length > 1 ? { chart: (pp, x, y, w, h) => { pp.text(X.fname() + ' life (ash)', x, y - 26, 28, pp.c.mute); pp.graph(x, y, w, h, { runs: [s.map((a) => [Math.min(1, a[0] / km), Math.min(hi, a[1]) / hi])], levels: [{ at: M.ASH_FULL / hi, text: M.ASH_FULL + ' ' + sense('g'), c: pp.c.bad }, { at: 0, text: '0 ' + sense('g') }], foot: [[0, '0'], [1, X.dist(km)]] }); } } : {}),
            () => [['Now', af ? Math.round(af.now) + ' ' + sense('g') : '--'], ['About full, an estimate', M.ASH_FULL + ' ' + sense('g')]].concat(af && af.per1000 != null ? [['Each 1 000 ' + U.distU, '+' + (af.per1000 / U.dist(1)).toFixed(1) + ' ' + sense('g')]] : [], [[isNum(byCar) ? 'Filter life left, counted by the car' : 'Full of ash in', left != null ? say('About {0}', X.dist(left)) : tr('Not known yet')]]));
    };
    const values = !af ? [] : [{ key: 'ashnow', value: whole(af.now), unit: sense('g'), text: 'Ash', c: af.now >= M.ASH_FULL * 0.75 ? p.c.warn : null, run: life }].concat(left != null ? [Object.assign({ key: 'left', text: isNum(byCar) ? 'Life left, by the car' : 'Life left, about', run: life }, far(left))] : []);
    face.room(p, 'g');
    face.head(p);
    face.one(p, { big: dv.total ? { text: String(dv.short), unit: say('of {0}', dv.total), size: 270, c: dv.warn ? p.c.warn : p.c.ink } : { text: 'None yet', size: 170, lines: 2, c: p.c.mute }, w: 740, says: dv.total ? 'Drives this week under 10 min: too short for the filter to clean itself.' : 'Every drive with the head unit on counts.', values: values, about: drives });
    const w = 908, items = [face.heading(p, 'What keeps the ' + X.fname() + ' healthy')];
    M.care({ drives: q.drives, regens: q.regens, ash: q.ash, starts: q.starts, now: q.at, withAsh: ash }).forEach((it) => {
        const ic = { ok: ['check', p.c.ok], watch: ['warn', p.c.warn], tip: ['info', p.c.ink] }[it.state] || ['help', p.c.mute];
        items.push(face.row(p, { key: 'care|' + it.key, icon: ic[0], c: ic[1], lines: p.lines(say('{0}: {1}', it.title, it.word), 30, w - 132, Object.assign({}, heavy, RAW), 3), sub: it.detail, run: it.key === 'ash' ? life : drives }, w));
    });
    face.list(p, 'care', items, { x: 920, w: w });
}
function history(p, f, face) {
    const q = f.v, mark = q.mark || 80, load = has(f, 'load'), days = M.loadDays(load ? q.loads : q.soots, q.at, 56), real = days.filter(isNum), top = load ? 100 : Math.max(20, Math.ceil(Math.max.apply(null, real.concat([0])) / 20) * 20), runs = [[]], n = (q.regens || []).length, gap = M.averageGap(q.regens), af = M.ashFuture(q.ash);
    days.forEach((x, i) => { if (isNum(x)) runs[runs.length - 1].push([i / (days.length - 1), x / top]); else if (runs[runs.length - 1].length) runs.push([]); });
    face.room(p, 'g');
    face.head(p);
    const levels = load ? [{ at: 1, text: '100 %' }, { at: mark / 100, text: 'Usual start', c: p.c.warn }, { at: 0, text: '0 %' }] : [{ at: 1, text: top + ' ' + sense('g') }, { at: 0, text: '0 ' + sense('g') }], x = 920, y = 190, h = p.h - y - 84, w = Math.min(800, 1836 - x - Math.max.apply(null, levels.map((l) => p.width(l.text, 26, { w: 600 }))));
    p.rise(face.t0 + 80, (dy) => {
        p.text(load ? 'The filter\'s load, each day\'s highest' : 'Soot in the filter, each day\'s highest', x, 158 + dy, 28, p.c.mute);
        p.graph(x, y + dy, w, h, { runs: runs.filter((r) => r.length), levels: levels, foot: [[0, '8 weeks ago'], [0.5, '4 weeks ago'], [1, 'now']] });
        if (!real.length) p.block(p.lines('The first day comes after your next drive.', 30, 560), x + 30, y + h / 2 - 20 + dy, 30, 1.3, p.c.ink);
        p.press(x - 20, 120, 928, p.h - 150, 'chart', ex(face, 'hist'), 30); p.ring('chart', x - 20, 120, 928, p.h - 140, 30);
    });
    const values = (gap ? [{ key: 'days', value: String(Math.round(gap.days)), unit: 'days', text: 'Average between two', run: ex(face, 'regenList') }] : []).concat(gap && gap.km != null ? [Object.assign({ key: 'gapkm', text: 'Distance between two', run: ex(face, 'regenList') }, far(gap.km, 10))] : []);
    face.one(p, { big: { text: String(n), size: 270 }, w: 740, says: [tr('Regenerations the app saw.'), af && af.per1000 ? say('Ash grows about {0} g each 1 000 {1}.', (af.per1000 / U.dist(1)).toFixed(1), U.distU) : ''].filter(Boolean).join(' '), values: values,
        about: ex(face, 'regenList', () => (q.regens || []).slice(0, 4).map((r) => [cap(M.ago(r.start, q.at)) + (r.cut ? ', ' + tr('cut short') : ''), r.unseen ? tr('With the app closed') : r.mins + ' min, ' + X.deg(r.peak)])) });
}

/* ---------- Cold start, Engine ---------- */
function cold(p, f, face) {
    const q = f.v, warm = q.warm || [], egt = has(f, 'egt'), cool = has(f, 'coolant'), lo = egt ? M.lightOff(warm.map((a) => [a[0], a[1]])) : null, cw = M.coldWeek(q.starts, q.at), end = warm.length ? warm[warm.length - 1][0] : 300, top = X.warmTop(warm.map((a) => a[1])), time = (s) => Math.floor(s / 60) + ':' + ('0' + Math.round(s % 60)).slice(-2);
    const run = (i) => warm.filter((a) => isNum(a[i])).map((a) => [a[0] / Math.max(1, end), Math.max(0, a[i]) / top]), offs = (q.lightOffs || []).slice().reverse().map((s) => s / 60);
    const ready = () => face.recent(info(face, 'ready'), () => (lo === null ? [] : [['Last one', time(lo) + ' min']].concat(isNum(q.warmOutside) ? [['Outside', X.deg(q.warmOutside)]] : [])), { name: 'Catalyst ready in, the last starts', list: offs, unit: 'min', d: 1, from: say('{0} starts ago', Math.max(1, offs.length - 1)), full: offs.length, least: 1 });
    face.room(p, 'g');
    face.head(p);
    const x = 920, y = 214, h = p.h - y - 84, levels = [{ at: 1, text: X.deg(top) }].concat(egt ? [{ at: M.LIGHT_OFF / top, text: X.deg(M.LIGHT_OFF) }] : [], [{ at: 0, text: X.deg(0) }]), w = Math.min(800, 1836 - x - Math.max.apply(null, levels.map((l) => p.width(l.text, 26, { w: 600 }))));
    p.rise(face.t0 + 80, (dy) => {
        p.text(q.warmWhen || 'Last cold start', x, 144 + dy, 30, p.c.ink, heavy);
        let lx = x;
        const key = (t, c) => { p.cv.circle(lx + 9, 176 + dy, 9, c); lx += 28 + p.text(t, lx + 28, 186 + dy, 27, p.c.mute) + 36; };
        if (egt) key('Exhaust after cat', p.c.ink);
        if (cool) key('Coolant', face.colour);
        p.graph(x, y + dy, w, h, { runs: egt && warm.length > 1 ? [run(1)] : [], levels: levels, foot: [[0, 'start'], [1, Math.round(end / 60) + ' min']] });
        if (cool && warm.length > 1) p.graph(x, y + dy, w, h, { runs: [run(2)], c: face.colour });
        p.press(x - 20, 112, 928, p.h - 140, 'chart', ex(face, 'warmup'), 30); p.ring('chart', x - 20, 112, 928, p.h - 130, 30);
    });
    const values = [{ key: 'starts', value: String(cw.count), text: 'Cold starts this week', run: ex(face, 'coldstarts') }, { key: 'short', value: String(cw.short), text: 'Under 5 min', c: cw.short ? p.c.warn : null, run: ex(face, 'coldstarts') }];
    if (!egt) { face.one(p, { big: { text: String(cw.count), size: 270 }, w: 740, says: 'Cold starts this week.', values: values.slice(1), about: ex(face, 'coldstarts') }); return; }
    face.one(p, { big: lo === null ? { text: 'Waiting', size: 190, c: p.c.mute } : { text: time(lo), unit: 'min', size: 250 }, w: 740, says: lo === null ? 'Waiting for a cold start.' : [tr('Until the catalyst worked.'), isNum(q.warmOutside) ? say('Outside it was {0}.', X.deg(q.warmOutside)) : ''].filter(Boolean).join(' '), values: values, about: ready });
}
function engine(p, f, face) {
    const v = f.v.v || {}, w = 908, rows = [], asked = (x, d, u) => (isNum(x) ? cap(X.asked(x, d, u)) : null), pc = (n) => Math.max(0, Math.min(100, n)), boost = has(f, 'boost') ? M.boostBar(v.boost, v.ambient) : null, want = M.boostBar(v.boostAsk, v.ambient);
    const inj = v.inj || [], cyl = Number((f.v.engine || {}).cylinders) || null, worst = M.injWorst(inj, cyl), sc = M.sinceScale(v.sinceKm, v.gapKm, v.sinceLongest), cut = M.interrupted(f.v.regens), values = [];
    if (has(f, 'rail')) values.push({ key: 'rail', value: whole(U.press(v.rail)), unit: U.pressU, text: 'Rail pressure', run: ex(face, 'rail', () => (isNum(v.railAsk) ? [['Asked', whole(U.press(v.railAsk)) + ' ' + U.pressU]] : [])) });
    if (has(f, 'egr')) values.push({ key: 'egr', value: isNum(v.egr) ? whole(pc(v.egr)) : '--', unit: '%', text: 'EGR', run: ex(face, 'egr', () => (isNum(v.egrAsk) ? [['Asked', whole(pc(v.egrAsk)) + ' %']] : [])) });
    if (has(f, 'airMass')) values.push({ key: 'air', value: whole(v.airMass), unit: sense('mg'), text: 'Air, each stroke', run: ex(face, 'airMass', () => (isNum(v.airAsk) ? [['Asked', whole(v.airAsk) + ' ' + sense('mg')]] : [])) });
    if (worst) {
        const big = Math.abs(worst.mg) > 1, order = M.FIRING[cyl] || null, list = inj.filter((q, i) => !(order && i >= order.length)), mg = (n) => (n > 0 ? '+' : '') + n.toFixed(1);
        rows.push(line(p, { key: 'inj', name: 'Injector corrections', sub: [say('The largest of {0}, cylinder {1}.', worst.n, worst.cyl), big ? tr('Worth a look at a warm idle.') : ''].filter(Boolean).join(' '), big: mg(worst.mg) + ' ' + sense('mg'), c: big ? p.c.warn : null, run: () => face.explain(Object.assign({}, info(face, 'injectors'), { chart: (pp, x, y, ww, h) => {
            // each injector in firing order from the middle line: up adds fuel, down takes it away; the whole height is 1 mg
            const cw = ww / list.length, mid = y + h / 2, half = h / 2 - 40;
            pp.text('Each cylinder, in firing order', x, y - 26, 28, pp.c.mute);
            pp.cv.fillRect(x, mid - 1, ww, 2, pp.c.line);
            list.forEach((q, i) => { const cx = x + (i + 0.5) * cw, hh = isNum(q) ? Math.max(4, Math.min(1, Math.abs(q)) * half) : 0; if (isNum(q)) { pp.cv.roundRect(cx - 32, q >= 0 ? mid - hh : mid, 64, hh, Math.min(12, hh / 2), Math.abs(q) > 1 ? pp.c.warn : pp.c.ink); pp.text(mg(q), cx, q >= 0 ? mid - hh - 14 : mid + hh + 34, 28, pp.c.ink, Object.assign({ align: 'center' }, heavy)); } pp.text(String(order ? order[i] : i + 1), cx, y + h + 34, 28, pp.c.mute, { align: 'center' }); });
        } })) }, w));
    }
    if (has(f, 'fuelSince')) rows.push(line(p, { key: 'fuel', name: 'Fuel used', sub: 'Since the last regeneration', big: isNum(v.fuelSince) ? U.vol(v.fuelSince).toFixed(1) + ' ' + U.volU : '--', run: ex(face, 'fuelSince') }, w));
    if (sc) rows.push(line(p, { key: 'since', name: 'Since the last regeneration', big: X.dist(sc.km), sub: [sc.avg ? say('The car\'s average {0}.', X.dist(sc.avg, 10)) : tr('Counted by the car.'), cut ? say('Cut short: {0} of the last {1}.', cut.cut, cut.of) : ''].filter(Boolean).join(' '), c: sc.avg && sc.km >= sc.avg ? p.c.warn : null,
        run: ex(face, 'sinceBar', () => (sc.avg ? [['The car\'s average', X.dist(sc.avg, 10)]] : []).concat(sc.longest ? [['The longest the app saw', X.dist(sc.longest)]] : [])) }, w));
    face.room(p, rows.length ? 'g' : 't');
    face.head(p);
    if (!rows.length) face.thing(p, 'exhaust', 1270, 556, 430);
    const first = isNum(boost) || !values.length || values[0].value === '--' ? null : values.shift();
    face.one(p, { big: isNum(boost) ? { text: U.press(boost).toFixed(U.pressD), unit: U.pressU, size: 250 } : first ? { text: first.value, unit: first.unit, size: 230 } : { text: 'Waiting', size: 190, c: p.c.mute }, w: 760,
        says: isNum(boost) ? [tr('Boost over the outside air.'), asked(U.press(want), U.pressD, U.pressU) ? asked(U.press(want), U.pressD, U.pressU) + '.' : ''].join(' ').trim() : first ? tr(first.text) + '.' : 'The engine unit has not answered yet.', values: values, about: first ? first.run : ex(face, 'boost', () => (isNum(want) ? [['Asked', U.press(want).toFixed(U.pressD) + ' ' + U.pressU]] : [])) });
    if (rows.length) face.list(p, 'engine', rows, { x: 920, w: w, top: Math.max(112, 112 + (p.h - 150 - rows.length * 130) / 2) });
}

/* ---------- Sound ---------- */
function sound(p, f, face) {
    const q = f.v, now = has(f, 'flap') ? VIEW.flapShown(q) : 'OEM', lv = M.sound(q.setup, now, val(f, 'load') !== null && val(f, 'load') < 25, q.engine), last = lv[lv.length - 1], x = 900, w = 950;
    // the pipes alive, with the sound over each part, on the page that explains it
    const about = () => face.explain(Object.assign({}, info(face, 'sound'), { chart: (pp, cx, y, cw, h) => {
        const parts = pipes(pp, face.f, cx - 20, cx + cw + 110, y + h * 0.62);
        if (Array.isArray(parts)) parts.forEach((a) => { const l = M.levelAt(lv, a.key); ART.wave(pp.cv, a.x, y + 60, 62, isNum(l) ? l : 0, face.f.still ? 0 : face.f.t); });
    } }));
    face.room(p, 'g');
    face.head(p);
    face.one(p, { big: { text: String(Math.round(last.level * 100)), unit: '%', size: 270 }, w: 720, says: [tr('Of the engine\'s sound is left at the tail pipe.'), has(f, 'flap') ? say('Flap: {0}.', WORD[now]) : ''].filter(Boolean).join(' '), about: about, foot: 1 });
    p.rise(face.t0 + 80, (dy) => {
        bars(p, x, 176 + dy, w, p.h - 176 - 250, lv.map((a) => ({ at: p.m.to('lv|' + a.key, a.level, 400), top: Math.round(a.level * 100) + ' %', foot: a.name.replace(/ and flap$|, flap removed$/, '') })), face.t0);
        p.press(x, 116, w, p.h - 240, 'parts', about, 30); p.ring('parts', x, 116, w, p.h - 240, 30);
    });
    const end = p.pills(900, p.h - 104, [{ key: 'better', text: 'Better sound', run: () => f.act.tab(BETTER) }]), note = p.lines('An illustration of each part, not a measurement.', 26, 1848 - end - 8);
    p.block(note, end + 8, p.h - 64 - note.length * 16, 26, 32 / 26, p.c.mute);
}
function better(p, f, face) {
    const q = f.v, v = q.v || {}, s = q.setup || {}, tp = M.tips({ engine: q.engine, hasFlap: has(f, 'flap') && s.flaps !== 'removed', hasOpf: has(f, 'load') && s.opf !== 'none', flap: has(f, 'flap') ? VIEW.flapShown(q) : null, egt: val(f, 'egt'), deg: X.deg, load: val(f, 'load'), rpm: val(f, 'rpm'), mode: has(f, 'mode') ? v.mode : null });
    face.room(p, 'g');
    face.head(p);
    face.one(p, { big: isNum(tp.score) ? { text: String(tp.score), unit: 'of 100', size: 270 } : { text: 'Waiting', size: 190, c: p.c.mute }, w: 740, says: say('The conditions for a full sound now: {0} of {1} ready.', tp.ready, tp.list.length), about: ex(face, 'score') });
    face.list(p, 'tips', [face.heading(p, 'Better sound, no changes to the car')].concat(tp.list.map((t) => {
        const ic = t.ok === true ? ['check', p.c.ok] : t.ok === false ? ['warn', p.c.warn] : ['help', p.c.mute];
        return face.row(p, { key: 'tip|' + t.key, icon: ic[0], c: ic[1], text: t.title, sub: t.text.replace('OPEN on Home', 'Open on the first page') + '.', run: ex(face, 'tips') }, 908);
    })), { x: 920, w: 908 });
}

/* ---------- Setup and what stands behind More ---------- */
function setup(p, f, face) {
    const fd = f.v.setupFound || {}, s = Object.assign({}, M.SETUP_DEFAULT, f.v.setup || {});
    face.room(p, 'g');
    face.head(p);
    const items = [face.words(p, 'why', 'The drawing, Sound and the tips follow what you set here. The app only records it; it never advises removing a part.', 1736, { size: 27, c: p.c.mute })];
    M.SETUP.forEach((q) => {
        const auto = q.key === 'opf' ? fd.opf : q.key === 'cat' ? fd.cat : q.key === 'flaps' ? fd.flaps != null : false;
        items.push(face.setting(p, { key: q.key, label: q.name, type: 'choice', options: q.choices.map((c) => [c[0], X.SETUP_SHORT[c[0]] || c[1]]), hint: !auto ? null : q.key === 'flaps' ? say('Engine unit: {0} answered', fd.flaps) : q.key === 'opf' ? 'The engine unit reports soot' : 'The engine unit reports it' }, s, f.act.setup));
    });
    items.push(face.row(p, { key: 'about', icon: 'info', text: 'What the car finds by itself', end: { icon: 'right' }, run: ex(face, 'setup') }));
    face.list(p, 'setup', items);
}
const MORE = {};
MORE[PATH] = { text: 'Exhaust path', icon: 'branch', sub: (f) => { const c = val(f, 'egt') === null ? val(f, 'catT1') : val(f, 'egt'); return c === null ? 'From the engine to the tail pipe' : say('From the engine to the tail pipe, {0} now', X.deg(c)); } };
MORE[CARE] = { text: 'Filter care', icon: 'check', sub: (f) => { const d = M.drives(f.v.drives, f.v.at); return d.total ? say('{0} of {1} drives this week were under 10 min', d.short, d.total) : 'What keeps the filter healthy'; } };
MORE[COLD] = { text: 'Cold start', icon: 'snow', sub: (f) => say('{0} cold starts this week', M.coldWeek(f.v.starts, f.v.at).count) };
MORE[ENGINE] = { text: 'Engine', icon: 'bolt', sub: () => 'Rail pressure, boost, EGR and the injectors' };
MORE[SOUND] = { text: 'Sound', icon: 'wind', sub: () => 'How the sound is made, and what damps it' };
MORE[SETUP] = { text: 'Setup', icon: 'cog', sub: () => 'What your exhaust has' };
const more = (rest) => (p, f, face) => {
    face.room(p, 'g');
    face.head(p);
    face.list(p, 'more', rest.map((i) => face.row(p, { key: 'more|' + i, text: MORE[i].text, icon: MORE[i].icon, sub: MORE[i].sub(f), end: { icon: 'right' }, run: () => f.act.tab(i) })));
};
/** What only our own dialog in the other look says (arming the flap control). */
function asked(p, f, face) {
    const d = f.st.dialog.d;
    face.message(p, { name: d.label, title: d.title, text: d.text, more: d.note ? [[d.note, p.c.mute]] : [], buttons: (d.buttons || []).slice().reverse().map((b, i) => ({ key: 'do' + i, text: b.label, quiet: i > 0, run: b.run })) });
}

/* ---------- the pages ---------- */
const DRAW = {};
DRAW[PATH] = exhaust(false); DRAW[RULES] = rules; DRAW[LOG] = log; DRAW[FILTER] = filter; DRAW[CARE] = care; DRAW[COLD] = cold; DRAW[SOUND] = sound; DRAW[BETTER] = better; DRAW[HISTORY] = history; DRAW[SETUP] = setup; DRAW[ENGINE] = engine;
/** The pages one level down, and where the arrow leads from them. */
const UNDER = {}; UNDER[LOG] = RULES; UNDER[CARE] = FILTER; UNDER[HISTORY] = FILTER; UNDER[BETTER] = SOUND;
/** The words of this car's head row: at most five, what does not fit stands behind More. Returns { words: [{ tab, text }], rest: [tab] }. */
function wordsOf(f) {
    const q = f.v, pages = M.pagesFor(q.caps, q.engine), on = (i) => pages.indexOf(i) >= 0;
    if (q.engine && q.engine.engine === false) return { words: [{ tab: HOME, text: 'Exhaust' }], rest: [] };
    const all = [{ tab: HOME, text: has(f, 'flap') ? 'Flap' : 'Now' }].concat([[RULES, 'Rules'], [FILTER, 'Filter'], [SOUND, 'Sound'], [ENGINE, 'Engine'], [PATH, 'Exhaust path'], [COLD, 'Cold start'], [CARE, 'Filter care'], [SETUP, 'Setup']]
        .filter((w) => on(w[0]) && !(w[0] === CARE && on(FILTER))).map((w) => ({ tab: w[0], text: w[1] })));
    return all.length <= 5 ? { words: all, rest: [] } : { words: all.slice(0, 4), rest: all.slice(4).map((w) => w.tab) };
}
module.exports = (o) => {
    let open = false, was = null;                                // the list behind More is open
    const at = (f) => { const pages = M.pagesFor(f.v.caps, f.v.engine); return pages.indexOf(f.st.tab) >= 0 ? f.st.tab : HOME; };
    const face = new S.Face(Object.assign({ title: 'EXHAUST', name: 'Exhaust', hue: '#FF5A1F', car: true, rows: (f) => VIEW.appRowsFor(f.v).concat([S.PANEL_ROW]),
        words: { AUTO: 'Auto', OPEN: 'Open', CLOSED: 'Closed', CLOSE: 'Close' },
        topics: () => VIEW.helpTopics().filter((t) => t !== UI.REPORT_TOPIC && t !== UI.DATA_TOPIC).map((t) => toned(face, t)),
        pages: (f) => {
            U = X.setFor(f.v, f.st.settings);
            const tab = at(f), w = wordsOf(f), root = UNDER[tab] !== undefined && w.words.some((q) => q.tab === UNDER[tab]) ? UNDER[tab] : tab;
            if (tab !== was) { was = tab; open = false; }
            if (f.st.edit) return [{ text: '', on: true, draw: editor }];
            if (f.st.dialog && f.st.dialog.open) return [{ text: '', on: true, draw: asked }];
            const draw = tab === HOME ? (f.v.engine && f.v.engine.engine === false ? none : has(f, 'flap') ? flap : exhaust(true)) : DRAW[tab];
            const list = w.words.map((q) => ({ text: q.text, draw: draw, on: !open && q.tab === root, run: () => { open = false; f.act.tab(q.tab); } }));
            if (w.rest.length) { const inRest = w.rest.indexOf(root) >= 0; list.push({ text: 'More', draw: open ? more(w.rest) : draw, on: open || inRest, run: () => { open = true; } }); }
            return list;
        },
        where: (f) => [f.st.edit ? 'edit' + f.st.edit.id : '', !!(f.st.dialog && f.st.dialog.open), open].join('|'),
        up: (f) => {
            const tab = at(f), w = wordsOf(f);
            if (f.st.edit || (f.st.dialog && f.st.dialog.open)) f.act.closeDialog();
            else if (UNDER[tab] !== undefined && w.words.some((q) => q.tab === UNDER[tab])) f.act.tab(UNDER[tab]);
            else if (!open && w.rest.indexOf(tab) >= 0) open = true;
            else return false;
            return true;
        },
        // what the held wheel key did to the flap, and the diesel filter's message: over whatever page is open, a tap puts them away
        over: (p, f) => {
            const s = f.v.sign, n = f.st.page === 'main' && !f.st.edit ? f.v.notice : null;
            if (s) face.sheet(p, { key: 'sign', mid: true, title: s.title, text: cap(s.sub), run: f.act.signOff, dot: s.bad ? p.c.warn : p.c.ok });
            else if (n) face.sheet(p, { key: 'notice', title: n.title, text: X.noticeText(n), run: f.act.noticeOff, dot: p.c.warn });
        },
    }, o));
    return face;
};
