// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * knocks.js - the Engine page's memory of this drive: the lowest and highest of every value, and the knock per cylinder.
 *
 * The engine unit gives no knock count per cylinder that we know of. It gives how far the timing is pulled back on
 * average (554C) and each cylinder's ignition angle. A cylinder that fires later than its bank's average is the one
 * pulled back: its share = the bank's mean + (the bank's average angle - its own angle), never under 0, and 0 on all of
 * them while the mean is 0. So these degrees are worked out, and the count is our own: one knock is counted when a
 * cylinder is pulled back by COUNT_AT or more, and the next only after it came back under CLEAR_AT.
 *
 * Fed with one round of readings at a time, only with the engine running (the angles mean nothing without it). What
 * happens between two rounds (1 to 3 s) is not seen. Plain node, Node 8 compatible.
 */
const COUNT_AT = 1.5, CLEAR_AT = 1;
const isNum = (v) => typeof v === 'number' && isFinite(v);

/** The degrees each of these cylinders is pulled back: { cylinder: degrees }; {} when something is not read. */
function pulledBack(angles, cylinders, mean) {
    const out = {}, list = cylinders.filter((c) => isNum(angles[c]));
    if (!isNum(mean) || list.length < 2 || list.length < cylinders.length) return out;
    const m = Math.abs(mean), avg = list.reduce((a, c) => a + angles[c], 0) / list.length;
    list.forEach((c) => { out[c] = m === 0 ? 0 : Math.max(0, Math.round((m + avg - angles[c]) * 10) / 10); });
    return out;
}

class DriveMemory {
    constructor() { this.reset(); }
    /** A new drive: nothing seen yet. */
    reset() { this.range = {}; this.cyl = { rough: {}, ignition: {} }; this.knock = { now: {}, most: {}, count: {} }; this.up = {}; this.n = 0; }
    static widen(o, k, v) {
        if (!isNum(v)) return;
        const r = o[k];
        if (!r) o[k] = { lo: v, hi: v }; else { if (v < r.lo) r.lo = v; if (v > r.hi) r.hi = v; }
    }
    /**
     * One round: values { knock, lambda, .. } as read, cyl { rough: {1: v}, ignition: {1: v} } as read in this round,
     * banks [{ cylinders, mean }] with each bank's own mean pulled back (554C of the unit that runs it).
     */
    feed(values, cyl, banks) {
        this.n++;
        Object.keys(values || {}).forEach((k) => DriveMemory.widen(this.range, k, k === 'knock' && isNum(values[k]) ? Math.abs(values[k]) : values[k]));
        ['rough', 'ignition'].forEach((kind) => { const vs = (cyl && cyl[kind]) || {}; Object.keys(vs).forEach((c) => DriveMemory.widen(this.cyl[kind], c, vs[c])); });
        const K = this.knock, now = {};
        (banks || []).forEach((b) => {
            const got = pulledBack((cyl && cyl.ignition) || {}, b.cylinders, b.mean);
            Object.keys(got).forEach((c) => {
                const v = got[c];
                now[c] = v;
                if (K.count[c] == null) { K.count[c] = 0; K.most[c] = 0; }
                if (v > K.most[c]) K.most[c] = v;
                if (!this.up[c] && v >= COUNT_AT) { this.up[c] = true; K.count[c]++; } else if (this.up[c] && v < CLEAR_AT) this.up[c] = false;
            });
        });
        // (a round that missed keeps the last degrees; a bank that was read replaces its own)
        Object.keys(now).forEach((c) => { K.now[c] = now[c]; });
    }
    /** What the page draws: { range, cyl, knock }. */
    view() { return { range: this.range, cyl: this.cyl, knock: this.knock }; }
}

/** The knocks of this drive in one sentence. */
function words(k) {
    const cs = Object.keys((k && k.count) || {});
    if (!cs.length) return 'Not read yet: the values come once the engine runs.';
    const hit = cs.filter((c) => k.count[c] > 0).sort((a, b) => k.count[b] - k.count[a] || k.most[b] - k.most[a]);
    if (!hit.length) return 'No knock seen on any cylinder this drive.';
    const c = hit[0];
    return 'Cylinder ' + c + ' knocked most: ' + k.count[c] + (k.count[c] === 1 ? ' time' : ' times') + ', up to ' + k.most[c].toFixed(1) + ' ° this drive.';
}

/* ---------- fuel trims: standard OBD, service 01, PID 06 to 09 ---------- */

/** short and long term of bank 1 and 2, with their bit in the reply to 01 00. % = (raw - 128) x 100 / 128. */
const TRIMS = [{ key: 'trimShort', pid: 0x06, byte: 0, bit: 0x04 }, { key: 'trimLong', pid: 0x07, byte: 0, bit: 0x02 },
    { key: 'trimShort2', pid: 0x08, byte: 0, bit: 0x01 }, { key: 'trimLong2', pid: 0x09, byte: 1, bit: 0x80 }];
/** The trims the reply to 01 00 (41 00 A B C D) lists, or null when it is no such reply. */
function trimsListed(r) {
    if (!r || r[0] !== 0x41 || r[1] !== 0x00 || r.length < 6) return null;
    return TRIMS.filter((q) => r[2 + q.byte] & q.bit);
}
/** The % in 41 <pid> <raw>, or null. */
function trimOf(pid, r) {
    if (!r || r[0] !== 0x41 || r[1] !== pid || r.length < 3) return null;
    return Math.round((r[2] - 128) * 1000 / 128) / 10;
}
/**
 * Reads the trims in turn. ask(pid) => the reply or null. The unit is asked once which ones it has (01 00); a plain
 * refusal or a list without them is "none"; no answer is asked again later (a quiet unit is no proof, F111).
 */
class FuelTrims {
    constructor(ask) { this.ask = ask; this.list = null; this.wait = 0; }
    /** { trimShort: %, .. } of this round, {} when nothing came, null when the unit has none. */
    async read(now) {
        if (this.list && !this.list.length) return null;
        if (now < this.wait) return {};
        if (!this.list) {
            const r = await this.ask(0x00);
            this.list = trimsListed(r);
            if (!this.list) {
                if (r && r[0] === 0x7F && (r[2] === 0x11 || r[2] === 0x12 || r[2] === 0x31)) { this.list = []; return null; }
                this.wait = now + 15000;
                return {};
            }
            if (!this.list.length) return null;
        }
        const out = {};
        for (const q of this.list) {
            const v = trimOf(q.pid, await this.ask(q.pid));
            if (v == null) { if (!Object.keys(out).length) this.wait = now + 5000; break; }
            out[q.key] = v;
        }
        return out;
    }
}
/** The state of a trim: up to 10 % is what workshops pass, beyond it worth a look, from 20 % a clear sign. */
function trimStatus(v) { return v == null ? 'dim' : Math.abs(v) <= 10 ? 'ok' : Math.abs(v) < 20 ? 'warm' : 'bad'; }

module.exports = { COUNT_AT, CLEAR_AT, pulledBack, DriveMemory, words, TRIMS, trimsListed, trimOf, FuelTrims, trimStatus };
