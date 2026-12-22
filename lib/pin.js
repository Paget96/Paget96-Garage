// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * pin.js - an optional PIN in front of everything in an app that changes the car (T264). Off until the driver turns it on
 * in Settings and types a 4 digit PIN twice. Locked, the app shows everything as before; a control that would send
 * something, or change what is sent, opens the PIN pad instead, and does what was tapped once the PIN is right. Unlocked
 * once, it stays so until the app leaves the screen.
 *
 *   PIN        kept as a salted SHA-256 hash in the app's data folder, never as digits, never in the log or a report.
 *              5 wrong tries, then 60 s before the next. The count and the wait are saved too, so a restart gives no
 *              fresh tries: a wait cut short by a restart runs again in full
 *   forgotten  nobody is locked out of their own car: Forgot the PIN on the pad turns the lock off after 30 minutes with
 *              the app running. The right PIN meanwhile stops that
 *   what is free  is the app's choice: pages, help, and always what stops or gives back (Stop, Stop all)
 *
 *   const lock = new Pin({ load: () => json, save: (json) => ..., now: steady ms, log })
 *   lock.guard(act, ['help', 'stop'])   every function of act but those named waits for the PIN while locked
 *   lock.row                            the Settings row; lock.set('on' | 'off') when it is tapped, lock.on for its value
 *   lock.hidden()                       the app left the screen: locked again, the pad closed
 *   lock.dialog(UI)                     for UI.dialogHold, or null; lock.sig() for the redraw check; lock.tick() a second
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const crypto = require('crypto');

const TRIES = 5, WAIT_MS = 60000, FORGOT_MS = 30 * 60000;
const ROW = { key: 'pinLock', label: 'PIN lock', hint: 'A PIN before anything is changed', help: 'On: the first change after opening the app asks for your 4 digit PIN. Looking around and stopping never do', type: 'choice', default: 'off',
    options: [['off', 'Off'], ['on', 'On']] };
const TITLES = { new: 'Choose a 4 digit PIN', again: 'Type the same PIN again', open: 'Type your PIN', off: 'Type your PIN' };
const hashOf = (pin, salt) => crypto.createHash('sha256').update(salt + ':' + pin).digest('hex');

class Pin {
    constructor(o) {
        this.o = o; this.now = o.now;
        let s = null;
        try { s = o.load(); } catch (e) { /* nothing saved: no lock */ }
        s = s && typeof s === 'object' && typeof s.salt === 'string' && typeof s.hash === 'string' ? s : {};
        this.salt = s.salt || null; this.hash = s.hash || null;
        this.tries = s.tries > 0 && s.tries < TRIES ? Math.floor(s.tries) : 0;
        this.waitTill = s.wait === true ? this.now() + WAIT_MS : 0;
        this.open = false; this.forgotAt = null;
        this.pad = null;          // { mode, text, first, msg }
        this.then = null;         // what was tapped, done once the PIN is right
    }
    get on() { return !!this.hash; }
    get locked() { return this.on && !this.open; }
    get row() { return ROW; }
    save() {
        try { this.o.save(this.on ? { salt: this.salt, hash: this.hash, tries: this.tries, wait: this.waitS() > 0 } : {}); } catch (e) { if (this.o.log) this.o.log.warn('pin: not saved: ' + e); }
    }
    /** Seconds left of the wait after too many wrong tries, 0 for none. */
    waitS() { return Math.max(0, Math.ceil((this.waitTill - this.now()) / 1000)); }
    /** Minutes until a forgotten PIN is dropped, null when that was not asked. */
    forgotMin() { return this.forgotAt === null ? null : Math.max(0, Math.ceil((this.forgotAt + FORGOT_MS - this.now()) / 60000)); }
    ask(mode, then) { this.pad = { mode: mode, text: '', first: null, msg: '' }; this.then = then || null; }
    /** Run fn now, or once the PIN is right. */
    run(fn) { if (this.locked) { this.ask('open', fn); return undefined; } return fn(); }
    guard(act, free) {
        Object.keys(act).forEach((k) => {
            const fn = act[k];
            if (typeof fn !== 'function' || free.indexOf(k) >= 0) return;
            act[k] = (...a) => this.run(() => fn.apply(act, a));
        });
        return act;
    }
    /** The Settings row tapped: on asks for a new PIN twice, off for the PIN. */
    set(v) { if ((v === 'on') === this.on) return; this.ask(v === 'on' ? 'new' : 'off'); }
    key(k) {
        const p = this.pad;
        if (!p) return;
        if (k === 'delete') p.text = p.text.slice(0, -1);
        else if (/^[0-9]$/.test(k) && p.text.length < 4) p.text += k;
    }
    cancel() { this.pad = null; this.then = null; }
    hidden() { this.open = false; this.cancel(); }
    drop() { this.salt = null; this.hash = null; this.tries = 0; this.waitTill = 0; this.open = false; this.forgotAt = null; this.save(); }
    forgot() { if (this.on && this.forgotAt === null) this.forgotAt = this.now(); }
    /** Call about once a second while the app runs. */
    tick() {
        if (this.forgotAt === null || this.now() - this.forgotAt < FORGOT_MS) return;
        this.drop(); this.cancel();
        if (this.o.log) this.o.log.info('pin: forgotten, the lock is off');
    }
    ok() {
        const p = this.pad;
        if (!p) return;
        if (p.text.length !== 4) { p.msg = 'Four digits'; return; }
        if (p.mode === 'new') { this.pad = { mode: 'again', text: '', first: p.text, msg: '' }; return; }
        if (p.mode === 'again') {
            if (p.text !== p.first) { this.ask('new'); this.pad.msg = 'The two differed'; return; }
            this.salt = this.o.random ? this.o.random() : crypto.randomBytes(16).toString('hex');
            this.hash = hashOf(p.text, this.salt); this.tries = 0; this.waitTill = 0; this.open = true;
            this.save(); this.cancel();
            return;
        }
        if (this.waitS() > 0) { p.text = ''; return; }
        if (hashOf(p.text, this.salt) !== this.hash) {
            p.text = ''; this.tries++;
            p.msg = 'Wrong PIN';
            if (this.tries >= TRIES) { this.tries = 0; this.waitTill = this.now() + WAIT_MS; p.msg = ''; }
            this.save();
            return;
        }
        const then = this.then;
        this.tries = 0; this.waitTill = 0; this.forgotAt = null; this.open = true; this.cancel();
        if (p.mode === 'off') this.drop(); else this.save();
        if (then) then();
    }
    sig() { const p = this.pad; return [this.on, this.open, p && [p.mode, p.text.length, p.msg, this.waitS()], this.forgotMin()]; }
    /** The pad: four places, the digits and delete; every key a touch target and a controller stop. */
    dialog(UI) {
        const p = this.pad, C = UI.C, asks = p && (p.mode === 'open' || p.mode === 'off');
        if (!p) return null;
        const wait = asks ? this.waitS() : 0, min = asks ? this.forgotMin() : null;
        const body = (c, x, y, w, hh) => {
            const fy = y - 8, bw = 52;
            for (let i = 0; i < 4; i++) {
                const bx = x + i * (bw + 12);
                c.roundRect(bx, fy, bw, 52, 10, C.glassFill);
                if (i < p.text.length) c.circle(bx + bw / 2, fy + 26, 9, C.text);
            }
            const msg = wait ? 'Wait ' + wait + ' s' : p.msg || (min !== null ? 'Off in ' + min + ' min' : '');
            if (msg) c.text(msg, x + w, fy + 34, 17, C.amber, { align: 'right', literal: true });
            const keys = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['delete', '0', '']], kw = Math.floor((w - 2 * 10) / 3),
                kh = hh ? Math.max(34, Math.min(44, Math.floor((hh - 75) / 4))) : 44;      // a low dialog (iDrive 8): the last row stays off the buttons
            keys.forEach((row, ri) => row.forEach((k, ci) => {
                if (!k) return;
                const kx = x + ci * (kw + 10), ky = fy + 62 + ri * (kh + 7);
                c.roundRect(kx, ky, kw, kh, 10, C.glassFill);
                c.text(k, kx + kw / 2, ky + kh / 2 + (k === 'delete' ? 6 : 8), k === 'delete' ? 18 : 22, k === 'delete' ? C.dim : C.text, { font: 'label', align: 'center', literal: true });
                if (c.target) c.target(kx, ky, kw, kh, () => this.key(k), 'p96pin|' + k, 8);
            }));
        };
        const buttons = [{ label: 'Cancel', run: () => this.cancel() }];
        if (asks && min === null) buttons.push({ label: 'Forgot the PIN', run: () => this.forgot() });
        buttons.push({ label: 'OK', kind: 'primary', run: () => this.ok() });
        return { label: 'PIN lock', title: TITLES[p.mode], w: 620, h: 470, body: body, buttons: buttons };
    }
}

/** A lock kept in a file of the app's data folder. */
function fileLock(file, now, log) {
    const fs = require('fs');
    return new Pin({ now: now, log: log, load: () => JSON.parse(fs.readFileSync(file, 'utf8')),
        save: (j) => { fs.writeFileSync(file + '.tmp', JSON.stringify(j)); fs.renameSync(file + '.tmp', file); } });
}

module.exports = { Pin, fileLock, ROW, TRIES, WAIT_MS, FORGOT_MS };
