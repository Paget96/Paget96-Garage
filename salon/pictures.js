// SPDX-License-Identifier: MIT
// Copyright (c) 2027 Danijel Markov (Paget96).
'use strict';
/**
 * The pictures of the look: which are in the renderer now. The renderer gives an app 64 pictures, so each kind of picture has
 * a fixed number of places here and a new one takes the place of the one seen longest ago.
 *
 *   get(kind, name, file, make)   {id, w, h} when it is there; null while it is read, and repaint() when it has come.
 *   file: a path, the bytes of a PNG, or a function that gives the pixels.
 *   A kind of [how many, parts] has several pictures in one file: make() gives a list, and so does get().
 *   draw(cv, im, x, y, w, h)      one of them on the screen.
 *
 * Two kits, two ways to a picture. That of Paget96 Garage has record.setImage() and takes 2048 a side. That of idrive7-apps
 * (upstream) has record.makePicture(), 1024 a side and 24 MB in all: there a wide one is cut in pieces, and `tight` is true.
 */
const fs = require('fs');
const Png = require('./png');
const SIDE = 1024, LAP = 2;

/** o: {record (the kit's record.js), from: first id, places: {kind: how many or [how many, parts]}, repaint, sync (tests: read at once)} */
function Pictures(o) {
    this.o = o; this.tight = typeof o.record.makePicture === 'function'; this.frame = 0; this.now = 0; this.busy = false; this.line = [];
    this.kinds = {}; this.many = {};
    let id = o.from;
    Object.keys(o.places).forEach((k) => {
        const n = [].concat(o.places[k]), parts = n[1] || 1;
        this.many[k] = parts;
        this.kinds[k] = [];
        for (let i = 0; i < n[0]; i++) { this.kinds[k].push({ id: id, name: null, seen: -1, im: null }); id += parts; }
    });
    this.bad = {};
}
Pictures.prototype.begin = function (now) { this.frame++; this.now = now; };
Pictures.prototype.parts = function (kind) { return this.many[kind] || 1; };
Pictures.prototype.find = function (kind, name) { return this.kinds[kind].find((p) => p.name === name) || null; };
/** make(im): the pixels as they go to the renderer, from the decoded file. */
Pictures.prototype.get = function (kind, name, file, make) {
    let p = this.find(kind, name);
    if (p) { p.seen = this.frame; return p.im; }
    if (this.bad[name]) return null;
    const all = this.kinds[kind];
    if (!all.length) return null;
    p = all.reduce((a, b) => (b.seen < a.seen ? b : a));
    if (p.seen >= this.frame) return null;                   // all of them are on the screen now
    p.name = name; p.seen = this.frame; p.im = null;
    const put = (im) => {
        if (p.name !== name) return;
        if (!im) { this.bad[name] = true; p.name = null; p.seen = -1; return; }
        const made = make ? make(im) : Png.premultiplied(im), l = [].concat(made).map((q, i) => {
            const out = { w: q.w, h: q.h, ox: q.ox || 0, oy: q.oy || 0, at: this.now };
            if (this.tight) out.parts = this.cut(q); else { out.id = p.id + i; this.o.record.setImage(out.id, q.w, q.h, q.data); }
            return out;
        });
        this.free(p);
        p.im = Array.isArray(made) ? l : l[0]; p.held = l;
    };
    if (this.o.sync) { put(typeof file === 'function' ? file() : Png.decode(typeof file === 'string' ? fs.readFileSync(file) : file, 2048)); return p.im; }
    this.line.push({ p: p, name: name, file: file, put: put });
    this.next();
    return null;
};
/** A picture as pieces the other kit can hold; they lie over each other a little, so that no line shows between them. */
Pictures.prototype.cut = function (q) {
    const out = [], n = Math.ceil(q.w / (SIDE - LAP)), src = Buffer.from(q.data.buffer, q.data.byteOffset, q.w * q.h * 4);
    for (let i = 0; i < n; i++) {
        const x = Math.floor(q.w * i / n), w = Math.min(q.w - x, Math.ceil(q.w / n) + (n > 1 ? LAP : 0)), d = n > 1 ? Buffer.allocUnsafe(w * q.h * 4) : src;
        if (n > 1) for (let y = 0; y < q.h; y++) src.copy(d, y * w * 4, (y * q.w + x) * 4, (y * q.w + x + w) * 4);
        out.push({ x: x, w: w, pic: this.o.record.makePicture(w, q.h, () => d) });
    }
    return out;
};
/** The other kit's pictures of a place that gets a new one. */
Pictures.prototype.free = function (p) {
    if (this.tight) (p.held || []).forEach((q) => q.parts.forEach((r) => this.o.record.dropPicture(r.pic)));
    p.held = null;
};
Pictures.prototype.draw = function (cv, im, x, y, w, h) {
    if (!im.parts) { cv.image(im.id, x, y, w, h); return; }
    const k = w / im.w;
    im.parts.forEach((r) => cv.picture(r.pic, x + r.x * k, y, r.w * k, h));
};
/** One file at a time, so that what moves keeps moving; what left the screen before its turn is not read at all. */
Pictures.prototype.next = function () {
    if (this.busy) return;
    const j = this.line.shift();
    if (!j) return;
    if (j.p.name !== j.name || j.p.seen < this.frame - 2) { if (j.p.name === j.name) { j.p.name = null; j.p.seen = -1; } this.next(); return; }
    this.busy = true;
    const end = (im) => { try { j.put(im); } catch (e) { this.bad[j.name] = true; if (this.o.failed) this.o.failed(j.name, e); } this.busy = false; this.o.repaint(); this.next(); };
    if (typeof j.file === 'function') setImmediate(() => { let im = null; try { im = j.file(); } catch (e) { /* not drawn */ } end(im); });
    else if (typeof j.file !== 'string') Png.later(j.file, 2048).then(end);
    else fs.readFile(j.file, (e, b) => { if (e) end(null); else Png.later(b, 2048).then(end); });
};
Pictures.prototype.forget = function (name) { delete this.bad[name]; Object.keys(this.kinds).forEach((k) => this.kinds[k].forEach((p) => { if (p.name === name) { p.name = null; p.seen = -1; p.im = null; } })); };
/** Bytes in the renderer, for the test page. */
Pictures.prototype.bytes = function () { let n = 0; Object.keys(this.kinds).forEach((k) => this.kinds[k].forEach((p) => { [].concat(p.im || []).forEach((q) => { n += q.w * q.h * 4; }); })); return n; };

module.exports = { Pictures };
