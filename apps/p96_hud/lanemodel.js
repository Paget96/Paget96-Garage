// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Oncoming traffic in the next lane (T797, I470): the car's own lane model (de.bmw.environmentalmodel.Lanes, event
 * LanesDetection) says for the lane on each side whether it is there and what kind it is. While the indicator is on
 * towards a lane of oncoming traffic, the HUD's turn arrow on that side is yellow. Listened to only.
 *
 * Seen by another project on an X5; no car of ours has sent it yet. So its setting shows only once this car has sent the
 * model, it is off until the driver turns it on, and each new kind of lane is logged once a run. It is not a warning
 * system: no yellow says nothing about the road, and How to use says so.
 *
 * The car sends it about 33 times a second. So it is listened to only while the setting is on, or until the first one
 * has come (then the car has it); of those one in EVERY_MS is read, more often than an arrow flashes.
 *
 *   const m = new LaneModel(log);  m.feed(value, now)  m.known() -> this car sends it
 *   m.oncoming(now) -> { left, right }: a lane of oncoming traffic beside us; nothing older than FRESH_MS counts
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const EVERY_MS = 200, FRESH_MS = 1000, SURE = 0.5, MAX_LINES = 30, ONCOMING = 3;
const isObj = (x) => !!x && typeof x === 'object';
const first = (x) => (Array.isArray(x) ? x[0] : x);

/** A field by its name, or by a key that ends with it (the name can carry its struct's in front). */
function field(o, name) {
    if (!isObj(o)) return undefined;
    if (o[name] !== undefined) return o[name];
    const k = Object.keys(o).filter((q) => q.length > name.length && q.slice(-name.length) === name)[0];
    return k === undefined ? undefined : o[k];
}
const num = (x) => { const n = Number(isObj(x) ? x.value : x); return x === undefined || x === null || !isFinite(n) ? null : n; };
/** One side's lane: { type, there, sure }, or null when the car says nothing of it. */
function laneOf(v, side) {
    const l = first(field(v, side));
    if (!isObj(l)) return null;
    const t = field(l, 'laneType'), name = isObj(t) ? (t.name !== undefined ? t.name : t.value) : t;
    return { type: name === undefined ? null : name, there: num(field(l, 'lane_existence_probability')), sure: num(field(l, 'lane_type_existence_probability')) };
}
/** Oncoming only when the car is at least half sure of the lane and of its kind; a missing word is a no. */
function isOncoming(l) {
    return !!l && (l.type === ONCOMING || /ONCOMING/i.test(String(l.type))) && l.there !== null && l.there >= SURE && l.sure !== null && l.sure >= SURE;
}

class LaneModel {
    constructor(log) { this.log = log; this.said = {}; this.lines = 0; this.seen = false; this.reset(); }
    reset() { this.sides = null; this.at = null; }
    known() { return this.seen; }
    feed(v, now) {
        if (this.at !== null && now - this.at < EVERY_MS && now >= this.at) return;
        const m = first(v), left = laneOf(m, 'laneLeft'), right = laneOf(m, 'laneRight');
        if (!left && !right) return;
        this.seen = true; this.at = now;
        this.sides = { left: isOncoming(left), right: isOncoming(right) };
        this._log('left', left); this._log('right', right);
    }
    oncoming(now) { return this.sides && this.at !== null && now - this.at < FRESH_MS ? this.sides : { left: false, right: false }; }
    _log(side, l) {
        const key = side + (l ? l.type : '-');
        if (this.said[key] || this.lines >= MAX_LINES || !this.log) return;
        this.said[key] = true; this.lines++;
        this.log.info('lane model: ' + side + ' ' + (l ? 'type ' + String(l.type).slice(0, 60) + ', there ' + l.there + ', sure ' + l.sure : 'none'));
    }
}

module.exports = { LaneModel, laneOf, isOncoming, EVERY_MS, FRESH_MS, SURE };
