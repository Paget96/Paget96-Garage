// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The videos' own small pictures from YouTube (i.ytimg.com, 320 x 180, a JPEG of some 15 KB), for the tiles and behind a
 * video on its way. The text is on the screen first; the pictures come after it, two at a time, only the ones the page
 * shows, and each is decoded in small pieces between the frames (lib/jpeg.js steps), so neither the wheel nor the page
 * waits for them. Until one is there, or when it does not come, the tile keeps its drawn scene.
 *
 *   new Thumbs({ fetch, steps, set, dir, fs, now, log, wrap })
 *     fetch(id)      the picture's file as a Promise of { status, body }
 *     steps          lib/jpeg.js steps; set(id, w, h, rgba): hands a picture to the screen (kit record.js setImage)
 *     dir            where the pictures of the links kept in the car are kept; a search's are never written
 *   want(list, held)  what the page shows, in its order: [{ id, keep }]; held: nothing new is started or decoded now
 *   get(id)          { image, w, h, back } to draw it, or null
 *   tick()           a few milliseconds of decoding; call it often
 *   seq              changes with every picture that is ready
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const nodeFs = require('fs');
const path = require('path');

const AT_ONCE = 2;
const POOL = 24;                    // pictures in memory: three pages of tiles, about 230 KB each
const IMAGE_ID = 0x5b0d1000;        // the screen's numbers for them, used again and again
const MAX_BYTES = 200 * 1024;
const DISK_MAX = 80;
const AGAIN_MS = 60000;             // a picture that did not come is asked for again after this, three times at most
const TRIES = 3;
const STEP_MS = 4;                  // decoding a tick
const ID = /^[A-Za-z0-9_-]{11}$/;

class Thumbs {
    constructor(o) {
        this.fetchIt = o.fetch; this.steps = o.steps; this.set = o.set;
        this.dir = o.dir || null; this.fs = o.fs || nodeFs;
        this.now = o.now || Date.now; this.log = o.log || { info() {}, warn() {} };
        this.wrap = o.wrap || ((name, fn) => fn);
        this.have = {};             // id -> { image, w, h, back, used }
        this.miss = {};             // id -> { at, n }
        this.busy = {};             // id -> true: asked for, or waiting to be decoded
        this.todo = [];             // files to decode: { id, body, keep, disk }
        this.work = null;           // the one being decoded
        this.shown = []; this.held = false;
        this.free = [];
        for (let i = 0; i < POOL; i++) this.free.push(IMAGE_ID + i);
        this.seq = 0; this.clock = 0; this.made = false;
        this.count = { n: 0, ms: 0, bytes: 0, failed: 0 };   // for the report
    }
    get(id) { return this.have[id] || null; }
    want(list, held) {
        this.held = !!held;
        this.shown = list.filter((x) => ID.test(String(x.id)));
        this.clock++;
        this.shown.forEach((x) => { const h = this.have[x.id]; if (h) h.used = this.clock; });
        this.next();
    }
    next() {
        if (this.held) return;
        const t = this.now();
        for (let i = 0; i < this.shown.length && Object.keys(this.busy).length < AT_ONCE; i++) {
            const x = this.shown[i], m = this.miss[x.id];
            if (this.have[x.id] || this.busy[x.id] || (m && (m.n >= TRIES || t - m.at < AGAIN_MS))) continue;
            this.load(x.id, !!x.keep);
        }
    }
    file(id) { return path.join(this.dir, id + '.jpg'); }
    load(id, keep) {
        this.busy[id] = true;
        const net = () => {
            const t0 = this.now();
            let p;
            try { p = Promise.resolve(this.fetchIt(id)); } catch (e) { p = Promise.reject(e); }
            p.then((r) => {
                if (r.status !== 200 || !r.body || r.body.length > MAX_BYTES) { this.failed(id, 'answer ' + r.status); return; }
                this.count.n++; this.count.ms += this.now() - t0; this.count.bytes += r.body.length;
                this.todo.push({ id: id, body: r.body, keep: keep, disk: false });
            }).catch((e) => this.failed(id, String((e && (e.code || e.message)) || e)));
        };
        if (!keep || !this.dir) { net(); return; }
        this.fs.readFile(this.file(id), this.wrap('thumb read', (e, b) => { if (e || !b.length || b.length > MAX_BYTES) net(); else this.todo.push({ id: id, body: b, keep: true, disk: true }); }));
    }
    failed(id, why) {
        const m = this.miss[id] || (this.miss[id] = { at: 0, n: 0 });
        m.at = this.now(); m.n++;
        delete this.busy[id];
        // one line for a page of them, never which video
        if (this.count.failed++ < 3) this.log.info('thumbnail: did not come: ' + why.slice(0, 60));
    }
    tick() {
        if (this.held || (!this.work && !this.todo.length)) return;
        const t0 = this.now();
        do {
            if (!this.work) {
                const j = this.todo.shift();
                if (!j) return;
                j.it = this.steps(j.body, { maxPixels: 640 * 480 });
                this.work = j;
            }
            const r = this.work.it.next();
            if (r.done) { const j = this.work; this.work = null; this.ready(j, r.value); this.next(); }
        } while (this.now() - t0 < STEP_MS);
    }
    ready(j, img) {
        delete this.busy[j.id];
        if (!img || img.error) {
            if (j.disk) this.fs.unlink(this.file(j.id), () => {});   // a file cut short: fetched again
            this.failed(j.id, String(img && img.error));
            return;
        }
        let image = this.free.pop();
        if (image === undefined) {
            const old = Object.keys(this.have).sort((a, b) => this.have[a].used - this.have[b].used)[0];
            image = this.have[old].image;
            delete this.have[old];
        }
        this.set(image, img.w, img.h, img.data);
        this.have[j.id] = { image: image, w: img.w, h: img.h, back: shade(img), data: img.data, used: this.clock };
        delete this.miss[j.id];
        this.seq++;
        if (j.keep && !j.disk && this.dir) this.store(j);
    }
    /** A saved link's picture kept in the car; the oldest go once there are too many. */
    store(j) {
        const fs = this.fs, quiet = () => {};
        if (!this.made) { this.made = true; try { fs.mkdirSync(this.dir); } catch (e) { /* there already */ } }
        fs.writeFile(this.file(j.id), j.body, this.wrap('thumb kept', (e) => {
            if (e) { this.log.warn('thumbnail not kept: ' + e.code); return; }
            fs.readdir(this.dir, this.wrap('thumbs counted', (e2, all) => {
                if (e2 || all.length <= DISK_MAX) return;
                const shown = this.shown.map((x) => x.id + '.jpg');
                all.filter((f) => /\.jpg$/.test(f) && shown.indexOf(f) < 0).slice(0, all.length - DISK_MAX).forEach((f) => fs.unlink(path.join(this.dir, f), quiet));
            }));
        }));
    }
    /** A link removed from the car: its picture goes with it. */
    drop(id) { if (this.dir && ID.test(String(id))) this.fs.unlink(this.file(id), () => {}); }
    /** For the report: how many came and how long one took. */
    said() {
        const c = this.count;
        return c.n || c.failed ? c.n + ' came' + (c.n ? ', ' + (c.ms / c.n / 1000).toFixed(1) + ' s and ' + Math.round(c.bytes / c.n / 1024) + ' KB each' : '') + (c.failed ? ', ' + c.failed + ' did not' : '') : null;
    }
}
/** The picture's own colour, darkened: beside it where the tile is wider than the picture. */
function shade(img) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i + 3 < img.data.length; i += 4 * 97) { r += img.data[i]; g += img.data[i + 1]; b += img.data[i + 2]; n++; }
    const k = n ? 0.35 / n : 0;
    return [Math.round(r * k), Math.round(g * k), Math.round(b * k), 255];
}

module.exports = { Thumbs, POOL, AT_ONCE, TRIES, AGAIN_MS, DISK_MAX, IMAGE_ID, MAX_BYTES };
