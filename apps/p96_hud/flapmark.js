// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * flapmark.js - what the exhaust flap did after its wheel key (Exhaust, Flap by a held key), for about 3 seconds on BMW's
 * own instrument cluster while no HUD picture is up: a car without a head-up display, or the HUD off. With the HUD on the
 * glass the same words are there instead (hud-draw.js flapCard), and in our own cluster picture its middle has them.
 *
 * Exhaust says it in /tmp (lib/flapshare.js); this app never asks the car about the flap. While Exhaust's key is on the
 * card's connection is kept ready (Mark.warm), since a sign that waits for the display comes too late. The card sits on
 * the filter card's place, over it.
 *
 *   place(glass says, mode) -> 'glass' | 'cluster' | null: where the sign goes now
 */
const { Mark } = require('./coldmark');
const { CARD } = require('./regenmark');
const FS = (function () { try { return require('./garage_flapshare'); } catch (e) { return require('../../lib/flapshare'); } })();

const GROUND = [16, 22, 30, 255], GREEN = [96, 220, 150, 255], AMBER = [255, 200, 90, 255], TEXT = [242, 248, 255, 255];
const lit = (o) => Object.assign({ literal: true }, o || {});

/** The HUD and the cluster can share one scene (F214): the cluster only when no HUD picture is up or this car has no HUD. */
function place(says, mode) {
    if (/^shown/.test(says)) return 'glass';
    return mode === 'off' || says === 'noslot' ? 'cluster' : null;
}
/** The card: an accent bar, what the flap does, and how sure that is. */
function draw(cv, w) {
    cv.clear(GROUND);
    if (!w) return cv;
    const c = w.bad ? AMBER : GREEN;
    cv.fillRect(0, 0, 6, CARD.h, c);
    cv.text(w.title, 22, 52, 28, c, lit({ font: 'bold' }));
    cv.text(w.sub, 22, 92, 24, TEXT, lit());
    return cv;
}
class FlapMark extends Mark {
    constructor(log) { super(log, { name: 'flap on the cluster', client: 'p96_hud_flap', box: CARD, z: 6, paint: draw, key: (w) => JSON.stringify(w ? [w.title, w.sub] : null) }); }
}

module.exports = { FlapMark, place, draw, CARD, asked: FS.asked, take: FS.take, words: FS.words };
