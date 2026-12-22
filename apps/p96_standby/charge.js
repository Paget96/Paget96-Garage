// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * One charge of the high-voltage battery, from its first reading to its last: what the Charging page shows as added
 * since the charge began. Pure logic; the values are the Electric app's (lib/engine.js electricShare):
 *
 *   feed(t, el, odo)  el { soc, range, charging }, or null while Electric says nothing; odo the odometer in km or null
 *   cur               { t0, soc0, range0, t, soc, range, odo, on } of the charge under way (on) or the last one, or null
 *   added()           { soc, range, ms } since it began, or null; range null when the car gave none at either end
 *
 * The head unit sleeps through most of a charge at home. So a charge goes on over a gap: a short one always, a long one
 * only when the car charged on both sides of it, its odometer did not move and the battery did not lose charge.
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const isNum = (v) => typeof v === 'number' && isFinite(v);
const SHORT_MS = 10 * 60000;      // a charger that pauses, the plug set again
const LONG_MS = 24 * 3600000;
const ODO_WAIT_MS = 60000;
const DROP = 1;                   // %: the charge figure can step back by one while it charges

class Charge {
    constructor(saved) {
        this.cur = null; this.dirty = false; this.waitT = null;
        const s = saved;
        if (s && isNum(s.t0) && isNum(s.t) && isNum(s.soc0) && isNum(s.soc)) this.cur = s;
    }
    /** The same charge still, or a new one? */
    joins(t, el, odo) {
        const c = this.cur;
        if (!c || t < c.t || el.soc < c.soc - DROP) return false;
        if (isNum(c.odo) && isNum(odo) && odo !== c.odo) return false;
        if (t - c.t <= SHORT_MS) return true;
        return c.on && isNum(c.odo) && isNum(odo) && t - c.t <= LONG_MS;
    }
    feed(t, el, odo) {
        // no word from Electric says nothing about the charge
        if (!el || !isNum(el.soc)) return;
        const c = this.cur;
        if (!el.charging) {
            if (c && c.on) { c.on = false; this.dirty = true; }
            return;
        }
        // just awake after a long gap: the odometer decides whether it is the same charge, and comes a moment later
        if (c && c.on && isNum(c.odo) && !isNum(odo) && t - c.t > SHORT_MS && t - c.t <= LONG_MS) {
            if (this.waitT === null || t < this.waitT) this.waitT = t;
            if (t - this.waitT < ODO_WAIT_MS) return;
        }
        this.waitT = null;
        if (!this.joins(t, el, odo)) {
            const r = isNum(el.range) ? el.range : null;
            this.cur = { t0: t, soc0: el.soc, range0: r, t: t, soc: el.soc, range: r, odo: isNum(odo) ? odo : null, on: true };
            this.dirty = true;
            return;
        }
        c.t = t; c.soc = el.soc; c.on = true;
        if (isNum(el.range)) { c.range = el.range; if (c.range0 === null) c.range0 = el.range; }
        if (isNum(odo)) c.odo = odo;
        this.dirty = true;
    }
    added() {
        const c = this.cur;
        if (!c) return null;
        return { soc: Math.max(0, c.soc - c.soc0), range: isNum(c.range) && isNum(c.range0) ? Math.max(0, c.range - c.range0) : null, ms: c.t - c.t0 };
    }
    toJSON() { return this.cur; }
}

/** The demo's charge: begun a while ago, going on now with el's own figures. */
function demo(t, el) {
    const c = new Charge();
    c.feed(t - 95 * 60000, { soc: el.soc - 27, range: isNum(el.range) ? Math.round(el.range * (el.soc - 27) / el.soc) : null, charging: true }, 100);
    c.cur.t = t; c.cur.soc = el.soc; c.cur.range = isNum(el.range) ? el.range : null;
    return c;
}
module.exports = { Charge, demo, SHORT_MS, LONG_MS };
