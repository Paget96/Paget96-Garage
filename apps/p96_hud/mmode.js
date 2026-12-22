// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The M MODE button of an M car (ROAD, SPORT, TRACK), which changes the displays and not the engine (T786): in SPORT and
 * TRACK BMW draws its own revs over the top of the HUD, where our picture would lie on them. Listened to and asked only.
 *   signal  MDrive controlDisplayMSystems: controlDisplayCID names the view chosen (its card stands a fifth of a second)
 *           and controlDisplayDrivingMode says TRACK once it is confirmed
 *   table   the cluster's own slots in cluster-render's status, for an app started in M MODE and a change not heard:
 *           the driving view 0x220 up is M MODE, down with the main view 0x200 whole is ROAD
 * A table older than the last signal says nothing against it, and one that fits no view leaves the mode as it is.
 *
 *   const m = new MMode(log);  m.signal(value, now)   m.table(text, now)   m.due(now) -> ask cluster-render now
 *   m.on() -> true in SPORT or TRACK     m.known() -> this car has the button     m.reset()  the car is off
 *
 * Seen on an iDrive 7 M5 by others, on no car of ours: used only when the driver picks it (setting modeM).
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const ASK_MS = 3000, SETTLE_MS = 1500, REPLY_MS = 1000, OLD_S = 5;
const VIEWS = { MODE1_INFO: 'road', 1: 'road', MODE2_INFO: 'sport', 2: 'sport' };
const TRACK = { FAHRMODUS_3_DEFAULT: true, 5: true };
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const bare = (x) => { const v = x && typeof x === 'object' ? (x.name !== undefined ? x.name : x.value) : x; return v === null || v === undefined ? '' : String(v); };

/** 'road' | 'sport' | 'track' | null. The view chosen wins: on the way out TRACK can still be set. */
function viewOf(v) {
    if (!v || typeof v !== 'object') return null;
    const cid = bare(v.controlDisplayCID);
    if (has(VIEWS, cid)) return VIEWS[cid];
    return has(TRACK, bare(v.controlDisplayDrivingMode)) ? 'track' : null;
}
/** One row of the slot table: { status, klass, map }, or null. */
function slot(text, id, scene) {
    const m = new RegExp('^slot ' + id + ' status (\\d+): ' + scene + ' class (\\d+) map (\\d+)$', 'm').exec(text);
    return m ? { status: +m[1], klass: +m[2], map: +m[3] } : null;
}
/** The view the slot table shows, or null: both rows must agree, a change under way gives a mix. */
function tableView(text) {
    if (!/^dcsm: Dcsm2 available\b/m.test(text)) return null;
    const main = slot(text, '0x200', '0x1000500'), drive = slot(text, '0x220', '0x1000501');
    if (!main || !drive || drive.klass !== 0) return null;
    const mainUp = main.status === 2 && main.map === 1;
    if (drive.status === 0 && drive.map === 0) return mainUp && main.klass === 256 ? 'road' : null;
    if (drive.status !== 2 || drive.map !== 1) return null;
    if (mainUp) return main.klass === 0 ? 'sport' : null;
    return main.status === 1 && main.map === 0 && (main.klass === 0 || main.klass === 256) ? 'track' : null;
}

class MMode {
    constructor(log) { this.log = log; this.seen = false; this.reset(); }
    reset() { this.view = null; this.heardAt = null; this.askAt = null; this.nextAt = 0; }
    known() { return this.seen; }
    on() { return this.view === 'sport' || this.view === 'track'; }
    _set(view, by) {
        if (view === this.view) return;
        this.view = view;
        if (this.log) this.log.info('hud: M MODE ' + view + ' (' + by + ')');
    }
    signal(v, now) {
        const view = viewOf(v);
        // the first value often holds only the cleared card: both fields there is a car with the button
        if (view || (v && typeof v === 'object' && v.controlDisplayCID != null && v.controlDisplayDrivingMode != null)) this.seen = true;
        if (!view) return;
        this._set(view, 'signal');
        this.heardAt = now; this.askAt = null; this.nextAt = now + SETTLE_MS;
    }
    due(now) {
        if (!this.seen || now < this.nextAt) return false;
        this.nextAt = now + ASK_MS; this.askAt = now;
        return true;
    }
    table(text, now) {
        const asked = this.askAt;
        if (asked === null || now - asked > REPLY_MS) return;
        this.askAt = null;
        // its age is in whole seconds, rounded down: the oldest it can be must still be newer than the last signal
        const age = /last slot table (\d+) s ago/.exec(String(text));
        if (!age || +age[1] > OLD_S) return;
        if (this.heardAt !== null && asked - (+age[1] + 1) * 1000 < this.heardAt) return;
        const view = tableView(String(text));
        if (view) this._set(view, 'cluster');
    }
}
module.exports = { MMode, viewOf, tableView };
