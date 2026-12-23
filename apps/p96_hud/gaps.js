// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Every time our picture left the glass while the driver wanted it there, and why (owner 2026-12-23 01:40: it goes off for
 * a second at random). Told by the renderer's own words and the cluster's slot table, so one drive and Send a report say
 * whether it was a warning, a pop-up, a list, a lost display or this app. The phone's state is kept with it; no number, no
 * name, no place, no speed.
 *
 *   const g = new Gaps(file, log, fs)
 *   g.step(now, wanted, up, why, phone) -> true: ask cluster-render for its status now (its answer goes to table())
 *   g.table(text)    the status text       g.lines() -> for the report, the newest first
 *
 * wanted: the driver has the HUD on and this app draws; a gap counts only after the picture has been up once since then.
 */
const { writeWhole } = (function () { try { return require('./kit/durable'); } catch (e) { return require('../../kit/runtime/durable'); } })();
const KEEP = 20, SHOW = 10, SAVE_MS = 10000, ASK_MS = 1000, ASKS = 8, MIN_MS = 150;
const SLOTS = { '0x321': 'pop-up', '0x322': 'list', '0x323': 'our place', '0x371': 'pop-up', '0x372': 'list', '0x373': 'our place' };
const OURS = '0x1000400';

/** What the slot table says stands on the HUD: 'pop-up 0x1000600, list 0x1000251', '' when only ours or nothing does. */
function onHud(text) {
    const out = [], re = /^slot (0x[0-9a-f]+) status (\d+): (0x[0-9a-f]+) class (\d+) map (\d+)$/gm;
    let m;
    while ((m = re.exec(String(text)))) if (SLOTS[m[1]] && +m[5] === 1 && m[3] !== OURS) out.push(SLOTS[m[1]] + ' ' + m[3]);
    return out.join(', ');
}

/** The renderer's words in short, for a line of the report. */
function short(s) {
    const m = /^waiting(?: behind (\S+))? \((.*)\)$/.exec(s), w = m ? m[2] + (m[1] ? ' by ' + m[1] : '') : s;
    return w.replace('a stock pop-up shows in its place', 'BMW pop-up').slice(0, 40);
}

class Gaps {
    constructor(file, log, fs) {
        this.file = file; this.log = log; this.fs = fs || require('fs');
        this.list = []; this.open = null; this.seen = false; this.savedAt = null; this.dirty = false; this.total = 0;
        try { const v = JSON.parse(this.fs.readFileSync(file, 'utf8')); if (Array.isArray(v)) this.list = v.filter((x) => x && typeof x.ms === 'number' && typeof x.why === 'string').slice(-KEEP); } catch (e) { /* none yet */ }
    }
    step(now, wanted, up, why, phone) {
        let ask = false;
        if (!wanted) { this.open = null; this.seen = false; } else if (up) {
            this.seen = true;
            if (this.open) this._end(now, phone);
        } else if (this.seen) {
            if (!this.open) this.open = { at: now, date: Date.now(), why: [], phone: phone, on: [], asks: 0, askAt: null };
            const o = this.open;
            const w = why ? short(String(why)) : '';
            if (w && o.why.indexOf(w) < 0 && o.why.length < 4) o.why.push(w);
            if (o.asks < ASKS && (o.askAt === null || now - o.askAt >= ASK_MS)) { o.askAt = now; o.asks++; ask = true; }
        }
        if (this.dirty && (this.savedAt === null || now - this.savedAt >= SAVE_MS)) this._save(now);
        return ask;
    }
    table(text) {
        const o = this.open, s = o ? onHud(text) : '';
        if (s && o.on.indexOf(s) < 0 && o.on.length < 3) o.on.push(s);
    }
    _end(now, phone) {
        const o = this.open, ms = Math.round(now - o.at);
        this.open = null;
        if (ms < MIN_MS) return;
        const g = { t: o.date, ms: ms, why: o.why.join(' > ') || 'no word', phone: o.phone === phone ? phone : o.phone + ' to ' + phone, on: o.on.join(' | ') };
        this.total++;
        this.list.push(g); this.list = this.list.slice(-KEEP); this.dirty = true;
        if (this.log) this.log.info('hud: our picture was gone: ' + Gaps.line(g));
    }
    _save(now) {
        this.savedAt = now; this.dirty = false;
        try { writeWhole(this.file, JSON.stringify(this.list), { fs: this.fs }); } catch (e) { if (this.log) this.log.warn('hud: gaps not saved: ' + (e && e.message || e)); }
    }
    static line(g) {
        return (g.ms / 1000).toFixed(1) + ' s, ' + g.why + (g.phone && g.phone !== 'none' ? ', phone ' + g.phone : '') + (g.on ? ', on HUD: ' + g.on : '');
    }
    lines() {
        if (!this.list.length) return [];
        const two = (n) => (n < 10 ? '0' : '') + n;
        return ['HUD gone ' + this.total + ' times this run, the last:'].concat(this.list.slice(-SHOW).reverse().map((g) => {
            const d = new Date(g.t);
            return two(d.getDate()) + '.' + two(d.getMonth() + 1) + '. ' + two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()) + ' ' + Gaps.line(g);
        }));
    }
}
module.exports = { Gaps, onHud, short, KEEP };
