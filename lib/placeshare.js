// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * placeshare.js - about where the car is, handed from Datalog to an app of ours that asks (Standby's Weather, owner
 * 2026-12-23: the place found by itself). Only Datalog listens to the navigation's position: an app that lists that
 * signal is refused by some iDrive 8 units as a whole (F495, F504), so Standby never lists it and starts there as before,
 * and where Datalog does not run the driver types a place.
 *
 * Nothing is written unless an app asked in the last WANT_MS, and then only to a hundredth of a degree, about a
 * kilometre. Both files are in /tmp, gone at the next start, each written by one app only (see battshare.js):
 *   p96-place-want-<app>.json   { v, t, app }                asked, said again every ASK_MS while the page is open
 *   p96-place-<app>.json        { v, t, app, lat, lon }      Datalog's answer, removed once nobody asks
 *
 *   asks:    const p = new PlaceShare({ app: 'p96_standby' });    p.want();  p.take() -> { lat, lon, t } | null
 *   answers: const p = new PlaceShare({ app: 'p96_datalog' });    p.feed(lat, lon) at every position
 *
 * Node 8: no optional chaining, no object spread, no class fields. Every call is guarded: no folder, no place.
 */
const { BattShare } = (function () { try { return require('./garage_battshare'); } catch (e) { return require('./battshare'); } })();

const V = 1, ANSWERS = 'p96_datalog', ASK_MS = 5000, WANT_MS = 20000, LOOK_MS = 5000, FRESH_MS = 60000, SKEW_MS = 2000;
const isNum = (n) => typeof n === 'number' && isFinite(n);
const near = (n) => Math.round(n * 100) / 100;
const isPlace = (lat, lon) => isNum(lat) && isNum(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !!(lat || lon);

class PlaceShare {
    /** o: app (its id), tmp (folder), fs, now (for tests) */
    constructor(o) {
        this.io = new BattShare(o);          // the folder, and a file written whole and readable by our apps
        this.fs = this.io.fs; this.now = this.io.now; this.app = this.io.app;
        this.asked = null; this.looked = null; this.wanted = false; this.put = null;
    }
    _file(kind, app) { return this.io.path.join(this.io.dir, 'p96-place' + kind + '-' + app + '.json'); }
    _read(f, app, maxMs) {
        try {
            const j = JSON.parse(this.fs.readFileSync(f, 'utf8')), age = this.now() - j.t;
            return j.v === V && j.app === app && isNum(j.t) && age >= -SKEW_MS && age <= maxMs ? j : null;
        } catch (e) { return null; }
    }
    /** (a clock set back counts as due) */
    _due(last, ms) { const t = this.now(); return last === null || t < last || t - last >= ms; }

    want() {
        if (!this.app || !this._due(this.asked, ASK_MS)) return;
        this.asked = this.now();
        this.io.write(this._file('-want', this.app), { v: V, t: this.asked, app: this.app });
    }
    take() {
        const j = this._read(this._file('', ANSWERS), ANSWERS, FRESH_MS);
        return j && isPlace(j.lat, j.lon) ? { lat: near(j.lat), lon: near(j.lon), t: j.t } : null;
    }

    feed(lat, lon) {
        if (!this.app || !isPlace(lat, lon) || !this._due(this.looked, LOOK_MS)) return;
        this.looked = this.now();
        this.wanted = this._asked();
        if (this.wanted) { if (this.io.write(this._file('', this.app), { v: V, t: this.looked, app: this.app, lat: near(lat), lon: near(lon) })) this.put = true; }
        else if (this.put) { this.put = null; try { this.fs.unlinkSync(this._file('', this.app)); } catch (e) { /* gone */ } }
    }
    _asked() {
        let names = [];
        try { names = this.fs.readdirSync(this.io.dir); } catch (e) { return false; }
        return names.some((n) => { const m = /^p96-place-want-([a-z0-9_]+)\.json$/.exec(n); return !!m && !!this._read(this.io.path.join(this.io.dir, n), m[1], WANT_MS); });
    }
}

module.exports = { PlaceShare, ASK_MS, WANT_MS, LOOK_MS, FRESH_MS };
