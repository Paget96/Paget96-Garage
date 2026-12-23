// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * How late the speed on the glass is (owner 2026-12-23: it must be exact and without delay), for the report: how often the
 * car sends its speed while it drives, and how long from a new speed to the frame with it handed to the renderer. What the
 * car's bus takes before and the cluster after is not in it. The numbers only, no speed is kept.
 *
 *   s.sample(at, kmh)   at: when the car's last speed came     s.sent(at, now)   a frame made from it went out
 *   s.old(at, kmh, now) true: the car drove and has sent no speed for OLD_MS, the number is not shown any more
 */
const OLD_MS = 5000, MOVE = 3;
class SpeedLag {
    constructor() { this.at = null; this.gap = [0, 0, 0]; this.lag = [0, 0, 0]; this.sentAt = null; }
    static add(a, v) { a[0]++; a[1] += v; if (v > a[2]) a[2] = v; }
    sample(at, kmh) {
        if (typeof at !== 'number' || at === this.at) return;
        if (this.at !== null && kmh >= MOVE && at > this.at) SpeedLag.add(this.gap, at - this.at);
        this.at = at;
    }
    sent(at, now) {
        if (typeof at !== 'number' || at === this.sentAt || now < at) return;
        this.sentAt = at;
        SpeedLag.add(this.lag, now - at);
    }
    old(at, kmh, now) { return typeof at === 'number' && kmh >= MOVE && now - at > OLD_MS; }
    lines() {
        const w = (a) => Math.round(a[1] / a[0]) + ' ms, at most ' + Math.round(a[2]) + ' ms';
        return [this.gap[0] ? 'Speed from the car every ' + w(this.gap) : '', this.lag[0] ? 'Speed to the HUD in ' + w(this.lag) : ''].filter(Boolean);
    }
}
module.exports = { SpeedLag, OLD_MS };
