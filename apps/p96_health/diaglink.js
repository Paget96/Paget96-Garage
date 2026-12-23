// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * diaglink.js - Health's only way to the car's control units. Everything goes through check() below.
 *
 * Reads (any time the app's screen is shown, never in the background):
 *   22 <DID>...     one to eight values from one unit kit readonly-diag.js (ReadOnlyDiag), untouched; lib/reads.js
 *   01 01 / 01 41   OBD readiness (since the clear / this drive), the engine unit only, also through ReadOnlyDiag
 *   01 30 / 31 / 4E warm-ups, km and minutes since the engine unit was last cleared, the same way
 *   19 02 / 19 17   fault memory / info memory        to all units (0xDF), as BMW's teleservice reads them
 *   19 03 / 04 / 06 a fault's snapshot list, one snapshot (freeze frame), its extended data: one unit
 *   0A              OBD permanent emission faults     the engine unit only
 *
 * The two writes the owner approved (D19, D20), each only with a grant (grant() below): made by a tap and its
 * confirmation, single use, good for 15 s, and only while the engine is off (engine speed 0, checked again here):
 *   clear     31 01 0F 06   the info memory of the units the user ticked, one by one (BMW: ClearSecondaryDTCMemory,
 *                           job IS_LOESCHEN, default session; owner 2026-12-09 05:25: as the fault memory, ticked units)
 *   clear     14 FF FF FF   the fault memory of the units the user ticked, one by one (never to all units at once:
 *                           that would also clear the engine unit, and with it the readiness, when it was not ticked);
 *                           a unit that refuses for its session is asked once more in the extended session (10 03,
 *                           back to 10 01)
 *   cbsReset  2E 10 01 ..   one service item in the instrument cluster (0x60), when its own 22 10 02 allows it
 *
 * Anything else throws before it reaches the transport. The kit's readonly-diag.js has no fault reads (19), so the
 * fault reads go through a Diag kept private here (in a WeakMap, out of reach of the rest of the app).
 */
function kit(n) {
    try { return require('./kit/' + n); } catch (e) {
        if (e.code !== 'MODULE_NOT_FOUND') throw e;
        return require('../../kit/runtime/' + n);
    }
}

const ALL = 0xDF, ENGINE = 0x12, KOMBI = 0x60;
const READ_19 = [0x02, 0x17, 0x03, 0x04, 0x06];
const GRANT_MS = 15000;
const SNAP_MAX = 8;                 // snapshot records asked per fault (I414)
const SNAP_MS = 3000;               // the wait for each of them
const NOT_NOW_WAIT_MS = 5000, NOT_NOW_TRIES = 2;   // an engine unit that says 'conditions not right' (NRC 22) is asked again: after the engine stops it works on for a while
const BUSY_WAIT_MS = 350;          // a clear the unit answered busy (NRC 21) is sent once more after this (F333)
const TAKE_WAIT_MS = 3000, TAKE_ROUNDS = 2;       // units whose request the car did not take are asked again at the end, after a rest
const READS_END_MS = 10000;          // how long a clear waits for Health's own reads already on the link
const CLAIM_MS = 500;              // while a clear runs the other apps' reads give way (kit link_claim.js: a claim lasts 1.5 s)
const byte = (b) => Number.isInteger(b) && b >= 0 && b <= 0xFF;

/**
 * Throws unless the request is one of Health's reads, or (write true) one of its two writes.
 * Exported for the tests. target: address; functional: sent to all units (0xDF).
 */
function check(target, sid, data, functional, write) {
    if (!Array.isArray(data) || !data.every(byte) || !byte(sid) || !byte(target)) throw new Error('health: bad request');
    if (functional !== (target === ALL)) throw new Error('health: 0xDF only as a request to all units');
    if (sid === 0x19) {
        if (READ_19.indexOf(data[0]) < 0) throw new Error('health: 19 ' + data[0] + ' is not used');
        if (functional && data[0] !== 0x02 && data[0] !== 0x17) throw new Error('health: only 19 02 and 19 17 go to all units');
        return 'read';
    }
    if (sid === 0x0A) {
        if (data.length || target !== ENGINE) throw new Error('health: 0A goes to the engine unit, with no data');
        return 'read';
    }
    if (!write) throw new Error('health: service ' + sid.toString(16) + ' is not a read');
    if (sid === 0x14) {
        if (data.length !== 3 || data[0] !== 0xFF || data[1] !== 0xFF || data[2] !== 0xFF) throw new Error('health: only 14 FF FF FF');
        if (functional) throw new Error('health: a clear goes to one unit, never to all at once');
        return 'clear';
    }
    if (sid === 0x31) {
        if (data.length !== 3 || data[0] !== 0x01 || data[1] !== 0x0F || data[2] !== 0x06) throw new Error('health: only 31 01 0F 06');
        if (functional) throw new Error('health: a clear goes to one unit, never to all at once');
        return 'clear';
    }
    if (sid === 0x10) {
        if (functional || data.length !== 1 || (data[0] !== 0x01 && data[0] !== 0x03)) throw new Error('health: only sessions 01 and 03, to one unit');
        return 'clear';
    }
    if (sid === 0x2E) {
        if (target !== KOMBI || data.length !== 14 || data[0] !== 0x10 || data[1] !== 0x01) throw new Error('health: only the cluster CBS reset');
        return 'cbs';
    }
    throw new Error('health: service ' + sid.toString(16) + ' is not allowed');
}

/** Why a request never reached the unit, for the driver (why) and in one word for the report (mark). e: what the send threw. */
function notTaken(e) {
    const m = String((e && e.message) || e);
    if (/TEMPORARILY_NOT_ACCEPTED|BUSY/i.test(m)) return { why: 'the car was busy with other requests', mark: 'busy' };
    if (/CAR_PARKED/.test(m)) return { why: 'the car went to sleep', mark: 'asleep' };
    if (/not known/.test(m)) return { why: 'the engine was not known to be off', mark: 'engine' };
    const v = /transport refused: (\w+)/.exec(m);
    return { why: 'the car took no request', mark: v ? v[1].slice(0, 40) : /time/i.test(m) ? 'timeout' : 'failed' };
}

const PRIVATE = new WeakMap();      // HealthLink -> { diag, ro }

class HealthLink {
    /** opts: { engineStopped() -> true only when the engine speed is known to be 0; car(target, sid, data): the tests' answers, nothing is sent then } */
    constructor(signals, log, opts) {
        this.log = log;
        this.opts = opts || {};
        this.shown = false;
        this.grants = new Set();
        this.clearing = null;               // while a clear runs: a promise that ends with it
        this.going = new Set();             // Health's own reads on the link now
        const { Diag } = kit('diag');
        const { ReadOnlyDiag } = kit('readonly-diag');
        const diag = new Diag(signals, log);
        diag.quiet = true;
        PRIVATE.set(this, { diag: diag, ro: new ReadOnlyDiag(signals, log), ready: null });
    }

    init() {
        const p = PRIVATE.get(this);
        if (!p.ready) p.ready = Promise.all([p.diag.init(), p.ro.init()]).then(() => this);
        return p.ready;
    }
    get available() { const p = PRIVATE.get(this); return !!(p.diag.p && p.diag.available); }

    /** The app's screen shown (true) or left (false): nothing is sent while it is not, and what waits is dropped. */
    setShown(on) {
        this.shown = !!on;
        if (!on) { PRIVATE.get(this).ro.cancel(); this.grants.clear(); }
    }
    _gate() { if (!this.shown) throw new Error('health: the screen is not shown'); }

    _send(kind, target, sid, data, opts, grant) {
        this._gate();
        const functional = target === ALL;
        const what = check(target, sid, data, functional, kind !== 'read');
        if (kind !== what) throw new Error('health: ' + kind + ' request is a ' + what);
        if (kind !== 'read') this._use(grant, kind);
        const diag = PRIVATE.get(this).diag;
        const accept = (u) => (u[0] === sid + 0x40 && (sid !== 0x19 || u[1] === data[0])) || (u[0] === 0x7F && u[1] === sid);
        const go = () => (this.opts.car ? this.opts.car(target, sid, data)
            : functional ? diag.functional(sid, data, opts) : diag.physical(target, sid, data, (opts && opts.timeoutMs) || 4000, accept, kind === 'read' ? undefined : { urgent: true }));
        return kind === 'read' ? this._calm(go) : go();
    }

    /* ---------- reads ---------- */

    /** The body unit's list of the wheel's keys (22 E4 B4, a read), for keeping a moment by a held key and the page that picks
     * one: only while one of them is on, also behind another screen (main.js). */
    readKey() { return this._calm(() => PRIVATE.get(this).ro.read(0x40, 0xE4B4, 1600), true); }
    /** One identifier from one unit (ReadOnlyDiag): the reply bytes or null. */
    read(target, did) { this._gate(); return this._calm(() => PRIVATE.get(this).ro.read(target, did)); }
    /** Up to 8 identifiers from one unit in one request (ReadOnlyDiag readMany, lib/reads.js): the reply bytes or null. */
    readMany(target, dids) { this._gate(); return this._calm(() => PRIVATE.get(this).ro.readMany(target, dids)); }
    /** A unit the kit skips after missed reads is tried again (lib/reads.js wakes it before its next try). */
    wake(target) { PRIVATE.get(this).ro.wake(target); }
    /** Fault memory (mem 'fault', 19 02) or info memory ('info', 19 17) of every unit: Map(address -> reply). */
    readMemory(mem, mask, onReply) {
        const params = mem === 'info' ? [0x17, mask, 0x01] : [0x02, mask];
        return this._send('read', ALL, 0x19, params, { onReply: onReply }).then((m) => ({ params: params, replies: m }));
    }
    /** One unit's fault memory asked on its own (19 02), for a unit that missed the question to all: the reply or null. */
    readFaultsOf(target, mask) { return this._send('read', target, 0x19, [0x02, mask], { timeoutMs: 2500 }); }
    /** OBD readiness from the engine unit, read only: PID 0x01 (since the last clear) or 0x41 (this drive). The reply or null. */
    readReadiness(pid) {
        this._gate();
        if (pid !== 0x01 && pid !== 0x41) throw new Error('health: readiness is PID 01 or 41');
        return this._engine01(pid);
    }
    /** What the engine unit counted since its last clear, read only: PID 0x30 warm-ups, 0x31 km, 0x4E minutes. The reply or null. */
    readSinceClear(pid) {
        this._gate();
        if ([0x30, 0x31, 0x4E].indexOf(pid) < 0) throw new Error('health: since the clear is PID 30, 31 or 4E');
        return this._engine01(pid);
    }
    _engine01(pid) {
        return this._calm(() => PRIVATE.get(this).ro.physical(ENGINE, 0x01, [pid], 1500, (u) => (u[0] === 0x41 && u[1] === pid) || (u[0] === 0x7F && u[1] === 0x01)));
    }
    /**
     * Health's own reads wait until a clear is done: the car takes one request at a time, and a process never gives way to
     * itself (link_claim.js), so they could turn the clear away.
     */
    _calm(fn, hidden) {
        const go = () => {
            const p = fn();
            if (p && typeof p.then === 'function') { const end = () => this.going.delete(p); this.going.add(p); p.then(end, end); }
            return p;
        };
        if (!this.clearing) return go();
        return this.clearing.then(() => { if (!hidden) this._gate(); return go(); });
    }
    /** The cluster's own odometer, read only: 22 D122, 4 bytes of km (I313, T380). The reply bytes or null. */
    clusterOdometer() { return this.read(KOMBI, 0xD122); }
    /** The car's odometer from the engine unit, read only: OBD 01 A6 (T269). The reply or null. */
    readOdometer() {
        this._gate();
        return this._engine01(0xA6);
    }
    /**
     * The read-only link for the engine's facts and the Engine page (lib/engine.js Detector: 22 F1 50, 22 F6 A0, OBD
     * 01 51; OBD 01 23 the rail pressure): ReadOnlyDiag, so reads only.
     */
    engineLink() {
        this._gate();
        const ro = PRIVATE.get(this).ro;
        return { physical: (addr, sid, data, ms, ok) => this._calm(() => ro.physical(addr, sid, data, ms, ok)) };
    }
    /** OBD permanent faults (0A) from the engine unit: the reply or null. */
    readPermanent() { return this._send('read', ENGINE, 0x0A, []); }
    /**
     * What one unit kept about one fault: its snapshot ids, every snapshot record (I414, at most SNAP_MAX, 3 s each),
     * the first one with values (freeze frame), the extended data. records: [{ record, did, data }] for a record with
     * values ({ did: null, data: [] } for an empty one), { record, refused: NRC } for a refusal, { record, silent: true }
     * for no answer; after a silence the unit is not asked for the rest. Reads only (19 03, 19 04, 19 06).
     */
    async readContext(addr, code) {
        const n = parseInt(code, 16), cb = [(n >> 16) & 0xFF, (n >> 8) & 0xFF, n & 0xFF];
        const out = { ids: [], records: [], snapshot: null, extended: null };
        const r3 = await this._send('read', addr, 0x19, [0x03]);
        if (r3 && r3[0] === 0x59) for (let i = 2; i + 4 <= r3.length; i += 4) if (r3[i] === cb[0] && r3[i + 1] === cb[1] && r3[i + 2] === cb[2]) out.ids.push(r3[i + 3]);
        if (!r3) out.silent = true;
        for (const id of out.ids.slice(0, SNAP_MAX)) {
            const r4 = await this._send('read', addr, 0x19, [0x04].concat(cb, [id]), { timeoutMs: SNAP_MS });
            if (r4 && r4[0] === 0x59 && r4.length >= 10) {
                const s = { record: r4[6], did: (r4[8] << 8) | r4[9], data: r4.slice(10) };
                out.records.push(s);
                if (!out.snapshot) out.snapshot = s;
            } else if (r4 && r4[0] === 0x59) out.records.push({ record: r4.length > 6 ? r4[6] : id, did: null, data: [] });
            else if (r4 && r4[0] === 0x7F) out.records.push({ record: id, refused: r4[2] });
            else { out.records.push({ record: id, silent: true }); break; }
        }
        // (the list of records unanswered: whether it kept one is not known, never "it kept none")
        const r6 = await this._send('read', addr, 0x19, [0x06].concat(cb, [0xFF]));
        if (r6 && r6[0] === 0x59 && r6.length >= 6) out.extended = r6.slice(6);
        return out;
    }

    /* ---------- the two writes ---------- */

    /**
     * A grant for one write ('clear' or 'cbs'), made after the user confirmed it. Refused unless the engine is off,
     * the screen shows and (for a clear) the report was saved first. Single use, 15 s.
     */
    grant(kind, opts) {
        this._gate();
        if (kind !== 'clear' && kind !== 'cbs') throw new Error('health: no such write');
        if (!opts || opts.confirmed !== true) throw new Error('health: not confirmed');
        if (kind === 'clear' && opts.reportSaved !== true) throw new Error('health: save the report first');
        if (!(this.opts.engineStopped && this.opts.engineStopped() === true)) throw new Error('Engine running or not known: switch the engine off, ignition on');
        const g = { kind: kind, until: Date.now() + GRANT_MS };
        this.grants.add(g);
        return g;
    }
    _use(g, kind) {
        if (!g || !this.grants.has(g) || g.kind !== kind || Date.now() > g.until) throw new Error('health: no valid grant for ' + kind);
        if (!(this.opts.engineStopped && this.opts.engineStopped() === true)) throw new Error('Engine running or not known');
    }

    /**
     * Clears the fault memory of `units` (the addresses the user ticked), each on its own: a request to all units would
     * clear the ones left unticked too. mem 'info': their info memory (31 01 0F 06) instead of the fault memory.
     * Resolves { cleared: [addr], failed: [{ addr, why }], asked: [addr] }. The grant is used up. Once it has begun it
     * never throws: a unit that fails, however it fails, is in `failed` and the next one is asked. (His car 2026-12-23: one
     * slow unit outlived the 15 s grant, the throw left the loop, and "Nothing was cleared" was said over units that were.)
     * A unit whose request the car did not take (the one link was busy, or the call gave no result) is asked again, up to
     * TAKE_ROUNDS times, after the others: nothing reached it, so nothing is known about it. (His car 2026-12-23, evening:
     * the engine unit, the body and the camera were each given up after one such request.)
     * onUnit(addr, i, n, again): this unit is about to be asked.
     */
    async clearFaults(grant, units, mem, onUnit) {
        const info = mem === 'info', ok = info ? 0x71 : 0x54;
        this._use(grant, 'clear');
        const why = {}, untaken = {}, asked = [], tries = {};       // tries: unit -> what it answered each time ('22', 'x22' in the extended session)
        const off = () => !!(this.opts.engineStopped && this.opts.engineStopped() === true);
        // each request gets its own 15 s, only while the engine is off and the grant still stands (leaving the screen drops it)
        const put = (a, sid, data, ms) => {
            if (off() && this.shown && this.grants.has(grant)) grant.until = Date.now() + GRANT_MS;
            return this._send('clear', a, sid, data, { timeoutMs: ms }, grant);
        };
        // the engine started or the screen left: the rest is not cleared
        const gone = () => (!off() ? 'the engine was started' : !this.shown || !this.grants.has(grant) ? 'Health was left' : null);
        const rest = (ms) => new Promise((res) => setTimeout(res, ms));
        // one unit: why[a] = null (cleared) or the reason; untaken[a]: no request got through to it
        const one = async (a) => {
            const send = () => (info ? put(a, 0x31, [0x01, 0x0F, 0x06], 8000) : put(a, 0x14, [0xFF, 0xFF, 0xFF], 8000));
            let r = null, ext3 = false, threw = null;
            const said = (x) => { tries[a].push((ext3 ? 'x' : '') + (!x ? '--' : ('0' + (x[0] === 0x7F && x.length > 2 ? x[2] : x[0]).toString(16).toUpperCase()).slice(-2))); return x; };
            // a unit that says busy (7F xx 21) is asked once more after a short wait, not reported as refused (F333)
            const ask = async () => {
                const r1 = said(await send());
                if (!(r1 && r1[0] === 0x7F && r1[2] === 0x21)) return r1;
                await rest(BUSY_WAIT_MS);
                return said(await send()) || r1;
            };
            // refused in the default session: once more in the extended one
            const both = async () => {
                r = (await ask()) || r;
                if (!(r && r[0] === 0x7F && [0x22, 0x31, 0x33, 0x7E, 0x7F].indexOf(r[2]) >= 0)) return;
                const ext = await put(a, 0x10, [0x03], 3000);
                if (!(ext && ext[0] === 0x50)) return;
                ext3 = true;
                try { r = (await ask()) || r; } finally {
                    ext3 = false;
                    // back to the default session; what this answers says nothing about the clear
                    try { await put(a, 0x10, [0x01], 3000); } catch (e) { this.log.warn('clear: back to the default session: ' + e); }
                }
            };
            const t0 = Date.now();
            try {
                await both();
                if (!r) await both();
                for (let k = 0; k < NOT_NOW_TRIES && !info && (a === 0x12 || a === 0x13) && r && r[0] === 0x7F && r[2] === 0x22 && !gone(); k++) {
                    await rest(this.opts.notNowWait != null ? this.opts.notNowWait : NOT_NOW_WAIT_MS);
                    if (!gone()) await both();
                }
            } catch (e) {
                this.log.warn('clear ' + a.toString(16) + ': ' + e);
                threw = notTaken(e);
                tries[a].push('!' + threw.mark);
            }
            this.log.info('clear ' + a.toString(16) + ': ' + (r ? r.slice(0, 3).map((b) => ('0' + b.toString(16)).slice(-2)).join(' ') : 'no answer') + ' (' + tries[a].join(' ') + ') in ' + (Date.now() - t0) + ' ms');
            untaken[a] = !!threw && !r;             // what the unit itself said stays its reason, whatever failed after it
            why[a] = r && r[0] === ok ? null : threw && (gone() || !r) ? gone() || threw.why
                : !r ? 'no answer' : r[0] === 0x7F && r[2] === 0x22 ? 'code 22: conditions not right'
                : r[0] === 0x7F && r[2] === 0x21 ? 'busy, try again'
                : info && r[0] === 0x7F && (r[2] === 0x31 || r[2] === 0x11 || r[2] === 0x12) ? 'it has no info memory clear'
                // the unit's own reason as a code, so a photo of the dialog says why (2026-12-18)
                : 'refused' + (r[0] === 0x7F && r.length > 2 ? ', code ' + ('0' + r[2].toString(16).toUpperCase()).slice(-2) : r.length ? ', answer ' + ('0' + r[0].toString(16).toUpperCase()).slice(-2) : '');
        };
        const LinkClaim = kit('link_claim');
        let done;
        this.clearing = new Promise((res) => { done = res; });
        LinkClaim.touch();
        const claim = setInterval(() => LinkClaim.touch(), CLAIM_MS);
        try {
            // a read already on the link ends first: at most READS_END_MS, a silent one does not hold the clear up
            for (const t0 = Date.now(); this.going.size && Date.now() - t0 < READS_END_MS;) await rest(100);
            for (let i = 0; i < units.length; i++) {
                const a = units[i];
                if (a === ALL) throw new Error('health: clear one unit at a time');
                if (gone()) { why[a] = gone(); continue; }
                if (onUnit) onUnit(a, i, units.length, false);
                asked.push(a);
                tries[a] = [];
                await one(a);
            }
            for (let k = 0; k < TAKE_ROUNDS && units.some((a) => untaken[a]) && !gone(); k++) {
                await rest(this.opts.takeWait != null ? this.opts.takeWait : TAKE_WAIT_MS);
                for (let i = 0; i < units.length; i++) {
                    if (!untaken[units[i]] || gone()) continue;
                    if (onUnit) onUnit(units[i], i, units.length, true);
                    await one(units[i]);
                }
            }
        } finally { this.grants.delete(grant); clearInterval(claim); this.clearing = null; done(); }
        return { cleared: units.filter((a) => why[a] === null), failed: units.filter((a) => why[a] !== null).map((a) => ({ addr: a, why: why[a] })), asked: asked, tries: tries };
    }

    /** Which of Health's service items the cluster allows to reset now (22 10 02): the reply bytes, or null. */
    cbsResettable() { return this.read(KOMBI, 0x1002); }
    /** The cluster's CBS record (22 10 01): { id: { avail %, count } } or null. */
    async cbsRecord() {
        const r = await this.read(KOMBI, 0x1001);
        if (!r || r[0] !== 0x62) return null;
        const out = {};
        for (let i = 3; i + 12 <= r.length; i += 12) out[r[i]] = { avail: r[i + 5], count: r[i + 4] & 0x1F };
        return out;
    }
    /** Resets one service item: request = model.resetRequest(id). Resolves true when the cluster confirmed (6E). */
    async cbsReset(grant, request) {
        this._use(grant, 'cbs');
        try {
            const r = await this._send('cbs', KOMBI, 0x2E, request, { timeoutMs: 6000 }, grant);
            return !!(r && r[0] === 0x6E);
        } finally { this.grants.delete(grant); }
    }
}

module.exports = { HealthLink, check, ALL, ENGINE, KOMBI };
