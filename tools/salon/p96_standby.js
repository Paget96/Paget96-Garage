// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** Standby's states for tools/salon_shots.js, and the pages every app has in common. The values are the app's own demo data. */
const os = require('os');
const A = '../../apps/p96_standby/';
const M = require(A + 'model'), P = require(A + 'pages'), VL = require(A + 'valet'), CH = require(A + 'charge'), WX = require(A + 'weather'), NP = require(A + 'nowplaying');
const EV = require('../../lib/engine');
const common = require('./common');
const T0 = new Date(2026, 10, 26, 21, 46, 50).getTime(), NOW = T0 + 60000, MIN = 60000;
const act = Object.assign({}, common.act);
['wake', 'noteOpen', 'noteKey', 'noteSave', 'noteCancel', 'noteRemove', 'wxOpen', 'wxKey', 'wxSearch', 'wxPick', 'wxHere', 'wxBack', 'wxCancel', 'wxNet', 'wxNetClose', 'wxInstall', 'wxRefresh', 'valetOn', 'valetOff', 'valetClear', 'pinKey', 'pinCancel', 'pinOk'].forEach((k) => { act[k] = () => {}; });
const PLACES = [['Zell am See', 'Salzburg, Austria'], ['Zell am Ziller', 'Tyrol, Austria'], ['Zell', 'Rheinland-Pfalz, Germany'], ['Zell im Wiesental', 'Baden-Wurttemberg, Germany'], ['Zella-Mehlis', 'Thuringia, Germany']].map((p) => ({ name: p[0], area: p[1], lat: 0, lon: 0 }));
function keys(mode, more) {
    const WK = require('../../lib/wheelkey'), { KeyPage } = require('../../lib/keypage');
    const kp = new KeyPage({ hold: { supported: true, ready: () => true, watch() {} }, app: 'p96_standby', key: () => WK.CANCEL, save() {}, table: { tmp: os.tmpdir() } });
    kp.open(mode); more(kp);
    return kp;
}
/** A record cover as the car's player gives one: a few plain shapes. */
function cover() {
    const n = 240, d = Buffer.alloc(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const k = (y * n + x) * 4, sun = Math.hypot(x - 150, y - 100) < 54, hill = y > 170 + 26 * Math.sin(x / 38), c = hill ? [44, 30, 74] : sun ? [255, 206, 120] : [214 - y * 0.35, 88 + y * 0.2, 96 + y * 0.35];
        d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
    }
    return { w: n, h: n, data: d, ver: 3, colours: ['#c85a78', '#2c1e4a'] };
}
module.exports = (o) => {
    const face = require(A + 'face')(o), drives = M.Demo.drives(T0), hist = { outside: [], volts: [] }, im = cover();
    for (let k = 59; k >= 0; k--) { hist.outside.push(M.Demo.values(T0).outside + k * 0.03); hist.volts.push(M.Demo.values(T0 - k * 10000).volts); }
    /** q: the page's state (st), and car, wx, val, play, park, and v (values over the demo's; null takes one away) */
    const make = (q, set) => () => {
        const o = q || {}, v = M.Demo.values(NOW, o.car ? EV.demoCar(o.car) : undefined), st = { page: 'main', tab: 0, topic: 0, demo: false, now: NOW, menuA: 1, nightP: 0, moving: false, settings: Object.assign({}, P.DEFAULTS, { theKey: 'try' }, set) };
        if (v.electric) v.charging = CH.demo(NOW, v.electric);
        v.weather = Object.assign(WX.demo(NOW, M.dayKey), { canRefresh: true }, o.wx);
        st.tabs = P.tabsOf(!!v.electric, !!o.wx);
        Object.assign(v, { outsideHist: hist.outside, voltsHist: hist.volts, drives: drives, book: M.Demo.book(T0), playing: o.play === 'song' || o.play === 'cover' ? NP.demo(NOW) : o.play === 'paused' ? Object.assign(NP.demo(NOW), { playing: false, state: 'pause' }) : null,
            parked: o.park === undefined ? null : { at: T0 - 25 * MIN, km: 14.2, text: o.park } });
        if (o.play === 'cover') v.playing.coverImg = im;
        const log = VL.demo(T0).report();
        v.valet = o.val === 'on' ? Object.assign(log, { on: true }) : o.val === 'clean' ? Object.assign(log, { events: [] }) : o.val === 'log' ? log : { on: false, since: null, events: [] };
        Object.assign(v, o.v);
        v.has = (k) => v[k] !== undefined && v[k] !== null;
        Object.assign(st, o.st);
        if (o.name) st.tab = st.tabs.indexOf(o.name);
        return { v: v, st: st, act: act };
    };
    const nothing = {}; Object.keys(M.Demo.values(NOW)).forEach((k) => { nothing[k] = null; });
    const press = (key) => (q) => { const t = q.p.hits.filter((h) => h.key === key)[0]; if (!t) throw new Error('nothing is called ' + key + ': ' + q.p.hits.map((h) => h.key)); t.run(); };
    const tab = (n, more, set) => make(Object.assign({ st: { tab: n } }, more), set), week = { auto: true }, dark = { st: { menuA: 0, nightP: 1 } };
    const night = (more, set) => make(Object.assign({}, more, { st: Object.assign({}, dark.st, more && more.st) }), set);
    return { face: face, states: Object.assign({
        clock: { make: make() }, 'clock-alone': { make: make({ st: { menuA: 0 } }) }, 'clock-half': { make: make({ st: { menuA: 0.6 } }) }, 'clock-focus': { make: make(), focus: 'val|Outside' },
        'clock-12h': { make: make(null, { clock: '12', secs: 'secs' }) }, 'clock-colon': { make: make(null, { secs: 'colon' }) }, 'clock-12': { make: make(null, { clock: '12' }) },
        'clock-parked': { make: make({ park: 'Level -2, spot B14, by the lifts' }) }, 'clock-parked-long': { make: make({ park: 'Level -2, spot B14, by the lifts next to the blue door, ticket is in the glove box' }, { secs: 'secs', clock: '12' }) },
        'clock-ev': { make: make({ car: 'ev' }, { units: 'imperial' }) }, 'clock-nothing': { make: make({ v: nothing }) }, 'clock-low': { make: make({ v: { outside: 9, range: 42, volts: 11.7 } }) }, 'clock-ice': { make: make({ v: { outside: -3 } }) }, 'clock-wheel': { make: make({ st: { wheelMsg: { text: 'Steering wheel heating on', ok: true } } }) },
        night: { make: night() }, 'night-both': { make: night(null, { under: 'both', secs: 'secs', bright: 25 }) }, 'night-none': { make: night(null, { under: 'none', clock: '12' }) }, 'night-full': { make: night(null, { nightLook: 'full' }) },
        'night-menu': { make: make({ st: { nightP: 1 } }) }, 'night-coming': { make: make({ st: { menuA: 0, nightP: 0.75 } }) },
        car: { make: tab(1) }, 'car-parked': { make: tab(1, { park: '' }) }, 'car-note': { make: tab(1, { park: 'Level -2, spot B14, by the lifts' }), focus: 'park' }, 'car-ev': { make: tab(1, { car: 'ev' }) }, 'car-phev': { make: tab(1, { car: 'phev', park: '' }) },
        'car-open': { make: tab(1, { v: { doors: ['driver'], trunk: true, hood: false, locked: false } }) }, 'car-door': { make: tab(1, { v: { doors: ['passenger rear'], locked: false } }) }, 'car-hood': { make: tab(1, { v: { hood: true, range: 61 } }) }, 'car-nothing': { make: tab(1, { v: nothing }) }, 'car-little': { make: tab(1, { v: Object.assign({}, nothing, { outside: 4, volts: 12.4 }) }) },
        drives: { make: tab(2) }, 'drives-none': { make: tab(2, { v: { drives: null } }) }, 'drives-imperial': { make: tab(2, null, { units: 'imperial', clock: '12' }) },
        trips: { make: tab(3) }, 'trips-none': { make: tab(3, { v: { book: null, drives: null } }) }, 'trips-off': { make: tab(3, { v: { book: null } }, { trips: false }) },
        playing: { make: tab(5, { play: 'song' }) }, 'playing-cover': { make: tab(5, { play: 'cover' }) }, 'playing-paused': { make: tab(5, { play: 'paused' }) }, 'playing-none': { make: tab(5) },
        'playing-long': { make: tab(5, { v: { playing: { title: 'Symphony No. 9 in D minor, Op. 125 "Choral": IV. Presto, Allegro assai', artist: 'Berliner Philharmoniker, Herbert von Karajan and the Wiener Singverein', album: 'Beethoven: The Complete Symphonies (Remastered 2014)', source: 'Apple CarPlay', state: 'play', playing: true, elapsed: 754000, total: 1442000, colours: ['#7a4a20', '#20140a'] } } }) },
        more: { make: make({ wx: week, car: 'phev' }), then: press('tab4') },
        charging: { make: make({ car: 'phev', name: P.CHARGING_TAB }) }, 'charging-ev': { make: make({ car: 'ev', name: P.CHARGING_TAB }) }, 'charging-wait': { make: make({ car: 'ev', name: P.CHARGING_TAB, v: { electric: null, charging: null } }) },
        weather: { make: make({ wx: week, name: P.WEATHER_TAB }) }, 'weather-place': { make: make({ wx: { auto: false, place: { name: 'Sankt Leonhard am Hornerwald', area: 'Niederosterreich, Austria' } }, name: P.WEATHER_TAB }, { units: 'imperial' }) },
        'weather-none': { make: make({ wx: { place: null, auto: false, now: null, days: [] }, name: P.WEATHER_TAB }) }, 'weather-lost': { make: make({ wx: { place: null, auto: true, lost: true, now: null, days: [] }, name: P.WEATHER_TAB }) },
        'weather-offline': { make: make({ wx: { auto: true, step: 'offline', text: 'No internet: the last forecast stays.' }, name: P.WEATHER_TAB }) }, 'weather-first': { make: make({ wx: { auto: true, busy: true, now: null, days: [], at: 0 }, name: P.WEATHER_TAB }) },
        'valet-off': { make: tab(4) }, 'valet-on': { make: tab(4, { val: 'on' }) }, valet: { make: tab(4, { val: 'log' }) }, 'valet-clean': { make: tab(4, { val: 'clean' }) },
        'pin-new': { make: tab(4, { st: { tab: 4, pin: { mode: 'new', text: '12', msg: '' } } }) }, 'pin-again': { make: tab(4, { st: { tab: 4, pin: { mode: 'again', text: '', msg: '' } } }) },
        'pin-stop': { make: tab(4, { val: 'on', st: { tab: 4, pin: { mode: 'stop', text: '', msg: 'Wrong PIN, 3 left' } } }), focus: 'pin|5' }, 'pin-wait': { make: tab(4, { val: 'on', st: { tab: 4, pin: { mode: 'stop', text: '', msg: '', wait: 42 } } }) },
        note: { make: tab(1, { park: '', st: { tab: 1, noteEdit: { text: 'Level -2' } } }) }, 'note-empty': { make: tab(1, { park: '', st: { tab: 1, noteEdit: { text: '' } } }) },
        place: { make: make({ wx: {}, name: P.WEATHER_TAB, st: { wxEdit: { text: 'Zell' }, wxFind: { found: null, auto: false } } }) }, 'place-moving': { make: make({ wx: week, name: P.WEATHER_TAB, st: { moving: true, wxEdit: { text: '' }, wxFind: { auto: true } } }) },
        'place-offline': { make: make({ wx: {}, name: P.WEATHER_TAB, st: { wxEdit: { text: 'Zell' }, wxFind: { auto: false, offline: true, searchErr: 'No internet.' } } }) },
        'place-found': { make: make({ wx: {}, name: P.WEATHER_TAB, st: { wxEdit: { text: 'Zell' }, wxFind: { found: PLACES } } }) },
        net: { make: make({ wx: {}, name: P.WEATHER_TAB, st: { wxNet: { title: 'No internet', text: 'Internet uplink is not installed. It gives the apps your phone\'s internet.', install: true } } }) }, 'net-busy': { make: make({ wx: {}, name: P.WEATHER_TAB, st: { wxNet: { title: 'Asking the MGU Store...', text: 'It downloads and installs Internet uplink.', busy: true } } }) },
        'key-pick': { make: make({ st: { page: 'settings', keys: keys('pick', (k) => { k.heard = true; k.w.state = 'done'; k.w.key = { at: 8, down: [1], rest: 0 }; }) } }) }, 'key-try': { make: make({ st: { page: 'settings', keys: keys('try', () => {}) } }) },
        'info-clock': { make: make(), then: press('about') }, 'info-outside': { make: make(), then: press('val|Outside') }, 'info-volts': { make: make(), then: press('val|12 V battery') }, 'info-drive': { make: tab(2), then: press('about') }, 'info-today': { make: tab(2), then: press('today') },
        'info-trips': { make: tab(3), then: press('why') }, 'info-months': { make: tab(3), then: press('months') }, 'info-refuel': { make: tab(3), then: press('tank') }, 'info-charging': { make: make({ car: 'ev', name: P.CHARGING_TAB }), then: press('about') },
        'pick-valet': { make: tab(4), then: press('lspeed') },
    }, common.states(make(), P, face)) };
};
