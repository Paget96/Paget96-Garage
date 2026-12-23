// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Lights' Shows page offers only what the car can play (pages.js pageParty): a body controller that flashes the high beam
 * only (a BCP_SP21) has no groups and no Copy and edit, one that is not known has no Play and says why.
 *
 *   node tests/p96_lights_shows_page.test.js
 */
const assert = require('assert');
const { Recorder } = require('../kit/runtime/record');
const UI = require('../lib/ui');
const P = require('../apps/p96_lights/pages');
const PF = require('../apps/p96_lights/profiles');

function page(group, lamps) {
    const st = { page: 'main', tab: 1, topic: 0, settings: Object.assign({}, P.DEFAULTS, { demo: 'off' }), status: 'LIVE', statusColor: 'ok', demo: false, now: Date.now() };
    const v = { armed: true, moving: false, presets: PF.inGroup(group, { mine: [] }), preset: 0, group: group, mineCount: 0, view: null, beat: 0, flash: {}, lamps: lamps,
        ambient: { scene: { kind: 'solid', upper: { rgb: P.COLOURS[5][1], bright: 80 }, lower: { rgb: P.COLOURS[5][1], bright: 80 } }, lights: [], n: 0 } };
    const texts = [];
    // a button's words are a cached layer, so a button is looked for by its touch target
    class Rec extends Recorder {
        text(s, ...a) { texts.push(String(s)); return super.text(s, ...a); }
        target(x, y, w, h, run, key, r) { texts.push('<' + key + '>'); return super.target(x, y, w, h, run, key, r); }
    }
    const cv = UI.shotRec(Rec);
    P.draw(cv, v, st, 0, new Proxy({}, { get: () => () => {} }));
    return texts.join(' | ');
}
const PLAY = /<p96button\|lplay>/, EDIT = /<p96button\|ledit>/, GROUPS = /<p96seg\|lgroup/;
const every = page('Flash', { running: null });
assert.ok(GROUPS.test(every) && /Yours \(0\)/.test(every) && EDIT.test(every) && PLAY.test(every), every);
const only = page('Flash', { running: null, flashOnly: true });
assert.ok(/This car flashes the high beam only/.test(only) && PLAY.test(only), only);
assert.ok(!GROUPS.test(only) && !/Yours/.test(only) && !EDIT.test(only), only);
const unknown = page('Party', { running: null, unknown: true });
assert.ok(/its body controller is not known/.test(unknown.replace(/ \| /g, ' ')) && !PLAY.test(unknown), unknown);
console.log('ok   the Shows page offers only what the car can play');
