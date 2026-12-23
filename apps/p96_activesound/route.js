// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Active Sound's way to the car's speakers: over the music. The car's audio manager (GENIVI CommandControl, instance 1)
 * joins an app's overlay source (OAPGenericOverlay, 1048) to the front speakers, as it does for a spoken direction: the
 * music plays on, a little lower, and the volume knob moves this source while it is joined.
 *
 *   const r = new Route({ signals, log, dir, isPrompt, onTaken });
 *   r.watch(true | false)  the sound is switched on: the audio manager is looked for, and asked what else plays
 *   r.want(true | false)   the sound is wanted now, or not; call both as often as you like
 *   r.state                'off here' | 'waiting' | 'idle' | 'joining' | 'joined' | 'refused'
 *   r.why                  the last refusal, in words, or null
 *   r.prompt()             the name of a source that speaks or warns now, or null (known within LOOK_MS)
 *   onTaken()              the car ended our join by itself: something else needs the speakers
 *
 * The rules: no volume is ever set (F258). Only a join we made is closed, never one that was there. A join that a crash
 * left open is closed at the next start (its number is noted in route-open.json, as lib/sound.js does, F353), so the
 * music is never left lowered.
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const fs = require('fs');
const path = require('path');
const Steady = (function () { try { return require('./kit/steady'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require('../../kit/runtime/steady'); } })();   // a clock that never goes back

const AM = 'org.genivi.am.commandinterface.CommandControl';
const SOURCE = 1048, SPEAKERS = 1024;
const CALL_MS = 4000, FIND_MS = 10000, JOIN_MS = 3000, STEP_MS = 100, LOOK_MS = 350, AGAIN_MS = 5000, EXISTS_TRIES = 12;
const OK = 0, EXISTS = 5, GONE = 8;

const later = (ms) => new Promise((r) => setTimeout(r, ms));
const listOf = (r) => (Array.isArray(r) ? r : r && typeof r === 'object' ? (Object.keys(r).map((k) => r[k]).filter(Array.isArray)[0] || []) : []);
const idOf = (r) => (r && typeof r === 'object' ? (r.mainConnectionID != null ? r.mainConnectionID : r.connectionID) : r);
const ERRORS = { E_OK: 0, E_UNKNOWN: 1, E_OUT_OF_RANGE: 2, E_NOT_USED: 3, E_DATABASE_ERROR: 4, E_ALREADY_EXISTS: 5, E_NO_CHANGE: 6, E_NOT_POSSIBLE: 7, E_NON_EXISTENT: 8, E_ABORTED: 9, E_WRONG_FORMAT: 10 };
/** The audio manager's own answer code; an answer without one is fine. */
function errorOf(r) {
    const e = r && typeof r === 'object' && !Array.isArray(r) ? (r.amError !== undefined ? r.amError : r.error) : undefined;
    if (e === undefined || e === null) return OK;
    return typeof e === 'number' ? e : ERRORS[String(e)] !== undefined ? ERRORS[String(e)] : 1;
}
const joined = (s) => s === 2 || s === 'CS_CONNECTED';
const joining = (s) => s === 1 || s === 'CS_CONNECTING' || s === undefined || s === null;
const words = (e) => String((e && e.message) || e).slice(0, 120);
/** An error that says this unit will never answer (no SOME/IP config, no native module, not supported), not "not now". */
const never = (e) => /no SOME\/IP config|native module not available|not supported|unknown method|UnknownMethod/i.test(String((e && e.message) || e));

class Route {
    constructor(o) {
        this.sig = o.signals; this.log = o.log || { info() {}, warn() {} };
        this.note = o.dir ? path.join(o.dir, 'route-open.json') : null;
        this.onTaken = o.onTaken || function () {}; this.isPrompt = o.isPrompt || (() => false);
        this.findMs = o.findMs || FIND_MS; this.lookMs = o.lookMs || LOOK_MS; this.againMs = o.againMs || AGAIN_MS; this.joinMs = o.joinMs || JOIN_MS;
        this.am = null; this.state = 'waiting'; this.why = null;
        this.on = false; this.watching = false; this.id = null; this.refusedAt = -Infinity; this.lookAt = -Infinity; this.working = null; this.stopped = false;
        this.names = null; this.others = []; this.seen = {}; this.from = {};     // from: when each other join was first seen
        // a join a crash left open lowers the music until it is closed: looked for at every start, on or off
        if (this.note && fs.existsSync(this.note)) this.start();
    }
    start() {
        if (!this.sig || typeof this.sig.proxy !== 'function' || typeof this.sig.call !== 'function') { this.state = 'off here'; return Promise.resolve(false); }
        if (!this.ready) this.ready = this._find();
        return this.ready;
    }
    async _find() {
        let no = false;
        for (let k = 0; k < 30 && !this.stopped; k++) {
            try {
                const p = await this.sig.proxy(AM, '1');
                const list = await this.sig.call(p, 'getListMainConnections', {}, CALL_MS);
                this.am = p;
                await this._leftOver(listOf(list));
                await this._names();
                this.state = 'idle';
                this._go();
                return true;
            } catch (e) {
                // an answer that cannot change while the app runs (no config, not supported here) is not asked again (F277)
                if (never(e)) { this.log.info('speakers: no audio manager here: ' + words(e)); no = true; break; }
                if (k === 0) this.log.info('speakers: the audio manager is not there yet: ' + words(e));
                await later(this.findMs);
            }
        }
        this.state = 'off here';
        if (!no) this.ready = null;         // it only did not answer: looked for again the next time the sound is switched on
        return false;
    }
    async _leftOver(list) {
        let id = null;
        try { id = JSON.parse(fs.readFileSync(this.note, 'utf8')).id; } catch (e) { return; }
        // the number may be somebody else's by now: only a join of our own source is closed
        const c = list.filter((x) => x && idOf(x) === id)[0];
        if (!c || (c.sourceID !== undefined && c.sourceID !== SOURCE)) { this._forget(); return; }
        this.id = id; await this._leave(); this.log.info('speakers: closed the join a stop left open');
    }
    _forget() { if (this.note) try { fs.unlinkSync(this.note); } catch (e) { /* none */ } }
    /** The sources' names, once: to know which of them speak. All of them in the log, for a report from a car. */
    async _names() {
        try {
            const l = listOf(await this.sig.call(this.am, 'getListMainSources', {}, CALL_MS));
            this.names = {};
            l.forEach((s) => { if (s && s.sourceID !== undefined) this.names[s.sourceID] = String(s.name || ''); });
            const all = Object.keys(this.names).map((i) => i + ' ' + this.names[i]);
            for (let i = 0; i < all.length; i += 12) this.log.info('speakers: sources ' + all.slice(i, i + 12).join(', '));
        } catch (e) { this.names = null; this.log.info('speakers: the list of sources was not read: ' + words(e)); }
    }
    watch(on) {
        if (on && !this.watching && this.state !== 'idle') this.start();
        this.watching = !!on;
        if (!on) { this.others = []; this.from = {}; }
        this._go();
    }
    want(on) {
        on = !!on;
        if (on !== this.on) { this.on = on; if (on) { this.refusedAt = -Infinity; this.why = null; } }
        this._go();
    }
    prompt() { const p = this.others.filter((c) => c.prompt)[0]; return p ? p.name : null; }
    /** One step at a time: joins, looks what plays and whether the join is still ours, or leaves. */
    _go() {
        if (this.working || !this.am || this.state === 'waiting') return;
        const t = Steady.now();
        let step = null;
        if (!this.on && this.id !== null && t - this.refusedAt >= this.againMs) step = this._leave();
        else if ((this.watching || this.id !== null) && t - this.lookAt >= this.lookMs) step = this._look(t);
        else if (this.on && this.id === null && !this.prompt() && t - this.refusedAt >= this.againMs) step = this._join();
        if (!step) return;
        this.working = step.catch((e) => { this.log.warn('speakers: ' + words(e)); }).then(() => { this.working = null; });
    }
    async _list() { return listOf(await this.sig.call(this.am, 'getListMainConnections', {}, CALL_MS)).filter(Boolean); }
    async _mine() { return (await this._list()).filter((x) => idOf(x) === this.id)[0] || null; }
    async _look(t) {
        this.lookAt = t;
        let l;
        try { l = await this._list(); } catch (e) { return; }      // no answer says nothing about the join
        const from = {};
        this.others = l.filter((x) => x.sourceID !== SOURCE && (joined(x.connectionState) || joining(x.connectionState))).map((x) => {
            const n = (this.names && this.names[x.sourceID]) || '', k = idOf(x);
            from[k] = this.from[k] === undefined ? t : this.from[k];
            return { id: x.sourceID, name: n || 'source ' + x.sourceID, prompt: this.isPrompt(n, t - from[k]) };
        });
        this.from = from;
        this.others.forEach((c) => {
            if (this.seen[c.id] || Object.keys(this.seen).length >= 40) return;
            this.seen[c.id] = c.name;
            this.log.info('speakers: also plays: ' + c.id + ' ' + c.name + (c.prompt ? ' (quiet for it)' : ''));
        });
        if (this.id === null) return;
        const c = l.filter((x) => idOf(x) === this.id)[0];
        if (c && (joined(c.connectionState) || joining(c.connectionState))) return;
        this.log.info('speakers: the car ended our join' + (c ? ' (' + c.connectionState + ')' : ''));
        await this._leave();
        this.onTaken();
    }
    _refused(why) {
        this.state = 'refused'; this.refusedAt = Steady.now();
        if (this.why !== why) this.log.warn('speakers: no join: ' + why);
        this.why = why;
    }
    async _join() {
        this.state = 'joining';
        let r = null, err = OK;
        // "exists already" is somebody else's (another Garage app's chime, a second long): waited for, never taken for ours
        for (let k = 0; k < EXISTS_TRIES && this.on; k++) {
            try { r = await this.sig.call(this.am, 'connect', { sourceID: SOURCE, sinkID: SPEAKERS }, CALL_MS); } catch (e) { this._refused(words(e)); return; }
            err = errorOf(r);
            if (err !== EXISTS) break;
            await later(STEP_MS * 2);
        }
        if (r === null) { this.state = 'idle'; return; }
        const id = idOf(r);
        if (err !== OK || typeof id !== 'number') { this._refused('the audio manager answered ' + (err !== OK ? 'error ' + err : JSON.stringify(r))); return; }
        this.id = id;
        if (this.note) try { fs.writeFileSync(this.note, JSON.stringify({ id: id })); } catch (e) { /* no folder */ }
        for (const t0 = Steady.now(); Steady.now() - t0 < this.joinMs && this.on;) {
            const c = await this._mine();
            if (c && joined(c.connectionState)) {
                this.state = 'joined'; this.why = null; this.lookAt = Steady.now();
                this.log.info('speakers: joined in ' + Math.round(Steady.now() - t0) + ' ms');
                return;
            }
            await later(STEP_MS);
        }
        if (!this.on) return;       // not wanted any more: the next step leaves
        await this._leave();
        this._refused('the join was not made in ' + this.joinMs / 1000 + ' s');
    }
    async _leave() {
        const id = this.id;
        for (let k = 0; ; k++) {
            try {
                const err = errorOf(await this.sig.call(this.am, 'disconnect', { mainConnectionID: id }, CALL_MS));
                if (err === OK || err === GONE) break;
                throw new Error('error ' + err);
            } catch (e) {
                if (k < 1) { await later(STEP_MS * 5); continue; }
                let there = true;
                try { there = !!(await this._mine()); } catch (x) { /* not known */ }
                if (!there) break;
                // the note stays: tried again, and closed at the next start at the latest
                this.refusedAt = Steady.now();
                this.log.warn('speakers: the join did not close: ' + words(e));
                return;
            }
        }
        this.id = null; this.state = 'idle'; this._forget();
    }
    /** At the app's end: the join is closed without waiting for the answer (the next start closes what is left). */
    stop() {
        this.stopped = true; this.on = false;
        if (this.am && this.id !== null) try { Promise.resolve(this.sig.call(this.am, 'disconnect', { mainConnectionID: this.id }, CALL_MS)).catch(() => {}); } catch (e) { /* gone */ }
    }
    /** English lines for Send a report. */
    lines() {
        return ['Speakers: ' + this.state + (this.why ? ' (' + this.why + ')' : ''), 'Also played: ' + (Object.keys(this.seen).map((k) => k + ' ' + this.seen[k]).join(', ') || 'nothing seen')];
    }
}

module.exports = { Route, AM, SOURCE, SPEAKERS, errorOf, never };
