// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Runs set against a GPS meter (I91): the driver types in what a separate meter showed for a run, and from NEED such runs
 * on, the middle difference is added to every run's time and shown beside it. The run's own time never changes. Only runs
 * of the same length, timed the same way (with or without rollout), are set against each other.
 *
 *   const g = new MeterLog({ file, log });
 *   g.set(run, seconds)     the meter's time for that run (null: leave it out again)
 *   g.of(run)               the meter's time given for it, or null
 *   g.offset(run)           { n, s } the runs counted for its length and the middle difference (s null under NEED)
 *   g.as(run)               the run's time as the meter would show it, or null
 *   runText(rows, title)    a run or the brake tests as plain text, for the QR code
 *
 * The pairs stay in one file on the head unit. Nothing is sent anywhere: a QR code is read off the screen. Node 8.
 */
const fs = require('fs');
const SV = require('./saver');   // never written while a measurement runs (T700)
const M = require('./maths');

const NEED = 3, USE = 9, KEEP = 60, MAX_DIFF = 2;   // the newest USE pairs count; a time further off than MAX_DIFF s is a slip
const num = (x) => (typeof x === 'number' && isFinite(x) ? x : null);
const raw = (run) => (run && run.result ? num(run.result[M.finalKey(run.length)]) : null);
const kind = (run) => run.length + (run.rollout ? 'r' : '');

class MeterLog {
    constructor(o) {
        this.o = o || {}; this.pairs = [];
        if (this.o.file) { try { this.pairs = (JSON.parse(fs.readFileSync(this.o.file, 'utf8')).pairs || []).filter((p) => p && num(p.at) !== null && num(p.raw) !== null && num(p.meter) !== null && typeof p.kind === 'string'); } catch (e) { /* none yet */ } }
    }
    set(run, s) {
        const r = raw(run);
        if (r === null) return false;
        if (s !== null && (num(s) === null || Math.abs(s - r) > MAX_DIFF + 1e-9)) return false;
        this.pairs = this.pairs.filter((p) => p.at !== run.at);
        if (s !== null) this.pairs.push({ at: run.at, kind: kind(run), raw: r, meter: Math.round(s * 100) / 100 });
        this.pairs.sort((a, b) => a.at - b.at);
        while (this.pairs.length > KEEP) this.pairs.shift();
        if (this.o.file) { try { SV.saver.write(this.o.file, JSON.stringify({ v: 1, pairs: this.pairs })); } catch (e) { if (this.o.log) this.o.log.warn('meter: ' + e.message); } }
        return true;
    }
    of(run) { const p = run && this.pairs.filter((q) => q.at === run.at)[0]; return p ? p.meter : null; }
    offset(run) {
        const d = run ? this.pairs.filter((p) => p.kind === kind(run)).slice(-USE).map((p) => p.meter - p.raw).sort((a, b) => a - b) : [];
        const n = d.length, h = n >> 1;
        return { n: n, s: n < NEED ? null : n % 2 ? d[h] : (d[h - 1] + d[h]) / 2 };
    }
    as(run) { const o = this.offset(run), r = raw(run); return o.s === null || r === null ? null : r + o.s; }
}

/** A run as plain text: the title line, then a line for each row [label, value]. */
function runText(rows, title) { return [title].concat(rows.filter((r) => r[1] && r[1] !== '--').map((r) => r[0] + ': ' + r[1])).join('\n'); }

module.exports = { MeterLog, runText, NEED, MAX_DIFF };
