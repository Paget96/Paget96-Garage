// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * A call ringing (F201): BMW's call card on the HUD can outlast cluster-render's own wait for pop-ups, so the picture came
 * back over it while the phone still rang. The head unit's ConnectivityAggregator.aggregatedCallState is one value for all
 * the phone's calls: DISCONNECTED 0, INCOMING 1, ACTIVE 2, DIALING 3, HELD 4. Only INCOMING counts (the card sits on the
 * HUD then); a running or outgoing call keeps the picture. The picture comes back at once when the call is answered, and
 * BACK_MS after a ring that was declined or missed; a ring longer than MAX_RING_MS is let go, so a lost "call over" never
 * keeps the HUD off. cluster-render itself takes our picture down for as long as BMW's call card stands (its pop-up slot
 * 0x321), which is the whole call, a voice message through the car's microphone too when the phone sends it as a call: so
 * while keeps() is true the glass asks the renderer to hold our picture (layer yield 0; the cluster's warnings lock the
 * place and still win). What BMW does with its card then is not yet seen on a car. A head unit without the interface never sends it, and the HUD works as before. Same rule as Redline's call.js.
 *
 *   const c = new Call(log);
 *   c.feed(v, now)     an aggregatedCallState value (a name or a number, bare or in a one-field object)
 *   c.keeps(now)       true while a call runs, is dialled or held, and KEEP_MS after it
 *   c.running() / c.since()   a call is on (not ringing) / when it was answered on this clock, null: not known
 *   c.away(now)        true while the picture gives way to the call card (now: ms, a clock that is never set)
 */
const IFACE = 'de.bmw.infotainment.connectivity.telephony.ConnectivityAggregator';
const NAMES = { DISCONNECTED: 0, INCOMING: 1, ACTIVE: 2, DIALING: 3, HELD: 4 };
const LABEL = ['none', 'ringing', 'active', 'dialing', 'held'];
const BACK_MS = 2000, KEEP_MS = 3000, MAX_RING_MS = 90000;
const clock = () => { const h = process.hrtime(); return h[0] * 1e3 + h[1] / 1e6; };

/** The call state 0 to 4, else null. */
function stateOf(v) {
    if (v && typeof v === 'object') {
        const k = Object.keys(v);
        if (k.length !== 1) return null;
        v = v[k[0]];
    }
    if (typeof v === 'number') return v >= 0 && v <= 4 ? v : null;
    if (typeof v === 'string') { const n = NAMES[v.toUpperCase()]; return n === undefined ? null : n; }
    return null;
}

class Call {
    constructor(log) { this.log = log; this.state = null; this.ringAt = null; this.endAt = null; this.overAt = null; this.talkAt = null; this.odd = false; this.stale = false; }
    feed(v, now) {
        if (now === undefined) now = clock();
        const n = stateOf(v);
        if (n === null) { if (!this.odd && this.log) { this.odd = true; this.log.info('hud: call state not read: ' + JSON.stringify(v)); } return; }
        if (n === this.state) return;
        if (n === 1) { this.ringAt = now; this.stale = false; } else if (this.state === 1) this.endAt = n >= 2 ? null : now;
        // answered now; a call that ran before this app started has no known start
        if (n === 2 && this.state !== null && this.state !== 4) this.talkAt = now; else if (n < 2 || n === 3) this.talkAt = null;
        // the card stays a moment after the call: held until it has gone
        if (this.state >= 2 && n < 2) this.overAt = n === 0 ? now : null;
        if (this.log) this.log.info('hud: phone ' + LABEL[n] + (n === 1 ? ', the picture gives way to the call card' : ''));
        this.state = n;
    }
    /** 'none' | 'ringing' | 'active' | 'dialing' | 'held' | 'not known'. */
    word() { return this.state === null ? 'not known' : LABEL[this.state]; }
    running() { return this.state >= 2; }
    since() { return this.talkAt; }
    keeps(now) {
        if (now === undefined) now = clock();
        if (this.state >= 2) return true;
        return this.state === 0 && this.overAt !== null && now >= this.overAt && now - this.overAt < KEEP_MS;
    }
    away(now) {
        if (now === undefined) now = clock();
        if (this.state === 1) {
            if (now - this.ringAt <= MAX_RING_MS) return true;
            if (!this.stale && this.log) this.log.info('hud: still ringing after ' + MAX_RING_MS / 1000 + ' s, the picture back');
            this.stale = true;
            return false;
        }
        return this.endAt !== null && now >= this.endAt && now - this.endAt < BACK_MS;
    }
}

module.exports = { Call, stateOf, IFACE, BACK_MS, KEEP_MS, MAX_RING_MS };
