// SPDX-License-Identifier: MIT
// Copyright (c) 2027 Danijel Markov (Paget96).
'use strict';
/**
 * Rooms and the things that stand in them: the turntable, the floor with its coloured panel, shelves, the gallery. All of it
 * is ready pictures; only the colour of a panel is made here, by adding its red, green and blue light to the room.
 *
 * A thing is {id} from things(); one of the app's own, {id, day, night}: two PNG files, cut out and standing on their lower
 * edge, 520 on the longer side (night may be left out); or, for an app without one, its icon: {id, bytes}, or its letters:
 * {id, name, colour}.
 */
const fs = require('fs');
const path = require('path');
const Col = require('./colours');
const Tile = require('./tile');
const { EASE } = require('./motion');
const PARTS = require('./parts.json');
const W = 1920, H = 636;
const TABLE = { x: 1215, y: 508, rx: 470, ry: 78 };
const PLACES = { room: 3, light: [2, 3], big: [9, 3], shot: 3, small: 24, soft: 1, word: 0 };
const SMALL = 180, ONLY_BIG = ['cloth', 'plug', 'park', 'turn', 'lens'];            // never on a shelf

const at = (...p) => path.join(__dirname, ...p);
const blank = (w, h) => ({ w: w, h: h, data: new Uint8Array(w * h * 4) });

/** The picture in another size, every new pixel the mean of what it covers; premultiplied in and out. */
function smaller(im, w, h) {
    const out = blank(w, h), kx = im.w / w, ky = im.h / h;
    for (let y = 0; y < h; y++) {
        const y0 = Math.floor(y * ky), y1 = Math.max(y0 + 1, Math.min(im.h, Math.round((y + 1) * ky)));
        for (let x = 0; x < w; x++) {
            const x0 = Math.floor(x * kx), x1 = Math.max(x0 + 1, Math.min(im.w, Math.round((x + 1) * kx)));
            let r = 0, g = 0, b = 0, a = 0;
            for (let v = y0; v < y1; v++) for (let u = x0, i = (v * im.w + x0) * 4; u < x1; u++, i += 4) { r += im.data[i]; g += im.data[i + 1]; b += im.data[i + 2]; a += im.data[i + 3]; }
            const n = (y1 - y0) * (x1 - x0), o = (y * w + x) * 4;
            out.data[o] = r / n; out.data[o + 1] = g / n; out.data[o + 2] = b / n; out.data[o + 3] = a / n;
        }
    }
    return out;
}
function greyed(im) { const d = im.data; for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; return im; }
/** A thing as three pictures: itself, what the floor gives back of it, and its flat shape in the colour of the far end of the room. */
function thing(im, grey, far) {
    require('./png').premultiplied(im);
    if (grey) greyed(im);
    const k = Math.min(1, SMALL / Math.max(im.w, im.h)), flat = smaller(im, Math.max(1, Math.round(im.w * k)), Math.max(1, Math.round(im.h * k)));
    const half = smaller(im, im.w >> 1, im.h >> 1), rh = Math.max(1, Math.round(half.h * 0.4)), back = blank(half.w, rh);
    for (let y = 0; y < rh; y++) {
        const a = 0.18 * (1 - y / rh), from = (half.h - 1 - y) * half.w * 4;
        for (let i = 0; i < half.w * 4; i++) back.data[y * half.w * 4 + i] = half.data[from + i] * a;
    }
    for (let i = 0, d = flat.data; i < d.length; i += 4) { const a = d[i + 3] / 255; d[i] = far[0] * a; d[i + 1] = far[1] * a; d[i + 2] = far[2] * a; }
    return [im, back, flat];
}
/** Red, green and blue of a light, each alone and with no cover of its own, so that it only adds. Soft as it is, half its size does. */
function split(im, tight) {
    if (tight) im = smaller(im, im.w >> 1, im.h >> 1);
    return [0, 1, 2].map((c) => { const o = blank(im.w, im.h); for (let i = c; i < im.data.length; i += 4) o.data[i] = im.data[i]; return o; });
}
/**
 * A strip of the room as wide as `w` that goes on where it ends, left (-1) or right (1): what comes after the edge is what is at
 * the other end, and close to the edge it turns into the mirror of this one, so that no line shows. own: only the mirror, for a
 * room with something standing at its other end.
 */
function beside(im, w, side, own) {
    const o = blank(w, im.h), soft = Math.min(90, w);
    for (let y = 0; y < im.h; y++) for (let x = 0; x < w; x++) {
        const from = side < 0 ? w - 1 - x : x, a = (y * im.w + (side < 0 ? from : im.w - 1 - from)) * 4, b = (y * im.w + (side < 0 ? im.w - 1 - from : from)) * 4;
        const k = own ? 0 : Math.min(1, from / soft), m = k * k * (3 - 2 * k), i = (y * w + x) * 4;
        for (let c = 0; c < 4; c++) o.data[i + c] = im.data[a + c] * (1 - m) + im.data[b + c] * m;
    }
    return o;
}
/** The first line of these pictures side by side, half as wide: what goes on over a room, its curtains and its panel. */
function line(list) {
    const row = [];
    list.forEach((im) => { for (let x = 0; x < im.w * 4; x++) row.push(im.data[x]); });
    const n = row.length >> 2, o = blank(Math.ceil(n / 2), 1);
    for (let x = 0; x < o.w; x++) { const b = Math.min(n - 1, x * 2 + 1); for (let c = 0; c < 4; c++) o.data[x * 4 + c] = (row[x * 8 + c] + row[b * 4 + c]) / 2; }
    return o;
}
/** A picture with round corners, r of its own pixels. */
function rounded(im, r) {
    const d = im.data;
    for (let y = 0; y < r; y++) for (let x = 0; x < r; x++) {
        const a = Math.max(0, Math.min(1, r + 0.5 - Math.sqrt((r - x - 0.5) * (r - x - 0.5) + (r - y - 0.5) * (r - y - 0.5))));
        if (a < 1) [[x, y], [im.w - 1 - x, y], [x, im.h - 1 - y], [im.w - 1 - x, im.h - 1 - y]].forEach((q) => { const i = (q[1] * im.w + q[0]) * 4; for (let k = 0; k < 4; k++) d[i + k] *= a; });
    }
    return im;
}
/** A soft round dark spot, for under things. */
function spot() {
    const o = blank(128, 64);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 128; x++) {
        const dx = (x - 63.5) / 64, dy = (y - 31.5) / 32, a = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy)), i = (y * 128 + x) * 4;
        o.data[i] = 6 * a; o.data[i + 1] = 8 * a; o.data[i + 2] = 20 * a; o.data[i + 3] = 255 * a;
    }
    return o;
}

/** o: {pics: Pictures, m: Motion} */
function Stage(o) { this.pics = o.pics; this.m = o.m; this.now = null; this.was = null; this.t0 = -1e9; }
Stage.prototype.begin = function (p) { this.p = p; this.t = p.c.night ? 'n' : 'd'; };
/** One of our own things by name, null when there is none of that name. */
Stage.things = (id) => (PARTS.objects[id] ? { id: id } : null);

/* ---- rooms ---- */
Stage.prototype._ready = function (key) {
    // what lies round the 1920 is drawn where the app holds pictures for it: places {room: [n, 4], light: [n, 6]}
    const n = this.pics.parts('room'), s = this.p.sides.map((w) => (w > 0.5 ? Math.ceil(w) : 0)), wide = n > 2 && !!(s[0] || s[1]), over = n > 3 && this.p.above > 0.5, more = wide || over;
    const a = this.pics.get('room', key + (more ? s : ''), at('rooms', key + '.png'), more ? (im) => {
        require('./png').premultiplied(im);
        const l = beside(im, s[0] || 1, -1, key[0] === 't'), r = beside(im, s[1] || 1, 1);
        return [im, l, r].concat(n > 3 ? [line([l, im, r])] : []);
    } : undefined);
    const b = PARTS.rooms[key] ? this.pics.get('light', key, at('rooms', key + '_light.png'), (im) => { const q = split(im, this.pics.tight); return this.pics.parts('light') > 3 ? q.concat(q.map((v) => line([v]))) : q; }) : true;
    return a && b ? { key: key, a: more ? a[0] : a, more: more ? a.slice(1) : null, b: b } : null;
};
Stage.prototype._room = function (r, a) {
    const p = this.p, box = PARTS.rooms[r.key], night = r.key[1] === 'n', c = night ? Col.lift(this.colour) : this.colour, up = p.above > 0.5 ? p.above : 0, q = r.more;
    p.only(a, () => {
        // a screen that is wider than the room gets more of its wall and floor on both sides, and of its curtains over it
        if (q && q[2] && up) this.pics.draw(p.cv, q[2], -q[0].w, -up, W + q[0].w + q[1].w, up + 1);
        this.pics.draw(p.cv, r.a, 0, 0, W, p.h);
        if (!q) return;
        this.pics.draw(p.cv, q[0], -q[0].w, 0, q[0].w, p.h); this.pics.draw(p.cv, q[1], W, 0, q[1].w, p.h);
    });
    if (box) for (let i = 0; i < 3; i++) p.only(a * c[i] / 255 * (night ? 0.82 : 1), () => { this.pics.draw(p.cv, r.b[i], box[0], box[1] * p.h / H, box[2], box[3] * p.h / H); if (r.b[i + 3] && up && !box[1]) this.pics.draw(p.cv, r.b[i + 3], box[0], -up, box[2], up); });
};
/** The room of this page: t turntable, e floor with a panel, g gallery, s shelves, p plinths; and the colour of its panel. */
Stage.prototype.room = function (id, colour) {
    const key = id + this.t, m = this.m;
    this.colour = m.colour('panel', colour || Col.ACCENT, 700);
    if (!this.now || this.now.key !== key) {
        const r = this._ready(key);
        if (r) { this.was = this.now; this.now = r; this.t0 = m.now; } else if (!this.pics.busy) m.busy = true;      // no free place yet: the next frame has one
    }
    this.p.cv.clear(this.p.c.back);
    if (!this.now) return;
    const e = this.was ? m.since(this.t0, 550, EASE.css) : 1;
    if (e >= 1) this.was = null;
    [this.was, this.now].forEach((r) => { if (r && !this._ready(r.key) && r === this.was) this.was = null; });
    if (this.was) this._room(this.was, 1);
    this._room(this.now, e);
};

/** By day, from where to where the round panel stands behind the head row, and whether it needs light letters; else null. */
Stage.prototype.dark = function () {
    const c = this.colour;
    return this.now && this.now.key === 'td' && c ? [792, 1510, 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] < 135] : null;
};

/* ---- things ---- */
/** How large a file's picture is, from its first bytes; [520, 520] when it cannot be read. */
const SIZES = {};
function measure(file) {
    if (SIZES[file]) return SIZES[file];
    const b = Buffer.alloc(24);
    try { const f = fs.openSync(file, 'r'); try { fs.readSync(f, b, 0, 24, 0); } finally { fs.closeSync(f); } } catch (e) { /* not there: it is not drawn either */ }
    return (SIZES[file] = b.readUInt32BE(16) && b.readUInt32BE(20) ? [b.readUInt32BE(16), b.readUInt32BE(20)] : [520, 520]);
}
const own = (o, end) => (end[0] === 'n' && o.night) || o.day;
const source = (o, end) => o.bytes || (o.day ? own(o, end) : (o.name ? () => Tile.letters(o.name, o.colour) : at('objects', o.id + '_' + end + '.png')));
Stage.prototype.size = function (o, h, w) {
    if (!o.bytes && !o.name && !o.day && !PARTS.objects[o.id]) throw new Error('the look has no thing called ' + o.id + ', it has: ' + Object.keys(PARTS.objects).join(', '));
    const flat = o.bytes || o.name, d = flat ? [520, 520] : o.day ? measure(own(o, this.t)) : PARTS.objects[o.id][this.t], k = Math.min(h / d[1], (w || 520) / d[0], flat ? 0.52 : 1);
    return [d[0] * k, d[1] * k];
};
Stage.prototype._big = function (o, grey) {
    return this.pics.get('big', o.id + this.t + (grey ? '|g' : ''), source(o, this.t), (im) => thing(o.bytes ? Tile.backed(im) : im, grey, this.p.c.far));
};
Stage.prototype._small = function (o, grey) {
    const big = ONLY_BIG.indexOf(o.id) >= 0;
    return this.pics.get('small', o.id + this.t + (grey ? '|g' : ''), source(o, this.t + (big ? '' : '_s')), (im) => {
        if (o.bytes) im = Tile.backed(im);
        require('./png').premultiplied(im);
        if (grey) greyed(im);
        const k = SMALL / Math.max(im.w, im.h);
        return k < 1 ? smaller(im, Math.round(im.w * k), Math.round(im.h * k)) : im;
    });
};
Stage.prototype.shadow = function (x, y, w, h, a) {
    const s = this.pics.get('soft', 'spot', SPOT, spot);
    if (s) this.p.only(a * (this.p.c.night ? 0.85 : 0.5), () => this.pics.draw(this.p.cv, s, x - w / 2, y - h / 2, w, h));
};
/**
 * A thing with its foot at x, y, at most h high. o.w: at most so wide (520); near: 1 in front, less is further away; grey;
 * part: only so much of it from the floor up, the rest pale; still: no floor under it; since: when it came.
 */
Stage.prototype.put = function (what, x, y, h, o) {
    o = o || {};
    const p = this.p, d = this.size(what, h, o.w), k = o.k === undefined ? 1 : o.k, near = o.near === undefined ? 1 : o.near;
    const go = o.since === undefined ? 1 : this.m.since(o.since, 700, EASE.pop), s = k * (0.7 + 0.3 * go), w = d[0] * s, t = d[1] * s;
    const big = this._big(what, o.grey), far = Math.max(w, t) * p.k < SMALL * 1.15, im = far || !big ? this._small(what, o.grey) || (big && big[0]) : big[0];
    if (!im) return null;
    if (this.t0 && im.at !== undefined && o.since === undefined && im.at > this.m.now - 250 && !this.m.still) { const q = this.m.since(im.at, 250); p.faded(q, () => this._put(what, im, big, x, y, w, t, s, near, o)); return [x - w / 2, y - t, w, t]; }
    p.faded(Math.min(1, go * 1.6), () => this._put(what, im, big, x, y, w, t, s, near, o));
    return [x - w / 2, y - t, w, t];
};
Stage.prototype._put = function (what, im, big, x, y, w, h, s, near, o) {
    const p = this.p, cv = p.cv, l = x - w / 2, top = y - h;
    this.shadow(x, y + 3 * s, w * 1.12, 58 * s, 1);
    if (!o.still && big) this.pics.draw(cv, big[1], l, y - 4 * s, w, h * 0.4);
    if (o.part !== undefined) {
        const cut = h * Math.max(0, Math.min(1, o.part)), g = this._small(what, true);
        if (g) p.only(0.3, () => this.pics.draw(cv, g, l, top, w, h));
        if (cut > 0.5) { cv.clip(l - 2, y - cut, w + 4, cut); this.pics.draw(cv, im, l, top, w, h); cv.noclip(); }
        return;
    }
    if (near < 1 && big) { this.pics.draw(cv, big[2], l, top, w, h); p.only(near, () => this.pics.draw(cv, im, l, top, w, h)); } else this.pics.draw(cv, im, l, top, w, h);
};
/** The ring on the floor round a thing that is on its way: part 0 to 1, null while nobody knows. */
Stage.prototype.round = function (x, y, part) {
    const p = this.p, arc = (to, c) => {
        const l = [], n = Math.max(2, Math.ceil(96 * to));
        for (let i = 0; i <= n; i++) { const a = Math.PI + i / n * to * 2 * Math.PI; l.push([x + 300 * Math.cos(a), y + 42 * Math.sin(a)]); }
        p.cv.polyline(l, 14, c);
    };
    arc(1, p.c.night ? [54, 64, 82] : [206, 211, 219]);
    if (part > 0) arc(this.m.to('round', Math.min(1, part), 300), p.c.pill);
};
/**
 * The turntable: things round it, the one at angle `ang` (in steps) in front. Gives their places, the nearest first:
 * [{i, x, y, w, h, near}]
 */
Stage.prototype.table = function (list, ang, since) {
    const n = list.length, step = 2 * Math.PI / Math.max(1, n), all = list.map((o, i) => {
        const t = (i - ang) * step, c = Math.cos(t), z = (c + 1) / 2;
        return { i: i, o: o, z: z, k: 0.30 + 0.70 * Math.pow(z, 2.6), x: TABLE.x + TABLE.rx * Math.sin(t), y: TABLE.y + TABLE.ry * c };
    }).sort((a, b) => b.z - a.z);
    all.forEach((q) => { this._big(q.o); });                       // read in this order, drawn in the other
    all.slice().reverse().forEach((q) => {
        const near = q.z > 0.97 ? 1 : this.p.c.night ? 0.35 + 0.65 * q.z : 0.65 + 0.35 * q.z;
        q.box = this.put(q.o, q.x, q.y, 388, { w: q.o.id === 'exhaust' ? 440 : 400, k: q.k, near: near, since: since === undefined ? undefined : since + q.i * 40 }) || [q.x - 1, q.y - 1, 2, 2];
    });
    return all.map((q) => ({ i: q.i, x: q.box[0], y: q.box[1], w: q.box[2], h: q.box[3], near: q.z }));
};
/**
 * Two boards of things. list: [{key, o, name, tag, bad, off, c, run}], in order down the columns' rows given by col and row;
 * x0: how far it is moved. Only what is on the screen is drawn; everything can be reached by the controller.
 */
Stage.prototype.shelf = function (list, x0) {
    const p = this.p, c = p.c;
    list.forEach((a) => {
        const x = 66 + a.col * 196 - x0, y = (a.row ? 372 : 113) * p.h / H, on = p.on(a.key), mid = x + 95;
        if (x > -200 && x < W) {
            const f = this.m.to('on-' + a.key, on ? 1 : 0, 450, EASE.pop), d = this.size(a.o, a.tag ? 112 : 150, a.tag ? 150 : 158), k = 1 + (a.tag ? 0.08 : 0.18) * f, w = d[0] * k, h = d[1] * k, im = this._small(a.o, a.off);
            if (f > 0.02) { const g = Col.over(c.night ? Col.lift(a.c) : a.c, 0.035 * f); for (let r = 125; r > 12; r -= 9) p.cv.circle(mid, y + 91, r, g); }
            this.shadow(mid, y + 181, 170, 24, a.off ? 0.45 : 0.85);
            if (im) p.only(a.off ? 0.42 : 1, () => this.pics.draw(p.cv, im, mid - w / 2, y + 183 - h, w, h));
            const o = { w: 800, sp: -0.02, align: 'center' }, one = p.width(a.name, 25, o) <= 196 - 6;
            if (on) { p.cv.roundRect(x - 1, y + 186, 192, one ? 50 : 62, 12, c.pill); }
            const ink = on ? c.onPill : c.ink;
            if (one) p.text(a.name, mid, y + 220, 25, ink, o); else p.lines(a.name, 24, 188, o, 2).forEach((t, i) => p.text(t, mid, y + 211 + i * 26, 24, ink, o));
            if (a.tag) { const tw = p.width(a.tag, 24, { w: 800 }) + 32; p.lie(mid - tw / 2, y - 12, tw, 40, 18); p.cv.roundRect(mid - tw / 2, y - 12, tw, 40, 18, c.solid); p.text(a.tag, mid, y + 16.5, 24, a.bad ? c.bad : c.ink, { w: 800, align: 'center' }); }
        }
        p.press(x, y, 190, 236, a.key, a.run, 12);
    });
};
/** A picture that is there as pixels (im: {w, h, data}, nothing see-through), standing on the floor: an album's cover. False while it is made ready. */
Stage.prototype.cover = function (name, im, x, y, w, h) {
    const p = this.p, q = this.pics.get('shot', name, () => ({ w: im.w, h: im.h, data: new Uint8Array(im.data) }), (c) => rounded(c, Math.round(Math.min(c.w, c.h) * 0.07)));
    this.shadow(x + w / 2, y + h + 6, w * 1.2, 62, 1);
    if (q) p.only(this.m.since(q.at, 260), () => this.pics.draw(p.cv, q, x, y, w, h));
    return !!q;
};
/** A picture of an app, lying on the room. file: its path, null while it comes, false when it cannot be had; why: said then. */
Stage.prototype.shot = function (name, file, x, y, w, h, why) {
    const p = this.p, r = h * 0.05, im = file ? this.pics.get('shot', name, file, (q) => rounded(require('./png').premultiplied(q), Math.round(q.h * 0.05))) : null, a = im ? this.m.since(im.at, 260) : 0;
    p.lie(x, y, w, h, r, 2);
    if (a < 1) {
        p.cv.roundRect(x, y, w, h, r, p.c.solid);
        if (!im && (file === false || this.pics.bad[name])) { p.icon('cloud', x + w / 2 - 28, y + h / 2 - 62, 56, p.c.mute); p.text(why, x + w / 2, y + h / 2 + 34, 28, p.c.mute, { w: 800, align: 'center' }); }
    }
    if (im) p.only(a, () => this.pics.draw(p.cv, im, x, y, w, h));
};
const SPOT = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

module.exports = { Stage, TABLE, PLACES };
