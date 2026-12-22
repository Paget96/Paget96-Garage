// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * nightkey.js: Night (the ambient light off, and back) on a held wheel key the driver picked (I510). Off, with no key set,
 * until the driver picks one: turning it on opens the page that picks it. The reading, the hold of 1 to 3 seconds and the
 * learning are lib/wheelkey.js, the page lib/keypage.js; only the body controller's list of keys is read, nothing is sent.
 *
 *   keyOf(saved) -> the key, or null: none picked, or not a key
 *   taken(key, table) -> true while another Garage app answers to the same key with a hold of the same length. Exhaust has
 *                        Cancel without asking, so Lights is the one that steps back
 *   rows(rows, { key, list, taken }) -> the settings rows as this car has them
 */
const WK = (function () { try { return require('./garage_wheelkey'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require('../../lib/wheelkey'); } })();

const APP = 'p96_lights', TITLE = 'Lights', GROUP = 'Night by a wheel key';
const OTHER = 'Put Lights on one of the car\'s favourite buttons instead. With Settings, When the app opens: Night, one press turns the ambient light off or back on.';
const NO_LIST = 'This car does not list its wheel keys. Put Lights on a favourite button instead: When the app opens';
const TAKEN = 'Another Garage app answers to this key now: choose another one';

const ROWS = [
    { key: 'nightHold', group: GROUP, label: 'Night by a held key', hint: 'Standing still: hold the key for 2 s and let go', help: 'The ambient light goes off, and back on with the next hold. A short press or a hold over 3 s does nothing here. Turning it on asks for the key first', type: 'choice', default: 'off',
        options: [['off', 'Off'], ['on', 'On']] },
    { key: 'nightKey', group: GROUP, label: 'The key', hint: 'Tap its name to try it, Choose to hold another one', type: 'choice', default: 'try', options: [['try', 'None'], ['pick', 'Choose']] },
];

/** (WK.keyOf gives Cancel itself for what is not a key, a copy for one that is) */
function keyOf(saved) { const k = WK.keyOf(saved); return k === WK.CANCEL ? null : k; }
const taken = (key, table) => !!key && WK.refuse(key, table, APP) !== null;
const use = (key) => (key ? [{ key: key, from: WK.HOLD_MS, to: WK.LONG_MS }] : []);

function rows(list, k) {
    if (!k) return list;
    return list.map((r) => {
        if (r.key === 'nightHold' && k.list === false) return Object.assign({}, r, { hint: NO_LIST });
        if (r.key !== 'nightKey') return r;
        return Object.assign({}, r, { options: [['try', k.key ? WK.nameOf(k.key) : 'None'], ['pick', 'Choose']] }, k.taken ? { hint: TAKEN } : k.key ? null : { hint: 'Choose, then hold the key you want' });
    });
}

module.exports = { WK, APP, TITLE, GROUP, OTHER, NO_LIST, TAKEN, ROWS, keyOf, taken, use, rows };
