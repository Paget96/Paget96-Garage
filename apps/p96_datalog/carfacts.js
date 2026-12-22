// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * carfacts.js - Car facts: one parked read and one normal drive, kept as raw values in one text file, so the open
 * questions about what a car sends can be answered from it on a PC (tools/drive_answers.js). Off by default (Settings, Car facts).
 *
 *   const cf = new CarFacts({ write(text), log, version });
 *   cf.load(text)               the file from the last start goes on
 *   cf.catalog(result)          catalogread.js extract(): this head unit's list of signals, once per start
 *   cf.value(key, raw, now)     every value the car sends (kit support.capture): the first whole, then only what changed
 *   await cf.step(read, v, now) one read of a control unit when one is due; read(unit, did) -> Promise of the reply or null
 *   cf.keys(now) / keysOff()    the wheel keys, while the car stands: which byte changes when a key is held
 *   cf.save()                   hands the text over when something new came
 *   cf.view(now), cf.lines()    the page, and a few lines for Send a report
 *
 * Read only (22), never a diagnostic session, at most one read every GAP_MS, a refused identifier is dropped. What is kept is
 * bounded: SAMPLES a state, VALUES lines a signal with growing gaps, LOG_MAX bytes in all (the oldest go). Never a
 * place, a name, a phone or an address: position signals are not taken, of the satellite signals only speed, course and quality, a text only
 * when it is a code word in capitals, and anything shaped like a VIN is masked. Node 8.
 */
const HEAD = 'Paget96 Garage, Datalog, Car facts';
const GAP_MS = 700, TRIES = 3, SILENT = 6, LOG_MAX = 300 * 1024, FIRST_GAP = 1000, LAST_GAP = 60000, VALUES = 40, CONTEXT_MS = 15000;
const KEYS_MS = 90000, KEYS_GAP = 400, KEYS_MAX = 120, LEAVES = 60, LINE = 480;
const SPACING = { on: 4000, idle: 5000, drive: 20000, brake: 3000 };
const num = (x) => typeof x === 'number' && isFinite(x);
const hex = (b) => ('0' + (b & 255).toString(16)).slice(-2).toUpperCase();

/** What is read: unit, identifier, samples per state (ignition on, idle, driving, braking), what is asked about it. */
const READS = [
    [0x12, '59AA', { on: 2, idle: 2, drive: 3 }, 'battery'], [0x12, '40AD', { on: 2, idle: 2, drive: 3 }, 'battery'], [0x12, '40A9', { on: 2, idle: 2, drive: 3 }, 'battery'],
    [0x12, '5852', { on: 2, idle: 2, drive: 4 }, 'battery current'], [0x12, '5853', { on: 2, idle: 2, drive: 4 }, 'battery voltage'], [0x12, '5854', { on: 1, idle: 1, drive: 2 }, 'battery temperature'],
    [0x12, '402B', { on: 1, idle: 1, drive: 2 }, 'battery'], [0x12, '4604', { on: 1, idle: 2, drive: 4 }, 'alternator'],
    [0x12, '5949', { on: 2, idle: 2, drive: 8 }, 'fuel level'], [0x12, '594A', { on: 2, idle: 2, drive: 8 }, 'fuel level'], [0x12, '583B', { on: 2, idle: 2, drive: 8 }, 'fuel level'],
    [0x12, '5656', { idle: 4, drive: 10 }, 'fuel rate'], [0x12, '4521', { idle: 4, drive: 10 }, 'fuel rate'], [0x12, 'F45E', { idle: 4, drive: 10 }, 'fuel rate'], [0x12, 'F42F', { idle: 1, drive: 3 }, 'fuel level, OBD'],
    [0x12, '580B', { idle: 2, drive: 5 }, 'boost'], [0x12, '4AB0', { idle: 2, drive: 5 }, 'boost target'], [0x12, '48D0', { idle: 1, drive: 1 }, 'filter ash'],
    [0x40, 'D32D', { on: 1, idle: 2, drive: 1 }, 'mirror heating'], [0x40, 'D321', { on: 1, idle: 2, drive: 1 }, 'mirror heating'], [0x40, '2305', { on: 1, idle: 1 }, 'mirror heating'], [0x40, 'E450', { on: 1, idle: 2, drive: 1 }, 'mirror heating'],
    [0x40, 'D347', { idle: 1, drive: 12 }, 'blind spot lamps'], [0x40, 'D297', { idle: 1, drive: 1 }, 'horn'], [0x40, 'E4B4', { on: 1, idle: 1 }, 'wheel keys'], [0x40, 'F442', { on: 1, idle: 1 }, 'body unit voltage'],
    [0x29, 'DBE4', { idle: 1, drive: 5 }, 'wheel speeds'], [0x29, 'DB29', { idle: 2, drive: 1, brake: 8 }, 'brake pressure'], [0x29, 'DBE5', { idle: 2, drive: 1, brake: 8 }, 'brake pressure'],
    [0x29, 'DBF5', { idle: 2, drive: 1, brake: 8 }, 'brake pedal travel'], [0x29, 'DBF6', { idle: 1, drive: 1, brake: 6 }, 'recuperation torque'],
    [0x29, 'DC98', { on: 1, drive: 2 }, 'tyre'], [0x29, 'DC99', { on: 1, drive: 2 }, 'tyre'], [0x29, 'DC9A', { on: 1, drive: 2 }, 'tyre'], [0x29, 'DC9B', { on: 1, drive: 2 }, 'tyre'],
    [0x19, 'DB32', { idle: 1, drive: 6 }, 'front axle torque'],
    [0x76, 'DC05', { idle: 1, drive: 2 }, 'ride height'], [0x76, 'DC06', { idle: 1, drive: 2 }, 'ride height'], [0x76, 'DC31', { idle: 1, drive: 2 }, 'dampers'], [0x76, 'D8EC', { idle: 1, drive: 2 }, 'dampers'],
].map((r) => ({ unit: r[0], did: r[1], states: r[2], what: r[3] }));
const KEY_UNIT = 0x40, KEY_ID = 'E4B4';

/* ---------- what may be written ---------- */

const NEVER = /positioning\.Positioning|^Positioning\.|currentLocation|contact|phonebook|address|destination|^UDS/i;
const SAT = /^(SatellitePositioning|GPSData|PositioningCAN)\./, SAT_OK = /speed|velocity|course|heading|quality|valid|status|fix|count|number|hdop|dop/i, SAT_NO = /lat|lon|coord|alt|pos/i;
const ACCOUNT = /^(SessionManager|UserAccount)\./, FREE_TEXT = /^HMIContext2?\./, NO_TEXT = /^DisplayDataServer\.|Traffic|Navigation|Guidance|MapData/;   // these may name a road or a place
const VIN = /[A-HJ-NPR-Z0-9]{17}/g;
const clean = (s) => String(s).replace(/[\x00-\x1f\x7f]/g, ' ').replace(VIN, '<VIN>');

function leaf(key, path, v) {
    if (ACCOUNT.test(key)) return typeof v + (typeof v === 'string' || Array.isArray(v) ? ' of ' + v.length : num(v) ? (v === 0 ? ' 0' : ' not 0') : '');
    if (SAT.test(key)) { const p = path || key.split('.').pop(); if (!SAT_OK.test(p) || SAT_NO.test(p)) return typeof v; }
    if (typeof v === 'number') return isFinite(v) ? String(Math.round(v * 1e4) / 1e4) : 'NaN';
    if (typeof v === 'boolean') return String(v);
    if (typeof v === 'string') return v === '' ? '""' : NO_TEXT.test(key) ? 'text of ' + v.length : /^[A-Z][A-Z0-9_]*$/.test(v) && v.length <= 48 || FREE_TEXT.test(key) && v.length <= 24 ? clean(v) : 'text of ' + v.length;
    return typeof v;
}
/** A raw value -> { path: text }, bounded; bytes as hex. */
function flat(key, raw, out, path, depth) {
    out = out || {}; path = path || ''; depth = depth || 0;
    if (Object.keys(out).length >= LEAVES) return out;
    const bytes = raw && (raw instanceof Uint8Array || Array.isArray(raw) && raw.length > 0 && raw.every((b) => num(b) && b >= 0 && b < 256 && b % 1 === 0));
    if (raw === null || raw === undefined) out[path] = 'none';
    else if (bytes && !ACCOUNT.test(key) && !SAT.test(key)) out[path] = Array.prototype.slice.call(raw, 0, 24).map(hex).join(' ') + (raw.length > 24 ? ' (' + raw.length + ')' : '');
    else if (typeof raw === 'object' && depth < 5) {
        const ks = Array.isArray(raw) ? raw.slice(0, 6).map((x, i) => i) : Object.keys(raw).sort();
        if (Array.isArray(raw)) out[path ? path + '.n' : 'n'] = String(raw.length);
        ks.forEach((k) => { const p = path ? path + '.' + k : String(k); if (!NEVER.test(p)) flat(key, raw[k], out, p, depth + 1); });
    } else out[path] = leaf(key, path, raw);
    return out;
}
const join = (o) => { const s = Object.keys(o).map((k) => (k ? k + '=' : '') + o[k]).join(' '); return s.length > LINE ? s.slice(0, LINE) + ' (cut)' : s; };

/** 'on' (ignition, engine off), 'idle', 'brake', 'drive', or null when the car did not say. */
function stateOf(v) {
    if (!v || !num(v.rpm)) return null;
    const sp = num(v.speed) ? v.speed : null;
    if (v.rpm < 100) return sp === null || sp < 3 ? 'on' : null;
    if (sp === null || sp < 3) return v.rpm < 1300 ? 'idle' : null;
    if (sp > 10 && num(v.gLong) && v.gLong <= -0.12) return 'brake';
    return sp > 20 ? 'drive' : null;
}
const CTX = [['speed', 'km/h', 1], ['rpm', 'rpm', 0], ['gear', 'gear', 0], ['pedal', '% pedal', 0], ['gLong', 'g along', 3], ['gLat', 'g across', 3], ['oil', 'C oil', 0], ['coolant', 'C coolant', 0], ['gearbox', 'C gearbox', 0], ['fuelL', 'l fuel', 0], ['fuelRate', 'l/h', 2], ['torque', 'Nm', 0], ['boost', 'bar', 2]];
const context = (v) => CTX.filter((c) => num(v[c[0]])).map((c) => v[c[0]].toFixed(c[2]) + ' ' + c[1]).join(', ');

class CarFacts {
    constructor(o) {
        this.write = o.write; this.version = o.version || '?'; this.date = o.date || (() => new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC');
        this.cat = []; this.count = 0; this.wrong = null; this.log = []; this.size = 0; this.dirty = false;
        this.got = {}; this.bad = {}; this.none = {}; this.gone = {}; this.next = 0; this.turn = 0; this.busy = false; this.t0 = null; this.ctxAt = null;
        this.sig = {}; this.keyRun = null; this.answered = 0;
    }
    /** The file of the last start: its log goes on; its list of signals stays until it is read again. */
    load(text) {
        const s = String(text || '');
        if (s.indexOf(HEAD) !== 0) return false;
        let part = '';
        s.split('\n').forEach((l) => {
            if (l === '[signals of this head unit]') part = 'cat'; else if (l === '[log]') part = 'log'; else if (l === '[how often, since the last start]') part = 'rate'; else if (!l) return;
            else if (part === 'cat') { const m = /^read: (\d+) interfaces/.exec(l); if (m) this.count = +m[1]; else this.cat.push(l); } else if (part === 'log' || part === 'rate') this.add(l);
        });
        return true;
    }
    add(line) {
        this.log.push(line); this.size += line.length + 1; this.dirty = true;
        while (this.size > LOG_MAX) this.size -= this.log.shift().length + 1;
    }
    start(now) { this.t0 = now; this.add('start ' + this.date() + ' Datalog ' + this.version); }
    at(now) { return ((now - (this.t0 === null ? now : this.t0)) / 1000).toFixed(1); }
    catalog(r) {
        this.dirty = true;
        if (!r || !r.ok) { this.wrong = (r && r.wrong) || 'not readable'; if (!this.count) this.cat = ['not read: ' + clean(this.wrong)]; return; }
        this.cat = r.lines; this.count = r.count; this.wrong = null;
    }

    /* ---------- what the car sends ---------- */
    value(key, raw, now) {
        if (typeof key !== 'string' || NEVER.test(key)) return;
        let s = this.sig[key];
        if (s) { s.n++; if (s.last !== null) { const g = now - s.last; if (g > 0 && s.gaps.length < 200) s.gaps.push(g); } s.last = now; if (s.lines >= VALUES || now < s.next) return; }
        else s = this.sig[key] = { n: 1, last: now, gaps: [], lines: 0, next: 0, gap: FIRST_GAP, was: null };
        const f = flat(key, raw), ch = {};
        let any = false;
        Object.keys(f).forEach((k) => { if (!s.was || s.was[k] !== f[k]) { ch[k] = f[k]; any = true; } });
        if (!any) return;
        this.add(this.at(now) + ' ' + (s.was ? 'chg ' : 'val ') + key + ': ' + join(ch));
        s.was = f; s.lines++; s.next = now + s.gap; s.gap = Math.min(LAST_GAP, s.gap * 1.5);
    }
    /** How often each signal came: "CDS.statusEngineSpeed2 1200 times, every 50 ms". */
    rates() {
        return Object.keys(this.sig).sort().map((k) => {
            const s = this.sig[k], g = s.gaps.slice().sort((a, b) => a - b);
            return 'rate ' + k + ' ' + s.n + ' times' + (g.length > 5 ? ', every ' + Math.round(g[g.length >> 1]) + ' ms' : '');
        });
    }

    /* ---------- what is asked ---------- */
    want(state, now) {
        for (let i = 0; i < READS.length; i++) {
            const at = (this.turn + i) % READS.length, r = READS[at], id = r.unit + ':' + r.did, g = this.got[id] || {}, most = r.states[state] || 0;
            if (this.gone[id] || !most || (g[state] || 0) >= most || now < (g.next || 0)) continue;
            this.turn = (at + 1) % READS.length;
            return r;
        }
        return null;
    }
    async step(read, v, now) {
        if (this.busy) return;
        const st = stateOf(v);
        if (st && (this.ctxAt === null || now - this.ctxAt >= CONTEXT_MS)) { this.ctxAt = now; this.add(this.at(now) + ' car ' + st + ': ' + context(v)); }
        if (!read || now < this.next) return;
        if (this.keyRun) { if (num(v.speed) && v.speed >= 3) this.keysOff('the car moved'); else { await this._key(read, now); return; } }
        if (!st || v.hold) return;
        const r = this.want(st, now);
        if (!r) return;
        const id = r.unit + ':' + r.did, name = '0x' + hex(r.unit) + ' ' + r.did;
        this.next = now + GAP_MS;
        const a = await this._ask(read, r.unit, r.did), g = this.got[id] || (this.got[id] = {});
        g.next = now + SPACING[st];
        if (!a) { this.none[id] = (this.none[id] || 0) + 1; if (this.none[id] >= SILENT) { this.gone[id] = 'no answer'; this.add(this.at(now) + ' did ' + name + ' no answer'); } return; }
        if (a.no !== undefined) {
            if (a.no === 0x21 || a.no === 0x78) return;
            this.bad[id] = (this.bad[id] || 0) + 1;
            if (this.bad[id] >= TRIES || a.no === 0x31) { this.gone[id] = 'refused'; this.add(this.at(now) + ' did ' + name + ' refused ' + hex(a.no)); }
            return;
        }
        this.none[id] = 0;
        if (!Object.keys(g).some((k) => k !== 'next')) this.answered++;
        g[st] = (g[st] || 0) + 1;
        this.add(this.at(now) + ' did ' + name + ' ' + st + ' ' + a.b.slice(0, 32).map(hex).join(' ') + ' | ' + context(v));
    }
    /** The bytes after the identifier { b }, a refusal { no }, or null (no answer proves nothing). */
    async _ask(read, unit, did) {
        const id = parseInt(did, 16);
        let r = null;
        this.busy = true;
        try { r = await read(unit, id); } catch (e) { r = null; } finally { this.busy = false; }
        if (!Array.isArray(r) || r.length < 3) return null;
        if (r[0] === 0x7F) return { no: r[2] };
        return r[0] === 0x62 && r[1] * 256 + r[2] === id && r.length > 3 ? { b: r.slice(3) } : null;
    }

    /* ---------- the wheel keys ---------- */
    keys(now) { this.keyRun = { until: now + KEYS_MS, was: null, n: 0 }; this.add(this.at(now) + ' keys start'); }
    keysOff(why) { if (!this.keyRun) return; this.keyRun = null; this.add('keys end' + (why ? ': ' + why : '')); }
    async _key(read, now) {
        const k = this.keyRun;
        if (now >= k.until || k.n >= KEYS_MAX) { this.keysOff(); return; }
        this.next = now + KEYS_GAP;
        const a = await this._ask(read, KEY_UNIT, KEY_ID);
        if (this.keyRun !== k || !a) return;
        if (a.no !== undefined) { if (a.no !== 0x21 && a.no !== 0x78) this.keysOff('refused ' + hex(a.no)); return; }
        const b = a.b.slice(0, 64);
        if (!k.was) this.add(this.at(now) + ' keys rest ' + b.map(hex).join(' '));
        else {
            const ch = b.map((x, i) => (x !== k.was[i] ? i + ':' + (k.was[i] === undefined ? '--' : hex(k.was[i])) + '>' + hex(x) : null)).filter((x) => x);
            if (ch.length) { k.n++; this.add(this.at(now) + ' keys ' + ch.join(' ')); }
        }
        k.was = b;
    }

    /* ---------- out ---------- */
    text() { return [HEAD, 'Raw values for questions about this car. Read only. No place, no name, VIN masked.', '', '[signals of this head unit]', 'read: ' + this.count + ' interfaces'].concat(this.cat, ['', '[log]'], this.log, ['', '[how often, since the last start]'], this.rates()).join('\n') + '\n'; }
    /** Hands the file over when something new came. */
    save() {
        if (!this.dirty) return false;
        this.dirty = false;
        this.write(this.text());
        return true;
    }
    view(now) {
        const all = READS.length, gone = Object.keys(this.gone).length;
        return { count: this.count, wrong: this.wrong, answered: this.answered, refused: gone, asked: all, left: Math.max(0, all - this.answered - gone), signals: Object.keys(this.sig).length,
            size: this.text().length, keys: this.keyRun ? Math.max(0, Math.ceil((this.keyRun.until - now) / 1000)) : null, last: this.log.slice(-14) };
    }
    lines() {
        const v = this.view(0);
        return ['Car facts: ' + (v.count ? v.count + ' interfaces read' : 'signal list not read' + (v.wrong ? ', ' + clean(v.wrong).slice(0, 40) : '')),
            'Car facts: ' + v.answered + ' of ' + v.asked + ' reads answered, ' + v.refused + ' not there, ' + v.signals + ' signals'];
    }
}

module.exports = { CarFacts, READS, stateOf, flat, HEAD, LOG_MAX, GAP_MS, VALUES, KEYS_MS, TRIES, SILENT };
