// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * lib/keypage.js - the window where the driver tries the wheel key an app answers to, or picks another one, the same in
 * every app (lib/wheelkey.js does the reading and the learning; nothing is sent to the car but the read).
 *
 *   const page = new KeyPage({ hold (wheelkey Hold), app: 'p96_exhaust', key() -> key, save(key), other (what to do on a
 *                              car without the list), from, to (the hold in ms, 1 to 3 s when not given), live() -> false while the car cannot be asked, log, now });
 *   page.open('try' | 'pick')   page.close()   page.dialog(UI) for UI.dialogHold, or null   page.sig() for the redraw check
 *
 * Trying: a lamp that lights while the key is down, and that it was seen. Picking: let go, hold a key, the name of the one
 * seen, OK keeps it; Cancel leaves the old one. Closed by the app when it leaves the screen, so the list is not read on.
 */
const WK = (function () { try { return require('./garage_wheelkey'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require('./wheelkey'); } })();
const SILENT_MS = 6000;

const SAY = {
    rest: ['Let go of every key', ''],
    wait: ['Hold the key you want', 'About 2 seconds, then let go.'],
    waitAny: ['Hold the button you want', 'On the wheel or elsewhere in the car. About 2 seconds, then let go.'],
    seen: ['Keep holding', ''],
    held: ['Seen. Now let go', ''],
    none: ['No key seen', 'The car reports only some of the wheel\'s keys. Try another one.'],
    noneAny: ['No button seen', 'The car does not tell apps about this one, so it cannot be used. Try another, or put the app on a favourite button.'],
    two: ['More than one key', 'Hold one key alone, or try another one.'],
    stuck: ['This one stays switched', 'It did not go back when you let go. Try another key.'],
    risk: ['Not this one', 'It belongs to the brakes, the gears, the engine or the car\'s safety.'],
    resume: ['Not this one', 'It is the cruise control\'s Resume: it can set the car moving.'],
};

class KeyPage {
    constructor(o) { this.o = o; this.now = o.now || (() => Date.now()); this.mode = null; }
    open(mode) {
        this.mode = mode === 'pick' ? 'pick' : 'try';
        this.at = this.now();
        const h = this.o.hold, key = this.mode === 'try' ? this.o.key() : null;
        this.w = this.mode === 'pick' ? (h.learn ? h.learn() : new WK.Learn(this.o.now ? { now: this.o.now } : null)) : h.trial ? h.trial(key) : new WK.Try(key);
        this.heard = false;
        const w = this.w, feed = w.feed.bind(w);
        w.feed = (b) => { this.heard = true; feed(b); };
        this.o.hold.watch(w);
    }
    close() { if (!this.mode) return; this.mode = null; this.w = null; this.o.hold.watch(null); }
    /** Why the keys cannot be read now: 'list' (this car has none), 'other' (none, but other buttons), 'stand', 'silent', or null. */
    stop() {
        const h = this.o.hold;
        if (h.supported === false) return 'list';
        if (!h.ready()) return 'stand';
        if (this.w && this.w.alive) return null;                              // buttons are announced: no need of the diagnostic link
        if (h.list0 === false && this.mode === 'try' && this.w.list !== false) return 'other';
        if ((this.o.live && this.o.live() === false) || (!this.heard && this.now() - this.at > SILENT_MS)) return 'silent';
        return null;
    }
    /** What stands in the way of the key just learned: null, 'resume' or an app's title. */
    no() { return this.w && this.w.key ? WK.refuse(this.w.key, WK.uses(this.o.table), this.o.app, this.o.from, this.o.to) : null; }
    keep() { const k = this.w && this.w.key; if (!k || this.no()) return; this.o.save(k); this.open('try'); }
    /** { title, text, lamp: 'off' | 'on' | 'ok' | 'bad', warn, ok }. */
    view() {
        const s = this.stop();
        if (s === 'list') return { title: 'This car does not list its wheel keys', text: this.o.other, lamp: 'bad', dead: true };
        if (s === 'stand') return { title: 'Stand still, ignition on', text: 'The wheel\'s keys are read only while the car stands.', lamp: 'off' };
        if (s === 'silent') return { title: 'The car does not answer now', text: 'Try again in a moment, with the ignition on.', lamp: 'bad' };
        if (s === 'other') return { title: 'This car does not list its wheel keys', text: 'Choose another button instead.', lamp: 'bad' };
        const w = this.w;
        if (this.mode === 'try') {
            return { title: WK.nameOf(w.key), text: w.down ? 'Pressed: the car reports this key.' : w.times ? 'Seen. This key works here.' : 'Press it now: the lamp lights when the car reports it.', lamp: w.down ? 'on' : w.times ? 'ok' : 'off' };
        }
        if (w.state === 'done') {
            const no = this.no();
            if (no === 'resume') return { title: SAY.resume[0], text: SAY.resume[1], lamp: 'bad' };
            if (no) return { title: 'Already used', key: WK.nameOf(w.key), text: 'Another app answers to this key:', app: no, lamp: 'bad' };
            return { title: WK.nameOf(w.key), text: 'Tap OK to use this key.', lamp: 'ok', ok: true, job: WK.jobOf(w.key),
                warn: WK.isCancel(w.key) ? '' : 'It also keeps its own job in the car. Do not pick a key that does something when held: voice, phone, volume, or one that can set the car moving.' };
        }
        const any = w.alive && SAY[w.state + 'Any'];
        const q = any || SAY[w.state === 'seen' && w.held ? 'held' : w.state], short = w.state === 'wait' && w.short;
        return { title: q[0], text: short ? 'That was too short: hold it for about 2 seconds.' : q[1], lamp: w.state === 'seen' ? 'on' : w.over ? 'bad' : 'off' };
    }
    sig() { if (!this.mode) return null; const v = this.view(); return [this.mode, v.title, v.text, v.lamp, v.app, v.job]; }
    dialog(UI) {
        if (!this.mode) return null;
        const C = UI.C, v = this.view(), pick = this.mode === 'pick';
        const body = (c, x, y, w) => {
            const col = v.lamp === 'on' ? C.blue : v.lamp === 'ok' ? C.green : v.lamp === 'bad' ? C.amber : C.dim;
            c.circle(x + 26, y + 22, 26, C.glassFill);
            c.circle(x + 26, y + 22, v.lamp === 'off' ? 8 : 16, col);
            const tx = x + 76, tw = w - 76;
            UI.fitText(c, v.title, tx, y + 18, 28, C.text, { font: 'label', literal: true }, tw);
            let yy = y + 52;
            const para = (s, px, py, pw, size, k, step) => { UI.wrap(c, s, size, pw).forEach((ln) => { c.text(ln, px, py, size, k, { font: 'label', literal: true }); py += step; }); return py; };
            if (v.text) yy = para(v.text, tx, yy, tw, 20, C.soft, 28);
            if (v.app) { c.text(v.app, tx, yy, 22, C.text, { font: 'label', literal: true }); yy += 28; }
            if (v.job) yy = para(v.job, tx, yy, tw, 20, C.text, 28);
            if (v.warn) yy = para(v.warn, x, Math.max(yy + 14, y + 104), w, 18, C.amber, 26) + 2;
            // how high the words really are, for the panel's height from the next frame on
            this.fit = { of: sig, h: Math.max(56, yy - 16 - y) };
        };
        // as high as its words (a fixed 360 left a big empty middle, 2026-12-23): measured by the body once it is
        // drawn, until then reckoned from the length of the words
        const sig = [v.title, v.text, v.app, v.job, v.warn].join('|'), rows = (q, per) => (q ? Math.ceil(String(UI.litText ? UI.litText(q) : q).length / per) : 0);
        const guess = Math.max(56, 34 + rows(v.text, 54) * 28 + (v.app ? 28 : 0) + rows(v.job, 54) * 28 + (v.warn ? Math.max(14, 0) + rows(v.warn, 72) * 26 + 6 : 0));
        const bh = this.fit && this.fit.of === sig ? this.fit.h : guess;
        const buttons = [{ label: pick ? 'Cancel' : 'Close', run: () => this.close() }];
        if (v.dead) { /* only the way out */ }
        else if (!pick) buttons.push({ label: 'Choose another key', run: () => this.open('pick') });
        else if (this.w.over && !v.ok) buttons.push({ label: 'Try again', kind: 'primary', run: () => this.open('pick') });
        else if (v.ok) { buttons.push({ label: 'Again', run: () => this.open('pick') }); buttons.push({ label: 'OK', kind: 'primary', run: () => this.keep() }); }
        return { label: pick ? 'Choose a key' : 'Try the key', w: 820, h: Math.max(236, 48 + 36 + bh + 16 + 70 + 10), body: body, buttons: buttons };
    }
}

module.exports = { KeyPage, SAY, SILENT_MS };
