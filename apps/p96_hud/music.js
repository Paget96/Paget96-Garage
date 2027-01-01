// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * music.js - what plays, for the equalizer on our cluster picture (cluster-wide.js): the song, how far it is, and the
 * height of sixteen columns. The car gives apps no sound to measure, so the columns are an animation: they move only while
 * the car says that music plays, fall to nothing when it stops, and go with the song's name a little later.
 *
 * The car's MediaPlayer (de.bmw.infotainment.entertainment.mediaplayer), one watch per source, only listened to; nothing
 * is sent to it. Its answers are read as Standby's Now playing reads them (apps/p96_standby/nowplaying.js; a test keeps
 * the two alike):
 *     currentItemMetadata   a list of { key, value }: 3 title, 5 artist, 9 album artist
 *     currentItemTime       { elapsed, total } in ms
 *     playerState           0 unknown, 1 play, 2 stop, 3 pause, 4 and 5 fast forward and back
 *
 *   const m = new Music();
 *   m.handlers(source, now)   the handlers of one source's watch; now(): ms
 *   m.frame(t, alive)         null, or { title, artist, elapsed, total, playing, levels }; alive(source): its provider is there
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const IFACE = 'de.bmw.infotainment.entertainment.mediaplayer.MediaPlayer';
/** Bluetooth (two phones), CarPlay, Android Auto, USB. */
const SOURCES = ['ExternalDeviceBtA', 'ExternalDeviceBtB', 'CarPlayMedia', 'AndroidAutoProjected', 'ExternalDeviceUsbFrontA'];
const KEY = { 3: 'TITLE', 5: 'ARTIST', 9: 'ALBUM_ARTIST' };
const MAX_TEXT = 200, MAX_MS = 24 * 3600000;
const KEEP_MS = 4000;          // the song's name stays this long after a pause: the gap between two songs is no end
const STEP_MS = 160;           // a new picture of the columns about six times a second
const BARS = 16, TOP = 5;
const num = (v) => typeof v === 'number' && isFinite(v);

/** A playerState as the car sends it, a number or a name: does it play? */
function plays(v) {
    if (v && typeof v === 'object' && !Array.isArray(v)) { const ks = Object.keys(v); if (ks.length === 1) return plays(v[ks[0]]); }
    if (num(v)) return v === 1 || v === 4 || v === 5;
    return /FAST_?FORWARD|FFWD|FAST_?BACKWARD|FBWD|REWIND|PLAY$/.test(String(v === null || v === undefined ? '' : v).toUpperCase());
}
/**
 * A metadata value's text. The car wraps it in an object that names its kind ({ stringValue: 'A song' }; a G30's log of
 * 2026-12-31 has TITLE:object, F593), some send the text itself. A wrapped number, a picture's bytes or null is no text.
 */
const inner = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? (typeof v.stringValue === 'string' ? v.stringValue : typeof v.value === 'string' ? v.value : null) : v);
const text = (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, MAX_TEXT) : '');
function metaOf(v) {
    const list = Array.isArray(v) ? v : v && Array.isArray(v.items) ? v.items : v && Array.isArray(v.metadata) ? v.metadata : [], o = {};
    list.forEach((it) => {
        if (!it || typeof it !== 'object') return;
        const k = num(it.key) ? KEY[it.key] : typeof it.key === 'string' ? it.key.toUpperCase().replace(/^METADATA_KEY_|^KEY_/, '') : null;
        if (k && !(k in o)) o[k] = inner(it.value);
    });
    return { title: text(o.TITLE), artist: text(o.ARTIST) || text(o.ALBUM_ARTIST) };
}
function timeOf(v) {
    const ok = (n) => (num(n) && n >= 0 && n <= MAX_MS ? n : null), total = ok(v && v.total);
    return { elapsed: ok(v && v.elapsed), total: total === 0 ? null : total };      // a stream: no length
}

/** A steady number 0..1 for a column and a step. */
function noise(i, n) { let h = Math.imul(i * 374761393 + n * 668265263 | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
/** The columns at t: a beat that falls off, stronger in the low ones on the left, and each column's own restlessness. */
function levels(t) {
    const n = Math.floor(t / STEP_MS), s = n * STEP_MS / 1000, beat = (s * 1.9) % 1, kick = Math.exp(-beat * 3.4), half = Math.exp(-((s * 1.9 + 0.5) % 1) * 5), out = [];
    for (let i = 0; i < BARS; i++) {
        const low = Math.max(0, 1 - i / 6), high = i / (BARS - 1), swell = 0.5 + 0.5 * Math.sin(s * (0.7 + i * 0.09) + i * 1.7);
        const v = 0.16 + 0.62 * low * kick + 0.34 * high * half + 0.3 * swell * (1 - 0.4 * low) + 0.34 * (noise(i, n) - 0.35);
        out.push(Math.max(0, Math.min(TOP, Math.round(v * TOP * (1 - 0.18 * high)))));
    }
    return out;
}

class Music {
    constructor() { this.src = {}; this.lastAt = null; this.last = null; }
    _one(s) { return this.src[s] || (this.src[s] = { meta: null, time: { elapsed: null, total: null }, at: 0, on: false, since: 0 }); }
    handlers(source, now) {
        return {
            currentItemMetadata: (v) => { this._one(source).meta = metaOf(v); },
            currentItemTime: (v) => { const o = this._one(source); o.time = timeOf(v); o.at = now(); },
            playerState: (v) => {
                const o = this._one(source), on = plays(v), t = now();
                if (on === o.on) return;
                if (on) o.since = t; else o.time.elapsed = this._elapsed(o, t);      // the time runs from now, or stands
                o.at = t; o.on = on;
            },
        };
    }
    _elapsed(o, t) {
        if (o.time.elapsed === null) return null;
        const e = o.time.elapsed + (o.on && t > o.at ? t - o.at : 0);
        return o.time.total !== null ? Math.min(o.time.total, e) : e;
    }
    frame(t, alive) {
        let best = null;
        Object.keys(this.src).forEach((s) => {
            const o = this.src[s];
            if (o.on && o.meta && (o.meta.title || o.meta.artist) && !(alive && !alive(s)) && (!best || o.since > best.since)) best = o;
        });
        if (best) { this.last = best; this.lastAt = t; } else if (!this.last || !(t - this.lastAt < KEEP_MS)) { this.last = null; return null; }
        const o = this.last;
        return { title: o.meta.title, artist: o.meta.artist, elapsed: this._elapsed(o, t), total: o.time.total, playing: !!best, levels: best ? levels(t) : levels(t).map(() => 0) };
    }
}

module.exports = { IFACE, SOURCES, Music, levels, plays, metaOf, timeOf, KEEP_MS, STEP_MS, BARS, TOP };
