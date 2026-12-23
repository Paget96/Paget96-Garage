// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * roof.js - the ambient light in the roof (by the reading lights, front and rear) follows the cabin's colour.
 *
 * Those lights are on neither of the body controller's light buses, so no colour can be written to them: they stayed in
 * the car's own colour with ours on everything else (owner, 2026-12-22). The car's own Ambient light menu does drive them
 * (seen on an XM), so the menu is moved, through slots.js, to the one of its twelve colours nearest to the cabin's. It is
 * the nearest of twelve, never the exact colour. Every other light keeps ours, written again after each move.
 *
 * Which colour a number is depends on the car:
 *   learned   learn() steps the menu 1 to 12 with our colours off and reads the floor lights at each (reads only), and
 *             saw() takes what was read while the driver went through BMW's colours. The floor, not the dash: four of
 *             the twelve are two-tone, and the roof goes with the floor (menu.js; the owner's G20, 2026-12-23)
 *   by hand   pick(n) puts a number on and remembers it for the cabin's colour now: right by eye, it wins over the learned
 *
 * Off until the driver switches it on; switched on with no colour known, main.js starts learn() at once, and the page says
 * why the roof stays as it is while none is known. The place the car had is kept by slots.js before the first write and put on again
 * when no colour of ours is on. The driver choosing in BMW's own menu wins: that place becomes the one to go back to, and
 * the roof waits for the next cabin colour or drive mode.
 *
 *   const r = new Roof({ slots, saved, keep: (o) => {}, hueOf, white, log, front: (n) => rgb | null });
 *   r.tick(rgb | null, may)     twice a second: the cabin's colour of ours, and whether anything may be sent
 *   r.heard(n)                  the car's menu says n
 *   r.learn(car)                -> Promise; car: { ok() -> null or why not, begin(), read(), colourOf(lights), end(), hung() }
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const PLACES = 12;
const HOLD_MS = 700;          // a colour counts once it holds (a finger going round the palette)
const TAKE_MS = 6000;         // the car says the new place within this, or it did not take it
const TRIES = 3;
const FADE_MS = 1800;         // the car fades into a new place; read after it
const FAR = 0.6;              // with only some places known: farther than this (about 35 degrees) is no match; with all read, the nearest always is
const BY = 'floor', TWO = [4, 6, 9, 11];
const TWO_TONE = 0.1;         // a place whose dash has another colour loses to one alike all over, when they are about as near
const START_MS = 30000;       // the car says its place more than once after a start (the driver's profile comes in): no choice of the driver's
const UNKNOWN = 'the roof stays as it is until the colours are learned', NONE_NEAR = 'no number is known to suit this colour yet';
const HANDS = 24;
const MODE_MS = 6000;         // a move of the menu this soon after a new drive mode is the car's, not the driver's

const steadyMs = () => { const h = process.hrtime(); return h[0] * 1e3 + h[1] / 1e6; };
const isRgb = (c) => Array.isArray(c) && c.length === 3 && c.every((n) => typeof n === 'number' && n >= 0 && n <= 255);
const isPlace = (n) => n >= 1 && n <= PLACES && Math.floor(n) === n;

class Roof {
    constructor(o) {
        this.slots = o.slots;
        this._keep = o.keep || (() => {});
        this.hueOf = o.hueOf; this.white = o.white;
        this.front = o.front || (() => null);      // what the dash shows on a place, where it was read
        this.log = o.log || { info() {}, warn() {} };
        this.now = o.now || steadyMs;
        this.sleep = o.sleep || ((ms) => new Promise((res) => setTimeout(res, ms)));
        const s = o.saved && typeof o.saved === 'object' ? o.saved : {};
        this.on = s.on === true;
        this.moved = s.moved === true;      // the menu is where we put it, not where the driver had it
        this.known = {};                    // place -> rgb, read from the floor lights
        // (until 0.6.232 read from the dash, which is white on the two-tone places: those four are not taken over, the
        // roof goes on with the eight others until the floor is read)
        const old = s.by !== BY;
        Object.keys(s.known || {}).forEach((k) => { if (!(old && TWO.indexOf(Number(k)) >= 0) && isPlace(Number(k)) && isRgb(s.known[k])) this.known[k] = s.known[k]; });
        this.hand = (Array.isArray(s.hand) ? s.hand : []).filter((h) => h && isPlace(h.n) && isRgb(h.rgb)).slice(-HANDS);
        this.full = s.full === true;      // every number of the menu was read
        this.note = null;
        this.learning = null;               // { n, got } while learn() runs
        this.waits = false;                 // the driver chose in BMW's own menu
        this._stop = false;
        this._rgb = null; this._key = ''; this._since = 0;
        this._heard = false; this._againAt = -Infinity; this._firstAt = -Infinity;
        this._sent = [];                    // [{ n, t }] what we asked for lately
        this._try = { n: null, count: 0, t: -Infinity };
    }

    _save() { this._keep({ by: BY, on: this.on, moved: this.moved, known: this.known, full: this.full, hand: this.hand }); }

    /** A colour on the wheel: the hue as a point on the circle, white in the middle. null: no light. */
    _point(rgb) {
        const h = this.hueOf(rgb);
        if (h === null) return null;
        if (h === this.white) return [0, 0];
        const a = h / 4095 * 2 * Math.PI;
        return [Math.cos(a), Math.sin(a)];
    }
    _dist(a, b) { const p = this._point(a), q = this._point(b); return p && q ? Math.hypot(p[0] - q[0], p[1] - q[1]) : Infinity; }

    /** The place of the car's menu for a colour: { n, by: 'hand' | 'learned' }, or null when none is known to be near. */
    placeFor(rgb) {
        for (let i = this.hand.length - 1; i >= 0; i--) if (this._dist(rgb, this.hand[i].rgb) < 0.12) return { n: this.hand[i].n, by: 'hand' };
        let best = null;
        for (let n = 1; n <= PLACES; n++) {
            const c = this.colourOf(n), f = c && this.front(n), d = c ? this._dist(rgb, c) + (f && this._dist(f, c) > FAR ? TWO_TONE : 0) : Infinity;
            if (d < Infinity && (!best || d < best.d)) best = { n: n, d: d };
        }
        return best && (this.full || best.d <= FAR) ? { n: best.n, by: 'learned' } : null;
    }
    /** The colour of a place as far as it is known: read, else what it was picked for by hand. */
    colourOf(n) {
        if (this.known[n]) return this.known[n];
        for (let i = this.hand.length - 1; i >= 0; i--) if (this.hand[i].n === n) return this.hand[i].rgb;
        return null;
    }

    /** The floor's colour on place n, read while the car showed its own colours. */
    saw(n, rgb) {
        if (this.learning || !isPlace(n) || !isRgb(rgb) || String(this.known[n]) === String(rgb)) return;
        this.known[n] = rgb.slice();
        if (Object.keys(this.known).length === PLACES) this.full = true;
        this._save();
    }

    /** No number's colour is known, read or by hand: the roof cannot follow. */
    bare() { return !this.hand.length && !Object.keys(this.known).length; }

    turn(on) { this.on = !!on; this.note = null; this.waits = false; this._try.count = 0; this._try.n = null; this._save(); this.log.info('lights: roof follows the cabin ' + (this.on ? 'on' : 'off')); }
    /** A new drive mode, or someone back in the car: the menu may have moved by itself. */
    again() { this.waits = false; this._try.count = 0; this._againAt = this.now(); }
    /** The menu given back for good (BMW colours only takes over). */
    release() {
        if (!this.moved) return;
        this.slots.back();
        this.moved = false; this._save();
    }

    /** A number by hand, for the colour the cabin has now. -> null or why not. */
    pick(n) {
        if (this.learning) return 'the colours are being learned';
        const rgb = this._rgb, no = rgb ? this._send(n) : 'put a colour on the cabin first, then tap the number that suits it';
        if (no) { this.note = no; return no; }
        this.note = null; this.waits = false;
        this.hand = this.hand.filter((h) => this._dist(rgb, h.rgb) >= 0.12).concat([{ rgb: rgb.slice(), n: n }]).slice(-HANDS);
        this.on = true;
        this._try = { n: n, count: 1, t: this.now() };
        this._save();
        return null;
    }

    _send(n) {
        const no = this.slots.pick(n);
        if (no) return no;
        const t = this.now();
        this._sent = this._sent.filter((s) => t - s.t < TAKE_MS).concat([{ n: n, t: t }]);
        if (!this.moved) { this.moved = true; this._save(); }
        return null;
    }

    /** The car's menu says n. -> true when that is our doing (the cabin's colours are written again then). */
    heard(n) {
        const t = this.now(), first = !this._heard;
        this._heard = true;
        if (first) this._firstAt = t;
        if (this._sent.some((s) => s.n === n && t - s.t < TAKE_MS + 2000)) return true;
        // (the first word of the car after a start says where the menu is, nobody moved it)
        if (first || !this.moved || this.learning) return false;
        // the driver, in BMW's own menu: kept as the place to go back to, and left alone for now
        this.slots.own(n);
        if (t - this._againAt < MODE_MS || t - this._firstAt < START_MS) return false;
        this.waits = true;
        this.log.info('lights: roof, the driver chose colour ' + n + ' in the car\'s menu: left at it');
        return false;
    }

    tick(rgb, may) {
        const t = this.now(), key = rgb ? rgb.join() : '';
        this._rgb = rgb || null;
        if (key !== this._key) { this._key = key; this._since = t; this.waits = false; this._try = { n: null, count: 0, t: -Infinity }; }
        if (this.learning || !may) return;
        if (t - this._since < HOLD_MS) return;
        if (!this.on || !rgb) { this._giveBack(t); return; }
        if (this.waits) return;
        const p = this.placeFor(rgb);
        // said, not silent: switched on with no colour known, the roof stayed on the car's colour and nothing told why (2026-12-23)
        if (!p) { if (!this.note) this.note = this.bare() ? UNKNOWN : NONE_NEAR; return; }
        if (this.note === UNKNOWN || this.note === NONE_NEAR) this.note = null;
        if (this.slots.slot === p.n) { if (this._try.n === p.n) { this._try.count = 0; this.note = null; } return; }
        const tr = this._try;
        if (tr.n !== p.n) { tr.n = p.n; tr.count = 0; tr.t = -Infinity; }
        if (t - tr.t < TAKE_MS) return;
        if (tr.count >= TRIES) { this.note = 'the car stays on its colour ' + (this.slots.slot || '-'); return; }
        tr.count++; tr.t = t;
        this.note = this._send(p.n);
    }

    /** Our colours are off: the place the driver had, again. Asked until the car shows it, a few times at most. */
    _giveBack(t) {
        if (!this.moved) return;
        if (this.slots.before === null) { this.moved = false; this._save(); return; }
        if (this._try.n !== 0) this._try = { n: 0, count: 0, t: -Infinity };
        if (t - this._try.t < TAKE_MS) return;
        if (this._try.count >= TRIES) return;
        const before = this.slots.before;
        this._try.count++; this._try.t = t;
        this._sent = this._sent.filter((s) => t - s.t < TAKE_MS).concat([{ n: before, t: t }]);
        this.slots.back();
    }

    stopLearn() { this._stop = true; }

    async _until(test, ms, car) {
        const end = this.now() + ms;
        while (!test()) {
            if (this._stop || car.ok() || this.now() >= end) return test();
            await this.sleep(150);
        }
        return true;
    }

    /** The menu's twelve colours read one after the other from the floor lights; the driver's place back at the end. */
    async learn(car) {
        if (this.learning) return;
        const no = car.ok() || (this.slots.slot === null ? 'the car has not said its colour yet' : null);
        if (no) { this.note = no; return; }
        this._stop = false; this.note = null;
        this.learning = { n: 0, got: 0 };
        const got = {};
        let why = null;
        this.log.info('lights: roof, reading the colours of the car\'s menu');
        try {
            await car.begin();
            for (let n = 1; n <= PLACES && !why && !this._stop; n++) {
                this.learning = { n: n, got: Object.keys(got).length };
                why = car.ok() || (this.slots.slot === n ? null : this._send(n));
                if (why) break;
                // (a number this car's menu does not have is passed over)
                if (!(await this._until(() => this.slots.slot === n, TAKE_MS, car))) continue;
                await this.sleep(FADE_MS);
                for (let k = 0; k < 2 && !got[n] && !this._stop && !(why = car.ok()); k++) {
                    const r = await car.read();
                    if (r && r.hung) { car.hung(); why = 'the lights of this car do not answer a read'; break; }
                    const c = r && r.lights ? car.colourOf(r.lights) : null;
                    if (c) got[n] = c.slice();
                }
            }
        } catch (e) { why = String((e && e.message) || e).slice(0, 80); }
        const k = Object.keys(got);
        // two readings of one colour everywhere are not the menu's colours: something else was driving the lights
        const same = k.length > 2 && k.every((n) => this._dist(got[n], got[k[0]]) < 0.12);
        if (same) why = 'the lights showed one colour for every number';
        // one colour is the one the car was on: its menu did not move, nothing to go by
        else if (k.length < 2 && !why && !this._stop) why = 'the car did not take the other colours of its menu';
        else if (k.length) { this.known = Object.assign({}, this._stop || why ? this.known : {}, got); if (!this._stop && !why) this.full = true; }
        this.log.info('lights: roof, ' + k.length + ' colours read' + (why ? ', ended: ' + why : this._stop ? ', stopped' : '') + (k.length ? ' (' + k.map((n) => n + ': ' + got[n].join(' ')).join(', ') + ')' : ''));
        this.note = why;
        this.learning = null;
        this._try = { n: null, count: 0, t: -Infinity };
        this._save();
        await car.end();
    }

    /** One line for Send a report. */
    line() {
        const k = Object.keys(this.known);
        return 'Roof light: ' + (this.on ? 'follows the cabin' : 'off') + ', the car on colour ' + (this.slots.slot || '-') + ', to go back to ' + (this.slots.before || '-')
            + ', learned ' + (k.length ? k.map((n) => n + '=' + this.known[n].join(' ')).join(', ') + (this.full ? ' (all)' : ' (not all)') : 'none') + (this.hand.length ? ', by hand ' + this.hand.map((h) => h.n + ' for ' + h.rgb.join(' ')).join(', ') : '')
            + (this.note ? ', ' + this.note : '');
    }
}

module.exports = { Roof, UNKNOWN, NONE_NEAR, START_MS, PLACES, HOLD_MS, TAKE_MS, TRIES, FADE_MS };
