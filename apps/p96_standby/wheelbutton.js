// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * A held wheel key as Standby's button: the next page, or the steering wheel heating. Settings, By a held wheel
 * key, Off by default: while it is Off no key is read (but on the page that picks one). Cancel unless the driver picked
 * another. Read only while Standby is on the screen, so what the hold did is always seen there, the car stands and the
 * ignition is on. A key another of our apps answers to is never answered here too, whichever was set first.
 * The reading, the 1 to 3 s hold and the learning are lib/wheelkey.js, the window lib/keypage.js.
 */
const WK = (function () { try { return require('./garage_wheelkey'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require('../../lib/wheelkey'); } })();
const { KeyPage } = (function () { try { return require('./garage_keypage'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require('../../lib/keypage'); } })();

const APP = 'p96_standby', ACTIONS = ['page', 'heat'], TABLE_MS = 1000;
const OTHER = 'Put Standby on one of the car\'s favourite buttons instead: one press opens it.';

class WheelButton {
    /** o: { action() -> the setting, shown() -> its pages are on the screen, car(), read(), live(), saved (a key), save(), act(action), log, now, table ({ tmp }, tests) } */
    constructor(o) {
        this.o = o;
        this.key = WK.keyOf(o.saved);
        this.taken = null;         // the other app that answers to this key
        this.said = null; this.at = -Infinity;
        this.hold = new WK.Hold({ signals: o.signals, on: () => !!this.action() && !this.taken && o.shown(), key: () => this.key, car: o.car, read: o.read, log: o.log, now: o.now,
            onHold: () => { this.table(true); if (this.action() && !this.taken) { o.log.info('wheel key held: ' + this.action()); o.act(this.action()); } } });
        this.page = new KeyPage({ hold: this.hold, app: APP, key: () => this.key, live: o.live, now: o.now, table: o.table, other: OTHER, log: o.log,
            save: (k) => { this.key = k; this.table(true); o.save(); } });
    }
    action() { const a = this.o.action(); return ACTIONS.indexOf(a) >= 0 ? a : null; }
    name() { return WK.nameOf(this.key); }
    /** false: this car lists no wheel keys; null: not asked yet. */
    get listed() { return this.hold.supported; }
    /** Who has the key, and our own line for the other apps; at most once a second. */
    table(now) {
        const t = this.o.now();
        if (!now && t - this.at < TABLE_MS) return;
        this.at = t;
        this.taken = WK.refuse(this.key, WK.uses(this.o.table), APP);
        const use = this.action() && !this.taken ? [{ key: this.key, from: WK.HOLD_MS, to: WK.LONG_MS }] : [], said = JSON.stringify(use);
        if (said !== this.said && WK.publish(APP, 'Standby', use, this.o.table)) this.said = said;
    }
    /** Turned on in Settings: with the key already taken the driver picks another one at once. */
    turnedOn() { this.table(true); if (this.action() && this.taken) this.page.open('pick'); }
    tick() { this.table(); return this.hold.tick(); }
    toJSON() { return WK.isCancel(this.key) ? undefined : this.key; }
}

module.exports = { WheelButton, ACTIONS, OTHER, TICK_MS: WK.TICK_MS };
