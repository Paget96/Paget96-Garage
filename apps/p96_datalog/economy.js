// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The most economical speed (I87): what this car burns at each steady speed, learned from its own fuel rate (OBD PID 5E,
 * dme.js) as it is driven, apart by gear, slope, outside temperature and driving mode. Read only; nothing is estimated:
 * a car whose engine unit gives no fuel rate has no such page.
 *
 *   const e = new Economy({ file, log });        file null: in memory only (the demo, the tests)
 *   e.feed(t, v, mode)      every tick; v: speed km/h, fuelRate l/h, rpm, gear, gLong g, coolant °C, outside °C
 *   e.view({ temp, mode })  { scope, bands: [{ v, per100, km, gear }], best, learning, change } for the page
 *   e.clear()               forgets everything
 *
 * Only steady driving counts: at least MIN_KMH with the engine running and warm, in one gear, the speed within
 * STEADY_KMH for SETTLE_MS, then every PIECE_MS of it goes to its cell. The slope is what the acceleration sensor feels
 * less the change of the speed (maths.js SlopeMeter's rule), sorted into uphill, flat and downhill, so a few tenths of a
 * percent of the sensor's own offset do not matter; a car without the sensor has its slope unknown and counts as flat.
 * A cell holds sums only (seconds, km, litres), never a place or a time. Node 8.
 */
const fs = require('fs');
const SV = require('./saver');   // never written while a measurement runs (T700)
const G = require('./maths').G;

const BAND = 10, MIN_KMH = 30, MAX_KMH = 250, STEADY_KMH = 4, SETTLE_MS = 5000, PIECE_MS = 10000, GAP_MS = 2000, FEED_MS = 250;
const RUN_RPM = 300, WARM_C = 70, SLOPE = 0.015;
const MIN_KM = 1, MIN_BANDS = 3;                 // a band needs this much, the best speed this many bands
const MAX_LH = 150, KEEP = 800, SAVE_MS = 120000;
const num = (x) => (typeof x === 'number' && isFinite(x) ? x : null);

/** The outside temperature's class: 'c' under 5 °C, 'm' to 20, 'w' over it, 'u' unknown. */
function tempClass(c) { c = num(c); return c === null ? 'u' : c < 5 ? 'c' : c <= 20 ? 'm' : 'w'; }

class Economy {
    constructor(o) {
        this.o = o || {};
        this.cells = {}; this.run = null; this.lastT = null; this.savedAt = null; this.dirty = false;
        if (this.o.file) {
            try {
                const j = (JSON.parse(fs.readFileSync(this.o.file, 'utf8')) || {}).cells || {};
                Object.keys(j).forEach((k) => { const c = j[k]; if (k.split('|').length === 5 && Array.isArray(c) && c.length === 3 && c.every((x) => num(x) !== null && x >= 0) && c[1] > 0) this.cells[k] = c; });
            } catch (e) { /* none yet */ }
        }
    }

    feed(t, v, mode) {
        const last = this.lastT;
        if (last !== null && t >= last && t - last < FEED_MS) return;
        this.lastT = t;
        const kmh = num(v.speed), lh = num(v.fuelRate), rpm = num(v.rpm), heat = num(v.coolant) !== null ? num(v.coolant) : num(v.oil), gear = num(v.gear);
        const ok = kmh !== null && lh !== null && lh >= 0 && lh < MAX_LH && kmh >= MIN_KMH && kmh < MAX_KMH && rpm !== null && rpm >= RUN_RPM && heat !== null && heat >= WARM_C;
        const md = mode ? String(mode) : '', r = this.run;
        if (!ok || last === null || t < last || t - last > GAP_MS) { this.run = null; return; }
        if (!r || r.gear !== gear || r.mode !== md || Math.max(r.max, kmh) - Math.min(r.min, kmh) > STEADY_KMH) {
            this.run = { from: t, min: kmh, max: kmh, gear: gear, mode: md, p: null };
            return;
        }
        r.min = Math.min(r.min, kmh); r.max = Math.max(r.max, kmh);
        if (t - r.from < SETTLE_MS) return;
        if (!r.p) { r.p = { t: t, v0: kmh, km: 0, l: 0, g: 0, gs: 0, ms: 0 }; return; }
        const p = r.p, dt = t - last, gl = num(v.gLong);
        p.ms += dt; p.km += kmh * dt / 3600000; p.l += lh * dt / 3600000;
        if (gl !== null && Math.abs(gl) < 2) { p.g += gl * dt; p.gs += dt; }
        if (t - p.t < PIECE_MS) return;
        // the road's grade over the piece: what the sensor felt less what the speed gained
        const grade = p.gs >= p.ms * 0.8 ? p.g / p.gs - (kmh - p.v0) / 3.6 / (p.ms / 1000) / G : null;
        const mean = p.km / p.ms * 3600000, slope = grade === null ? 'u' : grade > SLOPE ? 'h' : grade < -SLOPE ? 'd' : 'f';
        this._add([Math.floor(mean / BAND) * BAND, gear === null ? 0 : gear, slope, tempClass(v.outside), r.mode.replace(/\|/g, ' ')].join('|'), p);
        r.p = null;
        // the window follows a slow drift of the speed, piece by piece
        r.min = r.max = kmh;
        this._save(t);
    }
    _add(k, p) {
        const c = this.cells[k] || (this.cells[k] = [0, 0, 0]);
        c[0] += p.ms / 1000; c[1] += p.km; c[2] += p.l;
        const ks = Object.keys(this.cells);
        if (ks.length > KEEP) delete this.cells[ks.filter((q) => q !== k).reduce((a, q) => (this.cells[q][1] < this.cells[a][1] ? q : a))];
        this.dirty = true;
    }
    _save(t, now) {
        if (!this.o.file || !this.dirty || (!now && this.savedAt !== null && t >= this.savedAt && t - this.savedAt < SAVE_MS)) return;
        this.savedAt = t; this.dirty = false;
        const out = {};
        Object.keys(this.cells).forEach((k) => { out[k] = this.cells[k].map((x) => Math.round(x * 1e4) / 1e4); });
        try { SV.saver.write(this.o.file, JSON.stringify({ v: 1, cells: out })); } catch (e) { if (this.o.log) this.o.log.warn('economy: ' + e.message); }
    }
    clear() { this.cells = {}; this.run = null; this.dirty = true; this._save(this.lastT || 0, true); }

    /** The cells as rows: { v, gear, slope, temp, mode, km, l }. */
    _rows() { return Object.keys(this.cells).map((k) => { const q = k.split('|'), c = this.cells[k]; return { v: Number(q[0]), gear: Number(q[1]), slope: q[2], temp: q[3], mode: q[4], km: c[1], l: c[2] }; }); }
    /** The bands of some rows, slowest first: only those with MIN_KM; gear: the one that burned least there, null unknown. */
    static bands(rows) {
        const by = {};
        rows.forEach((r) => {
            const b = by[r.v] || (by[r.v] = { v: r.v, km: 0, l: 0, gears: {} }), g = b.gears[r.gear] || (b.gears[r.gear] = { km: 0, l: 0 });
            b.km += r.km; b.l += r.l; g.km += r.km; g.l += r.l;
        });
        return Object.keys(by).map((k) => by[k]).filter((b) => b.km >= MIN_KM).sort((a, b) => a.v - b.v).map((b) => {
            const gs = Object.keys(b.gears).map(Number).filter((g) => g > 0 && b.gears[g].km >= MIN_KM);
            const gear = gs.reduce((a, g) => (a === null || b.gears[g].l / b.gears[g].km < b.gears[a].l / b.gears[a].km ? g : a), null);
            return { v: b.v, per100: b.l / b.km * 100, km: b.km, gear: gear };
        });
    }
    /**
     * What the page shows. On a flat road, in the narrowest conditions that hold MIN_BANDS bands: scope 'now' (this
     * temperature and mode), 'mode' (this mode, any temperature), else 'all'. best: the band that burned least, null while
     * learning. change: at the best speed, what each slope, temperature and mode burned ({ kind, key, per100 }), only a
     * kind with two or more to set against each other.
     */
    view(now) {
        now = now || {};
        const rows = this._rows(), flat = rows.filter((r) => r.slope === 'f' || r.slope === 'u'), mode = String(now.mode || '').replace(/\|/g, ' ');
        const tries = [['now', flat.filter((r) => r.mode === mode && r.temp === now.temp)], ['mode', flat.filter((r) => r.mode === mode)], ['all', flat]];
        let scope = 'all', bands = [], used = flat;
        for (const q of tries) { scope = q[0]; used = q[1]; bands = Economy.bands(used); if (bands.length >= MIN_BANDS) break; }
        const best = bands.length >= MIN_BANDS ? bands.reduce((a, b) => (b.per100 < a.per100 ? b : a)) : null, change = [];
        if (best) {
            const at = rows.filter((r) => r.v === best.v), kind = (name, key, from) => {
                const s = {};
                from.forEach((r) => { const k = key(r); if (k === null) return; const c = s[k] || (s[k] = { km: 0, l: 0 }); c.km += r.km; c.l += r.l; });
                const ks = Object.keys(s).filter((k) => s[k].km >= MIN_KM);
                if (ks.length > 1) ks.forEach((k) => change.push({ kind: name, key: k, per100: s[k].l / s[k].km * 100 }));
            };
            const level = at.filter((r) => r.slope === 'f' || r.slope === 'u');
            kind('slope', (r) => (r.slope === 'u' ? null : r.slope), at);
            kind('temp', (r) => (r.temp === 'u' ? null : r.temp), level);
            kind('mode', (r) => r.mode || null, level);
        }
        return { scope: scope, bands: bands, best: best, learning: best ? 0 : MIN_BANDS - bands.length, change: change, km: rows.reduce((s, r) => s + r.km, 0) };
    }
}

/** The demo's: made up figures with a turbo petrol's usual shape, in memory (the demo is marked DEMO). */
function demoEconomy(mode) {
    const e = new Economy({});
    [[50, 5, 5.9], [60, 6, 5.4], [70, 7, 5.0], [80, 8, 4.9], [90, 8, 5.2], [100, 8, 5.7], [110, 8, 6.3], [120, 8, 7.0], [130, 8, 7.9]].forEach((q) => {
        const put = (slope, temp, md, f, km) => { e.cells[[q[0], q[1], slope, temp, md].join('|')] = [km / q[0] * 3600, km, km * q[2] * f / 100]; };
        put('f', 'm', mode || 'Comfort', 1, 12); put('f', 'c', mode || 'Comfort', 1.09, 6); put('h', 'm', mode || 'Comfort', 1.7, 3); put('d', 'm', mode || 'Comfort', 0.45, 3);
        put('f', 'm', 'Sport', 1.06, 4);
    });
    return e;
}

module.exports = { Economy, demoEconomy, tempClass, BAND, MIN_KM, MIN_BANDS };
