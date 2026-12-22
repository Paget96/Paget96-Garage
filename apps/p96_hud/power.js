// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * A live mark on a full pedal pull when the engine gives clearly less torque than on an earlier pull of this drive in
 * the same gear and at the same revs (T588, I469). Only the car's own values: the accelerator ('pedal' group), the gear,
 * the revs and the engine torque; nothing is guessed when one is missing.
 *
 *   const p = new PullWatch();
 *   p.feed(t, { pedal, gear, rpm, torque, warm })   each car sample; warm: the warm-up model lets the full revs
 *   p.air(celsius)                                  the intake air as the engine unit just said it (main.js asks once
 *                                                    as a pull starts); used for AIR_MS, never guessed
 *   p.pulling() -> true while a full pull runs
 *   p.view(t) -> null | { pct, why }                the torque this much under the earlier pulls', shown with the
 *                                                    pull and HOLD_MS after it; why: 'air' or absent
 *   p.reset()                                        the drive ended: the earlier pulls are forgotten
 *
 * A full pull: the pedal at FULL % or more, a forward gear, the revs at MIN_RPM or more and the engine warm (a cold
 * engine gives less on purpose). Its first SETTLE_MS are left out (the boost builds). The torque is kept per gear and
 * BIN_RPM of revs, the best of each earlier pull; the pull now is compared only with what earlier pulls gave, so it never
 * measures itself. The mark comes after LOW_MS of samples each more than DROP under the earlier best at their revs.
 * Why (I482): 'air' when the intake air of this pull is HOT_AIR °C or more over the intake air of the earlier pull that
 * gave the best torque at these revs, both read from the engine unit; with either one unknown no reason is said. Fuel
 * and faults are not told apart.
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const FULL = 95, MIN_RPM = 2000, SETTLE_MS = 500, BIN_RPM = 250, DROP = 0.15, LOW_MS = 1000, HOLD_MS = 3000, MIN_SEEN = 3, HOT_AIR = 15, AIR_MS = 30000;
const isNum = (x) => typeof x === 'number' && isFinite(x);

class PullWatch {
    constructor() { this.reset(); }
    reset() {
        this.ref = {};       // 'gear|bin' -> { best, n }: earlier pulls
        this.cur = null;     // the pull now: { from, bins: { key: { best, n } }, lowFrom, pct }
        this.shownTo = 0;
        this.lastPct = null;
        this.lastWhy = null;
        this.airV = null; this.airT = -Infinity; this.lastT = 0;
    }
    /** The intake air, °C, as just read; a value that is no temperature is dropped. */
    air(c) { if (isNum(c) && c >= -40 && c <= 150) { this.airV = c; this.airT = this.lastT; } }
    pulling() { return this.cur !== null; }
    feed(t, d) {
        const x = d || {};
        if (isNum(t)) this.lastT = t;
        const full = isNum(x.pedal) && x.pedal >= FULL && isNum(x.gear) && x.gear >= 1 && x.gear <= 10 &&
            isNum(x.rpm) && x.rpm >= MIN_RPM && isNum(x.torque) && x.warm === true;
        if (!full) { this.end(t); return; }
        if (!this.cur) this.cur = { from: t, gear: x.gear, bins: {}, lowFrom: null, pct: null, air: null };
        // a shift ends one pull and starts the next
        if (x.gear !== this.cur.gear) { this.end(t); this.cur = { from: t, gear: x.gear, bins: {}, lowFrom: null, pct: null, air: null }; }
        if (this.airV !== null && t - this.airT <= AIR_MS && this.airT >= this.cur.from - AIR_MS) this.cur.air = this.airV;
        if (t - this.cur.from < SETTLE_MS) return;
        const key = x.gear + '|' + Math.round(x.rpm / BIN_RPM);
        const b = this.cur.bins[key] || (this.cur.bins[key] = { best: -Infinity, n: 0 });
        b.best = Math.max(b.best, x.torque); b.n++;
        const r = this.ref[key];
        if (r && r.n >= MIN_SEEN && r.best > 0 && x.torque < r.best * (1 - DROP)) {
            if (this.cur.lowFrom === null) this.cur.lowFrom = t;
            const pct = Math.round((1 - x.torque / r.best) * 100);
            if (t - this.cur.lowFrom >= LOW_MS) {
                this.cur.pct = pct; this.lastPct = pct; this.shownTo = t + HOLD_MS;
                this.lastWhy = isNum(this.cur.air) && isNum(r.air) && this.cur.air - r.air >= HOT_AIR ? 'air' : null;
            }
        } else this.cur.lowFrom = null;
        if (this.cur.pct !== null) this.shownTo = t + HOLD_MS;
    }
    /** The pull ended: what it gave joins the earlier pulls. */
    end(t) {
        if (!this.cur) return;
        const bins = this.cur.bins, air = isNum(this.cur.air) ? this.cur.air : null;
        Object.keys(bins).forEach((k) => {
            const r = this.ref[k] || (this.ref[k] = { best: -Infinity, n: 0, air: null });
            // the intake air belongs to the pull that gave the best torque here
            if (bins[k].best > r.best) { r.best = bins[k].best; r.air = air; }
            r.n += bins[k].n;
        });
        this.cur = null;
    }
    view(t) {
        if (this.lastPct === null || t > this.shownTo) return null;
        return this.lastWhy ? { pct: this.lastPct, why: this.lastWhy } : { pct: this.lastPct };
    }
}

module.exports = { PullWatch, FULL, MIN_RPM, SETTLE_MS, BIN_RPM, DROP, LOW_MS, HOLD_MS, MIN_SEEN, HOT_AIR, AIR_MS };
