// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Road Conditions in the Salon look: one word about the road, its reason, and the three readings it comes from; the
 * temperature's and the steering's last 30 minutes each on a page of their own. What is said and when is pages.js' evaluate();
 * what every app has in common is lib/salonapp.js.
 */
const lib = (built, repo) => { try { return require(built); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require(repo); } };
const S = lib('./garage_salon', '../../lib/salonapp');
const M = require('./model');
const P = require('./pages');
const X = P.shared, INFO = P.INFO, isNum = M.isNum;
// the one word of this look for what the other one writes in capitals
const WORD = { 'ICE RISK': 'Ice', 'GETTING COLD': 'Colder', 'NO ICE WARNING': 'Clear', 'NO WARNING': 'Clear', WAITING: 'Waiting', GUSTY: 'Gusty', BREEZY: 'Breezy', STEADY: 'Calm', 'NOT KNOWN': 'Not known' };
// what these pages show where the other look had bars and bands
INFO.verdict.salon = { text: 'The most important of the readings in one word: "Ice" first, then "Gusty", then "Colder". "Clear" means only that neither the outside temperature nor your steering shows anything; it does not mean the road is safe.\n\n' +
    'Under it: the outside temperature, the side wind and your speed, each when the car sends it. Press one of them for what it means.' };
INFO.ice.salon = { text: 'At the ice line and below (3 °C unless you change it in Settings) the app says "Ice": water on bridges and in shade can freeze while the air is still above zero. At 0 °C and below the word turns red.\n\n' +
    'The graph shows the last 30 minutes against the ice line and freezing. Under the temperature: how much it changed in that time, or in as many minutes as there are.' };
INFO.iceChart.salon = { text: 'One reading every 30 seconds, the last 30 minutes. The amber line is the ice line, the red one 0 °C.\n\n' +
    'When the temperature is within 3 °C above the ice line and has fallen 1 °C or more over the readings kept, the app says "Colder". The trend needs 10 minutes of readings.' };
INFO.windChart.salon = { text: 'Each point is 10 seconds of straight driving above 80 km/h. Curves, town and slower driving are left out, so they show as gaps.\n\n' +
    'The grey line is breezy, the amber line gusty. Under the word: the strongest of the last 2 minutes, how many minutes were gusty, and the strongest of the 30 minutes.' };
const FOOT = [[0, '30 min ago'], [0.5, '15 min ago'], [1, 'now']];
let U = X.units({});
const word = (w) => S.sense(WORD[w]);
const sign = (n, d) => (n > 0 ? '+' : '') + n.toFixed(d);

/** One sentence for the driver; why at length is on the page behind the word. */
const iceSays = (e) => ({ bad: 'Wet patches can freeze. Bridges and shade first.', warm: 'Bridges and shaded stretches can be icy.', info: 'Falling toward the ice line.', ok: 'Above the ice line.' }[e.ic.color] || 'Waiting for the outside temperature.');
const windSays = (e) => ({ gusty: 'Side gusts. Hold the wheel firmly.', breezy: 'Perhaps a little side wind.', calm: 'No side gusts noticed.' }[e.wd.state] || 'Needs straight driving above ' + X.fast() + '.');
function nowSays(e) {
    if (e.ov.word === 'GUSTY') return windSays(e);
    return e.ov.word !== 'NO WARNING' ? iceSays(e) : e.wd.state === 'unknown' ? 'Above the ice line. Side wind is not known yet.' : 'Above the ice line, no side gusts.';
}
/** What a word is worth: red and amber only where something is wrong. */
const inkOf = (p, color) => (color === 'bad' ? p.c.bad : color === 'warm' ? p.c.warn : p.c.ink);
const outside = (v, e, p, run) => ({ key: 'outside', value: v.has('outside') ? U.temp(v.outside).toFixed(1) : '--', unit: U.tempU, text: 'Outside', c: inkOf(p, e.ic.color), run: run });
const wind = (e, p, run) => ({ key: 'wind', value: word(X.WIND[e.wd.state][0]), text: 'Side wind', c: inkOf(p, X.WIND[e.wd.state][1]), run: run });
const line = (e) => ({ key: 'line', value: String(Math.round(U.temp(e.at))), unit: U.tempU, text: 'Ice line' });

/** The runs of a chart as the page's lines: 0 to 1 across the 30 minutes, 0 to 1 from lo to hi. */
const plain = (runs, lo, hi) => runs.map((r) => r.map((n, i) => (n === null ? null : [i / (r.length - 1), (Math.max(lo, Math.min(hi, n)) - lo) / (hi - lo)])).filter(Boolean));
/** The graph with its name, and what it is where nothing is recorded yet. */
function graph(p, face, name, o, empty) {
    const x = 900, y = 176, h = p.h - y - 92, w = Math.min(800, 1834 - x - Math.max.apply(null, o.levels.map((q) => p.width(q.text, 26))));
    p.rise(face.t0 + 80, (dy) => {
        p.text(name, x, 150 + dy, 28, p.c.mute);
        p.graph(x, y + dy, w, h, o);
        if (!o.runs.length) p.block(p.lines(empty, 30, 560, null), x + 30, y + 24 + dy, 30, 1.3, p.c.ink);
    });
}

function now(p, f, face) {
    const v = f.v, e = f.e, c = e.ov.color, values = (v.has('outside') ? [outside(v, e, p, () => face.explain(INFO.outside))] : []).concat([wind(e, p, () => face.explain(INFO.wind, null, () => f.e.wd.why))]);
    face.room(p, 't');
    face.thing(p, 'road', 1235, 566, 440);
    if (v.has('speed')) values.push({ key: 'speed', value: String(Math.round(U.speed(v.speed))), unit: U.speedU, text: 'Speed' });
    face.head(p);
    face.one(p, { big: { text: word(e.ov.word), size: 280, c: c === 'bad' ? p.c.bad : c === 'dim' ? p.c.mute : p.c.ink }, says: nowSays(e), values: values,
        about: () => face.explain(INFO.verdict, () => [['Ice', { bad: 'Likely', warm: 'Possible', info: 'Getting closer', ok: 'No warning' }[e.ic.color] || 'Not known'], ['Side wind', word(X.WIND[e.wd.state][0])]].concat(v.has('night') ? [['Outside light', v.night ? 'Night' : 'Day']] : []), () => f.e.ov.why) });
}

function ice(p, f, face) {
    const v = f.v, e = f.e, has = v.has('outside'), cs = (v.temps || []).map((q) => q.c), tr = e.tr;
    const lo = U.temp(Math.min(-2, Math.floor((cs.length ? Math.min.apply(null, cs) : 0) - 2))), hi = U.temp(Math.max(e.at + 4, Math.ceil((cs.length ? Math.max.apply(null, cs) : 0) + 2))), at = (c) => (U.temp(c) - lo) / (hi - lo);
    const values = [Object.assign(line(e), { run: () => face.change(P.APP_ROWS[0]) })];
    if (tr) values.unshift({ key: 'trend', value: sign(U.dtemp(tr.d), 1), unit: U.tempU, text: 'Last ' + tr.min + ' min', run: () => face.explain(INFO.iceChart) });
    face.room(p, 'g');
    graph(p, face, 'Outside, the last 30 minutes', { runs: plain(M.runs(v.temps || [], f.st.now, M.TEMP_MS, (q) => U.temp(q.c)), lo, hi), foot: FOOT,
        levels: [{ at: at(e.at), text: e.at >= 1 ? 'Ice line' : 'Freezing', c: e.at >= 1 ? p.c.warn : p.c.bad }].concat(e.at >= 1 ? [{ at: at(0), text: 'Freezing', c: p.c.bad }] : []) }, 'Collecting: one reading every 30 s');
    face.head(p);
    face.one(p, { big: has ? { text: U.temp(v.outside).toFixed(1), unit: U.tempU, size: 250, c: inkOf(p, e.ic.color) } : { text: 'Waiting', size: 210, c: p.c.mute }, says: iceSays(e), w: 740, values: values, about: () => face.explain(INFO.ice, () => [['The last 30 minutes', X.trendText(f.e.tr)]], () => f.e.ic.why) });
}

function side(p, f, face) {
    const v = f.v, e = f.e, s = e.stats, steer = s.by === 'steer', l = M.limits(s.by), hi = steer ? Math.max(5, Math.ceil((s.worst || 0) + 1)) : Math.max(0.08, (s.worst || 0) * 1.2), values = [];
    if (isNum(e.wd.value)) values.push({ key: 'value', value: e.wd.value.toFixed(steer ? 1 : 3), unit: steer ? 'deg' : 'g', text: steer ? 'Corrections' : 'Sideways', run: () => face.explain(INFO.wind, null, () => f.e.wd.why) });
    if (s.fastMin) values.push({ key: 'gusts', value: isNum(s.gustyMin) ? s.gustyMin.toFixed(1) : '--', unit: 'min', text: 'Gusty', run: () => face.explain(INFO.windChart, () => [['Straight, ' + X.fast() + ' and more', isNum(s.fastMin) ? s.fastMin.toFixed(s.fastMin < 10 ? 1 : 0) + ' min' : '--']]) });
    if (isNum(s.worst)) values.push({ key: 'worst', value: s.worst.toFixed(steer ? 1 : 3), unit: steer ? 'deg' : 'g', text: 'Strongest' });
    face.room(p, 'g');
    graph(p, face, (steer ? 'Steering corrections' : 'Sideways movement') + ', the last 30 minutes', { runs: plain(M.runs(v.points || [], f.st.now, M.WIN, (q) => (q.straight ? M.valOf(q, s.by) : null)), 0, hi), foot: FOOT, thick: 5,
        levels: [{ at: l.b / hi, text: 'Breezy' }, { at: l.g / hi, text: 'Gusty', c: p.c.warn }] }, 'Only straight stretches above ' + X.fast() + ' count: none yet');
    face.head(p);
    face.one(p, { big: { text: word(X.WIND[e.wd.state][0]), size: 210, c: e.wd.state === 'unknown' ? p.c.mute : p.c.ink }, says: windSays(e), w: 740, values: values, about: () => face.explain(INFO.wind, null, () => f.e.wd.why) });
}

const PAGES = [{ text: 'Now', draw: now }, { text: 'Ice', draw: ice }, { text: 'Side wind', draw: side }];
module.exports = (o) => {
    const face = new S.Face(Object.assign({ title: P.TITLE, name: 'Road Conditions', hue: '#5FB4F5', rows: P.APP_ROWS.concat([S.PANEL_ROW]), topics: P.TOPICS, words: WORD, pages: (f) => {
        U = X.units(f.st.settings);
        f.e = P.evaluate(f.v, f.st.now, f.st.settings);
        return PAGES;
    } }, o));
    return face;
};
