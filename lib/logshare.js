// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * logshare.js - an app's whole log to the phone, as one text file (T794). Settings, Log, To the phone: the screen shows a
 * QR code, a phone on the car's own Wi-Fi opens it and saves the file. Nothing goes to the internet and nothing is
 * installed on the phone. p96-renderd serves it (renderer/src/phonefile.c): the address is random, the file is there
 * only until a phone has it, at most 10 minutes, and goes with the app. Another renderer cannot: no button there.
 *
 * What is in the file: which app and when, every line of Send a report, then the app's log, the older part first, then
 * the renderer's own log, then the files the app adds. Every VIN is masked, in plain text and in the hex a control unit
 * answers with; the renderer masks once more.
 *
 *   const share = new LogShare({ gpu: () => display.gpu, text: () => '...', name: 'p96_standby', log, vin: () => null })
 *   share.available()    the renderer in use can do it (the button is drawn only then)
 *   share.start()        offers the file; again: a new code
 *   share.stop()         takes it back
 *   share.state          '' none, 'wait' asked, 'up' (share.url, share.until), 'opened', 'sent', 'over', 'refused',
 *                        'nowifi', 'firewall', 'failed'
 *   share.onChange       called when it changes
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const LIFE_MS = 600000;                 // the renderer's PHONE_LIFE_S
const MAX = 4 * 1024 * 1024 - 1024;     // its PHONE_MAX, less some
const ONE_MAX = 512 * 1024;             // of the renderer's log and of each file an app adds: the newest part
const ANSWER_MS = 25000;                // no answer by then: it did not work
const STATES = { 1: 'up', 2: 'opened', 3: 'sent', 4: 'over', 5: 'refused', 6: 'nowifi', 7: 'firewall', 8: 'failed' };
const LIVE = ['up', 'opened'];
const RENDERER_LOG = '/run/p96-renderd/renderd.log';

/* ---------- what must not be in it ---------- */
const VIN = /(^|[^A-Za-z0-9_])[A-HJ-NPR-Z0-9]{17}(?![A-Za-z0-9_])/gi;
// a control unit's answer in the log, as bytes ("62 F1 90 57 42 ..." or without spaces): 17 letters and digits in a row
const HEX = /(?:[0-9A-Fa-f]{2}[ ,:-]?){17,}/g;
function maskHex(run) {
    const b = run.match(/[0-9A-Fa-f]{2}/g).map((h) => parseInt(h, 16));
    const vinByte = (c) => (c >= 48 && c <= 57) || (c >= 65 && c <= 90 && c !== 73 && c !== 79 && c !== 81);
    for (let i = 0; i + 17 <= b.length; i++) {
        const w = b.slice(i, i + 17);
        if (w.every(vinByte) && w.some((c) => c < 58) && w.some((c) => c > 64)) return '<VIN>';
    }
    return run;
}
/** Text with every VIN as <VIN>; vin: the car's own when the app read it, then its last 7 signs go too. */
function mask(text, vin) {
    let t = String(text == null ? '' : text);
    const own = /^[A-HJ-NPR-Z0-9]{17}$/i.test(String(vin || '')) ? String(vin).toUpperCase() : null;
    if (own) t = t.replace(new RegExp(own, 'gi'), '<VIN>').replace(new RegExp('(^|[^A-Za-z0-9])' + own.slice(10) + '(?![A-Za-z0-9])', 'gi'), '$1<VIN>');
    return t.replace(VIN, (m, before) => (/[0-9]/.test(m) ? before + '<VIN>' : m)).replace(HEX, maskHex);
}

/** A file's text, its last `max` bytes from a line's start; null when it cannot be read. */
function tail(file, max) {
    const fs = require('fs');
    let fd = null;
    try {
        fd = fs.openSync(file, 'r');
        const size = fs.fstatSync(fd).size, n = Math.min(size, max), b = Buffer.alloc(n);
        const got = fs.readSync(fd, b, 0, n, size - n);
        let t = b.toString('utf8', 0, got);
        if (size > n) t = '(the newest ' + Math.round(n / 1024) + ' of ' + Math.round(size / 1024) + ' KB)\n' + t.slice(t.indexOf('\n') + 1);
        return t;
    } catch (e) { return null; } finally { if (fd !== null) { try { fs.closeSync(fd); } catch (e) { /* closed */ } } }
}

/** The one text: parts = [{ title, text }]; an empty one is left out; too long: the oldest lines of the longest go. */
function join(parts, vin) {
    const list = parts.filter((p) => p && p.text).map((p) => ({ title: p.title, text: mask(p.text, vin) }));
    const size = () => list.reduce((n, p) => n + Buffer.byteLength(p.text) + p.title.length + 32, 0);
    for (let over = size() - MAX; over > 0; over = size() - MAX) {
        const p = list.reduce((a, b) => (Buffer.byteLength(b.text) > Buffer.byteLength(a.text) ? b : a));
        const b = Buffer.from(p.text), cut = b.indexOf(10, Math.min(b.length - 1, over + 64));
        p.text = '(shortened: its oldest lines are left out)\n' + (cut < 0 ? '' : b.toString('utf8', cut + 1));
    }
    return list.map((p) => '===== ' + p.title + ' =====\n' + p.text.replace(/\s*$/, '') + '\n').join('\n');
}

class LogShare {
    constructor(opts) {
        this.o = opts;
        this.state = '';
        this.url = null;
        this.until = 0;             // the wall clock when it goes, ms
        this.size = 0;
        this.onChange = null;
        this.client = null;         // the renderer connection it was offered on
        this.timer = null;
        this._phone = (state, text) => this._on(state, text);
        this._closed = () => { if (this.live() || this.state === 'wait') this._set('over'); };
    }
    available() {
        const g = this.o.gpu();
        return !!(g && g.phoneCan && g.phoneCan());
    }
    live() { return LIVE.indexOf(this.state) >= 0; }
    start(words) {
        const g = this.o.gpu();
        this._follow(g);
        if (!this.available()) { this._set('failed'); return false; }
        let text;
        try { text = this.o.text(); } catch (e) { this._warn(e); this._set('failed'); return false; }
        const d = new Date(), two = (n) => (n < 10 ? '0' : '') + n;
        const name = this.o.name + '_log_' + d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + '.txt';
        const body = Buffer.from(text), w = words || {};
        this.size = body.length; this.url = null;
        if (!body.length || !g.phoneFile([name, w.title || name, w.button || 'Save the log', w.note || ''], body)) { this._set('failed'); return false; }
        this._set('wait');
        this.timer = setTimeout(() => { try { this.timer = null; if (this.state === 'wait') { this.stop(); this._set('failed'); } } catch (e) { this._warn(e); } }, ANSWER_MS);
        if (this.timer.unref) this.timer.unref();
        return true;
    }
    stop() {
        if ((this.live() || this.state === 'wait' || this.state === 'sent') && this.client) { try { this.client.phoneFile(null); } catch (e) { /* the connection went, the file with it */ } }
        this._set('');
    }
    _follow(g) {
        if (this.client === g) return;
        if (this.client) { this.client.removeListener('phone', this._phone); this.client.removeListener('close', this._closed); }
        this.client = g || null;
        if (g) { g.on('phone', this._phone); g.on('close', this._closed); }
    }
    _on(state, text) {
        const s = STATES[state] || 'failed';
        if (!this.state) return;                               // taken back meanwhile
        if (s === 'up') { this.url = text; this.until = Date.now() + LIFE_MS; }
        if (s === 'over' && this.state === 'sent') return;     // the phone has it: that is what the screen goes on saying
        this._set(s);
    }
    _set(s) {
        if (this.timer && s !== 'wait') { clearTimeout(this.timer); this.timer = null; }
        if (LIVE.indexOf(s) < 0) this.url = null;
        if (s === this.state) return;
        this.state = s;
        if (this.o.log && s) this.o.log.info('log to the phone: ' + s);
        if (this.onChange) { try { this.onChange(); } catch (e) { this._warn(e); } }
    }
    _warn(e) { if (this.o.log && this.o.log.warn) this.o.log.warn('log to the phone: ' + (e && e.message ? e.message : e)); }
}

module.exports = { LogShare, mask, tail, join, LIFE_MS, MAX, ONE_MAX, RENDERER_LOG };
