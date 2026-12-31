// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/*
 * sound.js - a short warning chime from the car's speakers (I98, D69 item 10), off in every app until the driver turns
 * it on.
 *
 * The head unit's audio manager (GENIVI CommandControl, instance 1) joins an app's audio source to the front speakers
 * (sink 1024); BMW's media player has an instance per app source that plays a file once its source is joined. We use
 * the overlay source (1048): the chime plays over the music, as a navigation prompt does, and the music is not stopped.
 *
 * The rules (F258): no volume is ever set through the audio manager (another app that did left the music unable to go
 * up again); the chime's loudness is in the file itself, and the volume knob moves our source while it is joined, as
 * the app's text says. A join a crash left open is closed at the next start, so the music is never left lowered; a
 * disconnect that fails is tried once more, and while the join is still listed its note stays, so the next start
 * closes it (F353). The WAV is readable by everyone (0644): BMW's player runs as another user.
 *
 *   const s = new Sound({ signals, log, dir });  s.start();
 *   s.chime()        one at a time; a chime asked while one plays is dropped, not queued (a warning is about now)
 *   s.state          'off here' | 'waiting' | 'ready'
 *
 * Quiet during a call (T501, I435): the head unit's ConnectivityAggregator.aggregatedCallState is one value for all the
 * phone's calls (DISCONNECTED 0, INCOMING 1, ACTIVE 2, DIALING 3, HELD 4, as the HUD's call.js reads it). While it says
 * a call rings, runs, dials or is held, chime() plays nothing. A value we cannot read changes nothing (logged once), and
 * a lost "call over" never keeps the chime off for good: a ring counts for at most 90 s, a call for at most 4 hours.
 * An app declares CALL_SIGNALS beside SIGNALS to have it; without them the chime plays as before.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const AM = 'org.genivi.am.commandinterface.CommandControl', MP = 'de.bmw.infotainment.entertainment.mediaplayer.MediaPlayer';
const SOURCE = 1048, PLAYER = 'OapGenericOverlay', SPEAKERS = 1024, JOINED = 2;
const RATE = 44100, WAIT_AM_MS = 20000, CALL_MS = 4000, JOIN_MS = 2000, RETRY_MS = 500;

/** The chime: two soft notes a fifth apart (A5, E6), each a quick rise and a long fade, as 16-bit mono PCM in a WAV. */
const NOTES = {
    warn: [[0, 880], [0.16, 1318.5]],
    // the exhaust flap after its wheel key (lib/flapshare.js): one high note open, two the same auto, two down closed,
    // three low ones not switched
    open: [[0, 1046.5]], auto: [[0, 784], [0.22, 784]], closed: [[0, 784], [0.22, 523.3]], failed: [[0, 330], [0.18, 330], [0.36, 330]],
};
function chimeWav(level, kind) {
    const notes = NOTES[kind] || NOTES.warn, len = kind === 'failed' ? 0.85 : 0.7, n = Math.round(RATE * len), out = Buffer.alloc(44 + n * 2);
    const amp = Math.max(0.1, Math.min(1, level == null ? 0.6 : level)) * 0.3 * 32767;      // two notes sum to under half scale
    out.write('RIFF', 0); out.writeUInt32LE(36 + n * 2, 4); out.write('WAVE', 8);
    out.write('fmt ', 12); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
    out.writeUInt32LE(RATE, 24); out.writeUInt32LE(RATE * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34);
    out.write('data', 36); out.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++) {
        const t = i / RATE;
        let v = 0;
        notes.forEach((q) => {
            const u = t - q[0];
            if (u < 0) return;
            const env = Math.min(1, u / 0.006) * Math.exp(-u * 6);
            v += env * Math.sin(2 * Math.PI * q[1] * u);
        });
        out.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * amp))), 44 + i * 2);
    }
    return out;
}

const CALL = 'de.bmw.infotainment.connectivity.telephony.ConnectivityAggregator', CALL_FIELD = 'aggregatedCallState';
const CALL_NAMES = { DISCONNECTED: 0, INCOMING: 1, ACTIVE: 2, DIALING: 3, HELD: 4 };
const RING_MS = 90000, CALL_MAX_MS = 4 * 3600000;
const clock = () => { const h = process.hrtime(); return h[0] * 1e3 + h[1] / 1e6; };
/** The call state 0 to 4 (a name or a number, bare or in a one-field object), else null. */
function callState(v) {
    if (v && typeof v === 'object') {
        const k = Object.keys(v);
        if (k.length !== 1) return null;
        v = v[k[0]];
    }
    if (typeof v === 'number') return v >= 0 && v <= 4 && Math.floor(v) === v ? v : null;
    if (typeof v === 'string') { const n = CALL_NAMES[v.toUpperCase()]; return n === undefined ? null : n; }
    return null;
}

const later = (ms) => new Promise((r) => setTimeout(r, ms));
const idOf = (r) => (r && typeof r === 'object' ? (r.mainConnectionID != null ? r.mainConnectionID : r.connectionID) : r);
const listOf = (r) => (Array.isArray(r) ? r : r && typeof r === 'object' ? (Object.keys(r).map((k) => r[k]).filter(Array.isArray)[0] || []) : []);

class Sound {
    /** o = { signals (the kit's), log, dir (the app's data folder: the open join is noted there), level (0..1) } */
    constructor(o) {
        this.sig = o.signals; this.log = o.log || { info() {}, warn() {} };
        this.note = o.dir ? path.join(o.dir, 'sound-open.json') : null;
        this.file = path.join(o.tmp || (os.tmpdir ? os.tmpdir() : '/tmp'), 'p96-chime.wav');
        this.level = o.level; this.waitMs = o.waitMs || WAIT_AM_MS;
        this.am = null; this.player = null; this.playing = false; this.state = 'waiting';
        this.clock = o.clock || clock; this.call = null; this.callAt = 0; this.callOdd = false; this.quietSaid = false;
    }
    start() {
        if (!this.sig || typeof this.sig.proxy !== 'function' || typeof this.sig.call !== 'function') { this.state = 'off here'; return Promise.resolve(false); }
        if (!this.ready) {
            this._watchCall();
            this.ready = this._find();
        }
        return this.ready;
    }
    _watchCall() {
        if (typeof this.sig.watch !== 'function') return;
        try {
            Promise.resolve(this.sig.watch(CALL, '1', { [CALL_FIELD]: (v) => this.callFeed(v) }, this.log)).catch(() => { /* not declared or no phone part: the chime as before */ });
        } catch (e) { /* the same */ }
    }
    /** An aggregatedCallState value from the car. */
    callFeed(v) {
        const n = callState(v);
        if (n === null) { if (!this.callOdd) { this.callOdd = true; this.log.info('sound: call state not read: ' + String(JSON.stringify(v)).slice(0, 80)); } return; }
        if (n === this.call) return;
        this.call = n; this.callAt = this.clock(); this.quietSaid = false;
    }
    /** true while the phone rings (at most 90 s) or a call runs, dials or is held (at most 4 hours). */
    inCall() {
        if (!this.call) return false;
        return this.clock() - this.callAt < (this.call === 1 ? RING_MS : CALL_MAX_MS);
    }
    async _find() {
        for (let tries = 0; tries < 30 && !this.stopped; tries++) {
            try {
                const p = await this.sig.proxy(AM, '1');
                await this.sig.call(p, 'getListMainConnections', {}, CALL_MS);
                this.am = p; this.state = 'ready';
                await this._closeLeftOver();
                return true;
            } catch (e) { await later(this.waitMs); }
        }
        this.state = 'off here';
        return false;
    }
    async _closeLeftOver() {
        let id = null;
        try { id = JSON.parse(fs.readFileSync(this.note, 'utf8')).id; } catch (e) { return; }
        if (await this._leave(id, 1)) this.log.info('sound: closed the join a stop left open (' + id + ')');
    }
    /** true / false: the join is listed or not; null when the list could not be read. */
    async _listed(id) {
        try {
            return listOf(await this.sig.call(this.am, 'getListMainConnections', {}, CALL_MS)).some((x) => x && idOf(x) === id);
        } catch (e) { return null; }
    }
    /**
     * Closes our join, trying `tries` times more after a failure. The note goes only once the join is closed or no
     * longer listed; otherwise it stays, so the next start closes it and the music is not left lowered (F353).
     */
    async _leave(id, tries) {
        for (let k = 0; ; k++) {
            try {
                await this.sig.call(this.am, 'disconnect', { mainConnectionID: id }, CALL_MS);
                break;
            } catch (e) {
                if (k < tries) { await later(RETRY_MS); continue; }
                if (await this._listed(id) !== false) { this.log.warn('sound: the join ' + id + ' did not close (' + String((e && e.message) || e).slice(0, 80) + '), closed at the next start'); return false; }
                break;      // gone already
            }
        }
        if (this.note) try { fs.unlinkSync(this.note); } catch (e) { /* gone */ }
        return true;
    }
    stop() { this.stopped = true; }
    /** Plays the chime once (kind: NOTES, the warning when none); resolves true when the player took it. Never throws. */
    async chime(kind) {
        if (!this.am || this.playing) return false;
        if (this.inCall()) {
            if (!this.quietSaid) { this.quietSaid = true; this.log.info('sound: no chime, a call is on'); }
            return false;
        }
        this.playing = true;
        let id = null, ok = false;
        try {
            fs.writeFileSync(this.file, chimeWav(this.level, kind), { mode: 0o644 });
            try { fs.chmodSync(this.file, 0o644); } catch (e) { /* the umask's then */ }
            id = idOf(await this.sig.call(this.am, 'connect', { sourceID: SOURCE, sinkID: SPEAKERS }, CALL_MS));
            if (id != null && this.note) { try { fs.writeFileSync(this.note, JSON.stringify({ id: id })); } catch (e) { /* no folder */ } }
            for (let t = 0; t < JOIN_MS; t += 100) {
                const c = listOf(await this.sig.call(this.am, 'getListMainConnections', {}, CALL_MS)).filter((x) => x && x.sourceID === SOURCE && x.sinkID === SPEAKERS)[0];
                if (c && c.connectionState === JOINED) break;
                await later(100);
            }
            if (!this.player) this.player = await this.sig.proxy(MP, PLAYER);
            await this.sig.call(this.player, 'playFile', { path: this.file, languageCode: 0 }, CALL_MS);
            ok = true;
            await later(900);
        } catch (e) { this.log.warn('sound: ' + String((e && e.message) || e).slice(0, 120)); } finally {
            if (id != null) await this._leave(id, 1);
            this.playing = false;
        }
        return ok;
    }
}

/** The signals an app.json declares for the chime (tests/signals.test.js checks an app that requires this has them). */
const SIGNALS = {
    [AM]: { _optional: 'the warning chime (lib/sound.js): our audio source to the speakers', _instances: '1', _methods: ['getListMainConnections', 'connect', 'disconnect'] },
    [MP]: { _optional: 'the warning chime (lib/sound.js): the car\'s media player for apps', _instances: PLAYER, _methods: ['playFile'] },
};

/** The call state, for an app that keeps the chime quiet during a call (T501); optional, read only. */
const CALL_SIGNALS = {
    [CALL]: { _optional: 'no warning chime during a phone call (lib/sound.js)', [CALL_FIELD]: 'rs' },
};

/*
 * The car's volume level for our full screen pages (T495, I428, upstream JustAnotherPU/ridetube and
 * maxkrikoun-gif/mgu-krikun). A full screen page hides the car's own volume pop-up, so a turn of the volume knob showed
 * nothing. This only listens; it never sets a volume (F258).
 *
 * The same audio manager (CommandControl, instance 1): getListMainSinks names the cabin sink (MainSink, else sink 1);
 * mainSinkSoundPropertyChanged type 44 is the 0 to 100 the car shows, sinkMuteStateChanged says muted (MS_MUTED or 1)
 * or not (MS_UNMUTED or 2). The property number is not confirmed on a car. volumeChanged is (others' apps, in cars): the
 * cabin sink's own scale, 0 to 62 on one car, 55 the top on another. So until a type 44 level has come, a turn of the knob
 * shows as a bar with no number, measured against 62 or the highest value heard (F589). The first 6 are logged too.
 *
 *   const v = new Volume({ signals, log });  v.start();
 * Every app's page needs it, but only an app that already uses the audio manager may ask for it (a unit without the
 * interface refuses an app that lists it), so the ones that do (Datalog, Video) pass id: each change then goes into
 * /tmp/p96-volume-<id>.json too, and lib/ui.js draws it on the page of whichever Garage app is in front.
 *   v.shown()   -> null, or { level (0..100 or null), muted } for 2 s after a change (lib/ui.js volumePill draws it)
 */
const LEVEL_TYPE = 44, SHOW_MS = 2000, RAW_LOG = 6, RAW_TOP = 62, AM_TRIES = 30;
const num = (x) => (typeof x === 'number' && isFinite(x) ? x : null);

/** The cabin sink's raw volume in a getListMainSinks answer, or null. */
function sinkVolume(r, id) {
    const m = listOf(r).filter((s) => s && s.sinkID === id)[0];
    return m ? num(m.volume) : null;
}
/** The cabin sink's id from a getListMainSinks answer: the one named MainSink, else 1. */
function mainSinkOf(r) {
    const m = listOf(r).filter((s) => s && /^mainsink$/i.test(String(s.name || '')))[0];
    return m && num(m.sinkID) !== null ? m.sinkID : 1;
}

class Volume {
    /** o = { signals (the kit's), log, clock, id (the app's: every change is also written for the other apps), tmp } */
    constructor(o) {
        o = o || {};
        this.sig = o.signals; this.log = o.log || { info() {} }; this.clock = o.clock || clock;
        this.sink = 1; this.level = null; this.muted = false; this.at = -Infinity; this.raw = 0; this.said = false;
        this.rawNow = null; this.rawTop = RAW_TOP; this.waitMs = o.waitMs || WAIT_AM_MS; this.on = false;
        this.file = o.id ? path.join(o.tmp || process.env.P96_TMP || (process.platform !== 'win32' ? '/tmp' : os.tmpdir()), 'p96-volume-' + o.id + '.json') : null;
    }
    start() {
        const s = this.sig;
        if (!s || typeof s.proxy !== 'function' || typeof s.on !== 'function') return Promise.resolve(false);
        return this._listen(0);
    }
    /** The app can start before the car's audio manager does: tried again every 20 s, for 10 minutes. */
    async _listen(tries) {
        const s = this.sig;
        try {
            const p = await s.proxy(AM, '1');
            const on = (name, fn) => Promise.resolve(s.on(p, name, fn, this.log)).catch(() => {});
            await Promise.all([
                on('mainSinkSoundPropertyChanged', (v) => this.property(v)),
                on('sinkMuteStateChanged', (v) => this.mute(v)),
                on('volumeChanged', (v) => this.rawVolume(v)),
            ]);
            this.on = true; this._write();
            if (typeof s.call === 'function') this._sinks(p, 0);
            return true;
        } catch (e) {
            if (tries + 1 < AM_TRIES) this._later(() => this._listen(tries + 1));
            return false;
        }
    }
    _later(fn) { const t = setTimeout(() => { try { fn(); } catch (e) { /* the level is not shown then */ } }, this.waitMs); if (t && t.unref) t.unref(); }
    /** Which sink is the cabin's, and how loud it is now (so only a change is shown). */
    _sinks(p, tries) {
        Promise.resolve().then(() => this.sig.call(p, 'getListMainSinks', {}, CALL_MS)).then((r) => {
            this.sink = mainSinkOf(r);
            const v = sinkVolume(r, this.sink);
            if (v !== null && this.rawNow === null) { this.rawNow = v; this.rawTop = Math.max(this.rawTop, v); }
        }).catch(() => { if (tries + 1 < AM_TRIES) this._later(() => this._sinks(p, tries + 1)); });
    }
    _mine(v) { return !v || typeof v !== 'object' || v.sinkID == null || v.sinkID === this.sink; }
    /** mainSinkSoundPropertyChanged: { sinkID, soundProperty: { type, value } } (or the property alone). */
    property(v) {
        if (!this._mine(v)) return;
        const p = v && v.soundProperty ? v.soundProperty : v;
        if (!p || num(p.type) !== LEVEL_TYPE) return;
        const val = num(p.value);
        if (val === null || val < 0 || val > 100) return;
        this.level = Math.round(val); this._changed();
    }
    /** sinkMuteStateChanged: { sinkID, muteState } with MS_MUTED / 1 or MS_UNMUTED / 2. */
    mute(v) {
        if (!this._mine(v)) return;
        const m = v && typeof v === 'object' ? v.muteState : v;
        const on = m === 1 || /^MS_MUTED$/i.test(String(m)) ? true : m === 2 || /^MS_UNMUTED$/i.test(String(m)) ? false : null;
        if (on === null) return;
        this.muted = on; this._changed();
    }
    _changed() {
        this.at = this.clock(); this.n = (this.n || 0) + 1;
        if (!this.said) { this.said = true; this.log.info('volume: the car tells its level (' + (this.level === null ? 'raw ' + this.rawNow : this.level) + (this.muted ? ', muted' : '') + ')'); }
        this._write();
    }
    /** The note for the other apps' pages; n counts the changes, 0 when the app only listens so far (the report's line). */
    _write() {
        if (!this.file) return;
        try { fs.writeFileSync(this.file + '.tmp', JSON.stringify({ level: this.level, part: this.part(), muted: this.muted, n: this.n || 0 }), { mode: 0o644 }); fs.chmodSync(this.file + '.tmp', 0o644); fs.renameSync(this.file + '.tmp', this.file); } catch (e) { /* no /tmp: nothing to show */ }
    }
    /** The raw volume as a part of its top, 0 to 1; null once the car's own 0 to 100 is known, or with nothing heard. */
    part() { return this.level !== null || this.rawNow === null ? null : Math.round(Math.max(0, Math.min(1, this.rawNow / this.rawTop)) * 1000) / 1000; }
    /** volumeChanged: { sinkID, volume }. Shown while no 0 to 100 level has come, when it is not what it was. */
    rawVolume(v) {
        if (this.raw < RAW_LOG) { this.raw++; this.log.info('volume: raw volumeChanged ' + String(JSON.stringify(v)).slice(0, 80)); }
        if (!v || typeof v !== 'object' || !this._mine(v)) return;
        const n = num(v.volume);
        if (n === null || n < 0 || n === this.rawNow) return;
        this.rawNow = n; this.rawTop = Math.max(this.rawTop, n);
        if (this.level === null) this._changed();
    }
    /** What to show now: null, or { level, part, muted } for 2 s after a change. */
    shown() {
        if (this.clock() - this.at >= SHOW_MS) return null;
        if (this.level === null && this.part() === null && !this.muted) return null;
        return { level: this.level, part: this.part(), muted: this.muted };
    }
}

/**
 * For a report: what the listening apps' notes say, a few words. 'no app listens' means neither Datalog nor Video runs or
 * the car's audio manager did not answer them.
 */
function volumeLine(dir) {
    dir = dir || process.env.P96_TMP || (process.platform !== 'win32' ? '/tmp' : os.tmpdir());
    const said = ['datalog', 'video'].map((id) => {
        try {
            const j = JSON.parse(fs.readFileSync(path.join(dir, 'p96-volume-p96_' + id + '.json'), 'utf8'));
            return id + (j.n === 0 ? ' listens, nothing heard' : typeof j.level === 'number' ? ' heard level ' + j.level : j.part != null ? ' heard raw ' + Math.round(j.part * 100) + ' %' : ' heard mute only');
        } catch (e) { return ''; }
    }).filter((x) => x);
    return said.join(', ') || 'no app listens';
}

/** What an app.json declares to have it; optional, read only (no method that sets anything, F258). */
const VOLUME_SIGNALS = {
    [AM]: { _optional: 'the volume level on our full screen pages (lib/sound.js Volume), read only', _instances: '1', _methods: ['getListMainSinks'],
        _broadcasts: ['mainSinkSoundPropertyChanged', 'sinkMuteStateChanged', 'volumeChanged'] },
};

module.exports = { Sound, chimeWav, NOTES, callState, SIGNALS, CALL_SIGNALS, SOURCE, SPEAKERS, RING_MS, CALL_MAX_MS, Volume, mainSinkOf, RAW_TOP, volumeLine, VOLUME_SIGNALS, LEVEL_TYPE, SHOW_MS };
