// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Video's YouTube part: the address the player opens for a link from YouTube (or another site), and a search on YouTube
 * without signing in. YouTube itself is asked first (direct.js, one request); what it does not answer that way, and every
 * other site, goes through yt-dlp, which a busy head unit takes many seconds only to start. yt-dlp comes with the Store tool p96-player, run by the
 * head unit's Python through p96-ytdlp.py; this file only starts it with fixed arguments, reads its JSON and turns its errors into
 * words. It is its own file so YouTube can be taken out without touching the rest (see the plan: YouTube breaks when
 * YouTube changes something, until yt-dlp is updated).
 *
 *   needs(kind)              does a link of this kind go through yt-dlp first (YouTube, a playlist, a channel, a site)
 *   resolveArgs(url)         the arguments for one video's address (a playlist or a channel: its first video)
 *   searchArgs(words)        the arguments for a search on YouTube
 *   parseResolved(text)      { ok, url, audio, ua, dur, live, title } from yt-dlp's -j line, or { ok: false }
 *   parseSearch(text)        the videos found, as entries for the page (id 'yt:' and YouTube's own id)
 *   explain(err, site)       yt-dlp's error as words: { why, net, unsupported }
 *   typeWords(text, key)     the search typed on the screen's keyboard
 *   YouTube                  resolve(url), ahead(url), cancel() and search(words), each with a short memory: direct.js first, then run()
 *   Found                    what a search found, beside the links (Shelf, model.js)
 *   run(cmd, args, ms, spawn) the real program for main.js: its output, its error text, killed after ms
 *
 * The words searched for never go to the log; only how many were found.
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */

const D = require('./direct');

// yt-dlp's own time: on a busy head unit Python alone took most of the 30 s this was (the owner's car, 2026-12-22)
const RESOLVE_MS = 60000;
const SEARCH_MS = 60000;
const RESOLVED_KEEP_MS = 50 * 60000;   // YouTube's addresses hold for hours; asked again after this
const SEARCH_KEEP_MS = 10 * 60000;
const KEEP_MAX = 40;
const FOUND_MAX = 18;                  // three pages; YouTube's one answer holds about 20
const MAX_WORDS = 100;
const MAX_OUT = 4 * 1024 * 1024;
const MAX_ADDRESS = 16000;
// not above the screen's 720, H.264 first (the lightest for the head unit, decoded in software), its sound as stereo AAC
// from its own address; then one address with both, another codec, AV1 last
const FORMAT = ['bv*[height<=720][vcodec^=avc1]+ba[acodec^=mp4a][audio_channels=2]', 'bv*[height<=720][vcodec^=avc1]+ba[acodec^=mp4a]',
    'b[height<=720][vcodec!^=av01]', 'bv*[height<=720][vcodec!^=av01]+ba', 'b[height<=720]', 'b'].join('/');

const isNum = (x) => typeof x === 'number' && isFinite(x);
const VIA = ['youtube', 'ytlist', 'ytchannel', 'site'];
function needs(kind) { return VIA.indexOf(kind) >= 0; }

function resolveArgs(url) {
    return ['-j', '--no-playlist', '--playlist-items', '1', '--no-warnings', '--no-progress', '-f', FORMAT, '--', String(url)];
}
/** The search words as YouTube is asked for them: one line, single spaces, at most MAX_WORDS. Empty: nothing to ask. */
function cleanWords(s) {
    s = String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    return s.length > MAX_WORDS ? s.slice(0, MAX_WORDS).trim() : s;
}
function searchArgs(words) {
    return ['--flat-playlist', '-J', '--no-warnings', '--no-progress', '--', 'ytsearch' + FOUND_MAX + ':' + cleanWords(words)];
}

const httpAddress = (u) => typeof u === 'string' && u.length <= MAX_ADDRESS && /^https?:\/\/[^\s]+$/i.test(u);
/** The first line of -j output that is one video with an address (a playlist gives one line per video). */
function parseResolved(text) {
    const rows = String(text || '').split(/\r?\n/);
    for (let i = 0; i < rows.length; i++) {
        let o;
        try { o = JSON.parse(rows[i]); } catch (e) { continue; }
        if (!o || typeof o !== 'object') continue;
        // picture and sound at two addresses, or one with both
        const two = !httpAddress(o.url) && Array.isArray(o.requested_formats) && o.requested_formats.length === 2 ? o.requested_formats : null;
        const pic = two ? two[0] : o, snd = two ? two[1] : null;
        if (!pic || !httpAddress(pic.url) || (two && (!snd || !httpAddress(snd.url)))) continue;
        const head = pic.http_headers || o.http_headers, ua = head && typeof head['User-Agent'] === 'string' ? head['User-Agent'] : '';
        const live = o.is_live === true || o.live_status === 'is_live';
        return { ok: true, url: pic.url, audio: snd ? snd.url : null, ua: /^[\x20-\x7e]{1,300}$/.test(ua) ? ua : null, dur: !live && isNum(o.duration) && o.duration > 0 ? o.duration : 0, live: live,
            title: typeof o.title === 'string' ? o.title.slice(0, 200) : '' };
    }
    return { ok: false };
}

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const clean = (s, n) => String(typeof s === 'string' ? s : '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
/** One entry the page shows: its own id keeps it apart from the links ('yt:' and YouTube's id). */
function entry(o) {
    const live = o.live === true || o.live_status === 'is_live';
    return { id: 'yt:' + o.id, url: 'https://www.youtube.com/watch?v=' + o.id, name: clean(o.title, 100) || 'YouTube video', kind: 'youtube',
        label: clean(o.channel || o.uploader, 60) || 'YouTube', yt: true, folder: '', fav: false, added: 0, pos: 0,
        dur: !live && isNum(o.duration) && o.duration > 0 ? o.duration : 0, live: live, played: 0 };
}
/** The videos of a -J search: only entries with a YouTube id, each once, at most a page. */
function parseSearch(text) {
    let o;
    try { o = JSON.parse(String(text || '')); } catch (e) { return null; }
    if (!o || !Array.isArray(o.entries)) return null;
    return entries(o.entries);
}
function entries(list) {
    const seen = {}, out = [];
    list.forEach((x) => {
        if (!x || typeof x !== 'object' || !YT_ID.test(String(x.id)) || seen[x.id] || out.length >= FOUND_MAX) return;
        if (x.ie_key && x.ie_key !== 'Youtube') return;   // a channel or a playlist in the results
        seen[x.id] = true;
        out.push(entry(x));
    });
    return out;
}

/**
 * yt-dlp's error text as words for the page. net: the internet, tried again by pressing Play; unsupported: yt-dlp does
 * not know the site, so a site's link is given to the player as it is.
 */
function explain(err, site) {
    const e = String(err || '');
    if (/Unsupported URL/i.test(e)) return { why: 'This site is not known for video.', unsupported: true };
    if (/Sign in to confirm|confirm your age|age.restricted|inappropriate for some users/i.test(e)) {
        return { why: 'YouTube wants a sign in for this video, and Video never signs in.' };
    }
    if (!/youtube/i.test(e) && /logged.in|log in|login|sign in|--cookies/i.test(e)) return { why: 'The site wants a sign in for this video, and Video never signs in.' };
    if (/Private video|Video unavailable|not available|has been removed|members.only|Join this channel|This live event will begin/i.test(e)) {
        return { why: 'This video is not available.' };
    }
    if (/getaddrinfo|Name or service not known|Temporary failure in name resolution|Network is unreachable|timed out|Connection (refused|reset)|Unable to download (API|webpage)|HTTP Error 5\d\d/i.test(e)) {
        return { why: 'No internet: ' + (site ? 'the site' : 'YouTube') + ' could not be asked. Play tries again.', net: true };
    }
    return { why: site ? 'The site did not give its video.' : 'YouTube did not give this video. It works again once Video is updated.' };
}
/** The first error line, short, for the log (never the address or the search words: yt-dlp puts the id there at most). */
function errLine(err) {
    const l = String(err || '').split(/\r?\n/).filter((x) => /ERROR/.test(x))[0] || String(err || '').split(/\r?\n/)[0] || '';
    return l.replace(/https?:\/\/\S+/g, '<address>').slice(0, 160);
}

/** The search typed on the screen: letters, digits, the symbols, single spaces (none first), 'del' and 'clear'. */
function typeWords(text, key) {
    text = String(text == null ? '' : text);
    key = String(key == null ? '' : key);
    if (key === 'del') return text.slice(0, -1);
    if (key === 'clear') return '';
    if (key === ' ' || key === 'space') return text && !/ $/.test(text) && text.length < MAX_WORDS ? text + ' ' : text;
    if (!key || /[\s\u0000-\u001f\u007f]/.test(key)) return text;
    text += key;
    return text.length > MAX_WORDS ? text.slice(0, MAX_WORDS) : text;
}

/**
 * new YouTube({ run, now, log, direct, ready }): run(args, ms) resolves with { code, out, err, why } (why: 'start' when the program
 * did not start, 'time' when it was stopped after ms, 'big' when its output was too much, 'stop' when stop() ended it).
 * direct: direct.js, asked first; none: only run(). ready(): is yt-dlp installed.
 *
 * said: the last times, for the report: { search, address } as "YouTube 0.4 s (...)" or "yt-dlp 12.0 s"; an address that
 * took both ways has both, so the report says why the short one was not enough.
 */
class YouTube {
    constructor(o) {
        o = o || {};
        this.runIt = o.run;
        this.now = o.now || Date.now;
        this.log = o.log || { info() {}, warn() {} };
        this.kept = {};      // address -> { at, r }
        this.found = {};     // words -> { at, list }
        this.flying = {};    // address -> the promise already asking
        this.first = {};     // address -> the short way's promise, asked ahead or by a resolve
        this.long = {};      // address -> true: the short way's address did not play, so yt-dlp is asked
        this.went = {};      // address -> { at, line, why }: how the short way ended without a video: 'signin', 'dead' (its address did not play) or 'none'
        this.stops = {};     // address -> stops the yt-dlp asking for it
        this.direct = o.direct || null;
        this.ready = o.ready || (() => true);
        this.said = { search: null, address: null };
    }
    /** The short way's times and what came of it, to the log and the report: never the address, the id or the words. */
    note(what, how, t0, t, end, before) {
        const line = (what === 'address' && before ? before + '; then ' : '') + how + ' ' + (t ? D.timed(t) : ((this.now() - t0) / 1000).toFixed(1) + ' s') + (end ? ', ' + end : '');
        this.said[what] = line;
        this.log.info('youtube: ' + what + ': ' + line);
    }
    /**
     * The short way for a link: { ok, url, ... } like resolve, { ok: false, net } without internet, or null when it has no
     * answer and yt-dlp is to be asked. A connection that broke is tried once more: a phone's internet does that.
     */
    short(url, site) {
        const id = !site && this.direct && !this.long[url] ? D.videoId(url) : null;
        if (!id) return Promise.resolve(null);
        if (this.first[url]) return this.first[url];
        const p = this.twice('address', () => this.direct.address(id)).then((x) => {
            delete this.first[url];
            if (x.net) return { ok: false, net: true, why: NO_NET + ' Play tries again.' };
            if (!x.v || !x.v.r.ok) {
                this.went[url] = { at: this.now(), line: this.said.address, why: x.v && x.v.r.why === 'LOGIN_REQUIRED' ? 'signin' : 'none' };
                YouTube.trim(this.went);
                return null;
            }
            const got = Object.assign({ way: 'direct' }, x.v.r);
            this.kept[url] = { at: this.now(), r: got, line: this.said.address };
            YouTube.trim(this.kept);
            return got;
        });
        this.first[url] = p;
        return p;
    }
    /** One question to the short way, once more when the connection broke: { v } its answer, { net } no internet, {} no answer. */
    twice(what, ask) {
        const t0 = this.now();
        const go = (left) => {
            let p;
            try { p = Promise.resolve(ask()); } catch (e) { p = Promise.reject(e); }
            return p.then((v) => {
                const bad = v.r && !v.r.ok ? v.r.why : v.r || v.list ? null : 'answer ' + v.status + ' not understood';
                this.note(what, 'YouTube', t0, v.t, bad);
                return { v: v };
            }, (e) => {
                const broke = /^(ETIMEDOUT|ETIMEOUT|ECONNRESET|EPIPE)$/.test(String(e && e.code)) || /socket hang up|cut off/.test(String(e && e.message));
                this.note(what, 'YouTube', t0, e && e.t, 'failed: ' + String((e && (e.code || e.message)) || e).slice(0, 60) + (e && e.step === 'name' ? ' (name)' : ''));
                if (D.offline(e)) return { net: true };
                if (!broke) return {};
                return left > 0 ? go(left - 1) : { net: true };
            });
        };
        return go(1);
    }
    /** A link opened on the screen: its address asked for before Play is pressed, the short way only (nothing is started). */
    ahead(url, site) {
        const had = this.kept[url];
        if ((had && this.now() - had.at < RESOLVED_KEEP_MS) || this.flying[url]) return;
        this.short(url, site).catch(() => { /* Play asks again */ });
    }
    /** Is yt-dlp being asked for this address (it takes longer: the page says so). */
    slow(url) { return !!this.stops[url]; }
    /** What the page says meanwhile: why the short way was not enough, when that is known. */
    slowSays(url) {
        const w = this.went[url];
        return (w && w.why === 'signin' ? 'YouTube wanted a sign in. Trying another way, this takes longer...' : w && w.why === 'dead' ? 'The video did not start. Trying another way, this takes longer...'
            : 'Finding the video another way, this takes longer...');
    }
    /** Nobody waits for this address any more: the yt-dlp asking for it ends, the head unit has other work. */
    cancel(url) { const f = this.stops[url]; if (f) { delete this.stops[url]; f(); } }
    ask(args, ms, onStop) {
        let p;
        try {
            const ran = this.runIt(args, ms);
            if (onStop && ran && typeof ran.stop === 'function') onStop(ran.stop);
            p = Promise.resolve(ran);
        } catch (e) { p = Promise.resolve({ code: -1, out: '', err: String(e), why: 'start' }); }
        return p.then((r) => r || { code: -1, out: '', err: '', why: 'start' }, (e) => ({ code: -1, out: '', err: String(e), why: 'start' }));
    }
    static trim(map) {
        const k = Object.keys(map);
        if (k.length > KEEP_MAX) k.sort((a, b) => map[a].at - map[b].at).slice(0, k.length - KEEP_MAX).forEach((x) => { delete map[x]; });
    }
    /** The address the player opens for a link: { ok, url, dur, live, title } or { ok: false, why, net, unsupported }. */
    resolve(url, site) {
        const t = this.now(), had = this.kept[url];
        if (had && t - had.at < RESOLVED_KEEP_MS) return Promise.resolve(had.r);
        if (this.flying[url]) return this.flying[url];
        const p = this.short(url, site).then((got) => {
            if (got) return got;
            if (!this.ready()) return { ok: false, why: 'The YouTube part is not installed: install Video again from the MGU Store.', missing: true };
            return this.through(url, site);
        });
        this.flying[url] = p;
        const over = () => { if (this.flying[url] === p) delete this.flying[url]; };
        p.then(over, over);
        return p;
    }
    /** The address from yt-dlp. */
    through(url, site) {
        const t0 = this.now(), asked = this.ask(resolveArgs(url), RESOLVE_MS, (stop) => { this.stops[url] = stop; });
        return asked.then((r) => {
            delete this.stops[url];
            this.note('address', 'yt-dlp', t0, null, r.why ? 'ended: ' + r.why : r.code ? 'exit ' + r.code : null, this.went[url] && this.went[url].line);
            if (r.why === 'stop') return { ok: false, why: 'Stopped.', stopped: true };
            if (r.why === 'start') return { ok: false, why: 'The YouTube part did not start.' };
            if (r.why === 'time') return { ok: false, why: (site ? 'The site' : 'YouTube') + ' did not answer in ' + RESOLVE_MS / 1000 + ' s. Play tries again.', net: true };
            const got = r.code === 0 ? parseResolved(r.out) : { ok: false };
            if (got.ok) {
                this.kept[url] = { at: this.now(), r: got };
                YouTube.trim(this.kept);
                this.log.info('youtube: address found' + (got.live ? ', live' : ''));
                return got;
            }
            const x = explain(r.err, site);
            this.log.warn('youtube: no address: ' + (errLine(r.err) || 'exit ' + r.code));
            return { ok: false, why: x.why, net: !!x.net, unsupported: !!x.unsupported };
        });
    }
    /** An address that did not play is asked for again the next time, by yt-dlp when it came the short way: true then. why: the player's words. */
    forget(url, why) {
        const had = this.kept[url];
        delete this.kept[url];
        if (!had || had.r.way !== 'direct') return false;
        this.long[url] = true;
        this.went[url] = { at: this.now(), line: (had.line || 'YouTube') + ', did not play' + (why ? ': ' + String(why).slice(0, 80) : ''), why: 'dead' };
        YouTube.trim(this.went);
        return true;
    }
    /** Videos for the words: { ok, list } or { ok: false, why }. */
    search(words) {
        const w = cleanWords(words), t = this.now();
        if (!w) return Promise.resolve({ ok: false, why: 'Type what to look for.' });
        const had = this.found[w.toLowerCase()];
        if (had && t - had.at < SEARCH_KEEP_MS) return Promise.resolve({ ok: true, list: had.list });
        const keep = (list) => {
            this.found[w.toLowerCase()] = { at: this.now(), list: list };
            YouTube.trim(this.found);
            this.log.info('youtube: search, ' + list.length + ' found');
            return { ok: true, list: list };
        };
        const first = this.direct ? this.twice('search', () => this.direct.search(w)) : Promise.resolve({});
        return first.then((x) => {
            if (x.net) return { ok: false, why: NO_NET + ' Search again.' };
            const list = x.v && x.v.list ? entries(x.v.list) : null;
            if (list && list.length) return keep(list);
            return this.ready() ? this.searchLong(w, keep) : { ok: false, why: 'YouTube did not answer the search. It works again once Video is updated.' };
        });
    }
    /** The search through yt-dlp. */
    searchLong(w, keep) {
        const t0 = this.now();
        return this.ask(searchArgs(w), SEARCH_MS).then((r) => {
            this.note('search', 'yt-dlp', t0, null, r.why ? 'ended: ' + r.why : r.code ? 'exit ' + r.code : null);
            if (r.why === 'start') return { ok: false, why: 'The YouTube part did not start.' };
            if (r.why === 'time') return { ok: false, why: 'YouTube did not answer in ' + SEARCH_MS / 1000 + ' s. Search again.' };
            const list = r.code === 0 ? parseSearch(r.out) : null;
            if (!list) {
                this.log.warn('youtube: search failed: ' + (errLine(r.err) || 'exit ' + r.code));
                const x = explain(r.err, false);
                return { ok: false, why: x.net ? 'No internet: YouTube could not be asked.' : 'YouTube did not answer the search. It works again once Video is updated.' };
            }
            return keep(list);
        });
    }
}

/** What the last search found, shown on the YouTube page and opened like a link (ids 'yt:'). Not kept in the car. */
class Found {
    constructor(list) { this.list = Array.isArray(list) ? list.slice(0, FOUND_MAX) : []; }
    set(list) { this.list = Array.isArray(list) ? list.slice(0, FOUND_MAX) : []; }
    get(id) { return this.list.filter((l) => l.id === String(id))[0] || null; }
    static demo() {
        return new Found([['dQa1Lk0trk1', 'G20 on track, full lap', 'Channel A', 552], ['dQa1Lk0trk2', 'First track day tips', 'Channel B', 880],
            ['dQa1Lk0trk3', 'Brakes after 10 laps', 'Channel C', 475], ['dQa1Lk0trk4', 'B48 on the limit', 'Channel D', 1263],
            ['dQa1Lk0trk5', 'Wet line explained', 'Channel E', 747], ['dQa1Lk0trk6', 'Tyre pressures', 'Channel F', 511],
            ['dQa1Lk0trk7', 'Onboard, evening', 'Channel G', 1876], ['dQa1Lk0trk8', 'Cool down lap', 'Channel H', 348]]
            .map((q) => entry({ id: q[0], title: q[1], channel: q[2], duration: q[3] })));
    }
}
const NO_NET = 'No internet: YouTube could not be asked.';
const DEMO_WORDS = 'g20 track day';

/**
 * A program started with fixed arguments (never a shell): its output and error text, stopped after ms. wrap(name, fn):
 * the app's guard around its stream, exit and time handlers (a throw in one would end the app, F205); none: as they are.
 */
function run(cmd, args, ms, spawn, wrap) {
    const w = wrap || ((name, fn) => fn);
    const file = Array.isArray(cmd) ? cmd[0] : cmd, pre = Array.isArray(cmd) ? cmd.slice(1) : [];
    let stop = () => {};
    const p = new Promise((resolve) => {
        let out = '', err = '', done = false, cp = null, timer = null;
        const end = (code, why) => {
            if (done) return;
            done = true;
            if (timer) clearTimeout(timer);
            resolve({ code: code, out: out, err: err, why: why });
        };
        try { cp = spawn('' + file, pre.concat(args), { stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { err = String(e); end(-1, 'start'); return; }
        stop = (why) => { try { cp.kill(); } catch (e) { /* gone */ } end(-1, why); };
        timer = setTimeout(w('yt-dlp time', () => stop('time')), ms);
        cp.stdout.setEncoding('utf8');
        cp.stderr.setEncoding('utf8');
        cp.stdout.on('data', w('yt-dlp out', (s) => { out += s; if (out.length > MAX_OUT) stop('big'); }));
        cp.stderr.on('data', w('yt-dlp said', (s) => { if (err.length < 16000) err += s; }));
        cp.on('error', w('yt-dlp end', (e) => { err += String(e && e.message || e); end(-1, 'start'); }));
        cp.on('close', w('yt-dlp end', (code) => end(typeof code === 'number' ? code : -1, null)));
    });
    p.stop = () => stop('stop');   // nobody waits for it any more
    return p;
}

module.exports = { needs, resolveArgs, searchArgs, cleanWords, parseResolved, parseSearch, explain, errLine, typeWords, YouTube, Found, run, DEMO_WORDS,
    FORMAT, FOUND_MAX, MAX_WORDS, NO_NET, RESOLVE_MS, SEARCH_MS, RESOLVED_KEEP_MS, SEARCH_KEEP_MS };
