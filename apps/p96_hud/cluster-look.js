// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * cluster-look.js - the colours and small pieces every picture of ours on the instrument cluster shares, by day and by
 * night: the cluster picture (panel-draw.js), Cluster Centre (centre.js) and the marks over BMW's own cluster
 * (coldmark.js, regenmark.js, turnmark.js, flapmark.js). The HUD's own are in hud-draw.js and sport.js: the same family.
 *
 * These are on a screen, not on glass: the captions sit lower than on the glass. By night everything is far darker and
 * calmer (the driver, 2026-12-23: the evening picture must not draw the eye), only a warning keeps its colour. Words stay
 * light enough to read (the same day: the captions of the first night look could not be read on the glass).
 * Text at least 24 px, lines at least 3 px (D71).
 *
 *   of(f)                  the palette for f.night
 *   text / width / line    as the canvas's, never under the least sizes
 *   level(cv, x, y, w, k, c, P)   a thin bar, k 0..1
 *   dimmed(c, P)           a picked colour as it is by day, darker by night
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const MIN_TEXT = 24, MIN_LINE = 3;
const BLACK = [0, 0, 0, 255];
const GROUND = [16, 22, 30, 255];        // a dark grey under the cards on BMW's own cluster: pure black lights its backlight
const DAY = { night: false, text: [255, 255, 255, 255], cap: [158, 176, 198, 255], acc: [56, 202, 255, 255], amber: [255, 164, 8, 255], red: [255, 40, 22, 255],
    good: [64, 236, 140, 255], faint: [38, 52, 72, 255], grey: [176, 190, 200, 255] };
const NIGHT = { night: true, text: [132, 125, 112, 255], cap: [134, 128, 116, 255], acc: [66, 124, 132, 255], amber: [200, 124, 22, 255], red: [216, 56, 44, 255],
    good: [66, 140, 94, 255], faint: [26, 29, 32, 255], grey: [112, 114, 114, 255] };
const of = (f) => (f && f.night ? NIGHT : DAY);
const al = (c, a) => [c[0], c[1], c[2], Math.round(a * 255)];
const opt = (font, align, spacing) => ({ literal: true, font: font || 'label', align: align || 'left', spacing: spacing || 0 });
const text = (cv, s, x, y, size, c, font, align, spacing) => cv.text(String(s), x, y, Math.max(MIN_TEXT, size), c, opt(font, align, spacing));
const width = (cv, s, size, font, spacing) => cv.textWidth(String(s), size, opt(font, 'left', spacing));
const line = (cv, a, b, w, c) => cv.line(a[0], a[1], b[0], b[1], Math.max(MIN_LINE, w), c);
const dimmed = (c, P) => (P.night ? [Math.round(c[0] * 0.6), Math.round(c[1] * 0.56), Math.round(c[2] * 0.5), 255] : c);
function level(cv, x, y, w, k, c, P) {
    const h = P.night ? 3 : 6;
    cv.roundRect(x, y, w, h, 3, P.faint);
    if (k > 0.004) cv.roundRect(x, y, Math.max(6, Math.round(w * k)), h, 3, c);
}

module.exports = { DAY, NIGHT, BLACK, GROUND, MIN_TEXT, MIN_LINE, of, al, text, width, line, level, dimmed };
