// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The film mode of a shots tool: node tools/<app>_shots.js --film <dir> writes only the frames of the app's film, 25 a second.
 * tools/films.py makes the animated WebP of them. The clock steps 40 ms a frame, so springs move as they do in the car
 * and nothing waits. A tool asks film.on before its first picture, plays its scenes and ends.
 */
const fs = require('fs');
const path = require('path');
const at = process.argv.indexOf('--film');
exports.on = at > 0;
const dir = exports.on ? process.argv.splice(at, 2)[1] : null;
const STEP = 40;
let vt = Date.now(), n = 0;
if (exports.on) { fs.mkdirSync(dir, { recursive: true }); Date.now = () => vt; }

/** secs of the page as it is now. draw(t) gives the PNG, t the seconds since the scene began; every(ms) runs before each frame. cut: let the page glide to rest unseen first. */
exports.scene = function (secs, draw, every, cut) {
    if (cut) for (let i = 0; i < 20; i++) { vt += STEP; draw(0); }
    for (let i = 0; i < Math.round(secs * 1000 / STEP); i++) {
        vt += STEP;
        if (every) every(STEP, i * STEP / 1000);
        fs.writeFileSync(path.join(dir, String(n++).padStart(4, '0') + '.png'), draw(i * STEP / 1000));
    }
};
exports.end = function () { console.log(n + ' frames in ' + dir); process.exit(0); };
