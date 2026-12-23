// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * running.js - which Garage app a process is. In the car every app is just "node" (its folder and command line hold only
 * a user's number), so Health's Head unit page showed one "node" row of 1 GB and "0 running" (owner 2026-12-23).
 *
 *   Running.mark(id)   this process is app id: a file /dev/shm/p96-apps/<pid> with the id and when the process started.
 *                      On tmpfs, so a head unit start clears it; never throws.
 *   Running.ids(fs)    { pid: id } of the apps running now. A file left by an app that ended does not count: the start
 *                      time in it is not that of the process with this number now.
 * Node 8.
 */
const nodeFs = require('fs');
const DIR = '/dev/shm/p96-apps';
const ID = /^p96_[a-z]+$/;

/** When a process started, in the kernel's ticks, or null. */
function startOf(fs, pid) {
    try {
        const t = fs.readFileSync('/proc/' + pid + '/stat', 'utf8'), v = t.slice(t.lastIndexOf(')') + 2).split(' ')[19];
        return /^\d+$/.test(v) ? v : null;
    } catch (e) { return null; }
}
function mark(id, o) {
    const fs = (o && o.fs) || nodeFs, dir = (o && o.dir) || DIR, pid = (o && o.pid) || process.pid;
    try {
        const at = startOf(fs, pid);
        if (!ID.test(id) || at === null) return false;
        try { fs.mkdirSync(dir); } catch (e) { if (e.code !== 'EEXIST') throw e; }
        try { fs.chmodSync(dir, 0o1777); } catch (e) { /* another app made it, open to all */ }
        fs.writeFileSync(dir + '/' + pid, id + ' ' + at);
        return true;
    } catch (e) { return false; }
}
function ids(fsIn, dirIn) {
    const fs = fsIn || nodeFs, dir = dirIn || DIR, out = {};
    let names = [];
    try { names = fs.readdirSync(dir); } catch (e) { return out; }
    names.filter((n) => /^\d+$/.test(n)).forEach((pid) => {
        try {
            const p = fs.readFileSync(dir + '/' + pid, 'utf8').trim().split(' ');
            if (ID.test(p[0]) && p[1] === startOf(fs, pid)) out[pid] = p[0];
        } catch (e) { /* gone meanwhile */ }
    });
    return out;
}
module.exports = { mark, ids, DIR };
