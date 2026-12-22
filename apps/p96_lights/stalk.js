// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/*
 * stalk.js - Lights: the high beam flashes started from the stalk, parked only (owner yes 2026-12-08, Q21 item 2).
 *
 * N quick pulls of the flasher (2 to 5) while parked start the Flash show; holding the stalk 2 s while it flashes
 * stops it. The input is the car's own status of the flasher (Vehicle2 statusLightStatus.statusMainBeam_headlightFlasher,
 * on 1, off 0), fed here as it comes; nothing here writes.
 *   - a pull is on for at most PULL_MS; a longer one is the beam held, not a pull, and resets the count
 *   - the first pull of a set needs the beam off for QUIET_MS before it; each next one starts within GAP_MS of the last
 *   - nothing counts for COOL_MS after a set or after a run ends
 *   - while flashing the signal follows the flashes, so the stop is the stalk held o.hold (HOLD_MS), or three times the
 *     longest the flashes alone kept it on, whichever is longer. The flashes last 150 ms at most: a run of LEARN_MS or more
 *     is the hand, let go too soon, and does not make the next hold longer
 *
 *   const s = new Stalk({ pulls: 3 });
 *   s.feed(on, t)       -> 'start' when a set is complete, 'stop' while running when the stalk is held, else null
 *   s.running(on, t)    tell it a run started (true) or ended (false)
 *   s.seen()            how the signal looked during the run, for the log, or null
 *
 * Beams: the stalk from two signals. An XM leaves its flasher status off when the stalk is pulled and only switches its
 * main beam (Light.LampExterior2.controlFunctionMainBeam); so the main beam counts until the flasher has come on once.
 *   const b = new Beams();  b.flasher(on) / b.main(raw) -> on now
 */
const PULL_MS = 1500, QUIET_MS = 1000, GAP_MS = 1200, COOL_MS = 2000, HOLD_MS = 2000, LEARN_MS = 1000;

/** controlFunctionMainBeam, a name or its number -> on, off, or null (not said). */
function mainOn(raw) {
    const x = raw && typeof raw === 'object' ? (raw.name !== undefined ? raw.name : raw.value) : raw;
    if (x === 1 || x === 'OFF_MAB') return false;
    return /^ON_MAB/.test(String(x)) || [2, 5, 6, 7].indexOf(x) >= 0 ? true : null;
}

class Beams {
    constructor() { this.f = false; this.m = null; this.usesFlasher = false; }
    /** -> true when the flasher took over from the main beam just now (the pull counted by the main beam is the same one). */
    flasher(on) { const first = !!on && !this.usesFlasher; this.f = !!on; if (on) this.usesFlasher = true; return first && this.m !== null; }
    main(raw) { const v = mainOn(raw); if (v !== null) this.m = v; }
    get on() { return this.usesFlasher || this.m === null ? this.f : this.m; }
}

class Stalk {
    constructor(o) {
        o = o || {};
        this.pulls = Math.max(2, Math.min(5, o.pulls || 3));
        this.hold = o.hold >= 500 && o.hold <= HOLD_MS ? o.hold : HOLD_MS;
        this.on = false; this.since = null;      // the flasher's state and when it changed
        this.n = 0; this.lastEnd = null;         // pulls counted, when the last one ended
        this.coolUntil = 0; this.run = false; this.longestFlash = 0;
    }
    running(on, t) {
        if (on) this.look = { reads: 0, ons: 0, longest: 0 };
        this.run = !!on; this.n = 0; this.longestFlash = 0;
        if (!on) this.coolUntil = t + COOL_MS;
    }
    get holdNow() { return Math.max(this.hold, 3 * this.longestFlash); }
    seen() { const k = this.look; return k && k.reads ? 'on in ' + Math.round(100 * k.ons / k.reads) + ' % of ' + k.reads + ' reads, longest ' + (k.longest / 1000).toFixed(1) + ' s, hold needed ' + (this.holdNow / 1000).toFixed(1) + ' s' : null; }
    /** Forget the pulls counted (the other signal took over within one). */
    fresh() { this.n = 0; this.lastEnd = null; }
    feed(on, t) {
        on = !!on;
        if (this.run) { this.look.reads++; if (on) { this.look.ons++; if (this.on && this.since != null) this.look.longest = Math.max(this.look.longest, t - this.since); } }
        if (on === this.on) {
            // held on while a run flashes: long enough is the driver asking it to stop
            if (on && this.run && this.since != null && t - this.since >= this.holdNow) { this.since = t; return 'stop'; }
            return null;
        }
        const was = this.since, prev = this.on;
        this.on = on; this.since = t;
        if (this.run) {
            if (!on && prev && was != null && t - was < Math.min(LEARN_MS, this.hold)) this.longestFlash = Math.max(this.longestFlash, t - was);
            return null;
        }
        if (t < this.coolUntil) { this.n = 0; return null; }
        if (on) {
            // the start of a pull: the first needs quiet before it, the next ones come soon after the last
            // (was: when the beam went off; null: off since we started listening, which counts as quiet)
            if (this.n > 0 && (this.lastEnd == null || t - this.lastEnd > GAP_MS)) this.n = 0;
            this.pullFrom = this.n === 0 && was != null && t - was < QUIET_MS ? null : t;
            return null;
        }
        // the end of a pull
        if (this.pullFrom == null || t - this.pullFrom > PULL_MS) { this.n = 0; this.lastEnd = null; return null; }
        this.n++; this.lastEnd = t;
        if (this.n >= this.pulls) { this.n = 0; this.lastEnd = null; this.coolUntil = t + COOL_MS; return 'start'; }
        return null;
    }
}

module.exports = { Stalk, Beams, mainOn, LEARN_MS, PULL_MS, QUIET_MS, GAP_MS, COOL_MS, HOLD_MS };
