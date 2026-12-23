// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The HUD from the steering wheel: Settings, By a held key (off by default): HUD on / off, the next layout, or the next set of
 * values on the HUD or the cluster (valuesets.js), by a wheel key held 1 to 3 seconds, parked or driving: nothing is written to the car. The driver picks the key (lib/keypage.js): none is assumed, and one that
 * another Garage app answers to does nothing here. While the setting is off and no key is being picked nothing is read.
 * Without such keys: When the app opens does the same from one of the car's favourite buttons.
 *
 *   next(action, s) -> { key, value, words } | { words }     s: { hudOn, hudLayout, modeHas (this mode has its own
 *                                                            layout), route (the turn card has the HUD),
 *                                                            values (the HUD or the cluster shows the driver's values), set (the set after this
 *                                                            one) }; values: true, the caller goes on to that set; null: nothing to do
 *   const k = new HudKey({ log, file, fs, action() -> the setting, demo(), car(), read(), live(), run(action), now, table });
 *   k.tick()      every WK.TICK_MS     k.tell()  every second: which key is taken, for the other apps
 *   k.key         the picked key or null     k.clash   the app that has the same key now, or null
 *   k.page        the window that picks or tries a key
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const lib = (n) => { try { return require('./garage_' + n); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require('../../lib/' + n); } };
const WK = lib('wheelkey'), { KeyPage } = lib('keypage');
const durable = (function () { try { return require('./kit/durable'); } catch (e) { return require('../../kit/runtime/durable'); } })();

const APP = 'p96_hud', ACTIONS = ['onoff', 'layout', 'values'], SIGN_MS = 4000;
const ORDER = ['target', 'wings', 'tape', 'arc', 'horizon', 'frame', 'drive', 'track', 'turn', 'minimal'], NAMES = { target: 'Target', wings: 'Wings', tape: 'Tape', arc: 'Arc', horizon: 'Horizon', frame: 'Frame', drive: 'Drive', track: 'Track', turn: 'Turn', minimal: 'Minimal' };
const actionOf = (x) => (ACTIONS.indexOf(x) >= 0 ? x : null);

function next(action, s) {
    if (action === 'onoff') {
        return s.hudOn === 'off' ? { key: 'hudOn', value: 'on', words: { title: 'HUD: on', sub: 'comes in a moment', bad: false } }
            : { key: 'hudOn', value: 'off', words: { title: 'HUD: off', sub: 'BMW\'s picture stays', bad: false } };
    }
    if (action === 'values') return s.values ? { values: true, words: { title: s.set, sub: 'hold again for the next', bad: false } }
        : { words: { title: 'Values: off', sub: 'not shown right now', bad: true } };
    if (action !== 'layout') return null;
    if (s.hudOn === 'off') return { words: { title: 'HUD: off', sub: 'switch it on first', bad: true } };
    const v = ORDER[(ORDER.indexOf(s.hudLayout) + 1) % ORDER.length];
    return { key: 'hudLayout', value: v, words: { title: 'Layout: ' + NAMES[v], sub: s.route ? 'shown after this route' : s.modeHas ? 'this mode has its own' : 'hold again for the next', bad: false } };
}

class HudKey {
    constructor(o) {
        this.o = o; this.key = null; this.clash = null; this.said = null;
        try { const j = JSON.parse(o.fs.readFileSync(o.file, 'utf8')); if (j && j.key && WK.same(WK.keyOf(j.key), j.key)) this.key = WK.keyOf(j.key); } catch (e) { /* none picked yet */ }
        const action = () => (o.demo() ? null : actionOf(o.action()));
        this.active = () => !!action() && !!this.key && !this.clash;
        this.hold = new WK.Hold({ log: o.log, signals: o.signals, now: o.now, on: this.active, key: () => this.key || WK.CANCEL, car: o.car, read: o.read, moving: true,
            onHold: () => { if (this.look()) return; o.log.info('wheel key held: ' + action()); o.run(action()); } });
        this.page = new KeyPage({ hold: this.hold, app: APP, key: () => this.key || WK.CANCEL, live: o.live, now: o.now, table: o.table,
            save: (k) => this.pick(k), other: 'Put HUD on one of the car\'s favourite buttons instead. With Settings, When the app opens, one press does the same.' });
    }
    /** For Send a report: nothing while the setting is off. */
    lines() { return actionOf(this.o.action()) ? ['HUD by a held key: ' + (this.key ? this.clash ? 'taken by ' + this.clash : 'on' : 'no key picked')].concat(this.hold.lines()) : []; }
    pick(k) {
        this.key = k; this.o.log.info('wheel key: ' + WK.nameOf(k)); this.tell();
        try { durable.writeWhole(this.o.file, JSON.stringify({ key: k }), { fs: this.o.fs }); } catch (e) { this.o.log.warn('wheel key: not saved: ' + (e && e.message || e)); }
    }
    /** 'try' needs a key: without one the window picks. */
    open(mode) { this.page.open(mode === 'try' && this.key ? 'try' : 'pick'); }
    tick() { return this.hold.tick(); }
    /** The app that answers to our key too (one key does one thing: ours then gives way), or null. */
    look() { this.clash = this.key ? WK.refuse(this.key, WK.uses(this.o.table), APP) : null; return this.clash; }
    tell() {
        this.look();
        const use = this.active() ? [{ key: this.key, from: WK.HOLD_MS, to: WK.LONG_MS }] : [], said = JSON.stringify(use);
        if (said !== this.said && WK.publish(APP, 'HUD', use, this.o.table)) this.said = said;
    }
    get name() { return this.key ? WK.nameOf(this.key) : null; }
}

module.exports = { HudKey, next, actionOf, ORDER, SIGN_MS, TICK_MS: WK.TICK_MS };
