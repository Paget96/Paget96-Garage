// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * mapscard.js - does Maps on cluster draw its own turn card right now (T778)? Then ours (turnmark.js) stays away: two cards
 * with the same turn, one over the other. Its service answers every connection on its control socket with one status line:
 * state (showing), cluster (the map is on the cluster), turn_card (off, top, bottom, or phone for the phone's own card)
 * and turn_card_blocked (a setting of the car keeps the turns off it). It takes one connection at a time, and that place
 * belongs to its own app: so this looks for a moment, reads the line and hangs up, and says nothing to the service.
 *
 *   const m = new MapsCard(log);
 *   m.look(now)     while our card would show: asks at most every EVERY_MS
 *   m.drawn(now)    true: theirs is on the cluster; false: it is not, or Maps on cluster is not there; null: not known yet
 *                   (for WAIT_MS at most, then false)
 *   m.close()
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const net = require('net');

const SOCKET = '/dev/shm/waze-on-cluster/ctl.sock';
const EVERY_MS = 20000;      // the driver changes its card or its map rarely
const BUSY_MS = 3000;        // its own app holds the line: soon again
const WAIT_MS = 1500;        // our card waits this long for the first answer
const LINE_MAX = 16384;

/** One status line of the service -> true | false, or null when it says nothing about the card (busy, another line). */
function read(line) {
    let m;
    try { m = JSON.parse(line); } catch (e) { return null; }
    if (!m || m.ev !== 'status' || m.reason === 'busy') return null;
    if (m.turn_card_blocked) return false;
    const card = m.turn_card, on = card === 'top' || card === 'bottom' || card === 'phone' || Number(m.carplay_card) === 1;
    return on && m.state === 'showing' && String(m.cluster) !== '0';
}

class MapsCard {
    constructor(log, path) { this.log = log; this.path = path || SOCKET; this.known = null; this.next = null; this.since = null; this.sock = null; }
    look(now) {
        if (this.since === null) this.since = now;
        if (this.sock || (this.next !== null && now < this.next)) return;
        this.next = now + EVERY_MS;
        let buf = '', got = null, s;
        try { s = net.connect(this.path); } catch (e) { this._set(false); return; }
        this.sock = s;
        const end = (v, wait) => {
            if (this.sock !== s) return;
            this.sock = null;
            clearTimeout(late);
            if (wait) this.next = now + wait;
            if (v !== null) this._set(v);
            s.destroy();
        };
        const safe = (fn) => (a) => { try { fn(a); } catch (e) { end(null, EVERY_MS); } };
        const late = setTimeout(safe(() => end(null, BUSY_MS)), 1000);
        s.setEncoding('utf8');
        s.on('data', safe((d) => {
            buf += d;
            for (let i = buf.indexOf('\n'); i >= 0 && got === null; i = buf.indexOf('\n')) { got = read(buf.slice(0, i)); buf = buf.slice(i + 1); }
            if (got !== null) end(got); else if (buf.length > LINE_MAX) end(null, BUSY_MS);
        }));
        // no service: not installed, or not running
        s.on('error', safe((e) => { const gone = e && (e.code === 'ENOENT' || e.code === 'ECONNREFUSED'); end(gone ? false : null, gone ? 0 : EVERY_MS); }));
        s.on('close', () => end(null, BUSY_MS));
    }
    _set(v) {
        if (v !== this.known && this.log && (v || this.known)) this.log.info('turn card: Maps on cluster ' + (v ? 'draws its own, ours stays away' : 'draws none now'));
        this.known = v;
    }
    drawn(now) {
        if (this.known !== null) return this.known;
        return this.since === null || now - this.since < WAIT_MS ? null : false;
    }
    close() { const s = this.sock; this.sock = null; if (s) s.destroy(); this.since = null; this.next = null; this.known = null; }
}

module.exports = { MapsCard, read, EVERY_MS, BUSY_MS, WAIT_MS };
