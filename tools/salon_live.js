// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * A built app as it runs on the head unit, without a car: tools/build.py lays it out, kit/tools/hu-stub.js runs it with
 * the kit's real display, and this file is its renderer on a socket, which takes its frames and sends back ticks, touches
 * and the controller's knob. tests/salon_app.test.js uses it; by hand it draws what the app shows after a few taps.
 *
 *   node tools/salon_live.js <app> <out.bin> [id8] [tap:x,y] [hold:x,y] [knob:n] [press] [left] [set:key=value] [wait:ms] ...
 *   (SALON_DIST: the folder of an app built already; x and y in pixels of the screen; then tools/salon_png.sh <folder of out.bin>)
 */
const cp = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const M = { HELLO: 1, PLACE: 2, SHOW: 3, FRAME: 7, CLAIM: 9 }, E = { READY: 101, TICK: 102, TOUCH: 105 };
const X = { MODE: 0x4d520001, GRAB: 0x4d520002, READY: 0x4d520101, STATE: 0x4d520102, CCU: 0x4d520103 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The app as tools/build.py ships it; its folder. */
function build(app) {
    let out = null;
    ['python3', 'python'].some((p) => { try { out = cp.execFileSync(p, [path.join(ROOT, 'tools', 'build.py'), app, '--preview-only'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], timeout: 300000 }).toString(); return true; } catch (e) { if (e.code !== 'ENOENT') throw e; return false; } });
    // (the real folder: through the link dist/ the kit would be read twice, as two different modules)
    return out === null ? null : fs.realpathSync((/offline preview in (.+?) \(NO SDK/.exec(out) || [])[1] || path.join(ROOT, 'dist', app));
}
const msg = (type, w) => { const b = Buffer.alloc(8 + w.length * 4); b.writeUInt32LE(type, 0); b.writeUInt32LE(w.length * 4, 4); w.forEach((v, i) => b.writeUInt32LE(v >>> 0, 8 + i * 4)); return b; };

/**
 * o: {dist: build()'s folder, id8, full: the whole-screen page is offered (as on iDrive 7 with our renderer), touch: false for
 * a renderer that gives the app no touch, sets: {setting: value}, keep: everything sent is kept (.sent, for --replay)}
 */
async function live(o) {
    const scr = o.id8 ? [2880, 960] : [1920, 720], tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'salonlive-')), data = path.join(tmp, 'data');
    fs.mkdirSync(data);
    if (o.sets) fs.writeFileSync(path.join(data, 'settings.json'), JSON.stringify(Object.assign({ demo: 'on' }, o.sets)));
    const sockPath = process.platform === 'win32' ? '\\\\.\\pipe\\salonlive-' + process.pid + '-' + Date.now() : path.join(tmp, 's');
    const t = { frames: 0, last: null, place: null, claims: [], shown: false, mode: null, log: [], errors: [], screens: [], values: {}, sent: [], exit: null, tmp: tmp };
    let sock = null, turn = 0, seq = 0;
    const send = (b) => { if (sock && !sock.destroyed) sock.write(b); };
    const handle = (type, p, whole) => {
        if (o.keep) t.sent.push(Buffer.from(whole));
        if (type === M.HELLO) {
            // version 1; layer and embed; touch, controller, pixmaps and, with `full`, the whole-screen page and its box
            send(msg(X.READY, [1, 3, (o.touch === false ? 0 : 1) | 2 | 8 | (o.full ? 65536 : 0), 0, 0, 0, 0].concat(o.id8 ? [0, 76, 2880, 764] : [108, 82, 1790, 638], [2048, 60000, 0, 0, scr[0], scr[1]])));
            send(msg(E.READY, [4, scr[0], scr[1], o.touch === false ? 0 : 1]));
        } else if (type === X.MODE) t.mode = p.readUInt32LE(0) === 2 ? (p.length >= 8 && p.readUInt32LE(4) === 1 ? 'full' : 'embed') : 'layer';
        else if (type === M.PLACE) t.place = { x: p.readInt32LE(0), y: p.readInt32LE(4), w: p.readInt32LE(8), h: p.readInt32LE(12), scale: p.readFloatLE(16), ox: p.readFloatLE(20), oy: p.readFloatLE(24) };
        else if (type === M.SHOW) { t.shown = !!p.readUInt32LE(0); send(msg(X.STATE, [1, t.shown ? 1 : 0, 1])); setTimeout(() => send(msg(E.TICK, [0, 0])), 5); }
        else if (type === M.FRAME) { t.frames++; t.last = Buffer.from(p); setTimeout(() => send(msg(E.TICK, [0, 0])), 16); }
        else if (type === M.CLAIM) { t.claims = []; for (let i = 0, n = p.readUInt32LE(0); i < n; i++) t.claims.push([0, 1, 2, 3].map((k) => p.readFloatLE(4 + i * 16 + k * 4))); }
    };
    const server = net.createServer((s) => {
        sock = s;
        let parts = [], n = 0, need = 8;
        s.on('data', (d) => {
            parts.push(d); n += d.length;
            if (n < need) return;
            const b = Buffer.concat(parts, n);
            let at = 0;
            while (b.length - at >= 8 && b.length - at >= 8 + b.readUInt32LE(at + 4)) { const l = b.readUInt32LE(at + 4); handle(b.readUInt32LE(at), b.slice(at + 8, at + 8 + l), b.slice(at, at + 8 + l)); at += 8 + l; }
            parts = [b.slice(at)]; n = b.length - at; need = n >= 8 ? 8 + b.readUInt32LE(at + 4) : 8;
        });
        s.on('error', () => {});
    });
    await new Promise((r) => server.listen(sockPath, r));
    const env = Object.assign({}, process.env, { MGU_RENDERD_SOCKET: sockPath, MGU_EMU_CLOSED: '', MGU_PANIC_DIR: tmp, P96_TMP: tmp }, o.env);
    delete env.MGU_RENDERD_FILE;
    const ch = cp.fork(path.join(ROOT, 'kit', 'tools', 'hu-stub.js'), [o.dist, data], { cwd: data, env: env, execArgv: [], stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    ch.stderr.on('data', (d) => t.errors.push(String(d)));
    ch.on('exit', (code) => { t.exit = code === null ? 'killed' : code; });
    ch.on('message', (m) => {
        if (m.t === 'log') { t.log.push(m.l + ' ' + m.s); if (m.l === 'error') t.errors.push(m.s); }
        else if (m.t === 'screens') t.screens = m.stack;
        else if (m.t === 'settings' || m.t === 'spec') t.values = m.values || t.values;
    });
    const touch = (phase, x, y) => { const b = msg(E.TOUCH, [phase, 0, 0]), p = t.place; b.writeFloatLE((x - p.x - p.ox) / p.scale, 12); b.writeFloatLE((y - p.y - p.oy) / p.scale, 16); send(b); };
    const ccu = (push, tilt) => { const b = Buffer.alloc(16); b.writeUInt32LE(X.CCU, 0); b.writeUInt32LE(8, 4); b[8] = ++seq & 255; b.writeUInt16BE(turn & 0xffff, 9); b[11] = push; b[12] = tilt; send(b); };
    return Object.assign(t, {
        sleep: sleep,
        until: async (fn, what, ms) => { for (let k = 0; k < (ms || 20000) / 20; k++) { const x = fn(); if (x) return x; await sleep(20); } throw new Error('never: ' + what + '\n' + t.errors.slice(-5).concat(t.log.slice(-8)).join('\n')); },
        /** A finger at x, y of the screen: down, held for ms, up. */
        tap: async (x, y, ms) => { touch(1, x, y); await sleep(ms || 60); touch(3, x, y); },
        drag: async (x, y, x2, y2, ms) => { const n = Math.max(2, Math.round((ms || 200) / 16)); touch(1, x, y); for (let i = 1; i <= n; i++) { await sleep(16); touch(2, x + (x2 - x) * i / n, y + (y2 - y) * i / n); } touch(3, x2, y2); },
        knob: (n) => { turn += n; ccu(0, 0); },
        press: async (ms) => { ccu(1, 0); await sleep(ms || 60); ccu(0, 0); },
        tilt: async (d, ms) => { ccu(0, d); await sleep(ms || 60); ccu(0, 0); },
        set: (k, v) => ch.send({ t: 'set', k: k, v: v }),
        close: async () => { if (t.exit === null) { ch.kill('SIGKILL'); await new Promise((r) => { if (t.exit !== null) r(); else ch.once('exit', r); }); } if (sock) sock.destroy(); await new Promise((r) => server.close(r)); fs.rmSync(tmp, { recursive: true, force: true }); },
    });
}

if (require.main === module) {
    (async () => {
        const a = process.argv.slice(2), steps = a.slice(2);
        if (!a[1]) { console.error('node tools/salon_live.js <app> <out.bin> [id8] [tap:x,y] [knob:n] [press] [left] [set:key=value] [wait:ms]'); process.exit(2); }
        const sets = {};
        steps.filter((s) => s.indexOf('first:') === 0).forEach((s) => { const q = s.slice(6).split('='); sets[q[0]] = q[1]; });
        const h = await live({ dist: process.env.SALON_DIST || build(a[0]), id8: steps.indexOf('id8') >= 0, full: steps.indexOf('layer') < 0, keep: true, sets: sets });
        try {
            await h.until(() => h.frames > 2, 'the first pictures');
            await sleep(1500);
            for (const s of steps) {
                const k = s.split(':')[0], v = s.slice(k.length + 1), n = v.split(',').map(Number);
                if (k === 'tap') await h.tap(n[0], n[1]); else if (k === 'hold') await h.tap(n[0], n[1], 1000); else if (k === 'drag') await h.drag(n[0], n[1], n[2], n[3]);
                else if (k === 'knob') h.knob(n[0]); else if (k === 'press') await h.press(); else if (k === 'left') await h.tilt(10);
                else if (k === 'set') h.set(v.split('=')[0], v.split('=')[1]); else if (k === 'wait') { await sleep(n[0]); continue; } else continue;
                await sleep(700);
            }
            fs.writeFileSync(a[1], Buffer.concat(h.sent));
            console.log(h.frames + ' pictures, ' + h.mode + ', ' + JSON.stringify(h.place) + ', ' + h.claims.length + ' claims' + (h.errors.length ? '\n' + h.errors.join('\n') : ''));
        } finally { await h.close(); }
    })().catch((e) => { console.error(e); process.exit(1); });
}

module.exports = { build: build, live: live };
