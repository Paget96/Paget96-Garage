// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Diagnose (T5, the Diagnose app folded into Health): Health learns how this car usually behaves in each condition
 * (this gear, these revs, this coolant temperature) and keeps the moments something left its usual line, with what
 * moved first. Only what the car sends anyway; nothing is asked of a control unit and nothing is written to one. Every
 * number it judges by is learned from this car, so the first drives say "learning". An estimate, not a diagnosis.
 *
 *   const D = new Diag({ fs, dir, log, demo })
 *   D.sample(values)        10 a second: { t, rpm, speed, gLong, gLat, torque, boost, kW, oil, coolant, outside, soc12, steer, gear }
 *   D.freeze(t)             the last 30 s kept as an item of its own (a moment the driver noticed), or null: no drive yet
 *   D.testStart(o)/D.testStop()   a garage test: the response against the input, one value held steady; o = { x, y, hold, band }
 *   D.saveHealthy(t)        "this is the car when healthy", false while nothing is learned; drift() says how far each
 *                           check moved from it since, health() the same for the page
 *   D.findings()            [{ text, level }] in plain words, most important first
 *   D.view(now)             what the Diagnose page draws
 *   demoDiag(now)           the same, learned on a made-up drive (Demo data on), built once
 *
 * The learning (Analyser): per check and condition a straight line y = a + b x from running sums with forgetting (each
 * new sample weighs as one of the last ~600, about a minute of that condition at 10 a second), and how far y usually
 * sits from it. z = (y - the line at x) / max(that spread, minSpread). An anomaly is |z| of Z_ODD or more for HOLD_MS;
 * it ends once |z| is below Z_OK. An odd sample is not learned (a
 * fault must not become the new normal while it lasts); one in between counts one time in ten.
 *
 * Files: diagnose.json (the learned lines, the healthy baseline, the tests; at most every 5 min while learning) and
 * diagnose-caught.json (the anomalies with their 30 s, only when one is added), both with a .bak (keep.js).
 */
const path = require('path');
const Keep = require('./keep');

const Z_ODD = 4, Z_OK = 2.5, HOLD_MS = 400, LEARN_N = 60, FORGET = 600, REPEAT_N = 2;
const CAPTURE_BACK = 25000, CAPTURE_AFTER = 5000, CAUGHT_MAX = 20, TESTS_MAX = 10, SAVE_MS = 5 * 60000;
/* Freeze: how far back it keeps, how old the last value may be (the engine that just stopped is what a driver wants to
 * keep), and how many of the driver's own stay when Health's own finds fill the list. */
const FREEZE_BACK = 30000, FREEZE_OLD = 10 * 60000, FREEZE_KEEP = 8;
/* A line knows only the x it was learned on: further out than REACH of its spread there it is not judged, only learned. */
const REACH = 2.5;
const RULE = 3;                       // how a moment is judged; what an older rule kept is marked, see _load
const DRIFT_SPREADS = 2;              // a check this many of its spreads from the healthy line has moved away
const isNum = (v) => typeof v === 'number' && isFinite(v);

/* ---------- the analyser ---------- */

/** Ring of [t, v] for one channel. */
class Ring {
    constructor(ms) { this.ms = ms; this.a = []; }
    push(t, v) { this.a.push([t, v]); const lim = t - this.ms; let i = 0; while (i < this.a.length && this.a[i][0] < lim) i++; if (i) this.a.splice(0, i); }
    last() { return this.a.length ? this.a[this.a.length - 1][1] : null; }
    range(t0, t1) { return this.a.filter((p) => p[0] >= t0 && p[0] <= t1); }
}

/** y = a + b x (least squares), and the spread of what is left, with forgetting. */
class Line {
    constructor() { this.n = 0; this.mx = 0; this.my = 0; this.cxx = 0; this.cxy = 0; this.rv = 0; this.skip = 0; }
    b() { return this.cxx > 1e-9 ? this.cxy / this.cxx : 0; }
    at(x) { return this.my + this.b() * (x - this.mx); }
    learn(x, y) {
        const k = this.n < FORGET ? 1 / (this.n + 1) : 1 / FORGET;
        const r = this.n ? y - this.at(x) : 0;
        this.rv += (r * r - this.rv) * (this.n ? k : 1);
        const dx = x - this.mx, dy = y - this.my;
        this.mx += dx * k; this.my += dy * k;
        this.cxx += (dx * (x - this.mx) - this.cxx) * k; this.cxy += (dx * (y - this.my) - this.cxy) * k;
        this.n++;
    }
    sd() { return Math.sqrt(Math.max(0, this.rv)); }
    toJSON() { return [this.n, this.mx, this.my, this.cxx, this.cxy, this.rv]; }
    static from(a) { const l = new Line(); if (Array.isArray(a) && a.length === 6 && a.every(isNum)) [l.n, l.mx, l.my, l.cxx, l.cxy, l.rv] = a; return l; }
}

class Analyser {
    constructor(o) {
        this.channels = o.channels; this.checks = o.checks; this.window = o.window || 60000;
        this.rings = {}; this.channels.forEach((c) => { this.rings[c.id] = new Ring(this.window); });
        this.lines = {};               // check id -> bucket -> Line
        this.now = {};                 // check id -> { bucket, expected, actual, z, level, t }
        this.events = []; this.open = {}; this.fired = {}; this.zr = {};   // fired: check|bucket -> count
        this.t = 0; this.learnt = 0;   // learnt: samples learned since the last save
        this.ran = {}; this.next = {}; // check id -> since when its long condition holds (after), when it takes a sample again (every)
    }

    push(t, v) {
        this.t = t;
        this.channels.forEach((c) => { const x = v[c.id]; if (isNum(x)) this.rings[c.id].push(t, x); });
        this.checks.forEach((ck) => this._check(ck, t, v));
    }

    /** Nothing the check waits for moved by more than its limit over the last ms (calm: { ms, by: { channel: limit } }). */
    _calm(ck, t) {
        const c = ck.calm;
        return !c || Object.keys(c.by).every((id) => {
            const a = this.rings[id] ? this.rings[id].a : [];
            let lo = Infinity, hi = -Infinity, i = a.length - 1;
            for (; i >= 0 && a[i][0] >= t - c.ms; i--) { lo = Math.min(lo, a[i][1]); hi = Math.max(hi, a[i][1]); }
            return i >= 0 && hi - lo <= c.by[id];           // i < 0: not known for that long yet
        });
    }

    /** The condition a sample is judged in, or null: not now. */
    _where(ck, t, v) {
        if (!isNum(v[ck.x]) || !isNum(v[ck.y]) || (ck.when && !ck.when(v))) return null;
        const b = ck.bucket ? ck.bucket(v) : 'all';
        return b === null || b === undefined || !this._calm(ck, t) ? null : b;
    }

    _check(ck, t, v) {
        // a check that needs the engine warmed through counts from its start; a stop at a light is not a new start
        if (ck.after) {
            const g = this.ran[ck.id] || (this.ran[ck.id] = { from: null, at: 0 });
            if (ck.after.on(v)) { if (g.from === null || t - g.at > ck.after.gap || t < g.at) g.from = t; g.at = t; }
        }
        const ran = !ck.after || (this.ran[ck.id].from !== null && t - this.ran[ck.id].from >= ck.after.ms);
        const b = ran ? this._where(ck, t, v) : null, x = v[ck.x], y = v[ck.y];
        if (b === null) { this.now[ck.id] = { level: 'off', t }; delete this.open[ck.id]; return; }
        if (ck.every) {
            // a slow value (the oil) is taken every few seconds, else its memory is only the last minute
            const at = this.next[ck.id];
            if (at != null && t < at && at - t <= ck.every && this.now[ck.id] && this.now[ck.id].bucket === b) return;
            this.next[ck.id] = t + ck.every;
        }
        const key = ck.part ? b + '|' + ck.part(v) : b, need = ck.learn || LEARN_N;
        const L = ((this.lines[ck.id] = this.lines[ck.id] || {})[key] = this.lines[ck.id][key] || new Line());
        const expected = L.at(x), sd = Math.max(L.sd(), ck.minSpread || 0), z = sd > 0 ? (y - expected) / sd : 0;
        const learned = L.n >= need && Math.abs(x - L.mx) <= REACH * Math.sqrt(Math.max(0, L.cxx)) + (CH[ck.x] ? CH[ck.x].minSpread : 0);
        const st = this.now[ck.id] = { bucket: b, expected, actual: y, x, z: learned ? z : null, level: learned ? Math.abs(z) >= Z_ODD ? 'odd' : 'ok' : 'learning', t, n: Math.min(L.n, need), need, spread: sd };
        if (learned) { const zr = (this.zr[ck.id] = this.zr[ck.id] || []); zr.push([t, z]); while (zr.length && zr[0][0] < t - this.window) zr.shift(); }
        if (!learned || Math.abs(z) < Z_OK || (Math.abs(z) < Z_ODD && ++L.skip % 10 === 0)) { L.learn(x, y); this.learnt++; }
        if (!learned) return;
        const o = this.open[ck.id];
        if (Math.abs(z) >= Z_ODD) {
            if (!o) this.open[ck.id] = { since: t, peakZ: z, bucket: b, y, expected };
            else if (Math.abs(z) > Math.abs(o.peakZ)) { o.peakZ = z; o.y = y; o.expected = expected; }
            const oo = this.open[ck.id];
            if (!oo.ev && t - oo.since >= (ck.hold || HOLD_MS)) {
                const fk = ck.id + '|' + b, before = this.fired[fk] || 0;
                this.fired[fk] = before + 1;
                oo.ev = { id: (this.events.length ? this.events[this.events.length - 1].id : 0) + 1, check: ck.id, t0: oo.since, t1: t, peakZ: oo.peakZ, bucket: b, repeat: before >= REPEAT_N, times: before + 1 };
                this.events.push(oo.ev);
                if (this.events.length > 200) this.events.shift();
            }
            if (oo.ev) { oo.ev.t1 = t; oo.ev.peakZ = oo.peakZ; oo.ev.y = oo.y; oo.ev.expected = oo.expected; }
            st.level = oo.ev ? 'odd' : 'ok';
        } else if (o && Math.abs(z) < Z_OK) delete this.open[ck.id];
        else if (o && o.ev) st.level = 'odd';
    }

    state(id) { return this.now[id] || { level: 'off' }; }
    series(id, t0, t1) { return this.rings[id] ? this.rings[id].range(t0, t1) : []; }
    last(id) { return this.rings[id] ? this.rings[id].last() : null; }

    /**
     * What moved first before t, in time order: a check whose y went off its usual line (|z| of Z_OK or more and staying
     * there up to t), and a channel that moved over 4 of its spreads from where it sat 3 to 6 s before and stayed there.
     * Each: { kind, id, channel, at (ms, null = did not move) }. back: how far back a check may start (ms).
     */
    firstMovers(t, back) {
        back = back || 30000;
        const out = [];
        this.checks.forEach((ck) => {
            const zs = (this.zr[ck.id] || []).filter((p) => p[0] >= t - back && p[0] <= t);
            let at = null;
            for (let i = zs.length - 1; i >= 0; i--) { if (Math.abs(zs[i][1]) >= Z_OK) at = zs[i][0]; else break; }
            out.push({ kind: 'check', id: ck.id, channel: ck.y, at });
        });
        this.channels.forEach((c) => {
            const base = this.series(c.id, t - 6000, t - 3000).map((p) => p[1]), pts = this.series(c.id, t - 3000, t);
            if (base.length < 5 || !pts.length) { out.push({ kind: 'channel', id: c.id, channel: c.id, at: null }); return; }
            const m = base.reduce((a, b) => a + b, 0) / base.length;
            const sd = Math.sqrt(base.reduce((a, b) => a + (b - m) * (b - m), 0) / base.length), lim = 4 * Math.max(sd, c.minSpread || 0);
            let at = null;
            for (let i = pts.length - 1; i >= 0; i--) { if (Math.abs(pts[i][1] - m) > lim) at = pts[i][0]; else break; }
            out.push({ kind: 'channel', id: c.id, channel: c.id, at });
        });
        return out.sort((a, b) => (a.at === null) - (b.at === null) || (a.at || 0) - (b.at || 0) || (a.kind === 'check' ? -1 : 1));
    }

    /** Channels by how much they changed over the last ms, measured in their own spread over the window. */
    movers(now, ms) {
        ms = ms || 2000;
        return this.channels.map((c) => {
            const all = this.series(c.id, now - this.window, now), recent = all.filter((p) => p[0] >= now - ms);
            if (all.length < 10 || recent.length < 2) return { id: c.id, score: 0 };
            const vals = all.map((p) => p[1]), m = vals.reduce((a, b) => a + b, 0) / vals.length;
            const sd = Math.max(Math.sqrt(vals.reduce((a, b) => a + (b - m) * (b - m), 0) / vals.length), c.minSpread || 1e-6);
            const d = recent[recent.length - 1][1] - recent[0][1];
            return { id: c.id, score: Math.abs(d) / sd, delta: d };
        }).sort((a, b) => b.score - a.score);
    }

    /** The learned lines of every check and condition, for "this car when healthy". */
    healthy() {
        const out = {};
        Object.keys(this.lines).forEach((id) => {
            const bs = this.lines[id];
            out[id] = {};
            Object.keys(bs).forEach((b) => { if (bs[b].n >= LEARN_N) out[id][b] = { a: bs[b].at(0), b: bs[b].b(), sd: bs[b].sd(), n: bs[b].n, x: bs[b].mx }; });
        });
        return out;
    }

    /** Per check, how far its line moved from the healthy one at a typical x, in spreads of the healthy one (the mean over the conditions both know). */
    drift(healthy, typicalX) {
        const out = [];
        this.checks.forEach((ck) => {
            const h = healthy && healthy[ck.id], now = this.lines[ck.id];
            if (!h || !now) return;
            let sum = 0, n = 0;
            Object.keys(h).forEach((b) => {
                const L = now[b];
                if (!L || L.n < LEARN_N) return;
                const x = isNum(h[b].x) ? h[b].x : (typicalX && typicalX[ck.id]) || 1;
                const was = h[b].a + h[b].b * x, is = L.at(x), sd = Math.max(h[b].sd, ck.minSpread || 1e-6);
                sum += (is - was) / sd; n++;
            });
            if (n) out.push({ check: ck.id, spreads: sum / n, buckets: n });
        });
        return out;
    }

    snapshot() {
        const out = {};
        Object.keys(this.lines).forEach((id) => { out[id] = {}; Object.keys(this.lines[id]).forEach((b) => { out[id][b] = this.lines[id][b].toJSON(); }); });
        return { lines: out, fired: this.fired };
    }
    restore(s) {
        if (!s || !s.lines || typeof s.lines !== 'object') return;
        Object.keys(s.lines).forEach((id) => { const bs = s.lines[id] || {}; this.lines[id] = {}; Object.keys(bs).forEach((b) => { this.lines[id][b] = Line.from(bs[b]); }); });
        this.fired = s.fired && typeof s.fired === 'object' ? s.fired : {};
    }
}

/** Two saved tests compared: each averaged in bins of the input; a difference within the spread inside the bins is "same". */
function binTest(pts, lo, hi, bins) {
    const w = (hi - lo) / bins, out = [];
    for (let i = 0; i < bins; i++) out.push({ x: lo + (i + 0.5) * w, v: [] });
    pts.forEach((p) => { const i = Math.floor((p[0] - lo) / w); if (i >= 0 && i < bins) out[i].v.push(p[1]); });
    return out.map((b) => {
        if (b.v.length < 2) return { x: b.x, m: null, sd: null };
        const m = b.v.reduce((a, c) => a + c, 0) / b.v.length;
        return { x: b.x, m, sd: Math.sqrt(b.v.reduce((a, c) => a + (c - m) * (c - m), 0) / b.v.length), n: b.v.length };
    });
}
function compareTests(a, b, bins, higherIsBetter) {
    bins = bins || 8;
    const all = a.points.concat(b.points).map((p) => p[0]);
    if (!all.length) return { rows: [], verdict: 'no data' };
    const lo = Math.min.apply(null, all), hi = Math.max.apply(null, all) + 1e-9;
    const A = binTest(a.points, lo, hi, bins), B = binTest(b.points, lo, hi, bins);
    let better = 0, worse = 0, same = 0;
    const rows = A.map((r, i) => {
        const s = B[i];
        if (r.m === null || s.m === null) return { x: r.x, before: r.m, after: s.m, delta: null, verdict: 'no data' };
        const delta = s.m - r.m, spread = Math.max(r.sd, s.sd, 1e-9);
        const verdict = Math.abs(delta) <= spread ? 'same' : (delta > 0) === (higherIsBetter !== false) ? 'better' : 'worse';
        if (verdict === 'same') same++; else if (verdict === 'better') better++; else worse++;
        return { x: r.x, before: r.m, after: s.m, delta, spread, verdict };
    });
    const n = better + worse + same;
    const verdict = !n ? 'no data' : better > worse && better >= n / 3 ? 'better' : worse > better && worse >= n / 3 ? 'worse' : 'same';
    return { rows, verdict, better, worse, same };
}

/* ---------- what Health compares ---------- */

/* Channels: only what the car already sends to the head unit. role: command = what the driver or the engine asked
 * for, result = what came of it, state = the conditions around it. */
const CHANNELS = [
    { id: 'torque', name: 'Engine torque', unit: 'Nm', role: 'command', minSpread: 8 },
    { id: 'boost', name: 'Boost', unit: 'bar', role: 'command', minSpread: 0.03 },
    { id: 'steer', name: 'Steering wheel', unit: 'deg', role: 'command', minSpread: 3 },
    { id: 'gear', name: 'Gear', unit: '', role: 'command', minSpread: 0.5 },
    { id: 'gLong', name: 'Forward g', unit: 'g', role: 'result', minSpread: 0.03 },
    { id: 'speed', name: 'Speed', unit: 'km/h', role: 'result', minSpread: 1.5 },
    { id: 'rpm', name: 'Engine speed', unit: 'rpm', role: 'result', minSpread: 60 },
    { id: 'gLat', name: 'Sideways g', unit: 'g', role: 'result', minSpread: 0.03 },
    { id: 'kW', name: 'Power', unit: 'kW', role: 'result', minSpread: 4 },
    { id: 'oil', name: 'Engine oil', unit: '°C', role: 'state', minSpread: 1 },
    { id: 'coolant', name: 'Coolant', unit: '°C', role: 'state', minSpread: 1 },
    { id: 'soc12', name: '12 V charge', unit: '%', role: 'state', minSpread: 1 },
    { id: 'outside', name: 'Outside', unit: '°C', role: 'state', minSpread: 1 },
];
const CH = {}; CHANNELS.forEach((c) => { CH[c.id] = c; });

const band = (v, w) => String(Math.floor(v / w) * w);
/* What is compared with what: y should follow x in one condition (bucket). */
const CHECKS = [
    { id: 'pull', name: 'Torque against forward g', short: 'Pull', x: 'torque', y: 'gLong',
        bucket: (v) => (v.gear >= 1 ? 'gear ' + v.gear : null), when: (v) => v.speed > 20 && v.torque > 80, minSpread: 0.03, hold: 1000, calm: { ms: 1000, by: { gear: 0, torque: 60 } },
        low: 'The car pulled less than usual', high: 'The car pulled more than usual', off: 'pull not as usual',
        todo: 'Watch for wheelspin or a slipping gearbox, and mention it at the next service.',
        hint: 'The car pulls less or more than the torque the engine reports, in this gear: wheelspin, a slipping clutch or gearbox, or a torque figure that is off.' },
    { id: 'ratio', name: 'Engine speed against road speed', short: 'Ratio', x: 'speed', y: 'rpm',
        bucket: (v) => (v.gear >= 1 ? 'gear ' + v.gear : null), when: (v) => v.speed > 15, minSpread: 70, hold: 1000, calm: { ms: 1500, by: { gear: 0 } },
        low: 'The engine turned slower than usual at this speed', high: 'The engine turned faster than usual at this speed', off: 'engine speed not as usual',
        todo: 'Watch for a slipping gearbox or clutch, and mention it at the next service.',
        hint: 'The engine turns faster or slower than this gear usually gives at this speed: the converter or clutch slipping, or a shift caught half way.' },
    { id: 'boost', name: 'Torque against boost', short: 'Boost', x: 'torque', y: 'boost',
        bucket: (v) => (v.rpm > 1500 ? band(v.rpm, 1000) + ' rpm' : null), when: (v) => v.torque > 60, minSpread: 0.06, learn: 120,
        // the torque answers a pedal at once and the turbo a second or more later: judged only once the torque stood still.
        // Every 50 Nm its own line: under what the engine makes without the turbo the boost is flat, above it rises
        part: (v) => band(v.torque, 50), hold: 1000, calm: { ms: 1500, by: { torque: 60 } },
        low: 'Less boost than usual', high: 'More boost than usual', off: 'boost not as usual',
        todo: 'Have the boost hoses checked for a leak at the next service.',
        hint: 'The boost does not match the torque at these revs: a boost leak, a wastegate, a sensor, or a tune that runs it differently.' },
    { id: 'warm', name: 'Oil against coolant', short: 'Temps', x: 'coolant', y: 'oil',
        bucket: (v) => band(v.coolant, 10) + ' °C coolant', when: (v) => v.rpm > 500 && v.coolant >= 70, minSpread: 5,
        // the oil warms and cools for many minutes after the coolant: only on an engine that ran a while, over many minutes
        every: 5000, hold: 120000, after: { ms: 15 * 60000, gap: 5 * 60000, on: (v) => v.rpm > 500 },
        low: 'The oil was cooler than usual', high: 'The oil was warmer than usual', off: 'oil temperature not as usual',
        todo: 'Watch the oil temperature, and have the thermostat and the oil cooler checked if it goes on.',
        hint: 'The oil is warmer or cooler than it usually is at this coolant temperature: the thermostat, the oil cooler, or a hard drive just before.' },
    { id: 'steer', name: 'Steering against sideways g', short: 'Steering', x: 'turn', y: 'gLat',
        bucket: (v) => (v.speed > 30 ? band(v.speed, 30) + ' km/h' : null), when: (v) => Math.abs(v.steer) < 120, minSpread: 0.03, hold: 800, calm: { ms: 600, by: { steer: 25 } },
        low: 'The car turned less than usual for the steering', high: 'The car turned more than usual for the steering', off: 'turning not as usual',
        todo: 'Check the tyre pressures, and the wheel alignment if it goes on.',
        hint: 'The car turns more or less than the steering says at this speed: tyre grip or pressure, alignment, or a slippery road.' },
];
const CK = {}; CHECKS.forEach((c) => { CK[c.id] = c; });
/* Health's garage test: the boost against the engine speed, the engine oil held within 5 °C. */
const TEST = { x: 'rpm', y: 'boost', hold: 'oil', band: 5 };
/* What a garage test can compare (I489): what is changed, what answers it, and what must stay where it was (and how
 * near). MORE: the answers of which more is better; for the others a test only says higher or lower. */
const TEST_X = ['rpm', 'speed', 'torque', 'boost', 'steer', 'gear'];
const TEST_Y = ['boost', 'torque', 'kW', 'gLong', 'gLat', 'rpm', 'oil', 'coolant', 'soc12'];
const TEST_HOLD = { none: 0, oil: 5, coolant: 5, gear: 0.5, speed: 5, outside: 3 };
const MORE = ['boost', 'torque', 'kW', 'gLong'];
/** The test the driver chose, or Health's own where a choice is missing or not one of ours. */
function testOf(p) {
    const q = p && typeof p === 'object' ? p : {};
    const t = { x: TEST_X.indexOf(q.x) >= 0 ? q.x : TEST.x, y: TEST_Y.indexOf(q.y) >= 0 ? q.y : TEST.y,
        hold: typeof q.hold === 'string' && Object.prototype.hasOwnProperty.call(TEST_HOLD, q.hold) ? q.hold : TEST.hold };
    if (t.y === t.x) t.y = TEST_Y.filter((k) => k !== t.x)[0];
    if (t.hold === t.x || t.hold === t.y) t.hold = 'none';
    t.band = TEST_HOLD[t.hold];
    return t;
}
/** One choice changed; what no longer fits it (the same value twice) moves, the new choice stays. */
function pickTest(p, what, id) {
    const t = testOf(p), n = { x: t.x, y: t.y, hold: t.hold };
    if (what === 'x' || what === 'y' || what === 'hold') n[what] = id;
    if (what === 'y' && n.x === id) n.x = TEST_X.filter((k) => k !== id)[0];
    if (what === 'hold' && (n.x === id || n.y === id)) n.hold = t.hold;     // a value that is changed or answers cannot be held
    const r = testOf(n);
    return { x: r.x, y: r.y, hold: r.hold };
}
/** What a kept moment was, in words, without the condition: "Less boost than usual". */
function whatOf(c) { const ck = CK[c.check]; return ck ? (isTurned(c) ? c.peakZ >= 0 : c.peakZ < 0) ? ck.low : ck.high : c.name; }
/* In a left curve the g is under zero: more turn is then further under it. */
const isTurned = (c) => c.check === 'steer' && isNum(c.expected) && c.expected < 0;
/* A third time in the same condition is worth a look; once or twice is what a wet road, a hill or a quick pedal does. */
const SEEN_ENOUGH = 3;
const TYPICAL_X = { pull: 250, ratio: 80, boost: 250, warm: 85, steer: 1 };

class Diag {
    constructor(o) {
        o = o || {};
        this.date = o.date || ((t) => t);      // a sample's time as the date to show (kit/steady.js date)
        this.fs = o.fs; this.dir = o.dir; this.demo = !!o.demo; this.log = o.log || { info() {}, warn() {} };
        this.A = new Analyser({ channels: CHANNELS, checks: CHECKS, window: 60000 });
        this.pending = []; this.caught = [];
        this.test = null; this.tests = []; this.healthy = null; this.healthyAt = null; this.lastT = 0; this.savedAt = 0;
        if (!this.demo && this.fs && this.dir) this._load();
    }

    _file(n) { return path.join(this.dir, n); }
    _load() {
        const s = Keep.load(this.fs, this._file('diagnose.json'), Date.now()).data;
        if (s) {
            this.A.restore(s.analyser);
            this.healthy = s.healthy && typeof s.healthy === 'object' ? s.healthy : null;
            if (s.v !== RULE) {
                // rule 1 compared another thing in two of the lines, and its counts were mostly false; until rule 3 the
                // steering angle was read wrongly (F597), so what was learned of it is no line of this car
                (s.v === 2 ? ['steer'] : ['boost', 'warm', 'steer']).forEach((id) => { delete this.A.lines[id]; if (this.healthy) delete this.healthy[id]; });
                if (s.v === 2) Object.keys(this.A.fired).filter((k) => k.split('|')[0] === 'steer').forEach((k) => { delete this.A.fired[k]; });
                else this.A.fired = {};
            }
            this.healthyAt = isNum(s.healthyAt) ? s.healthyAt : null;
            this.tests = Array.isArray(s.tests) ? s.tests.filter((x) => x && Array.isArray(x.points)) : [];
        }
        const c = Keep.load(this.fs, this._file('diagnose-caught.json'), Date.now()).data;
        this.caught = c && Array.isArray(c.caught) ? c.caught.filter((x) => x && x.data && Array.isArray(x.movers)) : [];
        // kept by the older rule, which called turbo lag and a warming engine a find: shown as such, never counted
        if (c && c.v !== RULE) this.caught.forEach((x) => { if (x.check !== 'freeze' && (c.v !== 2 || x.check === 'steer')) { x.old = true; x.repeat = false; x.times = 1; } });
    }
    _write(n, o) {
        if (this.demo || !this.fs || !this.dir) return;
        try { Keep.write(this.fs, this._file(n), JSON.stringify(o)); } catch (e) { this.log.warn('diagnose: ' + n + ': ' + (e && e.message)); }
    }
    /** The learned lines, the healthy baseline and the tests. */
    save(now) {
        this._write('diagnose.json', { v: RULE, analyser: this.A.snapshot(), healthy: this.healthy, healthyAt: this.healthyAt, tests: this.tests });
        this.A.learnt = 0; this.savedAt = now || this.lastT;
    }
    _saveCaught() { this._write('diagnose-caught.json', { v: RULE, caught: this.caught }); }

    sample(v) {
        const t = v.t, s = Object.assign({}, v);
        if (isNum(v.steer) && isNum(v.speed)) s.turn = v.steer * v.speed * v.speed / 10000;   // what the steering asks for, at this speed
        const n0 = this.A.events.length, last = n0 ? this.A.events[n0 - 1] : null;
        this.A.push(t, s);
        // a new anomaly: its 30 s are taken 5 s after it began (what moved first needs the time before it)
        const evs = this.A.events, from = last ? evs.indexOf(last) + 1 : 0;
        for (let i = from; i < evs.length; i++) this.pending.push({ ev: evs[i], due: evs[i].t0 + CAPTURE_AFTER });
        this.pending = this.pending.filter((p) => { if (t < p.due) return true; this._capture(p.ev, t); return false; });
        if (this.test) this._testSample(s);
        this.lastT = t;
        // the lines: saved at most every 5 min, and only when something was learned
        if (!this.demo && this.A.learnt && t - this.savedAt >= SAVE_MS) this.save(t);
    }

    _capture(ev, now) {
        const t0 = ev.t0 - CAPTURE_BACK, t1 = Math.min(now, ev.t0 + CAPTURE_AFTER), data = {};
        CHANNELS.forEach((c) => { data[c.id] = this.A.series(c.id, t0, t1).filter((p, i) => i % 2 === 0).map((p) => [p[0] - ev.t0, Math.round(p[1] * 1000) / 1000]); });
        const movers = this.A.firstMovers(ev.t0 + 1000, CAPTURE_BACK).filter((m) => m.at !== null).map((m) => ({ kind: m.kind, id: m.id, at: m.at - ev.t0 }));
        const ck = CK[ev.check];
        const item = { id: ev.id, check: ev.check, name: ck.name, t: this.date(ev.t0), peakZ: ev.peakZ, y: ev.y, expected: ev.expected, bucket: ev.bucket, repeat: ev.repeat, times: ev.times, data, movers };
        this._keep(item);
        const first = movers.find((m) => m.kind === 'check');
        this.log.info('diagnose: ' + item.name + ' (' + item.bucket + ', ' + ev.peakZ.toFixed(1) + ' spreads)' + (first ? ', first off: ' + first.id : '') + (ev.repeat ? ', repeats' : ''));
        this._saveCaught();
        return item;
    }

    /** One more kept. The list full: the oldest Health found goes, the driver's own only past FREEZE_KEEP of them. */
    _keep(item) {
        const l = this.caught;
        l.push(item);
        while (l.length > CAUGHT_MAX) {
            const own = l.filter((c) => c.check === 'freeze').length > FREEZE_KEEP;
            l.splice(Math.max(0, l.findIndex((c) => (c.check === 'freeze') === own)), 1);
        }
    }

    /**
     * Freeze: the last 30 s as an item of its own (a moment the driver noticed, not one Health found), ending at the tap;
     * with the engine stopped since, at the last value it sent. Null when there is nothing to keep.
     */
    freeze(t) {
        const end = this.lastT, stopped = t - end > 3000, data = {};
        if (!end || t - end > FREEZE_OLD) return null;
        CHANNELS.forEach((c) => { data[c.id] = this.A.series(c.id, end - FREEZE_BACK, end).filter((p, i) => i % 2 === 0).map((p) => [p[0] - end, Math.round(p[1] * 1000) / 1000]); });
        if (!CHANNELS.some((c) => data[c.id].length > 1)) return null;
        const movers = this.A.firstMovers(end, FREEZE_BACK).filter((m) => m.at !== null).map((m) => ({ kind: m.kind, id: m.id, at: m.at - end }));
        const item = { id: 'F' + end, check: 'freeze', name: 'Freeze', t: this.date(end), from: -FREEZE_BACK, to: 0, peakZ: 0,
            bucket: stopped ? 'before the engine stopped' : 'the last 30 s', repeat: false, times: 1, data, movers };
        this.caught = this.caught.filter((c) => c.id !== item.id || c.t !== item.t);     // a second tap on the same 30 s
        this._keep(item);
        this.log.info('diagnose: Freeze (' + item.bucket + ')' + (movers.length ? ', first: ' + movers[0].id : ''));
        this._saveCaught();
        return item;
    }

    /* ---------- garage tests ---------- */
    testStart(o) {
        const hold = o.hold && o.hold !== 'none' ? { id: o.hold, start: this.A.last(o.hold), band: o.band, broke: null } : null;
        const n = this.tests.reduce((m, x) => Math.max(m, isNum(x.n) ? x.n : 0), this.tests.length) + 1;   // never a number twice, also after the oldest went
        this.test = { x: o.x, y: o.y, hold, points: [], t0: this.lastT, n, name: 'Test ' + n };
    }
    _testSample(v) {
        const T = this.test, x = v[T.x], y = v[T.y];
        if (isNum(x) && isNum(y) && T.points.length < 3000) T.points.push([Math.round(x * 100) / 100, Math.round(y * 1000) / 1000]);
        if (T.hold && isNum(T.hold.start) && isNum(v[T.hold.id]) && Math.abs(v[T.hold.id] - T.hold.start) > T.hold.band && !T.hold.broke) {
            T.hold.broke = { at: v.t - T.t0, value: v[T.hold.id] };
            this.log.info('diagnose: test hold broken: ' + T.hold.id + ' ' + v[T.hold.id]);
        }
    }
    /** The test ends; kept when it has 10 points or more (returned), else dropped (null). */
    testStop(now) {
        const T = this.test;
        this.test = null;
        if (!T || T.points.length < 10) return null;
        T.ms = this.lastT - T.t0; T.at = now || Date.now();
        this.tests.push(T);
        while (this.tests.length > TESTS_MAX) this.tests.shift();
        this.save(now);
        return T;
    }
    /** The last test and the one before it of the same input and response, compared. */
    lastTwo() {
        const l = this.tests;
        if (l.length < 2) return null;
        const b = l[l.length - 1], a = l.slice(0, -1).reverse().find((x) => x.x === b.x && x.y === b.y);
        return a ? { a, b, cmp: compareTests(a, b, 8, true), more: MORE.indexOf(b.y) >= 0 } : null;
    }

    /* ---------- healthy baseline and drift ---------- */
    /** False, and the one from before kept, while no condition is learned yet. */
    saveHealthy(now) {
        const h = this.A.healthy();
        if (!Object.keys(h).some((id) => Object.keys(h[id]).length)) return false;
        this.healthy = h; this.healthyAt = this.date(now); this.save(now);
        return true;
    }
    /** Against the healthy baseline: { at, same, moved: [{ check, spreads }], the furthest first }, or null without one. */
    health() {
        if (!this.healthy) return null;
        const d = this.drift(), moved = d.filter((x) => Math.abs(x.spreads) >= DRIFT_SPREADS);
        return { at: this.healthyAt, same: d.length - moved.length, moved: moved.sort((a, b) => Math.abs(b.spreads) - Math.abs(a.spreads)) };
    }
    drift() { return this.healthy ? this.A.drift(this.healthy, TYPICAL_X) : []; }

    /** What Health says, most important first. */
    findings() {
        const out = [], seen = {};
        this.caught.slice().reverse().forEach((c) => {
            const key = c.check + '|' + c.bucket;
            if (c.check === 'freeze' || c.old || !CK[c.check] || seen[key]) return;
            seen[key] = true;
            const n = this.caught.filter((x) => x.check === c.check && x.bucket === c.bucket && !x.old).length;
            out.push({ level: n >= SEEN_ENOUGH ? 'warm' : 'dim', check: c.check, bucket: c.bucket, what: whatOf(c),
                seen: n >= SEEN_ENOUGH ? n + ' times' : n === 2 ? 'twice' : 'once',
                text: n >= SEEN_ENOUGH ? CK[c.check].todo : 'Nothing to do: a wet road, a hill or a quick pedal can do this.' });
        });
        this.drift().filter((d) => Math.abs(d.spreads) >= DRIFT_SPREADS).forEach((d) => {
            out.push({ level: 'warm', check: d.check, text: CK[d.check].name + ' slowly moved away from when you saved it as healthy. ' + CK[d.check].todo });
        });
        const lt = this.lastTwo();
        if (lt && CH[lt.b.x] && CH[lt.b.y]) {
            const v = lt.cmp.verdict, broke = lt.b.hold && lt.b.hold.broke;
            out.push({ level: (v === 'worse' && lt.more) || broke ? 'warm' : 'ok', text: lt.b.name + ' against ' + lt.a.name + ' (' + CH[lt.b.y].name.toLowerCase() + ' by ' + CH[lt.b.x].name.toLowerCase() + '): '
                + (lt.more ? v : v === 'better' ? 'higher' : v === 'worse' ? 'lower' : v) + '.' });
            if (broke && CH[lt.b.hold.id]) out.push({ level: 'warm', text: lt.b.name + ': ' + CH[lt.b.hold.id].name.toLowerCase() + ' did not stay where it was, so compare it with care.' });
        }
        const rank = { bad: 0, warm: 1, dim: 2, ok: 3 };
        return out.sort((a, b) => rank[a.level] - rank[b.level]);
    }

    /** The findings for Send a report (I489), the most important first, at most n. Nothing found: no line. */
    lines(n) { return this.findings().slice(0, n || 3).map((f) => 'Diagnose: ' + (f.what ? f.what + ', ' + f.bucket + ': seen ' + f.seen + '. ' : '') + f.text); }

    /** What the Diagnose page draws. */
    view(now) {
        const checks = CHECKS.map((c) => {
            const s = this.A.state(c.id);
            return { id: c.id, name: c.name, short: c.short, hint: c.hint, level: s.level, bucket: s.bucket || null, n: s.n || 0, need: s.need || c.learn || LEARN_N,
                expected: isNum(s.expected) ? s.expected : null, actual: isNum(s.actual) ? s.actual : null, z: isNum(s.z) ? s.z : null, unit: CH[c.y] ? CH[c.y].unit : '' };
        });
        const lt = this.lastTwo();
        return { at: now, checks, caught: this.caught.slice().reverse(), findings: this.findings(), drift: this.drift(),
            healthyAt: this.healthyAt, health: this.health(), test: this.test ? { x: this.test.x, y: this.test.y, points: this.test.points.length, hold: this.test.hold } : null,
            tests: this.tests.length, lastTwo: lt ? { a: lt.a.name, b: lt.b.name, verdict: lt.cmp.verdict } : null,
            learning: checks.every((c) => c.level !== 'ok' && c.level !== 'odd'), demo: this.demo };
    }
}

/**
 * A kept moment as lanes for the Timeline (I489): the value that went off, the one it follows, then what moved with it in
 * time order, then what changed most, at most n. Each { id, name, unit, pts: [[ms from the moment, value]], lo, hi (at
 * least the channel's usual noise apart, so a still value draws flat), at: ms it moved, or null }.
 */
function lanes(item, n) {
    const d = (item && item.data) || {}, ck = item && CK[item.check], order = [];
    const add = (id) => { const c = id === 'turn' ? 'steer' : id; if (CH[c] && order.indexOf(c) < 0 && Array.isArray(d[c]) && d[c].length > 1) order.push(c); };
    if (ck) { add(ck.y); add(ck.x); }
    const mv = ((item && item.movers) || []).slice().sort((a, b) => a.at - b.at);
    mv.forEach((m) => add(m.kind === 'check' ? CK[m.id] && CK[m.id].y : m.id));
    const span = (id) => { const v = (d[id] || []).map((p) => p[1]); return v.length > 1 ? (Math.max.apply(null, v) - Math.min.apply(null, v)) / CH[id].minSpread : 0; };
    CHANNELS.map((c) => c.id).sort((a, b) => span(b) - span(a)).forEach(add);
    return order.slice(0, n || 6).map((id) => {
        const v = d[id].map((p) => p[1]), room = CH[id].minSpread * 4;
        let lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
        if (hi - lo < room) { const m = (hi + lo) / 2; lo = m - room / 2; hi = m + room / 2; }
        const own = mv.filter((m) => (m.kind === 'channel' ? m.id === id : CK[m.id] && CK[m.id].y === id))[0];
        return { id: id, name: CH[id].name, unit: CH[id].unit, pts: d[id], lo: lo, hi: hi, at: own ? own.at : null };
    });
}
/** A lane's value at a moment (ms): the last one sent before it, at most 2 s old, else null. */
function laneAt(lane, ms) { const p = lane.pts.filter((q) => q[0] <= ms && q[0] >= ms - 2000).pop(); return p ? p[1] : null; }

/** A mover's name for the page: a check by its name, a channel by its own. */
function moverName(m) { return m.kind === 'check' ? (CK[m.id] ? CK[m.id].off : m.id) : CH[m.id] ? CH[m.id].name : m.id; }

/* ---------- the made-up drive (Demo data on) ---------- */

/*
 * A 50 s loop from a fixed start, so the same seconds always look the same: cruise, a pull through the gears, lift, a
 * stop, corners. From the eighth loop on, every second time, the pull goes wrong on purpose: the boost falls away first, half a second later the
 * car pulls less (forward g) while the engine still reports the torque of a normal pull. That is what Diagnose is for.
 */
const RATIOS = [0, 4.7, 3.1, 2.1, 1.67, 1.29, 1.0, 0.84, 0.67];
const FINAL = 3.15, R = 0.335, MASS = 1650, G0 = 9.80665, LOOP = 50, FIRST_BAD = 7;      // healthy until then, so there is a usual line
const rpmFor = (kmh, g) => (kmh / 3.6) / (R * 2 * Math.PI) * 60 * RATIOS[g] * FINAL;
class Drive {
    constructor(t0) { this.t0 = t0; this.t = t0; this.v = 50; this.gear = 3; this.coolant = 22; this.oil = 14; this.soc = 84; }
    plan(s, v) {
        if (s < 8) return { acc: 0.6 * Math.sin(s * 0.8), steer: 4 * Math.sin(s), pull: false };
        if (s < 18) return { acc: Math.max(2, 12 - 0.07 * v), steer: 2, pull: true };
        if (s < 24) return { acc: -1.5, steer: 0, pull: false };
        if (s < 28) return { acc: -20, steer: 0, pull: false, brake: true };
        if (s < 44) return { acc: 0.3 * Math.sin(s), steer: 32 * Math.sin((s - 28) / 2.5), pull: false };
        return { acc: (50 - v) / Math.max(0.6, 50 - s), steer: 0, pull: false };
    }
    step(t) { let out = null; while (this.t < t) { this.t += 100; out = this._tick(); } return out || this._tick(true); }
    _tick(still) {
        const sec = (this.t - this.t0) / 1000, s = sec % LOOP, loop = Math.floor(sec / LOOP);
        const p = this.plan(s, this.v), dt = still ? 0 : 0.1;
        const bad = loop >= FIRST_BAD && loop % 2 === 1 && s >= 10.8 && s < 15.8;
        const accOk = p.acc, acc = bad && s >= 11.3 ? accOk * 0.2 : accOk;
        this.v = Math.max(0, this.v + acc * dt);
        const rpm0 = rpmFor(this.v, this.gear);
        if (rpm0 > (p.pull ? 5600 : 2600) && this.gear < 8) this.gear++;
        else if (rpm0 < 1300 && this.gear > 1) this.gear--;
        const v = this.v / 3.6, need = accOk / 3.6 + 0.00042 * v * v + 0.12;
        const torque = p.brake ? 20 : Math.max(30, Math.min(460, need * MASS * R / (RATIOS[this.gear] * FINAL)));
        let boost = Math.max(0, (torque - 30) * 0.0034);
        if (bad) boost *= s < 11.2 ? 1 - (s - 10.8) * 1.1 : 0.55;
        const rpm = Math.max(780, rpmFor(this.v, this.gear));
        if (!still) {
            this.coolant += (90 - this.coolant) * 0.004; this.oil += (Math.min(this.coolant + 12, 104) - this.oil) * 0.003;
            this.soc += (85 - this.soc) * 0.001;
        }
        const gLat = (v * v) * (p.steer * Math.PI / 180 / 15) / 2.8 / G0;
        return { t: this.t, rpm, speed: this.v, gLong: acc / 3.6 / G0, gLat, torque, boost, kW: torque * rpm / 9549,
            oil: this.oil, coolant: this.coolant, outside: 6, soc12: this.soc, steer: p.steer, gear: this.gear };
    }
}

/* Learned once on 12 min of the made-up drive, then stepped to the time asked; a healthy baseline after 340 s and two
 * tests, so every part of the page has something. Never saved. */
let demoState = null;
function demoDiag(now) {
    // a clock set back a little waits for the drive to catch up; learned again it would drop the moment tapped on the page
    if (!demoState || now < demoState.d.lastT - 60000) {
        const t0 = now - 720000, drive = new Drive(t0), d = new Diag({ demo: true });
        for (let t = t0; t < now; t += 100) { d.sample(drive.step(t)); if (t - t0 === 340000) d.saveHealthy(t); }
        const mk = (name, f, at) => { const T = { x: 'rpm', y: 'boost', name, points: [], ms: 20000, at, hold: { id: 'oil', start: 96, band: 5, broke: null } };
            for (let r = 1500; r <= 6000; r += 25) T.points.push([r, Math.max(0, Math.min(1.3, (r - 1300) / 2600 * 1.25 * f) + 0.04 * Math.sin(r / 97))]); return T; };
        d.tests = [mk('Test 1', 0.86, now - 3 * 86400000), mk('Test 2', 1, now - 3600000)];
        demoState = { d, drive };
    }
    // every 100 ms tick since the last frame, at most the last 30 s (a page left for long jumps ahead)
    const s = demoState;
    for (let t = Math.max(s.d.lastT + 100, now - 30000); t <= now; t += 100) s.d.sample(s.drive.step(t));
    return s.d;
}

module.exports = { Diag, Analyser, Ring, Line, compareTests, binTest, CHANNELS, CHECKS, CH, CK, TEST, Drive, demoDiag, moverName, whatOf, SEEN_ENOUGH, lanes, laneAt,
    TEST_X, TEST_Y, TEST_HOLD, testOf, pickTest,
    Z_ODD, Z_OK, HOLD_MS, LEARN_N, CAUGHT_MAX, FREEZE_KEEP };
