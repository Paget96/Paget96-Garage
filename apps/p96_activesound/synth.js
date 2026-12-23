// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * How the app speaks to the sound service (the Store tool p96-sound, sound/src/service.c): one fixed message with
 * everything in it, each time; the service answers ten times a second with what it does.
 *
 *   const s = new Synth({ log, path });
 *   s.tell({ on, engine, volume, tone, crackle })        the settings, 0 to 100 each; sent when they change
 *   s.feed(rpm, load, dt)                                a new value from the car, sent at once while on
 *   s.state     'off here' (no service) | 'closed' | 'opening' | 'running' | 'no input' | 'not taken'
 *   s.level     0 to 100, how loud it is now; s.dry, s.slowest, s.realtime for a report
 *
 * Connected only while the sound is wanted: a parked car has no socket open. The service goes silent by itself when the
 * app goes or says nothing new for 1.5 s.
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const net = require('net');
const Steady = (function () { try { return require('./kit/steady'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require('../../kit/runtime/steady'); } })();   // a clock that never goes back

const PATH = '/run/p96-sound/engine.sock';
const ASK = 0x31533950, SAY = 0x32533950, ASK_LEN = 32, SAY_LEN = 20;
const STATES = ['closed', 'opening', 'running', 'no input', 'not taken'];
const AGAIN_MS = 2000, REST_MS = 3000;
const words = (e) => String((e && e.message) || e).slice(0, 100);
const pct = (v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));

/** The message, as struct ask in sound/src/sound.h. */
function pack(q, v) {
    const b = Buffer.alloc(ASK_LEN);
    b.writeUInt32LE(ASK, 0);
    b.writeFloatLE(v ? Math.max(0, Math.min(12000, v.rpm)) : 0, 4); b.writeFloatLE(v ? Math.max(-1, Math.min(1, v.load)) : 0, 8); b.writeFloatLE(v ? v.dt : 0, 12);
    [q.on ? 1 : 0, v ? 1 : 0, q.engine | 0, pct(q.volume), pct(q.tone), pct(q.crackle)].forEach((x, i) => b.writeUInt8(x, 16 + i));
    return b;
}

class Synth {
    constructor(o) {
        this.log = o.log || { info() {}, warn() {} }; this.path = o.path || PATH; this.now = o.now || (() => Steady.now());
        this.q = { on: false, engine: 1, volume: 50, tone: 50, crackle: 50 };
        this.s = null; this.up = false; this.buf = Buffer.alloc(0); this.triedAt = -Infinity; this.offAt = null; this.said = '';
        this.none = false; this.failed = null; this.said1 = null; this.sent = '';
        this._clear();
    }
    _clear() { this.code = 0; this.level = 0; this.dry = 0; this.slowest = 0; this.realtime = null; this.rpm = 0; }
    get state() { return this.up ? STATES[this.code] || 'closed' : this.none ? 'off here' : this.q.on ? 'opening' : 'closed'; }
    tell(q) {
        this.q = { on: !!q.on, engine: q.engine, volume: q.volume, tone: q.tone, crackle: q.crackle };
        this.tick();
    }
    feed(rpm, load, dt) {
        if (!this.q.on || !this.up) return;
        this._send(pack(this.q, { rpm: rpm, load: load, dt: Math.max(0.02, Math.min(1, dt || 0.0625)) }));
    }
    /** Connects, sends changed settings, lets the socket go some time after the sound is off. */
    tick() {
        const t = this.now();
        if (this.q.on) {
            this.offAt = null;
            if (!this.s && t - this.triedAt >= AGAIN_MS) this._connect(t);
        } else if (this.s) {
            if (this.offAt === null) this.offAt = t;
            else if (t - this.offAt > REST_MS) { this.stop(); return; }
        }
        const b = pack(this.q, null), k = b.toString('latin1');
        if (this.up && k !== this.sent) { this.sent = k; this._send(b); }
    }
    _send(b) { if (this.s && this.up && this.s.writable) { try { this.s.write(b); } catch (e) { /* its close says so */ } } }
    _connect(t) {
        this.triedAt = t;
        const s = this.s = net.connect(this.path);
        s.on('connect', () => { if (this.s !== s) return; this.up = true; this.none = false; this.failed = null; this.sent = ''; this.buf = Buffer.alloc(0); this._note('connected'); this.tick(); });
        s.on('data', (d) => { if (this.s === s) this._data(d); });
        s.on('error', (e) => { if (this.s !== s) return; this.none = !this.up; this.failed = words(e); this._note('no sound service: ' + this.failed); });
        s.on('close', () => { if (this.s !== s) return; this.s = null; this.up = false; this._clear(); });
    }
    _note(m) { if (m !== this.said) { this.said = m; this.log.info('engine sound: ' + m); } }
    _data(d) {
        this.buf = Buffer.concat([this.buf, d]);
        while (this.buf.length >= SAY_LEN) {
            const b = this.buf;
            if (b.readUInt32LE(0) !== SAY) { this._note('an answer this app does not know'); this.stop(); this.none = true; return; }
            if (b.readUInt8(4) !== this.code) this.log.info('engine sound: ' + (STATES[b.readUInt8(4)] || b.readUInt8(4)));
            this.code = b.readUInt8(4); this.realtime = b.readUInt8(6) === 1; this.level = Math.min(100, b.readUInt8(7));
            this.dry = b.readUInt32LE(8); this.rpm = b.readFloatLE(12); this.slowest = b.readUInt32LE(16);
            this.buf = b.slice(SAY_LEN);
        }
    }
    stop() { const s = this.s; this.s = null; this.up = false; this.offAt = null; this._clear(); if (s) s.destroy(); }
    /** One English line for Send a report. */
    line() {
        return 'Sound service: ' + this.state + (this.failed ? ' (' + this.failed + ')' : '') + (this.up ? ', level ' + this.level + ', ran dry ' + this.dry + ' times, slowest block ' + this.slowest + ' us, real time ' + (this.realtime ? 'yes' : 'no') : '');
    }
}

module.exports = { Synth, pack, PATH, ASK_LEN, SAY_LEN, STATES };
