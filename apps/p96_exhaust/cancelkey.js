// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
const Steady = (function () { try { return require('./kit/steady'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require('../../kit/runtime/steady'); } })();   // a clock that never goes back
/**
 * The exhaust flap on the cruise control's Cancel key (I505). Settings, Flap by Cancel hold, Off by default: while it
 * is Off the key is not read and nothing is sent.
 *
 * The key: the body unit's list of the wheel's keys (22 E4 B4 on 0x40, a read; exlink.js readKey), byte 5 is Cancel, 01
 * while pressed, as Datalog's xDrive hold reads it (apps/p96_datalog/xdrive.js, F366). Read only while the car stands
 * with the ignition on: a read while driving says nothing, one with the ignition off can keep the car awake.
 *
 * It acts on the release, when the key was down for 1 to 3 seconds: a short press stays the cruise control's own, and
 * a hold of 4 seconds is Datalog's xDrive switch, so one hold never does both. A missed read, a wait of more than
 * GAP_MS between two reads or the car moving drops the hold: nothing is set. While another app writes to the car (Lights
 * with a moving colour) every read waits up to 1 s for it (link_claim.js), so the key is seen about once a second: a hold
 * still counts then, but only when the time since the key was last seen up is under Datalog's 4 s.
 */
const CANCEL_AT = 5;            // in the data after 62 E4 B4
const TICK_MS = 250;            // while the key is down; REST_MS while it is not (the link is shared by every app)
const REST_MS = 500;
const HOLD_MS = 1000;           // from the first read that says pressed to the last one
const LONG_MS = 3000;           // longer: not ours (3 s here is at most 3.75 s of a finger, Datalog's is 4)
const GAP_MS = 1500;
const MOST_MS = 3950;           // from the last read that said not pressed to the one that says let go: surely shorter than 4 s
const IGNITION = 7, READY = [8, 10];

const ACTIONS = ['toggle', 'openclose'];
/** What the setting does, or null: Off, or anything it does not know. */
const actionOf = (x) => (ACTIONS.indexOf(x) >= 0 ? x : null);
/** The flap mode a hold sets, from the one it is in. */
const nextMode = (action, cur) => (cur === 'OPEN' ? (action === 'openclose' ? 'CLOSED' : 'AUTO') : 'OPEN');

class CancelKey {
    /** o: { action() -> 'toggle' | 'openclose' | null, car() -> { speed (km/h, fresh, or null), cond (vehicle state or null), awake } or null, read() -> Promise<reply>, onHold(action), log, now } */
    constructor(o) {
        this.o = o;
        this.now = o.now || (() => Steady.now());
        this.supported = null;          // false: the body unit has no such list, not asked again until the next start
        this.busy = false;
        this.readAt = -Infinity;
        this.reset();
    }
    /** Dropped: a hold counts only from a press seen to begin, so the rest of a dropped one never does (Datalog's 4 s). */
    reset() { this.downAt = null; this.lastDown = null; this.long = false; this.up = false; this.upAt = null; }
    /** Standing (a fresh speed of exactly 0) with the ignition on; a car that never says its state goes by awake. */
    ready() {
        const c = this.o.car();
        if (!c || c.speed !== 0 || !c.awake) return false;
        return c.cond == null || c.cond === IGNITION || READY.indexOf(c.cond) >= 0;
    }
    async tick() {
        if (!actionOf(this.o.action()) || this.supported === false || !this.ready()) { this.reset(); return; }
        if (this.busy) return;
        const t = this.now();
        if (this.downAt === null && t - this.readAt < REST_MS) return;
        this.busy = true; this.readAt = t;
        let r = null;
        try { r = await this.o.read(); } catch (e) { r = null; } finally { this.busy = false; }
        this.reply(r);
    }
    reply(u) {
        const action = actionOf(this.o.action()), t = this.now();
        if (!action || !this.ready()) { this.reset(); return; }
        if (u && u[0] === 0x7F && u[2] === 0x31) {
            this.supported = false; this.reset();
            this.o.log.info('Cancel hold: this car\'s body unit does not list the wheel\'s keys');
            return;
        }
        if (!u || u[0] !== 0x62 || u[1] !== 0xE4 || u[2] !== 0xB4 || u.length <= 3 + CANCEL_AT) { this.reset(); return; }
        this.supported = true;
        if (this.lastDown !== null && t - this.lastDown > GAP_MS) this.reset();
        if (u[3 + CANCEL_AT] === 0x01) {
            if (!this.up) return;
            if (this.downAt === null) this.downAt = t;
            this.lastDown = t;
            if (t - this.downAt > LONG_MS) this.long = true;
            return;
        }
        const held = this.downAt === null ? 0 : this.lastDown - this.downAt, ours = held >= HOLD_MS && !this.long && t - this.upAt < MOST_MS;
        this.reset(); this.up = true; this.upAt = t;
        if (ours) this.o.onHold(action);
    }
}

module.exports = { CancelKey, actionOf, nextMode, TICK_MS, REST_MS, HOLD_MS, LONG_MS, GAP_MS, MOST_MS };
