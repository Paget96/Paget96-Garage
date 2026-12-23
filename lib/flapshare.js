// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * lib/flapshare.js - what an app did after its wheel key, shared with our other apps, as lib/regenshare.js shares the
 * filter: the exhaust flap first (Exhaust), then Health's Recorder and Datalog's xDrive switch, and what Health watches (a rule, the head unit). The HUD app writes it on
 * the cluster or the glass for SHOW_MS, Datalog can sound it, so it is seen or heard with the app closed and without a
 * head-up display. Read only for them: this file never asks the car anything.
 *
 * Two files an app in /tmp, written whole (beside, then renamed), readable by the other apps (0644):
 *   p96-flapkey-<app>.json  { v: 1, app, show, sound }   there while the key is on: the others get ready
 *   p96-flap-<app>.json     { v: 1, t: ms, app, state, mode, why }   one after each hold; new when t changes
 * The flap's state: 'open' | 'closed' | 'auto' (what the flap does as far as the car says), 'failed' (nothing changed),
 * 'practice' (the flap control is not armed, nothing was sent). why: 'read' (the car reads back what was asked), 'taken'
 * (it took the command, it gives no reading), 'other' (it reads back something else than asked; state is what it reads),
 * 'rule' (auto, and a rule holds it open or closed now: mode says which), 'answer' (no answer), 'refused', 'busy' (not now),
 * 'high' and 'nospeed' (a CLOSE not sent: the engine is over the limit of Exhaust's settings, or its speed is not known).
 * Another app's state is one of its own in SIGNS below, the words with it: no text comes out of the file.
 *
 * Node 8. Every call is guarded: a folder that cannot be written only means nothing is shared.
 */
const path = require('path');
const SHOW_MS = 3500, SKEW_MS = 2000, V = 1, APP = 'p96_exhaust';
const nameOf = (app) => 'p96-flap-' + app + '.json', keyNameOf = (app) => 'p96-flapkey-' + app + '.json';
const NAME = nameOf(APP), KEY_NAME = keyNameOf(APP);
/** The other apps' signs: state -> [title, sub, bad, the tone]. */
const SIGNS = {
    p96_datalog: {
        ask: ['Switch xDrive off?', 'open Datalog to confirm', true, 'warn'],
        normal: ['xDrive: back to normal', 'confirmed by the car', false, 'open'],
        failed: ['xDrive not switched', 'open Datalog to see why', true, 'failed'],
    },
    p96_health: {
        kept: ['Last minutes kept', 'in Health, Recorder', false, 'auto'],
        // what Health watches with another screen in front (T343): no key, its Settings, Signs over other apps
        rule: ['Your rule fired', 'see Health, Rules', true, 'warn'],
        busy: ['Head unit is busy', 'see Health, Head unit', true, 'warn'],
        low: ['Little free memory', 'see Health, Head unit', true, 'warn'],
    },
};
const APPS = [APP].concat(Object.keys(SIGNS));
const signOf = (n) => (n && Object.prototype.hasOwnProperty.call(SIGNS, n.app) && Object.prototype.hasOwnProperty.call(SIGNS[n.app], n.state) ? SIGNS[n.app][n.state] : null);
const STATES = ['open', 'closed', 'auto', 'failed', 'practice'], WHYS = ['read', 'taken', 'other', 'rule', 'answer', 'refused', 'busy', 'high', 'nospeed'];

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
    // CLOSED with no engine speed goes back to the car, over the limit it opens (flap.js guard)
    if (req === 'OEM') return { state: 'auto', mode: low(mode), why: 'other' };
    return { state: low(req), mode: low(mode), why: views.every((v) => v.confirmed === v.requested) ? 'read' : 'taken' };
}

/** The two lines of the sign: { title, sub, bad }. */
function words(n) {
    if (!n) return null;
    const s = signOf(n);
    if (s) return { title: s[0], sub: s[1], bad: s[2] };
    if (n.state === 'practice') return { title: 'Flap: practice', sub: 'nothing was sent', bad: true };
    if (n.why === 'high' || n.why === 'nospeed') return { title: 'Flap not closed', sub: n.why === 'high' ? 'engine speed too high' : 'no engine speed from the car', bad: true };
    if (n.state === 'failed') return { title: 'Flap not switched', sub: n.why === 'answer' ? 'the car did not answer' : n.why === 'busy' ? 'the car says not now' : 'the car refused', bad: true };
    const title = 'Flap: ' + n.state;
    if (n.why === 'other') return { title: title, sub: 'the car did not follow', bad: true };
    if (n.why === 'rule') return { title: title, sub: n.mode === 'open' ? 'your rule: open now' : 'your rule: closed now', bad: false };
    if (n.state === 'auto') return { title: title, sub: 'the car decides', bad: false };
    return { title: title, sub: n.why === 'read' ? 'confirmed by the car' : 'sent, not read back', bad: false };
}

class FlapShare {
    /** o: app (Exhaust when not given), tmp (folder), fs, now (for tests) */
    constructor(o) { o = o || {}; this.app = o.app || APP; this.fs = o.fs || require('fs'); this.dir = o.tmp || tmpDir(); this.now = o.now || Date.now; this.key = null; }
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
        if (o) this._write(keyNameOf(this.app), { v: V, app: this.app, show: !!o.show, sound: !!o.sound });
        else try { this.fs.unlinkSync(path.join(this.dir, keyNameOf(this.app))); } catch (e) { /* not there */ }
    }
    put(r) { return this._write(nameOf(this.app), { v: V, t: this.now(), app: this.app, state: r.state, mode: r.mode, why: r.why }); }
}

const read = (o, name, app) => {
    o = o || {};
    try {
        const j = JSON.parse((o.fs || require('fs')).readFileSync(path.join(o.tmp || tmpDir(), name), 'utf8'));
        return j && j.v === V && j.app === app ? j : null;
    } catch (e) { return null; }
};
/** For the other apps: { show, sound } while a key is on in any app, else null. */
function asked(o) {
    const on = APPS.map((a) => read(o, keyNameOf(a), a)).filter(Boolean);
    return on.length ? { show: on.some((j) => j.show === true), sound: on.some((j) => j.sound === true) } : null;
}
/** One app's note while it is under ms old, else null. */
function noteOf(o, app) {
    const j = read(o, nameOf(app), app), now = ((o && o.now) || Date.now)(), ms = (o && o.ms) || SHOW_MS;
    if (!j || typeof j.t !== 'number') return null;
    if (app === APP ? STATES.indexOf(j.state) < 0 || (j.why != null && WHYS.indexOf(j.why) < 0) : !signOf(j)) return null;
    return j.t - now > SKEW_MS || now - j.t >= ms ? null : j;
}
/** The newest note of the last holds while it is under ms old (SHOW_MS), else null; o.sound: only of an app that asks for the tone. */
function take(o) {
    const all = APPS.map((a) => { const k = o && o.sound ? read(o, keyNameOf(a), a) : null; return o && o.sound && !(k && k.sound === true) ? null : noteOf(o, a); }).filter(Boolean);
    return all.sort((a, b) => b.t - a.t)[0] || null;
}
/** The tone for a note (lib/sound.js NOTES). */
const tone = (n) => { const s = signOf(n); return s ? s[3] : n.state === 'practice' || n.why === 'other' ? 'failed' : n.state; };

module.exports = { FlapShare, result, words, take, asked, tone, SIGNS, SHOW_MS, NAME, KEY_NAME };
