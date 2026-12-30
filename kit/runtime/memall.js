// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * memall.js - one log line when the car closes this app: the memory left on the head unit and its largest programs, so a
 * report shows who filled it and not only that ours was closed (I531). Read once from /proc, nothing runs before that.
 *
 *   line({ fs, root, ms })  -> "memory at the stop: 212 MB free of 3790; largest: MainApp 310, node p96_hud 96, ..." or null
 *
 * At most MOST programs and MS of time: the stop never waits for it. A program's name is its own, for Node the app's
 * folder; no other argument of it is ever written. Node 8: no optional chaining, no object spread, no class fields.
 */
const MOST = 10, MS = 60, READ = 600;

/** The name to write: the program, for a script runner the folder the script is in. */
function nameOf(comm, cmdline) {
    const c = String(comm || '').trim(), args = String(cmdline || '').split('\0');
    if (/^node/.test(c) || /(^|\/)node$/.test(args[0])) {
        const script = args.slice(1).filter((a) => /\.js$/.test(a) && a.charAt(0) !== '-')[0], dirs = script ? script.split('/').slice(0, -1).filter((d) => d && !/^(src|dist|app|lib|current|\.+)$/.test(d)) : [];
        return ('node ' + (dirs.length ? dirs[dirs.length - 1] : '')).trim().slice(0, 40);
    }
    return c.slice(0, 40);
}
function line(o) {
    o = o || {};
    const fs = o.fs || require('fs'), root = o.root || '/proc', now = o.now || Date.now, t0 = now(), most = o.ms || MS;
    try {
        const info = String(fs.readFileSync(root + '/meminfo', 'utf8')), kb = (k) => { const m = new RegExp('^' + k + ':\\s+(\\d+)', 'm').exec(info); return m ? Math.round(Number(m[1]) / 1024) : null; };
        const free = kb('MemAvailable'), all = kb('MemTotal'), list = [];
        const pids = fs.readdirSync(root).filter((d) => /^\d+$/.test(d)).slice(-READ);
        // the newest first: apps start after the system
        for (let i = pids.length - 1; i >= 0 && now() - t0 < most; i--) {
            try {
                const st = String(fs.readFileSync(root + '/' + pids[i] + '/status', 'utf8')), rss = /^VmRSS:\s+(\d+)/m.exec(st), nm = /^Name:\s+(.*)$/m.exec(st);
                if (rss) list.push([pids[i], nm ? nm[1] : '', Math.round(Number(rss[1]) / 1024)]);
            } catch (e) { /* ended meanwhile, or not ours to read */ }
        }
        const top = list.sort((a, b) => b[2] - a[2]).slice(0, MOST).map((q) => {
            let cmd = '';
            if (/^node/.test(q[1])) try { cmd = fs.readFileSync(root + '/' + q[0] + '/cmdline', 'utf8'); } catch (e) { /* its name is enough */ }
            return nameOf(q[1], cmd) + ' ' + q[2];
        });
        return 'memory at the stop: ' + (free === null ? 'free not told' : free + ' MB free') + (all === null ? '' : ' of ' + all) + (top.length ? '; largest: ' + top.join(', ') : '');
    } catch (e) { return null; }
}

module.exports = { line, nameOf, MOST, MS };
