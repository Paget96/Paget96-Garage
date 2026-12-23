// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The weather where the car is, or at a place the driver picks (T793): now and the next six days, from Open-Meteo.com (data CC BY 4.0, free
 * for open source and non-commercial use, no account and no key; the page names them).
 *
 * Only with Weather on in Settings (off by default), and only while the Weather page is on the screen. What is sent: the
 * coordinates to a hundredth of a degree, about a kilometre, of the car (owner 2026-12-23: found by itself) or, once the
 * driver picked a place, of that place and never the car's; and the letters typed in the search. Where the car is comes
 * from Datalog (lib/placeshare.js): Standby lists no position signal, as iDrive 8 can refuse an app that does.
 *
 *   new Weather({ dataDir, log, mono, date })   the place and the last forecast, kept in weather.json
 *   tick(on)        on every clock step; on: the page is shown. Fetches when the forecast is EVERY_MS old
 *   refresh()       the button: now, at most once every AGAIN_MS
 *   search(text)    looks the place up; the answer is in found
 *   pick(place)     takes one of found, forgets the old forecast
 *   here()          back to where the car is
 *   view()          { place, auto, lost, at, now, days, step, text, busy } for the page
 *
 * Network (as Health's online.js): no internet of its own; the MGU Store uplink's lease gives the DNS servers. https
 * only, two hosts, no redirects, a size limit, a time limit on every wait. Node 8: builtins only.
 */
const fs = require('fs');
const path = require('path');
const tls = require('tls');
const https = require('https');
const Uplink = (function () { try { return require('./garage_uplink'); } catch (e) { return require('../../lib/uplink'); } })();
const durable = (function () { try { return require('./kit/durable'); } catch (e) { return require('../../kit/runtime/durable'); } })();

const SEARCH_HOST = 'geocoding-api.open-meteo.com', DATA_HOST = 'api.open-meteo.com';
const HOSTS = [SEARCH_HOST, DATA_HOST];
const WAIT_MS = 12000, MAX_BYTES = 256 * 1024;
const EVERY_MS = 15 * 60000;         // a new forecast while the page is shown
const AGAIN_MS = 60000;              // after a failure, and between two presses of Refresh
const LEASE_MS = 5000;               // offline: how often the uplink is looked at again
const MOVED = 0.1;                   // degrees, about 10 km: this far from the forecast's place a new one is asked for
const LOST_MS = 20000;               // no word from Datalog for this long with the page open: said on the page
const HERE = 'Where you are';
const FOUND = 5, NAME_MAX = 40, DAYS = 7;
const isNum = (v) => typeof v === 'number' && isFinite(v);
// the clock is at least the day this was written or put on the car, else it is wrong (F338)
const CLOCK_FLOOR = (function () {
    let t = Date.UTC(2026, 11, 22);
    try { t = Math.max(t, fs.statSync(__filename).mtime.getTime()); } catch (e) { /* the day it was written */ }
    return t;
})();
/** The one certificate fault forgiven: "not valid yet" while the head unit's clock is surely wrong. */
const datesOnly = (authErr, now, floor) => authErr === 'CERT_NOT_YET_VALID' && now < (floor === undefined ? CLOCK_FLOOR : floor);

/** The uplink's lease, { dns: [ip] } while online, else null. */
function lease(dataDir) {
    for (const f of [dataDir && path.join(dataDir, 'uplink.json'), '/run/mgu-uplink/lease.json']) {
        if (!f) continue;
        try {
            const l = JSON.parse(fs.readFileSync(f, 'utf8'));
            const d = (Array.isArray(l.dns) ? l.dns : []).filter(Uplink.dnsServer);
            if (d.length) return { dns: d };
        } catch (e) { /* not there: offline */ }
    }
    return null;
}

/** One GET of a small JSON text from one of the two hosts. */
function get(host, pathq, dns) {
    return new Promise((resolve, reject) => {
        if (HOSTS.indexOf(host) < 0) return reject(new Error('not an allowed address'));
        let done = false, req = null;
        const end = (e, v) => { if (done) return; done = true; clearTimeout(t); if (e) { try { req.abort(); } catch (x) { /* gone */ } reject(e); } else resolve(v); };
        const t = setTimeout(() => end(new Error('no answer in time')), WAIT_MS);
        req = https.get({ host: host, path: pathq, lookup: Uplink.lookupVia(dns), servername: host, rejectUnauthorized: false, agent: false,
            headers: { 'User-Agent': 'Paget96-Garage-Standby', Accept: 'application/json' } }, (res) => {
            const s = res.socket, c = s && s.getPeerCertificate && s.getPeerCertificate();
            const authErr = s && s.authorizationError ? String(s.authorizationError) : null;
            if (authErr && !datesOnly(authErr, Date.now())) return end(new Error('the server could not be checked (' + authErr + ')'));
            if (!c || tls.checkServerIdentity(host, c)) return end(new Error('the server could not be checked'));
            if (res.statusCode !== 200) return end(new Error('the server answered ' + res.statusCode));
            const parts = [];
            let n = 0;
            res.on('data', (b) => { n += b.length; if (n > MAX_BYTES) end(new Error('too large')); else parts.push(b); });
            res.on('end', () => end(null, Buffer.concat(parts).toString('utf8')));
            res.on('aborted', () => end(new Error('the answer was cut off')));
            res.on('error', end);
        });
        req.on('error', (e) => end(e));
    });
}

/* ---------- what comes back, each field tested ---------- */

const word = (s) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, 60) : '');
// the screen's fonts hold Latin and Cyrillic letters: a name in another script would come out empty
const drawable = (s) => /^[\u0020-\u024F\u0400-\u045F\u1E00-\u1EFF\u2019]+$/.test(s) && /[A-Za-z\u00C0-\u024F\u0400-\u045F]/.test(s);
/** A place as kept: { name, area, lat, lon }, or null. */
function placeOf(p) {
    if (!p || typeof p !== 'object') return null;
    const name = word(p.name), lat = isNum(p.lat) ? p.lat : p.latitude, lon = isNum(p.lon) ? p.lon : p.longitude;
    if (!name || !drawable(name) || !isNum(lat) || !isNum(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    const area = p.area !== undefined ? word(p.area) : [word(p.admin1), word(p.country)].filter((s, i, all) => s && s !== name && drawable(s) && all.indexOf(s) === i).join(', ');
    return { name: name, area: area, lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 };
}
/** The search's answer: at most FOUND places. */
function placesOf(text) {
    let o = null;
    try { o = JSON.parse(text); } catch (e) { return []; }
    const seen = {};
    return (o && Array.isArray(o.results) ? o.results : []).map(placeOf).filter((p) => {
        const k = p && p.name + '|' + p.area;
        return p && !seen[k] && (seen[k] = true);
    }).slice(0, FOUND);
}
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** The forecast: { now: { t, feels, code, wind, day }, days: [{ date, code, lo, hi, rain }] }, or null when it is none. */
function forecastOf(o) {
    const c = o && o.current, d = o && o.daily;
    if (!c || !isNum(c.temperature_2m) || !isNum(c.weather_code) || !d || !Array.isArray(d.time)) return null;
    const at = (a, i) => (Array.isArray(a) && isNum(a[i]) ? a[i] : null);
    const days = d.time.slice(0, DAYS).map((date, i) => ({ date: DAY_RE.test(date) ? date : null, code: at(d.weather_code, i),
        lo: at(d.temperature_2m_min, i), hi: at(d.temperature_2m_max, i), rain: at(d.precipitation_probability_max, i) }))
        .filter((q) => q.date && q.code !== null && q.lo !== null && q.hi !== null);
    if (!days.length) return null;
    return { now: { t: c.temperature_2m, feels: isNum(c.apparent_temperature) ? c.apparent_temperature : null, code: c.weather_code,
        wind: isNum(c.wind_speed_10m) ? c.wind_speed_10m : null, day: c.is_day !== 0 }, days: days };
}

/* The WMO weather codes in words, and the picture each one gets (art.js sky). */
const CODES = {
    0: ['Clear sky', 'sun'], 1: ['Mostly clear', 'sun'], 2: ['Partly cloudy', 'partly'], 3: ['Cloudy', 'cloud'],
    45: ['Fog', 'fog'], 48: ['Freezing fog', 'fog'], 51: ['Light drizzle', 'drizzle'], 53: ['Drizzle', 'drizzle'], 55: ['Heavy drizzle', 'drizzle'],
    56: ['Freezing drizzle', 'sleet'], 57: ['Freezing drizzle', 'sleet'], 61: ['Light rain', 'rain'], 63: ['Rain', 'rain'], 65: ['Heavy rain', 'rain'],
    66: ['Freezing rain', 'sleet'], 67: ['Freezing rain', 'sleet'], 71: ['Light snow', 'snow'], 73: ['Snow', 'snow'], 75: ['Heavy snow', 'snow'], 77: ['Snow grains', 'snow'],
    80: ['Light showers', 'showers'], 81: ['Showers', 'showers'], 82: ['Heavy showers', 'showers'], 85: ['Snow showers', 'snow'], 86: ['Snow showers', 'snow'],
    95: ['Thunderstorm', 'storm'], 96: ['Thunderstorm, hail', 'storm'], 99: ['Thunderstorm, hail', 'storm'],
};
const sky = (code) => { const c = CODES[code]; return c ? { text: c[0], art: c[1] } : { text: 'Cloudy', art: 'cloud' }; };

/** Why a fetch failed, in short words for the page. */
function failWords(e) {
    const code = String((e && (e.code || e.message)) || e);
    if (e && e.step === 'name') return 'The internet name could not be looked up';
    if (/ECONNREFUSED|ECONNRESET|EHOSTUNREACH|ENETUNREACH|ETIMEDOUT|in time|cut off/.test(code)) return 'Open-Meteo could not be reached';
    if (/could not be checked/.test(code)) return 'Open-Meteo could not be checked; is the car\'s clock right?';
    if (/answered 429/.test(code)) return 'Open-Meteo is busy';
    return 'Open-Meteo sent no forecast';
}

class Weather {
    constructor(o) {
        this.o = o || {};
        this.log = this.o.log || { info() {}, warn() {} };
        this.mono = this.o.mono; this.date = this.o.date || (() => Date.now());
        this.get = this.o.get || get;
        this.file = this.o.dataDir ? path.join(this.o.dataDir, 'weather.json') : null;
        this.place = null; this.data = null; this.at = null;
        this.auto = true;                        // where the car is; false once a place was picked
        this.share = this.o.share || null; this.shareAt = null; this.sinceAsk = null; this.lost = false;
        this.step = 'idle'; this.text = ''; this.busy = false;
        this.found = null;                       // the search's places; null before one, [] when nothing was found
        this.searching = false; this.searchErr = ''; this.searchOff = false;
        this.triedAt = null; this.gotAt = null; this.leaseAt = null; this.run = 0; this.ver = 0;
        let s = null;
        try { s = this.file ? JSON.parse(fs.readFileSync(this.file, 'utf8')) : null; } catch (e) { /* first use */ }
        if (s && s.place) {
            this.place = placeOf(s.place); this.auto = !this.place || s.auto === true;
            const good = s.data && s.data.now && isNum(s.data.now.t) && isNum(s.data.now.code) && Array.isArray(s.data.days) &&
                s.data.days.length && s.data.days.every((d) => d && DAY_RE.test(d.date) && isNum(d.code) && isNum(d.lo) && isNum(d.hi));
            if (this.place && good && isNum(s.at)) { this.data = s.data; this.at = s.at; }
        }
    }
    _save() {
        if (!this.file) return;
        try { durable.writeWhole(this.file, JSON.stringify({ place: this.place, auto: this.auto, at: this.at, data: this.data })); } catch (e) { this.log.warn('weather: ' + e); }
    }
    _lease() { return this.o.lease ? this.o.lease() : lease(this.o.dataDir); }
    _set(step, text) { this.step = step; this.text = text || ''; this.ver++; }
    /** Where the car is, looked at every few seconds while the page is open. */
    _where() {
        const m = this.mono();
        if (!this.share || (this.shareAt !== null && m >= this.shareAt && m - this.shareAt < 2000)) return;
        // (the page opened again: the wait for Datalog starts anew)
        if (this.sinceAsk === null || this.shareAt === null || m < this.shareAt || m - this.shareAt > LOST_MS) this.sinceAsk = m;
        this.shareAt = m;
        this.share.want();
        const g = this.share.take(), p = this.place, lost = !g && m - this.sinceAsk >= LOST_MS;
        if (g) this.sinceAsk = m;
        if (lost !== this.lost) { this.lost = lost; this.ver++; }
        if (!g) return;
        const off = p ? Math.max(Math.abs(g.lat - p.lat), Math.abs(g.lon - p.lon) * Math.cos(g.lat * Math.PI / 180)) : Infinity;
        if (off < MOVED) return;
        this.place = placeOf({ name: HERE, area: '', lat: g.lat, lon: g.lon });
        // (an old forecast of far away is not shown as the one here; the first one after a restart neither)
        this.run++; this.busy = false; this.data = null; this.at = null; this.gotAt = null; this.triedAt = null;
        this._set('idle'); this._save();
    }
    tick(on) {
        if (on && this.auto) this._where();
        if (!on || !this.place || this.busy) return null;
        const m = this.mono();
        if (this.gotAt !== null && m - this.gotAt < EVERY_MS) return null;
        // offline: the uplink's file is looked at again every few seconds, nothing is asked
        if (this.step === 'offline') { if (m - this.leaseAt < LEASE_MS) return null; } else if (this.triedAt !== null && m - this.triedAt < AGAIN_MS) return null;
        return this.fetch();
    }
    canRefresh() { return !!this.place && !this.busy && (this.triedAt === null || this.mono() - this.triedAt >= AGAIN_MS); }
    refresh() { return this.canRefresh() ? this.fetch() : null; }
    async fetch() {
        const l = this._lease(), m = this.mono(), p = this.place;
        if (!l) { this.leaseAt = m; if (this.step !== 'offline') this._set('offline', 'No internet: connect a phone to the car'); return false; }
        const run = ++this.run;
        this.busy = true; this.triedAt = m; this._set('busy');
        try {
            const text = await this.get(DATA_HOST, '/v1/forecast?latitude=' + p.lat.toFixed(2) + '&longitude=' + p.lon.toFixed(2) +
                '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day' +
                '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=' + DAYS + '&timezone=auto', l.dns);
            if (run !== this.run) return false;      // another place was picked meanwhile
            const f = forecastOf(JSON.parse(text));
            if (!f) throw new Error('no forecast in the answer');
            this.data = f; this.at = this.date(); this.gotAt = this.mono(); this._set('done'); this._save();
            return true;
        } catch (e) {
            if (run !== this.run) return false;
            this.log.warn('weather: ' + (e && e.message || e));
            this._set('error', failWords(e));
            return false;
        } finally { if (run === this.run) this.busy = false; }
    }
    async search(text) {
        const q = word(text);
        if (q.length < 2 || this.searching) return;
        this.found = null; this.searchErr = '';
        const l = this._lease();
        this.searchOff = !l;
        if (!l) { this.searchErr = 'No internet: connect a phone to the car'; this.ver++; return; }
        this.searching = true; this.ver++;
        try {
            this.found = placesOf(await this.get(SEARCH_HOST, '/v1/search?name=' + encodeURIComponent(q) + '&count=10&language=en&format=json', l.dns));
        } catch (e) { this.log.warn('weather search: ' + (e && e.message || e)); this.searchErr = failWords(e); }
        this.searching = false; this.ver++;
    }
    clearSearch() { this.found = null; this.searchErr = ''; this.ver++; }
    pick(p) {
        const q = placeOf(p);
        if (!q) return;
        this.auto = false; this.lost = false;
        this.run++; this.busy = false;                // an answer for the old place is dropped
        this.place = q; this.data = null; this.at = null; this.gotAt = null; this.triedAt = null;
        this.clearSearch(); this._set('idle'); this._save();
    }
    here() {
        if (this.auto) return;
        this.auto = true; this.place = null; this.shareAt = null; this.sinceAsk = null;
        this.run++; this.busy = false; this.data = null; this.at = null; this.gotAt = null; this.triedAt = null;
        this.clearSearch(); this._set('idle'); this._save();
    }
    /** For the page; the days that are over are left out of an old forecast. today: 'YYYY-MM-DD' in the car's time. */
    view(today) {
        const d = this.data, days = d ? d.days.filter((q) => !today || q.date >= today) : [];
        return { place: this.place, auto: this.auto, lost: this.lost, at: this.at, now: d ? d.now : null, days: days, step: this.step, text: this.text, busy: this.busy, canRefresh: this.canRefresh() };
    }
}

/** Sample values for Demo data: a cold week from today on. */
function demo(date, keyOf) {
    const codes = [[2, -1, 6, 10], [61, 2, 7, 80], [3, 1, 6, 30], [71, -4, 1, 70], [45, -3, 3, 15], [0, -6, 4, 0], [81, 1, 8, 65]];
    return { place: { name: 'Zell am See', area: 'Salzburg, Austria', lat: 47.33, lon: 12.8 }, at: date - 4 * 60000, step: 'done', text: '', busy: false, canRefresh: false,
        now: { t: 3.4, feels: 0.6, code: 2, wind: 14, day: true },
        days: codes.map((c, i) => ({ date: keyOf(date + i * 86400000), code: c[0], lo: c[1], hi: c[2], rain: c[3] })) };
}

module.exports = { Weather, placeOf, placesOf, forecastOf, sky, CODES, failWords, datesOnly, lease, get, demo, HOSTS, EVERY_MS, AGAIN_MS, LEASE_MS, LOST_MS, HERE, NAME_MAX, FOUND, DAYS };
