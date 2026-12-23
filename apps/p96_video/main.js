// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Video: the car's wiring. Links are kept in links.json in the app's data folder (model.js), added from a phone over
 * the local network while Add a link is on the screen (phone.js), and drawn by pages.js. The videos on a USB stick are
 * read from the stick (model.js scanUsb, only read, never written) and where each stopped is kept in usb.json. Nothing
 * is written to the car, and one thing only is asked of a control unit, a read: with Play and pause by a held key on (off
 * by default), the body unit's list of the wheel's keys, while a video plays or is paused and the car stands.
 *
 * Signals (all read only, each optional):
 *   Vehicle2.statusCarSpeed2              the picture only while the car stands (model.js Park); no speed: sound only. With
 *                                         Settings, Video while driving on also in motion (model.js Moving)
 *   Vehicle.statusDayNightChangeOver      Sunrise / sunset
 *   KombiIF.statusShowTimeDate            the cluster's clock, for the car's time zone (lib/cartime.js)
 *   ComfortFunctionIuK, FES               the ambient colour (the shared look)
 *
 * A YouTube link (and a site's) first needs the address the player opens: YouTube itself is asked for it, and for a search
 * (direct.js), then yt-dlp for what it does not answer (youtube.js). Nothing signs in; the search words are not logged or
 * kept. A press on Play is never silent: the page says what it waits for and for how long, and why when it cannot play.
 *
 * The player (decoding, the picture to the renderer, the sound to its small service) and yt-dlp come with the Store tool
 * p96-player, which this app requires; without it Play and the YouTube page say so. player.js is how the app speaks to it,
 * route.js asks the car's audio manager for the speakers while something plays. The picture is allowed only while parked,
 * or with the user's own setting for it, checked four times a second whether the screen shows or not. The internet is the Store's uplink (app.json "internet").
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const fs = require('fs');
const path = require('path');
const mgu = require('./kit/mgu');
const Steady = require('./kit/steady');   // a clock that never goes back
const durable = require('./kit/durable');   // a save that survives a power cut (F402)
const UI = require('./garage_ui');
const Report = require('./garage_report');
const M = require('./model');
const P = require('./pages');
const { PhonePage } = require('./phone');
const PL = require('./player');
const YT = require('./youtube');
const { Direct, videoId } = require('./direct');
const { Thumbs } = require('./thumbs');
const REC = require('./kit/record');
const Jpeg = (function () { try { return require('./garage_jpeg'); } catch (e) { return require('../../lib/jpeg'); } })();
const { Route } = require('./route');
const Uplink = (function () { try { return require('./garage_uplink'); } catch (e) { return require('../../lib/uplink'); } })();
const G = (function () { try { return require('./garage_guard'); } catch (e) { return require('../../lib/guard'); } })();
const WK = (function () { try { return require('./garage_wheelkey'); } catch (e) { return require('../../lib/wheelkey'); } })();   // a wheel key, held (T806)
const { KeyPage } = (function () { try { return require('./garage_keypage'); } catch (e) { return require('../../lib/keypage'); } })();
const { spawn } = require('child_process');

const HOME = '/var/opt/p96-player/current/';   // the Store tool p96-player
const PLAYER = HOME + 'p96-player', YTDLP = HOME + 'p96-ytdlp.py', CERTS = HOME + 'cacert.pem';
const PYTHON = '/var/opt/mgu-python/current/bin/python3';   // the Store's, there with its updater
const OVER_MS = 5000;   // the controls over the picture go this long after the last touch

/** The DNS servers of the internet the Store's uplink has now (its lease), or []. */
function uplinkDns(dataDir) {
    for (const f of [path.join(dataDir, 'uplink.json'), '/run/mgu-uplink/lease.json']) {
        try {
            const l = JSON.parse(fs.readFileSync(f, 'utf8')), d = (Array.isArray(l.dns) ? l.dns : []).filter(Uplink.dnsServer);
            if (d.length) return d;
        } catch (e) { /* not there: offline */ }
    }
    return [];
}

mgu.run({
    async start(ctx) {
        const { ui, settings, log } = ctx;
        // the app's own timers and callbacks (F229, F286): one that throws or rejects is logged with its place, at most a
        // line a minute per name, and keeps running (uncaught, the kit ends the app, on the head unit its data goes with it).
        // The player's: 5 errors in 10 s stop the video and its picture until Play is pressed again (lib/guard.js).
        const g = new G.Guard(log, { tag: 'video' });
        const safe = (name, fn, stop) => g.wrap(name, fn, stop);
        UI.attach(ctx);
        const val = (k) => { const v = settings.get(k); return v !== undefined && v !== null ? v : P.DEFAULTS[k]; };
        const now = () => Steady.now(), date = () => Date.now();   // how long ago, and the date kept with a link
        UI.T.source(() => val('timeZone'));
        const usingDemo = () => UI.demoOn(val('demo'));

        /* ---------- the links kept in the car ---------- */
        const FILE = path.join(ctx.dataDir, 'links.json');
        let saved = null;
        try { saved = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { /* first start */ }
        const links = new M.Links(saved);
        // the videos on a USB stick and where each one stopped (usb.json), shown beside the links as the filter USB stick
        const USB_FILE = path.join(ctx.dataDir, 'usb.json');
        let usbSaved = null;
        try { usbSaved = JSON.parse(fs.readFileSync(USB_FILE, 'utf8')); } catch (e) { /* first start */ }
        const usb = new M.UsbFiles(usbSaved), found = new YT.Found(), shelf = new M.Shelf(links, usb, found);
        let demo = null, dirty = false, usbDirty = false;
        function write(file, o) {
            try { durable.writeWhole(file, JSON.stringify(o)); } catch (e) { log.warn('save: ' + e); }
        }
        function save() {
            if (dirty) { dirty = false; write(FILE, links.toJSON()); }
            if (usbDirty) { usbDirty = false; write(USB_FILE, usb.toJSON()); }
        }
        const shownLinks = () => (usingDemo() ? (demo = demo || new M.Shelf(M.Demo.links(), null, YT.Found.demo())) : shelf);

        /* ---------- the car's speed, for the picture ---------- */
        const park = new M.Park();
        let heard = false;
        const watches = [
            // 65535 is the car's no value: no speed, so no picture (model.js speedKmh, F230)
            ['de.bmw.infotainment.vehicle.Vehicle2', { statusCarSpeed2: (v) => {
                park.feed(M.speedKmh(v), now());
                heard = true;
            } }],
            // the cluster's clock is only drawn: not re-read while the app is hidden, read once when shown (T705)
            ['de.bmw.infotainment.KombiIF', { statusShowTimeDate: (v) => UI.T.cluster(v) }],
        ];
        watches.forEach((w) => {
            const short = w[0].split('.').pop();
            // the speed keeps its 1 s re-reads while hidden: the picture is allowed only while parked, screen or not
            const opts = short === 'Vehicle2' ? { pollMs: 1000 } : { pollMs: 15000, hiddenPoll: false };
            ctx.signals.watch(w[0], '1', w[1], log, opts)
                .then((s) => log.info('signal ' + short + (s.error ? ' error: ' + s.error : ' subscribed')))
                .catch((e) => log.warn('signal ' + short + ': ' + (e && e.message || e)));
        });

        // Video while driving: the setting counts only with its warning accepted, which is kept apart from it
        const MOVING_FILE = path.join(ctx.dataDir, 'moving.json');
        let warnedOk = false;
        try { warnedOk = JSON.parse(fs.readFileSync(MOVING_FILE, 'utf8')).accepted === true; } catch (e) { /* not accepted */ }
        const moving = new M.Moving(warnedOk);
        const inMotion = () => moving.on(val('moving'));
        const mayShow = (t) => park.picture(t) || inMotion();
        let warnOpen = false;
        function setMoving(on) {
            warnOpen = false;
            if (on) moving.accept(); else moving.off();
            write(MOVING_FILE, { v: 1, accepted: on });
            settings.set('moving', on, 'user');
            log.info('video while driving: ' + (on ? 'on, the warning accepted' : 'off'));
            // off: the picture goes with the press, not with the next look
            if (!mayShow(now())) { pl.picture(false); UI.videoFile(null); }
        }

        // the speed as the wheel key needs it: exactly 0 and at most 2.5 s old (it is re-read every second)
        const speedNow = () => (now() - park.at < 2500 ? park.speed : null);

        /* ---------- the phone page, only while Add a link is on the screen ---------- */
        let added = null;
        const phone = new PhonePage({ log: log, folders: M.FOLDERS, wrap: safe, onAdd: (o) => {
            const r = links.add(o, date());
            added = { ok: r.ok, why: r.why, name: r.ok ? r.link.name : '', at: now() };
            if (r.ok) { dirty = true; save(); log.info('link added by phone: ' + r.link.kind); }
            return { ok: r.ok, why: r.why, name: r.ok ? r.link.name : '' };
        } });
        let phoneTry = 0;

        /* ---------- the player ---------- */
        let hasPlayer = false, lookedAt = 0;
        const playerReady = () => {
            if (now() - lookedAt > 10000) { lookedAt = now(); hasPlayer = fs.existsSync(PLAYER); }
            return hasPlayer;
        };
        const dns = () => uplinkDns(ctx.dataDir), penv = Object.assign({}, process.env, { SSL_CERT_FILE: CERTS });
        const pl = new PL.Player({ log: log, now: now, dns: dns, wrap: safe,
            start: () => (playerReady() ? PL.program(PLAYER, spawn, penv, (l) => log.info('player: ' + l), safe) : null) });
        // the speakers: asked for only while something plays; taken by another source, the video pauses
        let taken = false;
        const route = new Route({ signals: ctx.signals, log: log, dir: ctx.dataDir, onTaken: safe('taken', () => { taken = true; }) });
        if (playerReady()) route.start();
        function speakers() {
            if (taken && pl.state === 'playing') pl.pause();
            const looking = !!(finding && finding.busy);
            if (taken && !pl.busy() && !looking) taken = false;
            const st = pl.state, on = !taken && pl.sound !== false && (st === 'playing' || (route.on && (looking || st === 'stalled' || st === 'retry' || st === 'opening')));
            if (on) route.start();
            route.want(on);
        }
        const noSound = () => (pl.state !== 'playing' ? null : pl.sound === false ? 'No sound yet: restart the head unit once after installing.'
            : route.state === 'refused' ? 'The car did not give the speakers: no sound.' : null);
        // yt-dlp: looked for like the player; a link through it is 'finding' until its address comes
        let hasYt = false, ytLookedAt = 0;
        const ytReady = () => {
            if (now() - ytLookedAt > 10000) { ytLookedAt = now(); hasYt = fs.existsSync(YTDLP) && fs.existsSync(PYTHON); }
            return hasYt;
        };
        const straight = new Direct({ dns: dns, certs: CERTS, now: now });
        const yt = new YT.YouTube({ log: log, now: now, direct: straight, ready: ytReady, run: (args, ms) => {
            const d = dns();
            return YT.run([PYTHON, YTDLP].concat(d.length ? ['--p96-dns', d.join(',')] : []), args, ms, spawn, safe);
        } });
        // the videos' small pictures, after the text and between the frames (thumbs.js)
        const thumbs = new Thumbs({ steps: Jpeg.steps, set: REC.setImage, dir: path.join(ctx.dataDir, 'thumbs'), now: now, log: log, wrap: safe,
            fetch: (id) => straight.request({ host: 'i.ytimg.com', path: '/vi/' + id + '/mqdefault.jpg', max: 200 * 1024, ms: 10000 }) });
        setInterval(safe('thumbs', () => thumbs.tick()), 40);
        let finding = null;   // { id, url, busy, why }: a link whose address is being asked for, or why it was not given
        // from the press on Play to the first second played, for the page, the log and the report
        const wait = { id: null, at: 0, last: null };
        const began = (id) => { wait.id = id; wait.at = now(); };
        const waited = () => (wait.id ? Math.floor((now() - wait.at) / 1000) : 0);
        const player = () => {
            if (!playerReady()) return { ready: false, why: 'The Garage player is not installed: install Video again from the MGU Store.' };
            if (finding) {
                return { ready: true, id: finding.id, active: true, state: finding.busy ? 'finding' : 'failed', at: 0, dur: 0, live: false, wait: finding.busy, waited: waited(),
                    says: !finding.busy ? finding.why : yt.slow(finding.url) ? 'Finding the video another way, this takes longer...' : 'Finding the video...' };
            }
            return { wait: pl.waits(), waited: waited(), ready: true, id: pl.id, active: pl.busy() || pl.state === 'failed', state: pl.state, at: pl.at, dur: pl.dur, live: pl.live, file: pl.file, vw: pl.vw, vh: pl.vh, says: pl.says(now()) || noSound() };
        };
        // where a link stopped, kept every 10 s while it plays and when it stops (only the car's own links, not the demo's)
        let keptAt = 0;
        function keep(force) {
            const t = now();
            if (!pl.id || usingDemo() || (!force && t - keptAt < 10000)) return;
            keptAt = t;
            if (shelf.position(pl.id, pl.state === 'ended' ? pl.dur : pl.at, pl.live ? 'live' : pl.dur, date())) {
                if (/^usb:/.test(pl.id)) usbDirty = true; else dirty = true;
                if (force) save();
            }
        }
        function stopPlayer() { if (finding) yt.cancel(finding.url); finding = null; wait.id = null; if (pl.id) { keep(true); pl.stop(); } }
        /** Play a link from at: straight to the player, or first its address (YouTube, a playlist, a site: youtube.js). */
        function start(l, at) {
            if (wait.id !== l.id) began(l.id);
            const direct = () => { if (pl.open(l, at, now())) log.info('play: ' + l.kind + (at ? ', from the place it stopped' : '')); };
            if (!YT.needs(l.kind)) { direct(); return; }
            const site = l.kind === 'site';
            if (site && !ytReady()) { direct(); return; }   // a site's link may be a stream itself
            const ask = finding = { id: l.id, url: l.url, busy: true, why: null };
            yt.resolve(l.url, site).then((r) => {
                if (finding !== ask) return;   // stopped, or another one started meanwhile
                if (!r.ok && r.unsupported && site) { finding = null; direct(); return; }
                if (!r.ok) { ask.busy = false; ask.why = r.why; return; }
                finding = null;
                const from = r.live ? 0 : at;
                if (pl.open({ id: l.id, url: r.url, audio: r.audio, ua: r.ua, live: r.live, dur: r.dur || l.dur }, from, now())) {
                    log.info('play: ' + l.kind + (r.way === 'direct' ? ' from YouTube' : ' through yt-dlp') + (from ? ', from the place it stopped' : ''));
                }
            }).catch((e) => {
                // an error never leaves "Finding the video..." on the screen (F249)
                log.warn('play: ' + (e && e.message || e));
                if (finding === ask) { ask.busy = false; ask.why = 'The video could not be found. Play tries again.'; }
            });
        }

        /* ---------- the YouTube page: a search without signing in ---------- */
        const ys = { busy: false, why: null, query: '', searched: false, seq: 0, at: 0 };
        function search(words) {
            const w = YT.cleanWords(words);
            if (!w || !playerReady()) return;
            const ask = ++ys.seq;
            ys.busy = true; ys.why = null; ys.query = w; ys.at = now(); V.found = 0;
            yt.search(w).then((r) => {
                if (ask !== ys.seq) return;
                ys.busy = false; ys.searched = true;
                if (r.ok) found.set(r.list); else { ys.why = r.why; found.set([]); }
                ys.seq++;
            }).catch((e) => {
                // an error never leaves the search busy (F249)
                log.warn('search: ' + (e && e.message || e));
                if (ask === ys.seq) { ys.busy = false; ys.why = 'YouTube did not answer the search. Search again.'; ys.seq++; }
            });
        }
        // the list a link was opened from: the videos found on YouTube, or My links under its filter
        const listOf = (id) => {
            const sh = shownLinks(), fs = sh.filters();
            return /^yt:/.test(String(id)) ? sh.found.list : sh.shown(fs.indexOf(V.filter) >= 0 ? V.filter : 'All');
        };
        /** A video reached its end: the next one or the same again, as set; one that ends at once is not started over and over. */
        let onAt = 0;
        function onward(t) {
            const id = pl.id, to = PL.after(val('atEnd'), listOf(id), id), l = to && shownLinks().get(to);
            if (!l || t - onAt < 3000) return;
            onAt = t;
            if (to !== id) { touchedAt = t; if (V.sel === id) { V.sel = to; V.ask = null; } }   // its name shows for a moment
            log.info('play: ' + (to === id ? 'again' : 'the next one'));
            start(l, to !== id && val('resume') !== false ? shownLinks().resumeAt(to) : 0);
        }
        const ytShown = () => (usingDemo() ? { ready: true, busy: false, why: null, query: YT.DEMO_WORDS, searched: true, list: shownLinks().found.list }
            : { ready: playerReady(), busy: ys.busy, waited: Math.floor((now() - ys.at) / 1000), why: ys.why, query: ys.query, searched: ys.searched, list: found.list });
        let failedFor = null, halted = false;
        // the picture only while parked, the player's retries and the place it stopped: whether the screen shows or not.
        // Its errors count: tripped, the video stops and the picture goes, once, until Play is pressed (act.play)
        setInterval(safe('player', () => {
            if (g.tripped()) {
                if (!halted) { halted = true; UI.videoFile(null); stopPlayer(); }
                return;
            }
            halted = false;
            const t = now();
            const may = mayShow(t);
            pl.picture(may);
            pl.tick(t);
            UI.videoFile(may ? pl.file : null);
            // before the speakers: they stay ours from one video to the next, the radio does not come in between
            if (pl.state === 'ended') { keep(true); pl.state = 'idle'; onward(t); }
            speakers();
            if (pl.state === 'playing' && wait.id) {
                wait.last = ((t - wait.at) / 1000).toFixed(1) + ' s';
                log.info('play: playing ' + wait.last + ' after the press');
                wait.id = null;
            } else if (pl.waits() && !wait.id) began(pl.id);   // the connection went while it played: how long it waits
            // an address that does not play is asked for again: one that came the short way at once, by yt-dlp, from the
            // same place; another on the next Play
            if (pl.state === 'failed' && !finding && failedFor !== pl.url) {
                failedFor = pl.url;
                log.info('play: did not play: ' + pl.why);
                const l = shownLinks().get(pl.id);
                if (l && yt.forget(l.url) && ytReady()) start(l, pl.at);
            }
            if (pl.busy()) keep(false);
        }, true), 250);

        /* ---------- the screen ---------- */
        const V = { page: 'main', tab: 0, filter: 'All', more: 0, found: 0, sel: null, topic: 0, ask: null, typed: null };
        let shown = false, askAt = 0, touchedAt = 0;
        const go = (i) => {
            V.page = 'main'; V.tab = (i + P.TABS.length) % P.TABS.length; V.sel = null;
            // the YouTube page: the connection to YouTube is opened while the words are typed, so the search has it
            if (V.tab === 2 && !usingDemo() && playerReady()) straight.warm().catch(() => { /* the search says what is wrong */ });
        };
        const own = () => !usingDemo();
        const act = {
            tab: (i) => go(i),
            help: () => { V.page = 'help'; },
            settings: () => { V.page = 'settings'; },
            back: () => { V.page = 'main'; },
            topic: (i) => { V.topic = i; },
            set: (k, x) => {
                if (k === 'playWhich') { keyLinkUp(); keyPage.open(x); return; }
                if (k === 'moving') { if (x === true) warnOpen = true; else setMoving(false); return; }
                settings.set(k, x, 'user');
            },
            // Video while driving goes on only with its warning accepted; Cancel leaves it off
            warnYes: () => setMoving(true),
            warnNo: () => setMoving(false),
            reminded: () => { moving.reminded(); touchedAt = now(); },
            shape: (x) => { touchedAt = now(); settings.set('shape', x, 'user'); },
            demoOff: () => settings.set('demo', 'off', 'user'),
            filter: (f) => { V.filter = f; V.more = 0; },
            more: (d) => { const k = V.tab === 2 ? 'found' : 'more'; V[k] = Math.max(0, V[k] + d); },
            // a YouTube link opened: its address is asked for already, so Play has it
            open: (id) => {
                V.page = 'video'; V.sel = id; V.ask = null;
                const l = shownLinks().get(id);
                if (l && own() && playerReady() && YT.needs(l.kind)) yt.ahead(l.url, l.kind === 'site');
            },
            close: () => { stopPlayer(); V.page = 'main'; V.sel = null; V.ask = null; },
            fav: (id) => { if (own() && links.favourite(id)) { dirty = true; save(); } else if (!own()) shownLinks().favourite(id); },
            remove: (id) => {
                // a second tap within 4 s removes it: nothing goes by one touch
                if (V.ask !== id || now() - askAt > 4000) { V.ask = id; askAt = now(); return; }
                if (pl.id === id) pl.stop();
                if (own()) { const gone = links.get ? links.get(id) : null; if (gone) thumbs.drop(videoId(gone.url)); }
                if (own() ? links.remove(id) : shownLinks().remove(id)) { if (own()) { dirty = true; save(); } }
                act.close();
            },
            // the same link again pauses or goes on; another one (or one that failed) starts where it stopped
            play: (id) => {
                touchedAt = now(); taken = false;
                g.reset();   // the player stopped by its errors: Play is the turn off and on
                const l = shownLinks().get(id);
                if (!playerReady() || !l) return;
                if (!finding && pl.id === l.id && (pl.state === 'playing' || pl.state === 'paused')) { pl.toggle(); return; }
                // on its way already: the page shows it, a second press must not start it all over
                if (finding && finding.id === l.id && finding.busy) return;
                if (!finding && pl.id === l.id && pl.waits()) { pl.again(now()); return; }
                stopPlayer();
                start(l, val('resume') !== false ? shownLinks().resumeAt(l.id) : 0);
            },
            over: () => { touchedAt = now(); },
            skip: (d) => { touchedAt = now(); pl.skip(d); },
            // previous or next in the list My links shows; Previous a few seconds in starts this one again
            step: (id, d) => {
                touchedAt = now();
                const to = PL.neighbour(listOf(id), id, d, pl.id === id ? pl.at : 0);
                if (!to) return;
                if (to === id) { if (pl.id === id) pl.seek(0); return; }
                const was = (pl.id === id && pl.busy()) || !!(finding && finding.id === id);
                stopPlayer();
                act.open(to);
                if (was) act.play(to);
            },
            // an address typed on the screen: the same check as one from the phone (model.js Links.add)
            // tab: the page it was opened from (Add a link or YouTube), where Cancel goes back to
            type: (tab) => { V.page = 'type'; V.typed = { text: '', caps: false, sym: false, why: null, mode: 'link', tab: tab === 2 ? 2 : 1 }; },
            typeKey: (k) => { const e = V.typed; if (e) { e.text = e.mode === 'search' ? YT.typeWords(e.text, k) : M.typeKey(e.text, k); e.why = null; } },
            typeCaps: () => { const e = V.typed; if (e) { e.caps = !e.caps; e.sym = false; } },
            typeSym: () => { const e = V.typed; if (e) e.sym = !e.sym; },
            typeCancel: () => { V.page = 'main'; V.tab = V.typed && (V.typed.mode === 'search' || V.typed.tab === 2) ? 2 : 1; V.typed = null; },
            typeSave: () => {
                const e = V.typed;
                if (!e || !e.text) return;
                if (e.mode === 'search') { act.typeCancel(); if (!usingDemo()) search(e.text); return; }
                const r = shownLinks().add({ url: e.text }, date());
                if (!r.ok) { e.why = r.why; return; }
                if (own()) { dirty = true; save(); log.info('link typed: ' + r.link.kind); }
                added = { ok: true, why: null, name: r.link.name, at: now() };
                // Add a link shows what was saved, wherever the typing started
                act.typeCancel(); V.tab = 1;
            },
            // the YouTube page: the keyboard for the words (the last ones again), and one video found saved as a link
            search: () => {
                if (!usingDemo() && !playerReady()) return;
                V.page = 'type'; V.typed = { text: usingDemo() ? YT.DEMO_WORDS : ys.query, caps: false, sym: false, why: null, mode: 'search' };
            },
            saveFound: (id) => {
                const l = shownLinks().get(id);
                if (!l || !l.yt) return;
                const r = shownLinks().add({ url: l.url, name: l.name }, date());
                if (r.ok && own()) { dirty = true; save(); log.info('link saved from YouTube'); }
            },
        };
        ui.onClick('BTN_PAGE', () => go(V.tab + 1));
        ui.onClick('BTN_PREV', () => go(V.tab - 1));
        ui.onClick('BTN_SETTINGS', () => { V.page = V.page === 'settings' ? 'main' : 'settings'; });
        ctx.onTab((i) => {
            const pick = UI.menuPick(P.TABS, i);
            if (pick === 'help' || pick === 'settings') V.page = pick; else if (pick >= 0) go(pick);
        });
        ui.onVisible((name, on) => { if (name === 'MAIN') { shown = on; if (!on) { phone.stop(); save(); } } });
        if (ui.isVisible('MAIN')) shown = true;

        // the phone page runs only while Add a link is on the screen; when the car has no network, it looks again every 5 s
        setInterval(safe('phone', () => {
            const want = shown && !usingDemo() && V.page === 'main' && V.tab === 1;
            // leaving the page also clears a page closed by wrong codes: the next visit gets a new code
            if (!want) { if (phone.running() || phone.closed) phone.stop(); return; }
            if (!phone.running() && now() - phoneTry > 5000) { phoneTry = now(); phone.start(); }
        }), 500);

        // a look at the USB stick at the start and every 10 s while My links or one of the stick's videos is on the screen;
        // which roots exist and what was found goes to the log when it changes, so one drive names where the car mounts it
        let usbAt = 0, usbBusy = false, usbSeq = 0, usbSaid = null;
        function lookAtUsb(t) {
            if (usbBusy || usingDemo() || t - usbAt < 10000) return;
            usbBusy = true; usbAt = t;
            M.scanUsb(fs, M.USB_ROOTS).then((r) => {
                if (usb.set(r.files)) usbSeq++;
                const said = 'usb: ' + (r.roots.length ? r.roots.join(', ') : 'no root found') + ', ' + r.files.length + ' video(s), ' + r.dirs + ' folder(s) read' + (r.cut ? ', cut at a limit' : '');
                if (said !== usbSaid) { usbSaid = said; log.info(said); }
            }).catch((e) => log.warn('usb: ' + (e && e.message || e))).then(() => { usbBusy = false; });
        }
        lookAtUsb(now());
        setInterval(safe('usb', () => {
            const sel = V.page === 'video' && /^usb:/.test(String(V.sel));
            if (shown && ((V.page === 'main' && V.tab === 0) || sel)) lookAtUsb(now());
        }), 1000);

        /* ---------- play and pause by a held wheel key (T806, lib/wheelkey.js), off until turned on ---------- */
        const KEY_FILE = path.join(ctx.dataDir, 'wheelkey.json');
        let playKey = WK.CANCEL, keyLink = null, keySaid = null, keyTaken = null, carState = null;
        try { playKey = WK.keyOf(JSON.parse(fs.readFileSync(KEY_FILE, 'utf8')).key); } catch (e) { /* Cancel */ }
        const keyOn = () => !usingDemo() && val('playKey') === 'on', canToggle = () => !finding && (pl.state === 'playing' || pl.state === 'paused');
        /** The read only link, made once something has to be read. */
        const keyLinkUp = () => {
            if (keyLink) return;
            const { ReadOnlyDiag } = require('./kit/readonly-diag');
            carState = require('./kit/sleep').of(ctx.signals, log);
            keyLink = new ReadOnlyDiag(ctx.signals, log);
            keyLink.init().catch((e) => log.warn('wheel key link: ' + (e && e.message || e)));
        };
        const tellKey = () => {
            const on = keyOn(), use = on ? [{ key: playKey, from: WK.HOLD_MS, to: WK.LONG_MS }] : [], said = JSON.stringify(use);
            if (on) keyLinkUp();
            if (said !== keySaid && WK.publish('p96_video', 'Video', use)) keySaid = said;
            const taken = on ? WK.yields(playKey, WK.uses(), 'p96_video') : null;
            if (taken !== keyTaken) { keyTaken = taken; if (taken) log.info('wheel key: ' + taken + ' answers to it'); }
        };
        setInterval(safe('wheel key table', tellKey), 1000);
        const playHold = new WK.Hold({ log: log, signals: ctx.signals, key: () => playKey, now: now, on: () => keyOn() && !keyTaken && canToggle(),
            // a parked car sends its speed only when it changes: an old exact 0 stands while the ignition is on (F554)
            car: () => ({ speed: park.speed === 0 && carState && carState.ignition() ? 0 : speedNow(), cond: carState ? carState.state : null, awake: true }),
            read: () => (keyLink ? keyLink.read(0x40, 0xE4B4, 1600) : Promise.resolve(null)),
            // Play again only with the speakers ours or asked for again, as the button on the screen does it
            onHold: () => { if (!canToggle()) return; taken = false; touchedAt = now(); pl.toggle(); log.info('wheel key held: ' + pl.state); } });
        const keyPage = new KeyPage({ hold: playHold, app: 'p96_video', key: () => playKey, now: now,
            save: (k) => { playKey = k; write(KEY_FILE, { v: 1, key: k }); log.info('wheel key: ' + WK.nameOf(k)); tellKey(); },
            other: 'Play and pause stay on the screen: tap the picture, then the button.' });
        setInterval(safe('wheel key', () => { if (keyPage.mode && (!shown || V.page !== 'settings')) keyPage.close(); return playHold.tick(); }), WK.TICK_MS);

        const keys = Object.keys(P.DEFAULTS);
        const t0 = now();
        let last = 0, picsAt = -1000, knobAt = null;
        async function render() {
            const t = now(), fps = UI.frameFps(val('fps'), t);
            if (!shown || t - last < 1000 / fps - 4) return;
            last = t;
            const st = {};
            keys.forEach((k) => { st[k] = val(k); });
            st.moving = inMotion();
            const d = usingDemo(), L2 = shownLinks();
            const pics = d ? null : thumbs;
            const S = { links: L2, pic: (l) => (pics ? pics.get(videoId(l.url)) : null), status: d || heard ? 'LIVE' : 'WAIT', statusColor: d || heard ? 'ok' : 'dim', demo: d, now: t, date: date(), settings: st,
                // the demo shows the parked page without a speed, never while the car moves
                park: d && park.state(t) === 'unknown' ? 'parked' : park.state(t), phone: { address: phone.address(), on: phone.running(),
                    why: phone.closed ? 'Too many wrong codes: open this page again for a new one.' : null },
                added: added, player: player(), report: report, keyName: WK.nameOf(playKey), keyList: playHold.supported, keyTaken: keyTaken, keyPage: keyPage, yt: ytShown() };
            // parked with the picture on: the controls go a few seconds after the last touch, and stay while it waits or says something
            if (!d && pl.state === 'playing' && pl.file && !S.player.says && t - touchedAt > OVER_MS) S.over = false;
            // the controller turned: the controls come back and stay while it is used
            const knob = ctx.display ? ctx.display.focusKey : null;
            if (knob !== knobAt) { knobAt = knob; touchedAt = t; S.over = true; }
            // the setting came on another way: its warning first; and the reminder with the first picture of a drive
            S.warn = warnOpen || moving.asks(val('moving'));
            S.remind = moving.remind(t, S.park, !d && !!pl.file && pl.state === 'playing' && P.full(S, V) && V.page === 'video');
            if (V.ask && t - askAt > 4000) V.ask = null;
            // the pictures of what the page shows; a video on its way comes first, they wait for it
            if (pics && t - picsAt > 250) {
                picsAt = t;
                pics.want(P.onPage(S, V).map((l) => ({ id: videoId(l.url), keep: !l.yt })).filter((x) => x.id), !!(finding && finding.busy) || pl.state === 'opening' || ys.busy);
            }
            const ty = V.page === 'type' && V.typed ? [V.typed.text, V.typed.caps, V.typed.sym, V.typed.why] : null;
            const ps = S.player, pv = [ps.id, ps.state, S.over === false && P.full(S, V) ? 0 : Math.floor(ps.at || 0), ps.dur, ps.says, ps.file, S.over, ps.wait ? Math.floor(t / 125) : 0], yv = [S.yt.ready, S.yt.busy && Math.floor(t / 125), S.yt.why, S.yt.query, ys.seq, thumbs.seq];
            const sig = UI.frameSig([V.page, V.tab, V.filter, V.more, V.found, V.sel, V.topic, V.ask, ty, st, S.status, d, S.park, S.warn, S.remind, S.keyName, S.keyList, S.keyTaken, keyPage.sig(), S.phone.address, added && added.at, pv, yv,
                L2.list.length, L2.list.map((l) => l.id + (l.fav ? '*' : '')).join(','), usbSeq]);
            if (!UI.frameDue(sig, t)) return;
            const cv = UI.zoom(ctx.canvas(UI.RW, UI.RH));
            if (cv.chrome) cv.chrome.tabs = UI.menu(P.TABS, V.tab, V.page === 'video' || V.page === 'type' ? 'main' : V.page);
            P.draw(cv, S, V, (t - t0) / 1000, act);
            UI.frameDrawn(cv, sig, t);
            await ui.image('MAIN_GFX', cv);
        }
        const report = Report.forApp(ctx, { details: () => {
            // how long the slow things took on this car (owner 2026-12-22): never a word searched, a link or a name
            const came = thumbs.said();
            return [yt.said.search && 'Search: ' + yt.said.search, yt.said.address && 'Address: ' + yt.said.address,
                wait.last && 'Last play: ' + wait.last + ' from the press to the picture', came && 'Pictures: ' + came,
                'Now: ' + (finding ? 'finding a video' : pl.id ? 'player ' + pl.state : 'nothing plays')].filter(Boolean);
        } });
        ctx.loop('MAIN', 60, render);
        process.on('exit', safe('exit', () => { stopPlayer(); route.stop(); phone.stop(); save(); }));
        log.info('Video started, ' + links.list.length + ' link(s)');
    },
});
