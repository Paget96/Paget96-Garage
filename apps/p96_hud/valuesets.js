// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * valuesets.js - the values a driver may put on the HUD and on the cluster, the highest of this drive for each, and named
 * sets of 4 or 6 of them that a wheel key steps through. The HUD and the cluster share the sets, each keeps its own place.
 *
 *   VALUES                      [{ id, label, top, peak, read(s), show(U, v), tone(v) }] in the order Settings lists them
 *                               s: { oil, coolant, gearbox, torque, rpm, boost, gLat, gLong, outside, date }, the car's own numbers
 *                               in °C, Nm, 1/min, bar and g; read gives null for one the car does not send
 *   byId(id)                    one of VALUES or null
 *   const pk = new Peaks();     pk.feed(s)   each car sample     pk.of(id) -> number | null     pk.reset()
 *                               pk.ignition(on, nowMs)   forgets them when the car comes back after more than DRIVE_GAP_MS
 *   tilesOf(set, s, pk, U)      -> [{ id, label, value, n, decimals, unit, tone, k, pk, max, warn }] one for each place of the set, in its
 *                               order. value: the text (n: the number itself, with its decimals), or null (the car does not send it: the place stays dark). k: how
 *                               full its scale is, pk: where the highest stands on it, max: the highest as text; k null: no
 *                               scale, max null: a value that keeps none (the outside air). tone: null | 'cold' | 'warm' | 'hot'
 *   const sets = new Sets({ file, fs, log })     kept on the disk
 *   sets.list -> [{ name, ids }]    sets.of('hud' | 'cluster') -> the set shown there    sets.after(where), sets.next(where)
 *                               -> the next one, only looked at or shown from now on    sets.pick(where, i)    sets.change(i, { name, ids }) -> true | false
 *                               sets.first(i): as it was at the start
 *
 * Pedal is not among them: its number jumps on some cars. Node 8: no optional chaining, no object spread, no class fields.
 */
const lib = (n) => { try { return require('./garage_' + n); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require('../../lib/' + n); } };
const E = lib('engine');
const durable = (function () { try { return require('./kit/durable'); } catch (e) { return require('../../kit/runtime/durable'); } })();

const isNum = (x) => typeof x === 'number' && isFinite(x);
const n = (x) => (isNum(x) ? x : null);
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const COLD_OIL = 60;                                   // °C: under it the oil is drawn cold

const heat = (which, cold) => (v) => (v >= E.TEMPS[which].limit ? 'hot' : v >= E.TEMPS[which].warm ? 'warm' : cold && v < COLD_OIL ? 'cold' : null);
// how a value is shown: the number in the driver's unit, its decimals and the unit
const as = (n0, unit, d) => { const v = n0.toFixed(d || 0); return { value: /^-0(\.0+)?$/.test(v) ? v.slice(1) : v, n: n0, decimals: d || 0, unit: unit }; };
const temp = (U, v) => as(U.temp(v), U.tempU);
const g = (U, v) => as(v, 'g', 2);
const calm = () => null;
/** kW at the crankshaft from the engine's torque and revs; the engine braking is no power. */
const kw = (s) => (isNum(s.torque) && isNum(s.rpm) ? Math.max(0, s.torque) * Math.max(0, s.rpm) / 9549.3 : null);

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const VALUES = [
    { id: 'oil', label: 'Oil', from: 20, top: 150, peak: true, read: (s) => n(s.oil), show: temp, tone: heat('oil', true) },
    { id: 'coolant', label: 'Coolant', from: 20, top: 130, peak: true, read: (s) => n(s.coolant), show: temp, tone: heat('coolant') },
    { id: 'gearbox', label: 'Gearbox', from: 20, top: 140, peak: true, read: (s) => n(s.gearbox), show: temp, tone: heat('gearbox') },
    { id: 'power', label: 'Power', from: 0, top: 200, peak: true, read: kw, show: (U, v) => as(U.power(v), U.powerU), tone: calm },
    { id: 'torque', label: 'Torque', from: 0, top: 400, peak: true, read: (s) => (isNum(s.torque) ? Math.max(0, s.torque) : null), show: (U, v) => as(U.torque(v), U.torqueU, U.torqueD), tone: calm },
    { id: 'boost', label: 'Boost', from: 0, top: 1.5, peak: true, read: (s) => n(s.boost), show: (U, v) => as(U.press(v), U.pressU, U.pressD === 2 ? 1 : 0), tone: calm },
    // to the nearest 10: the last digit only flickers
    { id: 'rpm', label: 'Revs', from: 0, top: 7000, peak: true, read: (s) => (isNum(s.rpm) ? Math.max(0, s.rpm) : null), show: (U, v) => as(Math.round(v / 10) * 10, 'rpm'), tone: calm },
    { id: 'side', label: 'Side g', from: 0, top: 1.2, peak: true, read: (s) => (isNum(s.gLat) ? Math.abs(s.gLat) : null), show: g, tone: calm },
    { id: 'accel', label: 'Accel g', from: 0, top: 1, peak: true, read: (s) => (isNum(s.gLong) ? Math.max(0, s.gLong) : null), show: g, tone: calm },
    { id: 'brake', label: 'Braking g', from: 0, top: 1.2, peak: true, read: (s) => (isNum(s.gLong) ? Math.max(0, -s.gLong) : null), show: g, tone: calm },
    { id: 'outside', label: 'Outside', from: null, top: null, peak: false, read: (s) => n(s.outside), show: temp, tone: calm },
    // the weekday as its name, the day as its number, the month as its unit (I533); s.date: the car's clock, only once it is known
    { id: 'date', label: 'Date', from: null, top: null, peak: false, read: (s) => (s.date instanceof Date ? s.date.getDate() : null), show: (U, v, s) => as(v, MONTHS[s.date.getMonth()]), name: (s) => DAYS[s.date.getDay()], tone: calm },
];
const BY = {};
VALUES.forEach((v) => { BY[v.id] = v; });
const byId = (id) => (Object.prototype.hasOwnProperty.call(BY, id) ? BY[id] : null);

/** The highest of this drive. One sample alone does not count (a spike): the lower of two in a row does. */
class Peaks {
    constructor() { this.reset(); }
    reset() { this.max = {}; this.last = {}; this.offAt = null; }
    feed(s) {
        VALUES.forEach((v) => {
            if (!v.peak) return;
            const x = v.read(s || {}), was = this.last[v.id];
            this.last[v.id] = x;
            if (x === null || !isNum(was)) return;
            const y = Math.min(x, was);
            if (!isNum(this.max[v.id]) || y > this.max[v.id]) this.max[v.id] = y;
        });
    }
    of(id) { return isNum(this.max[id]) ? this.max[id] : null; }
    /** on: true, false, or null when the car does not say it (nothing is forgotten on a guess). */
    ignition(on, now) {
        if (on === false) { if (this.offAt === null) this.offAt = now; }
        else if (on === true && this.offAt !== null) { if (now - this.offAt > E.DRIVE_GAP_MS) this.reset(); this.offAt = null; }
    }
}

function tilesOf(set, s, pk, U) {
    return ((set && set.ids) || []).map((id) => {
        const v = byId(id), x = v ? v.read(s || {}) : null;
        if (!v || x === null) return { id: id, label: v ? v.label : '', value: null, n: null, decimals: 0, unit: '', tone: null, k: null, pk: null, max: null, warn: false };
        const m = pk ? pk.of(id) : null, t = v.show(U, x, s), tone = v.tone(x);
        // a stronger car than the scale: it grows with the highest, so the mark never sticks at its end
        const top = v.top === null ? null : Math.max(v.top, x, m === null ? x : m), k = (y) => clamp((y - v.from) / (top - v.from));
        return { id: id, label: v.name ? v.name(s) : v.label, value: t.value, n: t.n, decimals: t.decimals, unit: t.unit, tone: tone, k: top === null ? null : k(x),
            pk: top === null || m === null ? null : k(m), max: m === null ? null : v.show(U, m).value, warn: tone === 'hot' };
    });
}

/** The sets a new car starts with; the first is what Six values has always shown. */
const FIRST = [
    { name: 'Everyday', ids: ['oil', 'coolant', 'gearbox', 'torque', 'side', 'outside'] },
    { name: 'Engine', ids: ['power', 'torque', 'boost', 'oil'] },
    { name: 'Track', ids: ['oil', 'coolant', 'gearbox', 'side', 'accel', 'brake'] },
    { name: 'Heat', ids: ['oil', 'coolant', 'gearbox', 'outside'] },
];
const WHERE = ['hud', 'cluster'], NAME_MAX = 16;
/** A set as it may be kept: 4 or 6 different known values and a short name, or null. */
function clean(q) {
    if (!q || typeof q.name !== 'string' || !Array.isArray(q.ids)) return null;
    const name = q.name.trim().slice(0, NAME_MAX).trim(), ids = q.ids.filter((id, i) => typeof id === 'string' && byId(id) && q.ids.indexOf(id) === i);
    return name && ids.length === q.ids.length && (ids.length === 4 || ids.length === 6) ? { name: name, ids: ids } : null;
}

class Sets {
    constructor(o) {
        this.o = o; this.at = { hud: 0, cluster: 0 };
        this.list = FIRST.map((q) => ({ name: q.name, ids: q.ids.slice() }));
        let j = null;
        try { j = JSON.parse(o.fs.readFileSync(o.file, 'utf8')); } catch (e) { /* none kept yet */ }
        if (!j || typeof j !== 'object') return;
        // each set by itself: a broken one is the first one again, the others stay the driver's
        if (Array.isArray(j.sets)) this.list = this.list.map((q, i) => clean(j.sets[i]) || q);
        WHERE.forEach((w) => { const i = j.at && j.at[w]; if (Number.isInteger(i) && i >= 0 && i < this.list.length) this.at[w] = i; });
    }
    of(where) { return this.list[this.at[where]] || this.list[0]; }
    pick(where, i) {
        if (WHERE.indexOf(where) < 0 || !Number.isInteger(i) || i < 0 || i >= this.list.length) return this.of(where);
        if (this.at[where] !== i) { this.at[where] = i; this.save(); }
        return this.of(where);
    }
    after(where) { return this.list[(this.at[where] + 1) % this.list.length]; }
    next(where) { return this.pick(where, (this.at[where] + 1) % this.list.length); }
    /** The set as it was at the start. */
    first(i) { return this.change(i, FIRST[i]); }
    change(i, q) {
        const c = this.list[i] ? clean({ name: q && q.name !== undefined ? q.name : this.list[i].name, ids: q && q.ids !== undefined ? q.ids : this.list[i].ids }) : null;
        if (!c) return false;
        this.list[i] = c; this.save();
        return true;
    }
    save() {
        try { durable.writeWhole(this.o.file, JSON.stringify({ sets: this.list, at: this.at }), { fs: this.o.fs }); }
        catch (e) { if (this.o.log) this.o.log.warn('value sets: not saved: ' + (e && e.message || e)); }
    }
}

module.exports = { VALUES, byId, Peaks, tilesOf, Sets, FIRST, clean, WHERE, NAME_MAX, COLD_OIL };
