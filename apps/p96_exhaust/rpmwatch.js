// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * rpmwatch.js - does the car go quiet about its engine speed while the engine runs (I490, F275)?
 *
 * The car sends the engine speed when it changes. After QUIET_MS without one the flap's rules treat it as unknown and
 * let go. Whether a real car ever idles that long without a new value is not known, so this writes it to the log and
 * changes nothing else: once per quiet stretch it reads the car's own value a single time and logs it, then logs how
 * long the stretch was. Its answer never reaches the rules or the page.
 *
 *   const w = new RpmWatch({ read: () => Promise<raw>, log, now });
 *   w.got(rpm)             each engine speed that arrived
 *   w.tick(heard)          once a second; heard: the car's speed is fresh, so the car itself is still talking
 */
const QUIET_MS = 5000, MOST = 20;

class RpmWatch {
    constructor(o) { this.o = o; this.last = null; this.at = 0; this.quiet = false; this.n = 0; }
    got(rpm) {
        const t = this.o.now();
        if (this.quiet) this.o.log.info('engine speed: back after ' + ((t - this.at) / 1000).toFixed(1) + ' s, now ' + Math.round(rpm) + ' rpm');
        this.quiet = false; this.last = rpm; this.at = t;
    }
    tick(heard) {
        if (this.quiet || !heard || !(this.last > 0) || this.n >= MOST || this.o.now() - this.at <= QUIET_MS) return null;
        this.quiet = true; this.n++;
        const was = Math.round(this.last), say = (s) => this.o.log.info('engine speed: nothing sent for ' + QUIET_MS / 1000 + ' s, last ' + was + ' rpm; the car\'s own value: ' + s);
        let p;
        try { p = Promise.resolve(this.o.read()); } catch (e) { p = Promise.reject(e); }
        return p.then((x) => say(x === undefined ? 'none' : JSON.stringify(x)), (e) => say('no answer (' + (e && e.message ? e.message : e) + ')'));
    }
}

module.exports = { RpmWatch, QUIET_MS, MOST };
