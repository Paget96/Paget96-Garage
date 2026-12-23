// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * misfires.js - every misfire Health saw, over many drives, with what the engine was doing at that moment, so a weak coil
 * or plug shows as a pattern (always cylinder 3, always at high revs) before it becomes a fault. Pure logic.
 *
 *   const ml = new MisfireLog(saved);   ml.feed(sample)   a Drive check sample (drivecheck.js), also gear and drive (its start)
 *   ml.save()     -> { list, last, at, way } to keep (JSON)
 *   ml.list       -> newest first: { t, cyl, n, drive, rpm, load, gear, speed, coolant }, or { t, cyl, n, away: true }
 *   pattern(list, now, cylinders) -> { total, by: { cyl: n }, drives, days, cyl, words }
 *
 *   const r = new Rises(saved);   r.feed(sample) -> { list: [{ cyl, n, gap }], changed }     what each count gained; the
 *                                 Drive check and Events use it too, so all three see the same misfires
 *
 * The engine unit only counts; a count that grew between two samples is an event, in the conditions of the later one.
 * What the count gained while Health was closed is kept as "away": how many, not when or how. There are two counts, and
 * sample.misfireWay says which one a sample carries:
 *   'drive'  the standard monitors' count of this drive (monitors.js): it only goes up and starts from 0 at an engine
 *            start, so nothing between two reads is lost. All it holds at the first look, or after a new start
 *            (sample.engineOn, ms, when the unit gave it), is new.
 *   other    BMW's live counter: it counts over a short window and falls back by itself, so only its rises can be added up,
 *            and a misfire that came and went between two reads is not seen. Used only where the unit has no drive count.
 * A sample without counts (the drive count is read every 9 s, the samples come every 3 s) changes nothing: the next count
 * is compared with the last one there was.
 * Node 8: no optional chaining, no object spread.
 */
const DAY = 86400000;
const KEEP = 400;               // events kept
const JOIN_MS = 12000;          // the same cylinder again this soon: the same event, its count grows
const FRESH_MS = 30000;         // samples further apart than this: the moment between them is not known
const MAX_STEP = 1000;          // a jump this large is a wrong reading, not misfires
const START_MS = 600000;        // an engine start this much later than a count was read is a new drive (the unit's run time may
                                // stand still in a start-stop, so a shorter difference is not trusted)
const WINDOW = 90 * DAY;        // what pattern() looks at

const num = (v) => typeof v === 'number' && isFinite(v);
const round = (v) => (num(v) ? Math.round(v) : null);

const obj = (o) => (o && typeof o === 'object' ? o : {});
class Rises {
    constructor(saved) {
        this.last = obj(saved && saved.last);           // cylinder -> its last count
        this.at = obj(saved && saved.at);               // cylinder -> when that count was first read (ms)
        this.way = saved && saved.way === 'drive' ? 'drive' : 'window';
        this.t = {};                                    // cylinder -> when it was read, this start
        this.odd = {};                                  // cylinder -> a lower or wild count, believed at the next such reading
    }
    feed(s) {
        const out = { list: [], changed: false };
        if (!s || !num(s.t) || !Array.isArray(s.misfire) || !s.misfire.some(num)) return out;
        const drive = s.misfireWay === 'drive', way = drive ? 'drive' : 'window', other = way !== this.way && Object.keys(this.last).length > 0;
        // the other count from now on: the two are never compared, each starts from where it stands
        if (way !== this.way) { this.way = way; this.last = {}; this.at = {}; this.t = {}; this.odd = {}; out.changed = true; }
        for (let i = 0; i < s.misfire.length; i++) {
            const v = s.misfire[i], cyl = i + 1;
            if (!num(v)) continue;
            const gap = this.t[cyl] == null ? null : s.t - this.t[cyl];
            this.t[cyl] = s.t;
            const was = this.last[cyl], again = drive && num(was) && num(s.engineOn) && num(this.at[cyl]) && this.at[cyl] < s.engineOn - START_MS;
            let add = again ? v : num(was) ? v - was : drive && !other ? v : 0;
            if (drive && (add < 0 || add >= MAX_STEP)) {
                // it never falls while the engine runs: one such reading is a slip, two in a row are its new start
                if (!this.odd[cyl]) { this.odd[cyl] = true; continue; }
                add = add < 0 && v < MAX_STEP ? v : 0;
            }
            delete this.odd[cyl];
            if (v !== was || again) { this.last[cyl] = v; this.at[cyl] = s.t; out.changed = true; }
            if (add > 0 && add < MAX_STEP) out.list.push({ cyl: cyl, n: add, gap: gap });
        }
        return out;
    }
}

class MisfireLog {
    constructor(saved) {
        this.list = saved && Array.isArray(saved.list) ? saved.list : [];
        this.rises = new Rises(saved);
    }
    save() { return { list: this.list, last: this.rises.last, at: this.rises.at, way: this.rises.way }; }
    /** true when something new was logged or a count changed (then it is worth saving). */
    feed(s) {
        const r = this.rises.feed(s);
        for (const x of r.list) {
            const cyl = x.cyl, add = x.n;
            if (x.gap == null || x.gap > FRESH_MS) { this._push({ t: s.t, cyl: cyl, n: add, away: true }); continue; }
            const e = this.list.filter((x) => x.cyl === cyl && !x.away)[0];
            if (e && e.drive === s.drive && s.t - (e.end || e.t) <= JOIN_MS) { e.n += add; e.end = s.t; continue; }
            this._push({ t: s.t, cyl: cyl, n: add, drive: s.drive, rpm: round(s.rpm), load: round(s.load), gear: num(s.gear) ? s.gear : null,
                speed: round(s.speed), coolant: round(s.coolant) });
        }
        return r.changed;
    }
    _push(e) { this.list.unshift(e); if (this.list.length > KEEP) this.list.length = KEEP; }
}

/** Most of these counts (a share of 0.7) hold fn. */
const mostly = (list, fn) => {
    const known = list.filter((e) => fn(e) !== null), all = known.reduce((a, e) => a + e.n, 0);
    return all > 0 && known.length >= 3 && known.filter((e) => fn(e)).reduce((a, e) => a + e.n, 0) >= 0.7 * all;
};
/**
 * What the last 90 days have in common. words name a cylinder only when it has most of at least 5 misfires in at least 3
 * moments, and a condition only when most of them share it; an estimate, never a diagnosis.
 */
function pattern(list, now) {
    const l = (list || []).filter((e) => now - e.t <= WINDOW), by = {}, drives = {}, total = l.reduce((a, e) => a + e.n, 0);
    l.forEach((e) => { by[e.cyl] = (by[e.cyl] || 0) + e.n; if (e.drive != null) drives[e.drive] = true; });
    const out = { total: total, by: by, drives: Object.keys(drives).length, cyl: null, words: '' };
    if (!total) return Object.assign(out, { words: 'No misfire seen in the last 90 days.' });
    const top = Object.keys(by).sort((a, b) => by[b] - by[a])[0], mine = l.filter((e) => String(e.cyl) === top);
    // what Health saw itself tells more than what the unit had counted while Health was closed: said apart, both honestly
    const live = l.filter((e) => !e.away), liveBy = {}, liveAll = live.reduce((a, e) => a + e.n, 0);
    live.forEach((e) => { liveBy[e.cyl] = (liveBy[e.cyl] || 0) + e.n; });
    const lt = Object.keys(liveBy).sort((a, b) => liveBy[b] - liveBy[a])[0];
    if (total >= 5 && by[top] < 0.7 * total && liveAll >= 5 && liveBy[lt] >= 0.7 * liveAll && live.filter((e) => String(e.cyl) === lt).length >= 3) {
        out.cyl = Number(lt);
        out.words = 'Over all cylinders, but those Health saw itself were mostly cylinder ' + lt + ': have its plug and coil looked at first if it goes on.';
        return out;
    }
    if (total < 5 || mine.length < 3 || by[top] < 0.7 * total) {
        return Object.assign(out, { words: total < 5 ? 'Too few to say anything: a few are normal, most of all after a cold start.' : 'Spread over the cylinders: no single plug or coil stands out.' });
    }
    const seen = mine.filter((e) => !e.away), at = [];
    if (mostly(seen, (e) => (num(e.coolant) ? e.coolant < 60 : null))) at.push('with a cold engine');
    if (mostly(seen, (e) => (num(e.rpm) ? e.rpm < 1000 : null))) at.push('at idle');
    else if (mostly(seen, (e) => (num(e.rpm) ? e.rpm >= 3500 : null))) at.push('above 3 500 rpm');
    if (mostly(seen, (e) => (num(e.load) ? e.load >= 60 : null))) at.push('at high load');
    out.cyl = Number(top);
    out.words = 'Mostly cylinder ' + top + (at.length ? ', ' + at.join(', ') : '') + ': have its plug and coil looked at first.';
    return out;
}

module.exports = { MisfireLog, Rises, pattern, KEEP };
