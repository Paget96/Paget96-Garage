// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * driving.js - the cabin while driving (Company I104, I270): the door lines on the side the turn signal is on, a dimmer
 * cabin at night, one short flash when it is time to shift up. Three switches in Settings, all off by default. Only from
 * what the car broadcasts and only through the colour write every other effect uses (lights.js overlay, dim).
 *
 *   turn = new Turn();     turn.feed(value, t);  turn.side(t) -> 'left' | 'right' | 'both' | null
 *   dn = new DayNight();   dn.feed(value, t);    dn.now(t) -> 'day' | 'night' | null (the car has not said)
 *   sh = new Shift();      sh.feed(rpm, t, { point, nm, moving }) -> true at the moment to flash
 *
 * Nothing here may dazzle or distract: the glow is steady (a light takes about 0.2 s a write, so a blink in time with the
 * signal would lag behind it), the flash is on two lights only, once a gear, and both are half as bright or less unless
 * the car says it is day.
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const DR = require('./door');
const TS = (function () { try { return require('./garage_turnside'); } catch (e) { return require('../../lib/turnside'); } })();

/*
 * The signal: on some cars the value goes off and on at every flash, so a gap up to GAP_MS neither ends nor restarts the
 * glow. A car that was never heard to say "off" loses it LOST_MS after its last message; one that does say it is
 * believed for LONG_MS (a long red light).
 */
const GAP_MS = 1500, LOST_MS = 10000, LONG_MS = 180000;
class Turn {
    constructor() { this._side = null; this._at = 0; this._off = null; this._saysOff = false; }
    feed(v, t) {
        const s = TS.sideOf(v);
        if (s === null) return;
        if (s !== 'none') { this._side = s; this._at = t; this._off = null; return; }
        if (!this._side) return;
        this._saysOff = true;
        if (this._off === null) this._off = t;
    }
    side(t) {
        if (!this._side) return null;
        const over = this._off !== null ? t - this._off >= GAP_MS : t - this._at >= (this._saysOff ? LONG_MS : LOST_MS);
        if (over) { this._side = null; this._off = null; }
        return this._side;
    }
    /** Stop all: this signal's glow is over, the next one shows again. */
    stop() { this._side = null; this._off = null; }
}

/** Day or night as the car says it (statusDayNightChangeOver). A change counts after HOLD_MS: a bridge is no night. */
const HOLD_MS = 5000;
function dayNightOf(v) {
    const x = v && typeof v === 'object' ? v.dayNightChangeOver : v, n = typeof x === 'string' ? { TAG: 1, NACHT: 2 }[x] : x;
    return n === 1 ? 'day' : n === 2 ? 'night' : null;
}
class DayNight {
    constructor() { this._is = null; this._next = null; this._since = 0; }
    feed(v, t) {
        const s = dayNightOf(v);
        if (!s) return;
        if (!this._is) { this._is = s; return; }
        if (s === this._is) this._next = null;
        else if (this._next !== s) { this._next = s; this._since = t; }
    }
    now(t) {
        if (this._next && t - this._since >= HOLD_MS) { this._is = this._next; this._next = null; }
        return this._is;
    }
}
const NIGHT_DIM = 0.5;

/*
 * Time to shift: the engine speed about to pass the point while pulling. LEAD_S ahead of it, as the write takes a moment,
 * by how fast the engine climbs. Once, then not again before the engine has fallen by DROP of the point (the next gear),
 * so holding a gear at the limiter does not flash on and on.
 */
const LEAD_S = 0.3, LEAD_MAX = 500, CLIMB_MIN = 150, DROP = 0.12, SPAN_MS = 500, AGAIN_MS = 1500;
class Shift {
    constructor() { this._seen = []; this._armed = true; this._at = -Infinity; }
    feed(n, t, o) {
        if (typeof n !== 'number' || !isFinite(n) || !o || !(o.point > 0)) { this._seen = []; return false; }
        this._seen = this._seen.filter((x) => t - x.t <= SPAN_MS && t > x.t);
        this._seen.push({ n: n, t: t });
        if (n < o.point * (1 - DROP)) this._armed = true;
        const a = this._seen[0], climb = t - a.t >= 80 ? (n - a.n) * 1000 / (t - a.t) : 0;
        if (!this._armed || !o.moving || climb < CLIMB_MIN || (typeof o.nm === 'number' && o.nm <= 0)) return false;
        if (n + Math.min(LEAD_MAX, climb * LEAD_S) < o.point) return false;
        this._armed = false;
        if (t - this._at < AGAIN_MS) return false;
        this._at = t;
        return true;
    }
}

/* ---------- which lights ---------- */
const DOORS = { driver: ['statusDoorSwitchDRD', 'statusDoorSwitchDRDR'], passenger: ['statusDoorSwitchPSD', 'statusDoorSwitchPSDR'] };
/** The door lines on a side; right hand drive: the driver sits on the right. No lights known one by one (blind): none. */
function sideLights(lights, side, rhd) {
    const who = side === 'both' ? ['driver', 'passenger'] : [(side === 'left') !== !!rhd ? 'driver' : 'passenger'], out = [];
    who.forEach((w) => DOORS[w].forEach((k) => DR.lightsOf(lights, k, false).forEach((l) => { if (!l.blind) out.push(l); })));
    return out;
}
/** The two lights that flash: the dash in front of the driver and its middle, on a cabin without them the front door lines. */
function shiftLights(lights) {
    const dash = lights.filter((l) => !l.blind && /^Dash/.test(l.name) && typeof l.x === 'number' && l.x < 0.62)
        .sort((a, b) => (/decor/.test(a.name) ? 1 : 0) - (/decor/.test(b.name) ? 1 : 0) || a.x - b.x);
    if (dash.length) return dash.slice(0, 2);
    return DR.lightsOf(lights, 'statusDoorSwitchDRD', false).concat(DR.lightsOf(lights, 'statusDoorSwitchPSD', false)).filter((l) => !l.blind).slice(0, 2);
}

/* ---------- what they show ---------- */
const AMBER = [255, 110, 0], RED = [255, 0, 0], FLASH_MS = 450;
/** How bright, in %, before the night's dimming: soft unless the car says it is day. */
const glowBright = (dn) => (dn === 'day' ? 60 : 25);
const flashBright = (dn) => (dn === 'day' ? 50 : 15);
/** Red, or amber where the lights are red already (Sport's colour) and a red flash would not be seen. */
function flashColour(now) {
    const c = now && now.bright > 0 ? now.rgb : null;
    return c && c[0] >= 150 && c[1] < 90 && c[2] < 90 ? [255, 150, 0] : RED;
}

module.exports = { Turn, DayNight, Shift, dayNightOf, sideLights, shiftLights, flashColour, glowBright, flashBright, AMBER, RED, FLASH_MS, NIGHT_DIM, GAP_MS, LOST_MS, HOLD_MS };
