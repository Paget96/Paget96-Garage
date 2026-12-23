// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
process.env.GARAGE_MENU = 'off';
/**
 * Standby's weather (T793): what is asked and what is never asked, answers that are wrong, the kept forecast, and the
 * page in every state. The internet is a stand-in here. Plain node, Node 8 compatible:
 *
 *   node tests/p96_standby_weather.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_standby');
const WX = require(path.join(APP, 'weather'));
const P = require(path.join(APP, 'pages'));
const M = require(path.join(APP, 'model'));
const { PlaceShare, WANT_MS, LOOK_MS } = require(path.join(__dirname, '..', 'lib', 'placeshare'));
const { Recorder } = require(path.join(__dirname, '..', 'kit', 'runtime', 'record'));
require(path.join(__dirname, '..', 'lib', 'cartime')).source('system');

const tests = [];
function test(name, fn) { tests.push([name, fn]); }
const T0 = new Date(2026, 11, 22, 18, 0).getTime();
const DATES = [0, 1, 2, 3, 4, 5, 6].map((d) => M.dayKey(T0 + d * 86400000));
const answer = () => ({ current: { temperature_2m: 3.4, apparent_temperature: 0.6, weather_code: 2, wind_speed_10m: 14, is_day: 1 },
    daily: { time: DATES.slice(), weather_code: [2, 61, 3, 71, 45, 0, 81], temperature_2m_max: [6, 7, 6, 1, 3, 4, 8], temperature_2m_min: [-1, 2, 1, -4, -3, -6, 1], precipitation_probability_max: [10, 80, 30, 70, 15, 0, 65] } });
const ZELL = { name: 'Zell am See', latitude: 47.32556, longitude: 12.79444, country: 'Austria', admin1: 'Salzburg' };
function make(over) {
    const h = { asked: [], mono: 1000, online: true, next: null };
    h.w = new WX.Weather(Object.assign({ mono: () => h.mono, date: () => T0 + h.mono, lease: () => (h.online ? { dns: ['192.0.2.1'] } : null),
        get: (host, q) => { h.asked.push(host + q); return h.next ? h.next(host, q) : Promise.resolve(JSON.stringify(/search/.test(q) ? { results: [ZELL] } : answer())); } }, over));
    return h;
}

test('nothing is asked without a place, or while the page is not shown', () => {
    const h = make();
    assert.strictEqual(h.w.tick(true), null);
    h.w.pick(ZELL);
    assert.strictEqual(h.w.tick(false), null);
    assert.strictEqual(h.asked.length, 0);
});
test('search and pick: only the typed name goes out, then the place\'s coordinates to a hundredth of a degree', async () => {
    const h = make();
    await h.w.search('  zell   am see ');
    assert.deepStrictEqual(h.w.found, [{ name: 'Zell am See', area: 'Salzburg, Austria', lat: 47.33, lon: 12.79 }]);
    h.w.pick(h.w.found[0]);
    assert.strictEqual(h.w.found, null);
    await h.w.tick(true);
    assert.strictEqual(h.asked.length, 2);
    assert.ok(h.asked[0].indexOf('geocoding-api.open-meteo.com/v1/search?name=zell%20am%20see&') === 0, h.asked[0]);
    assert.ok(/^api\.open-meteo\.com\/v1\/forecast\?latitude=47\.33&longitude=12\.79&/.test(h.asked[1]), h.asked[1]);
    const v = h.w.view(DATES[0]);
    assert.ok(v.now.t === 3.4 && v.days.length === 7 && v.step === 'done');
});
test('the forecast is renewed every 15 minutes, a failure tried again after one, Refresh at most once a minute', async () => {
    const h = make();
    h.w.pick(ZELL); await h.w.tick(true);
    assert.strictEqual(h.w.canRefresh(), false);
    h.mono += WX.AGAIN_MS; assert.strictEqual(h.w.canRefresh(), true);
    assert.strictEqual(h.w.tick(true), null);
    h.mono += WX.EVERY_MS; h.next = () => Promise.reject(Object.assign(new Error('x'), { code: 'ETIMEDOUT' }));
    await h.w.tick(true);
    assert.ok(h.w.step === 'error' && h.w.view().now, 'the last forecast stays');
    h.mono += WX.AGAIN_MS - 1; assert.strictEqual(h.w.tick(true), null);
    h.mono += 1; h.next = null; await h.w.tick(true);
    assert.strictEqual(h.w.step, 'done');
});
test('offline: nothing goes out, said on the page, and it goes on by itself once a phone is there', async () => {
    const h = make(); h.online = false;
    h.w.pick(ZELL); await h.w.tick(true); await h.w.search('zell');
    assert.ok(h.w.step === 'offline' && h.w.searchOff && /No internet/.test(h.w.searchErr) && !h.asked.length);
    h.online = true; assert.strictEqual(h.w.tick(true), null);
    h.mono += WX.LEASE_MS; await h.w.tick(true);
    assert.strictEqual(h.w.step, 'done');
});
test('an answer for the old place is dropped when another is picked meanwhile', async () => {
    const h = make(); let go;
    h.next = () => new Promise((r) => { go = r; });
    h.w.pick(ZELL); const run = h.w.tick(true);
    h.w.pick({ name: 'Bar', area: 'Montenegro', lat: 42.1, lon: 19.1 });
    go(JSON.stringify(answer())); assert.strictEqual(await run, false);
    assert.ok(h.w.data === null && h.w.place.name === 'Bar' && !h.w.busy);
});
test('kept over a restart; a broken or odd file is no place', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p96wx-')), f = path.join(dir, 'weather.json');
    const h = make({ dataDir: dir }); h.w.pick(ZELL); await h.w.tick(true);
    const b = make({ dataDir: dir }).w;
    assert.ok(b.place.name === 'Zell am See' && b.data.days.length === 7 && b.at === h.w.at);
    assert.strictEqual(b.view(DATES[2]).days.length, 5, 'days that are over are left out');
    fs.writeFileSync(f, '{"place":{"name":"X","lat":"1"}'); assert.strictEqual(make({ dataDir: dir }).w.place, null);
    fs.writeFileSync(f, JSON.stringify({ place: { name: 'X', lat: 1, lon: 2 }, at: 5, data: { now: { t: 'hot' } } }));
    const c = make({ dataDir: dir }).w; assert.ok(c.place && c.data === null);
    fs.unlinkSync(f); fs.rmdirSync(dir);
});
test('answers that are wrong give no forecast and no place, never a throw', async () => {
    ['', '[]', '{}', '{"results":{}}', '{"results":[null,{"name":5},{"name":"A","latitude":99,"longitude":1}]}'].forEach((s) => assert.deepStrictEqual(WX.placesOf(s), []));
    const bad = answer(); bad.daily.temperature_2m_max = null; assert.strictEqual(WX.forecastOf(bad), null);
    const odd = answer(); odd.daily.time[1] = '<b>'; odd.daily.precipitation_probability_max = [null]; assert.strictEqual(WX.forecastOf(odd).days.length, 6);
    const h = make(); h.next = () => Promise.resolve('<html>'); h.w.pick(ZELL);
    assert.strictEqual(await h.w.tick(true), false);
    assert.ok(h.w.step === 'error' && !h.w.busy);
});
test('only the two addresses, over a checked connection; a wrong date is forgiven only with the clock surely wrong', async () => {
    let e = null; try { await WX.get('example.com', '/', ['192.0.2.1']); } catch (x) { e = x; }
    assert.ok(/not an allowed/.test(e.message));
    assert.ok(WX.datesOnly('CERT_NOT_YET_VALID', 1, 2) && !WX.datesOnly('CERT_NOT_YET_VALID', 3, 2) && !WX.datesOnly('CERT_HAS_EXPIRED', 1, 2));
});
test('the place found by itself: Datalog\'s rounded word, a new forecast 10 km on, a picked place wins, Where you are goes back', async () => {
    let at = null, wants = 0; const share = { want: () => { wants++; }, take: () => at };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p96wx-')), h = make({ share: share, dataDir: dir });
    h.w.tick(false); assert.ok(h.w.auto && !wants, 'nothing is asked of Datalog while the page is not shown');
    assert.strictEqual(h.w.tick(true), null); assert.ok(wants === 1 && !h.w.lost);
    for (let i = 0; i < 12; i++) { h.mono += 2000; h.w.tick(true); }
    assert.ok(h.w.lost && !h.w.place && !h.asked.length, 'no Datalog: said, nothing sent');
    at = { lat: 45.38, lon: 20.39, t: 1 }; h.mono += 2000; await h.w.tick(true);
    assert.ok(!h.w.lost && h.w.view(DATES[0]).auto && h.w.place.name === WX.HERE && /latitude=45\.38&longitude=20\.39&/.test(h.asked[0]));
    at = { lat: 45.43, lon: 20.42, t: 2 }; h.mono += 2000; h.w.tick(true); assert.strictEqual(h.asked.length, 1, 'a few km on: the same forecast');
    at = { lat: 45.6, lon: 20.42, t: 3 }; h.mono += 2000; await h.w.tick(true); assert.ok(h.asked.length === 2 && /45\.60?&/.test(h.asked[1]));
    const again = make({ share: share, dataDir: dir }).w; assert.ok(again.auto && again.place.lat === 45.6, 'kept over a restart');
    h.w.pick(ZELL); wants = 0; at = { lat: 10, lon: 10, t: 4 }; h.mono += 2000; await h.w.tick(true);
    assert.ok(!wants && !h.w.auto && h.asked.length === 3 && /47\.33/.test(h.asked[2]), 'a picked place: where the car is stays unasked and unsent');
    assert.strictEqual(make({ share: share, dataDir: dir }).w.auto, false);
    // a place picked before this version is kept
    fs.writeFileSync(path.join(dir, 'weather.json'), JSON.stringify({ place: { name: 'Bar', area: '', lat: 42.1, lon: 19.1 } }));
    assert.ok(!make({ share: share, dataDir: dir }).w.auto);
    h.w.here(); assert.ok(h.w.auto && !h.w.place && !h.w.data); await h.w.tick(true); assert.ok(/latitude=10(\.00)?&/.test(h.asked[3]));
    fs.unlinkSync(path.join(dir, 'weather.json')); fs.rmdirSync(dir);
});
test('Datalog says where the car is only while asked, to a hundredth of a degree, and takes it away again', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p96place-')); let now = 1e6;
    const o = (app) => ({ app: app, tmp: dir, now: () => now }), d = new PlaceShare(o('p96_datalog')), s = new PlaceShare(o('p96_standby'));
    d.feed(45.38123, 20.39456); assert.ok(!fs.readdirSync(dir).length && s.take() === null, 'nobody asked: nothing written');
    s.want(); now += LOOK_MS; d.feed(45.38123, 20.39456);
    assert.deepStrictEqual(s.take(), { lat: 45.38, lon: 20.39, t: now });
    assert.ok(!/45\.38123|20\.39456/.test(fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join()));
    now += LOOK_MS; d.feed(NaN, 1); d.feed(0, 0); assert.strictEqual(s.take().lat, 45.38);
    now += WANT_MS; d.feed(46, 21); assert.strictEqual(s.take(), null, 'the page closed: the place is gone from the folder');
    now += LOOK_MS; s.want(); d.feed(46, 21); assert.strictEqual(s.take().lat, 46); now += 61000; assert.strictEqual(s.take(), null, 'an old one is no place');
    fs.readdirSync(dir).forEach((f) => fs.unlinkSync(path.join(dir, f))); fs.rmdirSync(dir);
    // the signal that made iDrive 8 refuse apps stays out of Standby
    assert.ok(!/ositioning/.test(JSON.stringify(Object.assign({}, require(path.join(APP, 'app.json')), { _internet: '' }))));
});
test('every weather code has words and a picture that draws, by day and by night', () => {
    const A = require(path.join(APP, 'art')), arts = {};
    Object.keys(WX.CODES).forEach((c) => { arts[WX.sky(+c).art] = 1; });
    assert.strictEqual(WX.sky(1234).art, 'cloud');
    Object.keys(arts).forEach((a) => [false, true].forEach((n) => { const r = new Recorder(400, 200); A.sky(r, a, 100, 100, 80, n); assert.ok(r.words().length > 3, a); }));
});
test('the tab is there only with the setting on, before Charging', () => {
    assert.deepStrictEqual(P.tabsOf(false, false), P.TABS);
    assert.deepStrictEqual(P.tabsOf(true, true).slice(-2), [P.WEATHER_TAB, P.CHARGING_TAB]);
    assert.strictEqual(P.APP_ROWS.filter((r) => r.key === 'weather')[0].default, false);
});
test('the page draws every state in both units, and typing waits while the car moves', async () => {
    const none = () => {}, act = new Proxy({}, { get: () => none });
    const draw = (wx, st) => { const rec = new Recorder(1600, 520), said = [], text = rec.text.bind(rec);
        rec.text = (s, a, b, c, d, e) => { said.push(String(s)); return text(s, a, b, c, d, e); };
        P.draw(rec, { has: () => false, seats: {}, drives: new M.Drives(), weather: wx }, Object.assign({ page: 'main', tab: 6, tabs: P.tabsOf(false, true), topic: 0, settings: Object.assign({}, P.DEFAULTS), now: T0, menuA: 1, nightP: 0, status: 'LIVE', statusColor: 'ok' }, st), 1, act);
        return { said: said, keys: rec.targets.map((q) => q.key) }; };
    const demo = WX.demo(T0, M.dayKey);
    assert.ok(draw(demo).said.indexOf('Weather data by Open-Meteo.com') >= 0);
    assert.ok(draw({ place: null }).keys.indexOf('p96button|sbwxpick') >= 0);
    assert.ok(draw({ place: null, auto: true }).said.indexOf('Looking for where you are') >= 0);
    assert.ok(draw({ place: null, auto: true, lost: true }).said.indexOf('Where you are is not known') >= 0);
    assert.ok(draw(Object.assign({}, demo, { auto: true })).said.indexOf('Where you are') >= 0 && draw(Object.assign({}, demo, { auto: true, lost: true })).said.indexOf('Where you were last') >= 0);
    assert.ok(draw(Object.assign({}, demo, { now: null, days: [], at: null, step: 'busy', busy: true })).said.indexOf('Fetching the weather') >= 0);
    assert.ok(draw(Object.assign({}, demo, { days: demo.days.slice(0, 1) })).said.indexOf('This forecast is over') >= 0);
    assert.ok(draw(Object.assign({}, demo, { step: 'offline', text: 'No internet' })).keys.indexOf('p96button|sbwxnow') >= 0, 'Get online');
    // -0 is never drawn
    assert.ok(draw(Object.assign({}, demo, { now: Object.assign({}, demo.now, { t: -0.3 }) })).said.indexOf('0\u00b0') >= 0);
    // the dialog fades in: a first draw in the same millisecond as its opening shows nothing yet
    draw(demo, { wxEdit: { text: 'Zell' }, wxFind: {}, moving: false });
    await new Promise((r) => setTimeout(r, 20));
    const still = draw(demo, { wxEdit: { text: 'Zell' }, wxFind: {}, moving: false }), going = draw(demo, { wxEdit: { text: 'Zell' }, wxFind: {}, moving: true });
    assert.ok(still.keys.length > going.keys.length, 'the keys are targets only while the car stands');
});

(async function () {
    let bad = 0;
    for (const t of tests) { try { await t[1](); console.log('ok   ' + t[0]); } catch (e) { bad++; console.log('FAIL ' + t[0] + '\n     ' + (e && e.stack || e)); } }
    console.log(tests.length + ' tests, ' + bad + ' failed');
    process.exit(bad ? 1 : 0);
})();
