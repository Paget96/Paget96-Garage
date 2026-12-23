// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
const Steady = (function () { try { return require('./kit/steady'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require('../kit/runtime/steady'); } })();   // a clock that never goes back
/**
 * lib/wheelkey.js - a key of the steering wheel, held, as an app's button. The driver picks the key: hold it, the app
 * shows that it sees it, OK keeps it. Off in every app until the driver turns it on.
 *
 * The keys: the body unit's list (22 E4 B4 on 0x40, a read; the reading itself is the app's), one byte a key. What is
 * proven on a car: byte 5 is the cruise control's Cancel, 00 up and 01 down; byte 2 reads FF while Cancel is held (the
 * same rocker's other side, not a press); bytes 12 to 14 read FD all the time. So FC and over is "no value", never a
 * press. No other key is named: a learned one is "Wheel key <place in the list>". The list is read only while the car
 * stands with the ignition on: a read while driving says nothing, one with the ignition off can keep the car awake.
 *
 *   const h = new Hold({ on() -> bool, key() -> key, car() -> { speed, cond, awake } | null, read() -> Promise<reply>, onHold(), log, now, from, to });
 *   setInterval(() => h.tick(), TICK_MS);
 *       onHold once per hold: while the key is still down, once it was seen down for ACT_MS, or on the release of a hold
 *       of at least 1 second; a short press stays the car's own. Where another app waits for a longer hold of the same
 *       key (Datalog's xDrive switch, 4 seconds; the table below), only on the release and only up to 3 seconds, so one
 *       hold never does both. One late or missed read is bridged (GAP_MS); a longer gap or the car moving drops the hold.
 *       h.supported false: the body unit has no such list (REFUSALS refusals in a row: one may be another app's, it
 *       names no identifier), not asked again until the next start.
 *   h.seen() -> what it sees now or did last, one English line for the settings page; h.lines() -> the same for a report,
 *       with the raw list and which places in it ever changed
 *   h.watch(new Learn(...)) / h.watch(new Try(key)) / h.watch(null)      the page that picks or tries a key; no hold acts meanwhile
 *
 *   const L = new Learn({ now });  L.feed(bytes)  L.state: see STATES  L.key when 'done'
 *   refuse(key, uses, app) -> null | 'resume' | the title of the app that has it
 *   yields(key, uses, app) -> null | the title of the app that acts on this hold instead
 *   publish(app, title, uses) / uses()      which app answers to which key, in /tmp; written at every start and change
 *
 * Node 8. No app's name but the callers' own is in here.
 */
const TICK_MS = 250;            // while the key is down or a page watches; REST_MS otherwise (the link is shared by every app)
const REST_MS = 500;
const HOLD_MS = 1000;           // from the first read that says pressed to the last one
const LONG_MS = 3000;           // longer: not ours (3 s here is at most 3.75 s of a finger, Datalog's is 4)
const ACT_MS = 1500;            // seen down this long: acted on without waiting for the release (nobody else waits for a longer hold)
const GAP_MS = 2500;            // between two reads of one hold: a busy car answered after 2.5 s (a 330i, 2026-12-23)
const REFUSALS = 3, QUIET = 3;  // refusals in a row: no such list; missed reads in a row: said on the page
const KEEP = 5;                 // holds kept for the report
const MOST_MS = 3950;           // from the last read that said not pressed to the one that says let go: surely shorter than 4 s
const IGNITION = 7, READY = [8, 10];
const NONE = 0xFC;              // FC to FF: no value

const CANCEL = { at: 5, down: [1], rest: 0 };
const RESUME_AT = 2;            // the cruise control's Resume: it can set the car moving

const isByte = (n) => typeof n === 'number' && n >= 0 && n < 256 && Math.floor(n) === n;
/** A key as saved, checked; Cancel for anything else. */
function keyOf(k) {
    if (!k || !isByte(k.at) || k.at > 63 || !isByte(k.rest) || k.rest >= NONE || !Array.isArray(k.down) || !k.down.length || k.down.length > 4 ||
        k.down.some((b) => !isByte(b) || b >= NONE || b === k.rest)) return CANCEL;
    return { at: k.at, down: k.down.slice(), rest: k.rest };
}
const isCancel = (k) => k.at === CANCEL.at && k.down.length === 1 && k.down[0] === 1;
const same = (a, b) => a.at === b.at && a.down.some((x) => b.down.indexOf(x) >= 0);
/** The name shown: only Cancel is known for certain. */
const nameOf = (k) => (isCancel(k) ? 'Cancel key' : 'Wheel key ' + (k.at + 1) + (k.down[0] > 1 ? '-' + k.down[0] : ''));

/** The list from a reply: its bytes, 'none' when the body unit has no such list, else null. */
function bytesOf(u) {
    if (u && u[0] === 0x7F && u[2] === 0x31) return 'none';
    if (!u || u[0] !== 0x62 || u[1] !== 0xE4 || u[2] !== 0xB4 || u.length < 5) return null;
    return Array.prototype.slice.call(u, 3);
}
/** true down, false up, null no value for this key. */
function pressed(k, bytes) {
    const b = bytes ? bytes[k.at] : undefined;
    if (b === undefined || b >= NONE) return null;
    return k.down.indexOf(b) >= 0;
}

/*
 * Picking a key. The list is read with nothing pressed first (REST_READS the same), then the one byte that changes and
 * goes back is the key.
 *   'rest'  let go of every key        'wait'  hold a key now        'seen'  one is down (held: long enough, let it go)
 *   'done'  key is known               'none'  nothing in WAIT_MS    'two'   more than one byte changed
 *   'stuck' it did not go back in STUCK_MS (a switch that stays, not a key)
 */
const REST_READS = 3, WAIT_MS = 10000, STUCK_MS = 8000;
class Learn {
    constructor(o) { this.now = (o && o.now) || (() => Steady.now()); this.again(); }
    again() { this.state = 'rest'; this.key = null; this.rest = null; this.n = 0; this.short = false; this.held = false; this._up(); this.since = this.now(); this.seenAt = null; }
    _up() { this.at = null; this.down = []; this.downAt = null; this.held = false; }
    get over() { return ['done', 'none', 'two', 'stuck'].indexOf(this.state) >= 0; }
    feed(bytes) {
        if (this.over || !bytes) return;
        const t = this.now();
        if (this.state === 'rest') {
            const same0 = this.rest && this.rest.length === bytes.length && this.rest.every((b, i) => b === bytes[i]);
            this.n = same0 ? this.n + 1 : 1;
            this.rest = bytes.slice();
            if (this.n >= REST_READS) { this.state = 'wait'; this.since = t; } else if (t - this.since > WAIT_MS) this.state = 'none';
            return;
        }
        const diff = [];
        for (let i = 0; i < this.rest.length; i++) if (bytes[i] !== undefined && bytes[i] !== this.rest[i] && bytes[i] < NONE && this.rest[i] < NONE) diff.push(i);
        if (diff.length > 1 || (diff.length && this.at !== null && diff[0] !== this.at)) { this.state = 'two'; return; }
        if (this.state === 'seen' && t - this.seenAt > GAP_MS) { this._up(); this.state = 'wait'; this.since = t; }
        if (diff.length) {
            const i = diff[0], b = bytes[i];
            if (this.at === null) { this.at = i; this.downAt = t; this.short = false; this.state = 'seen'; }
            if (this.down.indexOf(b) < 0) this.down.push(b);
            this.seenAt = t;
            this.held = t - this.downAt >= HOLD_MS;
            if (t - this.downAt > STUCK_MS || this.down.length > 4) this.state = 'stuck';
            return;
        }
        if (this.state === 'seen') {
            if (this.held) { this.key = { at: this.at, down: this.down.slice(), rest: this.rest[this.at] }; this.state = 'done'; return; }
            this._up(); this.short = true; this.state = 'wait'; this.since = t;
        }
        if (t - this.since > WAIT_MS) this.state = 'none';
    }
}
/** Trying the key that is set: down now, and how often it was seen. */
class Try {
    constructor(key) { this.key = key; this.down = null; this.times = 0; }
    feed(bytes) { const p = pressed(this.key, bytes); if (p && !this.down) this.times++; this.down = p; }
}

const WHY = { off: 'Now: the ignition is off, wheel keys are not read', speed: 'Now: the car\'s speed is not known, wheel keys are not read',
    moving: 'Now: the car moves, wheel keys are not read' };
const SAID = { did: 'Last: the hold was seen and done', short: 'Last: seen, but let go too soon. Hold it for 2 s',
    long: 'Last: held over 3 s, which is for Datalog\'s xDrive. Let go sooner', lost: 'Last: seen, but the car answered too late. Hold it again',
    stop: 'Last: seen, but the car moved or its ignition went off', start: 'Last: it was down already. Let go, then hold it again' };
class Hold {
    constructor(o) {
        this.o = o;
        this.now = o.now || (() => Steady.now());
        this.from = o.from || HOLD_MS; this.to = o.to || LONG_MS;
        this.supported = null;
        this.refusals = 0; this.missed = 0;
        this.stats = { ok: 0, missed: 0, refused: 0, max: 0 };
        this.holds = [];          // the last KEEP: { what, ms, at, why }
        this.list = null;         // the list as last read, and every value each place in it had (the first one first)
        this.values = [];
        this.busy = false;
        this.readAt = -Infinity;
        this.watcher = null;
        this.told = false;        // this hold is noted already
        this.reset();
    }
    /** Dropped: a hold counts only from a press seen to begin, so the rest of a dropped one never does (Datalog's 4 s). */
    reset() { this.downAt = null; this.lastDown = null; this.long = false; this.up = false; this.upAt = null; this.alone = false; }
    /** How a hold ended, once per hold: 'did', 'short', 'long', 'lost', 'stop' (why), 'start' (down before the first read). */
    note(what, why) {
        const ms = this.downAt === null ? 0 : this.lastDown - this.downAt;
        this.holds.push({ what: what, ms: ms, at: this.now(), why: why || null });
        if (this.holds.length > KEEP) this.holds.shift();
        this.told = true;
        this.o.log.info('wheel key: seen down for ' + (ms / 1000).toFixed(1) + ' s: ' + what + (why ? ' (' + why + ')' : ''));
    }
    /** Dropped with a hold under way: noted. */
    drop(what, why) { if (this.downAt !== null) this.note(what, why); this.reset(); }
    watch(w) { this.watcher = w; this.reset(); }
    /** Standing (a fresh speed of exactly 0) with the ignition on; a car that never says its state goes by awake. */
    ready() { return this.why() === null; }
    /** Why the keys are not read now: 'off' (the ignition), 'speed' (none known), 'moving'; null: they are. */
    why() {
        const c = this.o.car();
        if (!c) return 'speed';
        if (!c.awake || !(c.cond == null || c.cond === IGNITION || READY.indexOf(c.cond) >= 0)) return 'off';
        return c.speed === 0 ? null : c.speed == null ? 'speed' : 'moving';
    }
    async tick() {
        if ((!this.watcher && !this.o.on()) || this.supported === false) { this.reset(); return; }
        const why = this.why();
        if (why) { this.drop('stop', why); return; }
        if (this.busy) return;
        const t = this.now();
        if (!this.watcher && this.downAt === null && t - this.readAt < REST_MS) return;
        this.busy = true; this.readAt = t;
        let r = null;
        try { r = await this.o.read(); } catch (e) { r = null; } finally { this.busy = false; }
        this.stats.max = Math.max(this.stats.max, this.now() - t);
        this.reply(r);
    }
    reply(u) {
        const t = this.now(), bytes = bytesOf(u);
        if (bytes === 'none') {
            this.stats.refused++;
            if (++this.refusals < REFUSALS) return;
            this.supported = false; this.reset();
            this.o.log.info('wheel key: this car\'s body unit does not list the wheel\'s keys');
            return;
        }
        if (bytes) { this.supported = true; this.refusals = 0; this.missed = 0; this.stats.ok++; this.keep(bytes); }
        else { this.missed++; this.stats.missed++; }
        if (this.watcher) { this.reset(); if (bytes && this.ready()) this.watcher.feed(bytes); return; }
        if (!this.o.on()) { this.reset(); return; }
        const why = this.why();
        if (why) { this.drop('stop', why); return; }
        const last = this.lastDown !== null ? this.lastDown : this.upAt;
        if (last !== null && t - last > GAP_MS) this.drop('lost');
        if (!bytes) return;
        const key = this.o.key(), down = pressed(key, bytes);
        if (down === null) { this.drop('lost'); return; }
        if (down) {
            if (!this.up) { if (!this.told) this.note('start'); return; }
            if (this.downAt === null) { this.downAt = t; this.alone = !uses().some((u) => same(u.key, key) && u.from >= this.to); }
            this.lastDown = t;
            if (this.alone) {
                if (t - this.downAt >= Math.max(ACT_MS, this.from)) { this.note('did'); this.reset(); this.o.onHold(); }
                return;
            }
            if (t - this.downAt > this.to) this.long = true;
            return;
        }
        const held = this.downAt === null ? 0 : this.lastDown - this.downAt, over = !this.alone && (this.long || t - this.upAt >= MOST_MS), ours = held >= this.from && !over;
        if (this.downAt !== null) this.note(ours ? 'did' : over ? 'long' : 'short');
        this.reset(); this.up = true; this.upAt = t; this.told = false;
        if (ours) this.o.onHold();
    }
    keep(bytes) {
        this.list = bytes;
        bytes.forEach((b, i) => { const v = this.values[i] || (this.values[i] = []); if (v.length < 5 && v.indexOf(b) < 0) v.push(b); });
    }
    seen() {
        if (this.supported === false) return 'This car does not list its wheel keys';
        const why = this.why();
        if (why) return WHY[why];
        if (this.missed >= QUIET) return 'Now: the car does not answer about its wheel keys';
        if (this.downAt !== null) return 'Now: the key is seen, keep holding it';
        const h = this.holds[this.holds.length - 1];
        return h ? SAID[h.what] : this.up ? 'Now: ready, no press of this key seen yet' : 'Now: asking the car for its wheel keys';
    }
    lines() {
        const k = this.o.key(), s = this.stats, t = this.now(), hx = (b) => ('0' + b.toString(16).toUpperCase()).slice(-2);
        const out = ['Wheel key ' + (k.at + 1) + ' (' + hx(k.rest) + ' to ' + k.down.map(hx).join(' ') + '): ' + (this.supported === false ? 'no list' : this.why() || 'ready') +
            ', reads ' + s.ok + ' ok ' + s.missed + ' missed ' + s.refused + ' refused, max ' + Math.round(s.max) + ' ms'];
        out.push('Holds: ' + (this.holds.length ? this.holds.slice().reverse().map((h) => (h.ms / 1000).toFixed(1) + ' s ' + h.what + (h.why ? ' ' + h.why : '') + ' ' + Math.round((t - h.at) / 1000) + ' s ago').join(', ') : 'none seen'));
        if (this.list) {
            out.push('Key list: ' + this.list.map(hx).join(' '));
            const ch = this.values.map((v, i) => (v.length > 1 ? (i + 1) + ': ' + v.map(hx).join('/') : null)).filter((x) => x);
            out.push('Keys changed: ' + (ch.length ? ch.join(', ') : 'none'));
        }
        return out;
    }
}

/* ---------- which app answers to which key ---------- */
// /tmp in the car; on a Windows PC the user's temp folder, never a folder at the root of the drive (as lib/battshare.js)
let winTmp = null;
const tmpDir = () => {
    if (process.env.P96_TMP) return process.env.P96_TMP;
    if (process.platform !== 'win32') return '/tmp';
    if (!winTmp) { winTmp = require('path').join(require('os').tmpdir(), 'p96-garage'); try { require('fs').mkdirSync(winTmp); } catch (e) { /* there already */ } }
    return winTmp;
};
const PRE = 'p96-wheelkey-';
/** use = [{ key, from, to }] (ms of the hold); an empty list takes the app off the table. True when written. */
function publish(app, title, use, o) {
    const fs = (o && o.fs) || require('fs'), file = require('path').join((o && o.tmp) || tmpDir(), PRE + app + '.json'), tmp = file + '.' + process.pid + '.tmp';
    try {
        if (!use || !use.length) { try { fs.unlinkSync(file); } catch (e) { /* not there */ } return true; }
        fs.writeFileSync(tmp, JSON.stringify({ v: 1, app: app, title: title, uses: use }), { mode: 0o644 });
        try { fs.chmodSync(tmp, 0o644); } catch (e) { /* the umask's mode stays */ }
        fs.renameSync(tmp, file);
        return true;
    } catch (e) { try { fs.unlinkSync(tmp); } catch (e2) { /* not there */ } return false; }
}
/** Every app's: [{ app, title, key, from, to }]. */
function uses(o) {
    const fs = (o && o.fs) || require('fs'), dir = (o && o.tmp) || tmpDir(), out = [];
    let names = [];
    try { names = fs.readdirSync(dir).filter((n) => n.indexOf(PRE) === 0 && /\.json$/.test(n)); } catch (e) { return out; }
    names.forEach((n) => {
        try {
            const j = JSON.parse(fs.readFileSync(require('path').join(dir, n), 'utf8'));
            if (!j || j.v !== 1 || typeof j.app !== 'string' || !Array.isArray(j.uses)) return;
            j.uses.forEach((u) => { if (u && u.key) out.push({ app: j.app, title: String(j.title || j.app), key: keyOf(u.key), from: Number(u.from) || 0, to: Number(u.to) || Infinity }); });
        } catch (e) { /* half written or not ours */ }
    });
    return out;
}
/**
 * Why this key cannot be this app's: 'resume', or the other app's title. Cancel alone may serve two apps, when their
 * holds are of different length (Exhaust 1 to 3 s, Datalog 4 s).
 */
function refuse(key, table, app, from, to) {
    if (key.at === RESUME_AT) return 'resume';
    const f = from || HOLD_MS, l = to || LONG_MS;
    const other = (table || []).filter((u) => u.app !== app && same(u.key, key) && !(isCancel(key) && (u.from > l || u.to < f)))[0];
    return other ? other.title : null;
}

/**
 * The title of another app that answers to the same hold, when this one is to keep still, else null. Two apps can each be
 * switched on with Cancel, which both start with: the first by its id acts, the other says so and waits for another key.
 */
const yields = (key, table, app, from, to) => refuse(key, (table || []).filter((u) => u.app < app), app, from, to);

module.exports = { Hold, Learn, Try, CANCEL, keyOf, isCancel, same, nameOf, bytesOf, pressed, publish, uses, refuse, yields, TICK_MS, REST_MS, HOLD_MS, LONG_MS, ACT_MS, GAP_MS, MOST_MS, REFUSALS, WAIT_MS, STUCK_MS, REST_READS };
