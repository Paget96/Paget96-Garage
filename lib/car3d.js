// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * car3d.js - the car as BMW Operating System X shows its cars (the owner's reference photos, 2026-12-01: a real car
 * on a glowing floor, never a line drawing, and every model turns with a finger; "pravis model da izgleda kao bmw
 * g20, samo bez logoa, stavis samo krug").
 *
 * The car is a real G20 rendered in Blender (tools/car/render.py, model credit in NOTICE) from 144 sides, every 2.5
 * degrees, from 14 degrees up (side, T148), and from straight above (top); the roundels are plain circles.
 * tools/pack_car.py packs the frames into garage_car.bin (renderer/prebuilt/; the slanted cabin sets in
 * garage_cabin.bin beside it, T633), each set cut to one size, premultiplied
 * RGBA, with where the lamps, hubs and the exhaust land on every frame. Only the frame on show is unpacked and sent:
 * one picture per size, overwritten as the car turns (the renderer then only replaces its pixels). The frames carry
 * a mask of the paint and the light of each lamp cluster (left and right headlamp and tail lamp, the exhaust tips),
 * so the colour and the lamps are mixed in here, before the picture is sent.
 *
 *   drawCar(cv, box, view, opts)     view = { yaw, pitch } in degrees (pitch below 35: from above); opts:
 *       colour   the paint, rgb (default: the theme's accent, deepened; owner 2026-12-01 20:24 "boja modela ... moze
 *                da prati temu"). The render's paint is grey and comes with its mask, so any colour keeps its shading
 *       lamps    { fn: rgb or rgba } lamps lit (high, fog, parkL/R, cornL/R, indL/R, brake, reverse, rearFog): the
 *                lamp cluster's own rendered light, in that colour, plus a soft bloom
 *       tips     rgba: the exhaust tips lit from inside (Exhaust: the flap open)
 *       lit      { group: rgba } groups lit as they are (cabin: its ambient regions)
 *       cabin    the cabin from above with the roof cut away, nose left
 *       set      a set of large still views by name (hero, wheelFL, wheelFR, wheelRL, wheelRR, engine) where the pack has it
 *       floor    the floor's glow, rgb (default cyan); false: none. floorOn: under this point (a wheel), floorA: strength
 *       tyres    { FL, FR, RL, RR: rgb } a glow at each wheel in that colour (Health, Datalog)
 *       mark     [[point name, rgb, alpha]] a glow on a named point (see POINTS), e.g. ['exhaust', [80, 220, 255]]
 *       size     'L' or 'S' (default: the one that fits box)
 *       fit      fill the box (the picture made bigger, up to a third, or smaller); without it only made smaller
 *       up       with pitch under 35: the car from above with its nose up (a tall picture); cabin: its roof off
 *       low      from lower down (the pack's set low: 7 degrees up, yaw 325 to 45 only); without it in the pack, the side
 *       oneRearFog  only the left rear fog lit (the European rule)
 *   Returns { x, y, w, h, at(name) } where the car was drawn and where a named point is (null when hidden).
 *   turnedCar(...)                   the car from above at any angle, its wheels in sight and steering (see there)
 *   Turner()                         a finger turns it, it carries on and settles (see Turner)
 *
 * yaw 0 shows the car from behind; a larger yaw turns its nose to the left of the screen.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const REC = (function () { try { return require('./kit/record'); } catch (e) { return require('../kit/runtime/record'); } })();
const Steady = (function () { try { return require('./kit/steady'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require('../kit/runtime/steady'); } })();   // a clock that never goes back
// how far the picture shown is behind a finger turning the car (kit/runtime/touchpace.js, the report's Touch line); null in
// a tool that has no kit
const TP = (function () { try { return require('./kit/touchpace'); } catch (e) { try { return require('../kit/runtime/touchpace'); } catch (x) { return null; } } })();

/** lib/ui.js, looked up once (car3d and ui need each other, so not at load). */
let UIL = null;
// p96-renderd's own ops (lib/render.js): the car's paint coloured by the renderer (OP_P9_CARPAINT)
let RND = null;
function rnd() { if (RND === null) { try { RND = require('./garage_render'); } catch (e) { try { RND = require('./render'); } catch (e2) { RND = false; } } } return RND; }
/** This frame goes to a renderer that colours the paint itself. */
function gpuPaint(cv) { const r = rnd(), c = cv && (cv.__raw || cv); return !!(r && r.carpaint && r.CAP && c && (c.p96 & r.CAP.CARPAINT)); }
function uiLib() { if (UIL === null) { try { UIL = require('./garage_ui'); } catch (e) { try { UIL = require('./ui'); } catch (e2) { UIL = false; } } } return UIL; }
const BLUE = [46, 92, 214];
// named points: rendered objects of the model (meta.json) by what they are
const POINTS = {
    headL: ['headlight_l'], headR: ['headlight_r'], tailL: ['taillight_l', 'taillight_l.001'], tailR: ['taillight_r', 'taillight_r.001'],
    indFL: ['indicator_lf'], indFR: ['indicator_rf'], indRL: ['indicator_lr'], indRR: ['indicator_rr'],
    brakeL: ['brakelight_l'], brakeR: ['brakelight_r'], brakeM: ['brakelight_m'], revL: ['reversinglight_l'], revR: ['reversinglight_r'],
    fogL: ['extralight_1'], fogR: ['extralight_2'], drl: ['daylight1'], exhaust: ['misc_b'],
    lowL: ['headlight_l'], lowR: ['headlight_r'], highL: ['headlight_l'], highR: ['headlight_r'], drlL: ['headlight_l'], drlR: ['headlight_r'], boot: ['boot'], bonnet: ['bonnet'],
    FL: ['hub_lf'], FR: ['hub_rf'], RL: ['hub_lr'], RR: ['hub_rr'], ground: ['ground'],
    // a newer pack's points (docs: the render order for the hero and wheel sets): the middle of each wheel's outer
    // face, the top and the screen-side edge of its tyre, the washer filler cap; a pack without them has none
    faceFL: ['face_lf'], faceFR: ['face_rf'], faceRL: ['face_lr'], faceRR: ['face_rr'],
    faceFLtop: ['face_lf_top'], faceFRtop: ['face_rf_top'], faceRLtop: ['face_lr_top'], faceRRtop: ['face_rr_top'],
    faceFLside: ['face_lf_side'], faceFRside: ['face_rf_side'], faceRLside: ['face_lr_side'], faceRRside: ['face_rr_side'],
    washer: ['washer_cap'], engine: ['engine'],
};
// lamp functions (as the Lights app names them) on those points; the rear of a parking pair glows red
// lamp functions (as the Lights app names them) on the model's own lamps, each side apart (owner 2026-12-01 22:07: the DRL
// icons, the low beam projector, the high beam, the indicator strip, the rear L, brake, reverse, each where the car has it)
const LAMPS = {
    // each function only the lamps it switches on the car (owner 2026-12-02 00:20: a show lit every light): the high
    // beam its own units, the fog lights their own (fogF*: the M Sport bumper's outer intakes; fogR*: the inner tail
    // light on the boot lid, owner 2026-12-02 00:30; their passes come with the next render; until then
    // OLD_GROUP stands in), the rear fog never the reversing lights
    high: ['highL', 'highR'], low: ['lowL', 'lowR'], drl: ['drlL', 'drlR'], parkL: ['drlL', 'tailL'], parkR: ['drlR', 'tailR'],
    cornL: ['lowL'], cornR: ['lowR'], fog: ['fogFL', 'fogFR'],
    indL: ['indFL', 'indRL'], indR: ['indFR', 'indRR'], brake: ['brakeL', 'brakeR', 'brakeM', 'tailL', 'tailR'], reverse: ['revL', 'revR'], rearFog: ['fogRL', 'fogRR'],
};
// the lamps of each function as points of the model (o.dots, the 2D drawing's way): the side lamps of a parking pair,
// front and rear; the indicator front and rear on its side; fogL / fogR worked out under the headlights (dotAt)
const DOTS = { high: ['extralight_1', 'extralight_2'], cornL: ['headlight_l'], cornR: ['headlight_r'], fog: ['fogL', 'fogR'],
    parkL: ['headlight_l', 'taillight_l'], parkR: ['headlight_r', 'taillight_r'], indL: ['indicator_lf', 'indicator_lr'], indR: ['indicator_rf', 'indicator_rr'],
    brake: ['brakelight_l', 'brakelight_r'], reverse: ['reversinglight_l', 'reversinglight_r'], rearFog: ['taillight_l.001'] };
// the third brake light sits on the roof's edge, which the see-through cabin cuts away: shown only on the whole car
const DOTS_ROOF = { brake: ['brakelight_m'] };
const REAR = { tailL: 1, tailR: 1, brakeL: 1, brakeR: 1, brakeM: 1, revL: 0, revR: 0, fogRL: 1, fogRR: 1 };
// each lamp is its own rendered pass (tools/car/render.py LAMPS2); a pack from before them has one pass per cluster
const GROUP_OF = { lowL: 'lowL', lowR: 'lowR', highL: 'highL', highR: 'highR', drlL: 'drlL', drlR: 'drlR', indFL: 'indFL', indFR: 'indFR',
    tailL: 'tailL', tailR: 'tailR', indRL: 'indRL', indRR: 'indRR', brakeL: 'brakeL', brakeR: 'brakeR', brakeM: 'brakeM', revL: 'revL', revR: 'revR',
    headL: 'lowL', headR: 'lowR', fogL: 'lowL', fogR: 'lowR', fogFL: 'fogFL', fogFR: 'fogFR', fogRL: 'fogRL', fogRR: 'fogRR' };
const OLD_GROUP = { lowL: 'headL', lowR: 'headR', highL: 'headL', highR: 'headR', drlL: 'headL', drlR: 'headR', indFL: 'headL', indFR: 'headR',
    indRL: 'tailL', indRR: 'tailR', brakeL: 'tailL', brakeR: 'tailR', brakeM: 'tailL', revL: 'tailL', revR: 'tailR',
    fogFL: 'lowL', fogFR: 'lowR', fogRL: 'tailL', fogRR: 'tailR' };
/**
 * The car's paint from the theme: the accent's hue as a deep metallic (a car in the accent's own light colour looks
 * washed out; OS X paints its car a rich blue). Light theme: a little lighter.
 */
// a paint's own colour through the render's light comes out lighter: the table's colours scaled to land near it
const PAINT_K = 0.62;
function themePaint() {
    const U = uiLib(), C = U ? U.C : null, light = !!(U && U.look && U.look.theme === 'light');
    // the car's own paint when Settings names its code (lib/paints.js)
    if (U && U.look && U.look.carPaint) return U.look.carPaint.map((v) => Math.round(v * PAINT_K));
    // (the black look's accent follows the ambient light: the car keeps its own blue there, it does not turn with it)
    const hex = C && typeof C.accent === 'string' && !(U.look && U.look.black) ? C.accent : '#2e5cd6';
    const n = parseInt(hex.slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    // cyan accents (OS X's own) give BMW's blue: the hue pulled towards 215
    if ((h > 170 && h < 205) || (U && U.look && U.look.black)) h = 212;
    const S = 0.82, V = light ? 0.7 : 0.62, c = V * S, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = V - c;
    const [rr, gg, bb] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return [Math.round((rr + m) * 255), Math.round((gg + m) * 255), Math.round((bb + m) * 255)];
}
let PACK = null;
// why the pack did not load, one line per place tried (packTrouble; the apps log it, so a car's report shows it)
const TROUBLE = [];
function pack() {
    if (PACK) return PACK;
    // beside the app (the emulator and old packages), then the one copy p96-renderd installs for every app on the car
    // (owner 2026-12-03: the copy inside each app package never reached the car), then the repo
    const files = (name) => [path.join(__dirname, name), '/var/opt/p96-renderd/current/' + name,
        path.join(__dirname, '..', 'renderer', 'prebuilt', name)];
    for (const f of files('garage_car.bin')) {
        try {
            const p = openPack(f);
            if (!p) { TROUBLE.push(f + ': not a car pack'); continue; }
            TROUBLE.length = 0;
            PACK = { fd: p.fd, base: p.base, size: p.size, index: p.index, cache: new Map(), more: [],
                main: { fd: p.fd, base: p.base, from: 0, name: 'garage_car.bin' } };
            addCabin(PACK, files('garage_cabin.bin'));
            return PACK;
        } catch (e) { TROUBLE.push(f + ': ' + (e && e.code ? e.code : e && e.message ? e.message : e)); }
    }
    PACK = { none: true };
    return PACK;
}
/** A pack file (b'G20CAR04', index length, index, parts): { fd, base, index, size }, or null when it is not one. */
function openPack(f) {
    const fd = fs.openSync(f, 'r'), head = Buffer.alloc(12);
    fs.readSync(fd, head, 0, 12, 0);
    if (head.toString('latin1', 0, 8) !== 'G20CAR04') { fs.closeSync(fd); return null; }
    const n = head.readUInt32LE(8), ib = Buffer.alloc(n);
    fs.readSync(fd, ib, 0, n, 12);
    return { fd: fd, base: 12 + n, index: JSON.parse(ib.toString('utf8')), size: fs.fstatSync(fd).size };
}
/**
 * The slanted cabin sets live in a pack of their own, garage_cabin.bin (T633: one file would pass GitHub's 100 MB, and
 * the Store installs the renderer's folder from git). Its sets join the car's, unless the car's pack has them itself
 * (an older one); their parts are numbered after the car's (from), so every cache keyed by a part's place stays one
 * picture each, and blob() reads them from this file. None there: the cabin is shown from straight above only.
 */
function addCabin(P, files) {
    for (const f of files) {
        let p;
        try { p = openPack(f); } catch (e) { if (!e || e.code !== 'ENOENT') TROUBLE.push(f + ': ' + (e && e.code ? e.code : e && e.message ? e.message : e)); continue; }
        if (!p) { TROUBLE.push(f + ': not a car pack'); continue; }
        const from = P.more.reduce((m, x) => Math.max(m, x.to), P.size), src = { fd: p.fd, base: p.base, from: from, to: from + p.size, name: path.basename(f) };
        let used = false;
        for (const [name, st] of Object.entries(p.index.sets || {})) {
            if (P.index.sets[name]) continue;
            for (const sz of ['L', 'S']) for (const fr of (st[sz] && st[sz].frames) || []) {
                for (const part of [fr.b].concat(fr.m ? [fr.m] : [], Object.values(fr.o || {}))) part[0] += from;
            }
            P.index.sets[name] = st;
            used = true;
        }
        if (used) P.more.push(src); else fs.closeSync(p.fd);
        return;
    }
}
/*
 * Pictures are made beside the frames, never in one (owner 2026-12-08 23:31: every car and animation lags on the head
 * unit; making one took longer there than a frame lasts). A job is a generator: it yields nothing where it may be
 * interrupted, or { now(), later(cb) } for what the system does on its own threads (a read, an inflate). In a running
 * app (UI.attach) a job gets SLICE ms (STILL while nothing moves, NONE while the car has no picture at all), then the frames and touches waiting go first; a frame shows the nearest picture
 * there is meanwhile. Everywhere else (tests, the pictures for the README) a job runs to its end at once.
 *
 *   bake.ask(key, job, done, front)   front: before everything waiting (what the screen shows now); one job a key
 *   bake.has(key), bake.waiting(), bake.keep(test)   keep: jobs not yet started whose key fails test are forgotten
 */
const bake = (function () {
    const SLICE = 3, STILL = 10, NONE = 30, list = [], clock = () => { const t = process.hrtime(); return t[0] * 1e3 + t[1] / 1e6; };
    let cur = null, planned = false;
    const live = () => { const U = uiLib(); return !!(U && U.look && U.look.live); };
    /** Nothing moves on the page: more time for the pictures, they are there sooner. */
    const still = () => { const U = uiLib(); return !!(U && U.still && U.still()); };
    /** A car on the page has no picture at all yet (loading below): all the time there is. */
    const empty = () => { const U = uiLib(); return !!(U && U.look && Steady.now() - (U.look.loading || 0) < 150); };
    /** A picture that fails is its own job's trouble: an error out of a turn would end the app, so it goes to fail (T383). */
    function lost(job, e) { try { if (job.fail) job.fail(e); } catch (x) { /* told already, the next picture goes on */ } }
    function finish(job, out, err) {
        if (cur === job) cur = null;
        if (!job.make) { if (err) job.fail(err); else job.done(out); return; }
        if (err) { lost(job, err); return; }
        try { job.done(out); } catch (e) { lost(job, e); }
    }
    /** The picture is there: the page is drawn again, also one at rest. */
    const wake = () => { const U = uiLib(); if (U && U.frameAgain) U.frameAgain(); };
    /** Runs job until it ends, waits, or (until given) the time is up. */
    function run(job, until) {
        let arg = job.arg;
        job.arg = undefined;
        for (;;) {
            let q;
            try { q = job.gen.next(arg); } catch (e) { finish(job, null, e); return; }
            arg = undefined;
            if (q.done) { finish(job, q.value); return; }
            if (q.value) {
                if (!until) { try { arg = q.value.now(); } catch (e) { finish(job, null, e); return; } continue; }
                job.wait = true;
                q.value.later((e, v) => { job.wait = false; if (e) finish(job, null, e); else job.arg = v; plan(); });
                return;
            }
            if (until && clock() >= until) return;
        }
    }
    function plan() { if (!planned && (cur ? !cur.wait : list.length)) { planned = true; setImmediate(turn); } }
    function turn() {
        planned = false;
        if (!cur) {
            const j = list.shift();
            if (!j) return;
            try { j.gen = j.make(); cur = j; } catch (e) { lost(j, e); }
        }
        if (cur && !cur.wait) run(cur, clock() + (empty() ? NONE : still() ? STILL : SLICE));
        plan();
    }
    return {
        live: live, wake: wake,
        has: (key) => !!(cur && cur.key === key) || list.some((j) => j.key === key),
        waiting: () => list.length + (cur ? 1 : 0),
        keep: (test) => { for (let i = list.length - 1; i >= 0; i--) if (!test(list[i].key)) list.splice(i, 1); },
        ask(key, make, done, front, fail) {
            if (!live()) { const job = { key: key, gen: make(), done: done, fail: fail || ((e) => { throw e; }) }; run(job, 0); return; }
            if (cur && cur.key === key) return;
            const at = list.map((j) => j.key).indexOf(key);
            if (at >= 0) { if (front && at > 0) list.unshift(list.splice(at, 1)[0]); return; }
            const job = { key: key, make: make, done: done, fail: fail };
            if (front) list.unshift(job); else list.push(job);
            plan();
        },
    };
})();
/** One packed part, as a step of a job: read and inflated on the system's threads, the Sub filter undone in pieces. */
function* unpack(fd, at, n, rw, bpp, short) {
    const u = yield {
        now: () => { const b = Buffer.alloc(n), got = fs.readSync(fd, b, 0, n, at); if (got !== n) short(got); return new Uint8Array(zlib.inflateSync(b)); },
        later: (cb) => { const b = Buffer.alloc(n); fs.read(fd, b, 0, n, at, (e, got) => { if (e) { cb(e); return; } try { if (got !== n) short(got); } catch (e3) { cb(e3); return; } zlib.inflate(b, (e2, v) => cb(e2, v && new Uint8Array(v.buffer, v.byteOffset, v.length))); }); },
    };
    for (let r = 0; r < u.length; r += rw * 32) { unfilter(u, r, Math.min(u.length, r + rw * 32), rw, bpp); yield; }
    return u;
}
function unfilter(u, r0, r1, rw, bpp) { for (let r = r0; r < r1; r += rw) for (let i = r + bpp, e = r + rw; i < e; i++) u[i] = (u[i] + u[i - bpp]) & 255; }
/**
 * Premultiplied RGBA from sw x sh to dw x dh: each new pixel the average of the old ones under it (smaller), or blended
 * from its four neighbours (bigger), so edges stay smooth at any size.
 */
function* resize(src, sw, sh, dw, dh) {
    const out = new Uint8Array(dw * dh * 4);
    for (let y = 0; y < dh; y += 16) { resizeRows(src, sw, sh, dw, dh, out, y, Math.min(dh, y + 16)); yield; }
    return out;
}
function resizeRows(src, sw, sh, dw, dh, out, from, to) {
    const fx = sw / dw, fy = sh / dh;
    if (fx >= 1 && fy >= 1) {
        for (let y = from; y < to; y++) {
            const y0 = Math.floor(y * fy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * fy));
            for (let x = 0; x < dw; x++) {
                const x0 = Math.floor(x * fx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * fx));
                let r = 0, g = 0, b = 0, a = 0;
                for (let yy = y0; yy < y1; yy++) for (let xx = x0, i = (yy * sw + x0) * 4; xx < x1; xx++, i += 4) { r += src[i]; g += src[i + 1]; b += src[i + 2]; a += src[i + 3]; }
                const n = (y1 - y0) * (x1 - x0), o = (y * dw + x) * 4;
                out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = a / n;
            }
        }
        return;
    }
    for (let y = from; y < to; y++) {
        const sy = Math.min(sh - 1.001, Math.max(0, (y + 0.5) * fy - 0.5)), y0 = Math.floor(sy), ty = sy - y0;
        for (let x = 0; x < dw; x++) {
            const sx = Math.min(sw - 1.001, Math.max(0, (x + 0.5) * fx - 0.5)), x0 = Math.floor(sx), tx = sx - x0;
            const i00 = (y0 * sw + x0) * 4, i01 = i00 + 4, i10 = i00 + sw * 4, i11 = i10 + 4, o = (y * dw + x) * 4;
            for (let c = 0; c < 4; c++) out[o + c] = (src[i00 + c] * (1 - tx) + src[i01 + c] * tx) * (1 - ty) + (src[i10 + c] * (1 - tx) + src[i11 + c] * tx) * ty;
        }
    }
}
/** One packed part of the car, a step of a job. o: [offset, length]. */
function blob(o, rw, bpp) {
    const P = pack(), F = (P.more || []).find((x) => o[0] >= x.from) || P.main;
    const at = F.base + o[0] - F.from;
    // a short read is a cut-off file (an install that ran out of room): said once, then the frame fails as before
    return unpack(F.fd, at, o[1], rw, bpp, (got) => { if (!F.short) { F.short = true; TROUBLE.push(F.name + ': cut off, ' + got + ' of ' + o[1] + ' bytes at ' + at); } });
}
/** A frame's unpacked parts (picture, paint mask, lamp lights), kept while recently shown. */
function* parts(fr, S) {
    const P = pack(), key = fr.b[0];
    let v = P.cache.get(key);
    if (v) { P.cache.delete(key); P.cache.set(key, v); return v; }
    // the lamp passes are unpacked only when a lamp is lit (compose below): unpacking all twenty of them for every frame,
    // eight frames kept, ran the head unit's app out of memory on Lights' Outside page (owner 2026-12-03 22:29: black
    // screen, then out of the app, each time)
    v = { b: yield* blob(fr.b, S.w * 4, 4), m: fr.m ? yield* blob(fr.m, S.w, 1) : null, o: {}, fr: fr, w: S.w };
    P.cache.set(key, v);
    if (P.cache.size > 3) P.cache.delete(P.cache.keys().next().value);
    return v;
}
/**
 * The picture as shown: the grey paint in `paint` (rgb), each lit group's light added in its colour (lit: { group:
 * [r, g, b, strength] }). The paint keeps the render's shading: its brightness times the colour, the highlights
 * staying white where the studio lights glance off it. Premultiplied RGBA, like the picture.
 */
const K_PAINT = 2.6, PIECE = 8192;       // pixels between two looks at the clock
function paintPiece(b, m, out, j0, j1, pr, pg, pb, hard) {
    for (let j = j0, i = j0 * 4; j < j1; j++, i += 4) {
        let r = b[i], g = b[i + 1], bl = b[i + 2];
        const a = b[i + 3];
        // from above (hard): the floor's shadow is a dark field the picture's edge would cut; none at all there
        if (hard ? a < 200 : !a) continue;
        const mk = m ? m[j] : 0;
        if (mk) {
            const lum = 0.299 * r + 0.587 * g + 0.114 * bl, f = mk / 255;
            let hl = (lum / a - 0.55) / 0.45;
            hl = hl <= 0 ? 0 : hl >= 1 ? 1 : Math.pow(hl, 1.3);
            const tr = Math.min(a, lum * pr), tg = Math.min(a, lum * pg), tb = Math.min(a, lum * pb);
            r += ((tr * (1 - hl) + lum * hl) - r) * f; g += ((tg * (1 - hl) + lum * hl) - g) * f; bl += ((tb * (1 - hl) + lum * hl) - bl) * f;
        }
        // by day (the black look's light page) the picture's own wide shadow is thinned: on a light floor it stood as a
        // dark haze with the picture's straight edge in it
        if (THIN && !mk && a < 250 && r < 60 && g < 60 && bl < 60) { const k = Math.pow(a / 255, 1.6) * 0.8; out[i] = r * k; out[i + 1] = g * k; out[i + 2] = bl * k; out[i + 3] = a * k; continue; }
        out[i] = r; out[i + 1] = g; out[i + 2] = bl; out[i + 3] = a;
    }
}
/** Set at each draw: the light page of the black look, where the pictures' own shadow is thinned. */
let THIN = false;
function thinRaw(b) { for (let i = 0; i < b.length; i += 4) { const a = b[i + 3]; if (a && a < 250 && b[i] < 60 && b[i + 1] < 60 && b[i + 2] < 60) { const k = Math.pow(a / 255, 1.6) * 0.8; b[i] *= k; b[i + 1] *= k; b[i + 2] *= k; b[i + 3] = a * k; } } return b; }
function lightPiece(o, out, j0, j1, cr, cg, cb) {
    for (let j = j0, i = j0 * 4; j < j1; j++, i += 4) {
        const q = o[j];
        if (!q) continue;
        out[i] = Math.min(255, out[i] + q * cr); out[i + 1] = Math.min(255, out[i + 1] + q * cg); out[i + 2] = Math.min(255, out[i + 2] + q * cb);
    }
}
function* compose(fr, S, paint, lit, hard) {
    const v = yield* parts(fr, S), n = v.b.length / 4, out = new Uint8Array(n * 4);
    const pr = paint[0] / 255 * K_PAINT, pg = paint[1] / 255 * K_PAINT, pb = paint[2] / 255 * K_PAINT;
    for (let j = 0; j < n; j += PIECE) { paintPiece(v.b, v.m, out, j, Math.min(n, j + PIECE), pr, pg, pb, hard); yield; }
    for (const gname of Object.keys(lit || {})) {
        const c = lit[gname];
        if (!c) continue;
        let o = v.o[gname];
        if (o === undefined) o = v.o[gname] = fr.o && fr.o[gname] ? yield* blob(fr.o[gname], S.w, 1) : null;
        if (!o) continue;
        const s = c[3] == null ? 1 : c[3], cr = c[0] / 255 * s, cg = c[1] / 255 * s, cb = c[2] / 255 * s;
        for (let j = 0; j < n; j += PIECE * 4) { lightPiece(o, out, j, Math.min(n, j + PIECE * 4), cr, cg, cb); yield; }
    }
    return out;
}
/** A job done at once (a small picture, or one nothing can stand in for). */
function atOnce(gen) { let q = gen.next(); while (!q.done) q = gen.next(q.value ? q.value.now() : undefined); return q.value; }
/** src (premultiplied RGBA sw x sh) turned by deg round its middle and scaled by sc into a picture dw x dh (bilinear). */
function rotate(src, sw, sh, deg, sc, dw, dh) {
    const out = new Uint8Array(dw * dh * 4), a = -deg * Math.PI / 180, ca = Math.cos(a) / sc, sa = Math.sin(a) / sc;
    const cx = sw / 2, cy = sh / 2, ox = dw / 2, oy = dh / 2;
    for (let y = 0; y < dh; y++) {
        const dy = y + 0.5 - oy;
        for (let x = 0; x < dw; x++) {
            const dx = x + 0.5 - ox, fx = dx * ca - dy * sa + cx - 0.5, fy = dx * sa + dy * ca + cy - 0.5;
            if (fx < -1 || fy < -1 || fx > sw || fy > sh) continue;
            const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, o = (y * dw + x) * 4;
            for (let c = 0; c < 4; c++) {
                const g = (xx, yy) => (xx < 0 || yy < 0 || xx >= sw || yy >= sh ? 0 : src[(yy * sw + xx) * 4 + c]);
                out[o + c] = (g(x0, y0) * (1 - tx) + g(x0 + 1, y0) * tx) * (1 - ty) + (g(x0, y0 + 1) * (1 - tx) + g(x0 + 1, y0 + 1) * tx) * ty;
            }
        }
    }
    return out;
}
const IMG_ID = { sideL: 0x6a20c4a0, sideS: 0x6a20c4a1, topL: 0x6a20c4a2, topS: 0x6a20c4a3, topvL: 0x6a20c4a4, topvS: 0x6a20c4a5, cabinL: 0x6a20c4a6, cabinS: 0x6a20c4a7,
    cab30L: 0x6a20c4a8, cab30S: 0x6a20c4a9, cab45L: 0x6a20c4aa, cab45S: 0x6a20c4ab, cab60L: 0x6a20c4ac, cab60S: 0x6a20c4ad,
    cab75L: 0x6a20c4ae, cab75S: 0x6a20c4af, lowL: 0x6a20c4b0, lowS: 0x6a20c4b1,
    // the large still views (o.set): the car for a start page at twice the side set's scale, and one close-up a wheel
    heroL: 0x6a20c4b2, heroS: 0x6a20c4b3, wheelFLL: 0x6a20c4b4, wheelFLS: 0x6a20c4b5, wheelFRL: 0x6a20c4b6, wheelFRS: 0x6a20c4b7,
    wheelRLL: 0x6a20c4b8, wheelRLS: 0x6a20c4b9, wheelRRL: 0x6a20c4ba, wheelRRS: 0x6a20c4bb,
    // the engine bay with the bonnet off
    engineL: 0x6a20c4bc, engineS: 0x6a20c4bd };
// the sets seen from the side or at a slant (not from straight above): the floor's light and the lamps as from the side
const SLANT = new Set([IMG_ID.sideL, IMG_ID.sideS, IMG_ID.cab30L, IMG_ID.cab30S, IMG_ID.cab45L, IMG_ID.cab45S, IMG_ID.cab60L, IMG_ID.cab60S, IMG_ID.cab75L, IMG_ID.cab75S, IMG_ID.lowL, IMG_ID.lowS,
    IMG_ID.heroL, IMG_ID.heroS, IMG_ID.wheelFLL, IMG_ID.wheelFLS, IMG_ID.wheelFRL, IMG_ID.wheelFRS, IMG_ID.wheelRLL, IMG_ID.wheelRLS, IMG_ID.wheelRRL, IMG_ID.wheelRRS, IMG_ID.engineL, IMG_ID.engineS]);
const shown = {};      // image id -> frame offset now in it
const held = new Map();  // image id -> { X, fr }: the set and angle whose pixels the picture holds now
const moving = {};     // image id -> { yaw last drawn (tenths), until: ms it counts as turning }
// turned pictures of the cabin from above (o.spin), the only ones made in a frame
const made = new Map(), MADE_MAX = 12, MADE_BYTES = 8 << 20;
let madeBytes = 0;
// the angles ahead only once the paint and the lamps held still for WARM_STILL ms (a show in Lights changes them all the
// time: they would be made and thrown away again and again)
const WARM_STILL = 400, warmSig = { sig: null, since: 0 };
// pictures of a turn, each in a pixmap of its own: a finger coming back over the same angles draws a picture the
// renderer already holds, with nothing made or sent (owner 2026-12-04 03:09: it still lags when the car turns).
// Every angle of the set turned (144 for the side, 72 where the renderer or the memory is short: stride(), 36 for a slanted cabin) has a picture of its own, made ahead beside the
// frames (bake), so a finger turning the car only points at them. Our renderer holds the whole turn (320 pictures,
// lib/render.js holds()); an older one, or the Store's, 64: there the ones round the angle shown go to it ahead (SEND_NEAR either side), the rest when they come near (lib/render.js drops the furthest:
// all 72 sent were refused from the 64th on, owner 2026-12-08: Lights lags, Exhaust, which turns 120 degrees, does not).
// SLOT_BYTES caps them, twice that when every side angle is used (one is 330 kB, 72 about 24 MB, 144 about 48; they are
// the pictures the app holds for the renderer, kept nowhere else); the one used longest ago is taken for a new angle.
const SLOT_BASE = 0x6a20c500, SLOT_MAX = 160, SLOT_BYTES = 26 << 20, SEND_NEAR = 16, slots = new Map();   // key -> id, oldest first
const slotFree = [];         // ids given back by release()
let slotNext = 0, SLOTS = 10;
/** How many slots a set of n angles of bytes each may take (all of them when they fit SLOT_BYTES). */
// (owner 2026-12-23: the car still lags behind a finger. A turn of the side held 37 slots for its 72 angles once the paint
// went to the renderer, twice the bytes an angle: every angle made, sent and thrown away again on each turn, 1074 pictures
// in 6 s for 72 angles, the event loop late by up to 1.7 s in the car. A side turn (72 or 144 angles) may take twice
// SLOT_BYTES, and stride() turns through every second angle when every one would not fit that.)
function slotsFor(n, bytes) { SLOTS = Math.max(SLOTS, Math.min(SLOT_MAX, n, Math.floor((n > FINE / 2 ? 2 : 1) * SLOT_BYTES / Math.max(1, bytes)))); return SLOTS; }
/*
 * Where the renderer paints (OP_P9_CARPAINT) an angle's mask is half the picture's size each way: the renderer stretches it
 * over the picture smoothed, the paint's edge a little softer only on the small turning picture, a quarter of the bytes.
 */
const MASK_DIV = 2;
const maskW = (S) => Math.ceil(S.w / MASK_DIV), maskH = (S) => Math.ceil(S.h / MASK_DIV);
/** The bytes one angle of set S takes (a slot, in the app and at the renderer); gpu: with its paint mask. */
const angleBytes = (S, gpu) => S.w * S.h * 4 + (gpu ? maskW(S) * maskH(S) * 4 : 0);
let paintOnGpu = false;       // the last car drawn had its paint done by the renderer (drawCar): stride() counts its masks
/*
 * A set of more than FINE angles (the side, every 2.5 degrees) is turned through all of them only where the renderer holds
 * them and the unit has SPARE bytes of memory free when the car is first drawn there; elsewhere through every second one.
 */
const FINE = 100, SPARE = 300 << 20;
let spare = null;
function stride(S) {
    if (S.frames.length <= FINE) return 1;
    if (!roomy()) return 2;
    if (S.frames.length * angleBytes(S, paintOnGpu) > 2 * SLOT_BYTES) return 2;      // every angle would not fit (slotsFor)
    if (spare == null) {
        spare = true;
        try { const m = /MemAvailable:\s+(\d+)/.exec(fs.readFileSync('/proc/meminfo', 'utf8')); if (m) spare = Number(m[1]) * 1024 >= SPARE; } catch (e) { /* not Linux: a PC */ }
    }
    return spare ? 1 : 2;
}
function slotGet(key) { const id = slots.get(key); if (id != null) { slots.delete(key); slots.set(key, id); } return id; }
function slotPut(key) {
    let id;
    if (slotFree.length) id = slotFree.pop();
    else if (slotNext < SLOTS) id = SLOT_BASE + slotNext++;
    else { const k = slots.keys().next().value; id = slots.get(k); slots.delete(k); }
    slots.set(key, id);
    return id;
}
const bad = new Set();      // pictures that could not be made: not asked for again
/*
 * Where the renderer colours the paint itself (OP_P9_CARPAINT, p96-renderd from 0.3.x): an angle's slot holds the picture as
 * rendered (grey paint) and its paint mask, picture id + MASK_OFF, made and sent once; a new paint or a lamp that comes on
 * costs nothing, the lamps lie over it as the indicators do. Every angle sent at the start, then a finger only points at
 * them (owner 2026-12-22: "sve laguje ... pogotovo u lights app").
 */
const MASK_OFF = 0x400, GPU_KEY = /\|sGD?$/, masks = new Set();
function* rawSlot(fr, S) {
    const v = yield* parts(fr, S), w = S.w, h = S.h, mw = maskW(S), mh = maskH(S), m = new Uint8Array(mw * mh * 4);
    // each mask pixel the average of the MASK_DIV x MASK_DIV picture pixels under it
    if (v.m) for (let y = 0; y < mh; y++) {
        for (let x = 0; x < mw; x++) {
            let t = 0, k = 0;
            for (let yy = y * MASK_DIV; yy < Math.min(h, (y + 1) * MASK_DIV); yy++) for (let xx = x * MASK_DIV; xx < Math.min(w, (x + 1) * MASK_DIV); xx++) { t += v.m[yy * w + xx]; k++; }
            const q = k ? Math.round(t / k) : 0, i = (y * mw + x) * 4;
            if (q) m[i] = m[i + 1] = m[i + 2] = m[i + 3] = q;
        }
        if ((y & 31) === 31) yield;
    }
    return { b: THIN ? thinRaw(new Uint8Array(v.b)) : new Uint8Array(v.b), m: m, mw: mw, mh: mh };
}
/** Asks for a small picture of an angle; it lands in a slot of its own. */
function askSlot(key, fr, S, paint, lit, hard, front, then) {
    if (bad.has(key)) return;
    const raw = GPU_KEY.test(key);
    bake.ask(key, () => (raw ? rawSlot(fr, S) : compose(fr, S, paint, lit, hard)), (px) => {
        const id = slotPut(key);
        if (raw) { REC.setImage(id, S.w, S.h, px.b); REC.setImage(id + MASK_OFF, px.mw, px.mh, px.m); masks.add(id); } else { REC.setImage(id, S.w, S.h, px); masks.delete(id); }
        held.set(id, { X: S, fr: fr });
        if (then) then(id);
    }, front, (e) => { bad.add(key); broken(e); });
}
/** A picture that cannot be made (a cut-off pack): said once in the report, the car stays as it is. */
function broken(e) { const t = 'a picture of the car: ' + (e && e.message ? e.message : e); if (!bake.live()) throw e; if (TROUBLE.indexOf(t) < 0 && TROUBLE.length < 8) TROUBLE.push(t); }
const toRenderer = (id) => { const U = uiLib(); return !!(U && U.upload && U.upload(id) && (!masks.has(id) || U.upload(id + MASK_OFF))); };
/** The renderer holds the whole turn, beside everything else on a page. */
const roomy = () => { const U = uiLib(); return !!(U && U.holds && U.holds() >= 200); };
/*
 * The other angles of the car on the page, nearest first, one after the other for as long as it is drawn: w { i, S, lsig,
 * paint, lit, hard, at: last drawn }. In a tool or a test one a frame, as no time passes there between two.
 */
let warming = null;
function warm(w) {
    const fr = w.S.frames, n = fr.length, st = stride(w.S), reach = Math.min(Math.floor(slotsFor(n / st, angleBytes(w.S, (w.lsig === 'G' || w.lsig === 'GD'))) * st / 2), Math.floor(n / 2));
    // the next ones either side, then all the way round in wide steps that get finer: a finger that turns it at once finds
    // a picture near its angle (owner 2026-12-09 03:12: let go, the car jumped to another side)
    for (const step of [0, 4, 2, 1]) for (let a = 1; a <= (step ? reach : Math.min(reach, 2 * st)); a++) for (const d of [a, -a]) {
        const j = (w.i + d + n) % n;
        if (j % st || (step && j % (step * st))) continue;
        const key = fr[j].b[0] + '|s' + w.lsig;
        if (slots.has(key) || bad.has(key)) {
            // its picture is there: the lights that change over it (an indicator, the cabin)
            const l = !bad.has(key) && (w.lights || []).find((b) => !lights.has(lightKey(b, fr[j])) && !bad.has(lightKey(b, fr[j])));
            if (!l) continue;
            askLight(l, fr[j], w.S, false, (L) => {
                if (!bake.live()) return;
                L.ids.forEach((id) => toRenderer(id));
                if (warming === w && Steady.now() - w.at < 2000) warm(w); else if (warming === w) warming = null;
            });
            return;
        }
        askSlot(key, fr[j], w.S, w.paint, w.lit, w.hard, false, (id) => {
            if (!bake.live()) return;
            const off = Math.abs(((j - w.i + n + n / 2) % n) - n / 2);
            if (off <= SEND_NEAR * st || roomy()) toRenderer(id);
            if (warming === w && Steady.now() - w.at < 2000) warm(w); else if (warming === w) warming = null;
        });
        return;
    }
    w.done = true;
}
/** The angle nearest to i whose picture is there, with the lights over it when one such is near: { id, j }, or null. */
function nearSlot(S, i, lsig, over) {
    const fr = S.frames, n = fr.length;
    let any = null;
    for (let a = 0; a <= n / 2; a++) for (const d of a ? [a, -a] : [0]) {
        const j = (i + d + n) % n, key = fr[j].b[0] + '|s' + lsig;
        if (!slots.has(key)) continue;
        if (over.every((b) => lights.has(lightKey(b, fr[j])))) return { id: slotGet(key), j: j };
        if (!any) any = { key: key, j: j, a: a };
        if (a > any.a + 2) return { id: slotGet(any.key), j: any.j };
    }
    return any ? { id: slotGet(any.key), j: any.j } : null;
}
/*
 * The picture of a turning car after the one on show (at = its angle, a picture there; -1: none): only one nearer to the
 * angle asked for, i, and only the way the finger turns it (dir +1 or -1, 0: either). While the angles are still being made
 * (slow on the head unit) the nearest one there was could lie on the far side of those made, so the car jumped back
 * against the finger, its lamps with it, up to 90 degrees off (owner 2026-12-09 05:10, F190). Without a better one the
 * one on show stays.
 */
function towards(S, i, at, dir, lsig, over) {
    const fr = S.frames, n = fr.length, c = nearSlot(S, i, lsig, over);
    if (at < 0 || !c || c.j === at) return c;
    const diff = (a, b) => ((((b - a) % n) + n + n / 2) % n) - n / 2, far = (j) => Math.abs(diff(j, i)), better = (j) => far(j) < far(at);
    if (better(c.j) && (!dir || Math.sign(diff(at, c.j)) === dir)) return c;
    // from i back to the one on show along the way the car turns: the first picture there is nearer than it
    const way = dir || Math.sign(diff(at, i)) || 1;
    let any = null;
    for (let k = 0; k < n; k++) {
        const j = (((i - way * k) % n) + n) % n;
        if (j === at) break;
        const key = fr[j].b[0] + '|s' + lsig;
        if (!slots.has(key) || !better(j)) continue;
        if (over.every((b) => lights.has(lightKey(b, fr[j])))) return { id: slotGet(key), j: j };
        if (!any) any = { key: key, j: j, k: k };
        if (k > any.k + 2) break;
    }
    if (any) return { id: slotGet(any.key), j: any.j };
    return { id: slotGet(fr[at].b[0] + '|s' + lsig), j: at };
}
/*
 * Lights that change (the indicators, the cabin's ambient light, the exhaust's tips) are not mixed into the car's picture:
 * each change threw every angle away, and the next one shown was whatever was left, often from another side (owner
 * 2026-12-09 00:51: Outside, Shows and Ambient blink and lag while they turn). They are pictures of their own laid over the
 * car that only add light (colour with alpha 0), cut to where the light is. One whose colour changes is three, red, green
 * and blue, each drawn as strong as the colour has it now: any colour, nothing made and nothing sent.
 *   a light b: { gs: groups, paint: [r, g, b, strength] (mixed in: an indicator) or null (three), half: at half the size }
 */
const LIGHT_BASE = 0x6a20d000, LIGHT_BYTES = 24 << 20, lights = new Map();   // key -> { ids, x, y, w, h, b }, oldest first
const lightFree = [];
let lightNext = 0, lightBytes = 0;
const AMB = /^(dash|frontDoors|rearDoors|pockets|handles|console|seatBacks|roof|bPillars)$/;
const lightKey = (b, fr) => fr.b[0] + '|l' + b.key;
function* lightOf(b, fr, S) {
    const n = S.w * S.h, sum = new Uint8Array(n);
    for (const g of b.gs) {
        const o = fr.o && fr.o[g] ? yield* blob(fr.o[g], S.w, 1) : null;
        if (!o) continue;
        for (let j = 0; j < n; j += PIECE * 4) { addPiece(o, sum, j, Math.min(n, j + PIECE * 4)); yield; }
    }
    let x0 = S.w, x1 = -1, y0 = S.h, y1 = -1;
    for (let y = 0; y < S.h; y++) for (let x = 0, i = y * S.w; x < S.w; x++, i++) if (sum[i] > 1) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return { pics: [], x: 0, y: 0, w: 0, h: 0 };
    yield;
    // a clear edge of one pixel round it, so a scaled picture ends in nothing
    const m = b.half ? 2 : 1;
    x0 = Math.floor(x0 / m) * m - m; y0 = Math.floor(y0 / m) * m - m;
    const w = Math.ceil((x1 + 1 - x0) / m) + 1, h = Math.ceil((y1 + 1 - y0) / m) + 1, c = b.paint, k = c ? (c[3] == null ? 1 : c[3]) : 1;
    const pics = (c ? [0] : [0, 1, 2]).map(() => new Uint8Array(w * h * 4));
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            let v = 0;
            for (let q = 0; q < m; q++) for (let r = 0; r < m; r++) { const xx = x0 + x * m + r, yy = y0 + y * m + q; if (xx >= 0 && yy >= 0 && xx < S.w && yy < S.h) v += sum[yy * S.w + xx]; }
            if (!v) continue;
            v /= m * m;
            const i = (y * w + x) * 4;
            if (c) for (let q = 0; q < 3; q++) pics[0][i + q] = Math.min(255, v * k * c[q] / 255); else for (let q = 0; q < 3; q++) pics[q][i + q] = v;
        }
        if (y % 32 === 31) yield;
    }
    return { pics: pics, x: x0, y: y0, w: w * m, h: h * m, pw: w, ph: h };
}
function addPiece(o, sum, j0, j1) { for (let j = j0; j < j1; j++) if (o[j]) sum[j] = Math.min(255, sum[j] + o[j]); }
function askLight(b, fr, S, front, then) {
    const key = lightKey(b, fr);
    if (bad.has(key) || lights.has(key)) return;
    bake.ask(key, () => lightOf(b, fr, S), (q) => {
        const size = q.pics.reduce((a, p) => a + p.length, 0);
        for (const old of lights) {
            if (lightBytes + size <= LIGHT_BYTES) break;
            lights.delete(old[0]); lightBytes -= old[1].size; old[1].ids.forEach((id) => lightFree.push(id));
        }
        const L = { ids: q.pics.map((p) => { const id = lightFree.length ? lightFree.pop() : LIGHT_BASE + lightNext++; REC.setImage(id, q.pw, q.ph, p); return id; }), x: q.x, y: q.y, w: q.w, h: q.h, size: size };
        lights.set(key, L); lightBytes += size;
        if (then) then(L);
    }, front, (e) => { bad.add(key); broken(e); });
}
/** The lights that change as they are now: turning ones (few, small) and those of a car at rest (each region its own). */
function lightsOf(over, set) {
    const turn = [], rest = [], add = (to, gs, c, paint, half) => { to.push({ key: gs.join('+') + (paint ? '|' + paint.join(',') : '') + (half ? '|h' : ''), gs: gs, c: c, paint: paint, half: half }); };
    const names = Object.keys(over).sort(), amb = names.filter((g) => AMB.test(g)), ind = names.filter((g) => /^ind/.test(g));
    if (ind.length) { add(turn, ind, null, over[ind[0]], false); add(rest, ind, null, over[ind[0]], false); }
    names.filter((g) => !AMB.test(g) && !/^ind/.test(g)).forEach((g) => { add(turn, [g], over[g], null, false); add(rest, [g], over[g], null, false); });
    if (amb.length) {
        const c0 = over[amb[0]], st = (c) => (c[3] == null ? 1 : c[3]), same = amb.every((g) => over[g][0] === c0[0] && over[g][1] === c0[1] && over[g][2] === c0[2] && Math.abs(st(over[g]) - st(c0)) < 0.01);
        if (same) { add(turn, amb, c0, null, true); add(rest, amb, c0, null, false); } else {
            // a wave through the cabin: region by region at rest, all of it in its middle colour while the car turns
            const all = (set.groups || amb).filter((g) => AMB.test(g)), m = [0, 0, 0];
            amb.forEach((g) => { for (let i = 0; i < 3; i++) m[i] += over[g][i] * st(over[g]) / all.length; });
            add(turn, all, m.concat([1]), null, true);
            amb.forEach((g) => add(rest, [g], over[g], null, false));
        }
    }
    return { turn: turn, rest: rest };
}
/** Draws light b of frame fr of set X over its picture; ox, oy: where the picture's corner is, r: page units a pixel. */
function drawLight(cv, b, fr, ox, oy, r) {
    const key = lightKey(b, fr), L = lights.get(key), U = uiLib();
    if (!L || !U) return;
    lights.delete(key); lights.set(key, L);
    if (b.paint) { L.ids.forEach((id) => cv.image(id, ox + L.x * r, oy + L.y * r, L.w * r, L.h * r)); return; }
    L.ids.forEach((id, i) => {
        for (let v = Math.min(3, b.c[i] / 255 * (b.c[3] == null ? 1 : b.c[3])); v > 0.004; v -= 1) U.faded(cv, Math.min(1, v), () => cv.image(id, ox + L.x * r, oy + L.y * r, L.w * r, L.h * r));
    });
}
const usedLights = new Map();     // key of a light -> { b, at, S }: the ones made ahead for the other angles
/*
 * A car comes in over FADE ms when its first picture is there, and a new paint goes over the old one (owner 2026-12-09 03:20:
 * nothing appears at once). arrive(place, there) -> how strong it is drawn now; nothing there yet: the page waits for it.
 */
const FADE = 350, came = {};
function arrive(place, there) {
    const U = uiLib(), t = Steady.now();
    if (!there) { came[place] = 0; if (U && U.look) U.look.loading = t; return 0; }
    if (came[place] === undefined || !bake.live()) { came[place] = 1; return 1; }
    if (came[place] === 0) came[place] = t;
    const p = came[place] === 1 ? 1 : Math.min(1, (t - came[place]) / FADE);
    if (p >= 1) came[place] = 1; else moved();
    return Math.max(0.02, p * (2 - p));
}
/** draw() at strength a. */
function shade(cv, a, draw) { const U = uiLib(); if (a >= 1 || !U || !U.faded) draw(); else U.faded(cv, a, draw); }
const last = {};                  // a place on the page -> what it showed last: kept until the next picture is there
const wanted = {};      // image id of a large set -> { sig, gen }: what the car at rest should show
function madeGet(sig) { const v = made.get(sig); if (v) { made.delete(sig); made.set(sig, v); } return v; }
function madePut(sig, px) {
    made.set(sig, px); madeBytes += px.length;
    while (made.size > MADE_MAX || madeBytes > MADE_BYTES) { const k = made.keys().next().value; madeBytes -= made.get(k).length; made.delete(k); }
}

/*
 * The floor's light as a picture: the same light as the 28 ellipses it replaces (each step f = 0.59 .. 1.67 of the
 * radii, the outer ones fainter: alpha 3 at the edge to 18 in the middle, laid over each other), worked out per pixel
 * and smooth, at half the screen's pixels (soft light, drawn scaled up). Kept by size and colour in FLOOR_IDS pictures.
 */
const FLOOR_F = 1.67, FLOOR_IDS = [0x6a20c4f0, 0x6a20c4f1, 0x6a20c4f2, 0x6a20c4f3], floors = new Map();   // key -> id
function floorAlpha(d) {
    // what the 28 steps leave at distance d (1 = the radii): 1 - the product of (1 - a / 255) of the steps over it,
    // with the steps' edges blended across their 0.04 so no ring shows
    let keep = 1;
    for (let i = 1; i <= 28; i++) {
        const f = 0.55 + i * 0.04, cover = Math.max(0, Math.min(1, (f - d) / 0.04 + 0.5));
        if (cover > 0) keep *= 1 - cover * (3 + 0.55 * (28 - i)) / 255;
    }
    return 1 - keep;
}
let FLOOR_LUT = null;
function floorImage(rxPx, ryPx, fc0) {
    // the colour in steps of 4: a light that follows the ambient colour makes a new picture only when it really moved
    const fc = [0, 1, 2].map((i) => Math.min(255, Math.round((fc0[i] || 0) / 4) * 4));
    const hw = Math.max(2, Math.round(rxPx * FLOOR_F * 1.02 / 2)), hh = Math.max(2, Math.round(ryPx * FLOOR_F * 1.02 / 2));
    const key = hw + 'x' + hh + '|' + fc.join(',');
    const had = floors.get(key);
    if (had != null) { floors.delete(key); floors.set(key, had); return had; }
    if (!FLOOR_LUT) { FLOOR_LUT = new Float32Array(257); for (let i = 0; i <= 256; i++) FLOOR_LUT[i] = floorAlpha(i / 256 * 1.8); }
    const w = hw * 2, h = hh * 2, px = new Uint8Array(w * h * 4), sx = FLOOR_F * 1.02 / hw, sy = FLOOR_F * 1.02 / hh;
    for (let yy = 0; yy < h; yy++) {
        const dy = (yy + 0.5 - hh) * sy;
        for (let xx = 0; xx < w; xx++) {
            const dx = (xx + 0.5 - hw) * sx, d = Math.sqrt(dx * dx + dy * dy);
            if (d >= 1.8) continue;
            const t = d / 1.8 * 256, i0 = Math.floor(t), a = FLOOR_LUT[i0] + (FLOOR_LUT[Math.min(256, i0 + 1)] - FLOOR_LUT[i0]) * (t - i0);
            const o = (yy * w + xx) * 4, A = a * 255;
            px[o] = fc[0] * a; px[o + 1] = fc[1] * a; px[o + 2] = fc[2] * a; px[o + 3] = A;
        }
    }
    let id;
    if (floors.size < FLOOR_IDS.length) id = FLOOR_IDS[floors.size];
    else { const k0 = floors.keys().next().value; id = floors.get(k0); floors.delete(k0); }
    floors.set(key, id);
    REC.setImage(id, w, h, px);
    return id;
}

/*
 * A lamp's light on the floor: one soft picture a colour, scaled to the pool. It was 20 see-through polygons of 40 points
 * for every lit lamp in every frame: a show with ten lamps on drew 200 of them 60 times a second.
 */
const POOL_IDS = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => 0x6a20c4e0 + i), POOL_W = 96, pools = new Map();     // colour -> id
function pool(cv, x, y, rx, ry, c, a) {
    const U = uiLib();
    if (!U || !U.faded || a < 0.02) return;
    const col = [0, 1, 2].map((i) => Math.min(255, Math.round((c[i] || 0) / 8) * 8)), key = col.join(',');
    let id = pools.get(key);
    if (id != null) pools.delete(key);
    else {
        if (pools.size < POOL_IDS.length) id = POOL_IDS[pools.size];
        else { const k0 = pools.keys().next().value; id = pools.get(k0); pools.delete(k0); }
        const px = new Uint8Array(POOL_W * POOL_W * 4), m = POOL_W / 2;
        for (let yy = 0; yy < POOL_W; yy++) for (let xx = 0; xx < POOL_W; xx++) {
            const d = Math.hypot(xx + 0.5 - m, yy + 0.5 - m) / (m - 1);
            if (d >= 1) continue;
            // what the 20 rings left: steps at 0.335 to 1 of the radius, each a little stronger towards the middle
            let keep = 1;
            for (let i = 1; i <= 20; i++) { const cover = Math.max(0, Math.min(1, (0.3 + i * 0.035 - d) / 0.035 + 0.5)); keep *= 1 - cover * (2 + (20 - i) * 2.4) / 255; }
            const A = 1 - keep, o = (yy * POOL_W + xx) * 4;
            px[o] = col[0] * A; px[o + 1] = col[1] * A; px[o + 2] = col[2] * A; px[o + 3] = 255 * A;
        }
        REC.setImage(id, POOL_W, POOL_W, px);
    }
    pools.set(key, id);
    U.faded(cv, Math.min(1, a), () => cv.image(id, x - rx, y - ry, rx * 2, ry * 2));
}

function frameFor(view, size, box, o) {
    const P = pack();
    if (P.none) return null;
    const pitch = view && view.pitch != null ? view.pitch : 70, sets = P.index.sets;
    // from above: nose up (o.up: a tall picture) or across; the cabin with its roof off (o.cabin)
    // o.low: from lower down (7 degrees up, the side set is 14), only the arc behind the car Exhaust turns through
    // (owner 2026-12-11: "jos malo spusti ugao da se ne gleda ovoliko odozgo"); a pack without it shows the side
    // o.cabin with view.elev: the cabin at a slant, roof cut away, from the nearest of the heights rendered (30, 45, 60, 75)
    const slant = o && o.cabin && view && view.elev != null ? ['cab30', 'cab45', 'cab60', 'cab75'].filter((n) => sets[n]) : [];
    const near = slant.length ? slant.reduce((a, b) => (Math.abs(+b.slice(3) - view.elev) < Math.abs(+a.slice(3) - view.elev) ? b : a)) : null;
    // o.set: a named set of large still views (hero, wheelFL ...) when the pack has it; without it the side set as ever
    const sname = (o && o.set && sets[o.set] && IMG_ID[o.set + 'L'] ? o.set : null) || near || (o && o.low && sets.low && pitch >= 35 ? 'low' : o && o.cabin && sets.cabin ? 'cabin' : pitch < 35 && o && o.up && sets.topv ? 'topv' : pitch < 35 && sets.top ? 'top' : 'side');
    const set = P.index.sets[sname];
    const yaw = ((((view && view.yaw) || 0) % 360) + 360) % 360;
    const st = stride(set.S || set.L), i = Math.round(yaw / (set.step * st)) * st % set.L.frames.length;
    let sz = size;
    if (!sz) sz = box && box.w >= set.L.w * 0.7 && (!box.h || box.h >= set.L.h * 0.7) ? 'L' : 'S';
    const F = { set: set[sz], fr: set[sz].frames[i % set[sz].frames.length], id: IMG_ID[sname + sz], elev: set.elev };
    // the small twin of the same angle (drawCar shows it while the car turns), a small car's too: without it a small car
    // had only its one sharp picture, made again for every angle, and while that was made the car stood at the angle
    // before while its lamps went on with the finger (owner 2026-12-10 08:22, Shows: "svetla se posebno okrecu")
    if (set.S && IMG_ID[sname + 'S']) F.small = { set: set.S, fr: set.S.frames[i % set.S.frames.length], id: IMG_ID[sname + 'S'] };
    return F;
}

/** Where drawCar puts a picture of set S in box (k: screen pixels per point), shared with the cabin pick below. */
function layout(S, box, k, o) {
    // one screen pixel per picture pixel; a picture bigger than the box is made smaller to fit it (and o.fit fills the
    // box, up to a third bigger), worked out here once per size, so the renderer still draws it pixel for pixel
    const fitK = Math.min((box.w * k) / S.w, (box.h * k) / S.h);
    let sc = o.fit ? Math.min(o.maxFit || 1.33, fitK) : Math.min(1, fitK);
    if (Math.abs(sc - 1) < 0.03) sc = 1;
    const pw = Math.max(1, Math.round(S.w * sc)), ph = Math.max(1, Math.round(S.h * sc)), q = pw / S.w;
    // the car stands with its middle at the box's middle (OS X leaves air above the roof)
    const x = Math.round((box.x + box.w / 2 - S.cx * q / k) * k) / k;
    const y = Math.round((box.y + box.h * 0.5 - S.cy * q / k + (o.lift || 0)) * k) / k;
    return { pw: pw, ph: ph, q: q, w: pw / k, h: ph / k, x: x, y: y };
}

function drawCar(cv, box, view, opts) {
    drawnAt = Steady.now();
    paintOnGpu = gpuPaint(cv);
    const o = opts || {}, k = cv.__zk || 1;
    const F = frameFor(view, o.size, { w: box.w * k, h: box.h * k }, o);
    if (!F) return { x: box.x, y: box.y, w: 0, h: 0, at: () => null };
    const S = F.set, fr = F.fr;
    let from = { X: S, fr: fr, lights: [] };       // the picture on show: its set, its angle, the lights over it
    const L0 = layout(S, box, k, o), pw = L0.pw, ph = L0.ph;
    let q = L0.q, w = L0.w, h = L0.h, x = L0.x, y = L0.y;
    // o.cam { z, on, x, y, e }: the camera goes to a point of the car (Health's wheel, owner 2026-12-23): the picture that
    // is there already, shown z times larger by the renderer about the point named `on`, that point brought e (0..1) of
    // the way to (x, y). Nothing is made again for it, so the move costs a frame what a still car costs.
    if (o.cam && o.cam.z) {
        const z = o.cam.z, ns = POINTS[o.cam.on] || [o.cam.on], pn = ns.filter((n) => fr.p[n])[0], p0 = pn ? fr.p[pn] : [S.cx, S.cy];
        const ax = x + p0[0] * q / k, ay = y + p0[1] * q / k, e = o.cam.e == null ? 1 : o.cam.e;
        const tx = o.cam.x == null ? ax : ax + (o.cam.x - ax) * e, ty = o.cam.y == null ? ay : ay + (o.cam.y - ay) * e;
        x = tx - p0[0] * q * z / k; y = ty - p0[1] * q * z / k; w *= z; h *= z; q *= z;
    }
    const gx = (fr.p.ground ? fr.p.ground[0] : S.cx) * q / k, gy = (fr.p.ground ? fr.p.ground[1] : S.cy) * q / k;
    // a small picture at the car's own scale (pixels per metre) about its own middle: its frame is not the large one's
    // shape (side: 420x201 against 839x372), so stretched into the large box the car went flat while it turned and long
    // again when it stopped (owner 2026-12-04 04:57)
    const put = (X) => { const r = S.pxm / X.pxm * q / k; return { r: r, x: x + S.cx * q / k - X.cx * r, y: y + S.cy * q / k - X.cy * r }; };
    // a point on the picture that is on show, which may be another angle than the one asked for while that one is made
    // (owner 2026-12-09 03:12, Shows: the lights and the car were not in one plane)
    const at = (name) => {
        const ns = POINTS[name] || [name], b = put(from.X);
        for (const n of ns) { const p = from.fr.p[n]; if (p) return { x: b.x + p[0] * b.r, y: b.y + p[1] * b.r, seen: !!p[2] }; }
        return null;
    };
    // the floor: light under the car, wider than it, fading out (OS X stands its cars on light)
    if (o.floor !== false) {
        // the floor's light turns with the page when it follows the ambient light (lib/ui.js tint)
        let fc = o.floor || [70, 210, 230];
        const U = uiLib();
        if (!o.floor && U && U.floorLight) fc = U.floorLight(fc);
        const g = { x: x + gx, y: y + gy };
        // o.floorOn: the light lies under that point of the car (Health's wheel), not under its middle
        if (o.floorOn) { const fp = at(o.floorOn); if (fp) g.x = fp.x; }
        const top = !SLANT.has(F.id);
        // o.spread [kx, ky]: a wider, taller pool of light (Exhaust's Home: under the values row too)
        const sp = o.spread || [1, 1];
        const rx = S.pxm * q / k * (top ? 1.9 : 2.9) * sp[0], ry = (top ? rx / sp[0] * 0.62 : rx / sp[0] * 0.36) * sp[1];
        // one picture, made once per size and colour (floorImage): it was 28 see-through ellipses of 64 points drawn
        // again every frame, the renderer blending the floor 28 times over while a finger turned the car (F107)
        const fl = floorImage(rx * k, ry * k, fc), ext = FLOOR_F * 1.02;
        // o.floorA: the floor's light at this strength (Health brings it up once its camera rests)
        // o.floorUnder: the pool lies along the car's own length, under its wheels (a shadow where the car touches a
        // light floor: one round pool under its middle reached out past the sills and looked like smoke)
        const hubs = o.floorUnder ? ['FL', 'FR', 'RL', 'RR'].map(at) : null;
        if (fl && hubs && hubs.every(Boolean)) {
            const mx = (hubs[0].x + hubs[1].x + hubs[2].x + hubs[3].x) / 4, my = (hubs[0].y + hubs[1].y + hubs[2].y + hubs[3].y) / 4, dx = g.x - mx, dy = g.y - my;
            const fx = (hubs[0].x + hubs[1].x) / 2 + dx, fy = (hubs[0].y + hubs[1].y) / 2 + dy, bx = (hubs[2].x + hubs[3].x) / 2 + dx, by = (hubs[2].y + hubs[3].y) / 2 + dy;
            shade(cv, o.floorA == null ? 1 : o.floorA, () => { for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) cv.image(fl, fx + (bx - fx) * t - rx * ext, fy + (by - fy) * t - ry * (ext + 0.5), rx * ext * 2, ry * ext * 2); });
        } else
        if (fl) shade(cv, o.floorA == null ? 1 : o.floorA, () => cv.image(fl, g.x - rx * ext, g.y - ry * ext, rx * ext * 2, ry * ext * 2));
    }
    // the paint (the theme's car colour unless the app names one) and the lamp clusters lit, mixed into the picture
    const paint = o.colour || themePaint();
    const lit = {}, lamps = o.lamps || {};
    Object.keys(lamps).forEach((fn) => {
        const c = lamps[fn];
        (LAMPS[fn] || []).forEach((pn) => {
            let g = GROUP_OF[pn];
            if (g && S.groups && S.groups.indexOf(g) < 0) g = OLD_GROUP[g] || g;
            if (!g || (fn === 'rearFog' && o.oneRearFog && pn === 'fogRR')) return;
            // no rear fog pass yet: not the tail lights' pass (that is a different lamp); drawn on the boot lid below
            if (fn === 'rearFog' && !(S.groups && S.groups.indexOf('fogRL') >= 0)) return;
            const rc = REAR[pn] || fn === 'rearFog' || fn === 'brake' ? [255, 34, 30, c[3] == null ? 1 : c[3]] : c;
            const was = lit[g];
            if (!was || (rc[3] == null ? 1 : rc[3]) > (was[3] == null ? 1 : was[3])) lit[g] = rc;
            // a lamp's own pass is a small light: twice as strong, so a lit lamp reads as lit at a glance
            if (lit[g] === rc && S.groups && S.groups.indexOf('lowL') >= 0) lit[g] = rc.slice(0, 3).concat([(rc[3] == null ? 1 : rc[3]) * 4]);
        });
    });
    if (o.tips) lit.tips = o.tips;
    // groups lit by name as they are (the cabin's ambient regions: dash, frontDoors, rearDoors, pockets, handles,
    // console, seatBacks, bPillars)
    Object.keys(o.lit || {}).forEach((g) => { if (o.lit[g]) lit[g] = o.lit[g]; });
    // the lights that change lie over the picture (lightsOf); a picture from above, or without its small twin, has them in it
    const over = {}, split = SLANT.has(F.id) && !!F.small;
    const allLit = Object.assign({}, lit);
    // the renderer colours the paint: every lamp lies over the car, so a turn's pictures are the same whatever is lit
    const gpu = split && gpuPaint(cv);
    if (split) Object.keys(lit).forEach((g) => { if (gpu || AMB.test(g) || /^ind/.test(g) || g === 'tips') { over[g] = lit[g]; delete lit[g]; } });
    { const U = uiLib(); THIN = !!(U && U.look && U.look.black && U.look.day); }
    const dk = THIN ? 'D' : '';
    const sig = fr.b[0] + '|' + pw + 'x' + ph + '|' + paint.join(',') + '|' + JSON.stringify(lit) + dk;
    const lsig = '|' + paint.join(',') + '|' + JSON.stringify(lit) + dk, now = Steady.now(), ssig = gpu ? 'G' + dk : lsig;
    const kp = [paint[0] / 255 * K_PAINT, paint[1] / 255 * K_PAINT, paint[2] / 255 * K_PAINT];
    // while it turns (a finger, carried on, a tour) the small picture of the same angle stands in, drawn at full size by
    // the renderer: a quarter of the work per angle (owner 2026-12-03 22:30: Exhaust, Health and Lights "ekstremno
    // laguju" on the head unit); the sharp one is made once it rests
    const yawNow = view && view.yaw != null ? Math.round(view.yaw * 10) : 0, mv = moving[F.id] || (moving[F.id] = { yaw: yawNow, until: 0 });
    if (mv.yaw !== yawNow) { mv.dir = Math.sign(((((yawNow - mv.yaw) % 3600) + 5400) % 3600) - 1800); mv.yaw = yawNow; mv.until = now + 350; }
    const turning = now < mv.until && !!F.small;
    let drawId = F.id;
    const hard = !SLANT.has(F.id), sS = F.small && F.small.set, at0 = sS ? sS.frames.indexOf(F.small.fr) : 0;
    const LT = split ? lightsOf(over, sS) : { turn: [], rest: [] };
    LT.turn.forEach((b) => usedLights.set(b.key, { b: b, at: now, S: sS }));
    if (warmSig.sig !== lsig) { warmSig.sig = lsig; warmSig.since = now; }
    // nothing is made in here (bake): the nearest picture there is stands in until the right one comes
    const want = (b, f, X) => askLight(b, f, X, true, () => bake.wake());
    if (!turning && shown[F.id] !== sig) {
        // the sharp one, one at a time: while it is made only the newest wish is remembered
        const id = F.id;
        wanted[id] = { sig: sig, fr: fr, w: pw, h: ph, gen: function* () { const px = yield* compose(fr, S, paint, lit, hard); return pw === S.w && ph === S.h ? px : yield* resize(px, S.w, S.h, pw, ph); } };
        let W = null;
        bake.ask('sharp' + id, () => { W = wanted[id]; return W.gen(); }, (px) => {
            REC.setImage(id, W.w, W.h, px);
            held.set(id, { X: S, fr: W.fr });
            shown[id] = W.sig; shown[id + '|px'] = px; shown[id + '|fr'] = W.fr;
            bake.wake();
        }, true, (e) => { shown[id] = W.sig; broken(e); });
    }
    let strength = 1, under = null, blend = null;
    if (F.small) {
        const place = Math.round(box.x) + ',' + Math.round(box.y) + ',' + Math.round(box.w), sharp = !turning && shown[F.id] === sig;
        if (sharp) LT.rest.forEach((b) => want(b, fr, S));
        if (sharp && LT.rest.every((b) => lights.has(lightKey(b, fr)))) from.lights = LT.rest;
        else if (sharp) { from.lights = LT.turn; from.lx = sS; from.lfr = F.small.fr; LT.turn.forEach((b) => want(b, F.small.fr, sS)); }
        else {
            const key = F.small.fr.b[0] + '|s' + ssig;
            slotsFor(sS.frames.length / stride(sS), angleBytes(sS, gpu));
            LT.turn.forEach((b) => want(b, F.small.fr, sS));
            if (!slots.has(key)) askSlot(key, F.small.fr, sS, paint, lit, hard, true, () => bake.wake());
            // the picture on show, when it is a turning one still there: the next one only nearer and the finger's way
            const L1 = last[place], j1 = L1 && L1.from && L1.from.X === sS ? sS.frames.indexOf(L1.from.fr) : -1;
            const on = j1 >= 0 && slots.get(sS.frames[j1].b[0] + '|s' + ssig) === L1.drawId ? j1 : -1;
            const near = towards(sS, at0, on, mv.dir || 0, ssig, LT.turn);
            if (near) { drawId = near.id; from = { X: sS, fr: sS.frames[near.j], lights: LT.turn }; }
            // the picture shown last, or the sharp one of another angle, only when no turning picture is near: with the
            // fade below in between, a car at rest waiting for its sharp picture showed the last one drawn instead of the
            // nearest, an angle behind
            // (as the angle that picture holds now: its slot may have been given to another angle since)
            else if (last[place] && REC.imageById.has(last[place].drawId)) {
                const hd = held.get(last[place].drawId);
                drawId = last[place].drawId; from = hd ? { X: hd.X, fr: hd.fr, lights: [] } : Object.assign({}, last[place].from, { lights: [] });
            }
            // the sharp picture of another angle: it counts as that angle
            else if (shown[F.id + '|fr']) from = { X: S, fr: shown[F.id + '|fr'], lights: [] };
            // between two angles the next one fades in over the one on show, as far as the car is between them (owner
            // 2026-12-11: "kada se sami rotiraju ... laguju, kao da imaju frame skip"): turning on its own at 20 degrees a
            // second the picture changed only 8 times a second, 4 where every second angle is used
            if (near && turning) {
                const n = sS.frames.length, st = stride(sS), yv = ((((view && view.yaw) || 0) % 360) + 360) % 360;
                const fp = yv / (360 / n) / st, i0 = (Math.floor(fp) * st) % n, i1 = (i0 + st) % n, f = fp - Math.floor(fp);
                if ((near.j === i0 || near.j === i1) && f > 0.02 && f < 0.98) {
                    const other = near.j === i0 ? i1 : i0, ko = sS.frames[other].b[0] + '|s' + ssig;
                    if (slots.has(ko)) blend = { id: slotGet(ko), from: { X: sS, fr: sS.frames[other], lights: [] }, a: near.j === i0 ? f : 1 - f };
                }
            }
            if (turning) moved();
        }
        strength = arrive(place, REC.imageById.has(drawId));
        // another paint: the picture on show stays under the new one while that comes in
        const L0 = last[place], col = paint.join(), fresh = from.X === S ? shown[F.id] === sig : slots.get(from.fr.b[0] + '|s' + ssig) === drawId;
        if (L0 && L0.col !== col && fresh && bake.live() && REC.imageById.has(L0.drawId) && L0.drawId !== drawId) L0.over = { drawId: L0.drawId, from: L0.from, at: now };
        const ov = L0 && L0.over && now - L0.over.at < FADE ? L0.over : null;
        if (ov) { under = ov; strength = Math.max(0.02, (now - ov.at) / FADE); moved(); }
        last[place] = { drawId: drawId, from: from, col: fresh ? col : L0 ? L0.col : col, over: ov };
    }
    // the lamps go where the car on show is: the sharp picture holds the angle it was last made for
    if (drawId === F.id && held.has(F.id) && held.get(F.id).fr !== from.fr) from = { X: held.get(F.id).X, fr: held.get(F.id).fr, lights: [] };
    if (o.warm !== false && F.small && now - warmSig.since >= WARM_STILL) {
        // an indicator is dark half the time: the lights of the last seconds count
        const ahead = [];
        usedLights.forEach((u, k2) => { if (now - u.at > 5000) usedLights.delete(k2); else if (u.S === sS) ahead.push(u.b); });
        const lkey = ahead.map((b) => b.key).sort().join('|');
        let w = warming;
        if (!w || w.S !== sS || w.lsig !== ssig || w.lkey !== lkey || !bake.live()) w = warming = { i: at0, S: sS, lsig: ssig, lkey: lkey, lights: ahead, paint: paint, lit: lit, hard: hard, at: now, start: true };
        if (w.i !== at0) { w.i = at0; if (w.done) { w.done = false; w.start = true; } }
        // the ones it comes to next are with the renderer before it gets there, two a frame
        if (bake.live()) for (let a = 1, k2 = 0; a <= Math.min(SEND_NEAR * stride(sS), sS.frames.length / 2) && k2 < 2; a++) for (const d of [a, -a]) {
            const id = slots.get(sS.frames[(at0 + d + sS.frames.length) % sS.frames.length].b[0] + '|s' + ssig);
            if (id != null && toRenderer(id)) k2++;
        }
        w.at = now;
        if (w.start) { w.start = false; warm(w); }
    }
    if (o.cabin && o.spin != null && !SLANT.has(F.id)) {
        // the cabin seen from straight above turns in the picture's plane: the same picture, turned (Ambient, owner
        // 2026-12-01 22:04: "model mora da moze da se rotira prstom"), in 2 degree steps, kept like the others
        const ang = Math.round((((o.spin % 360) + 360) % 360) / 2) * 2, ra = ang * Math.PI / 180;
        const bw = Math.abs(pw * Math.cos(ra)) + Math.abs(ph * Math.sin(ra)), bh = Math.abs(pw * Math.sin(ra)) + Math.abs(ph * Math.cos(ra));
        const sf = Math.min(1, (box.w * k) / bw, (box.h * k) / bh), dw = Math.max(1, Math.round(bw * sf)), dh = Math.max(1, Math.round(bh * sf));
        const rsig = sig + '|r' + ang + '|' + dw + 'x' + dh, RID = F.id + 0x100;
        if (shown[RID] !== rsig) {
            let rot = madeGet(rsig);
            if (!rot) { const base = shown[F.id] === sig && shown[F.id + '|px']; if (base) { rot = rotate(base, pw, ph, ang, sf, dw, dh); madePut(rsig, rot); } }
            if (rot) { REC.setImage(RID, dw, dh, rot); shown[RID] = rsig; }
        }
        if (shown[RID] === rsig) {
            const cxp = x + w / 2, cyp = y + h / 2;
            cv.image(RID, cxp - dw / k / 2, cyp - dh / k / 2, dw / k, dh / k);
            return { x: cxp - dw / k / 2, y: cyp - dh / k / 2, w: dw / k, h: dh / k, at: () => null };
        }
    }
    // o.dots (Lights' Shows on the see-through cabin, owner 2026-12-02 02:56: the 2D car did it right): the lamps as the
    // 2D drawing showed them, a halo with a hot centre at every lamp of each lit function, the far side fainter, so the
    // whole show reads from above at once; their light on the floor too
    const dotsOf = (fn) => (DOTS[fn] || []).concat(fn === 'rearFog' && !o.oneRearFog ? ['taillight_r.001'] : [], !o.cabin && DOTS_ROOF[fn] ? DOTS_ROOF[fn] : []);
    const dotAt = (name) => {
        if (name === 'fogL' || name === 'fogR') {
            // the front fogs sit in the bumper's outer intakes, about 0.35 m under the headlights (until the slanted
            // sets get their own fog passes)
            const h = at(name === 'fogL' ? 'headlight_l' : 'headlight_r');
            return h ? { x: h.x, y: h.y + S.pxm * q / k * 0.35 * Math.cos((F.elev || 45) * Math.PI / 180), seen: h.seen } : null;
        }
        return at(name);
    };
    if (o.dots) {
        const gy0 = y + gy, rp = S.pxm * q / k;
        Object.keys(o.dots).forEach((fn) => dotsOf(fn).forEach((nm) => {
            const p = dotAt(nm), c0 = o.dots[fn];
            if (!p || !c0) return;
            const red = /^(taillight|brakelight)/.test(nm) || fn === 'brake' || fn === 'rearFog';
            const c = red ? [255, 34, 30] : c0, a = Math.min(1, c0[3] == null ? 1 : c0[3]);
            if (a < 0.03 || !o.pools) return;
            const rx = rp * (fn === 'high' ? 1.1 : /^ind/.test(fn) ? 0.5 : 0.75), ry = rx * 0.32, py = gy0 + (p.y - gy0) * 0.15;
            pool(cv, p.x, py, rx, ry, c, a * (p.seen ? 1 : 0.5));
        }));
    }
    // o.pools (Lights' Shows, owner 2026-12-02 02:16: the preview must show what the show does): each lit lamp throws its
    // light on the floor: white in front, red behind, amber at an indicator, drawn under the car so the flow of a show
    // reads at a glance from any side
    if (o.pools) {
        const gy0 = y + gy, rp = S.pxm * q / k;
        Object.keys(allLit).forEach((g) => {
            const p = at('L:' + g), c = allLit[g];
            if (!p || /^(dash|frontDoors|rearDoors|pockets|handles|console|seatBacks|roof|bPillars|tips)$/.test(g)) return;
            const a = Math.min(1, (c[3] == null ? 1 : c[3]) / 2), big = /^(high|low)/.test(g) ? 1.25 : /^ind/.test(g) ? 0.6 : 0.85;
            const rx = rp * big, ry = rx * 0.32, px = p.x, py = gy0 + (p.y - gy0) * 0.15;
            pool(cv, px, py, rx * 1.05, ry * 1.05, c, a);
        });
    }
    {
        const body = (id, f) => {
            if (id !== F.id && F.small) {
                const a = put(f.X), bw = f.X.w * a.r, bh = f.X.h * a.r;
                if (!(masks.has(id) && rnd().carpaint(cv, id, id + MASK_OFF, a.x, a.y, bw, bh, kp))) cv.image(id, a.x, a.y, bw, bh);
            } else cv.image(id, x, y, w, h);
        };
        if (under) body(under.drawId, under.from);
        shade(cv, strength, () => body(drawId, from));
        if (blend && REC.imageById.has(blend.id)) shade(cv, strength * blend.a, () => body(blend.id, blend.from));
        const b = put(from.lx || from.X);
        shade(cv, under ? 1 : strength, () => from.lights.forEach((l) => drawLight(cv, l, from.lfr || from.fr, b.x, b.y, b.r)));
    }
    Object.assign(lit, allLit);
    // what glows over it: a soft bloom on each lit lamp (its light is in the picture already), tyres, marks
    const r0 = S.pxm * q / k * 0.09;
    const glow = (p, c, a, core) => {
        if (!p) return;
        // a lamp out of sight gives no bloom: hidden behind the car it floated in the air beside it (owner 2026-12-01
        // 23:46); its light on the body is in the rendered pass already
        const f = (p.seen ? 1 : core ? 0.3 : 0) * (a == null ? 1 : a);
        if (f < 0.03) return;
        // a real lamp is a small hot centre with a short halo, not a wide haze (owner 2026-12-02 02:19: "mutno sve")
        [[1.7, 0.1], [1.05, 0.26], [0.6, 0.5]].forEach(([m, al]) => cv.circle(p.x, p.y, r0 * m, [c[0], c[1], c[2], Math.round(255 * al * f)]));
        if (core) cv.circle(p.x, p.y, r0 * 0.32, [255, Math.min(255, c[1] + 120), Math.min(255, c[2] + 110), Math.round(240 * f)]);
    };
    // with a rendered pass per lamp the light is in the picture where the lamp is: no bloom over it (the lamps' points
    // are the middle of each unit's whole mesh and put a bloom beside the lamp)
    const perLamp = !!(S.groups && S.groups.indexOf('lowL') >= 0);
    if (!perLamp) Object.keys(lamps).forEach((fn) => {
        const c = lamps[fn];
        (LAMPS[fn] || []).forEach((pn) => {
            if (fn === 'rearFog' && o.oneRearFog && pn === 'fogRR') return;
            const rc = REAR[pn] || fn === 'rearFog' || fn === 'brake' ? [255, 40, 36, c[3]] : c;
            glow(at(pn), rc, (rc[3] == null ? 1 : rc[3]) * 0.6, false);
        });
    });
    // per lamp passes: a soft bloom where each lit lamp's light is brightest in its pass (packed as L:<group>)
    if (perLamp) Object.keys(lit).forEach((g) => {
        const p = at('L:' + g), c = lit[g];
        // a lit lamp: its hot centre where its pass is brightest, as bright as a lamp at night in a show (o.pools); only
        // where the lamp itself faces us (a pass also lights the body round the corner: its centre then floats beside
        // the car)
        const own = at(g), faces = !!(p && p.seen && (!own || own.seen));
        // elsewhere the rendered pass is the lamp: no circles over it, they read as a blur (02:19)
        // (the cabin's ambient groups are lines of light, not lamps: no hot centre on them)
        if (p && faces && o.pools && !AMB.test(g)) glow(p, c, c[3] == null ? 1 : c[3], true);
    });
    // the rear fog light is the inner light on the boot lid (owner 2026-12-02 00:30), left only unless both are coded:
    // until the pack has its own pass, its light drawn there, a bright red over the tail lights (02:19: it showed
    // nothing, the tail lights were lit anyway)
    if (lamps.rearFog && !(S.groups && S.groups.indexOf('fogRL') >= 0)) {
        const c = lamps.rearFog, a = c[3] == null ? 1 : c[3];
        ['taillight_l.001'].concat(o.oneRearFog ? [] : ['taillight_r.001']).forEach((pn) => {
            const fp = fr.p[pn];
            if (!fp || !fp[2]) return;
            const p = { x: x + fp[0] * q / k, y: y + fp[1] * q / k, seen: true };
            // a small hot lamp with a short red halo, not a ball
            cv.circle(p.x, p.y, r0 * 0.75, [255, 30, 24, Math.round(80 * Math.min(1, a))]);
            cv.circle(p.x, p.y, r0 * 0.4, [255, 40, 30, Math.round(230 * Math.min(1, a))]);
            cv.circle(p.x, p.y, r0 * 0.2, [255, 190, 180, Math.round(240 * Math.min(1, a))]);
        });
    }
    if (o.dots) Object.keys(o.dots).forEach((fn) => dotsOf(fn).forEach((nm) => {
        const p = dotAt(nm), c0 = o.dots[fn];
        if (!p || !c0) return;
        const red = /^(taillight|brakelight)/.test(nm) || fn === 'brake' || fn === 'rearFog';
        const c = red ? [255, 34, 30] : c0, a = Math.min(1, c0[3] == null ? 1 : c0[3]) * (p.seen ? 1 : 0.4);
        if (a < 0.03) return;
        // as big against the car as the 2D drawing's glows (24, 14 and 8 px round a 4 px centre on a 4.7 m car)
        [[4.2, 0.12], [2.4, 0.28], [1.35, 0.55]].forEach(([m, al]) => cv.circle(p.x, p.y, r0 * m, [c[0], c[1], c[2], Math.round(255 * al * a)]));
        cv.circle(p.x, p.y, r0 * 0.65, [255, red ? 200 : 255, red ? 190 : 255, Math.round(240 * a)]);
    }));
    Object.keys(o.tyres || {}).forEach((wn) => glow(at(wn), o.tyres[wn], 0.9, true));
    (o.mark || []).forEach((m) => glow(at(m[0]), m[1] || [80, 220, 255], m[2], true));
    // off: how many degrees the picture shown is from the view asked for; shown: its own angle; dark: a light over it is not
    // there yet; picFr: the angle the picture drawn holds, lampFr: the one the lamps were put on (the same, or the lamps float
    // beside the car) (tests)
    const fi = from.X.frames ? from.X.frames.indexOf(from.fr) : -1, n0 = from.X.frames ? from.X.frames.length : 1, yw = view && view.yaw ? view.yaw : 0;
    const off = Math.abs((((fi * 360 / n0 - yw) % 360) + 540) % 360 - 180);
    if (TP && fi >= 0) TP.behind(off);
    return { picFr: held.get(drawId) ? held.get(drawId).fr : null, lampFr: from.fr, off: off, shown: fi * 360 / n0, dark: !!(from.lights.length < LT.turn.length || from.lights.some((l) => !lights.has(lightKey(l, from.lfr || from.fr)))), x: x, y: y, w: w, h: h, at: at };
}

/**
 * A finger turns the car (OS X: every model turns): down(x, y), move(x, y), up() from the app's touch handler, and
 * view(t) each frame. Let go, it carries on and slows; after `rest` ms untouched it drifts back to `home` slowly.
 */
function moved() { const U = uiLib(); if (U && U.motion) U.motion(); }
function Turner(home, opts) {
    const o = opts || {}, h = Object.assign({ yaw: 30, pitch: 18, roll: 0 }, home || {});
    const st = { yaw: h.yaw, pitch: h.pitch, vy: 0, drag: null, held: 0, last: 0 };
    const maxP = o.maxPitch == null ? 75 : o.maxPitch, minP = o.minPitch == null ? 0 : o.minPitch, rest = o.rest == null ? 8000 : o.rest;
    // o.yawSpan: the car turns only so far either side of home (Exhaust: 21, about 40 degrees behind the car)
    const span = o.yawSpan, clampY = (y) => { if (span == null) return y % 360; const d = ((y - h.yaw + 540) % 360) - 180; return h.yaw + Math.max(-span, Math.min(span, d)); };
    return {
        down(x, y, t) { st.drag = { x: x, y: y, t: t || Steady.now() }; st.vy = 0; st.tour = null; },
        move(x, y, t) {
            const d = st.drag; if (!d) return;
            t = t || Steady.now();
            const dt = Math.max(1, t - d.t), dx = x - d.x, dy = y - d.y;
            st.yaw = clampY(st.yaw + dx * 0.45);
            st.pitch = Math.max(minP, Math.min(maxP, st.pitch - dy * 0.3));
            st.vy = st.vy * 0.5 + (dx * 0.45 / dt * 1000) * 0.5;
            st.drag = { x: x, y: y, t: t };
        },
        up(t) { const d = st.drag; if (!d) return; t = t || Steady.now(); if (t - d.t > 120) st.vy = 0; st.vy = Math.max(-720, Math.min(720, st.vy)); st.drag = null; st.held = t; },
        dragging() { return !!st.drag; },
        view(t) {
            t = t || Steady.now();
            const dt = st.last ? Math.min(0.1, (t - st.last) / 1000) : 0;
            st.last = t;
            if (!st.drag) {
                const ny = clampY(st.yaw + st.vy * dt);
                if (span != null && Math.abs(ny - (st.yaw + st.vy * dt)) > 1e-6) st.vy = 0;
                st.yaw = ny;
                st.vy *= Math.pow(0.08, dt);
                if (o.tour && span == null && Math.abs(st.vy) < 2 && t - st.held > rest) {
                    // o.tour (owner 2026-12-01 23:48): left alone for `rest` ms, it turns once all the way round from
                    // where it stands, easing in and out, then waits again (it never swings back to a pose of its own)
                    if (!st.tour) st.tour = { from: st.yaw, t0: t };
                    const p = Math.min(1, (t - st.tour.t0) / o.tour), e = p * p * (3 - 2 * p);
                    st.yaw = (st.tour.from + 360 * e) % 360;
                    if (p >= 1) { st.tour = null; st.held = t; }
                } else if (!o.tour && Math.abs(st.vy) < 2 && t - st.held > rest) {
                    const dy = ((h.yaw - st.yaw + 540) % 360) - 180;
                    st.yaw += dy * Math.min(1, dt * 0.8); st.pitch += (h.pitch - st.pitch) * Math.min(1, dt * 0.8);
                }
            }
            // a car that turns on its own (carried on, drifting home, its tour) asks for 60 a second (UI frameFps)
            if (st.drag || Math.abs(st.yaw - (st.pyaw == null ? st.yaw : st.pyaw)) > 0.05 || Math.abs(st.pitch - (st.ppitch == null ? st.pitch : st.ppitch)) > 0.05) moved();
            st.pyaw = st.yaw; st.ppitch = st.pitch;
            return { yaw: st.yaw, pitch: st.pitch, roll: 0 };
        },
        set(v) { if (v.yaw != null) st.yaw = v.yaw; if (v.pitch != null) st.pitch = v.pitch; },
    };
}

/*
 * The car from straight above, nose up, turned by any angle, with its wheels in sight (Datalog's Drift, owner 2026-12-08:
 * "moze li ovde da bude nas 3d model auta i da napravis ovako tockove da skrecu i da budu vidljivi"). The body hides the
 * wheels from above, so the picture is see-through over the four arches and the wheels are drawn under it, the front ones
 * turned as the driver steers.
 *
 *   turnedCar(cv, cx, cy, len, deg, steer, o)   len: its length on the page; deg and steer: + to the left;
 *                                               o.front, o.rear: the colour round the wheels; o.paint as drawCar's colour
 * Returns false when the car pack is not there (the caller draws its own car). The picture is turned in whole degrees, each
 * kept in the renderer (TURNED of them, the one used longest ago goes first), at most one made every TURN_GAP ms: between
 * two the last one stays, and the wheels are drawn at the angle it has, so they never come off the car.
 */
const CAR_M = 4.71, TYRE_M = [0.25, 0.68], ARCH_M = [0.27, 0.43], TURNED = 24, TURNED_BASE = 0x6a20c600, TURN_GAP = 30;
const turned = new Map(), turnedLast = {};       // key -> { id, w, h }; per size: what was drawn last
let turnedAt = 0, turnedBase = null;                           // the body at the last size: { sig, w, h, px }
/** The body from above at pw x ph, see-through over the arches. */
function archedBody(F, paint, pw, ph) {
    const S = F.set, px = atOnce(compose(F.fr, S, paint, {}, true)), m = S.pxm;
    ['FL', 'FR', 'RL', 'RR'].forEach((n) => {
        const p = F.fr.p[POINTS[n][0]];
        if (!p) return;
        const rx = ARCH_M[0] * m, ry = ARCH_M[1] * m;
        for (let y = Math.max(0, Math.floor(p[1] - ry)); y < Math.min(S.h, p[1] + ry); y++) for (let x = Math.max(0, Math.floor(p[0] - rx)); x < Math.min(S.w, p[0] + rx); x++) {
            const dx = (x + 0.5 - p[0]) / rx, dy = (y + 0.5 - p[1]) / ry, d = Math.pow(dx * dx * dx * dx + dy * dy * dy * dy, 0.25);
            if (d >= 1) continue;
            // a soft edge, then a fifth of the body left, so the arch still reads
            const f = 1 - 0.8 * Math.min(1, (1 - d) / 0.22), o = (y * S.w + x) * 4;
            px[o] *= f; px[o + 1] *= f; px[o + 2] *= f; px[o + 3] *= f;
        }
    });
    return pw === S.w && ph === S.h ? px : atOnce(resize(px, S.w, S.h, pw, ph));
}
/** src turned clockwise by deg round its middle into dw x dh, only the pixels the car covers worked out. */
function spin(src, sw, sh, deg, dw, dh) {
    const out = new Uint8Array(dw * dh * 4), a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), X = sw - 1, Y = sh - 1, row = sw * 4;
    for (let y = 0, o = 0; y < dh; y++) {
        const dy = y + 0.5 - dh / 2;
        let fx = (0.5 - dw / 2) * ca + dy * sa + sw / 2 - 0.5, fy = -(0.5 - dw / 2) * sa + dy * ca + sh / 2 - 0.5;
        for (let x = 0; x < dw; x++, o += 4, fx += ca, fy -= sa) {
            if (fx < 0 || fy < 0 || fx >= X || fy >= Y) continue;
            const x0 = fx | 0, y0 = fy | 0, i = y0 * row + x0 * 4, j = i + row;
            if (!(src[i + 3] | src[i + 7] | src[j + 3] | src[j + 7])) continue;
            const tx = fx - x0, ty = fy - y0, d = tx * ty, c = ty - d, b = tx - d, e = 1 - tx - c;
            out[o] = src[i] * e + src[i + 4] * b + src[j] * c + src[j + 4] * d;
            out[o + 1] = src[i + 1] * e + src[i + 5] * b + src[j + 1] * c + src[j + 5] * d;
            out[o + 2] = src[i + 2] * e + src[i + 6] * b + src[j + 2] * c + src[j + 6] * d;
            out[o + 3] = src[i + 3] * e + src[i + 7] * b + src[j + 3] * c + src[j + 7] * d;
        }
    }
    return out;
}
function turnedCar(cv, cx, cy, len, deg, steer, opts) {
    drawnAt = Steady.now();
    const o = opts || {}, k = cv.__zk || 1;
    if (!hasSet('topv')) return false;
    const want = len * k, small = frameFor({ yaw: 0, pitch: 0 }, 'S', null, { up: true });
    const F = want <= CAR_M * small.set.pxm ? small : frameFor({ yaw: 0, pitch: 0 }, 'L', null, { up: true });
    const S = F.set, q = want / (CAR_M * S.pxm), pw = Math.max(1, Math.round(S.w * q)), ph = Math.max(1, Math.round(S.h * q));
    const paint = o.paint || themePaint(), size = pw + 'x' + ph, sig = size + '|' + paint.join(','), now = Steady.now();
    let ang = Math.round(deg || 0) % 360, key = sig + '|' + ang, T = turned.get(key);
    const last = turnedLast[size];
    if (!T && last && last.sig === sig && turned.get(last.key) && now - turnedAt < TURN_GAP) { key = last.key; ang = last.ang; T = turned.get(key); moved(); }
    if (T) { turned.delete(key); turned.set(key, T); } else {
        if (!turnedBase || turnedBase.sig !== sig) turnedBase = { sig: sig, px: archedBody(F, paint, pw, ph) };
        const r = ang * Math.PI / 180, c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r)), w = Math.ceil(pw * c + ph * s) + 2, h = Math.ceil(pw * s + ph * c) + 2;
        let id = TURNED_BASE + turned.size;
        if (turned.size >= TURNED) { const k0 = turned.keys().next().value; id = turned.get(k0).id; turned.delete(k0); }
        REC.setImage(id, w, h, spin(turnedBase.px, pw, ph, -ang, w, h));
        T = { id: id, w: w, h: h };
        turned.set(key, T);
        turnedAt = now;
    }
    turnedLast[size] = { sig: sig, key: key, ang: ang };
    const a = -ang * Math.PI / 180, u = S.pxm * q / k, left = Math.round(cx * k - T.w / 2) / k, top = Math.round(cy * k - T.h / 2) / k;
    const mx = left + T.w / k / 2, my = top + T.h / k / 2, ca = Math.cos(a), sa = Math.sin(a);
    ['FL', 'FR', 'RL', 'RR'].forEach((n) => {
        const p = F.fr.p[POINTS[n][0]];
        if (!p) return;
        const dx = (p[0] - S.w / 2) * q / k, dy = (p[1] - S.h / 2) * q / k, wx = mx + dx * ca - dy * sa, wy = my + dx * sa + dy * ca;
        const t = a - (n[0] === 'F' ? Math.max(-40, Math.min(40, steer || 0)) : 0) * Math.PI / 180, ct = Math.cos(t), st = Math.sin(t);
        const at = (x, y) => [wx + x * ct - y * st, wy + x * st + y * ct];
        // a tyre from above: rounded corners, its own colour round it, the tread across it
        const tyre = (hw, hl, c) => {
            const r = hw * 0.55, pts = [];
            [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]].forEach((q4) => { for (let i = 0; i <= 4; i++) { const g = (q4[2] + i * 22.5) * Math.PI / 180; pts.push(at(q4[0] * (hw - r) + Math.cos(g) * r, q4[1] * (hl - r) + Math.sin(g) * r)); } });
            cv.fill(pts, c);
        };
        const hw = TYRE_M[0] * u / 2, hl = TYRE_M[1] * u / 2, e = Math.max(1.2, u * 0.035);
        tyre(hw + e, hl + e, (n[0] === 'F' ? o.front : o.rear) || [190, 236, 255]);
        tyre(hw, hl, [20, 24, 30]);
        if (hw > 3) for (let i = -3; i <= 3; i++) { const y = i * hl * 0.25, p0 = at(-hw * 0.72, y), p1 = at(hw * 0.72, y); cv.line(p0[0], p0[1], p1[0], p1[1], Math.max(1, u * 0.02), [92, 102, 114]); }
    });
    cv.image(T.id, left, top, T.w / k, T.h / k);
    return true;
}

/*
 * The car from the side set (14 degrees up) at one yaw, tilted by any angle about the spot where its wheels stand
 * (Datalog's Incline: the car itself on its slope, from the side and from behind, in place of a drawn outline).
 *
 *   tiltedCar(cv, cx, gy, len, yaw, deg, o)   (cx, gy): where the middle of its wheels touches the ground;
 *                                             len: the page length of the car's 4.71 m; deg: + clockwise on the screen
 * Returns false without the car pack (the caller draws its own car). Turned in half degrees, TILTED pictures kept in the
 * renderer, at most one made every TURN_GAP ms: between two the last one stays.
 */
const TILTED = 12, TILTED_BASE = 0x6a20c700, tilted = new Map(), tiltedLast = {};
let tiltedAt = 0, tiltedSrc = null;
function tiltedCar(cv, cx, gy, len, yaw, deg, opts) {
    drawnAt = Steady.now();
    const o = opts || {}, k = cv.__zk || 1;
    if (!hasSet('side')) return false;
    const want = len * k, small = frameFor({ yaw: yaw, pitch: 70 }, 'S', null, {});
    const F = small && want <= CAR_M * small.set.pxm ? small : frameFor({ yaw: yaw, pitch: 70 }, 'L', null, {});
    if (!F) return false;
    const S = F.set, q = want / (CAR_M * S.pxm), pw = Math.max(1, Math.round(S.w * q)), ph = Math.max(1, Math.round(S.h * q));
    const paint = o.paint || themePaint(), sig = Math.round(yaw) + '|' + pw + 'x' + ph + '|' + paint.join(','), now = Steady.now();
    let ang = Math.round((deg || 0) * 2) / 2, key = sig + '|' + ang, T = tilted.get(key);
    const last = tiltedLast[sig];
    if (!T && last && tilted.get(last.key) && now - tiltedAt < TURN_GAP) { key = last.key; ang = last.ang; T = tilted.get(key); moved(); }
    if (T) { tilted.delete(key); tilted.set(key, T); } else {
        if (!tiltedSrc || tiltedSrc.sig !== sig) { const px = atOnce(compose(F.fr, S, paint, {}, true)); tiltedSrc = { sig: sig, px: pw === S.w && ph === S.h ? px : atOnce(resize(px, S.w, S.h, pw, ph)) }; }
        const r = ang * Math.PI / 180, c = Math.abs(Math.cos(r)), sn = Math.abs(Math.sin(r)), w = Math.ceil(pw * c + ph * sn) + 2, h = Math.ceil(pw * sn + ph * c) + 2;
        let id = TILTED_BASE + tilted.size;
        if (tilted.size >= TILTED) { const k0 = tilted.keys().next().value; id = tilted.get(k0).id; tilted.delete(k0); }
        REC.setImage(id, w, h, rotate(tiltedSrc.px, pw, ph, ang, 1, w, h));
        T = { id: id, w: w, h: h };
        tilted.set(key, T);
        tiltedAt = now;
    }
    tiltedLast[sig] = { key: key, ang: ang };
    // the spot the car turns about: the middle of its four wheels, on the ground under the nearer pair
    const hubs = ['FL', 'FR', 'RL', 'RR'].map((n) => F.fr.p[POINTS[n][0]]).filter(Boolean);
    const hx = hubs.length ? hubs.reduce((a, p) => a + p[0], 0) / hubs.length : S.cx, hy = hubs.length ? Math.max.apply(null, hubs.map((p) => p[1])) + 0.32 * S.pxm : S.h;
    const dx = (hx - S.w / 2) * q, dy = (hy - S.h / 2) * q, a = ang * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const left = Math.round(cx * k - (dx * ca - dy * sa) - T.w / 2) / k, top = Math.round(gy * k - (dx * sa + dy * ca) - T.h / 2) / k;
    cv.image(T.id, left, top, T.w / k, T.h / k);
    return { w: pw / k, h: ph / k };
}

/** Whether the packed car has a set (side, top, topv, cabin). */
function hasSet(name) { const P = pack(); return !P.none && !!P.index.sets[name]; }
/**
 * The car as a page's subject: which set and which exact yaw each kind of page asks for (the pack maps a yaw to the
 * nearest rendered one, so the exact number matters). `now` is what today's pack can show; `want` is the view of the
 * larger render (hero from five sides, the four wheels close, the open engine bay). The larger pack is known by its
 * set 'engine'; until it is there every page gets `now`, and nothing else in a page has to change when it comes.
 * subject(name) -> { set, yaw, pitch, has } (has: the wanted view itself is there, not the stand-in).
 */
const SUBJECTS = {
    front:     { now: { set: 'hero', yaw: 148 }, want: { set: 'hero', yaw: 147.5 } },    // nose left, the car's left side
    frontR:    { now: { set: 'hero', yaw: 212 }, want: { set: 'hero', yaw: 212.5 } },    // nose right, its right side
    rearL:     { now: { set: 'hero', yaw: 148 }, want: { set: 'hero', yaw: 32.5 } },     // from behind, left: boot and rear faults
    rearR:     { now: { set: 'hero', yaw: 212 }, want: { set: 'hero', yaw: 327.5 } },    // from behind, right
    side:      { now: { set: 'hero', yaw: 212 }, want: { set: 'hero', yaw: 90 } },       // pure side, nose left: brakes and axles on one line
    wheelFL:   { now: { set: 'wheelFL', yaw: 148 }, want: { set: 'wheelFL', yaw: 112.5 } },  // nearly side-on: round wheel, the caliper
    wheelRL:   { now: { set: 'wheelRL', yaw: 148 }, want: { set: 'wheelRL', yaw: 112.5 } },  // nearly side-on: round wheel, the caliper
    wheelFR:   { now: { set: 'wheelFR', yaw: 212 }, want: { set: 'wheelFR', yaw: 247.5 } },
    wheelRR:   { now: { set: 'wheelRR', yaw: 212 }, want: { set: 'wheelRR', yaw: 247.5 } },
    engine:    { now: { set: 'hero', yaw: 148 }, want: { set: 'engine', yaw: 147.5 } },  // the bonnet off: engine, fluids, plugs, filter, washer
    engineTop: { now: { set: 'hero', yaw: 148 }, want: { set: 'engine', yaw: 180 } }
};
function subject(name) {
    const q = SUBJECTS[name] || SUBJECTS.front, big = hasSet('engine') && hasSet(q.want.set), v = big ? q.want : q.now;
    return { set: v.set, yaw: v.yaw, pitch: 70, has: big };
}
/** Why the car pack is not shown (null when it loaded and read whole so far): the places tried and what failed. */
/*
 * The cabin's plan (Lights, T595): u across from the car's left (0, the driver's side on a left-hand drive car) to its
 * right (1), v from the dash (0) to the boot (1), as apps/p96_lights/lin.js PLACES puts its lights. Every cabin frame
 * carries where the four hubs land, so a plan point is a point of the hubs' plane (s from the left hubs to the right,
 * t from the front axle to the rear) lifted by its height: the pictures are orthographic, a metre up is cos(elev) times
 * pixels per metre higher in the picture. CAB_UV: u = a + b * s and v = a + b * t, fitted to the ambient groups'
 * light in the packed cabin from straight above (the door lines at s 0.02 and 0.98, the dash at t 0.30 to 0.35, the
 * doors from 0.36 to 0.95, against lin.js's 0.06 and 0.94, 0.15 and 0.24 to 0.74). CAB_H: each group's height over
 * the hubs in metres, from where its light lands in the slanted sets (dash, console and seat backs measured, 0.72,
 * 0.30 and 0.77; the doors' two sides hide each other, so theirs is the dash's line less a little).
 */
const CAB_UV = { u: [0.04, 0.92], v: [-0.13, 0.93] };
const CAB_H = { dash: 0.72, frontDoors: 0.62, rearDoors: 0.62, pockets: 0.2, handles: 0.45, console: 0.3, seatBacks: 0.77, roof: 1.0, bPillars: 0.7 };
// the last frame's group masks (a tap reads them; a second tap on the same angle reads none)
const cabMasks = { key: null, m: {} };
/** The cabin as drawCar puts it in box (opts as given to drawCar, cabin: true; zk: the canvas's zoom), or null. */
function cabinGeom(box, view, opts) {
    const o = Object.assign({}, opts || {}, { cabin: true }), k = o.zk || 1;
    const F = frameFor(view, o.size, { w: box.w * k, h: box.h * k }, o);
    if (!F || !F.fr.p.hub_lf || !F.fr.p.hub_rf || !F.fr.p.hub_lr) return null;
    const S = F.set, fr = F.fr, L = layout(S, box, k, o), p = fr.p;
    const lf = p.hub_lf, ax = p.hub_rf[0] - lf[0], ay = p.hub_rf[1] - lf[1], bx = p.hub_lr[0] - lf[0], by = p.hub_lr[1] - lf[1], det = ax * by - ay * bx;
    const lift = Math.cos((F.elev == null ? 90 : F.elev) * Math.PI / 180) * S.pxm;
    // the cabin from straight above turned in the picture's plane (o.spin): about the picture's middle, in 2 degree
    // steps, made smaller to fit the box, as drawCar turns it
    let rot = null;
    if (o.spin != null && !SLANT.has(F.id)) {
        const ang = Math.round((((o.spin % 360) + 360) % 360) / 2) * 2, ra = ang * Math.PI / 180;
        const bw = Math.abs(L.pw * Math.cos(ra)) + Math.abs(L.ph * Math.sin(ra)), bh = Math.abs(L.pw * Math.sin(ra)) + Math.abs(L.ph * Math.cos(ra));
        rot = { c: Math.cos(ra), s: Math.sin(ra), f: Math.min(1, (box.w * k) / bw, (box.h * k) / bh), cx: L.x + L.w / 2, cy: L.y + L.h / 2 };
    }
    // screen to picture pixels and back
    const toPic = (sx, sy) => {
        if (rot) { const dx = (sx - rot.cx) * k / rot.f, dy = (sy - rot.cy) * k / rot.f; return [(dx * rot.c + dy * rot.s + L.pw / 2) / L.q, (-dx * rot.s + dy * rot.c + L.ph / 2) / L.q]; }
        return [(sx - L.x) * k / L.q, (sy - L.y) * k / L.q];
    };
    const toScreen = (px, py) => {
        if (rot) { const dx = px * L.q - L.pw / 2, dy = py * L.q - L.ph / 2; return [rot.cx + (dx * rot.c - dy * rot.s) * rot.f / k, rot.cy + (dx * rot.s + dy * rot.c) * rot.f / k]; }
        return [L.x + px * L.q / k, L.y + py * L.q / k];
    };
    // a picture pixel at height h (metres over the hubs) to the plan, and back
    const plan = (px, py, h) => {
        const dx = px - lf[0], dy = py + h * lift - lf[1], s = (dx * by - dy * bx) / det, t = (ax * dy - ay * dx) / det;
        return { u: CAB_UV.u[0] + CAB_UV.u[1] * s, v: CAB_UV.v[0] + CAB_UV.v[1] * t };
    };
    const pic = (u, v, h) => {
        const s = (u - CAB_UV.u[0]) / CAB_UV.u[1], t = (v - CAB_UV.v[0]) / CAB_UV.v[1];
        return [lf[0] + s * ax + t * bx, lf[1] + s * ay + t * by - h * lift];
    };
    return { F: F, S: S, fr: fr, toPic: toPic, toScreen: toScreen, plan: plan, pic: pic };
}
/** A group's light mask on frame fr of set S (one byte a pixel), or null when the frame has none. */
function cabinMask(S, fr, g) {
    if (!fr.o || !fr.o[g]) return null;
    const key = fr.b[0];
    if (cabMasks.key !== key) { cabMasks.key = key; cabMasks.m = {}; }
    if (cabMasks.m[g] === undefined) cabMasks.m[g] = atOnce(blob(fr.o[g], S.w, 1));
    return cabMasks.m[g];
}
/**
 * Which cabin light group is under the point x, y of the screen, as drawCar(cv, box, view, opts) drew the cabin (the
 * slanted cabin: view { yaw, elev }; from straight above: opts.spin), and where on the cabin's plan that is:
 * { group, u, v, x, y } (x, y: the picture's own pixel), or null when no group's light is there. A light strip is thin:
 * the brightest group within 6 cm of the point counts. u, v as lin.js PLACES (u from the car's left: Lights mirrors it
 * for a right-hand drive car), taken at the group's height (CAB_H).
 */
function pickCabin(box, view, x, y, opts) {
    const G = cabinGeom(box, view, opts);
    if (!G) return null;
    const S = G.S, [px, py] = G.toPic(x, y), r = Math.max(2, Math.round(S.pxm * 0.06)), cx = Math.round(px), cy = Math.round(py);
    if (cx < -r || cy < -r || cx >= S.w + r || cy >= S.h + r) return null;
    let best = null, bv = 24;
    (S.groups || []).forEach((g) => {
        const m = cabinMask(S, G.fr, g);
        if (!m) return;
        for (let yy = Math.max(0, cy - r); yy <= Math.min(S.h - 1, cy + r); yy++) for (let xx = Math.max(0, cx - r); xx <= Math.min(S.w - 1, cx + r); xx++) {
            const d2 = (xx - cx) * (xx - cx) + (yy - cy) * (yy - cy);
            if (d2 > r * r) continue;
            // nearer counts more: two strips side by side, the one under the finger wins
            const val = m[yy * S.w + xx] * (1 - 0.5 * d2 / (r * r));
            if (val > bv) { bv = val; best = g; }
        }
    });
    if (!best) return null;
    const pl = G.plan(px, py, CAB_H[best] == null ? 0.6 : CAB_H[best]);
    return { group: best, u: pl.u, v: pl.v, x: px, y: py };
}
/**
 * Where the cabin's plan point u, v (lin.js PLACES) is on the screen, as drawCar drew the cabin: { x, y }, or null
 * without a cabin. opts.group (its height, CAB_H) or opts.h (metres over the hubs; default 0.6, the door lines).
 */
function cabinPoint(box, view, u, v, opts) {
    const G = cabinGeom(box, view, opts);
    if (!G) return null;
    const o = opts || {}, h = o.h != null ? o.h : o.group && CAB_H[o.group] != null ? CAB_H[o.group] : 0.6;
    const [px, py] = G.pic(u, v, h), [sx, sy] = G.toScreen(px, py);
    return { x: sx, y: sy };
}

/*
 * The app has been off the screen for a while (lib/ui.js attach): the pictures of the car go, up to about 90 MB an app, as all
 * apps share 1000 MB on the head unit and the car stops one at the limit (F375). keep: the picture ids of the last frame, which
 * is what the app shows first when it is opened again; the angles are made again beside the frames, as at the start. Not
 * while a car is still drawn somewhere (a widget, the HUD). Returns the bytes let go, or -1 when a car was drawn just now.
 */
let drawnAt = 0;
function release(keep) {
    const kept = keep || new Set();
    if (drawnAt && Steady.now() - drawnAt < 10000) return -1;
    let n = 0;
    const drop = (id) => { held.delete(id); n += REC.dropImage(id); };
    slots.forEach((id, key) => {
        if (kept.has(id)) return;
        slots.delete(key); slotFree.push(id); drop(id);
        if (masks.delete(id)) drop(id + MASK_OFF);
    });
    lights.forEach((L, key) => {
        if (L.ids.some((id) => kept.has(id))) return;
        lights.delete(key); lightBytes -= L.size;
        L.ids.forEach((id) => { lightFree.push(id); drop(id); });
    });
    // the sharp ones and the turned cabin (shown: id -> signature, with |px and |fr beside it)
    Object.keys(shown).filter((k) => !/\|/.test(k) && !kept.has(Number(k))).forEach((k) => {
        const id = Number(k);
        delete shown[k]; delete shown[k + '|px']; delete shown[k + '|fr']; delete wanted[k]; drop(id);
    });
    if (![...turned.values()].some((T) => kept.has(T.id))) { turned.forEach((T) => drop(T.id)); turned.clear(); }
    turnedBase = null;
    n += madeBytes; made.clear(); madeBytes = 0;
    if (PACK && PACK.cache) PACK.cache.clear();
    warming = null;
    return n;
}

function packTrouble() { pack(); return TROUBLE.length ? TROUBLE.join('; ') : null; }
/** The car's paint as the pictures take it: its own colour when Settings names one, else the theme's. */
const paint = () => themePaint();
/**
 * A wheel's face on a drawn car (car: what drawCar returned; w: FL, FR, RL, RR): the car's point is the hub on the axle,
 * the face stands a little out along it (k of the axle, less the more the car is seen from its side). For a ring or a value that belongs to the wheel as it is seen.
 */
function wheelFace(car, w, k) {
    // a pack that carries the face's own point: that, and nothing worked out
    const f = car.at('face' + w);
    if (f) return f;
    const o = { FL: 'FR', FR: 'FL', RL: 'RR', RR: 'RL' }[w], p = car.at(w), q = o && car.at(o);
    return p && q ? { x: p.x + (p.x - q.x) * (k == null ? 0.13 : k), y: p.y + (p.y - q.y) * (k == null ? 0.13 : k) } : p;
}
/** The tyre's half width and half height on the picture where the pack carries its edge points, else null. */
function wheelSize(car, w) {
    const f = car.at('face' + w), a = car.at('face' + w + 'top'), s = car.at('face' + w + 'side');
    return f && a && s ? { rx: Math.hypot(s.x - f.x, s.y - f.y), ry: Math.hypot(a.x - f.x, a.y - f.y) } : null;
}
module.exports = { wheelFace, wheelSize, paint, packTrouble, drawCar, turnedCar, tiltedCar, Turner, release, bake, arrive, shade, unpack, atOnce, POINTS, LAMPS, BLUE, frameFor, hasSet, subject, SUBJECTS, pickCabin, cabinPoint, CAB_H };
