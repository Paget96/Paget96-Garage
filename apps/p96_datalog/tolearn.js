// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
const Steady = (function () { try { return require('./kit/steady'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require('../../kit/runtime/steady'); } })();   // a clock that never goes back
/**
 * tolearn.js - engine unit values whose scale we do not know yet (T119, T268): the boost by other identifiers and the
 * asked and actual load. They are shown nowhere. A few raw answers at idle and at full throttle go to the app's log and
 * to Send a report, beside the values we do know, so one drive tells what they are.
 *
 *   const t = new ToLearn({ log });
 *   await t.step(ask, v, now)    once a round of the engine unit's reads (dme.js); ask(did) -> Promise of the reply or
 *                                null; v: { pedal %, rpm, manifold bar abs, boostTargetAbs bar abs, kPa }. It asks one
 *                                identifier, at most every GAP_MS, only in one of the two states, then never again
 *   t.lines()                    for the report: ['Raw F470: idle 01 02, full 03 04 (2.31 bar, target 2.40)']
 *   new RevLag(): .feed(tMs, rpm), .drawn(now), .text()   how often new revs come and how soon a frame has them
 *   new SpeedRate().feed(tMs, kmh); .text()   how often the car sends its speed while it changes (T247), or null
 *
 * Read only (22), and nothing of it says where the car is or whose it is. Node 8.
 */
const TO_LEARN = { 'F40B': 'manifold', 'F433': 'outside air', 'F470': 'boost asked and actual', 'F487': 'manifold, two sensors', '5813': 'load asked', '480C': 'load actual' };
const GAP_MS = 700, SAMPLES = 2, TRIES = 3, MAX_BYTES = 12;
const num = (x) => typeof x === 'number' && isFinite(x);
const hex = (b) => ('0' + b.toString(16)).slice(-2).toUpperCase();

/** 'idle' (foot off, the engine idling), 'full' (full throttle from 2000 rpm) or null. */
function stateOf(v) {
    if (!v || !num(v.pedal) || !num(v.rpm)) return null;
    return v.pedal < 2 && v.rpm > 400 && v.rpm < 1300 ? 'idle' : v.pedal >= 85 && v.rpm >= 2000 ? 'full' : null;
}

class ToLearn {
    constructor(o) { this.log = o && o.log; this.got = {}; this.bad = {}; this.next = 0; this.turn = 0; }
    /** The next identifier wanted in this state, or null. */
    want(state) {
        const ks = Object.keys(TO_LEARN);
        for (let i = 0; i < ks.length; i++) {
            const k = ks[(this.turn + i) % ks.length], g = this.got[k];
            if ((this.bad[k] || 0) < TRIES && !(g && g[state] && g[state].length >= SAMPLES)) { this.turn = (this.turn + i + 1) % ks.length; return k; }
        }
        return null;
    }
    async step(ask, v, now) {
        const st = stateOf(v);
        if (!st || now < this.next) return;
        const k = this.want(st);
        if (!k) return;
        this.next = now + GAP_MS;
        let r = null;
        try { r = await ask(parseInt(k, 16)); } catch (e) { r = null; }
        if (!Array.isArray(r) || !r.length) return;                       // no answer proves nothing
        if (r[0] === 0x7F) { if (r[2] !== 0x21 && r[2] !== 0x78) this.bad[k] = (this.bad[k] || 0) + 1; return; }
        if (r[0] !== 0x62 || r[1] * 256 + r[2] !== parseInt(k, 16) || r.length < 4) return;
        const raw = r.slice(3, 3 + MAX_BYTES).map(hex).join(' '), s = { raw: raw, manifold: v.manifold, target: v.boostTargetAbs, kPa: v.kPa, rpm: v.rpm };
        const g = this.got[k] = this.got[k] || {};
        (g[st] = g[st] || []).push(s);
        if (this.log) this.log.info('to learn: ' + k + ' ' + st + ' ' + raw + ', ' + Math.round(v.rpm) + ' rpm, ' + ToLearn.known(s) + (num(s.kPa) ? ', outside ' + s.kPa.toFixed(1) + ' kPa' : ''));
    }
    static known(s) { return (num(s.manifold) ? s.manifold.toFixed(2) + ' bar' : 'no manifold') + (num(s.target) ? ', target ' + s.target.toFixed(2) : ''); }
    lines() {
        return Object.keys(TO_LEARN).filter((k) => this.got[k]).map((k) => {
            const g = this.got[k], one = (st) => (g[st] ? st + ' ' + g[st][g[st].length - 1].raw + (st === 'full' ? ' (' + ToLearn.known(g[st][g[st].length - 1]) + ')' : '') : null);
            return 'Raw ' + k + ': ' + [one('idle'), one('full')].filter((x) => x).join(', ');
        });
    }
}

/** How often the car sends its speed: only gaps between two different speeds within a second count, the middle of them. */
class SpeedRate {
    constructor() { this.gaps = []; this.t = null; this.v = null; }
    feed(t, kmh) {
        if (!num(t) || !num(kmh) || kmh === this.v) return;
        const gap = this.t === null ? 0 : t - this.t;
        if (gap > 0 && gap < 1000 && kmh > 5) { this.gaps.push(gap); if (this.gaps.length > 200) this.gaps.shift(); }
        this.t = t; this.v = kmh;
    }
    text() {
        if (this.gaps.length < 40) return null;
        const g = this.gaps.slice().sort((a, b) => a - b), mid = g[g.length >> 1];
        return 'Speed: every ' + Math.round(mid) + ' ms (' + (1000 / mid).toFixed(0) + ' a second), quickest ' + Math.round(g[Math.floor(g.length / 20)]) + ' ms';
    }
}

/**
 * How late the revs are on the screen (owner 2027-01-01): how often a new engine speed comes while it changes, and how
 * long from it to the frame with it handed to the renderer. What the car takes before and the renderer after is not in it.
 */
class RevLag {
    constructor() { this.at = null; this.v = null; this.due = false; this.gap = [0, 0, 0]; this.lag = [0, 0, 0]; }
    static add(a, x) { a[0]++; a[1] += x; if (x > a[2]) a[2] = x; }
    /** A reading that came at `t`. */
    feed(t, rpm) {
        if (!num(t) || !num(rpm) || rpm === this.v) return;
        // a second without a change is an engine at a steady speed or off, not a slow car
        if (this.at !== null && t > this.at && t - this.at < 1000) RevLag.add(this.gap, t - this.at);
        this.at = t; this.v = rpm; this.due = true;
    }
    /** A frame drawn from the newest reading was handed over. */
    drawn(now) { if (this.due && now >= this.at) { RevLag.add(this.lag, now - this.at); } this.due = false; }
    /** Datalog left the screen: what came since is not late. */
    hidden() { this.due = false; }
    text() {
        const w = (a) => Math.round(a[1] / a[0]) + ' ms';
        if (this.gap[0] < 40 || !this.lag[0]) return null;
        return 'Revs: every ' + w(this.gap) + ', drawn ' + w(this.lag) + ' later, longest ' + Math.round(this.lag[2]) + ' ms';
    }
}

module.exports = { ToLearn, SpeedRate, RevLag, TO_LEARN, stateOf, SAMPLES, TRIES, GAP_MS };
