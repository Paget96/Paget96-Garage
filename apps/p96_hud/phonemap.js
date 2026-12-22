// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * phonemap.js - is there a phone's map to put between our dials (T784, I505)? Maps on cluster keeps what it does in a
 * file anyone may read, one status line: state (showing, starting, idle, error, frozen), cluster (its map is wanted on
 * the cluster), hosted (its map is in another app's picture). A second file changes about every second while a phone
 * sends its map. Both are only read, once a second and only while our cluster picture wants the map; nothing is said to it.
 *
 *   const m = new PhoneMap();
 *   m.look(now)     asks at most every EVERY_MS
 *   m.state(now)    { live, inside }: live, a phone sends its map for the cluster; inside, it is being drawn in the place
 *                   an app gave it. Both false when nothing is known
 *   m.close()
 *
 * A service that stopped leaves its last line behind: with the second file unchanged for STALE_MS there is no map.
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const fs = require('fs');

const DIR = '/run/waze-on-cluster';
const EVERY_MS = 1000, STALE_MS = 15000;
const NONE = { live: false, inside: false };

/** One status line -> { live, inside }. */
function read(line) {
    let m;
    try { m = JSON.parse(line); } catch (e) { return NONE; }
    if (!m || typeof m !== 'object' || Number(m.cluster) !== 1 || Number(m.bmw_route) === 1) return NONE;
    if (m.state === 'showing') return { live: true, inside: Number(m.hosted) === 1 };
    // behind our own picture its slot is taken: a map that waits for a place is one we can give it
    return { live: m.state === 'starting' && !/renderer/.test(String(m.reason || '')), inside: false };
}

class PhoneMap {
    constructor(dir) { this.dir = dir || DIR; this.last = NONE; this.next = null; this.busy = false; this.stamp = null; this.beat = null; this.turn = 0; }
    look(now) {
        if (this.busy || (this.next !== null && now < this.next)) return;
        this.next = now + EVERY_MS; this.busy = true;
        const turn = this.turn;
        const done = (s) => { if (turn !== this.turn) return; this.busy = false; this.last = s; };
        fs.stat(this.dir + '/probe.txt', (e, st) => {
            if (e || !st) { done(NONE); return; }
            const stamp = st.mtime.getTime();
            if (turn === this.turn && stamp !== this.stamp) { this.stamp = stamp; this.beat = now; }
            fs.readFile(this.dir + '/status.json', 'utf8', (err, text) => done(err ? NONE : read(text)));
        });
    }
    state(now) { return this.beat === null || now - this.beat > STALE_MS ? NONE : this.last; }
    close() { this.turn++; this.busy = false; this.last = NONE; this.next = null; this.stamp = null; this.beat = null; }
}

module.exports = { PhoneMap, read, DIR, EVERY_MS, STALE_MS };
