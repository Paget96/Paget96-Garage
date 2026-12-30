// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * panel.js - our picture on the instrument cluster (I96, I276, D71): the theme or the tile page (panel-draw.js) as image
 * layers on cluster-render's 'panel' target (iDrive 7, 1920 x 720), sent the way glass.js sends the HUD: only the boxes
 * of pixels that changed, within the renderer's byte budget and our own lower one.
 *
 * Layers: one black picture over the whole panel (8 x 8, stretched: nearly no bytes) so BMW's gauges are not seen under
 * ours, and one picture for each region (left, centre, right), opaque. BMW's gear and its Check Control window are cut
 * out of every layer (the renderer's cutout), so BMW's own show through; the lamps are BMW's and lie over ours.
 *
 * The phone's map (T784): Maps on cluster draws it, we only name the place (the renderer's 'host'). The renderer puts it
 * just over our black picture (exclusive, so nothing below it counts) and under the centre region, which is clear there
 * once the map is really drawn in it, and never before: without a map the centre looks as always. Taken back with 'unhost',
 * and by itself when our picture goes or the app ends.
 *
 * The map across the whole display (cluster-wide.js, 'behind' and 'edge') has three regions of its own. The dials that are
 * up never go dark for it: a black picture is laid over the map's place, the map is asked for behind it, the new regions are
 * sent hidden, one a second, and only when they are all there and the map is drawn do the two sets change places. Back the
 * same way, once the map has been gone GONE_MS; then AGAIN_MS pass before it is tried again. A renderer that knows no
 * layouts (host_layout), or refuses anything of this, leaves the map between the dials.
 *
 * Safety, as for the HUD (F245, F255, F228): no shader, no video; nothing until the car's display has been up a while
 * (ready.js); never when the renderer cannot cut out (an older renderer, iDrive 8): then BMW's gear and messages would
 * be under ours, and nothing is shown. The whole pictures go one at a time, a second apart, never 1920 x 720 at once.
 *
 *   const p = new Panel(log);
 *   p.show(on, f, now)   on: draw it now; f: panel-draw.js's frame; now: only for tests
 *   f.map                { live, inside, size }: the driver wants the phone's map (phonemap.js, T784), size 'middle', 'behind'
 *                        or 'edge'; absent: no
 *   p.mapSays()          'off' | 'old' (the renderer cannot) | 'small' (it cannot across the whole display) | 'none' (no phone's map) | 'wait' | 'on'
 *   p.says()             'off' | 'wait' | 'blocked' | 'nocut' | what the renderer says of the panel ('shown', ...)
 *   p.warm(f)            a dial look's still picture made ahead while our picture is not up; true: it is ready
 *   p.rest()             our picture is not wanted at all: the still pictures' memory given back
 *   p.close()
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const { ClusterRender } = require('./cluster_render_client.js');
const { Canvas } = (function () { try { return require('./kit/canvas'); } catch (e) { return require('../../kit/runtime/canvas'); } })();
const D = require('./panel-draw');
const DIALS = require('./cluster-dials');
const WIDE = require('./cluster-wide');
const fs = require('fs');
const { Ready } = require('./ready');
const { packRects } = require('./glass');
const VM = require('./viewmask');

const CELL = 64, MAX_RECTS = 16;     // cluster_render_client.js sends more boxes than its MAX_DIRTY as one whole picture
/** What changed between a and b (w x h RGBA) as runs of 64 px cells along each row of cells: a moving needle and a new
 * number go as a few small boxes, not as one box from one to the other, each cut down to the pixels that changed (less than
 * half the bytes on a strong pull, so every picture fits), and at most MAX_RECTS of them (join). */
function cellBoxes(a, b, w, h) {
    const out = [];
    for (let cy = 0; cy < h; cy += CELL) {
        const ch = Math.min(CELL, h - cy);
        let run = null;
        for (let cx = 0; cx < w; cx += CELL) {
            const cw = Math.min(CELL, w - cx);
            let diff = false;
            for (let y = cy; y < cy + ch && !diff; y++) {
                for (let i = (y * w + cx) * 4, e = i + cw * 4; i < e; i++) if (a[i] !== b[i]) { diff = true; break; }
            }
            if (diff) { if (run) run.w += cw; else { run = { x: cx, y: cy, w: cw, h: ch }; out.push(run); } } else run = null;
        }
    }
    return join(out.map((r) => tight(a, b, w, r)));
}
/** At most MAX_RECTS boxes: the two whose common box adds the fewest pixels become one, again and again. */
function join(rs) {
    while (rs.length > MAX_RECTS) {
        let bi = 0, bj = 1, best = Infinity;
        for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
            const p = rs[i], q = rs[j], w = Math.max(p.x + p.w, q.x + q.w) - Math.min(p.x, q.x), h = Math.max(p.y + p.h, q.y + q.h) - Math.min(p.y, q.y), more = w * h - p.w * p.h - q.w * q.h;
            if (more < best) { best = more; bi = i; bj = j; }
        }
        const p = rs[bi], q = rs[bj], x = Math.min(p.x, q.x), y = Math.min(p.y, q.y);
        rs[bi] = { x: x, y: y, w: Math.max(p.x + p.w, q.x + q.w) - x, h: Math.max(p.y + p.h, q.y + q.h) - y };
        rs.splice(bj, 1);
    }
    return rs;
}
/** The smallest box in r that holds every pixel that differs; r has at least one. */
function tight(a, b, w, r) {
    const A = new Uint32Array(a.buffer, a.byteOffset, a.length >> 2), B = new Uint32Array(b.buffer, b.byteOffset, b.length >> 2);
    let x0 = r.x + r.w, x1 = r.x - 1, y0 = -1, y1 = 0;
    for (let y = r.y; y < r.y + r.h; y++) {
        const o = y * w; let i = r.x, e = r.x + r.w - 1;
        while (i <= e && A[o + i] === B[o + i]) i++;
        if (i > e) continue;
        while (A[o + e] === B[o + e]) e--;
        if (y0 < 0) y0 = y; y1 = y; if (i < x0) x0 = i; if (e > x1) x1 = e;
    }
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

const FPS = 15;                 // a cluster shows a value change at about this rate; the picture costs less
const OWN_KBS = 2500;           // our own cap, well under the renderer's (5500 KB/s; 8000 flashed the cluster black)
const WHOLE_GAP_MS = 1000;      // a whole region picture at most once a second
const NAMES = ['left', 'centre', 'right'];
const FACE_MS = 10;             // the most a picture's turn (1000 / 15 ms) gives to making a dial look's still picture
const GONE_MS = 3000, AGAIN_MS = 20000;     // the whole map: gone this long, our dials come back; then not tried for so long
const HOST_GAP_MS = 500;        // between giving the map's place back and asking for another: the renderer says 'live' again only then
const UP_PANEL_MS = 120000;   // the display up this long before our first picture (F245: 30 s was not enough there)
// the tyres' last answer counts this long (I235): main.js reads them every 10 s while the car's tyre service is there,
// so a gap this long means it went away, and old pressures are left out rather than shown as now (some cars send them
// only while driving: a car parked this long shows no tyres until it answers again)
const TYRES_STALE_MS = 180000;
// F295: a cluster that keeps taking our picture away makes it flash; taken away FLASH_N times in FLASH_MS, ours stays
// down HOLD_MS, then is tried once more, and taken away again within HOLD_MS it stays down until the drive mode changes
const RESTART_MS = 5000;       // the display's start this much later than before: another start, not the renderer's rounding (F575)
const FLASH_N = 5, FLASH_MS = 5000, HOLD_MS = 300000;
class FlashGuard {
    constructor() { this.hits = []; this.until = 0; this.tried = false; this.mode = undefined; this.hold = false; }
    /** Our picture was taken away (or refused) at now, in drive mode mode. */
    hit(now, mode) {
        if (this.tried && !this.hold && now >= this.until + HOLD_MS) this.tried = false;     // up 5 min after the rest: a new story
        if (this.tried && !this.hold && now >= this.until) { this.hold = true; this.mode = mode; this.hits = []; return; }
        this.hits = this.hits.filter((t) => now - t < FLASH_MS && t <= now); this.hits.push(now);
        if (this.hits.length >= FLASH_N && !this.tried) { this.until = now + HOLD_MS; this.tried = true; this.hits = []; }
    }
    /** Whether ours stays down now; a new drive mode starts over. */
    held(now, mode) {
        if (this.hold && mode !== this.mode) { this.hits = []; this.until = 0; this.tried = false; this.hold = false; this.mode = undefined; }
        return this.hold || now < this.until;
    }
}
// F574: the renderer refused one of our pictures (no room for it): all of ours goes, so BMW's dials show and never a black
// field; tried again after FULL_GAP_MS, and after FULL_N refusals in a row not until the drive mode changes
const FULL_N = 3, FULL_GAP_MS = 10000, FULL_NEW_MS = 300000;
class RoomGuard {
    constructor() { this.reset(); }
    reset() { this.n = 0; this.at = -Infinity; this.mode = undefined; }
    hit(now, mode) { if (now - this.at >= FULL_NEW_MS) this.n = 0; this.n++; this.at = now; this.mode = mode; }
    out(mode) { if (this.n >= FULL_N && mode !== this.mode) this.reset(); return this.n >= FULL_N; }
    held(now, mode) { return this.out(mode) || (this.n > 0 && now - this.at < FULL_GAP_MS); }
}
/**
 * F575: the cluster's display restarted while our picture was on it and the engine ran: ours stays off, also over a restart
 * of the app, until the driver picks BMW's own while the car stands (and then ours again). file: null keeps it in memory.
 */
class RestartRest {
    constructor(file, log) { this.file = file || null; this.log = log; this.on = false; try { this.on = !!this.file && fs.existsSync(this.file); } catch (e) { /* no note */ } }
    hit() {
        if (this.on) return;
        this.on = true;
        if (this.file) try { fs.writeFileSync(this.file, '1\n'); } catch (e) { this.log.warn('cluster: the restart note was not written: ' + (e && e.message || e)); }
    }
    /** Each look at the car: off is BMW's own picked, kmh the speed (0 known: it stands). */
    step(off, kmh) {
        if (!this.on || !off || kmh !== 0) return;
        this.on = false;
        if (this.file) try { fs.unlinkSync(this.file); } catch (e) { /* gone already */ }
    }
}
/** The tyres as last heard ({ p, target, t, at }), or null when nothing came for TYRES_STALE_MS or never. */
function freshTyres(ty, now) {
    return ty && ty.p && typeof ty.at === 'number' && now - ty.at < TYRES_STALE_MS ? ty : null;
}
const clock = () => { const h = process.hrtime(); return h[0] * 1e3 + h[1] / 1e6; };
const asBuffer = (u8) => Buffer.from(u8.buffer, u8.byteOffset, u8.length);

/** Our cluster layers as boxes: the black ground under them, the dark over a whole map, and the three regions. */
function layersOf(shape) {
    const R = D.regionsOf(shape);
    return [{ name: 'ground', x: 0, y: 0, w: D.PANEL.w, h: D.PANEL.h }].concat(WIDE.isShape(shape) ? [Object.assign({ name: 'veil' }, WIDE.PLACE)] : [], NAMES.map((n) => Object.assign({ name: n }, R[n])));
}

/** cluster-render's client, with the hello's cutout flag kept and the cut-outs sent (that client is not ours to change). */
class PanelRender extends ClusterRender {
    _event(ev) {
        if (ev && ev.ev === 'hello') { this.cuts = ev.cutout === 1; this.hosts = ev.host_layers === 1; this.hostCard = ev.host_card === 1; this.layouts = ev.host_layout === 1; this.hostedNow = false; }
        if (ev && ev.ev === 'hosting' && ev.target === 'map') { this.hostedNow = ev.state === 'live'; this.emit('hosting', ev.state, ev.reason || ''); }
        if (ev && ev.ev === 'error' && ev.op === 'cutout') this.cuts = false;
        return super._event(ev);
    }
    cutout(c) { this._send({ op: 'cutout', target: 'panel', id: c.id, x: c.x, y: c.y, w: c.w, h: c.h }); }
    /** The phone's map in r, its middle src of it; card: where its own turn card may be; layout: the picture asked for. */
    host(r, src, card, layout) { this._send(Object.assign({ op: 'host', into: 'panel', target: 'map', shown: 1, x: r.x, y: r.y, w: r.w, h: r.h, src_x: src.x, src_y: src.y, src_w: src.w, src_h: src.h }, this.hostCard ? card : null, this.layouts && layout ? { layout: layout } : null)); }
    unhost() { this.hostedNow = false; if (this.ready) this._send({ op: 'unhost', into: 'panel', target: 'map' }); }
    uncut(c) { this._send({ op: 'cutout', target: 'panel', id: c.id }); }
}

/** The same over the whole map; the line of values lies in all three regions of 'behind'. */
function wideKey(n, f) {
    const face = f.face ? f.face.key : DIALS.keyOfSpec(DIALS.specOf(f)), line = n === 'centre' || f.shape === 'behind' ? D.mapLine(f) : null;
    if (n === 'left') return JSON.stringify([face, DIALS.speedOf(f), f.limit && f.limit.value, line]);
    if (n === 'right') return JSON.stringify([face, DIALS.revsOf(f), DIALS.coldOf(f), !!f.attack, !!f.slam, f.mode, f.modeClass, line]);
    return JSON.stringify([face, line, WIDE.keyOfMusic(f.music), f.flap]);
}
/** What a region shows, so a region is drawn again only when it changes (the revs to 50 rpm). */
function keyOf(n, f) {
    if (WIDE.isShape(f.shape)) return wideKey(n, f);
    if (DIALS.isLook(f.look) && !(n === 'centre' && f.window)) {
        const face = f.face ? f.face.key : DIALS.keyOfSpec(DIALS.specOf(f));
        if (n === 'left') return JSON.stringify([face, DIALS.speedOf(f), f.limit && f.limit.value]);
        if (n === 'right') return JSON.stringify([face, DIALS.revsOf(f), DIALS.coldOf(f), !!f.attack, !!f.slam]);
        return JSON.stringify([face, f.mode, f.modeClass, f.oil, f.coolant, f.outside, !!f.cold, f.flap, WIDE.keyOfMusic(f.music)]);
    }
    if (n === 'left') return JSON.stringify([f.speed === null || f.speed === undefined ? null : Math.round(f.speed), f.speedUnit, f.limit && f.limit.value, f.accent, !!f.night]);
    if (n === 'right') return JSON.stringify([typeof f.rpm === 'number' ? Math.round(f.rpm / 50) : null, f.max, f.redline, f.cold && f.cold.rpm, !!f.attack, !!f.slam, f.accent, !!f.night]);
    if (f.window) return JSON.stringify(['map', f.accent, D.mapLine(f), f.flap, !!f.night]);
    return JSON.stringify([f.look, f.accent, f.mode, f.modeClass, f.oil, f.coolant, f.outside, f.tempUnit, !!f.cold, f.tiles, f.tyres, f.flap, !!f.night]);
}

/** The three regions of one shape ('dials': the usual ones) and what of them is on the renderer. */
class RegionSet {
    constructor(shape) {
        this.shape = shape; this.at = D.regionsOf(shape); this.layers = {}; this.cv = {}; this.prev = {}; this.whole = {}; this.keys = {};
        NAMES.forEach((n) => { const r = this.at[n]; this.cv[n] = new Canvas(r.w, r.h); this.prev[n] = new Canvas(r.w, r.h); this.whole[n] = true; });
    }
    make(cr, visible) {
        NAMES.forEach((n) => {
            const r = this.at[n];
            this.layers[n] = cr.image({ target: 'panel', klass: 'content', z: 0, x: r.x, y: r.y, w: r.w, h: r.h, iw: r.w, ih: r.h, fps: FPS, visible: visible });
            this.whole[n] = true;
        });
        this.keys = {};
        return NAMES.every((n) => this.layers[n]);
    }
    drop(cr) { NAMES.forEach((n) => { if (this.layers[n]) cr.drop(this.layers[n]); this.whole[n] = true; }); this.layers = {}; this.keys = {}; }
    has(ref) { return !!ref && NAMES.some((n) => this.layers[n] === ref); }
    sent() { return NAMES.every((n) => !this.whole[n]); }
}

class Panel {
    constructor(log) {
        this.log = log;
        this.cr = null; this.ready = new Ready({ target: 'panel', upMs: UP_PANEL_MS }); this.may = ''; this.state = 'off'; this.capKb = null; this.sentLog = [];
        this.bg = 0; this.cut = false; this.lastAt = 0; this.wholeAt = -Infinity; this.now = 0;
        this.dials = new RegionSet('dials'); this.cur = this.dials; this.next = null; this.late = 0; this.veil = 0; this.veilOf = '';
        this.flash = new FlashGuard(); this.mode = null; this.unhostAt = -Infinity; this.lostAt = null; this.againAt = -Infinity; this.wideNo = false;
        this.room = new RoomGuard(); this.runs = false; this.onRestart = null;
        this.asked = false; this.mapNo = false; this.mapWant = null; this.faces = new DIALS.Faces(D.REGIONS);
        // our layers against what the car keeps for itself (viewmask.js, T228): warnings only, the tests keep it empty
        ['dials'].concat(Object.keys(WIDE.SHAPES)).forEach((s) => VM.check(layersOf(s), D.CUTS).forEach((w) => log.warn('cluster: ' + w)));
    }
    _client() { return new PanelRender('p96_hud_panel'); }
    _connect() {
        if (this.cr) return;
        this.cr = this._client();
        this.cr.onFail = (where, e) => this.log.warn('cluster: cluster-render ' + where + ' failed: ' + (e && e.message || e));   // F205
        this.cr.on('ready', () => { this.asked = false; this.mapNo = false; this.wideNo = false; this._drop(); this.room.reset(); this.ready.reset(this.now); this.log.info('cluster: connected to cluster-render (' + this.cr.targets + (this.cr.cuts ? '' : ', cannot cut out') + ')'); });
        this.cr.on('disconnected', () => this.log.warn('cluster: cluster-render went away, reconnecting'));
        this.cr.on('target', (name, state, holder, reason) => {
            if (name !== 'panel') return;
            const s = state + (holder ? ' behind ' + holder : '') + (reason ? ' (' + reason + ')' : '');
            // ours on the cluster and then not, while we still have it up: taken away (F295)
            if (/^shown/.test(this.state) && !/^shown/.test(s) && this.bg) this.flash.hit(this.now, this.mode);
            if (/^shown/.test(this.state) && !/^shown/.test(s)) this.ready.asked = null;     // ask at once how long the display is up (F575)
            if (s !== this.state) { this.state = s; this.log.info('cluster: ' + s); }
        });
        this.cr.on('status', (text) => {
            const was = this.ready.upAt;
            this.ready.heard(text, this.now);
            const up = this.ready.upAt;
            // up before our picture came and now down, or up only since: the display restarted under it (F575)
            if (this.bg && this.runs && was !== null && this.ready.last.up !== undefined && (up === null || up > was + RESTART_MS)) {
                this.log.warn('cluster: the display restarted while our picture was on: off until picked again on a standing car (F575)');
                this._drop(); if (this.onRestart) this.onRestart();
            }
        });
        this.cr.on('refused', (op, ref, reason) => {
            this.log.warn('cluster: refused ' + op + ': ' + reason);
            // one of the pictures for the whole map: the dials that are up stay, the map goes between them
            if ((this.next && this.next.has(ref)) || (ref && ref === this.veil)) { this.wideNo = true; if (WIDE.isShape(this.cur.shape)) this._drop(); else this._undo(); }
            else if ((op === 'layer' || op === 'frame') && ref && (ref === this.bg || this.cur.has(ref))) {
                if (WIDE.isShape(this.cur.shape)) this.wideNo = true; else this.room.hit(this.now, this.mode);
                this._drop();
            }
            if (op === 'host') { this.asked = false; this.mapNo = true; }     // not asked again on this connection
            // a refused cut-out: BMW's gear or messages could be under ours, so nothing stays
            if (op === 'cutout') { this._drop(); this.flash.hit(this.now, this.mode); }
        });
        this.cr.on('hosting', (state, why) => this.log.info('cluster: the phone\'s map ' + (state === 'live' ? 'has its place' : 'waits: ' + why)));
        this.cr.on('budget', (capKb) => { this.capKb = capKb > 0 ? capKb : null; });
        // held off until the next ignition (F194): the client sends nothing more, the page says why
        this.cr.on('quarantine', (reason) => {
            this.state = 'held off until the next drive (' + String(reason || 'cluster restarts') + ')';
            this.log.warn('cluster: quarantined by cluster-render: ' + reason);
        });
        this.cr.connect();
    }
    _drop() {
        if (this.cr) {
            if (this.asked) this.cr.unhost();
            this.cur.drop(this.cr);
            if (this.next) this.next.drop(this.cr);
            if (this.veil) this.cr.drop(this.veil);
            if (this.bg) this.cr.drop(this.bg);
            if (this.cut && this.cr.ready) D.CUTS.forEach((c) => this.cr.uncut(c));
        }
        this.cur = this.dials; this.next = null; this.veil = 0; this.veilOf = ''; this.bg = 0; this.cut = false; this.asked = false; this.lostAt = null;
    }
    close() { this._drop(); if (this.cr) { this.cr.removeAllListeners(); this.cr.close(); this.cr = null; } this.state = 'off'; this.may = ''; }
    warm(f) { if (!DIALS.isLook(f.look)) return true; this.faces.step(f, FACE_MS); return this.faces.ready(f); }
    rest() { this.faces.forget(); }
    says() { if (!this.cr) return 'off'; if (this.flash.held(this.now, this.mode)) return 'flashing'; if (this.room.out(this.mode)) return 'full'; if (this.may === 'wait' || this.may === 'blocked') return this.may; if (this.cr.ready && !this.cr.cuts) return 'nocut'; return this.state; }

    _make() {
        // the cut-outs first, so nothing of ours is ever drawn over BMW's gear or messages
        D.CUTS.forEach((c) => this.cr.cutout(c)); this.cut = true;
        this.bg = this.cr.image({ target: 'panel', klass: 'content', z: -10, x: 0, y: 0, w: D.PANEL.w, h: D.PANEL.h, iw: 8, ih: 8, fps: 1 });
        if (this.bg) { const b = Buffer.alloc(8 * 8 * 4); for (let i = 3; i < b.length; i += 4) b[i] = 255; this.cr.pixels(this.bg, null, b); }
        this.cur.make(this.cr);
    }

    /** The map's place asked for ('middle', 'behind', 'edge') or given back (false). */
    _ask(which, now) {
        if (which === this.asked) return;
        if (this.asked) { this.asked = false; this.unhostAt = now; this.cr.unhost(); this.cr.set(this.bg, { exclusive: false }); }
        if (!which || now - this.unhostAt < HOST_GAP_MS) return;
        const m = D.MAPS[which];
        this.asked = which; this.cr.set(this.bg, { exclusive: true }); this.cr.host(m.at, m.src, m.card, m.layout);
    }
    /** This renderer can put the map across the whole display. */
    _canWide() { return this.cr.hosts === true && this.cr.layouts === true && !this.mapNo && !this.wideNo; }
    /** The shape the whole map wants now, or null: our usual dials. */
    _shape(m, now) {
        if (!m || !WIDE.isShape(m.size) || !this._canWide()) return null;
        if (this.cur.shape !== m.size) return m.live && now >= this.againAt ? m.size : null;
        if (m.live && m.inside && this.cr.hostedNow === true) { this.lostAt = null; return m.size; }
        if (this.lostAt === null) this.lostAt = now;
        return now - this.lostAt < GONE_MS ? m.size : null;
    }
    /** Between the dials: asked for or given back; true when the centre may be clear for it now. */
    _middle(m, now) {
        const want = !!m && m.live && (!WIDE.isShape(m.size) || !this._canWide()) && this.cr.hosts === true && !this.mapNo && !this.cur.whole.centre;
        this._ask(want ? 'middle' : false, now);
        return this.asked === 'middle' && this.cr.hostedNow === true && m.inside;
    }
    /** What was begun for the whole map taken back; the dials that are up stay. */
    _undo() {
        if (this.next) { this.next.drop(this.cr); this.next = null; }
        if (this.veil) { this.cr.drop(this.veil); this.veil = 0; this.veilOf = ''; }
        if (this.asked && this.asked !== 'middle') this._ask(false, this.now);
    }
    /** The dark over the map: all black until our new regions are up, then the shape's own. */
    _veil(shape, night) {
        const key = shape ? shape + (night ? ' night' : ' day') : 'black', p = WIDE.PLACE;
        if (!this.veil) this.veil = this.cr.image({ target: 'panel', klass: 'content', z: -5, x: p.x, y: p.y, w: p.w, h: p.h, iw: WIDE.VEIL.w, ih: WIDE.VEIL.h, sampling: 'bilinear', fps: 1 });
        if (!this.veil || key === this.veilOf) return;
        const b = shape ? WIDE.veil(shape, night) : Buffer.alloc(WIDE.VEIL.w * WIDE.VEIL.h * 4);
        if (!shape) for (let i = 3; i < b.length; i += 4) b[i] = 255;
        if (this.cr.pixels(this.veil, null, b)) this.veilOf = key;
    }
    /** From the dials that are up to those that want is about, a step at each picture; true when this picture's turn is used. */
    _change(want, f, ready, now) {
        const to = want && want !== this.cur.shape && !WIDE.isShape(this.cur.shape) ? want : 'dials';      // one whole map to the other: over the dials
        if (this.next && this.next.shape !== to) this._undo();
        if (to !== 'dials') {
            this._veil(null);
            if (!this.veil) { this.wideNo = true; return false; }
            this._ask(to, now);
        }
        if (!ready) return false;                                           // the picture that is up comes first
        const g = Object.assign({}, f, { shape: to, window: false, face: null });
        if (to !== 'dials' || DIALS.isLook(f.look)) {
            g.face = this.faces.step(g, FACE_MS);
            if (!g.face || g.face.key !== DIALS.keyOfSpec(DIALS.specOf(g))) return false;
        }
        if (to !== 'dials' && !(this.cr.hostedNow === true && f.map.inside)) return false;
        if (!this.next) {
            this.next = to === 'dials' ? this.dials : new RegionSet(to); this.late = 0;
            if (!this.next.make(this.cr, false)) { this.wideNo = true; if (WIDE.isShape(this.cur.shape)) this._drop(); else this._undo(); return false; }
        }
        if (!this.next.sent()) { this._send(this.next, g, now, true); return false; }
        // all there: the values of this moment, then the two change places
        if (!this._send(this.next, g, now) && ++this.late < 8) return true;
        const old = this.cur;
        NAMES.forEach((n) => this.cr.set(this.next.layers[n], { visible: true }));
        old.drop(this.cr);
        this.cur = this.next; this.next = null;
        if (to === 'dials') {
            this.againAt = this.lostAt === null ? now : now + AGAIN_MS;
            this._undo();
        } else this._veil(to, !!f.night);
        this.lostAt = null;
        this.log.info('cluster: ' + (to === 'dials' ? 'our usual dials again' : 'the map across the whole cluster'));
        return true;
    }
    mapSays() {
        const m = this.mapWant;
        if (!m || !this.bg || !this.cr) return 'off';
        if (!this.cr.hosts || this.mapNo) return 'old';
        if (!m.live) return 'none';
        const whole = WIDE.isShape(m.size) && this._canWide();
        if (!(this.cr.hostedNow && m.inside) || (whole && this.cur.shape !== m.size)) return 'wait';
        return WIDE.isShape(m.size) && !whole ? 'small' : 'on';
    }

    show(on, f, now) {
        if (now === undefined) now = clock();
        this.now = now;
        if (!on) { if (this.cr) this.close(); return; }
        this._connect();
        if (!this.cr.ready) { this.may = ''; return; }
        if (this.ready.due(now)) this.cr.status();
        const may = this.ready.state(now);
        if (may !== this.may) { this.may = may; this.log.info('cluster: ' + (may === 'ok' ? 'the display is ready' : may === 'blocked' ? 'the renderer turned the cluster pictures off' : 'waiting for the car\'s display')); }
        // the wait for the display is long enough to make a dial look's still picture in
        if (may !== 'ok' || !this.cr.cuts) { if (this.bg || this.cut) this._drop(); if (may === 'wait' && this.cr.cuts) this.warm(f); return; }
        this.mode = f && f.modeClass !== undefined ? f.modeClass : null;
        if (this.flash.held(now, this.mode)) {
            if (this.bg || this.cut) { this._drop(); this.log.warn('cluster: our picture kept being taken away, down for a while (F295)'); }
            return;
        }
        this.runs = !!f && (f.rpm > 0 || f.speed > 0);
        if (this.room.held(now, this.mode)) return;
        if (now - this.lastAt < 1000 / FPS - 2) return;
        this.mapWant = f.map || null;
        if (this.bg && WIDE.isShape(this.cur.shape)) f = Object.assign({}, f, { shape: this.cur.shape });
        let face = null, ready = true;
        if (f.shape || DIALS.isLook(f.look)) {
            const q = Object.assign({}, f, { window: !f.shape && !!this.bg && this.asked === 'middle' && this.cr.hostedNow === true && !!f.map && f.map.inside });
            face = this.faces.step(q, FACE_MS); ready = !!face && face.key === DIALS.keyOfSpec(DIALS.specOf(q));
            // no still picture yet: nothing is put up; what is up already stays with live values, drawn as Our dials
            if (!face) { if (!this.bg || f.shape) return; f = Object.assign({}, f, { look: 'theme' }); }
        }
        if (!this.bg) this._make();
        this.lastAt = now;
        const want = this._shape(f.map, now);
        if (want || f.shape) {
            if (f.shape) this._veil(f.shape, !!f.night);
            if (this.cur.sent() && (want || 'dials') !== this.cur.shape && this._change(want, f, ready, now)) return;
        } else this._undo();
        f = Object.assign({}, f, { window: !f.shape && !want && this._middle(f.map, now), face: face });
        this._send(this.cur, f, now);
    }
    /** The set's regions that changed, sent; one: at most one of them (a hidden set, in the first one's shadow). True: all of it is there. */
    _send(set, f, now, one) {
        let left = 0, did = false;
        NAMES.forEach((n) => {
            const layer = set.layers[n];
            if (!layer || (one && (did || !set.whole[n]))) return;
            const key = keyOf(n, f);
            if (key === set.keys[n]) return;
            const r = set.at[n], cv = set.cv[n], whole = set.whole[n];
            left++;
            if (one && now - this.wholeAt < WHOLE_GAP_MS) return;
            D.draw(n, cv, f);
            if (whole && now - this.wholeAt < WHOLE_GAP_MS) return;
            const rs = whole ? null : cellBoxes(set.prev[n].d, cv.d, r.w, r.h);
            const bytes = rs ? rs.reduce((s, q) => s + 8 + 4 * q.w * q.h, 0) : 4 * r.w * r.h;
            if (!this._fits(bytes, now, whole ? null : set.sent() ? this.next : set)) return;
            const ok = rs ? (!rs.length || this.cr.pixels(layer, rs, packRects(cv.d, r.w, rs))) : this.cr.pixels(layer, null, asBuffer(cv.d));
            if (!ok) return;
            if (whole) this.wholeAt = now;
            set.keys[n] = key; set.whole[n] = false; set.prev[n].d.set(cv.d); did = true; left--;
            if (!rs || rs.length) this.sentLog.push([now, bytes, whole]);
        });
        return !left && NAMES.every((n) => set.keys[n] !== undefined);
    }
    /** Within our cap and the renderer's over the last second; a whole picture alone in its second always goes. due: the
     * regions with whole pictures still to come, which keep their room, else a strong pull would hold them back for good. */
    _fits(bytes, now, due) {
        this.sentLog = this.sentLog.filter((e) => now - e[0] < 1000 && e[0] <= now);
        if (!this.sentLog.length) return true;
        const cap = Math.min(OWN_KBS, this.capKb || OWN_KBS) * 1024;
        if (due) {
            const room = cap - Math.max.apply(null, NAMES.map((n) => (due.whole[n] ? 4 * due.at[n].w * due.at[n].h : 0)));
            if (this.sentLog.reduce((s, e) => s + (e[2] ? 0 : e[1]), 0) + bytes > Math.max(room, cap / 4)) return false;
        }
        return this.sentLog.reduce((s, e) => s + e[1], 0) + bytes <= cap;
    }
}

module.exports = { Panel, PanelRender, layersOf, FlashGuard, RoomGuard, RestartRest, FULL_N, FULL_GAP_MS, FLASH_N, FLASH_MS, HOLD_MS, keyOf, cellBoxes, freshTyres, FPS, OWN_KBS, NAMES, UP_PANEL_MS, TYRES_STALE_MS };
