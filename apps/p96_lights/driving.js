// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * driving.js - the cabin while driving (Company I104, I270): the door lines on the side the turn signal is on, a dimmer
 * cabin at night, one short flash when it is time to shift up. Three switches in Settings, all off by default. Only from
 * what the car broadcasts and only through the colour write every other effect uses (lights.js overlay, dim).
 *
 *   turn = new Turn();     turn.feed(value, t);  turn.side(t) -> 'left' | 'right' | 'both' | null
 *                          turn.lit(t, n) -> is the signal's lamp on now (n: only every nth flash);  turn.next(t, n) -> ms to the next change
 *   dn = new DayNight();   dn.feed(value, t);    dn.now(t) -> 'day' | 'night' | null (the car has not said)
 *   sh = new Shift();      sh.feed(rpm, t, { point, nm, moving }) -> true at the moment to flash
 *
 * Nothing here may dazzle or distract: the glow blinks at the signal's own pace (owner 2026-12-23), the shift flash is on
 * two lights only, once a gear, and both are half as bright or less unless the car says it is day. A light takes about
 * 0.2 s a write and half a flash is about 0.32 s, so only as many door lines blink as can keep up (blinkLights).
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
/*
 * The pace: a flash every CYCLE_MS from the signal's first message (measured on a G06, as the HUD's arrows), and where the
 * car says the side again at each flash the blink starts anew with it, at the pace of the last few. The same message
 * again within BEAT_MIN is no new flash.
 */
const CYCLE_MS = 640, BEAT_MIN = 250, BEAT_MAX = 1300, BEATS = 5;
class Turn {
    constructor() { this._side = null; this._at = 0; this._off = null; this._saysOff = false; this._beat(null); }
    _beat(t) { this._from = this._last = t; this._gaps = []; this._pace = CYCLE_MS; }
    _flash(side, t) {
        if (this.side(t) !== side) { this._beat(t); return; }
        const gap = t - this._last;
        if (gap < BEAT_MIN) return;
        this._last = t;
        // (a message that came late: the flashes between are missing, the timer goes on)
        if (gap > BEAT_MAX) return;
        this._gaps = this._gaps.concat(gap).slice(-BEATS);
        if (this._gaps.length < 2) return;
        this._pace = this._gaps.slice().sort((a, b) => a - b)[this._gaps.length >> 1];
        // (moved by whole flashes only, so every nth flash stays the same one)
        this._from = t - Math.round((t - this._from) / this._pace) * this._pace;
    }
    _in(t, n) { const p = this._pace * (n || 1); return ((t - this._from) % p + p) % p; }
    /** Half a flash, ms. */
    get half() { return this._pace / 2; }
    lit(t, n) { return this._from !== null && this._in(t, n) < this._pace * (n || 1) / 2; }
    next(t, n) { const h = this._pace * (n || 1) / 2; return Math.ceil(h - this._in(t, n) % h); }
    feed(v, t) {
        const s = TS.sideOf(v);
        if (s === null) return;
        if (s !== 'none') { this._flash(s, t); this._side = s; this._at = t; this._off = null; return; }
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
/**
 * The door lines that can blink in time, a write taking ms each and half a flash half ms: every line of the side when
 * they fit, else the front door's; two of those (hazard lights) that do not fit either blink at every other flash.
 * -> { lights, every }
 */
function blinkLights(lights, side, rhd, ms, half) {
    const all = sideLights(lights, side, rhd), room = Math.max(1, Math.floor(half / Math.max(1, ms)));
    const front = all.filter((l) => /front door/.test(l.name)), some = all.length <= room || !front.length ? all : front;
    return { lights: some, every: some.length > room ? 2 : 1 };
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

module.exports = { Turn, DayNight, Shift, dayNightOf, sideLights, blinkLights, shiftLights, flashColour, glowBright, flashBright, AMBER, RED, FLASH_MS, NIGHT_DIM, GAP_MS, LOST_MS, HOLD_MS, CYCLE_MS };
