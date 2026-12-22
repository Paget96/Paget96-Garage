// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * oldmaps.js - up to 0.1.231 the HUD kept speed limit maps of its own in the car (up to 78 MB) and the driver's list of
 * roads whose limit was wrong. Garage keeps no maps of its own any more (owner, 2026-12-22), so what an earlier version
 * left in the app's data folder is deleted once, at the start. Only our own files by name: <id>.p96l, their half
 * downloads and limitfix.json; anything else in the folder stays.
 *
 *   clear(dataDir, log) -> the bytes given back (0: nothing was there)
 *
 * Node 8. Never throws: a file that cannot be deleted is tried again at the next start.
 */
const fs = require('fs');
const path = require('path');

const OURS = /^[a-z0-9-]+\.(p96l(\.gz)?|part|tmp)$|^maps\.json(\.sig)?$/i;

function clear(dataDir, log) {
    if (!dataDir) return 0;
    let bytes = 0, files = 0;
    const drop = (f) => {
        try { const n = fs.statSync(f).size; fs.unlinkSync(f); bytes += n; files++; } catch (e) {
            if (e && e.code !== 'ENOENT' && log) log.warn('old maps: ' + path.basename(f) + ' stays: ' + (e.message || e));
        }
    };
    const dir = path.join(dataDir, 'maps');
    let names = [];
    try { names = fs.readdirSync(dir); } catch (e) { /* no maps here */ }
    names.filter((n) => OURS.test(n)).forEach((n) => drop(path.join(dir, n)));
    try { fs.rmdirSync(dir); } catch (e) { /* not there, or something of someone else's in it */ }
    drop(path.join(dataDir, 'limitfix.json'));
    if (files && log) log.info('old maps: ' + files + ' file(s) deleted, ' + Math.round(bytes / 1048576) + ' MB given back');
    return bytes;
}

module.exports = { clear };
