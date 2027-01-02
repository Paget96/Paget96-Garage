// SPDX-License-Identifier: MIT
// Copyright (c) 2027 Danijel Markov (Paget96).
'use strict';
/**
 * A canvas of the kit, drawn on in the units of the look: k of its pixels for one unit, from x, y on. For the kit of
 * idrive7-apps, whose way without the car's renderer leaves out all that is drawn under its own xf().
 */
function Units(cv, k, x, y) { this.cv = cv; this.q = k; this.ox = x; this.oy = y; this.targets = cv.targets; }
const U = Units.prototype;
U._ = function (p) { return [p[0] * this.q + this.ox, p[1] * this.q + this.oy]; };
// what begins with x, y and a width and height, then so many lengths; the rest goes on as it is
const box = (name, lengths) => { U[name] = function (x, y, w, h) {
    const a = [x * this.q + this.ox, y * this.q + this.oy, w * this.q, h * this.q];
    for (let i = 4; i < arguments.length; i++) a.push(i < 4 + lengths && arguments[i] !== undefined ? arguments[i] * this.q : arguments[i]);
    this.cv[name].apply(this.cv, a);
    return this;
}; };
box('fillRect', 0); box('gradientRect', 0); box('clip', 0);
box('roundRect', 1); box('card', 1); box('rampRect', 1); box('strokeRoundRect', 2);
['clear', 'alpha', 'noclip'].forEach((name) => { U[name] = function (v) { this.cv[name](v); return this; }; });
['polyline', 'stroke'].forEach((name) => { U[name] = function (l, w, c) { this.cv[name](l.map(this._, this), w * this.q, c); return this; }; });
U.fill = function (l, c, strip) { this.cv.fill(l.map(this._, this), c, strip); return this; };
U.quad = function (l, c) { this.cv.quad(l.map(this._, this), c); return this; };
U.fillUnder = function (l, y, c) { this.cv.fillUnder(l.map(this._, this), y * this.q + this.oy, c); return this; };
U.line = function (xa, ya, xb, yb, w, c) { const a = this._([xa, ya]), b = this._([xb, yb]); this.cv.line(a[0], a[1], b[0], b[1], w * this.q, c); return this; };
U.circle = function (x, y, r, c) { this.cv.circle(x * this.q + this.ox, y * this.q + this.oy, r * this.q, c); return this; };
U.arc = function (x, y, r0, r1, a0, a1, c, o) { this.cv.arc(x * this.q + this.ox, y * this.q + this.oy, r0 * this.q, r1 * this.q, a0, a1, c, o); return this; };
U.picture = function (p, x, y, w, h, r) { this.cv.picture(p, x * this.q + this.ox, y * this.q + this.oy, w * this.q, h * this.q, (r || 0) * this.q); return this; };
U.more = function (o) { return o && o.spacing ? Object.assign({}, o, { spacing: o.spacing * this.q }) : o; };
U.text = function (t, x, y, size, c, o) { return this.cv.text(t, x * this.q + this.ox, y * this.q + this.oy, size * this.q, c, this.more(o)) / this.q; };
U.textWidth = function (t, size, o) { return this.cv.textWidth(t, size * this.q, this.more(o)) / this.q; };

module.exports = { Units };
