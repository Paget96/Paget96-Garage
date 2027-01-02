// SPDX-License-Identifier: MIT
// Copyright (c) 2027 Danijel Markov (Paget96).
'use strict';
/**
 * One page of the look: letters, buttons, rows. Everything is in units of a screen 1920 wide, whatever the real one has.
 * Made anew for each frame by salon.begin(); what can be pressed is given with press().
 */
const path = require('path');
const ICON = require('./icons.json');
const Word = require('./word');
const KERN = {};
const SPACE = { title: -0.055, big: -0.07, page: -0.05, key: -0.02, text: -0.005 };
const UP = 1.018, DOWN = 0.305;                                   // the letters' own height over and under the line, of their size
/** Where the line of letters is in a CSS line box of this height whose top is y. */
const base = (y, size, high) => y + (high * size - (UP + DOWN) * size) / 2 + UP * size;

/**
 * o: {cv, k (pixels for one unit), ox, oy, sides: how many units there are left and right of the 1920, above: and over the page,
 * where the room goes on under the car's own line; h, c (colours), m (motion),
 * fonts (the folder as the kit names it), say (see turned)}
 */
function Page(o) { Object.assign(this, o); this.w = 1920; this.fades = [1]; this.hits = []; this.box = null; this.zones = []; }

const font = (p, weight) => p.fonts + 'rh' + weight;
/** Numbers larger than the letters go: a file of their own, the same heavy letters. */
const weigh = (p, t, size, w) => (w === 900 && size * p.k > 140 && /^[0-9:.,+\-\u00b0%/ ]+$/.test(t) ? 'num' : w);
function kern(weight) { return KERN[weight] || (KERN[weight] = require('./fonts/rh' + weight + '.json').kern); }

/* ---- letters ---- */
/**
 * A text in the driver's language: turned whole, once, where it comes in. `say` is the app's (new Salon({say})); o.raw: a name
 * or a piece of a text that is turned already.
 */
Page.prototype.turned = function (t, o) { t = String(t === undefined || t === null ? '' : t); return this.say && !(o && o.raw) ? this.say(t) : t; };
/** How wide a text is. o: {w: weight (600), sp: spacing of the size (0), raw} */
Page.prototype.width = function (t, size, o) {
    o = o || {};
    t = this.turned(t, o);
    const w = weigh(this, t, size, o.w || 600), sp = (o.sp === undefined ? SPACE.text : o.sp) * size, k = kern(w);
    let n = this.cv.textWidth(t, size, { font: font(this, w), literal: true, raw: true, spacing: sp });
    for (let i = 1; i < t.length; i++) { const q = k[t[i - 1] + t[i]]; if (q) n += q * size / 1000; }
    return n;
};
/** A text on the line y; returns its width. o: {w, sp, align: 'center' or 'right', raw, most: no wider than this, smaller then} */
Page.prototype.text = function (t, x, y, size, c, o) {
    o = o || {};
    t = this.turned(t, o);
    let all = this.width(t, size, Object.assign({}, o, { raw: true }));
    if (o.most && all > o.most) { size *= o.most / all; all = o.most; }
    const w = weigh(this, t, size, o.w || 600), sp = (o.sp === undefined ? SPACE.text : o.sp) * size, k = kern(w), f = { font: font(this, w), literal: true, raw: true, spacing: sp };
    let at = o.align === 'center' ? x - all / 2 : o.align === 'right' ? x - all : x, from = 0;
    c = c || this.c.ink;
    // letters that stand closer together than their widths say begin a new piece
    for (let i = 1; i <= t.length; i++) {
        const q = i < t.length ? k[t[i - 1] + t[i]] || 0 : 0;
        if (i < t.length && Math.abs(q) * size < 300) continue;
        const part = t.slice(from, i);
        this.cv.text(part, at, y, size, c, f);
        at += this.cv.textWidth(part, size, f) + (i < t.length ? sp + q * size / 1000 : 0);
        from = i;
    }
    return all;
};
/** Cut into lines of at most w, to be drawn with block(); most: how many, the last one then ends with dots. */
Page.prototype.lines = function (t, size, w, o, most) {
    const out = [];
    t = this.turned(t, o); o = Object.assign({}, o, { raw: true });
    String(t || '').split('\n').forEach((par) => {
        let l = '';
        par.split(/\s+/).forEach((word) => { const n = l ? l + ' ' + word : word; if (l && this.width(n, size, o) > w) { out.push(l); l = word; } else l = n; });
        if (l) out.push(l);
    });
    if (!most || out.length <= most) return out;
    let last = out[most - 1] + ' ' + out[most];
    while (last && this.width(last + '...', size, o) > w) last = last.slice(0, -1);
    return out.slice(0, most - 1).concat([last.replace(/[\s,.;:]+$/, '') + '...']);
};
/** Lines of about the same length, as few as fit in w. */
Page.prototype.even = function (t, size, w, o, most) {
    t = this.turned(t, o); o = Object.assign({}, o, { raw: true });
    const l = this.lines(t, size, w, o, most);
    if (l.length < 2 || /\.\.\.$/.test(l[l.length - 1])) return l;
    let lo = w * 0.5, hi = w;
    for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2, q = this.lines(t, size, mid, o); if (q.length <= l.length && q.every((x) => this.width(x, size, o) <= w)) hi = mid; else lo = mid; }
    return this.lines(t, size, hi, o, most);
};
/** Several lines from the top y, as lines() gave them; returns where they end. */
Page.prototype.block = function (l, x, y, size, high, c, o) { o = Object.assign({}, o, { raw: true }); l.forEach((t, i) => this.text(t, x, base(y + i * size * high, size, high), size, c, o)); return y + l.length * size * high; };
Page.prototype.icon = function (name, x, y, size, c) { this.cv.text(String.fromCharCode(ICON[name]), x, y + size, size, c || this.c.ink, { font: this.fonts + 'icons', literal: true }); };
/** The name of an app as big as its room allows: one line, or two smaller ones. {size, lines} */
Page.prototype.name = function (t, w, most) {
    const o = { w: 900, sp: SPACE.title, raw: true }, one = (most || 136);
    if (this.width(t, one, o) <= w) return { size: one, lines: [t], high: 0.9, o: o };
    for (let s = Math.min(104, one); s >= 56; s -= 8) { const l = this.even(t, s, w, o); if (l.length <= 2 && l.every((q) => this.width(q, s, o) <= w)) return { size: s, lines: l, high: 0.9, o: o }; }
    return { size: 56, lines: this.lines(t, 56, w, o, 3), high: 0.95, o: o };
};
/** A page's title: [lines] or a text, in up to `most` lines. */
Page.prototype.title = function (t, x, y, w, most, size) {
    const o = { w: 900, sp: SPACE.page, raw: true };
    if (!Array.isArray(t)) t = this.turned(t);
    for (let s = size || 92; ; s -= 8) {
        const l = Array.isArray(t) ? t : this.even(t, s, w, o);
        if (s > 44 && (l.length > (most || 3) || l.some((q) => this.width(q, s, o) > w))) continue;
        return this.block(l, x - s * 0.045, y, s, 0.95, this.c.ink, o);
    }
};

/* ---- see-through, and what is pressed ---- */
Page.prototype.faded = function (a, run) {
    const was = this.fades[this.fades.length - 1], now = was * a;
    if (now <= 0.003) return;
    if (now !== was) this.cv.alpha(now);
    this.fades.push(now); run(); this.fades.pop();
    if (now !== was) this.cv.alpha(was);
};
/** What a picture or a piece is drawn with, on top of the page's own. */
Page.prototype.only = function (a, run) { const was = this.fades[this.fades.length - 1]; this.cv.alpha(was * a); run(); this.cv.alpha(was); };
/** Comes in from 18 lower. */
Page.prototype.rise = function (t0, run) {
    const e = this.m.since(t0, 500);
    if (e >= 1) { run(0); return; }
    this.faded(e, () => run(18 * (1 - e)));
};
Page.prototype.press = function (x, y, w, h, key, run, r) { this.hits.push({ x: x, y: y, w: w, h: h, key: key, run: run || (() => {}), r: r === undefined ? 20 : r, in: this.box }); return this; };
/** Only what is inside this box is seen, and pressed. */
Page.prototype.within = function (x, y, w, h, run) { this.box = [x, y, x + w, y + h]; this.cv.clip(x, y, w, h); run(); this.cv.noclip(); this.box = null; };
/** Is the controller here? */
Page.prototype.on = function (key) { return this.focus === key; };
/** The controller's ring round what can be pressed, in its own shape, and the light of a press. */
Page.prototype.ring = function (key, x, y, w, h, r) {
    if (this.on(key)) this.cv.strokeRoundRect(x - 7.5, y - 7.5, w + 15, h + 15, r + 7.5, 5, this.c.ink);
    if (this.pressed === key) { const a = 1 - this.m.since(this.pressedAt, 300); if (a > 0) this.cv.roundRect(x, y, w, h, r, [128, 134, 146, 90 * a]); }
};
/** A soft shadow under something that lies on the room. */
Page.prototype.lie = function (x, y, w, h, r, strong) {
    const c = this.c.shade, a = (this.c.night ? 0.16 : 0.035) * (strong || 1);
    for (let i = 5; i > 0; i--) this.cv.roundRect(x - i * 3, y + 7 - i * 2, w + i * 6, h + i * 5, r + i * 3, [c[0], c[1], c[2], a * 255]);
};

/* ---- pieces ---- */
/** A button. b: {key, text, icon, quiet, off, run, small}; returns its width. */
Page.prototype.pill = function (x, y, b) {
    const h = b.small ? 64 : 80, size = b.small ? 27 : 31, o = { w: 800, sp: -0.005 }, ic = b.icon ? size * 1.15 : 0, tw = b.text ? this.width(b.text, size, o) : 0;
    const pad = b.text ? (b.small ? 28 : 40) : (h - ic) / 2, w = pad * 2 + ic + (ic && tw ? 14 : 0) + tw, c = this.c, ink = b.quiet ? c.ink : c.onPill;
    const draw = () => {
        if (b.quiet) { this.lie(x, y, w, h, h / 2); this.cv.roundRect(x, y, w, h, h / 2, c.night ? c.soft : [255, 255, 255, 225]); } else this.cv.roundRect(x, y, w, h, h / 2, c.pill);
        if (ic) this.icon(b.icon, x + pad, y + (h - ic) / 2, ic, ink);
        if (tw) this.text(b.text, x + pad + (ic ? ic + 14 : 0), y + h / 2 + size * 0.35, size, ink, o);
    };
    if (b.off) this.faded(0.45, draw);
    else { draw(); this.ring(b.key, x, y, w, h, h / 2); this.press(x, y, w, h, b.key, b.run, h / 2); }
    return w;
};
Page.prototype.pills = function (x, y, list) { list.forEach((b) => { x += this.pill(x, y, b) + 16; }); return x; };
/** The small round switches of the head row; returns the width. b: {key, text, icon, on, run} */
Page.prototype.chip = function (x, y, b, measure) {
    const size = 26, o = { w: 800, sp: -0.01 }, ic = b.icon ? 28 : 0, tw = b.text ? this.width(b.text, size, o) : 0, w = 40 + ic + (ic && tw ? 10 : 0) + tw, c = this.c;
    if (measure) return w;
    this.cv.roundRect(x, y, w, 60, 30, b.on ? c.pill : c.night ? c.soft : [255, 255, 255, 205]);
    if (ic) this.icon(b.icon, x + 20, y + 16, ic, b.on ? c.onPill : c.ink);
    if (tw) this.text(b.text, x + 20 + (ic ? ic + 10 : 0), y + 39, size, b.on ? c.onPill : c.ink, o);
    this.ring(b.key, x, y, w, 60, 30);
    this.press(x, y - 10, w, 80, b.key, b.run, 30);
    return w;
};
/**
 * The head row. h: {name, mark (an icon before the name: the store's own where it is there, unless another is named; false for none), home: run of
 * the name, back: {text, run}, tabs: [{key, text, on, run}], right: [{key, text, icon, chip, on, run}]}
 * back with a name and no text is an app's own head: the arrow with the name of the page is one button, the words of the pages
 * follow. What is too long for the row loses first the words of the right ones that have an icon, then the name.
 */
Page.prototype.head = function (h) {
    const c = this.c, y = 22, mid = y + 34, o = { w: 800, sp: -0.005 }, oN = { w: 900, sp: -0.03 }, tabs = h.tabs || [], right = h.right || [];
    const one = h.back && !h.back.text, rightW = (t, bare) => (t.chip ? this.chip(0, 0, t, true) + 10 : (t.icon ? 32 : 0) + (t.icon && t.text && !bare ? 12 : 0) + (t.text && !(bare && t.icon) ? this.width(t.text, 28, o) : 0) + 40);
    let x = 64, name = h.name, bare = false;
    if (one) {
        const tw = tabs.reduce((a, t) => a + this.width(t.text, 28, o) + 44, 0), need = (n, b) => 64 + 61 + (n ? this.width(n, 35, oN) + 40 : 20) + tw + right.reduce((a, t) => a + rightW(t, b), 0) + 64;
        if (need(name, false) > 1920) { bare = true; if (tabs.length && need(name, true) > 1920) name = ''; }
        const room = 1920 - need('', bare) - 60;
        if (name && !tabs.length) name = this.lines(name, 35, Math.max(300, room), oN, 1)[0] || '';
        const w = name ? 17 + 32 + 12 + this.width(name, 35, oN) + 20 : 66;
        this.icon('back', x + 17, mid - 16, 32); if (name) this.text(name, x + 61, mid + 12, 35, c.ink, oN);
        this.ring('up', x, y + 2, w, 64, 32); this.press(x, y - 8, w, 84, 'up', h.back.run, 32);
        x += w + 14;
    } else if (h.back) {
        const w = 17 + 32 + 12 + this.width(h.back.text, 28, o) + 17;
        this.icon('back', x + 17, mid - 16, 32); this.text(h.back.text, x + 61, mid + 10, 28, c.ink, o);
        this.ring('up', x, y + 2, w, 64, 32); this.press(x, y - 8, w, 84, 'up', h.back.run, 32);
        x += w + 10;
    } else if (h.name || h.mark) {
        const mark = h.mark === undefined ? (ICON.mark ? 'mark' : false) : h.mark, ic = mark ? 48 : 0;
        if (mark) this.icon(mark, x + 8, mid - 18, 36);
        const long = tabs.length && right.some((r) => r.chip) ? '' : h.name, w = 8 + (mark ? 34 : 0) + (long ? (mark ? 14 : 0) + this.width(long, 35, oN) + 26 : 10);
        if (long) this.text(long, x + 8 + ic, mid + 12, 35, c.ink, oN);
        if (h.home) { this.ring('mark', x - 6, y + 2, w - 8, 64, 20); this.press(x - 6, y - 8, w - 8, 84, 'mark', h.home, 20); }
        x += w + 10;
    }
    tabs.forEach((t) => {
        if (t.on) this.home = t.key;
        const w = this.width(t.text, 28, o) + 34;
        this.across(t.text, x + 17, mid + 10, 28, t.on, o);
        this.ring(t.key, x, y + 2, w, 64, 32); this.press(x, y - 8, w, 84, t.key, t.run, 32);
        x += w + 10;
    });
    let rx = 1856;
    right.slice().reverse().forEach((t) => {
        if (t.chip) { const w = this.chip(0, 0, t, true); this.chip(rx - w, mid - 30, t); rx -= w + 10; return; }
        const word = t.text && !(bare && t.icon) ? t.text : '', w = (t.icon ? 32 : 0) + (t.icon && word ? 12 : 0) + (word ? this.width(word, 28, o) : 0) + 34;
        if (t.icon) { const d = this.panel(), m = rx - w + 33; this.icon(t.icon, rx - w + 17, mid - 16, 32, d && m > d[0] && m < d[1] ? this.onPanel(d, true, t.c) : t.c); }
        if (word) this.across(word, rx - 17 - this.width(word, 28, o), mid + 10, 28, true, o, t.c);
        if (t.run) { this.ring(t.key, rx - w, y + 2, w, 64, 32); this.press(rx - w, y - 8, w, 84, t.key, t.run, 32); }
        rx -= w + 6;
    });
};
/** From where to where the round panel stands behind the head row by day, and whether it needs light letters; else null. */
Page.prototype.panel = function () { return this.stage && this.stage.dark ? this.stage.dark() : null; };
/** The colour for a word or an icon that lies on it. own: the colour it has elsewhere (the amber of DEMO). */
Page.prototype.onPanel = function (d, on, own) { const v = d[2] ? 255 : 0; return own ? (v ? [255, 206, 122] : own) : [v, v, v, on ? 255 : v ? 205 : 175]; };
/** A word of the head row. Where it reaches over the round panel by day, that part of it is light or dark as the panel needs. own: its own colour (the amber of DEMO). */
Page.prototype.across = function (t, x, y, size, on, o, own) {
    const c = this.c, d = this.panel(), w = this.width(t, size, o), ink = own || (on ? c.ink : c.mute);
    if (!d || x + w <= d[0] || x >= d[1]) { this.text(t, x, y, size, ink, o); return; }
    const light = this.onPanel(d, on, own);
    if (x >= d[0] && x + w <= d[1]) { this.text(t, x, y, size, light, o); return; }
    const cv = this.cv, edge = x < d[0] ? d[0] : d[1], l = x < d[0] ? [ink, light] : [light, ink], h = size * 1.5;
    cv.clip(x - 4, y - size, edge - x + 4, h); this.text(t, x, y, size, l[0], o); cv.noclip();
    cv.clip(edge, y - size, x + w + 4 - edge, h); Page.prototype.text.call(this, t, x, y, size, l[1], o); cv.noclip();
};
/** The pages of something, at the bottom left. list: [{key, text, on, run}] */
Page.prototype.tabs = function (list) {
    let x = 52;
    const y = this.h - 16 - 68, o = { w: 800, sp: -0.005 }, c = this.c, at = [];
    list.forEach((t) => {
        if (t.on) this.home = t.key;
        const w = this.width(t.text, 28, o) + 44;
        this.text(t.text, x + 22, y + 44, 28, t.on ? c.ink : c.mute, o);
        if (t.on) at.push(x + 22, w - 44);
        this.ring(t.key, x + 4, y + 2, w - 8, 64, 24); this.press(x, y - 6, w, 80, t.key, t.run, 24);
        x += w + 2;
    });
    if (at.length) this.cv.roundRect(this.m.to('tab-x', at[0], 380, this.slide), y + 55, this.m.to('tab-w', at[1], 380, this.slide), 5, 2.5, c.ink);
};
/** How high a row is, and draws it unless `measure`. r: {key, icon, picture: (x, y, size) => {}, text, sub, end: {text, on, icon}, run} */
Page.prototype.row = function (x, y, w, r, measure) {
    const c = this.c, lead = r.icon ? 72 : r.picture ? 96 : 0, end = r.end ? (r.end.text ? this.width(r.end.text, 27, { w: 800 }) + 56 + 24 : r.end.icon ? 60 : 116) : 0, room = w - 60 - lead - end;
    const a = r.lines || (r.lines = this.lines(r.text, 30, room, { w: 800, sp: -0.01 }, 3)), b = r.subs || (r.subs = r.sub ? this.lines(r.sub, 26, room, null, 3) : []);
    const inner = a.length * 35 + (b.length ? 4 + b.length * 31 : 0), h = Math.max(96, inner + 32);
    if (measure) return h;
    this.cv.roundRect(x, y, w, h, 30, c.night ? c.soft : [255, 255, 255, 200]);
    if (r.icon) this.icon(r.icon, x + 30, y + h / 2 - 20, 40, r.c || c.ink);
    if (r.picture) r.picture(x + 24 + 36, y + h / 2 + 36, 72);
    let ty = y + (h - inner) / 2;
    ty = this.block(a, x + 30 + lead, ty, 30, 35 / 30, c.ink, { w: 800, sp: -0.01 });
    if (b.length) this.block(b, x + 30 + lead, ty + 4, 26, 31 / 26, c.mute);
    if (r.end) {
        const ex = x + w - 30;
        if (r.end.text) { const ew = this.width(r.end.text, 27, { w: 800 }) + 56; this.cv.roundRect(ex - ew, y + h / 2 - 32, ew, 64, 32, c.pill); this.text(r.end.text, ex - ew / 2, y + h / 2 + 9.5, 27, c.onPill, { w: 800, align: 'center' }); }
        else if (r.end.icon) this.icon(r.end.icon, ex - 36, y + h / 2 - 18, 36);
        else {
            const k = this.m.to('sw-' + r.key, r.end.on ? 1 : 0, 220), sx = ex - 92, sy = y + h / 2 - 27;
            this.cv.roundRect(sx, sy, 92, 54, 27, r.end.on ? c.pill : c.line); this.cv.circle(sx + 27 + 38 * k, sy + 27, 21, r.end.on ? c.onPill : [255, 255, 255]);
        }
    }
    if (r.run) { this.ring(r.key, x, y, w, h, 30); this.press(x, y, w, h, r.key, r.run, 30); }
    return h;
};
/** A code for the phone on white, its middle at cx, cy. q: {size, get(x, y)} */
Page.prototype.code = function (q, cx, cy, side) {
    const k = Math.floor(side * this.k / (q.size + 4)) / this.k, d = k * q.size, x = cx - d / 2, y = cy - d / 2, e = (side - d) / 2, c = this.c;
    this.lie(x - e, y - e, side, side, 34, 1.4); this.cv.roundRect(x - e, y - e, side, side, 34, c.paper);
    for (let r = 0; r < q.size; r++) for (let i = 0; i < q.size; i++) if (q.get(i, r)) { let n = 1; while (i + n < q.size && q.get(i + n, r)) n++; this.cv.fillRect(x + i * k, y + r * k, n * k, k, [0, 0, 0]); i += n; }
};

/* ---- an app's own page: one big value, its sentence, three smaller ones, and the few things to choose ---- */
const LARGE = { num: -0.055, word: -0.035 };
/** How far the letters go under the line, beyond the room a line of large ones has, in parts of their size. */
const under = (t) => (/[gjpqy,\u0434\u0440\u0443\u0444\u0446\u0449]/.test(t) ? 0.15 : 0);
const spaced = (t) => (/^[\d\s:.,+%\u00b0-]+$/.test(t) ? LARGE.num : LARGE.word);
/** A text larger than the baked letters go, on the line y: numbers from their own, a word from a picture made once. */
Page.prototype.large = function (t, x, y, size, c) {
    t = this.turned(t);
    const sp = spaced(t), px = size * this.k, have = Word.best(t), pics = this.stage.pics;
    if (have && px > have.size * 1.15 && pics.kinds.word && pics.kinds.word.length) {
        const im = pics.get('word', [t, Math.round(px), c.slice(0, 3).join('.')].join('|'), () => Word.word(t, px, sp * px, kern(900), c), (q) => q);
        // on whole pixels, or the edge that was made sharp is soft again
        if (im) { pics.draw(this.cv, im, (Math.round(x * this.k + this.ox) + im.ox - this.ox) / this.k, (Math.round(y * this.k + this.oy) + im.oy - this.oy) / this.k, im.w / this.k, im.h / this.k); return; }
    }
    this.text(t, x, y, size, c, { w: 900, sp: sp, raw: true });
};
/**
 * The one big value of a page. b: {text, unit, c, size (at most, 290), lines (at most, 1)}, the left end at x, the top at y, in
 * a room of w and h. Returns {y: where it ends, w: how wide, size}.
 */
Page.prototype.big = function (b, x, y, w, h) {
    const t = this.turned(b.text), c = b.c || this.c.ink, sp = spaced(t), o = { w: 900, sp: sp, raw: true }, um = 0.30, one = this.width(t, 100, o) / 100 + (b.unit ? this.width(b.unit, 100, { w: 800, sp: -0.02 }) / 100 * um + 0.07 : 0);
    let size = Math.min(b.size || 290, w / one, h / (0.84 + under(t))), l = [t];
    if ((b.lines || 1) > 1 && / /.test(t)) {
        // two lines only where they are clearly larger than one
        for (let s = Math.min(b.size || 290, h / 1.72); s > size * 1.25; s -= 6) { const q = this.lines(t, s, w, o); if (q.length === 2 && q.every((v) => this.width(v, s, o) <= w)) { size = s; l = q; break; } }
    }
    const high = l.length > 1 ? 0.86 : 0.84, end = { y: y + (l.length * high + under(l[l.length - 1])) * size, w: l.length > 1 ? Math.max.apply(null, l.map((v) => this.width(v, size, o))) : one * size, size: size };
    if (b.dry) return end;                                       // only how large it gets
    // the eye puts the left edge of large letters where their stem is
    l.forEach((v, i) => this.large(v, x - size * 0.045, base(y + i * size * high, size, high), size, c));
    const last = this.width(l[l.length - 1], size, o);
    if (b.unit) this.text(b.unit, x + last + size * 0.03, base(y + (l.length - 1) * size * high, size, high), size * um, b.uc || this.c.mute, { w: 800, sp: -0.02 });
    return end;
};
/** The sentence under the big value: one line, or two; returns where it ends. */
Page.prototype.says = function (t, x, y, w, o) {
    o = o || {};
    const size = o.size || 36, q = { w: o.w || 600, sp: -0.01 }, l = this.lines(t, size, w, q);
    return this.block(l, x, y, size, 1.22, o.c || this.c.ink, q);
};
/**
 * Up to three smaller values at the bottom left. list: [{key, value, unit, text (what it is), c, run}]. With run it is pressed.
 * Returns the top of the row; measure: only that.
 */
Page.prototype.values = function (list, x, w, measure) {
    const c = this.c, oV = { w: 900, sp: -0.045 }, oU = { w: 800, sp: -0.01 }, oT = { w: 600, sp: -0.005 }, bottom = this.h - 34;
    if (!list.length) return bottom;
    let size = 72, gap = 70;
    const wide = (q, s) => this.width(q.value, s, oV) + (q.unit ? s * 0.11 + this.width(q.unit, s * 0.44, oU) : 0), cols = (s) => list.map((q) => Math.max(wide(q, s), this.width(q.text, 28, oT))), sum = (l) => l.reduce((a, b) => a + b, 0);
    let l = cols(size);
    while (sum(l) + gap * (list.length - 1) > w && (gap > 40 || size > 52)) { if (gap > 40) gap -= 6; else { size -= 4; l = cols(size); } }
    const top = bottom - 34 - 8 - size * 0.84;
    if (measure) return top;
    list.forEach((q, i) => {
        const y = base(top, size, 0.84), v = this.text(q.value, x, y, size, q.c || c.ink, oV);
        if (q.unit) this.text(q.unit, x + v + size * 0.11, y, size * 0.44, q.c || c.ink, oU);
        this.text(q.text, x, bottom - 7, 28, c.mute, oT);
        if (q.run) { this.ring(q.key, x - 16, top - 10, l[i] + 32, bottom - top + 18, 24); this.press(x - 16, top - 10, l[i] + 32, bottom - top + 18, q.key, q.run, 24); }
        x += l[i] + gap;
    });
    return top;
};
/** Two to four choices in one round bar, the chosen one filled. list: [{key, text, on, run}]; returns the width. o: {id, high (80), w (at least)} */
Page.prototype.choice = function (x, y, list, o, measure) {
    o = o || {};
    const c = this.c, high = o.high || 80, t = { w: 800, sp: -0.01 }, size = 28, ws = list.map((q) => Math.max(high, (q.icon ? 34 : 0) + this.width(q.text || '', size, t) + 56)), all = ws.reduce((a, b) => a + b, 0), more = Math.max(0, (o.w || 0) - all) / list.length, k = o.most && all > o.most ? o.most / all : 1;
    if (measure) return (all + more * list.length) * k;
    const cell = ws.map((q) => (q + more) * k);
    this.cv.roundRect(x, y, cell.reduce((a, b) => a + b, 0), high, high / 2, o.flat ? c.line : c.night ? c.soft : [255, 255, 255, 215]);
    let at = x;
    list.forEach((q, i) => { if (q.on) { const l = this.m.to('ch-x' + o.id, at, 300, this.slide), w = this.m.to('ch-w' + o.id, cell[i], 300, this.slide); this.cv.roundRect(l + 5, y + 5, w - 10, high - 10, high / 2 - 5, c.pill); } at += cell[i]; });
    at = x;
    list.forEach((q, i) => {
        const ink = q.on ? c.onPill : c.ink, mid = at + cell[i] / 2;
        if (q.icon) this.icon(q.icon, q.text ? at + 24 * k : mid - 17, y + high / 2 - 17, 34, ink);
        if (q.text) this.text(q.text, mid + (q.icon ? 18 : 0), y + high / 2 + 10, size, ink, { w: 800, sp: -0.01, align: 'center', most: cell[i] - 24 });
        this.ring(q.key, at + 3, y + 3, cell[i] - 6, high - 6, high / 2 - 3);
        this.press(at, y, cell[i], high, q.key, q.run, high / 2);
        at += cell[i];
    });
    return at - x;
};
/** Colours as round spots. list: [{key, c, on, run, text}]; returns the width. */
Page.prototype.spots = function (x, y, list, side, gap) {
    side = side || 80; gap = gap === undefined ? 14 : gap;
    list.forEach((q, i) => {
        const cx = x + side / 2 + i * (side + gap), cy = y + side / 2;
        this.cv.circle(cx, cy, side / 2 - 6.5, this.c.line); this.cv.circle(cx, cy, side / 2 - 8, q.c);
        if (q.on) { const l = []; for (let a = 0; a <= 48; a++) l.push([cx + (side / 2 - 2.5) * Math.cos(a * Math.PI / 24), cy + (side / 2 - 2.5) * Math.sin(a * Math.PI / 24)]); this.cv.polyline(l, 5, this.c.ink); }
        this.ring(q.key, cx - side / 2, cy - side / 2, side, side, side / 2);
        this.press(cx - side / 2, cy - side / 2, side, side, q.key, q.run, side / 2);
    });
    return list.length * (side + gap) - gap;
};
/**
 * What was really recorded, as plain lines. o: {runs: [[[fx, fy], ...]] (0 to 1, up is 1), c, levels: [{at, text, c}] (lines
 * across, with what they stand for at the right), foot: [[at, text]], fill, thick}
 */
Page.prototype.graph = function (x, y, w, h, o) {
    const c = this.c, cv = this.cv, px = (q) => [x + q[0] * w, y + (1 - q[1]) * h];
    (o.levels || []).forEach((q) => { const ly = y + (1 - q.at) * h; cv.fillRect(x, ly - 1, w, 2, q.c ? [q.c[0], q.c[1], q.c[2], 150] : c.line); if (q.text) this.text(q.text, x + w + 14, ly + 9, 26, q.c || c.mute, { w: 600 }); });
    (o.foot || []).forEach((q) => this.text(q[1], x + q[0] * w, y + h + 38, 26, c.mute, { align: q[0] < 0.05 ? undefined : q[0] > 0.95 ? 'right' : 'center' }));
    o.runs.forEach((r) => { const l = r.map(px); if (l.length > 1) cv.polyline(l, o.thick || 7, o.c || c.ink); else if (l.length) cv.circle(l[0][0], l[0][1], (o.thick || 7) / 2, o.c || c.ink); });
    const last = o.runs.length ? o.runs[o.runs.length - 1] : null;
    if (last && last.length && !o.plain) { const q = px(last[last.length - 1]); cv.circle(q[0], q[1], 11, o.c || c.ink); cv.circle(q[0], q[1], 5, c.solid); }
};

/** The fonts' folder in the words of the kit, which looks for them beside its own. */
Page.fonts = (kitFonts) => path.relative(kitFonts, path.join(__dirname, 'fonts')).split(path.sep).join('/') + '/';
Page.base = base; Page.under = under; Page.SPACE = SPACE;
module.exports = { Page };
