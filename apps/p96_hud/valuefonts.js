// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The letters of the Arc, Horizon and Frame layouts (valuelooks.js): six faces of the HUD app's own, baked by
 * tools/bake_hud_fonts.py into valuefonts.bin (SIL Open Font License 1.1, see NOTICE beside this file).
 *
 * They stay out of the kit, which every app carries: the canvas asks the kit's fonts.get for a face by name, so that one
 * function learns these six names here. A face is unpacked when it is first drawn, one size at a time. A word with a
 * letter the face lacks (a set named in Korean, say) is drawn in the kit's bold letters, whole.
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const Fonts = (function () { try { return require('./kit/fonts'); } catch (e) { return require('../../kit/runtime/fonts'); } })();

const NAMES = ['arcNum', 'arcLab', 'horNum', 'horLab', 'frmNum', 'frmLab'];
let faces = null;
function load() {
    faces = Object.create(null);
    try {
        const j = JSON.parse(zlib.inflateSync(fs.readFileSync(path.join(__dirname, 'valuefonts.bin'))).toString('utf8'));
        NAMES.forEach((n) => { if (j[n]) faces[n] = j[n].map((s) => ({ size: s.size, ascent: s.ascent, descent: s.descent, atlasW: s.atlasW, atlasH: s.atlasH, glyphs: s.glyphs, _alpha: s.alpha, alpha: null, family: n, cacheKey: 'p96hud' })); });
    } catch (e) { /* the file is missing or broken: the kit's letters */ }
    return faces;
}
const covers = (f, text) => { for (const ch of text) if (!f.glyphs[Fonts.code(f, ch.codePointAt(0))] || (Fonts.code(f, ch.codePointAt(0)) === 63 && ch !== '?')) return false; return true; };

const kitGet = Fonts.get;
Fonts.get = function (name, size, text) {
    if (NAMES.indexOf(name) < 0) return kitGet(name, size, text);
    const fam = (faces || load())[name], plain = () => kitGet(/Num$/.test(name) ? 'num' : 'bold', size, text);
    if (!fam) return plain();
    // the smallest size that is not under the asked one; what is only a hair over a baked size takes that one
    let best = fam[fam.length - 1];
    for (let i = fam.length - 1; i >= 0; i--) if (fam[i].size >= size - 0.01) best = fam[i];
    if (text && !covers(best, String(text))) return plain();
    if (!best.alpha) best.alpha = zlib.inflateSync(Buffer.from(best._alpha, 'base64'));
    return best;
};

module.exports = { NAMES, there: (n) => !!(faces || load())[n] };
