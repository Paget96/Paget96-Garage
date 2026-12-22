// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * stations.js - what each filling station's E85 really contained (T781, I502), on a car whose engine reports the ethanol
 * share. Off by default (Settings, Fuel mix, Remember E85 stations): while it is Off nothing here is fed and no place is
 * kept. On, the place of a fill is kept in the car's own file only: never logged, never in a report, never sent.
 *
 *   const s = new Stations({ file, log });
 *   s.position(t, lat, lon)                the car's position now
 *   s.feed(t, { fuel, speed, share })      about once a second: litres in the tank, km/h, the ethanol share in % (or null)
 *   s.list(lat, lon)                       [{ id, avg, err, n, lo, hi, last, km }] nearest first (km null: no position)
 *   s.last()                               the newest fill, with its state: 'wait' | 'ok' | 'few' | 'odd' | 'lost' | 'petrol'
 *   s.leaveOut()                           the newest measured fill counts or not (both pumps used)
 *   s.clear()                              forgets every fill and place
 *
 * A fill: the level, held within 1.5 l for 20 s, is 8 l or more over the last held one (kept over starts, as the car is
 * off at the pump). Its place is where the car woke up, or where it last stood a minute. The share before is the last one
 * read since the fill before, at most 14 days old; the share after is the middle of three or more reads over 90 s that
 * agree within 1.5 %, once the car drove 4 minutes, as the new fuel first has to reach the sensor.
 *   pump share = (after x litres after - before x litres before) / litres added
 * With 2 l and 2 % of doubt in each reading its error is worked out too; a fill under 15 l says too little. Only a fill of
 * 50 % or more is E85. A station is the fills within 200 m of each other; its average leans on the surer fills.
 * The gauge and the sensor are the weak points: an estimate, not a fuel test. Not tried on a car yet. Node 8.
 */
const fs = require('fs');
const SV = require('./saver');

const HOLD_MS = 20000, HOLD_L = 1.5, FILL_L = 8, MIN_L = 15;
const OLD_MS = 14 * 86400000, DRIVE_MS = 4 * 60000, READS = 3, READS_MS = 90000, AGREE = 1.5;
const DL = 2, DE = 2, E85_FROM = 50, NEAR_M = 200, STOOD_MS = 60000, KEEP = 100;
const RAD = Math.PI / 180, EARTH = 6371008.8;
const isNum = (x) => typeof x === 'number' && isFinite(x);

/** Metres between two places in degrees. */
function metres(a, b) {
    const x = (b[1] - a[1]) * RAD * Math.cos((a[0] + b[0]) / 2 * RAD), y = (b[0] - a[0]) * RAD;
    return Math.sqrt(x * x + y * y) * EARTH;
}
/** What was pumped: from, to in litres; before, after in %. -> { share, err } in %, or null when nothing was added. */
function pumped(from, to, before, after) {
    const add = to - from;
    if (!(add > 0)) return null;
    const s = (after * to - before * from) / add;
    const parts = [DE * to / add, DE * from / add, DL * (after - s) / add, DL * (s - before) / add];
    return { share: s, err: Math.sqrt(parts.reduce((a, x) => a + x * x, 0)) };
}

class Stations {
    constructor(o) {
        this.o = o || {};
        this.fills = []; this.held = null; this.share = null;
        this.pos = null; this.woke = null; this.rest = null; this.stoodAt = null;
        this.win = []; this.after = []; this.lastT = null;
        if (this.o.file) {
            try {
                const d = JSON.parse(fs.readFileSync(this.o.file, 'utf8'));
                if (Array.isArray(d.fills)) this.fills = d.fills.filter((f) => f && isNum(f.at)).slice(-KEEP);
                if (isNum(d.held)) this.held = d.held;
                if (d.share && isNum(d.share.v) && isNum(d.share.at)) this.share = d.share;
            } catch (e) { /* none yet */ }
        }
    }
    _save() {
        if (!this.o.file) return;
        try { SV.saver.write(this.o.file, JSON.stringify({ v: 1, held: this.held, share: this.share, fills: this.fills })); }
        catch (e) { if (this.o.log) this.o.log.warn('stations: ' + e.message); }
    }

    position(t, lat, lon) {
        if (!isNum(lat) || !isNum(lon) || Math.abs(lat) > 89 || Math.abs(lon) > 180 || (lat === 0 && lon === 0)) return;
        // to about 10 m: enough to know the station again
        this.pos = [Math.round(lat * 1e4) / 1e4, Math.round(lon * 1e4) / 1e4];
        if (!this.woke) this.woke = this.pos;
    }

    feed(t, v) {
        const dt = this.lastT === null ? 0 : Math.max(0, Math.min(5000, t - this.lastT));
        if (this.lastT !== null && t < this.lastT) { this.win = []; this.after = []; this.stoodAt = null; }   // the clock was set back
        this.lastT = t;
        // where the car stood a minute or more
        if (isNum(v.speed) && v.speed < 1) {
            if (this.stoodAt === null) this.stoodAt = t;
            if (t - this.stoodAt >= STOOD_MS && this.pos) this.rest = this.pos;
        } else if (isNum(v.speed)) this.stoodAt = null;
        const f = this.fills[this.fills.length - 1], open = f && f.state === 'wait' ? f : null;
        if (open && isNum(v.speed) && v.speed > 5) open.drove = (open.drove || 0) + dt;
        if (isNum(v.fuel) && v.fuel > 0) this._level(t, v.fuel);
        // (a fill found just now: the share read before it is the one that counts, so this second's read waits)
        if (isNum(v.share) && v.share >= 0 && v.share <= 100 && this.fills[this.fills.length - 1] === f) this._share(t, v.share, open);
    }

    _level(t, l) {
        this.win.push([t, l]);
        while (this.win.length && t - this.win[0][0] > HOLD_MS + 2000) this.win.shift();
        if (t - this.win[0][0] < HOLD_MS) return;
        const ls = this.win.map((q) => q[1]).sort((a, b) => a - b);
        if (ls[ls.length - 1] - ls[0] > HOLD_L) return;
        const now = ls[Math.floor(ls.length / 2)], was = this.held;
        if (was !== null && now - was >= FILL_L) this._fill(t, was, now);
        if (was === null || Math.abs(now - was) >= 1) { this.held = now; this._save(); }
    }

    _fill(t, from, to) {
        const p = this.fills[this.fills.length - 1];
        if (p && p.state === 'wait') { p.state = 'lost'; p.place = null; }       // filled again before the share after it was read
        const b = this.share && t - this.share.at < OLD_MS && t >= this.share.at ? this.share.v : null;
        // the place: where it last stood a minute this start, else where it woke
        const at = this.rest || this.woke;
        const state = b === null ? 'lost' : to - from < MIN_L ? 'few' : 'wait';
        this.fills.push({ at: t, place: at && state === 'wait' ? at.slice() : null, from: from, to: to, before: b, after: null, share: null, err: null, drove: 0, state: state });
        if (this.fills.length > KEEP) this.fills.shift();
        this.share = null; this.after = [];
        this._save();
    }

    _share(t, x, open) {
        if (open) {
            if ((open.drove || 0) < DRIVE_MS) return;
            this.after.push([t, x]);
            while (this.after.length > 1 && t - this.after[0][0] > 4 * READS_MS) this.after.shift();
            // from the newest back, as long as they agree
            const ok = [];
            for (let i = this.after.length - 1; i >= 0; i--) {
                const all = ok.map((q) => q[1]).concat(this.after[i][1]);
                if (Math.max.apply(null, all) - Math.min.apply(null, all) > AGREE) break;
                ok.unshift(this.after[i]);
            }
            if (ok.length < READS || ok[ok.length - 1][0] - ok[0][0] < READS_MS) return;
            const xs = ok.map((q) => q[1]).sort((a, b) => a - b);
            open.after = xs[Math.floor(xs.length / 2)];
            const r = pumped(open.from, open.to, open.before, open.after);
            open.share = Math.max(0, Math.min(100, r.share)); open.err = r.err;
            open.state = r.share < -r.err || r.share > 100 + r.err ? 'odd' : r.share < E85_FROM ? 'petrol' : 'ok';
            // only an E85 fill keeps its place
            if (open.state !== 'ok') open.place = null;
            this.after = [];
            this.share = { v: open.after, at: t };
            this._save();
            return;
        }
        const was = this.share;
        this.share = { v: x, at: t };
        if (!was || Math.abs(was.v - x) >= 1 || t - was.at > 86400000 || !(t - (this.shareSaved || 0) < 600000)) { this.shareSaved = t; this._save(); }
    }

    last() { return this.fills[this.fills.length - 1] || null; }
    leaveOut() {
        const f = this.last();
        if (f && f.state === 'ok') { f.out = !f.out; this._save(); }
    }
    clear() { this.fills = []; this.share = null; this.after = []; this._save(); }

    list() {
        const st = [];
        this.fills.forEach((f) => {
            if (f.state !== 'ok' || f.out || !f.place) return;
            let s = st.filter((q) => metres(q.place, f.place) <= NEAR_M)[0];
            if (!s) { s = { id: st.length + 1, place: f.place, fills: [] }; st.push(s); }
            s.fills.push(f);
        });
        const out = st.map((s) => {
            const w = s.fills.map((f) => 1 / Math.pow(Math.max(0.5, f.err), 2)), sum = w.reduce((a, x) => a + x, 0), xs = s.fills.map((f) => f.share);
            return { id: s.id, n: xs.length, avg: xs.reduce((a, x, i) => a + x * w[i], 0) / sum, err: 1 / Math.sqrt(sum), lo: Math.min.apply(null, xs), hi: Math.max.apply(null, xs),
                last: s.fills[s.fills.length - 1].at, km: this.pos ? metres(this.pos, s.place) / 1000 : null };
        });
        return out.sort((a, b) => (a.km === null || b.km === null ? b.last - a.last : a.km - b.km));
    }
}

/** The demo's: two made up stations and a fill still being measured, in memory only. */
function demoStations(t) {
    const s = new Stations({}), day = 86400000, a = [44.8, 20.4], b = [44.83, 20.46];
    const f = (d, place, share, err) => ({ at: t - d * day, place: place, from: 12, to: 52, before: 40, after: 60, share: share, err: err, state: 'ok' });
    s.fills = [f(31, a, 78.5, 3.4), f(22, b, 71.2, 3.9), f(15, a, 81.1, 3.2), f(6, a, 79.6, 3.6)];
    s.pos = [44.805, 20.41];
    return s;
}

module.exports = { Stations, demoStations, pumped, metres, FILL_L, MIN_L, HOLD_MS, DRIVE_MS, READS_MS, KEEP };
