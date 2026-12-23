// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * turnmark.js - the next turn on BMW's own instrument cluster (T437, I382): a card low in the cluster's middle (the map
 * slot), over the phone's or BMW's map, with the arrow, the distance, the road and the arrival time the HUD's Turn card
 * already reads (nav.js: BMW navigation, CarPlay and Android Auto guidance). Only while a route runs and a turn or the
 * distance left is known; BMW's own turn box takes the top of the map near a turn, so the card stays at the bottom.
 *
 * When it shows (wanted()): the setting is on, our own cluster picture is not up, and there is a turn to show. The HUD
 * always wins, as for the cold mark (coldmark.js Mark, F214).
 *
 * Its place: the map slot's lower middle, above BMW's Check Control window (from y 570) and the lamps (from y 652), left
 * of the cold mark (from x 1368). Text 24 px and lines 3 px at least (D71).
 *
 *   const t = new TurnMark(log);
 *   t.show(on, turn, now)     turn: nav.js Nav.view() ({ dir, dist, unit, road, plates, name, eta, left }) plus night
 *   t.hudLost()  t.says()  t.close()  t.reset()
 *   wanted({ setting, panel, held, turn }) -> true | false
 *
 * With Lanes and next turn on the card is a line taller: the lanes for the turn and the turn right after it.
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const { Mark } = require('./coldmark');
const C = require('./cluster-look');
const H = require('./hud-draw');
const I18n = (function () { try { return require('./kit/i18n'); } catch (e) { return require('../../kit/runtime/i18n'); } })();
const Lanes = require('./lanes');
const { Canvas } = (function () { try { return require('./kit/canvas'); } catch (e) { return require('../../kit/runtime/canvas'); } })();

const CARD = { x: 744, y: 440, w: 560, h: 120 };
const TALL = { x: 744, y: 388, w: 560, h: 172 };       // with the lanes' line, its lower edge in the same place
const lit = (o) => Object.assign({ literal: true }, o || {});

const known = (t) => !!t && (t.dir != null || t.dist != null);

function wanted(s) {
    return !!s && s.setting === true && !s.panel && !s.held && known(s.turn);
}

/** The card: the arrow (or the flag), the distance, the arrival time at the right, the road under them, then the lanes. */
function draw(cv, t) {
    const P = C.of(t), W = cv.w, ac = P.night ? P.text : P.acc;
    cv.clear(C.GROUND);
    t = t || {};
    if (t.dir === 'DESTINATION') H.flag(cv, 30, 16, 52, ac); else H.bigArrow(cv, 16, 10, 62, t.dir, ac, P.night ? 6 : 9);
    const dist = (t.dist == null ? '' : String(t.dist)) + (t.unit ? ' ' + I18n.lit(t.unit) : '');
    C.text(cv, dist, 96, 58, 48, P.text, 'bold');
    if (typeof t.exit === 'number') C.text(cv, 'exit ' + t.exit, 112 + C.width(cv, dist, 48, 'bold'), 58, 28, ac, 'bold');
    if (t.eta) C.text(cv, String(t.eta), W - 24, 58, 28, P.cap, 'label', 'right');
    let rx = 96;
    (t.plates || []).forEach(function (p) {
        const c = p.kind === 'europe' ? P.good : P.text, w = C.width(cv, p.num, 24, 'bold') + 16;
        if (rx + w > W - 16) return;
        cv.strokeRoundRect(rx, 74, w, 34, 6, 3, c);
        C.text(cv, p.num, rx + w / 2, 99, 24, c, 'bold', 'center');
        rx += w + 10;
    });
    const name = t.plates && t.plates.length ? t.name : t.road;
    if (name && H.drawable(name, 26) && W - 16 - rx > 40) { const n = H.fitName(cv, name, 26, 24, W - 16 - rx); C.text(cv, n.s, rx, 100, n.size, P.cap); }
    if (cv.h >= TALL.h && Lanes.has(t)) Lanes.draw(cv, 16, 124, W - 32, 36, t, { on: ac, off: P.night ? P.cap : [92, 112, 130, 255], line: P.night ? P.cap : [92, 112, 130, 255], text: P.cap, size: 26, min: 3, lit: lit });
    return cv;
}

class TurnMark extends Mark {
    constructor(log) {
        super(log, { name: 'turn card on the cluster', client: 'p96_hud_turn', box: CARD, paint: draw,
            key: (t) => JSON.stringify(t ? [!!t.night, t.dir, t.dist, t.unit, t.road, t.name, t.eta, (t.plates || []).map((p) => p.num + p.kind), t.exit, this.opt.box === TALL ? [t.lanes, t.then] : null] : null) });
    }
    /** With the lanes' line (on) the card is taller: a new layer in its own box. */
    guide(on) {
        const box = on ? TALL : CARD;
        if (this.opt.box === box) return;
        this._drop();
        this.opt.box = box; this.cv = new Canvas(box.w, box.h);
    }
}

module.exports = { TurnMark, wanted, draw, CARD, TALL };
