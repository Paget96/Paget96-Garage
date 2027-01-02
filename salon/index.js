// SPDX-License-Identifier: MIT
// Copyright (c) 2027 Danijel Markov (Paget96).
'use strict';
/**
 * Salon: the look of Drive Store and of the Paget96 Garage apps, free for every app (LICENSE in this folder). Rooms with one
 * thing in the light, big letters, few words.
 *
 *   const Salon = require('./salon');
 *   const salon = new Salon({record, fonts: <the kit's folder of fonts>, repaint});
 *   const p = salon.begin(cv, place, {night, still, focus, pressed, pressedAt});      // a Page: page.js says what it draws
 *   p.stage.room('t', [31, 59, 255]); p.head({...}); ...
 *   salon.end();                 // true while something still moves: draw again in the next frame
 *
 * Everything is drawn in units of a screen 1920 wide and about 636 high, on iDrive 7 and 8 alike. It works with the kit of
 * Paget96 Garage and with that of idrive7-apps: pictures.js knows the one thing in which they differ.
 */
const Col = require('./colours');
const { Motion, EASE } = require('./motion');
const { Pictures } = require('./pictures');
const { Page } = require('./page');
const { Stage, PLACES } = require('./stage');
const { Units } = require('./units');
const FIRST = 0x5a000, TAP = 12, HOLD_MS = 5000;

/**
 * o: {record, fonts, repaint, sync (tests), from (first picture id), say: (text) => the text in the driver's language,
 *     failed(name, error): a picture that could not be read, for the app's log
 *     places: {kind: how many pictures of it at once} where the app needs others than the store (stage.js PLACES; 64 in all)}
 */
function Salon(o) {
    this.o = o;
    this.said = new Set();
    this.say = o.say ? (t) => (this.said.has(t) ? t : o.say(t)) : null;
    this.fonts = Page.fonts(o.fonts);
    this.m = new Motion();
    this.pics = new Pictures({ record: o.record, from: o.from || FIRST, places: Object.assign({}, PLACES, o.places), repaint: o.repaint || (() => {}), failed: o.failed, sync: o.sync });
    this.stage = new Stage({ pics: this.pics, m: this.m });
    this.page = null; this.finger = null;
}
/**
 * Where the 1920 units come on a place of the kit ({w, h, ox, oy, scale}). page: {x, y, w, h}, the part of it that is ours, in
 * the same pixels; without it, the kit of Paget96 Garage gives the whole width under the car's own line.
 */
Salon.Page = Page;
Salon.fit = (pl) => {
    if (pl.page) { const g = pl.page, k = Math.min(g.w / 1920, g.h / 636); return { k: k, x: g.x + (g.w - 1920 * k) / 2, y: g.y, h: g.h / k }; }
    // (a few lines fewer than the 636 cost the page nothing; made smaller for them it would end short of the screen's edges)
    const y = pl.oy > 6 ? pl.oy - 6 : pl.oy, kw = pl.w / 1920, kh = (pl.h - y) / 636, k = kh < kw * 0.985 ? kh : kw;
    return { k: k, x: (pl.w - 1920 * k) / 2, y: y, h: Math.min(660, (pl.h - y) / k) };
};
Salon.prototype.begin = function (cv, pl, s) {
    const f = Salon.fit(pl);
    this.m.begin(s.now || Date.now(), s.still);
    this.pics.begin(this.m.now);
    this.was = cv.textScale;
    this.cv = cv; this.pl = pl; this.f = f;
    if (this.pics.tight) cv = new Units(cv, f.k / pl.scale, (f.x - pl.ox) / pl.scale, (f.y - pl.oy) / pl.scale);
    else { cv.textScale = f.k; cv.xf(f.k, f.x, f.y); }
    const h = this.hit && this.hit.at > (s.pressedAt || 0) ? this.hit : { key: s.pressed || null, at: s.pressedAt || 0 };
    const p = this.page = new Page({ cv: cv, k: f.k, ox: f.x, oy: f.y, h: f.h, say: this.say, sides: [f.x / f.k, pl.w / f.k - f.x / f.k - 1920], above: s.above ? f.y / f.k : 0, c: s.night ? Col.NIGHT : Col.DAY, m: this.m, fonts: this.fonts, focus: s.focus || null, pressed: h.key, pressedAt: h.at, slide: EASE.slide, stage: this.stage });
    this.stage.begin(p);
    return p;
};
/** Gives the kit what can be pressed, in its own measure. */
Salon.prototype.end = function () {
    const cv = this.cv, f = this.f, pl = this.pl, s = f.k / pl.scale, x = (f.x - pl.ox) / pl.scale, y = (f.y - pl.oy) / pl.scale;
    cv.alpha(1); cv.noclip();
    if (!this.pics.tight) { cv.xf(); cv.textScale = this.was; }
    this.page.hits.forEach((t) => {
        // what is out of sight is a line at the edge: the controller reaches it, a finger does not
        const c = t.in || [0, 0, 1920, this.page.h], l = Math.max(c[0], Math.min(c[2] - 1, t.x)), u = Math.max(c[1], Math.min(c[3] - 1, t.y));
        cv.target(l * s + x, u * s + y, Math.max(1, Math.min(c[2], t.x + t.w) - l) * s, Math.max(1, Math.min(c[3], t.y + t.h) - u) * s, t.run, t.key, t.r * s);
    });
    return this.m.busy;
};
/** A finger, in the kit's measure. True: it is ours from the first touch on, taps too. */
Salon.prototype.touch = function (phase, x, y) {
    if (!this.page) return false;
    const pl = this.pl, f = this.f, X = (x * pl.scale + pl.ox - f.x) / f.k, Y = (y * pl.scale + pl.oy - f.y) / f.k, now = Date.now();
    if (phase === 1) {
        const z = this.page.zones.slice().reverse().find((q) => X >= q.x && X < q.x + q.w && Y >= q.y && Y < q.y + q.h);
        this.finger = z ? { z: z, x: X, y: Y, px: X, py: Y, t: now, v: 0, far: false, from: z.at() } : null;
        return !!z;
    }
    const g = this.finger;
    if (!g) return false;
    const d = g.z.down ? Y - g.y : X - g.x, step = g.z.down ? Y - g.py : X - g.px, dt = Math.max(1, now - g.t);
    if (phase === 2) {
        if (!g.far && Math.abs(d) > TAP) g.far = true;
        if (g.far) { g.v = g.v * 0.6 + step / dt * 0.4; g.z.drag(g.from, d, g.v); this.o.repaint(); }
        g.px = X; g.py = Y; g.t = now;
        return true;
    }
    this.finger = null;
    if (g.far) { if (now - g.t > 90) g.v = 0; g.z.drop(g.from, d, g.v); this.o.repaint(); return true; }
    const t = (g.z.tap && g.z.tap(g.x, g.y)) || this.page.hits.find((q) => { const c = q.in || [0, 0, 1920, 2000]; return g.x >= Math.max(c[0], q.x) && g.x < Math.min(c[2], q.x + q.w) && g.y >= Math.max(c[1], q.y) && g.y < Math.min(c[3], q.y + q.h); });
    if (t) { if (t.key) this.hit = { key: t.key, at: now }; (t.run || t)(); this.o.repaint(); }
    return true;
};
/**
 * A list that is longer than its window. s: {key, x, y, w, h, down, max, step}. Gives how far it is moved; the finger, a throw
 * and the controller's place (to: [from, to] of what it is on) move it.
 */
Salon.prototype.roll = function (s, to) {
    const m = this.m, key = 'roll-' + s.key, st = this['$' + key] || (this['$' + key] = { to: 0, seen: null }), lim = (v) => Math.max(0, Math.min(s.max, v)), high = s.down ? s.h : s.w;
    if (to && to[2] !== st.seen) { st.seen = to[2]; if (to[0] - 40 < st.to) st.to = to[0] - 40; else if (to[1] + 40 > st.to + high) st.to = to[1] + 40 - high; }
    if (!to) st.seen = null;
    st.to = lim(st.to);
    const held = this.finger && this.finger.z.key === key && this.finger.far, at = held ? (m.v[key] || { at: st.to }).at : m.spring(key, st.to, 120, 22);
    if (s.max > 0) {
        this.page.zones.push({ key: key, x: s.x, y: s.y, w: s.w, h: s.h, down: s.down, at: () => m.is(key, st.to),
            drag: (from, d) => { const v = from - d; m.put(key, v < 0 ? v / 3 : v > s.max ? s.max + (v - s.max) / 3 : v); st.to = lim(v); },
            drop: (from, d, v) => { let t = lim(from - d - v * 260); if (s.step) t = lim(Math.round(t / s.step) * s.step); st.to = t; if (m.v[key]) m.v[key].v = -v * 1000; } });
    }
    return at;
};
Salon.prototype.rollTo = function (key, v) { const k = 'roll-' + key; this['$' + k] = { to: v, seen: null }; this.m.put(k, v); };

/** Day or night as the car says it (1 or 'TAG', 2 or 'NACHT'), held for a few seconds; by the clock until it does. */
function DayNight(now) { this.now = now || Date.now; this.v = null; this.next = null; this.t = 0; }
DayNight.prototype.hear = function (v) {
    const q = v && typeof v === 'object' ? v.dayNightChangeOver : v, n = q === 2 || q === 'NACHT' ? true : q === 1 || q === 'TAG' ? false : null;
    if (n === null) return;
    if (this.v === null) this.v = n;
    if (n !== this.next) { this.next = n; this.t = this.now(); }
};
DayNight.prototype.night = function () {
    if (this.v === null) { const h = new Date(this.now()).getHours(); return h < 7 || h >= 19; }
    if (this.next !== this.v && this.now() - this.t >= HOLD_MS) this.v = this.next;
    return this.v;
};

Salon.DayNight = DayNight; Salon.lift = Col.lift; Salon.hex = Col.hex; Salon.thing = Stage.things; Salon.EASE = EASE;
module.exports = Salon;
