// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The lanes for the next turn and the turn right after it, as one line under the turn (setting Lanes and next turn), on
 * the HUD's Turn card and on the cluster's (turnmark.js). From what the car already gets from the phone or from BMW's
 * navigation (nav.js view(): lanes, then); a phone that sends neither (Waze) leaves the line empty.
 *
 *   has(turn) -> there is something for the line
 *   draw(cv, x, y, w, h, turn, look)    the line centred in (x, y, w, h)
 *       look: { on, off, line, text: colours, size: text px, lit(o): text options }
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const MOST = 6;
// a direction as degrees clockwise from straight on
const ANGLE = { STRAIGHT_ON: 0, SLIGHT_RIGHT: 45, RIGHT: 90, HARD_RIGHT: 135, SLIGHT_LEFT: -45, LEFT: -90, HARD_LEFT: -135 };

const lanesOf = (t) => (t && t.lanes && Array.isArray(t.lanes.lanes) && t.lanes.lanes.length ? t.lanes : null);
const has = (t) => !!lanesOf(t) || !!(t && t.then && t.then.dir);

/**
 * The lanes to show, at most MOST round the ones to take: [{ take: [names], other: [names], good, blocked }]. A lane to
 * take is one the car highlights; with none highlighted its recommended one, else every lane with an arrow for the route.
 */
function shown(l) {
    const list = l.lanes, hi = list.some((q) => q.hi);
    const good = list.map((q, i) => (hi ? q.hi : l.rec !== null && l.rec !== undefined ? i === l.rec : q.follow !== 'NONE'));
    let from = 0;
    if (list.length > MOST) {
        const a = Math.max(0, good.indexOf(true)), b = Math.max(a, good.lastIndexOf(true));
        from = Math.max(0, Math.min(list.length - MOST, Math.round((a + b + 1 - MOST) / 2)));
    }
    return list.slice(from, from + MOST).map((q, i) => ({ take: q.follows && q.follows.length ? q.follows : q.follow && q.follow !== 'NONE' ? [q.follow] : [],
        other: q.others || [], good: good[from + i], blocked: q.info === 'BLOCKED' }));
}

/** One arrow in a box h high centred on x, from its bottom: the stem, then its direction. lw: the line's width. */
function arrow(cv, x, y, h, dir, lw, c) {
    const head = h * 0.2, base = y + h;
    const tip = (px, py, a) => {
        const s = Math.sin(a), k = -Math.cos(a);          // the way it points
        cv.triangle([[px + s * head * 1.5, py + k * head * 1.5], [px - k * head, py + s * head], [px + k * head, py - s * head]], c);
    };
    if (/^UTURN/.test(dir)) {
        const m = /LEFT/.test(dir) ? -1 : 1, r = h * 0.17;
        cv.line(x - m * r, base, x - m * r, y + h * 0.2, lw, c); cv.line(x - m * r, y + h * 0.2, x + m * r, y + h * 0.2, lw, c);
        cv.line(x + m * r, y + h * 0.2, x + m * r, y + h * 0.5, lw, c); tip(x + m * r, y + h * 0.5, Math.PI);
        return;
    }
    const a = (Object.prototype.hasOwnProperty.call(ANGLE, dir) ? ANGLE[dir] : 0) * Math.PI / 180;
    if (a === 0) { cv.line(x, base, x, y + head * 1.4, lw, c); tip(x, y + head * 1.5, 0); return; }
    const my = y + h * 0.52, len = h * 0.2, ex = x + Math.sin(a) * len, ey = my - Math.cos(a) * len;
    cv.line(x, base, x, my, lw, c); cv.line(x, my, ex, ey, lw, c); tip(ex, ey, a);
}

const SEP = 2;
function draw(cv, x, y, w, h, t, look) {
    const l = lanesOf(t), row = l ? shown(l) : [], th = t && t.then && t.then.dir ? t.then : null;
    const cell = Math.min(h * 1.3, row.length ? (w - (th ? h * 5 : 0)) / row.length : h), lw = Math.max(look.min || 2, h * 0.1);
    const opt = (o) => look.lit(Object.assign({ font: 'bold' }, o || {}));
    // the turn after: "then", its arrow and how far on it is, where that is known
    const word = 'then', ww = th ? cv.textWidth(word, look.size, opt({ font: 'label' })) : 0, gap = th && th.text ? th.text : '', gw = gap ? cv.textWidth(gap, look.size, opt()) + h * 0.3 : 0;
    // an arrow lies to one side of its stem: the same clear space before and after it, whichever way it points
    const side = th ? (/LEFT/.test(th.dir) ? [0.85, 0.15] : /RIGHT/.test(th.dir) ? [0.5, 0.5] : [0.65, 0.3]) : [0, 0], aw = th && th.dir === 'DESTINATION' ? h * 1.25 : h * (side[0] + side[1]);
    const tw = th ? ww + aw + gw : 0, lanesW = row.length * cell, space = row.length && th ? h * 0.7 : 0;
    let cx = x + (w - lanesW - space - tw) / 2;
    row.forEach((q, i) => {
        // a lane whose arrows all point one way: the stem a little to the other side, so they stand in its middle
        const all = q.take.concat(q.other), one = (re) => all.some((d) => re.test(d)), push = q.blocked ? 0 : (one(/LEFT/) ? 0.2 : 0) - (one(/RIGHT/) ? 0.2 : 0);
        const mx = cx + cell * (i + 0.5) + h * push;
        if (i) for (let k = 0; k < 3; k++) cv.fillRect(cx + cell * i - SEP / 2, y + h * (0.05 + k * 0.36), SEP, h * 0.18, look.line);
        if (q.blocked) { const r = h * 0.24; cv.line(mx - r, y + h / 2 - r, mx + r, y + h / 2 + r, lw, look.off); cv.line(mx - r, y + h / 2 + r, mx + r, y + h / 2 - r, lw, look.off); return; }
        // the arrows not for this route first, so the one to take lies over them
        const rest = q.good ? q.other : q.other.concat(q.take);
        (rest.length || q.take.length ? rest : ['STRAIGHT_ON']).forEach((d) => arrow(cv, mx, y, h, d, lw, look.off));
        if (q.good) q.take.forEach((d) => arrow(cv, mx, y, h, d, lw * 1.35, look.on));
    });
    if (!th) return cv;
    cx += lanesW + space;
    const by = y + h / 2 + look.size * 0.36;
    cv.text(word, cx, by, look.size, look.text, opt({ font: 'label' }));
    if (th.dir === 'DESTINATION') flagOf(cv, cx + ww + h * 0.45, y + h * 0.08, h * 0.84, look.on);
    else arrow(cv, cx + ww + h * side[0], y, h, th.dir, lw * 1.2, look.on);
    if (gap) cv.text(gap, cx + ww + aw + h * 0.3, by, look.size, look.on, opt());
    return cv;
}
/** A small checkered flag h high at (x, y): the destination right after the turn. */
function flagOf(cv, x, y, h, c) {
    const q = h * 0.18;
    cv.line(x, y, x, y + h, Math.max(2, h * 0.09), c);
    for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) if ((r + k) % 2 === 0) cv.fillRect(x + 2 + k * q, y + r * q, q, q, c);
}

module.exports = { has, shown, draw, arrow, MOST };
