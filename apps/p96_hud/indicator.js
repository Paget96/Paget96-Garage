// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The turn signal for the HUD's arrows (T213, T771; choices T440, I386), read only. The car's light service
 * (de.bmw.body.Light, instance 1) says which side flashes in StatusFunctionsIndicators, and in
 * StatusFunctionsIndicators2 too on some cars. What a car sends differs (seen by other projects on a G05, G20, G23 and on
 * iDrive 8): one says it once and repeats it about 80 ms later, another says it again at every flash, and iDrive 8 uses
 * shorter names. So:
 *   - the side: controlIndicateDirection first (1, 3 left; 2, 4 right; 8 both), then activeFunctionIndicateDirection,
 *     then any name in the value (LEFT, LINKS, RIGHT, RECHTS, RECH, a hazard). A name that ends in AUS is off
 *   - the arrows flash on their own from the first message, so one message is enough (T771: they went out after 1.5 s)
 *   - messages that come again at a flash's pace (BEAT_MIN to BEAT_MAX apart, the 80 ms repeat left out) are the lamp
 *     coming on: the flashes follow them, the earliest first (a busy head unit is late, never early), and once two in a
 *     row came, none for STALE_BEATS flashes puts the arrows out (a lost "off")
 *   - the car's own pace is measured from them; it is kept (and saved) only when two turn signals in a row agree, so one
 *     busy start never changes it. A failed bulb's double pace is followed while it lasts and never kept
 *   - without any more messages the arrows end by themselves: a tap after TAP_MS, a signal left on after LONG_MS
 * Every new raw value is logged (at most MAX_LINES a run), so a drive shows what this car sends.
 *
 *   const ind = new Indicator(log, { file })   file: where the pace is kept, optional
 *   ind.feed('side' | 'pulse', value, now)     now: ms on a clock that only goes forward
 *   ind.view(now)   -> null (off) | { side: 'left' | 'right' | 'both', lit }
 *   sideOf(value)   -> 'left' | 'right' | 'both' | 'none' | null (not understood)
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const fs = require('fs');

const CYCLE_MS = 640, DUTY = 0.5, MAX_LINES = 200, MAX_CHARS = 300;
// a turn signal flashes 60 to 120 times a minute (UN R48), a failed bulb about twice as fast
const PACE_MIN = 500, PACE_MAX = 1100, BEAT_MIN = 250, BEAT_MAX = 1300;
const STALE_BEATS = 3, TAP_MS = 8000, LONG_MS = 10 * 60 * 1000;
const PACE_GAPS = 4, PACE_SPREAD = 0.12, PACE_AGREE = 0.05;

const CONTROL = { 0: 'none', 1: 'left', 2: 'right', 3: 'left', 4: 'right', 8: 'both' };
const ACTIVE = {};
[1, 6, 12, 13, 16, 24, 25].forEach((n) => { ACTIVE[n] = 'both'; });
[7, 9, 18, 20, 22].forEach((n) => { ACTIVE[n] = 'left'; });
[8, 10, 19, 21, 23].forEach((n) => { ACTIVE[n] = 'right'; });

/** Every [key, value] of a value, nested up to a few levels. */
function leaves(v, key, out, depth) {
    if (v === null || v === undefined || depth > 4) return out;
    if (typeof v !== 'object') { out.push([key, v]); return out; }
    Object.keys(v).forEach((k) => leaves(v[k], k, out, depth + 1));
    return out;
}

/** The side a name says, or null. */
function sideOfName(x) {
    const s = x.toUpperCase();
    // off, the lock's confirming flash and the alarm are no turn signal
    if (/(^|_)(OFF|AUS|NONE|INACTIVE|NICHT_AKTIV|IDLE)$/.test(s) || /QUITT|DWA|UEBERFALL/.test(s)) return 'none';
    if (/HAZARD|WARNBLINK|BOTH|BEIDE|BEIDSEIT|EMERGENCY/.test(s)) return 'both';
    // LINKS as a word of its own: BLINKEN holds the letters too
    if (/LEFT|(^|[^A-Z])LINKS?([^A-Z]|$)/.test(s)) return 'left';
    if (/RIGHT|(^|[^A-Z])RECH/.test(s)) return 'right';
    return null;
}

function sideOf(v) {
    const found = [[], [], []];
    leaves(v, '', [], 0).forEach((kv) => {
        const k = String(kv[0]), x = kv[1];
        const rank = /^control/i.test(k) ? 0 : /^activeFunction/i.test(k) ? 1 : 2;
        let s = null;
        if (typeof x === 'string') s = sideOfName(x);
        else if (typeof x === 'number' && rank < 2) s = (rank === 0 ? CONTROL : ACTIVE)[x] || null;
        if (s) found[rank].push(s);
    });
    let none = false;
    for (let i = 0; i < found.length; i++) {
        const f = found[i], left = f.indexOf('left') >= 0, right = f.indexOf('right') >= 0;
        if (f.indexOf('both') >= 0 || (left && right)) return 'both';
        if (left) return 'left';
        if (right) return 'right';
        if (f.length) none = true;
    }
    return none ? 'none' : null;
}

/** A tap of the stalk (three flashes): the names say TIPP, the numbers 3 and 4 may be either, so only the names count. */
function isTap(v) { return leaves(v, '', [], 0).some((kv) => typeof kv[1] === 'string' && /TIPP/i.test(kv[1])); }

const median = (list) => { const a = list.slice().sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };

class Indicator {
    constructor(log, opts) {
        this.log = log; this.file = opts && opts.file || null;
        this.said = {}; this.lines = 0;
        this.kept = CYCLE_MS;       // this car's pace, as far as known
        this.said2 = null;          // the pace the turn signal before this one measured
        if (this.file) {
            try {
                const ms = JSON.parse(fs.readFileSync(this.file, 'utf8')).ms;
                if (typeof ms === 'number' && ms >= PACE_MIN && ms <= PACE_MAX) this.kept = ms;
            } catch (e) { /* not measured yet */ }
        }
        this._off();
    }
    _off() { this.side = 'none'; this.anchor = null; this.since = null; this.beat = null; this.gaps = []; this.pace = this.kept; this.tap = false; this.beats = false; }
    /** One turn signal is over: its pace counts when enough even flashes said it, and is kept when two in a row agree. */
    _end() {
        const g = this.gaps;
        if (g.length >= PACE_GAPS) {
            const m = median(g), even = g.filter((x) => Math.abs(x - m) <= m * PACE_SPREAD).length;
            if (m >= PACE_MIN && m <= PACE_MAX && even >= g.length * 0.75) {
                if (this.said2 !== null && Math.abs(this.said2 - m) <= m * PACE_AGREE && Math.abs(this.kept - m) > 5) this._keep(Math.round((this.said2 + m) / 2));
                this.said2 = m;
            }
        }
        this._off();
    }
    _keep(ms) {
        this.kept = ms;
        if (this.log) this.log.info('turn signal: this car flashes every ' + ms + ' ms');
        if (!this.file) return;
        const tmp = this.file + '.tmp';
        fs.writeFile(tmp, JSON.stringify({ ms: ms }), (e) => { if (!e) fs.rename(tmp, this.file, () => {}); });
    }
    feed(src, v, now) {
        this._log(src, v);
        const s = sideOf(v);
        if (s === null) return;
        if (s === 'none') { if (this.side !== 'none') this._end(); return; }
        if (s !== this.side) {                          // a new signal starts lit
            if (this.side !== 'none') this._end();
            this.side = s; this.anchor = now; this.beat = now; this.since = now; this.tap = isTap(v);
            return;
        }
        if (!isTap(v)) this.tap = false;                // the stalk went on from a tap to all the way
        const gap = now - this.beat;
        if (gap < BEAT_MIN) return;                     // the same message again, 80 ms later
        this.beat = now; this.since = now;
        if (gap > BEAT_MAX) { if (this.beats || !this._lit(now)) this.anchor = now; return; }    // some were lost
        this.gaps.push(gap);
        if (this.gaps.length >= 2) this.beats = true;
        if (this.gaps.length > 24) this.gaps.shift();
        this._follow(now);
    }
    /** A flash began at now, or a little before (a message is late, never early): the timer moves to it. */
    _follow(now) {
        const last = this.gaps.slice(-3);
        // a failed bulb: three quick ones in a row; back to the car's own pace with the first normal one
        this.pace = last.length === 3 && last.every((g) => g < PACE_MIN) ? median(last) : this.kept;
        const p = this.pace;
        let off = ((now - this.anchor) % p + p) % p;
        if (off > p / 2) off -= p;
        this.anchor = off <= 0 || this.gaps.length < 2 ? now : now - off * 0.75;
    }
    _lit(now) { const p = this.pace; return ((now - this.anchor) % p + p) % p < p * DUTY; }
    view(now) {
        if (this.side === 'none' || this.anchor === null) return null;
        const quiet = now - this.since;
        // the messages came with the flashes and stopped: the "off" was lost
        const max = this.beats ? STALE_BEATS * this.pace : this.tap ? TAP_MS : LONG_MS;
        if (quiet > max) return null;
        return { side: this.side, lit: this._lit(now) };
    }
    _log(src, v) {
        let text;
        try { text = JSON.stringify(v); } catch (e) { return; }
        // each value once a run, not once a flash
        const key = src + ':' + text;
        if (text === undefined || this.said[key] || this.lines >= MAX_LINES || !this.log) return;
        this.said[key] = true; this.lines++;
        this.log.info('turn signal: ' + src + ' ' + (text.length > MAX_CHARS ? text.slice(0, MAX_CHARS) + '...' : text) + ' -> ' + (sideOf(v) || 'not understood'));
    }
}

// the arrows' colours (I386) and the other arrow's look while one flashes
const COLORS = { green: [60, 230, 110], white: [242, 248, 255], yellow: [255, 220, 80], orange: [255, 150, 50], blue: [134, 227, 244] };
const OTHER = { gray: [70, 70, 70], white: [110, 112, 115], off: null };
const PREVIEW_MS = 15000, PREVIEW_KMH = 5;

/**
 * What hud-draw.js draws (its f.arrows), or null. v: view(); s: the settings { turnArrows, arrowColor, arrowOther, arrowY,
 * arrowGap, arrowSize, arrowBright }; preview: both lit to place them (after a change, standing). A real signal wins.
 */
function arrowsOf(v, s, preview) {
    if (!s || s.turnArrows === false) return null;
    const look = { color: COLORS[s.arrowColor] || COLORS.green, dim: s.arrowOther in OTHER ? OTHER[s.arrowOther] : OTHER.gray,
        bright: (Number(s.arrowBright) || 70) / 100, dy: Number(s.arrowY) || 0, gap: Number(s.arrowGap) || 0, size: Number(s.arrowSize) || 100 };
    if (v) {
        const on = (side) => (v.side === side || v.side === 'both' ? (v.lit ? 'lit' : 'dim') : 'dim');
        return Object.assign(look, { left: on('left'), right: on('right') });
    }
    return preview ? Object.assign(look, { left: 'lit', right: 'lit' }) : null;
}

module.exports = { Indicator, sideOf, arrowsOf, COLORS, OTHER, CYCLE_MS, DUTY, STALE_BEATS, TAP_MS, PREVIEW_MS, PREVIEW_KMH };
