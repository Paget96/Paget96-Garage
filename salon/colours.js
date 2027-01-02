// SPDX-License-Identifier: MIT
// Copyright (c) 2027 Danijel Markov (Paget96).
'use strict';
/** The colours of the look, by day and by night. Every colour is [r, g, b] or [r, g, b, a]. */
const DAY = {
    night: false, ink: [11, 15, 23], mute: [78, 83, 91], faint: [150, 155, 163], line: [11, 15, 23, 41], solid: [255, 255, 255], soft: [255, 255, 255, 190], pill: [11, 15, 23], onPill: [255, 255, 255],
    shade: [20, 26, 60], ok: [10, 127, 79], warn: [154, 91, 0], bad: [194, 24, 43], paper: [255, 255, 255], far: [236, 239, 244], back: [223, 226, 230],
};
const NIGHT = {
    night: true, ink: [223, 229, 238], mute: [152, 164, 182], faint: [92, 101, 116], line: [200, 215, 240, 43], solid: [21, 28, 40], soft: [24, 32, 46, 209], pill: [174, 187, 208], onPill: [10, 15, 24],
    shade: [0, 0, 0], ok: [79, 192, 141], warn: [224, 166, 74], bad: [240, 112, 124], paper: [170, 180, 196], far: [0, 0, 0], back: [12, 18, 27],
};
const ACCENT = [31, 59, 255];

/** '#1F3BFF' as [31, 59, 255]; anything else is the accent. */
function hex(s) {
    const m = /^#([0-9a-f]{6})$/i.exec(s || ''), n = m ? parseInt(m[1], 16) : 0;
    return m ? [n >> 16, n >> 8 & 255, n & 255] : ACCENT.slice();
}
/** A colour as a light in the dark: its own hue, never darker than what can be seen. */
function lift(c) {
    const m = Math.max(1, c[0], c[1], c[2]);
    return [0, 1, 2].map((i) => Math.round(255 * Math.min(1, c[i] / m * 0.86 + 0.14)));
}
const mix = (a, b, k) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k);
const over = (c, a) => [c[0], c[1], c[2], Math.round(a * 255)];
const grey = (c) => { const g = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return [g, g, g]; };

module.exports = { DAY, NIGHT, ACCENT, hex, lift, mix, over, grey };
