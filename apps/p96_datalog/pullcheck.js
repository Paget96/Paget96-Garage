// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * pullcheck.js - one word after every hard pull and one before it (T780, I501).
 *
 *   judge(pull, { petrol })  -> { at, end, seconds, state: 'ok' | 'watch' | 'stop' | null, judged, missing: [label], rows: [row] } worst first
 *   ready({ ... })           -> { word: 'READY' | 'WAIT' | null, why, rows: [row] }
 *   row = { key, label, value, kind ('deg' | 'num' | 'pct' | 'lambda' | 'press' | 'temp' | 'dtemp' | 'mbar' | 'text'),
 *           state: 'ok' | 'watch' | 'stop' (a pull) or 'ok' | 'note' | 'wait' (ready), words }
 *
 * A pull is a hard stretch of bottleneck.js (full throttle for 3 s or more) and is judged by its limits (THRESH, with the
 * engine and gearbox heat from lib/engine.js TEMPS), so this and the Bottleneck page never say two things. Bottleneck asks
 * what costs power over many pulls; this asks whether the last one was healthy. STOP is only for what can harm the engine
 * or the gearbox: knock, misfires, a falling rail, a lean mixture, too much boost, heat. Boost short of its target, hot
 * charge air and the filter's pressure cost power, so they are WATCH at most. The limits are ours, plain starting points,
 * not a tuner's numbers and not checked on a car yet.
 *
 * No verdict (state null) when the car gave nothing to judge, and no OK while a value that shows harm never came in that
 * pull (NEED: knock, lambda and rail pressure, a diesel only the rail): missing names them. What did come can still be a
 * WATCH or a STOP. A value the car did not send leaves its row out.
 * Pure logic, no timers. Node 8.
 */
const { THRESH } = require('./bottleneck');
const isNum = (x) => typeof x === 'number' && isFinite(x);

const OVER = [0.15, 0.25];       // bar over the boost target, the second highest reading of the pull
const MIS = [1, 3];              // misfires in one pull
const HOLD_MS = 20000;           // the word stays in the header this long after a pull
const LAST_MS = 24 * 3600 * 1000;    // a STOP holds the next pull back this long, or until a pull that is not one
const AIR = [15, 25];            // °C charge air over outside before a pull: note, wait
const TYRE = [0.95, 0.9];        // the lowest tyre against the car's own target: note, wait
const ENGINE_ON = 400;           // rpm

const railDrop = (p) => (isNum(p.rail0) && isNum(p.railLast) && p.rail0 > 0 && (p.rpmHi || 0) - (p.railRpm0 || 0) > 800 ? Math.max(0, 100 * (p.rail0 - p.railLast) / p.rail0) : null);
/* what a pull is judged on: the value, its kind, [watch, stop], can it be a STOP, does it count (a second reading) */
const PULL = [
    { key: 'knock', label: 'Knock, ignition pulled back', kind: 'deg', lim: THRESH.knock, stop: true, value: (p) => p.knock, hit: (p) => p.knockN >= 2 },
    { key: 'spark', label: 'Misfires', kind: 'num', lim: MIS, stop: true, value: (p) => (isNum(p.mis0) && isNum(p.mis1) ? p.mis1 - p.mis0 : null) },
    { key: 'rail', label: 'Fuel rail, pressure lost', kind: 'pct', lim: THRESH.railDrop.map((x) => 100 * x), stop: true, value: railDrop },
    { key: 'lean', label: 'Lambda at full load', kind: 'lambda', lim: THRESH.lean, stop: true, petrol: true, value: (p) => p.lam2 },
    { key: 'over', label: 'Boost over its target', kind: 'press', lim: OVER, stop: true, value: (p) => (isNum(p.over2) ? Math.max(0, p.over2) : null) },
    { key: 'egt', label: 'Exhaust gas', kind: 'temp', lim: THRESH.egt, stop: true, value: (p) => p.egt },
    { key: 'coolant', label: 'Coolant', kind: 'temp', lim: THRESH.coolant, stop: true, value: (p) => p.coolant },
    { key: 'oil', label: 'Engine oil', kind: 'temp', lim: THRESH.oil, stop: true, value: (p) => p.oil },
    { key: 'gearbox', label: 'Gearbox oil', kind: 'temp', lim: THRESH.gearbox, stop: true, value: (p) => p.gearbox },
    { key: 'short', label: 'Boost short of its target', kind: 'press', lim: [THRESH.boostShort, Infinity], value: (p) => (p.post ? p.shortMax : null), hit: (p) => p.short >= 2 },
    { key: 'charge', label: 'Charge air over outside', kind: 'dtemp', lim: THRESH.charge, value: (p) => p.chargeOver },
    { key: 'dp', label: 'Filter back pressure', kind: 'mbar', lim: THRESH.dp, value: (p) => p.dp },
];
/* What must have come at least once in the pull before it can be called OK. */
const NEED = [
    { label: 'knock', petrol: true, came: (p) => isNum(p.knock) },
    { label: 'lambda', petrol: true, came: (p) => isNum(p.lam1) || isNum(p.lam2) || isNum(p.lambdaMax) },
    { label: 'rail pressure', came: (p) => isNum(p.rail0) },
];
const RANK = { stop: 0, watch: 1, ok: 2 };

function judge(p, o) {
    if (!p) return null;
    const petrol = !(o && o.petrol === false), rows = [];
    PULL.forEach((d) => {
        if (d.petrol && !petrol) return;
        const v = d.value(p);
        if (!isNum(v)) return;
        const counts = !d.hit || d.hit(p);
        const state = !counts || v < d.lim[0] ? 'ok' : d.stop && v >= d.lim[1] ? 'stop' : 'watch';
        // how near its limit, so the worst of one colour comes first
        rows.push({ key: d.key, label: d.label, value: v, kind: d.kind, state: state, near: v / d.lim[0] });
    });
    rows.sort((a, b) => RANK[a.state] - RANK[b.state] || b.near - a.near);
    const missing = NEED.filter((n) => (petrol || !n.petrol) && !n.came(p)).map((n) => n.label);
    const state = !rows.length || (rows[0].state === 'ok' && missing.length) ? null : rows[0].state;
    return { at: p.at, end: p.end, seconds: (p.end - p.at) / 1000, state: state, judged: rows.length, missing: missing, rows: rows };
}

/**
 * Is the car ready for a hard pull? o: { v (the values now), warm (Model.warmup()), last (judge() of the newest pull or
 * null), now }. The first row that waits is the reason. No engine temperature at all: no READY, a pull on cold oil is what
 * this is there to stop. A value the car does not send leaves its row out.
 */
function ready(o) {
    const v = o.v || {}, w = o.warm || {}, parts = w.parts || {}, rows = [];
    const add = (key, label, value, kind, state, words) => rows.push({ key: key, label: label, value: value, kind: kind, state: state, words: words || '' });
    if (isNum(v.rpm) && v.rpm < ENGINE_ON) add('engine', 'Engine', null, 'text', 'wait', 'not running');
    [['oil', 'Engine oil'], ['coolant', 'Coolant'], ['gearbox', 'Gearbox oil']].forEach((q) => {
        const c = v[q[0]], part = parts[q[0]];
        if (!isNum(c) || !part) return;
        const hot = c >= THRESH[q[0]][0];
        add(q[0], q[1], c, 'temp', hot || !part.warm ? 'wait' : 'ok', hot ? 'too hot, let it cool' : part.warm ? 'warm' : 'still cold');
    });
    if (isNum(v.charge) && isNum(v.outside)) {
        const d = Math.max(0, v.charge - v.outside);
        add('charge', 'Charge air over outside', d, 'dtemp', d >= AIR[1] ? 'wait' : d >= AIR[0] ? 'note' : 'ok', d >= AIR[1] ? 'heat soaked, drive gently' : d >= AIR[0] ? 'a little warm' : 'cool');
    }
    const tp = (v.tyres && v.tyres.p) || {}, tt = (v.tyres && v.tyres.target) || {};
    const low = ['FL', 'FR', 'RL', 'RR'].filter((k) => isNum(tp[k]) && isNum(tt[k]) && tt[k] > 0).map((k) => ({ k: k, p: tp[k], f: tp[k] / tt[k] })).sort((a, b) => a.f - b.f)[0];
    if (low) add('tyre', 'Lowest tyre, ' + low.k, low.p, 'press', low.f < TYRE[1] ? 'wait' : low.f < TYRE[0] ? 'note' : 'ok', low.f < TYRE[1] ? 'too low, fill it first' : low.f < TYRE[0] ? 'a little low' : 'at its target');
    if (o.last && o.last.state && o.now - o.last.end < LAST_MS && o.now >= o.last.end) {
        const s = o.last.state;
        add('last', 'Last pull', null, 'text', s === 'stop' ? 'wait' : s === 'watch' ? 'note' : 'ok', s === 'stop' ? 'STOP: find out why first' : s === 'watch' ? 'WATCH, see the pull' : 'OK');
    }
    const wait = rows.filter((r) => r.state === 'wait')[0] || null;
    const known = isNum(v.oil) || isNum(v.coolant);
    return { word: wait ? 'WAIT' : known ? 'READY' : null, why: wait ? wait.label + ': ' + wait.words : known ? '' : 'No engine temperature from the car yet', rows: rows };
}

module.exports = { judge, ready, HOLD_MS, LAST_MS, OVER, MIS, AIR, TYRE };
