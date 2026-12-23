// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The exhaust flap on a held wheel key (I505): Cancel unless the driver picked another. Settings, Flap by a held key,
 * Off by default: while it is Off the keys are not read (but on the page that picks one) and nothing is sent.
 * On the road too (owner, 2026-12-23): what may close there is flap.js's engine speed limit, not this file's.
 * The reading, the hold and the learning are lib/wheelkey.js; the reading itself is exlink.js readKey.
 */
const WK = (function () { try { return require('./garage_wheelkey'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require('../../lib/wheelkey'); } })();

const ACTIONS = ['toggle', 'openclose'];
/** What the setting does, or null: Off, or anything it does not know. */
const actionOf = (x) => (ACTIONS.indexOf(x) >= 0 ? x : null);
/** The flap mode a hold sets, from the one it is in. */
const nextMode = (action, cur) => (cur === 'OPEN' ? (action === 'openclose' ? 'CLOSED' : 'AUTO') : 'OPEN');

class CancelKey extends WK.Hold {
    /** o: { action() -> 'toggle' | 'openclose' | null, key() -> the key (none: Cancel), car(), read(), onHold(action), log, now } */
    constructor(o) {
        super({ signals: o.signals, on: () => !!actionOf(o.action()), key: o.key || (() => WK.CANCEL), car: o.car, read: o.read, log: o.log, now: o.now, moving: true,
            onHold: () => o.onHold(actionOf(o.action())) });
    }
}

module.exports = { CancelKey, actionOf, nextMode, TICK_MS: WK.TICK_MS, REST_MS: WK.REST_MS, HOLD_MS: WK.HOLD_MS, LONG_MS: WK.LONG_MS, ACT_MS: WK.ACT_MS, GAP_MS: WK.GAP_MS, MOST_MS: WK.MOST_MS };
