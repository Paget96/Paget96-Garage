// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * A plug-in hybrid (or an electric car) on the HUD (T799, I36, I465): the battery's charge, the driving mode, and, while
 * the engine is off, EV with the electric power in place of the revs. Read only, and only while the setting is on.
 *   which car  the Electric app's shared file says plug-in or electric, or the driving mode is one only a plug-in hybrid
 *              has. Without either nothing shows: a mild hybrid coasting with its engine off is not an EV
 *   charge     Electric's own reading while it is fresh, else the car's (Efficiencytainment2 statusChargeOfBatteryHybrid)
 *   power      the cluster's eDRIVE needle (Efficiencytainment2 statusPowerRelativHybrid): electric drive and
 *              recuperation, each in percent of its most, sent as it moves and asked again every few seconds
 *   kW         the pack's voltage times its current as Electric read them (lib/battshare.js), under 3 s old; which way
 *              it flows is the needle's word, so no sign has to be learned here
 *
 *   const h = new Hybrid(log, { share: () => electricShare or null, batt: () => BattShare.take() or null })
 *   h.power(value, now)  h.charge(value, now)  h.reset()       now: a steady clock, ms
 *   h.view(now, { rpm, mode }) -> null | { soc, mode, ev, drive, regen, kw }     an unknown value is null
 *
 * Tried with recorded values only, on no hybrid of ours. Node 8: no optional chaining, no object spread, no class fields.
 */
const NEEDLE_MS = 12000, SOC_MS = 60000, OFF_MS = 3000, FILES_MS = 1000, POLL_MS = 5000;
const isNum = (x) => typeof x === 'number' && isFinite(x);
// the car's names or numbers for its modes, in the words the car itself uses (as apps/p96_electric/model.js)
const PHEV_MODES = { 15: 'SPORT', 16: 'SPORT', 17: 'HYBRID', 18: 'HYBRID ECO', 19: 'HYBRID', 20: 'ELECTRIC', 21: 'ELECTRIC', 22: 'BATTERY', 23: 'SPORT+', 28: 'BOOST',
    PHEV_SPORT_STANDARD: 'SPORT', PHEV_SPORT_INDIVIDUAL: 'SPORT', PHEV_HYBRID_STANDARD: 'HYBRID', PHEV_HYBRID_ECO: 'HYBRID ECO', PHEV_HYBRID_COMFORT: 'HYBRID',
    PHEV_ELECTRIC_STANDARD: 'ELECTRIC', PHEV_ELECTRIC_INDIVIDUAL: 'ELECTRIC', PHEV_BATTERYCONTROL: 'BATTERY', PHEV_SPORT_PLUS: 'SPORT+', BOOST: 'BOOST' };
const MODES = { 1: 'SPORT', 2: 'SPORT+', 3: 'SPORT', 4: 'COMFORT', 5: 'COMFORT+', 6: 'COMFORT', 7: 'ECO PRO', 8: 'ECO PRO+', 9: 'ECO PRO', 10: 'ADAPTIVE',
    SPORT_DYNAMIC: 'SPORT', SPORT_EXPERT: 'SPORT+', COMFORT: 'COMFORT', ADAPTIVE: 'ADAPTIVE', ECO_PRO_EFFICIENT: 'ECO PRO' };
const own = (o, k) => (k !== null && k !== undefined && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null);
/** The mode's word for the HUD, or null (starting up, or not known). */
const modeWord = (raw) => own(PHEV_MODES, raw) || own(MODES, raw);

/** The first object in v (itself, a list, or a list in a field) that has key, or null. */
function withKey(v, key) {
    if (!v || typeof v !== 'object') return null;
    if (v[key] !== undefined) return v;
    const lists = Array.isArray(v) ? v : Object.keys(v).map((k) => v[k]);
    for (const x of lists) { const y = x && typeof x === 'object' ? withKey(x, key) : null; if (y) return y; }
    return null;
}
/** A share of the needle in percent, or null (255 and up: the car has none). Over 100 is the needle's boost. */
const shareOf = (x) => { const n = Number(x); return x !== null && x !== undefined && x !== '' && isFinite(n) && n >= 0 && n <= 254 ? n : null; };

class Hybrid {
    constructor(log, src) { this.log = log; this.src = src || {}; this.said = {}; this.kind = null; this.reset(); }
    /** The car is gone: its values too. Which car it is stays. */
    reset() { this.needle = null; this.carSoc = null; this.stopped = null; this.files = null; }
    power(v, now) {
        const e = withKey(v, 'displayActualValuePowerRelativeDrivingElectric') || withKey(v, 'displayActualValuePowerRelativeRecuperation');
        if (!e) return;
        const d = shareOf(e.displayActualValuePowerRelativeDrivingElectric), r = shareOf(e.displayActualValuePowerRelativeRecuperation);
        this._say('needle', 'eDRIVE needle: drive ' + d + ', recuperation ' + r);
        if (d === null && r === null) return;
        this.needle = { drive: d || 0, regen: r || 0, at: now };
    }
    charge(v, now) {
        const e = withKey(v, 'displayChargingConditionHighVoltageStorage');
        if (!e) return;
        const n = Number(e.displayChargingConditionHighVoltageStorage);
        this._say('charge', 'the car\'s charge: raw ' + n);
        // 0 to 200 in half percent, 255: none
        if (isFinite(n) && n >= 0 && n <= 200) this.carSoc = { soc: n / 2, at: now };
    }
    _files(now) {
        if (this.files && now - this.files.at < FILES_MS && now >= this.files.at) return this.files;
        let s = null, b = null;
        try { s = this.src.share ? this.src.share() : null; } catch (e) { s = null; }
        if (s && (s.kind === 'phev' || s.kind === 'bev')) this.kind = s.kind; else s = null;
        try { b = this.src.batt ? this.src.batt() : null; } catch (e) { b = null; }
        const q = b && b.readings, kw = q && isNum(q.hvV) && isNum(q.hvA) ? Math.abs(q.hvV * q.hvA) / 1000 : null;
        return (this.files = { at: now, soc: s && isNum(s.soc) ? s.soc : null, kw: kw });
    }
    view(now, c) {
        c = c || {};
        const f = this._files(now);
        if (this.kind === null && own(PHEV_MODES, c.mode)) { this.kind = 'phev'; this._say('kind', 'hybrid: a plug-in, by its driving mode ' + c.mode); }
        if (this.kind === null) return null;
        // the engine's stop counts after a moment, as for OFF (engineoff.js); no value is not a stopped engine
        if (c.rpm === 0) { if (this.stopped === null) this.stopped = now; } else this.stopped = null;
        const ev = this.kind === 'bev' || (this.stopped !== null && now - this.stopped >= OFF_MS);
        const n = this.needle && now - this.needle.at < NEEDLE_MS ? this.needle : null;
        const soc = f.soc !== null ? f.soc : this.carSoc && now - this.carSoc.at < SOC_MS ? this.carSoc.soc : null;
        let kw = null;
        if (ev && n && f.kw !== null) kw = (n.regen > n.drive ? -1 : 1) * Math.round(f.kw) || 0;
        return { soc: soc === null ? null : Math.round(Math.max(0, Math.min(100, soc))), mode: modeWord(c.mode), ev: ev, drive: n ? n.drive : null, regen: n ? n.regen : null, kw: kw };
    }
    _say(key, text) { if (this.said[key] || !this.log) return; this.said[key] = true; this.log.info(text); }
}

module.exports = { Hybrid, modeWord, PHEV_MODES, MODES, NEEDLE_MS, SOC_MS, OFF_MS, POLL_MS };
