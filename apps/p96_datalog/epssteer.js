// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
const Steady = (function () { try { return require('./kit/steady'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require('../../kit/runtime/steady'); } })();   // a clock that never goes back
/**
 * epssteer.js - the steering pinion's angle from the electric power steering (T745, I397), a second source beside the
 * car's own steering angle on the Steering page. Reads only (the kit's readonly-diag.js through xdlink.js): nothing is
 * written.
 *
 * While the Steering page is on the screen, every POLL_MS: 22 DB 57 to the EPS (0x30). The reply's data is 7 bytes: a
 * signed 32 bit angle in 1/100 degree, a signed 16 bit rate in degrees a second, and a state byte; the values count only
 * with state 3. From one upstream app on a 0F2580 EPS; not seen on a car of ours, so the page marks it as not confirmed.
 * A unit that never gave a value: refused MISSES times, it is not asked again this start; silent (asleep) or busy
 * MISSES times in a row, it is asked again every AGAIN_MS, so a unit that wakes later is still found.
 *
 *   const e = new EpsSteer({ link, now, log });
 *   e.poll(shown)     one step while the page is shown
 *   e.view()          { deg (+ as the EPS counts), rate deg/s, gaveUp } (deg and rate null when none is fresh)
 *
 * Node 8.
 */
const EPS = 0x30, DID = 0xDB57;
const POLL_MS = 500;
const MISSES = 3;
const AGAIN_MS = 30000;          // a silent unit is asked again this often
const HOLD_MS = 3000;            // the last good angle is shown this long
const VALID = 3;

const s16 = (u, i) => { const r = (u[i] << 8) | u[i + 1]; return r & 0x8000 ? r - 0x10000 : r; };
const s32 = (u, i) => ((u[i] << 24) | (u[i + 1] << 16) | (u[i + 2] << 8) | u[i + 3]);   // a JS bit op is signed 32 bit

/** 62 DB 57 <7 bytes> -> { deg, rate } or null (not this reply, not state 3, or out of reach of a steering rack). */
function parse(uds) {
    if (!uds || uds.length < 10 || uds[0] !== 0x62 || uds[1] !== 0xDB || uds[2] !== 0x57) return null;
    if (uds[9] !== VALID) return null;
    const deg = s32(uds, 3) / 100, rate = s16(uds, 7);
    if (Math.abs(deg) > 900 || Math.abs(rate) > 3000) return null;
    return { deg, rate };
}

class EpsSteer {
    /** opts: { link: () => Promise<{ available, read(target, did) }>, now?, log? } */
    constructor(opts) {
        this.linkFn = opts.link;
        this.now = opts.now || (() => Steady.now());
        this.log = opts.log || { info() {}, warn() {} };
        this.link = null;
        this.busy = false;
        this.nextPoll = 0;
        this.misses = 0;          // in a row, without a usable answer
        this.refusals = 0;        // answers that say no (not busy)
        this.seen = false;
        this.last = null;
        this.at = 0;
    }

    get gaveUp() { return !this.seen && this.refusals >= MISSES; }

    async poll(shown) {
        if (!shown || this.busy || this.gaveUp || this.now() < this.nextPoll) return;
        this.busy = true;
        this.nextPoll = this.now() + POLL_MS;
        try {
            if (!this.link) this.link = await this.linkFn();
            const l = this.link && this.link.available !== false ? this.link : null;
            if (!l) return;
            let u = null;
            try { u = await l.read(EPS, DID); } catch (e) { u = null; }
            const r = parse(u);
            if (!r) {
                if (this.seen) return;
                if (u && u[0] === 0x7F && u[2] !== 0x21 && u[2] !== 0x78) this.refusals++;
                if (++this.misses >= MISSES) this.nextPoll = this.now() + AGAIN_MS;
                if (this.refusals === MISSES) this.log.info('steering: the EPS gives no pinion angle (22 DB 57), not asked again this start');
                return;
            }
            this.misses = 0; this.seen = true;
            this.last = r; this.at = this.now();
        } catch (e) { this.link = null; } finally { this.busy = false; }
    }

    view() {
        const ok = this.last && this.now() - this.at < HOLD_MS;
        return { deg: ok ? this.last.deg : null, rate: ok ? this.last.rate : null, gaveUp: this.gaveUp };
    }
}

module.exports = { EpsSteer, parse, EPS, DID, POLL_MS, MISSES, AGAIN_MS, HOLD_MS };
