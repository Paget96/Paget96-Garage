// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Video's short way to YouTube: the search and a video's address asked of YouTube itself in one request, without starting
 * yt-dlp. On a busy head unit starting yt-dlp (Python and its extractors) takes far longer than the request does, so this
 * way goes first and yt-dlp stays for everything it does not answer: live videos, playlists, channels, other sites, a
 * video YouTube will not give this way, and the day YouTube changes something (youtube.js decides).
 *
 * YouTube answers a stranger's first question with a visitor's number and asks a player without one to sign in, so the
 * number it gave is sent back with the next questions, as every browser does. It is nobody's account, stays in memory and
 * goes when the app ends.
 *
 * Nothing is signed in and no key is sent. The words and the video's id go to YouTube and nowhere else, never to the log.
 *
 *   new Direct({ dns, certs, now })
 *     request(o)      one https request: { status, body (Buffer, unpacked), t } or an Error (e.step 'name': the lookup).
 *                     t: { name, connect, answer, all, bytes }, milliseconds and the bytes that came
 *     warm()          the connection and the visitor's number, ahead of time
 *     search(words)   { list (as yt-dlp's entries, youtube.js entry()), t }; list null when the answer is not understood
 *     address(id)     { r: { ok, url, audio, ua, dur, live, title } or { ok: false, why }, t }
 *   videoId(url)      the id in a YouTube video's address, or null
 *   parseFound(o), pick(o)   the answers read, on their own for the tests
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const fs = require('fs');
const https = require('https');
const tls = require('tls');
const zlib = require('zlib');
const Uplink = (function () { try { return require('./garage_uplink'); } catch (e) { return require('../../lib/uplink'); } })();

const HOST = 'youtubei.googleapis.com';
const WAIT_MS = 8000;               // a request without its whole answer by then is given up (yt-dlp is asked next)
const MAX_BYTES = 6 * 1024 * 1024;  // unpacked
const NAME_KEEP_MS = 5 * 60000;     // an address looked up is used again this long
const VISITOR_KEEP_MS = 6 * 3600000;
const MAX_HEIGHT = 720;             // the screen's
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
// who asks: the client whose answers hold plain addresses, no script to run over them
const PLAYER_CLIENT = { clientName: 'VISIONOS', clientVersion: '1.02', deviceMake: 'Apple', deviceModel: 'RealityDevice17,1', osName: 'visionOS', osVersion: '26.5.23O471',
    hl: 'en', timeZone: 'UTC', utcOffsetMinutes: 0, userAgent: UA };
const PLAYER_HEAD = { 'X-Youtube-Client-Name': '101', 'X-Youtube-Client-Version': '1.02', 'User-Agent': UA };
const SEARCH_CLIENT = { clientName: 'WEB', clientVersion: '2.20261210.01.00', hl: 'en', gl: 'US' };
const VIDEOS_ONLY = 'EgIQAQ==';     // YouTube's filter: videos, no channels and playlists

const isNum = (x) => typeof x === 'number' && isFinite(x);

/** The video's id in a YouTube address (watch, youtu.be, shorts, live, embed), or null. */
function videoId(url) {
    const m = /^(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/|embed\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/i.exec(String(url || ''));
    return m ? m[1] : null;
}

const words = (o) => (o && typeof o.simpleText === 'string' ? o.simpleText : o && Array.isArray(o.runs) ? o.runs.map((r) => (r && typeof r.text === 'string' ? r.text : '')).join('') : '');
/** "9:12" or "1:02:33" in seconds, 0 when it is neither. */
function seconds(s) {
    if (!/^\d{1,3}(:\d{2}){1,2}$/.test(String(s))) return 0;
    return String(s).split(':').reduce((a, x) => a * 60 + +x, 0);
}
/** The videos in a search's answer, in its order, as yt-dlp's entries: { id, title, channel, duration, live }; null: not understood. */
function parseFound(o) {
    const out = [];
    let left = 60000;   // things looked at: an answer is some thousand
    const walk = (x, d) => {
        if (!x || typeof x !== 'object' || d > 24 || left-- < 0) return;
        if (Array.isArray(x)) { x.forEach((y) => walk(y, d + 1)); return; }
        Object.keys(x).forEach((k) => {
            if (k === 'videoRenderer') { one(x[k]); return; }
            if (/^(adSlot|reelShelf|shelf|promoted)/.test(k)) return;   // adverts, and rows that are not what was asked for
            walk(x[k], d + 1);
        });
    };
    const one = (v) => {
        if (!v || !YT_ID.test(String(v.videoId))) return;
        const live = JSON.stringify([v.badges || null, v.thumbnailOverlays || null]).search(/BADGE_STYLE_TYPE_LIVE_NOW|"style":"LIVE"/) >= 0;
        out.push({ id: v.videoId, title: words(v.title), channel: words(v.ownerText) || words(v.longBylineText), duration: live ? 0 : seconds(words(v.lengthText)), live: live });
    };
    walk(o && o.contents, 0);
    return out.length ? out : null;
}

const plain = (f) => f && typeof f.url === 'string' && f.url.length < 16000 && /^https:\/\/[^\s]+$/.test(f.url);
/**
 * The addresses for the player out of YouTube's answer: the picture as H.264 not above the screen's 720 and the sound as
 * stereo AAC in the video's own language, the same choice youtube.js FORMAT makes. No such pair, a live video or a
 * refusal: { ok: false, why } with YouTube's own word for it, and yt-dlp is asked.
 */
function pick(o) {
    const st = o && o.playabilityStatus, d = (o && o.videoDetails) || {}, s = o && o.streamingData;
    if (!st || st.status !== 'OK') return { ok: false, why: String((st && st.status) || 'no status').slice(0, 40) };
    if (d.isLive || d.isLiveContent && s && s.hlsManifestUrl) return { ok: false, why: 'live' };
    const all = s && Array.isArray(s.adaptiveFormats) ? s.adaptiveFormats.filter(plain) : [];
    const best = (list, key) => list.reduce((a, b) => (!a || key(b) > key(a) ? b : a), null);
    // a wide clip's short side is what 720 means, as YouTube itself counts it (a phone's upright video is 720 x 1280)
    const side = (f) => Math.min(+f.width || Infinity, +f.height || 0);
    const v = best(all.filter((f) => /^video\/mp4;.*avc1/.test(f.mimeType) && side(f) > 0 && side(f) <= MAX_HEIGHT), (f) => side(f) * 1e9 + (+f.bitrate || 0));
    const snd = all.filter((f) => /^audio\/mp4;.*mp4a/.test(f.mimeType)), first = snd.filter((f) => f.audioTrack && f.audioTrack.audioIsDefault);
    const own = first.length ? first : snd, two = own.filter((f) => f.audioChannels === 2);
    const a = best(two.length ? two : own, (f) => +f.bitrate || 0);
    if (!v || !a) return { ok: false, why: 'no plain address' };
    const dur = +d.lengthSeconds || (+v.approxDurationMs || 0) / 1000;
    return { ok: true, url: v.url, audio: a.url, ua: UA, dur: isNum(dur) && dur > 0 ? dur : 0, live: false, title: typeof d.title === 'string' ? d.title.slice(0, 200) : '' };
}

class Direct {
    constructor(o) {
        o = o || {};
        this.dns = o.dns || (() => []);
        this.certs = o.certs || null;    // the certificates that come with the player: newer than the head unit's own
        this.now = o.now || Date.now;
        this.names = {};                 // host -> { at, ip }
        this.visitor = null;             // the visitor's number YouTube gave: { at, id }
        this.agent = null;
        this.context = undefined;
    }
    /** One connection a host kept open between requests (the second one needs no name, no handshake), four at most. */
    use() {
        if (this.context === undefined) {
            this.context = null;
            try {
                const all = fs.readFileSync(this.certs, 'latin1').match(/-----BEGIN CERTIFICATE-----[^-]+-----END CERTIFICATE-----/g);
                if (all && all.length) this.context = tls.createSecureContext({ ca: all });
            } catch (e) { /* not installed: the program's own */ }
        }
        if (!this.agent) this.agent = new https.Agent({ keepAlive: true, maxSockets: 4, maxFreeSockets: 2 });
        return this.agent;
    }
    lookup(t, t0) {
        const via = Uplink.lookupVia(this.dns());
        return (host, lo, cb) => {
            if (typeof lo === 'function') { cb = lo; lo = {}; }
            const all = lo && lo.all, had = this.names[host];
            const say = (ip) => { t.name = this.now() - t0; if (all) cb(null, [{ address: ip, family: 4 }]); else cb(null, ip, 4); };
            if (had && this.now() - had.at < NAME_KEEP_MS) { say(had.ip); return; }
            via(host, {}, (e, ip) => {
                if (e) { cb(e); return; }
                this.names[host] = { at: this.now(), ip: ip };
                say(ip);
            });
        };
    }
    /** o: { host, path, head, body, max, ms }; body: an object, sent as JSON (POST), else a GET. */
    request(o) {
        const t0 = this.now(), t = { name: 0, connect: 0, answer: 0, all: 0, bytes: 0 };
        return new Promise((resolve, reject) => {
            const text = o.body ? Buffer.from(JSON.stringify(o.body), 'utf8') : null, max = o.max || MAX_BYTES;
            let done = false, timer = null, req = null;
            const end = (e, v) => {
                if (done) return;
                done = true;
                clearTimeout(timer);
                t.all = this.now() - t0;
                if (e) {
                    delete this.names[o.host];   // the address may be the reason: looked up again the next time
                    if (req) { try { req.abort(); } catch (x) { /* closed already */ } }
                    e.t = t;
                    reject(e);
                } else resolve(v);
            };
            // a throw in one of these would end the app (T688): it ends this request with the error instead
            const guard = (fn) => (a, b) => { try { fn(a, b); } catch (e) { end(e); } };
            const head = Object.assign({ 'Accept-Encoding': 'gzip', Accept: '*/*' }, o.head);
            if (text) { head['Content-Type'] = 'application/json'; head['Content-Length'] = text.length; }
            timer = setTimeout(guard(() => { const e = new Error('no answer in time'); e.code = 'ETIMEDOUT'; end(e); }), o.ms || WAIT_MS);
            try {
                const agent = this.use();
                const opt = { host: o.host, port: o.port || 443, path: o.path, method: text ? 'POST' : 'GET', servername: o.host, agent: agent, lookup: this.lookup(t, t0), headers: head };
                if (this.context) opt.secureContext = this.context;
                req = https.request(opt, guard((res) => {
                    t.answer = this.now() - t0;
                    const parts = [];
                    res.on('data', guard((b) => { t.bytes += b.length; if (t.bytes > max) end(new Error('too large')); else parts.push(b); }));
                    res.on('aborted', guard(() => end(new Error('cut off'))));
                    res.on('error', guard((e) => end(e)));
                    res.on('end', guard(() => {
                        const all = Buffer.concat(parts), ok = (b) => end(null, { status: res.statusCode, body: b, t: t });
                        if (!/gzip/i.test(String(res.headers['content-encoding']))) { ok(all); return; }
                        zlib.gunzip(all, { maxOutputLength: MAX_BYTES }, guard((e, b) => { if (e || b.length > MAX_BYTES) end(e || new Error('too large')); else ok(b); }));
                    }));
                }));
                req.on('error', guard((e) => end(e)));
                req.on('socket', guard((s) => { if (s.connecting) s.once('secureConnect', () => { t.connect = this.now() - t0; }); }));
                req.end(text || undefined);
            } catch (e) { end(e); }
        });
    }
    /** One question to YouTube: its answer read, with how long reading it took. */
    ask(what, client, body, head) {
        const v = this.visitor && this.now() - this.visitor.at < VISITOR_KEEP_MS ? this.visitor.id : null;
        const all = Object.assign({ context: { client: Object.assign({}, client, v ? { visitorData: v } : null) } }, body);
        const heads = Object.assign({}, head, v ? { 'X-Goog-Visitor-Id': v } : null);
        return this.request({ host: HOST, path: '/youtubei/v1/' + what + '?prettyPrint=false', body: all, head: heads }).then((r) => {
            const t1 = this.now();
            let o = null;
            if (r.status === 200) { try { o = JSON.parse(r.body.toString('utf8')); } catch (e) { /* not its JSON: null */ } }
            r.t.read = this.now() - t1;
            const got = !v && o && o.responseContext && o.responseContext.visitorData;
            if (typeof got === 'string' && /^[A-Za-z0-9%_=-]{8,400}$/.test(got)) {
                try { this.visitor = { at: this.now(), id: decodeURIComponent(got) }; } catch (e) { /* not a number of theirs */ }
            }
            return { o: o, status: r.status, t: r.t };
        });
    }
    /** The connection opened and the visitor's number asked for before they are needed, so the first Play waits for neither. */
    warm() {
        if (this.visitor && this.now() - this.visitor.at < VISITOR_KEEP_MS) return Promise.resolve(false);
        if (!this.warming) {
            const over = () => { this.warming = null; };
            this.warming = this.ask('visitor_id', SEARCH_CLIENT, {});
            this.warming.then(over, over);
        }
        return this.warming.then(() => !!this.visitor);
    }
    search(w) {
        return this.ask('search', SEARCH_CLIENT, { query: String(w), params: VIDEOS_ONLY }).then((r) => ({ list: r.o ? parseFound(r.o) : null, status: r.status, t: r.t }));
    }
    address(id) {
        const once = () => this.ask('player', PLAYER_CLIENT, { videoId: String(id), contentCheckOk: true, racyCheckOk: true }, PLAYER_HEAD)
            .then((r) => ({ r: r.o ? pick(r.o) : { ok: false, why: 'answer ' + r.status }, t: r.t }));
        // a number YouTube does not take any more: a new one, once
        return this.warm().then(once).then((x) => {
            if (x.r.ok || x.r.why !== 'LOGIN_REQUIRED') return x;
            this.visitor = null;
            return this.warm().then(once);
        });
    }
}
/** The request found no way out at all (no name, no route): yt-dlp would only take longer to say the same. */
function offline(e) {
    return !!e && (e.step === 'name' || /^(ENETUNREACH|EHOSTUNREACH|ECONNREFUSED|ENETDOWN|EACCES|EPERM)$/.test(String(e.code)));
}
/** The times of one request in a few words, for the log and the report: "0.4 s (name 40, link 120, answer 300 ms), 23 KB". */
function timed(t) {
    if (!t) return '';
    return (t.all / 1000).toFixed(1) + ' s (name ' + t.name + ', link ' + t.connect + ', answer ' + t.answer + (isNum(t.read) ? ', reading ' + t.read : '') + ' ms), ' + Math.round(t.bytes / 1024) + ' KB';
}

module.exports = { Direct, videoId, parseFound, pick, seconds, offline, timed, HOST, WAIT_MS, UA };
