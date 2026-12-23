// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Our picture around BMW's own HUD content (setting aroundBmw, off by default; owner 2026-12-23 01:42 and 01:51). BMW's
 * permanent speed and limit sign stand low in the left half; everything of ours stays above them, and what BMW hides
 * while a picture of an app is up (its cruise readout) or never had there (a call's time) goes to their right:
 *   driving     the chosen layout without our speed, the gearbox oil and the outside air in its place
 *   a call      a green phone with the time since it was answered (call.js)
 *   cruise      the set speed, green while it holds, grey while it waits (DisplayDataServer functionalLibraryData)
 *   not known   something stands on BMW's part of the HUD that was never seen there: only the gear and the revs, at the
 *               very top. A content that stays USUAL_MS belongs there (BMW's sign, its speed): learned, kept on the disk
 * A ringing phone, BMW's lists, pop-ups and warnings take the HUD alone, as without the setting (call.js, the renderer).
 *
 *   const a = new Around(file, log, fs)
 *   a.feed(v)              a functionalLibraryData value          a.reset()   the car is off
 *   a.table(text, now)     cluster-render's status text           a.due(now)  -> true: ask for it now
 *   a.unknown(now)         something not known is on the HUD
 *   a.slots(now, call, unit) -> [{ kind: 'call' | 'cruise', text, unit, dim }]
 *   readouts(list, more)   the values without our speed, more = [{ label, value, unit }] after them, at most four
 *
 * The cruise values' meaning is from two other projects' cars, not yet from ours: the raw ones are in the log (carsign.js).
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const { writeWhole } = (function () { try { return require('./kit/durable'); } catch (e) { return require('../../kit/runtime/durable'); } })();
const ASK_MS = 1500, USUAL_MS = 20000, CLEAR_MS = 1500, OLD_MS = 6000, OFF_MS = 700, KEEP = 40;
// known on the HUD: ours, BMW's full and compact guidance, its pop-ups and its lists (those take the HUD by themselves)
const KNOWN = { '0x1000400': 1, '0x1000210': 1, '0x1000211': 1, '0x1000600': 1, '0x1000251': 1 };
const COLOUR = { LDM_OFF: 0, LDM_ACTIVE: 1, LDM_UEBERTRETEN: 2, LDM_STANDBY: 3, LDM_CRITICAL: 4, LDM_BRAKE_ONLY: 5 };
const bare = (x) => (x && typeof x === 'object' ? (x.name !== undefined ? x.name : x.value) : x);

/** What cruise control says: { on: 'holds' | 'waits' | null, speed: the set speed as BMW writes it, or null }. */
function cruiseOf(v) {
    const c0 = bare(v.ldmSymColor), c = typeof c0 === 'number' ? c0 : COLOUR[c0], s = Number(bare(v.cruiseCtrlSpeedHUD));
    const speed = Number.isInteger(s) && s > 0 && s < 400 ? s : null;
    const on = c === 1 || c === 2 || c === 4 ? 'holds' : c === 3 || c === 5 ? 'waits' : null;
    return { on: on, speed: on ? speed : null };
}
/** The contents standing on the HUD's slots, ours and the known ones left out. */
function contents(text) {
    const out = [], re = /^slot 0x3[0-9a-f]{2} status \d+: (0x[0-9a-f]+) class \d+ map 1$/gm;
    let m;
    while ((m = re.exec(String(text)))) if (!KNOWN[m[1]] && out.indexOf(m[1]) < 0) out.push(m[1]);
    return out;
}
function clockText(ms) {
    const s = Math.max(0, Math.floor(ms / 1000)), two = (n) => (n < 10 ? '0' : '') + n, h = Math.floor(s / 3600);
    return h ? h + ':' + two(Math.floor(s / 60) % 60) + ':' + two(s % 60) : Math.floor(s / 60) + ':' + two(s % 60);
}
function readouts(list, more) {
    const out = (list || []).filter((r) => r.label !== 'Speed');
    (more || []).forEach((r) => { if (r.value !== null && !out.some((x) => x.label === r.label)) out.push(r); });
    return out.slice(0, 4);
}

class Around {
    constructor(file, log, fs) {
        this.file = file; this.log = log; this.fs = fs || require('fs');
        this.usual = []; this.fresh = {}; this.first = true;
        try { const v = JSON.parse(this.fs.readFileSync(file, 'utf8')); if (Array.isArray(v)) this.usual = v.filter((x) => /^0x[0-9a-f]+$/.test(x)).slice(-KEEP); } catch (e) { /* none yet */ }
        this.reset();
    }
    reset() { this.cruise = null; this.last = null; this.offAt = null; this.fresh = {}; this.nextAt = 0; this.lastSeen = null; this.heardAt = null; this.first = true; }
    feed(v, now) {
        if (!v || typeof v !== 'object') return;
        const c = cruiseOf(v);
        if (!c.on) { if (this.cruise && this.offAt === null) this.offAt = now; return; }
        this.offAt = null;
        // waiting after the brake it says no speed: the one it goes back to stays
        if (c.speed !== null) this.last = c.speed;
        this.cruise = { dim: c.on === 'waits', speed: this.last };
    }
    due(now) {
        if (now < this.nextAt) return false;
        this.nextAt = now + ASK_MS;
        return true;
    }
    table(text, now) {
        if (!/^dcsm: Dcsm2 available\b/m.test(String(text))) return;
        const on = contents(text), old = this.fresh;
        this.fresh = {}; this.heardAt = now;
        on.filter((id) => this.usual.indexOf(id) < 0).forEach((id) => {
            const at = old[id] === undefined ? now : old[id];
            // there before us, or there for a while: it belongs to BMW's row
            if (this.first || now - at >= USUAL_MS) { this._learn(id); return; }
            if (old[id] === undefined && this.log) this.log.info('hud: ' + id + ' on the HUD, not known: only the gear and the revs');
            this.fresh[id] = at; this.lastSeen = now;
        });
        this.first = false;
    }
    _learn(id) {
        this.usual = this.usual.concat([id]).slice(-KEEP);
        if (this.log) this.log.info('hud: ' + id + ' belongs to BMW\'s HUD');
        try { writeWhole(this.file, JSON.stringify(this.usual), { fs: this.fs }); } catch (e) { if (this.log) this.log.warn('hud: BMW\'s contents not saved: ' + (e && e.message || e)); }
    }
    unknown(now) {
        if (this.heardAt === null || now - this.heardAt > OLD_MS) return false;
        return Object.keys(this.fresh).length > 0 || (this.lastSeen !== null && now - this.lastSeen < CLEAR_MS);
    }
    slots(now, call, unit) {
        const out = [];
        if (call && call.running()) { const at = call.since(); out.push({ kind: 'call', text: at === null ? null : clockText(now - at), unit: null, dim: false }); }
        if (this.offAt !== null && now - this.offAt >= OFF_MS) { this.cruise = null; this.last = null; this.offAt = null; }
        if (this.cruise) out.push({ kind: 'cruise', text: this.cruise.speed === null ? null : String(this.cruise.speed), unit: unit || 'km/h', dim: this.cruise.dim });
        return out;
    }
    lines() { return this.usual.length ? ['BMW\'s own on the HUD: ' + this.usual.slice(-6).join(', ')] : []; }
}
module.exports = { Around, cruiseOf, contents, clockText, readouts, USUAL_MS, CLEAR_MS, OLD_MS, OFF_MS };
