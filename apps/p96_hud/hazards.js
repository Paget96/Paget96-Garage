// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * What the car knows of the road ahead, as one line on the HUD (T783), listened to only:
 *   sign    DisplayForesight displayForesight, dispForesightEvent: a speed bump, a level crossing, a zebra crossing, a
 *           stop or give way sign, a toll station. Speed limits, bends, junctions and traffic lights are BMW's own
 *           pictures and are left to it. Its distance is not shown: no drive of ours has confirmed the unit
 *   road    TrafficWidget trafficWidgetPanel, trafficSituationAroundPosition.trafficEvents and the events on the route's
 *           line: only those the car marks isWarning, nearer than NEAR_M, with the car's own words and distance
 * No drive of ours has shown either yet, so every new raw value is logged once a run. A lost last event never leaves a
 * line lit: a sign goes after SIGN_MS, a warning after ROAD_MS without news, both below WALK_KMH.
 *
 *   const h = new Hazards(log);  h.sign(value, now)  h.road(value, now)
 *   h.view(now, kmh) -> null | { text, dist: '200' | null, unit: 'm' | null }     kmh: null unknown
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const { distOf, metres } = require('./nav');
const NEAR_M = 1000, SIGN_MS = 15000, ROAD_MS = 60000, WALK_KMH = 5, MAX_LINES = 40, MAX_TEXT = 40;
// the catalog's DispForesightEvent: its number and its name
const SIGNS = {
    9: 'STOP SIGN', STOPPSCHILD: 'STOP SIGN', 20: 'GIVE WAY', VORFAHRT_GEWAEHREN: 'GIVE WAY',
    23: 'TOLL STATION', MAUTSTELLE: 'TOLL STATION', 24: 'LEVEL CROSSING', ANDREASKREUZ: 'LEVEL CROSSING',
    25: 'ZEBRA CROSSING', ZEBRASTREIFEN: 'ZEBRA CROSSING', 26: 'SPEED BUMP', SPEED_BUMB: 'SPEED BUMP', SPEED_BUMP: 'SPEED BUMP',
};
const isObj = (x) => !!x && typeof x === 'object';
const plain = (t) => String(t).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();

/** The words for a DisplayForesight value, or null. */
function signOf(v) {
    const e = isObj(v) ? v.dispForesightEvent : null;
    return e !== null && e !== undefined && Object.prototype.hasOwnProperty.call(SIGNS, e) ? SIGNS[e] : null;
}
/** The traffic events in a trafficWidgetPanel value. */
function eventsIn(v) {
    if (!isObj(v)) return [];
    const near = isObj(v.trafficSituationAroundPosition) ? v.trafficSituationAroundPosition.trafficEvents : null;
    const line = isObj(v.activeGuidedRoute) && isObj(v.activeGuidedRoute.trafficLine) ? v.activeGuidedRoute.trafficLine.items : null;
    return (Array.isArray(near) ? near : [])
        .concat((Array.isArray(line) ? line : []).map((i) => (isObj(i) ? i.trafficEvent : null)))
        .filter(isObj);
}
/** The nearest warning ahead: { text, dist, unit, m }, or null. One without a distance the car gives is left out. */
function roadOf(v) {
    let best = null;
    eventsIn(v).forEach((e) => {
        if (e.isWarning !== true && e.isWarning !== 1) return;
        const text = plain(e.eventTextCause || e.eventName || '').slice(0, MAX_TEXT), d = distOf(e), m = metres(d);
        if (!text || m === null || m > NEAR_M) return;
        if (!best || m < best.m) best = { text: text, dist: d.dist, unit: d.unit, m: m };
    });
    return best;
}

class Hazards {
    constructor(log) { this.log = log; this.said = {}; this.lines = 0; this.s = null; this.sAt = 0; this.r = null; this.rAt = 0; }
    sign(v, now) {
        this._log('sign ahead', isObj(v) ? [v.dispForesightEvent, v.dispSpeedForesightDistance] : v, isObj(v) ? 'e' + v.dispForesightEvent : null);
        this.s = signOf(v); this.sAt = now;
    }
    road(v, now) {
        eventsIn(v).forEach((e) => this._log('road ahead', { cause: e.eventTextCause, name: e.eventName, warning: e.isWarning, at: e.formattedDistance }, 'r' + e.isWarning + (e.eventTextCause || e.eventName)));
        this.r = roadOf(v); this.rAt = now;
    }
    view(now, kmh) {
        if (typeof kmh === 'number' && isFinite(kmh) && kmh < WALK_KMH) return null;
        if (this.r && now - this.rAt <= ROAD_MS) return { text: this.r.text, dist: this.r.dist, unit: this.r.unit };
        return this.s && now - this.sAt <= SIGN_MS ? { text: this.s, dist: null, unit: null } : null;
    }
    _log(what, v, key) {
        let text;
        try { text = JSON.stringify(v); } catch (e) { return; }
        const k = what + (key === null || key === undefined ? text : key);
        if (text === undefined || this.said[k] || this.lines >= MAX_LINES || !this.log) return;
        this.said[k] = true; this.lines++;
        this.log.info(what + ': ' + text.slice(0, 200));
    }
}
module.exports = { Hazards, signOf, roadOf, eventsIn, NEAR_M, SIGN_MS, ROAD_MS, WALK_KMH };
