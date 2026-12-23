// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * touchpace.js - how fast the screen follows a finger, measured where it happens (owner 2026-12-23, in the car: "3D
 * modeli i dalje laguju kad se scrolla prstom, jako kasno odreaguju"). A PC cannot show the head unit's speed, so the
 * app measures it on the car and the report's Touch line says it:
 *
 *   Touch: 4 drags 11 s, moves 58/s, frames 41/s, to frame 31/64/180 ms, to screen 45/80/210, JS 4.1/9/31,
 *          renderer 14/25/60, pics 2.1 MB/s, loop late 40, behind 1.4/5/12 deg (avg/p95/max)
 *
 * to frame: a touch's arrival (renderer socket) to the first frame sent after it (ms); to screen: to the renderer's tick
 * for that frame (it has drawn it); JS: one frame's JavaScript; renderer: frame sent to its tick; pics: picture bytes
 * uploaded while a finger is down; loop late: the event loop's worst lateness then (ms); behind: lib/car3d.js, the angle
 * on show against the angle asked for. Only while a finger is on the screen; one process, one app, so one module state.
 */
const Steady = require('./steady');

const KEEP = 2000;
const st = { drags: 0, down: false, t0: 0, dragMs: 0, moves: 0, frames: 0, bytes: 0, pending: 0, shown: [], sentAt: 0,
    waitScreen: 0, toFrame: [], toScreen: [], js: [], back: [], behind: [], loopLate: 0, lagT: 0, lag: null };
const push = (a, v) => { a.push(v); if (a.length > KEEP) a.shift(); };

/** A touch came (phase 1 down, 2 move, 3 up). */
function touch(phase, now) {
    now = now || Steady.now();
    if (phase === 1) {
        st.down = true; st.t0 = now; st.drags++;
        if (!st.lag) {
            // the event loop's lateness while a finger is down: a 20 ms timer that comes late
            st.lagT = Steady.mono() + 20;
            st.lag = setInterval(() => {
                const t = Steady.mono(), late = t - st.lagT;
                st.lagT = t + 20;
                if (st.down && late > st.loopLate) st.loopLate = Math.round(late);
            }, 20);
            if (st.lag.unref) st.lag.unref();
        }
    } else if (phase === 2) st.moves++;
    else if (phase === 3 && st.down) { st.down = false; st.dragMs += now - st.t0; if (st.lag) { clearInterval(st.lag); st.lag = null; } }
    if (phase !== 3 && !st.pending) st.pending = now;
}
/** A frame went to the renderer. */
function frame(now) {
    now = now || Steady.now();
    if (st.down) st.frames++;
    if (st.pending) { push(st.toFrame, now - st.pending); st.waitScreen = st.pending; st.pending = 0; }
    st.sentAt = now;
}
/** The renderer drew the last frame (its tick). */
function tick(now) {
    now = now || Steady.now();
    if (st.sentAt) { if (st.down) push(st.back, now - st.sentAt); st.sentAt = 0; }
    if (st.waitScreen) { push(st.toScreen, now - st.waitScreen); st.waitScreen = 0; }
}
/** One frame's JavaScript (ms), counted while a finger is down. */
function js(ms) { if (st.down) push(st.js, ms); }
/** Picture bytes sent to the renderer. */
function upload(bytes) { if (st.down) st.bytes += bytes; }
/** The 3D car shown this many degrees from the angle asked for. */
function behind(deg) { if (st.down && deg >= 0) push(st.behind, deg); }

function stat(a) {
    if (!a.length) return null;
    const s = a.slice().sort((x, y) => x - y), avg = a.reduce((x, y) => x + y, 0) / a.length;
    const r = (v) => (v < 10 ? Math.round(v * 10) / 10 : Math.round(v));
    return r(avg) + '/' + r(s[Math.min(s.length - 1, Math.floor(s.length * 0.95))]) + '/' + r(s[s.length - 1]);
}
/** The report's line (avg/p95/max), or null when no finger was on the screen long enough to say anything. */
function line(now) {
    now = now || Steady.now();
    const ms = st.dragMs + (st.down ? now - st.t0 : 0);
    if (!st.drags || ms < 200) return null;
    const sec = ms / 1000, bits = [st.drags + ' drag' + (st.drags === 1 ? '' : 's') + ' ' + Math.round(sec) + ' s',
        'moves ' + Math.round(st.moves / sec) + '/s', 'frames ' + Math.round(st.frames / sec) + '/s'];
    const add = (label, a, unit) => { const t = stat(a); if (t) bits.push(label + ' ' + t + (unit ? ' ' + unit : '')); };
    add('to frame', st.toFrame, 'ms'); add('to screen', st.toScreen); add('JS', st.js); add('renderer', st.back);
    bits.push('pics ' + (st.bytes / 1048576 / sec).toFixed(1) + ' MB/s', 'loop late ' + st.loopLate);
    add('behind', st.behind, 'deg');
    return bits.join(', ') + ' (avg/p95/max)';
}
function reset() {
    if (st.lag) clearInterval(st.lag);
    Object.assign(st, { drags: 0, down: false, t0: 0, dragMs: 0, moves: 0, frames: 0, bytes: 0, pending: 0, sentAt: 0, waitScreen: 0,
        toFrame: [], toScreen: [], js: [], back: [], behind: [], loopLate: 0, lag: null });
}

module.exports = { touch, frame, tick, js, upload, behind, line, reset };
