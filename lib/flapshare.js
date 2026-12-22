// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * lib/flapshare.js - what the exhaust flap did after its wheel key, shared with our other apps, as lib/regenshare.js
 * shares the filter: Exhaust sets the flap and reads it back, the HUD app writes it on the cluster or the glass for
 * SHOW_MS, Datalog can sound it. Read only for them: this file never asks the car anything.
 *
 * Two files in /tmp, written whole (beside, then renamed), readable by the other apps (0644):
 *   p96-flapkey-p96_exhaust.json  { v: 1, app, show, sound }   there while the key is on: the others get ready
 *   p96-flap-p96_exhaust.json     { v: 1, t: ms, app, state, mode, why }   one after each hold; new when t changes
 * state: 'open' | 'closed' | 'auto' (what the flap does as far as the car says), 'failed' (nothing changed), 'practice'
 * (the flap control is not armed, nothing was sent). why: 'read' (the car reads back what was asked), 'taken' (it took the
 * command, it gives no reading), 'other' (it reads back something else than asked; state is what it reads), 'rule' (auto,
 * and a rule holds it open or closed now: mode says which), 'answer' (no answer), 'refused', 'busy' (not now).
 *
 * Node 8. Every call is guarded: a folder that cannot be written only means nothing is shared.
 */
const path = require('path');
const SHOW_MS = 3500, SKEW_MS = 2000, V = 1, APP = 'p96_exhaust', NAME = 'p96-flap-' + APP + '.json', KEY_NAME = 'p96-flapkey-' + APP + '.json';
const STATES = ['open', 'closed', 'auto', 'failed', 'practice'], WHYS = ['read', 'taken', 'other', 'rule', 'answer', 'refused', 'busy'];

// /tmp in the car; on a Windows PC the user's temp folder, never a folder at the root of the drive (as lib/battshare.js)
let winTmp = null;
const tmpDir = () => {
    if (process.env.P96_TMP) return process.env.P96_TMP;
    if (process.platform !== 'win32') return '/tmp';
    if (!winTmp) { winTmp = path.join(require('os').tmpdir(), 'p96-garage'); try { require('fs').mkdirSync(winTmp); } catch (e) { /* there already */ } }
    return winTmp;
};
const low = (a) => (a === 'OPEN' ? 'open' : a === 'CLOSED' ? 'closed' : 'auto');

/**
 * What to say after a hold. mode: the flap mode the hold set (OPEN, CLOSED, AUTO); views: every flap's view() (flap.js)
 * once its command is over; sent: false when the car was not there to take one. The worst flap speaks for both.
 */
function result(mode, views, sent) {
    if (sent === false || !views || !views.length) return { state: 'failed', mode: low(mode), why: 'answer' };
    if (views[0].simulated) return { state: 'practice', mode: low(mode), why: null };
    const bad = views.filter((v) => v.accepted !== true)[0];
    if (bad) return { state: 'failed', mode: low(mode), why: bad.notNow ? 'busy' : bad.error === 'no answer' ? 'answer' : 'refused' };
    const odd = views.filter((v) => v.requested !== 'OEM' && v.confirmed !== 'UNKNOWN' && v.confirmed !== v.requested)[0];
    if (odd) return { state: low(odd.confirmed), mode: low(mode), why: 'other' };
    const req = views[0].requested;
    if (mode === 'AUTO') return req === 'OEM' ? { state: 'auto', mode: 'auto', why: 'taken' } : { state: 'auto', mode: low(req), why: 'rule' };
    // CLOSED over the engine speed limit goes back to the car (flap.js guard)
    if (req === 'OEM') return { state: 'auto', mode: low(mode), why: 'other' };
    return { state: low(req), mode: low(mode), why: views.every((v) => v.confirmed === v.requested) ? 'read' : 'taken' };
}

/** The two lines of the sign: { title, sub, bad }. */
function words(n) {
    if (!n) return null;
    if (n.state === 'practice') return { title: 'Flap: practice', sub: 'nothing was sent', bad: true };
    if (n.state === 'failed') return { title: 'Flap not switched', sub: n.why === 'answer' ? 'the car did not answer' : n.why === 'busy' ? 'the car says not now' : 'the car refused', bad: true };
    const title = 'Flap: ' + n.state;
    if (n.why === 'other') return { title: title, sub: 'the car did not follow', bad: true };
    if (n.why === 'rule') return { title: title, sub: n.mode === 'open' ? 'your rule: open now' : 'your rule: closed now', bad: false };
    if (n.state === 'auto') return { title: title, sub: 'the car decides', bad: false };
    return { title: title, sub: n.why === 'read' ? 'confirmed by the car' : 'sent, not read back', bad: false };
}

class FlapShare {
    /** o: tmp (folder), fs, now (for tests) */
    constructor(o) { o = o || {}; this.fs = o.fs || require('fs'); this.dir = o.tmp || tmpDir(); this.now = o.now || Date.now; this.key = null; }
    _write(name, j) {
        const file = path.join(this.dir, name), tmp = file + '.' + process.pid + '.tmp';
        try {
            this.fs.writeFileSync(tmp, JSON.stringify(j), { mode: 0o644 });
            try { this.fs.chmodSync(tmp, 0o644); } catch (e) { /* the umask's mode stays */ }
            this.fs.renameSync(tmp, file);
            return true;
        } catch (e) { try { this.fs.unlinkSync(tmp); } catch (e2) { /* not there */ } return false; }
    }
    /** The key is on (o { show, sound }) or off (null): written only when it changes. */
    ready(o) {
        const k = o ? JSON.stringify([!!o.show, !!o.sound]) : '';
        if (k === this.key) return;
        this.key = k;
        if (o) this._write(KEY_NAME, { v: V, app: APP, show: !!o.show, sound: !!o.sound });
        else try { this.fs.unlinkSync(path.join(this.dir, KEY_NAME)); } catch (e) { /* not there */ }
    }
    put(r) { return this._write(NAME, { v: V, t: this.now(), app: APP, state: r.state, mode: r.mode, why: r.why }); }
}

const read = (o, name) => {
    o = o || {};
    try {
        const j = JSON.parse((o.fs || require('fs')).readFileSync(path.join(o.tmp || tmpDir(), name), 'utf8'));
        return j && j.v === V && j.app === APP ? j : null;
    } catch (e) { return null; }
};
/** For the other apps: { show, sound } while the key is on, else null. */
function asked(o) { const j = read(o, KEY_NAME); return j ? { show: j.show === true, sound: j.sound === true } : null; }
/** The note of the last hold while it is under ms old (SHOW_MS), else null. */
function take(o) {
    const j = read(o, NAME), now = ((o && o.now) || Date.now)(), ms = (o && o.ms) || SHOW_MS;
    if (!j || STATES.indexOf(j.state) < 0 || (j.why != null && WHYS.indexOf(j.why) < 0) || typeof j.t !== 'number') return null;
    return j.t - now > SKEW_MS || now - j.t >= ms ? null : j;
}

module.exports = { FlapShare, result, words, take, asked, SHOW_MS, NAME, KEY_NAME };
