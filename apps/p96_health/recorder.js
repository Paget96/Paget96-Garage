// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * recorder.js - what the head unit saw just before something odd happened (T789): the cluster's clock gone to --:--, the
 * map gone from the cluster, a screen gone dim, a warning that came and went. Such a moment is over before anyone can
 * look, so Health keeps the changes of the last 10 minutes in memory, also behind another screen. A tap on what went
 * wrong (or the clock going to --:-- by itself) keeps them, with what follows in the next 2 minutes. Pure logic: main.js
 * feeds it what Health already gets from the car's broadcasts and a few small kernel files; nothing is asked of a unit.
 *
 *   const r = new Recorder(saved)
 *   r.tick(x)          about every 2 s; -> true when the kept list changed (worth saving)
 *   r.mark(kind, now, wall)   keeps the last minutes under one of KINDS; -> the kept moment
 *   r.save()           -> { list } to keep (JSON)
 *   r.list             newest first: { at (date), kind, auto, open, rows: [{ dt (s, 0 the moment), w, lv }] }
 *   says(c)            -> [{ lv, text }] what stands out in the 2 minutes before it, never a diagnosis
 *   rowsFor(c, n)      -> at most n rows to draw, the nearest to the moment
 *   lines(list)        -> plain lines for Send a report
 *
 * x = { now (ms that never jumps), wall (Date.now()), use (the ignition is on: true | false | null), clock (the cluster
 *       shows a time: true | false | null), offset (minutes from UTC the cluster shows | null), cc (Check Control numbers |
 *       null), engine (true | false | null), volts, soc, freeMb, bright (% of this screen's backlight),
 *       links ({ name: up }) }, each null where the car or the head unit does not say.
 *
 * Only a change is noted, and only while the ignition is on: a car being left switches everything off, which is no
 * fault. No position, no VIN. Node 8: no optional chaining, no object spread.
 */
const BEFORE_MS = 600000, AFTER_MS = 120000, NEAR_S = 120;
const RING_MAX = 200, KEEP = 12, ROWS_MAX = 80;
const GAP_MS = 12000;           // ticks come every 2 s: this long without one, the head unit stood still
const JUMP_MS = 5000;           // the head unit's clock moved against the time that passed
const CLOCK_LOST_MS = 3000;     // --:-- this long is no flicker
const JOIN_MS = 300000;         // the clock lost again this soon is the same moment, not a new one
const START_MS = 10000;
const LOW_V = 11.8, LOW_MB = 300, DIM = 20, SOC_STEP = 5;
const KINDS = [['clock', 'Clock gone'], ['map', 'Cluster map gone'], ['dim', 'Screen went dim'], ['warning', 'Warning came and went'],
    ['freeze', 'Screen froze'], ['other', 'Something else']];
const kindName = (k) => { const f = KINDS.filter((x) => x[0] === k)[0]; return f ? f[1] : 'Something else'; };

const num = (v) => typeof v === 'number' && isFinite(v);

class Recorder {
    constructor(saved) {
        this.list = saved && Array.isArray(saved.list) ? saved.list.filter((c) => c && num(c.at) && Array.isArray(c.rows)).slice(0, KEEP) : [];
        this.list.forEach((c) => { c.open = false; });      // the head unit restarted: what followed is not known
        this.ring = [];
        this.openAt = null;     // the ms of the moment still being followed (list[0])
        this.last = null;       // { now, wall } of the last tick
        this.was = {};          // the last known state of each thing
        this.lostAt = null; this.autoAt = null;
    }
    save() { return { list: this.list }; }
    note(now, w, lv) {
        this.ring.push({ t: now, w: w, lv: lv || 'dim' });
        while (this.ring.length > RING_MAX || (this.ring.length && now - this.ring[0].t > BEFORE_MS)) this.ring.shift();
        const c = this.openAt === null ? null : this.list[0];
        if (c && c.open && c.rows.length < ROWS_MAX) c.rows.push({ dt: Math.round((now - this.openAt) / 1000), w: w, lv: lv || 'dim' });
    }
    mark(kind, now, wall, auto) {
        if (this.openAt !== null && this.list[0]) this.list[0].open = false;
        const rows = this.ring.filter((e) => now - e.t <= BEFORE_MS).slice(-(ROWS_MAX - 20)).map((e) => ({ dt: Math.min(0, Math.round((e.t - now) / 1000)), w: e.w, lv: e.lv }));
        const c = { at: wall, kind: kind, auto: !!auto, open: true, rows: rows };
        this.list.unshift(c);
        if (this.list.length > KEEP) this.list.length = KEEP;
        this.openAt = now;
        return c;
    }
    /** A state that has two sides: noted when it turns, never the first time it is known. */
    _turn(key, v, now, on, off, lvOn, lvOff) {
        if (v !== true && v !== false) return;
        const before = this.was[key];
        this.was[key] = v;
        if (before !== undefined && before !== v) this.note(now, v ? on : off, v ? lvOn : lvOff);
    }
    tick(x) {
        const now = x.now, last = this.last, w = this.was;
        let kept = false;
        this.last = { now: now, wall: x.wall };
        if (this.openAt !== null && now - this.openAt > AFTER_MS) { if (this.list[0]) this.list[0].open = false; this.openAt = null; kept = true; }
        if (x.use !== true) {
            // parked or not known: what goes off now is no fault, and what is on next time is the new normal
            if (x.use === false && w.use === true) this.note(now, 'Ignition off');
            this.was = { use: x.use === false ? false : w.use }; this.lostAt = null;
            return kept;
        }
        const began = w.use !== true;
        if (began) this.note(now, 'Ignition on');
        w.use = true;
        if (!began && last) {
            const passed = now - last.now, moved = (x.wall - last.wall) - passed;
            if (passed > GAP_MS) this.note(now, 'The head unit stood still for ' + Math.round(passed / 1000) + ' s', 'bad');
            if (Math.abs(moved) > JUMP_MS) this.note(now, 'The head unit\'s clock jumped ' + (moved > 0 ? 'forward' : 'back') + ' by ' + Math.round(Math.abs(moved) / 1000) + ' s', 'warm');
        }
        this._turn('engine', x.engine, now, 'Engine started', 'Engine stopped');
        // the cluster's clock
        if (x.clock === false && w.clock === true) {
            if (this.lostAt === null) this.lostAt = now;
            if (now - this.lostAt >= CLOCK_LOST_MS) {
                w.clock = false;
                this.note(now, 'The cluster\'s clock shows --:--', 'bad');
                if (this.autoAt === null || now - this.autoAt > JOIN_MS) { this.autoAt = now; if (this.openAt === null) { this.mark('clock', now, x.wall, true); kept = true; } }
            }
        } else if (x.clock === true) {
            if (w.clock === false) this.note(now, 'The cluster\'s clock is back', 'ok');
            w.clock = true; this.lostAt = null;
        }
        if (num(x.offset)) {
            if (num(w.offset) && w.offset !== x.offset) this.note(now, 'The cluster\'s time moved by ' + Math.abs(x.offset - w.offset) + ' min', 'warm');
            w.offset = x.offset;
        }
        if (Array.isArray(x.cc)) {
            if (w.cc) {
                x.cc.filter((k) => w.cc.indexOf(k) < 0).forEach((k) => this.note(now, 'Check Control message ' + k + ' came on', 'warm'));
                w.cc.filter((k) => x.cc.indexOf(k) < 0).forEach((k) => this.note(now, 'Check Control message ' + k + ' went away'));
            }
            w.cc = x.cc.slice();
        }
        // the 12 V side: an engine start pulls the voltage down on every car, so not in the seconds around one
        if (x.engine !== w.rpm) { w.rpm = x.engine; w.rpmAt = now; }
        if (num(x.volts) && now - w.rpmAt >= START_MS) this._turn('lowV', x.volts < LOW_V, now, '12 V supply down to ' + x.volts.toFixed(1) + ' V', '12 V supply back at ' + x.volts.toFixed(1) + ' V', 'bad', 'ok');
        if (num(x.soc)) {
            if (!num(w.soc)) w.soc = x.soc;
            else if (Math.abs(x.soc - w.soc) >= SOC_STEP) { this.note(now, '12 V battery charge from ' + Math.round(w.soc) + ' to ' + Math.round(x.soc) + ' %', x.soc < w.soc ? 'warm' : 'dim'); w.soc = x.soc; }
        }
        if (num(x.freeMb)) this._turn('lowMb', x.freeMb < LOW_MB, now, 'Head unit memory low, ' + Math.round(x.freeMb) + ' MB left', 'Head unit memory fine again', 'warm', 'ok');
        if (num(x.bright)) {
            if (!num(w.bright)) w.bright = x.bright;
            else if (Math.abs(x.bright - w.bright) >= DIM) { this.note(now, 'This screen\'s light from ' + Math.round(w.bright) + ' to ' + Math.round(x.bright) + ' %'); w.bright = x.bright; }
        }
        if (x.links) Object.keys(x.links).forEach((k) => this._turn('link|' + k, x.links[k], now, 'Network ' + k + ' back', 'Network ' + k + ' lost', 'ok', 'bad'));
        return kept;
    }
}

/** What stands out in the last NEAR_S seconds before the moment (and at it), worst first; one honest line when nothing does. */
function says(c) {
    const near = ((c && c.rows) || []).filter((r) => r.dt <= 0 && r.dt >= -NEAR_S), has = (re) => near.some((r) => re.test(r.w));
    const out = [];
    if (has(/^12 V supply down/)) out.push({ lv: 'bad', text: 'The 12 V supply was low just before. Check the battery and the charging first.' });
    if (has(/stood still/)) out.push({ lv: 'bad', text: 'The head unit itself stood still, so the car around it may be fine.' });
    if (has(/^Network .* lost/)) out.push({ lv: 'bad', text: 'A network link of the head unit dropped just before.' });
    if (has(/clock jumped|time moved/)) out.push({ lv: 'warm', text: 'The time was set again just before.' });
    if (has(/memory low/)) out.push({ lv: 'warm', text: 'The head unit was short of memory.' });
    if (has(/^Engine st/)) out.push({ lv: 'dim', text: 'It happened around an engine start or stop.' });
    if (has(/^Check Control .* came on/)) out.push({ lv: 'dim', text: 'A Check Control message came with it.' });
    if (!out.length) out.push({ lv: 'dim', text: 'Nothing the head unit can see changed before it. The cause may be outside the head unit.' });
    return out;
}
/** The rows to draw, oldest first, the moment itself among them as { dt: 0, moment: true }. */
function rowsFor(c, n) {
    const before = c.rows.filter((r) => r.dt <= 0), after = c.rows.filter((r) => r.dt > 0), room = Math.max(1, n - 1);
    const a = after.slice(0, Math.max(Math.floor(room / 3), room - before.length)), b = before.slice(-Math.max(0, room - a.length));
    return (room - a.length > 0 ? b : []).concat([{ dt: 0, moment: true, w: kindName(c.kind), lv: 'bad' }], a);
}
/** -95 -> '-1:35', 8 -> '+0:08' */
function clock(dt) {
    const s = Math.abs(dt), m = Math.floor(s / 60), r = s % 60;
    return (dt < 0 ? '-' : dt > 0 ? '+' : '') + m + ':' + (r < 10 ? '0' : '') + r;
}
function lines(list) {
    const out = [];
    (list || []).slice(0, 3).forEach((c) => {
        out.push('Recorder: ' + kindName(c.kind) + (c.auto ? ' (by itself)' : '') + ', ' + new Date(c.at).toISOString().slice(0, 16).replace('T', ' ') + ' UTC');
        rowsFor(c, 16).forEach((r) => out.push('  ' + clock(r.dt) + ' ' + r.w));
    });
    return out;
}

/** This head unit's own things, from the kernel's files: { bright: % | null, links: { eth0: true } | null }. */
function system(fs) {
    let bright = null, links = null;
    const rd = (p) => fs.readFileSync(p, 'utf8').trim();
    try {
        const d = '/sys/class/backlight/' + fs.readdirSync('/sys/class/backlight')[0], max = Number(rd(d + '/max_brightness')), v = Number(rd(d + '/brightness'));
        if (max > 0 && v >= 0) bright = Math.min(100, v / max * 100);
    } catch (e) { /* no backlight file: not shown */ }
    try {
        fs.readdirSync('/sys/class/net').filter((n) => /^(eth|en|can|vlan)[\w.]*$/.test(n)).forEach((n) => {
            let s = '';
            try { s = rd('/sys/class/net/' + n + '/operstate'); } catch (e) { return; }
            if (s === 'up' || s === 'down' || s === 'lowerlayerdown') { links = links || {}; links[n] = s === 'up'; }
        });
    } catch (e) { /* not readable: not shown */ }
    return { bright: bright, links: links };
}
/** Whether the cluster shows a time, from KombiIF.statusShowTimeDate (odd: it does, even: --:--, 15: not filled). */
function clockShown(v) {
    const s = v && v.statusDisplayClockTimeDate;
    return typeof s !== 'number' || s === 15 ? null : s % 2 === 1;
}

function demo(at) {
    return { list: [
        { at: at - 2 * 3600000, kind: 'clock', auto: true, open: false, rows: [
            { dt: -412, w: 'Ignition on', lv: 'dim' }, { dt: -405, w: 'Engine started', lv: 'dim' }, { dt: -96, w: '12 V battery charge from 78 to 72 %', lv: 'warm' },
            { dt: -14, w: '12 V supply down to 11.4 V', lv: 'bad' }, { dt: -3, w: 'Network eth1 lost', lv: 'bad' }, { dt: 0, w: 'The cluster\'s clock shows --:--', lv: 'bad' },
            { dt: 6, w: 'Network eth1 back', lv: 'ok' }, { dt: 9, w: '12 V supply back at 13.9 V', lv: 'ok' }, { dt: 21, w: 'The cluster\'s clock is back', lv: 'ok' }] },
        { at: at - 3 * 86400000, kind: 'dim', auto: false, open: false, rows: [{ dt: -300, w: 'Ignition on', lv: 'dim' }, { dt: -8, w: 'This screen\'s light from 86 to 24 %', lv: 'dim' }] },
    ] };
}

module.exports = { Recorder, KINDS, kindName, says, rowsFor, clock, lines, system, clockShown, demo, BEFORE_MS, AFTER_MS, KEEP };
