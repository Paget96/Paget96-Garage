// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Standby's pages: pure drawing from the values, no car wiring, so the same code draws the head unit's screen
 * and the screenshots on a PC.
 *
 *   draw(cv, v, st, t, act)
 *     v:   the values (main.js live(), or the demo): outside, outsideHist, volts, voltsHist, charge, range, fuelL,
 *          doors, windows, locked, seats, wheel, climate, ac, blower, drives, parked ({ at, km, text } or null), has(key)
 *     st:  { page: 'main' | 'help' | 'settings', tab, topic, settings, status, statusColor, demo, now, menuA, nightP, report (lib/report.js Flow),
 *            noteEdit ({ text } while the parking note's keyboard is open) }
 *     act: { tab(i), help(), settings(), back(), topic(i), set(key, v), wake(), noteOpen(), noteKey(k), noteSave(), noteCancel(), noteRemove() }
 *     t:   seconds, for the illustrations
 *
 * Only what the car reports is drawn: a card, a row or a small value appears once the car has sent it
 * (v.has(key)). Data colours are the fixed ones; C.accent is the chrome only.
 */
function ui() {
    try { return require('./garage_ui'); }              // inside a built app
    catch (e) { return require('../../lib/ui'); }        // in the repo
}
const UI = ui();
// the black look (owner 2026-12-23: every app in this style), by day and by night as the Theme setting says
UI.setBlack(true, true);
const A = require('./art');
const M = require('./model');
const TP = require('./tripspage');
const PK = require('./parked');
const VL = require('./valet');
const NP = require('./nowplaying');
const WX = require('./weather');
const E = (function () { try { return require('./garage_engine'); } catch (e) { return require('../../lib/engine'); } })();
const UNITS = (function () { try { return require('./garage_units'); } catch (e) { return require('../../lib/units'); } })();
// the shared Units choice (lib/units.js, T52), set each frame by draw(): values stay metric, only the screen converts
let U = UNITS.of();
const C = UI.C, T = UI.CONTENT_TOP, L = UI.MARGIN, R = UI.W - UI.MARGIN, CW = R - L;
const isNum = M.isNum;
const lit = { literal: true };
const TITLE = 'STANDBY';
// Now playing (T442): lib/ui.js ICON_OF draws two notes for it (T635)
const PLAYING_TAB = 'Now playing';
const TABS = ['Clock', 'Glance', 'Last drive', 'Trips', 'Valet', PLAYING_TAB];
// a hybrid or an electric car with the Electric app: one page more, always the last, so the others keep their places
const CHARGING_TAB = 'Charging';
// with Weather on in Settings (T793): after the fixed pages, before Charging
const WEATHER_TAB = 'Weather';
const TAB_SETS = [TABS, TABS.concat([CHARGING_TAB]), TABS.concat([WEATHER_TAB]), TABS.concat([WEATHER_TAB, CHARGING_TAB])];
const tabsOf = (electric, weather) => TAB_SETS[(electric ? 1 : 0) + (weather ? 2 : 0)];
const distWord = (m) => (m >= 1000 ? m / 1000 + ' km' : m + ' m');

const APP_ROWS = [
    { key: 'clock', label: 'Clock', hint: 'As iDrive shows the time, or your own choice', type: 'choice', default: 'car',
        options: [['car', 'As the car'], ['24', '24 h'], ['12', '12 h']] },
    { key: 'night', label: 'Night dimming', hint: 'Auto: the car\'s day and night, else 20:00 to 07:00', type: 'choice', default: 'auto',
        options: [['auto', 'Auto'], ['on', 'On'], ['off', 'Off']] },
    { key: 'nightLook', label: 'Clock at night', hint: 'Quiet: only the time, large and dim on black', type: 'choice', default: 'quiet',
        options: [['quiet', 'Quiet'], ['full', 'As by day']] },
    { key: 'bright', label: 'Brightness at night', hint: 'Of the quiet clock; the screen\'s backlight stays the car\'s', type: 'choice', default: 40,
        options: [[15, '15 %'], [25, '25 %'], [40, '40 %'], [60, '60 %'], [100, '100 %']] },
    { key: 'under', label: 'Under the night clock', hint: 'When the car sends it', type: 'choice', default: 'outside',
        options: [['outside', 'Outside'], ['speed', 'Speed'], ['both', 'Both'], ['none', 'Nothing']] },
    { key: 'secs', label: 'Seconds', hint: 'Colon: it blinks, nothing shifts', type: 'choice', default: 'none',
        options: [['none', 'None'], ['colon', 'Colon'], ['secs', 'Seconds']] },
    { key: 'menuDelay', label: 'Hide the menu after', hint: 'On the Clock page; a tap brings it back', type: 'choice', default: 10,
        options: [[5, '5 s'], [10, '10 s'], [30, '30 s'], [0, 'Never']] },
    { key: 'trips', label: 'Trip book', hint: 'Every drive, kept on this head unit only', type: 'bool', default: true },
    { key: 'parkNote', label: 'Parking note', hint: 'Parked here on Glance after each drive', type: 'bool', default: true },
    // the internet: off until it is turned on (T793, D76)
    { key: 'weather', label: 'Weather page', hint: 'Where you are or a place you pick, from Open-Meteo, over your phone\'s internet', type: 'bool', default: false },
    // only on a car the Electric app speaks for (I43)
    { key: 'chargeShow', label: 'Charging page by itself', hint: 'It takes the clock\'s place while the car charges', type: 'bool', default: true, electric: true },
    // steering wheel heating from a favourite button (T329, wheelheat.js): shown only on a car that reports the heating;
    // Off: nothing is sent
    { key: 'openWheel', label: 'When Standby opens', hint: 'Put Standby on a favourite button: one press switches the wheel heating', type: 'choice', default: 'none',
        options: [['none', 'Nothing'], ['toggle', 'Wheel heating on / off'], ['on', 'Wheel heating on']], wheel: true },
    // a held wheel key as a button while Standby is on the screen (wheelbutton.js): off until turned on
    { key: 'heldKey', group: 'Wheel key', label: 'By a held wheel key', hint: 'Standing still, Standby on the screen: hold the key for 2 s and let go', type: 'choice', default: 'off',
        options: [['off', 'Off'], ['page', 'Next page'], ['heat', 'Wheel heating on / off']] },
    { key: 'theKey', group: 'Wheel key', label: 'The key', hint: 'Tap its name to try it, Choose to hold another one', type: 'choice', default: 'try', options: [['try', 'Cancel key'], ['pick', 'Choose']] },
    // the valet log's limits (T188, valet.js): taken when it goes on, so a change meanwhile does not touch a running log
    { key: 'valetSpeed', label: 'Valet log: speed', hint: 'Taken when the valet log goes on', type: 'choice', default: VL.LIMITS.speed.def,
        options: VL.LIMITS.speed.options.map((n) => [n, n + ' km/h']) },
    { key: 'valetRpm', label: 'Valet log: engine speed', hint: 'Taken when the valet log goes on', type: 'choice', default: VL.LIMITS.rpm.def,
        options: VL.LIMITS.rpm.options.map((n) => [n, n + ' rpm']) },
    { key: 'valetDist', label: 'Valet log: distance', hint: 'Driven since it went on', type: 'choice', default: VL.LIMITS.dist.def,
        options: VL.LIMITS.dist.options.map((n) => [n, distWord(n)]) },
    // the one Units choice of every Garage app (lib/units.js, T52)
    UNITS.ROW,
];

/* ---------- the info popups ---------- */

const INFO = {
    clock: { label: 'Clock', title: 'A clock that never moves', draw: A.slotsArt,
        text: 'Every digit sits in a slot as wide as the widest digit, so a new minute only changes the digit and nothing on the screen shifts. The time is the head unit\'s own clock.\n\n' +
            'After a few seconds the menu fades out and only the clock stays. Tap anywhere to bring it back.' },
    outside: { label: 'Outside', title: 'Outside temperature and ice', draw: A.iceArt,
        text: 'The temperature the car measures in the mirror or the front bumper, the one on the dash. In the sun and in slow traffic it reads a few degrees high.\n\n' +
            'From 3 °C down the road can freeze in shade and on bridges even while the air is above zero, so Standby warns from 3 °C; from 0 °C down ice is likely.',
        note: 'The car warns with its own snowflake too; this is the same rule, always in view.' },
    battery: { label: '12 V battery', title: 'The battery that starts the car', draw: A.batteryArt,
        text: 'The voltage of the 12 V battery, from the engine unit\'s battery sensor, read only while this page is shown. Standing with the engine off, 12.4 V and more is healthy; under 12.2 V it needs a charge or a drive. While the engine runs the alternator charges it to about 14 V.\n\n' +
            'The charge in % is the car\'s own figure, when it sends one.' },
    range: { label: 'Range', title: 'How far the tank takes you', draw: A.rangeArt,
        text: 'The range the car computes from the fuel in the tank and your recent consumption, the same as on the dash. The fuel in litres is the tank sender\'s reading, averaged over 10 seconds so it does not jump while the fuel sloshes.\n\n' +
            'With a tank the litres turn yellow under 70 km of range and red under 50, or as soon as the car says the tank is on its reserve.' },
    doors: { label: 'Doors and windows', title: 'Is everything closed?', draw: A.doorsArt,
        text: 'Each door\'s switch as the car reports it, the windows, the sunroof and the central locking when the car sends them. If a door is open, it is named here.' },
    heat: { label: 'Seats and wheel', title: 'Seat and steering wheel heating', draw: A.heatArt,
        text: 'The seat heating level of each front seat (1 to 3), and the steering wheel: a small wheel, orange while its heating is on, grey when off (with its level when the car gives one). As the climate control reports them; a car without wheel heating shows no wheel. Standby only shows them; it never switches anything.' },
    climate: { label: 'Climate', title: 'The climate control', draw: A.climateArt,
        text: 'Whether the climate control is on, the A/C compressor, and the blower level, as the car reports them.' },
    cabin: { label: 'Cabin', title: 'How warm it is inside', draw: A.climateArt,
        text: 'The temperature inside the car, as the climate control measures it. Its colour is what the climate does: blue while it cools the cabin to the set temperature, orange while it heats it, grey with only the fan or the climate off.\n\n' +
            'Standby judges that from the cabin and the set temperature and the A/C, as the car reports them; a car that sends no set temperature shows blue only while the A/C is on. Standby only reads; it never sets the climate.' },
    drive: { label: 'This drive', title: 'The drive in numbers', draw: A.driveArt,
        text: 'A drive starts when the car moves and ends when it has stood for 3 minutes. The distance comes from the car\'s speed, added up many times a second. The average is the distance over the time from start to the last moment the car moved.\n\n' +
            'Fuel is the car\'s own trip computer average (trip 1), when the car sends it: blue up to 9.9 l/100 km, white to 12.9, yellow to 15.9 and red from 16.' },
    electric: { label: 'Battery', title: 'The high-voltage battery', draw: A.packArt,
        text: 'A plug-in hybrid\'s or an electric car\'s battery: its charge, the electric range and, while it charges, the power going in and the time to the charge target. These come from the Paget96 Garage app Electric, when it is installed; Standby asks the car nothing for them.' },
    charging: { label: 'Charging', title: 'What this charge has given', draw: A.packArt,
        text: 'The high-voltage battery\'s charge, the power going in, the time to the charge target and what was added since the charge began. The values come from the Paget96 Garage app Electric; Standby asks the car nothing for them.\n\n' +
            'The beginning is the first moment the head unit was awake while the car charged, so a charge started before that shows less than it gave. While the head unit sleeps the charge goes on, and is counted on when it wakes and the car has not moved.',
        note: 'The power is what reaches the battery; the charger gives a little more.' },
    today: { label: 'Today', title: 'Every drive of the day', draw: A.dayArt,
        text: 'The distance driven today, drive after drive, from midnight. Drives are kept on the head unit, so a restart does not lose them; a new day starts empty.' },
    trips: { label: 'Trips', title: 'Every drive, written down by itself', draw: TP.art,
        text: 'A trip starts when the car moves and ends when it has stood for 3 minutes. The distance is the car\'s speed added up; from 50 km on it is the odometer\'s, when the two agree.\n\nThe litres are what the tank went down by. The car gives whole litres and the level moves on every slope, so they are only about right and shown from 2 litres on. The newest 400 trips are kept, on this head unit only. Settings, Trip book turns it off.' },
    months: { label: 'By month', title: 'How much you drive', draw: TP.art,
        text: 'The distance of each of the last six months, the number of drives and the time at the wheel this month. The consumption comes from the tank, once at least 5 litres were used: with less, a litre up or down would make any figure.' },
    parked: { label: 'Parked here', title: 'Where did I leave the car?', draw: A.doorsArt,
        text: 'After a drive, write where you parked: the level, the spot, the street. Up to 100 characters, typed on the screen. The note is kept with the time and the distance of the drive before it, on this head unit only, and nothing is sent.\n\n' +
            'The entry comes once the car has really driven and then stands with the ignition off, or has stood for 3 minutes; never while it is only parked with the climate on. The next drive ends the note.' },
    valet: { label: 'Valet log', title: 'What happened while you were away', draw: A.valetArt,
        text: 'Before you hand the car to a valet or a garage, tap Valet on and choose a 4 digit PIN. While it is on, Standby notes the top speed, the top engine speed, the distance driven, and every time a limit was passed: with its peak and how long it lasted.\n\n' +
            'Back at the car, tap Valet off and type the PIN: the log shows and the valet log is off. Five wrong PINs, then a minute\'s wait. The limits are in Settings and are taken when it goes on.',
        note: 'The PIN is kept only as a salted hash. The log stays on this head unit and nothing is sent; no position is read, the distance is the one driven.' },
    playing: { label: 'Now playing', title: 'What the car plays', draw: A.slotsArt,
        text: 'The song the car\'s media player plays now: from a phone over Bluetooth, CarPlay, Android Auto or a USB stick. The album cover, the title, the artist, the album and how far into the song, with a soft light in the cover\'s colours.\n\n' +
            'Standby only shows it; play, pause and the next song stay on the car\'s own buttons. The source is the one that played last.',
        note: 'The cover shows when the player hands one over as a plain JPEG of up to 2 MB; otherwise a sleeve in the album\'s own colours takes its place.' },
    weather: { label: 'Weather', title: 'The weather where you are', draw: A.weatherArt,
        text: 'The weather now and for the next six days where you are, or at a place you pick: home, work, the ski slope. The bars show each day\'s lowest and highest temperature on one scale, the drop how likely rain or snow is.\n\n' +
            'It comes from Open-Meteo.com (licence CC BY 4.0) over your phone\'s internet and is renewed every 15 minutes, only while this page is open. Without internet the last forecast stays, with its time.',
        note: 'What is sent: where you are, to about a kilometre. With a place picked, the name you search and that place\'s coordinates instead. Where you are comes from our Datalog app, which has to be installed.' },
    refuel: { label: 'Since refuelling', title: 'What this tank gives', draw: A.rangeArt,
        text: 'A refuelling is the tank rising by 5 litres or more and staying there for two minutes, so a car parked on a slope does not count as one. From then on: the distance, the litres used and, from 5 litres on, the consumption.' },
};

/* ---------- small helpers ---------- */

const f = (v, d) => (isNum(v) ? v.toFixed(d || 0) : '--');
function hm(min) {
    if (!isNum(min)) return '--';
    const m = Math.round(min);
    return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
}
/** Temperature, distance and speed in the chosen units, with the unit. */
const deg = (c, d) => f(U.temp(c), d) + ' ' + U.tempU;
const dist = (km, d) => f(U.dist(km), d) + ' ' + U.distU;
/** The ice warning's words: the rule is 3 °C, said in the chosen units. */
function iceText(r) { return r && r.level === 'possible' ? 'ice possible from ' + deg(M.ICE_AT) + ' down' : r ? r.text : ''; }
/** The Cabin card's colour by what the climate does (model.js cabinMode). */
const CABIN_COLOUR = { cool: 'info', heat: 'accent', fan: 'dim', off: 'dim' };
function iceColour(t) { const r = M.iceRisk(t); return !r ? 'dim' : r.level === 'none' ? 'ok' : 'info'; }
/** The 12 V battery's colour by lib/engine.js batteryLevel, the same levels as Health (F69). */
function voltColour(v) { return E.batteryLevel(v) || 'dim'; }

/* ---------- head: the menu that fades on the Clock page ---------- */

const bgAt = (y) => M.mixColour(C.bgTop, C.bgBottom, Math.max(0, Math.min(1, y / (UI.H - 1))));

function head(cv, st, act) {
    UI.background(cv);
    const a = st.tab === 0 && st.menuA != null ? st.menuA : 1, on = a > 0.5;
    // the quiet night clock: the page is dark behind the menu, and as the menu goes the whole screen turns black
    const nq = st.tab === 0 ? nightQ(st) : 0;
    if (nq > 0 && behind() > 0) blackout(cv, nq * behind());
    const tabs = st.tabs || TABS;
    UI.tabs(cv, tabs, st.tab, { w: tabsWidth(cv, tabs), onSelect: on ? act.tab : null });
    UI.title(cv, TITLE, null, null, { clock: false });
    // the small clock under the name, on the app's own time; in the Standard layout the car's own clock shows instead
    if (UI.clock && !(UI.standard && UI.standard(cv))) UI.clock(cv, UI.MARGIN, UI.CLOCK_CY, st.now);
    UI.header(cv, { status: st.status, statusColor: st.statusColor, demo: !!st.demo, onDemo: on ? act.demoOff : null,
        onHelp: on ? act.help : null, onSettings: on ? act.settings : null });
    // with the side menu (the car's full screen layout): it slides away with the same timing, the clock gets the screen
    const railMode = UI.railOn && UI.railOn(cv);
    if (railMode) UI.setRailShown(st.tab === 0 ? a : 1);
    const dark = nq * (1 - a);
    if (a < 1 && !railMode) {
        // the menu fades: the page's own background laid over it, more and more (works on both render paths)
        const k = 1 - a;
        cv.fillRect(0, 0, UI.W, T - 6, [].concat(rgb(bgAt(50)), [Math.round(255 * k)]));
    }
    if (dark > 0) blackout(cv, dark);
    if (a < 1 && !railMode && a < 0.3 && !quiet(st)) cv.text('tap for menu', R, 44, 15, M.mixColour(bgAt(44), C.dim, (0.3 - a) / 0.3), { align: 'right', literal: true });
    // the demo stays plain with the menu gone (D26): the DEMO badge in the pill's place, on top of the fade
    if (st.demo && (dark > 0 || (a < 1 && !railMode))) UI.demoBadge(cv, UI.pillX(cv), UI.HEAD_CY, true, act.demoOff);
    // a tap brings the menu back (and keeps it while it shows): the whole page when it is gone, the content when not
    if (st.tab === 0 && cv.target && act.wake) {
        const rx = railMode && !on ? -UI.railW() : 0, eh = railMode ? UI.bottom() + 20 : UI.H;
        cv.target(rx, on ? T : 0, UI.W - rx, on ? eh - T : eh, act.wake, 'sbwake', 0);
    }
}
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
/** Few tabs: the bar hugs them (I18), no arrows or dots. */
function tabsWidth(cv, tabs) {
    const w = tabs.reduce((s, x) => s + Math.ceil(cv.textWidth(x, 20, { font: 'bold' })) + 56 + 8, 0) - 8;
    return w + 2 * (6 + 4);
}

/* ---------- Clock ---------- */

const CLOCK_SIZE = 190, CLOCK_BASE = 368, STEPS = 12;
const QUIET_SIZE = 230, QUIET_BASE = 372;      // the night clock: larger, alone on the page
const hex = (c) => (typeof c === 'string' ? c : '#' + c.slice(0, 3).map((n) => Math.round(n).toString(16).padStart(2, '0')).join(''));
const nightStep = (st) => Math.round((st.nightP || 0) * STEPS) / STEPS;
/** The quiet night clock shows: from the middle of the glide, where the day's clock has gone dark. */
const quiet = (st) => st.settings.nightLook !== 'full' && nightStep(st) > 0.5;
const BEHIND_NIGHT = 0.85;                     // how dark the page is at night while the menu shows
// a light page (the day theme of the black look) stays light while its menu shows: the menu's dark ink is not read on
// black. It turns black as the menu goes.
const behind = () => (UI.look && UI.look.day ? 0 : BEHIND_NIGHT);
const nightQ = (st) => (st.settings.nightLook === 'full' ? 0 : nightStep(st));
/** How black the page under the clock is (0..1): with the night, all of it once the menu is gone. */
const nightDark = (st) => 1 - (1 - nightQ(st) * behind()) * (1 - nightQ(st) * (1 - (st.menuA != null ? st.menuA : 1)));
/** Black over the whole screen, the side menu's room and the room below the page too. */
function blackout(cv, k) {
    const x = UI.railOn && UI.railOn(cv) ? -UI.railW() - 40 : 0;
    cv.fillRect(x, 0, UI.W - x + 40, UI.bottom() + 80, [0, 0, 0, Math.round(255 * k)]);
}
let clockDy = 0;     // the clock block moved down to the middle of a taller page (the car's full screen)
/** One glyph of the big clock as a cached layer: the glyph with a soft glow, centred in its slot. */
function digit(cv, ch, x, w, col, size, base) {
    if (ch === ' ') return;
    const pad = 24, lh = size + 2 * pad;
    cv.blit(UI.layer('sbdigit|' + ch + '|' + w + '|' + size + '|' + col, w + 2 * pad, lh, (c) =>
        UI.glowText(c, ch, pad + w / 2, pad + size * 0.82, size, col, { font: 'num', align: 'center' }, 8, 0.8), cv.textScale),
    x - pad, base + clockDy - size * 0.82 - pad);
}
/** The centre of what shows: with the side menu gone the clock moves to the middle of the whole screen. */
const clockCx = (cv) => UI.W / 2 - (UI.railOn && UI.railOn(cv) ? (UI.railW() / 2) * (1 - UI.railShown()) : 0);
/** The time, every digit in its slot, with AM or PM and the seconds beside it; returns the centre. off: the dark colon. */
function bigTime(cv, st, now, size, base, col, small, off) {
    const s = st.settings, tt = M.timeText(now, s.clock), cx = clockCx(cv);
    const sl = M.digitSlots(tt.text, (ch) => cv.textWidth(ch, size, { font: 'num' }), size > 200 ? 6 : 4), x0 = Math.round(cx - sl.w / 2);
    const blink = s.secs === 'colon' && now.getSeconds() % 2 === 1;
    sl.slots.forEach((q) => digit(cv, q.ch, x0 + q.x, Math.round(q.w), q.ch === ':' && blink ? off : col, size, base));
    const sx = x0 + sl.w + 20;
    if (tt.ampm) cv.text(tt.ampm, sx, base + clockDy - (s.secs === 'secs' ? size * 0.52 : 8), 30, small, { font: 'bold', literal: true });
    if (s.secs === 'secs') cv.text(('0' + now.getSeconds()).slice(-2), sx, base + clockDy, Math.round(size * 0.28), small, { font: 'num', literal: true });
    return cx;
}
/** The quiet night clock: the time, and under it what Settings says, in the app's colour on black. */
function pageNight(cv, v, st, now, p) {
    const s = st.settings, ground = M.mixColour(bgAt(300), '#000000', nightDark(st)), k = Math.min(1, (p - 0.5) * 2);
    const full = M.nightFigure(hex(C.accent), s.bright), col = M.mixColour(ground, full, k), sub = col;   // the values under the time as bright as the time: smaller text is never also dimmer (contrast pass 2026-12-10)
    const cx = bigTime(cv, st, now, QUIET_SIZE, QUIET_BASE, col, sub, M.mixColour(ground, full, k * 0.18));
    const items = M.nightLine(s.under, v.has).map((q) => (q === 'speed' ? f(U.speed(v.speed)) + ' ' + U.speedU : deg(v.outside)));
    items.forEach((q, i) => cv.text(q, cx + (i - (items.length - 1) / 2) * 260, QUIET_BASE + 92 + clockDy, 40, sub, { align: 'center', literal: true }));
}

function pageClock(cv, v, st) {
    const now = UI.T.carTime(st.now), p = nightStep(st);
    clockDy = UI.railOn && UI.railOn(cv) ? Math.round((UI.bottom() - 504) / 2) : 0;
    if (quiet(st)) { pageNight(cv, v, st, now, p); return; }
    // at night the clock goes to the app's own colour, dimmer (owner 2026-12-02 00:15: the warm brown did not go with
    // the rest); it follows the accent, so the ambient light's colour too when the theme follows it
    const nightBig = hex(UI.mix(C.accent, '#06162e', 0.38)), nightSmall = hex(UI.mix(C.accent, '#06162e', 0.5));
    // on the way to the quiet clock the day's goes dark first, then the quiet one comes up in its place
    const ground = M.mixColour(bgAt(300), '#000000', nightDark(st)), out = st.settings.nightLook === 'full' ? 0 : Math.min(1, p * 2);
    const tone = (day, night) => (st.settings.nightLook === 'full' ? M.mixColour(hex(day), night, p) : M.mixColour(hex(day), ground, out));
    const big = tone(C.text, nightBig), small = tone(C.dim, nightSmall), val = big;
    const cxs = bigTime(cv, st, now, CLOCK_SIZE, CLOCK_BASE, big, small, M.mixColour(ground, big, 0.18));
    cv.text(M.dateText(now), cxs, 438 + clockDy, 24, small, { align: 'center', literal: true });
    // the small values under the date, only those the car reports
    const items = [];
    if (v.has('outside')) items.push([deg(v.outside), 'outside', M.iceRisk(v.outside) && M.iceRisk(v.outside).level !== 'none' && p < 0.5 ? tone(C.blue, nightBig) : val]);
    if (v.has('volts')) items.push([f(v.volts, 1) + ' V', 'battery', val]);
    else if (v.has('charge')) items.push([f(v.charge, 0) + ' %', 'battery', val]);
    if (v.has('range')) items.push([dist(v.range), 'range', val]);
    if (v.has('electric') && v.electric && isNum(v.electric.soc)) items.push([f(v.electric.soc, 0) + ' %', v.electric.charging ? 'charging' : 'battery charge', val]);
    const gap = 240, xs = cxs - (items.length - 1) * gap / 2;
    items.forEach((it, i) => {
        cv.text(it[0], xs + i * gap, 486 + clockDy, 24, it[2], { font: 'bold', align: 'center', literal: true });
        cv.text(it[1], xs + i * gap, 510 + clockDy, 15, small, { align: 'center', literal: true });
    });
    // the parking note above the time, while the car stands where it was left
    if (v.parked && v.parked.text) {
        // the whole note, never cut: a long one gets a little smaller (100 characters fit at 15)
        const txt = v.parked.text, room = UI.W - 2 * L - 80;
        let size = 20;
        while (size > 15 && cv.textWidth(txt, size, { font: 'bold' }) > room) size--;
        const tw = Math.ceil(cv.textWidth(txt, size, { font: 'bold' })), x0 = Math.round(cxs - (tw + 40) / 2);
        cv.roundRect(x0, 150 + clockDy, 26, 26, 5, tone(PARK_BLUE, nightSmall));
        cv.text('P', x0 + 13, 170 + clockDy, 18, tone('#ffffff', nightBig), { font: 'bold', align: 'center', literal: true });
        cv.text(txt, x0 + 40, 170 + clockDy, size, small, { font: 'bold', literal: true });
    }
}
const PARK_BLUE = '#1f5fbf';     // the blue of a parking sign

/* ---------- the parking note's dialog ---------- */

/**
 * The dialog to write the note in: the shared keyboard (lib/ui.js keyboard: the field with its count, the keys) and
 * Remove the note, Cancel and Save. Every key is a touch target and a controller stop, in reading order.
 * e = { text } (st.noteEdit), act: noteKey(key), noteSave(), noteCancel(), noteRemove().
 */
function noteDialog(e, act) {
    return {
        label: 'Parked here', title: '', w: 940, h: 440,
        body: UI.keyboard({ text: e.text, max: PK.MAX, hint: 'The level, the spot, the street', id: 'sbkey', onKey: act.noteKey }),
        buttons: [{ label: 'Remove the note', kind: 'bad', run: act.noteRemove }, { label: 'Cancel', run: act.noteCancel }, { label: 'Save', kind: 'primary', run: act.noteSave }],
    };
}

/* ---------- Glance ---------- */

/** A card that says a word or two instead of a number: big bold text, a coloured line under it. */
function wordCard(cv, x, y, w, h, label, big, sub, color, info, extra, room) {
    UI.card(cv, x, y, w, h, label, { info: info });
    // the big word smaller when it does not fit beside the card's picture (a longer language), never cut
    const word = UI.litText(big), max = room ? room(w, h) : w - 40;
    let bs = 44;
    while (bs > 24 && cv.textWidth(word, bs, { font: 'bold' }) > max) bs -= 2;
    cv.text(word, x + 20, y + 88 - Math.round((44 - bs) / 3), bs, C.text, { font: 'bold', literal: true });
    const beside = extra ? extra(cv, x, y, w, h) : null;
    // the line right under the word, as on the number cards beside it; the note card (no word) keeps it at its foot
    if (!sub) return;
    const sc = UI.STATUS[color] || color || C.dim;
    if (big) cv.text(sub, x + 20, y + 114, 16, sc, lit);
    else UI.fitText(cv, sub, x + 20, y + h - 30, 16, sc, lit, isNum(beside) ? beside : w - 40);
}
/** Level bars of one seat: three short pills, filled up to its level. */
function seatBars(cv, x, y, lvl, name) {
    for (let k = 0; k < 3; k++) UI.bar(cv, x + k * 34, y, 28, 10, k < (lvl || 0) ? 1 : 0, 'accent', 'sb|' + name + k);
    cv.text(name, x, y + 30, 14, C.dim, lit);
}

/**
 * The steering wheel heating (owner, 2026-11-26 20:29: "Ne pokazuje volan samo pise dole"): a small round wheel,
 * orange when on, grey when off, its level under it when the car gives one, else on / off.
 */
function wheelGlyph(cv, cx, cy, on, lvl) {
    const c = on ? C.orange : C.dim, r = 15;
    cv.arc(cx, cy, r - 2.5, r + 2.5, 0, 360, c);
    cv.circle(cx, cy, 4.5, c);
    [90, 210, 330].forEach((a) => {
        const rad = a * Math.PI / 180;
        cv.line(cx + 5 * Math.cos(rad), cy + 5 * Math.sin(rad), cx + (r - 2) * Math.cos(rad), cy + (r - 2) * Math.sin(rad), 4, c);
    });
    const word = isNum(lvl) ? (lvl ? 'wheel ' + lvl : 'wheel off') : 'wheel';
    cv.text(word, cx, cy + 37, 14, on ? C.orange : C.dim, { align: 'center', literal: true });
}

/** text on lines no wider than w: at word breaks, and a word longer than a line broken where it must. */
function noteLines(cv, text, size, w) {
    const o = { font: 'bold' }, lines = [];
    let cur = '';
    String(text).split(' ').forEach((wd) => {
        const next = cur ? cur + ' ' + wd : wd;
        if (cv.textWidth(next, size, o) <= w) { cur = next; return; }
        if (cur) lines.push(cur);
        cur = '';
        for (let i = 0; i < wd.length; i++) {
            if (cur && cv.textWidth(cur + wd[i], size, o) > w) { lines.push(cur); cur = ''; }
            cur += wd[i];
        }
    });
    if (cur) lines.push(cur);
    return lines;
}
/** The size that shows the whole note in w by h: 22 down to 13, so even 100 characters on the narrowest card. */
function noteFit(cv, text, w, h) {
    let size = 22, lines = noteLines(cv, text, size, w);
    while (size > 13 && lines.length * Math.round(size * 1.25) > h) { size--; lines = noteLines(cv, text, size, w); }
    return { size: size, lh: Math.round(size * 1.25), lines: lines };
}

/** The cards this car can fill, in a fixed order. act: the Parked here card's Write button; clock: 'car', '24' or '12'. */
function glanceCards(v, act, clock) {
    const out = [];
    if (v.has('outside')) {
        const r = M.iceRisk(v.outside);
        // the colour and the warning go by the real °C; the number, its chart and the words follow Units
        out.push({ kind: 'stat', g: { label: 'Outside', value: U.temp(v.outside), decimals: 0, unit: U.tempU, sub: iceText(r), color: iceColour(v.outside),
            history: U.imperial && v.outsideHist ? v.outsideHist.map(U.temp) : v.outsideHist, minSpan: 2, spanLabel: '-10 min', seq: v.histSeq, slots: 60, every: 10000, info: INFO.outside } });
    }
    if (v.has('volts')) {
        out.push({ kind: 'stat', g: { label: '12 V battery', value: v.volts, decimals: 1, unit: 'V', color: voltColour(v.volts),
            sub: ({ ok: 'healthy', warm: 'getting low', bad: 'low, charge it' }[E.batteryLevel(v.volts)] || '') + (v.has('charge') ? ', charge ' + f(v.charge) + ' %' : ''),
            history: v.voltsHist, minSpan: 2, spanLabel: '-10 min', seq: v.histSeq, slots: 60, every: 10000, info: INFO.battery } });
    } else if (v.has('charge')) {
        out.push({ kind: 'stat', g: { label: '12 V battery', value: v.charge, unit: '%', sub: 'the car\'s own charge figure', color: v.charge >= 70 ? 'ok' : 'warm', info: INFO.battery } });
    }
    // a range warning per drive type (F69): under 60 km with a tank, under 50 km on an electric car (lib/engine.js)
    const el = v.has('electric') && v.electric && isNum(v.electric.soc) ? v.electric : null, warnKm = E.rangeWarnKm(el ? el.kind : null);
    // with a tank the litres say it in colour too (T224): yellow under 70 km of range, red under 50
    const tank = v.has('fuelL') && !el;
    if (v.has('range')) out.push({ kind: 'stat', g: { label: 'Range', value: U.dist(v.range), unit: U.distU, sub: (v.has('fuelL') ? 'fuel ' + f(v.fuelL) + ' l' : 'the car\'s own estimate') + (v.spare === true ? ', on the reserve' : ''),
        color: tank || v.spare === true ? M.tankRangeColour(v.range, v.spare) : v.range < warnKm ? 'warm' : 'ok', info: INFO.range } });
    // the high-voltage battery (from the Electric app): charge, electric range, charging
    if (el) {
        const sub = el.charging ? 'charging' + (isNum(el.kw) ? ' ' + f(Math.abs(el.kw), 1) + ' kW' : '') + (isNum(el.eta) ? ', ' + hm(el.eta) + ' to ' + (el.target || 80) + ' %' : '')
            : el.kind === 'phev' && isNum(el.range) ? 'electric range ' + dist(el.range) : 'not charging';
        out.push({ kind: 'stat', g: { label: el.kind === 'phev' ? 'Hybrid battery' : 'Battery', value: el.soc, unit: '%', sub: sub, color: el.charging ? 'ok' : el.soc < 20 ? 'warm' : 'ok', info: INFO.electric } });
    }
    if (v.has('doors')) {
        // what matters most first (I354): an open bonnet can fly up while driving, then the boot, then the doors
        const hood = v.has('hood') && !!v.hood, open = [];
        if (hood) open.push('bonnet');
        if (v.has('trunk') && v.trunk) open.push('boot');
        (v.doors || []).forEach((q) => open.push(q));
        if (v.has('roof') && v.roof) open.push('sunroof');
        if (v.windows && v.windows.open) open.push(v.windows.open === 1 ? 'a window' : v.windows.open + ' windows');
        const big = !open.length ? 'all closed' : open.length === 1 ? open[0] + ' open' : open.length + ' open';
        const sub = open.length > 1 ? open.join(', ') : v.locked === true ? 'locked' : v.locked === false ? 'unlocked' : '';
        out.push({ kind: 'word', label: v.windows ? 'Doors and windows' : 'Doors', big: big, sub: sub, color: hood ? 'bad' : open.length ? 'warm' : v.locked === false ? 'warm' : 'ok', info: INFO.doors, raw: { doors: true, open: open },
            // the car from above, as in the help: open doors, bonnet and boot swung out in amber (owner, 2026-11-27 00:00)
            room: (w, h) => w - 76 - 128 * Math.min(0.62, ((h || 180) - 64) / 310),
            extra: (cv, x, y, w, h) => { const hh = (h || 180) - 64, k = Math.min(0.62, hh / 310); A.carState(cv, x + w - 40 - 64 * k, y + 54 + hh / 2, k,
                { doors: v.doors || [], hood: v.has('hood') ? v.hood : null, trunk: v.has('trunk') ? v.trunk : null }); } });
    }
    if (v.has('seats') || v.has('wheel')) {
        const s = v.seats || {}, parts = [];
        if (isNum(s.DR)) parts.push('driver ' + (s.DR || 'off'));
        if (isNum(s.PS)) parts.push('passenger ' + (s.PS || 'off'));
        const wl = v.has('wheelLevel') && isNum(v.wheelLevel) ? v.wheelLevel : null;
        if (v.has('wheel')) parts.push('wheel ' + (wl ? wl : v.wheel ? 'on' : 'off'));
        const anyOn = (s.DR || 0) + (s.PS || 0) > 0 || v.wheel;
        out.push({ kind: 'word', label: v.has('seats') ? 'Seats and wheel' : 'Steering wheel', big: anyOn ? 'heating' : 'off', sub: parts.join(', '), color: anyOn ? 'accent' : 'dim', info: INFO.heat, raw: { seats: { s: s, wl: wl, wheel: v.has('wheel') } },
            extra: (cv, x, y, w) => {
                // right aligned: the seats' bars, then the wheel (only what the car reports)
                const seats = (isNum(s.DR) ? 1 : 0) + (isNum(s.PS) ? 1 : 0), wheel = v.has('wheel');
                const need = (seats ? seats * 118 - 22 : 0) + (wheel ? (seats ? 24 : 0) + 40 : 0);
                // beside the big word where the card is wide, else on a row under it
                const under = w - 40 - need < 190, gy = under ? y + 136 : y + 64;
                let bx = under ? x + 22 : x + w - 36 - need;
                // in a narrow card the seats stand closer, so the wheel stays inside the card
                const step = under && seats ? Math.max(102, Math.min(118, (w - 44 - (wheel ? 46 : 0)) / seats)) : 118;
                // as they sit in the car: the driver's first with the wheel on the left, last with it on the right
                const sit = [['DR', 'driver'], ['PS', 'passenger']];
                (UI.rhd() ? sit.reverse() : sit).forEach((q) => { if (isNum(s[q[0]])) { seatBars(cv, bx, gy, s[q[0]], q[1]); bx += step; } });
                if (wheel) wheelGlyph(cv, bx + (seats ? 2 : 0) + 20, gy + 5, !!v.wheel || !!wl, wl);
            } });
    }
    if (v.parked) {
        const pk = v.parked, empty = !pk.text, label = empty ? 'Write' : 'Edit', when = M.shortTime(pk.at, clock || 'car');
        out.push({ kind: 'word', label: 'Parked here', big: '', sub: when + (/M$/.test(when) ? ', ' : ', after ') + dist(pk.km, 1), color: 'dim', info: INFO.parked, raw: { park: { text: pk.text, empty: empty, label: label } },
            extra: (cv, x, y, w, h) => {
                h = h || 180;
                // the blue P sign, then the whole note (smaller when long, never cut) or the question; Write or Edit under it
                cv.roundRect(x + 20, y + 54, 40, 40, 8, PARK_BLUE);
                cv.text('P', x + 40, y + 85, 28, '#ffffff', { font: 'bold', align: 'center', literal: true });
                const tw = w - 96, room = h - 54 - 68, fit = noteFit(cv, empty ? UI.litText('Where did you park?') : pk.text, tw, room);
                fit.lines.forEach((ln, i) => cv.text(ln, x + 76, y + 54 + fit.size + i * fit.lh, fit.size, empty ? C.dim : C.text, { font: 'bold', literal: true }));
                const bw = Math.ceil(cv.textWidth(label, 17, { font: 'label' })) + 48;
                UI.button(cv, x + w - 20 - bw, y + h - 62, label, act && act.noteOpen ? act.noteOpen : null, { key: 'sbpark' });
                return w - 56 - bw;   // the room beside the button, for when it was parked
            } });
    }
    if (v.has('cabin')) {
        // the cabin temperature takes the Climate card's place (one card, so the page keeps two rows): its colour is what
        // the climate does, blue cooling, orange heating, grey fan only or off (T248)
        const clim = v.has('climate') ? v.climate : null, ac = v.ac === true || v.ac === false ? v.ac : null;
        const set = isNum(v.cabinSet) ? v.cabinSet : null, mode = M.cabinMode(v.cabin, set, clim, ac);
        const words = { cool: set !== null ? 'cooling to ' + deg(set) : 'A/C on', heat: 'heating to ' + deg(set),
            fan: set !== null && clim !== false ? 'set to ' + deg(set) : 'fan only', off: 'climate off' };
        const parts = [];
        if (mode) parts.push(words[mode]);
        if (clim !== false && isNum(v.blower)) parts.push('fan ' + v.blower);
        out.push({ kind: 'stat', g: { label: 'Cabin', value: U.temp(v.cabin), decimals: 1, unit: U.tempU, sub: parts.join(', '),
            color: CABIN_COLOUR[mode] || 'dim', info: INFO.cabin } });
    } else if (v.has('climate')) {
        const parts = [];
        if (v.ac === true || v.ac === false) parts.push('A/C ' + (v.ac ? 'on' : 'off'));
        if (isNum(v.blower)) parts.push('fan ' + v.blower);
        out.push({ kind: 'word', label: 'Climate', big: v.climate ? 'on' : 'off', sub: parts.join(', '), color: v.climate ? 'ok' : 'dim', info: INFO.climate });
    }
    return out;
}

function pageGlance(cv, v, st, act) {
    const cards = glanceCards(v, act, st && st.settings ? st.settings.clock : 'car');
    if (!cards.length) {
        UI.card(cv, L, T, CW, UI.hh());
        cv.text('Waiting for the car', UI.W / 2, T + 190, 30, C.dim, { font: 'bold', align: 'center', literal: true });
        cv.text('Values appear as the car sends them.', UI.W / 2, T + 228, 16, C.dim, { align: 'center', literal: true });
        return;
    }
    // two rows that always fill the page: the upper row takes the odd card, and each row's cards share its whole width,
    // so no slot stands empty (five cards: three over two; seven: four over three)
    const gap = 14, n = cards.length, rows = n > 3 ? 2 : 1, first = rows === 2 ? Math.ceil(n / 2) : n;
    const ch = rows === 1 ? Math.floor(UI.hh() / 2) - 7 : Math.floor((UI.hh() - gap) / 2);
    cards.forEach((c, i) => {
        const r = i < first ? 0 : 1, k = r ? i - first : i, cols = r ? n - first : first;
        const cw = Math.floor((CW - (cols - 1) * gap) / cols), x = L + k * (cw + gap), y = T + r * (ch + gap);
        if (c.kind === 'stat') UI.stat(cv, x, y, cw, ch, c.g);
        else wordCard(cv, x, y, cw, ch, c.label, c.big, c.sub, c.color, c.info, c.extra, c.room);
    });
}

/* ---------- Charging (I43) ---------- */

/** The battery lying on its side, filled to soc, a line at the charge target, what this charge added in a lighter tone. */
function batteryBar(cv, x, y, w, h, soc, from, target, color) {
    const p = 8, iw = w - 2 * p, at = (q) => x + p + iw * Math.max(0, Math.min(100, q)) / 100;
    cv.strokeRoundRect(x, y, w, h, 18, 3, C.dim);
    cv.roundRect(x + w + 4, y + h * 0.3, 9, h * 0.4, 4, C.dim);
    const x1 = at(soc);
    if (x1 - x > p + 4) cv.roundRect(x + p, y + p, x1 - x - p, h - 2 * p, 11, color);
    if (isNum(from) && from < soc - 0.5) {
        const x0 = Math.max(at(from), x + p + 2);
        cv.fillRect(x0, y + p, 2, h - 2 * p, C.text);
    }
    if (isNum(target) && target < 100) {
        const tx = at(target);
        cv.fillRect(tx - 1, y - 6, 3, h + 12, C.text);
    }
}
function pageCharging(cv, v, st) {
    const el = v.has('electric') && v.electric && isNum(v.electric.soc) ? v.electric : null, H = UI.hh();
    const s = v.charging, c = s && s.cur, add = c ? s.added() : null, on = !!(el && el.charging);
    const time = (ms) => M.shortTime(ms, st.settings.clock), lw = UI.pw(860);
    UI.card(cv, L, T, lw, H, el && el.kind === 'phev' ? 'Hybrid battery' : 'Battery', { info: INFO.charging });
    if (!el) {
        cv.text('Waiting for the Electric app', L + lw / 2, T + H / 2, 28, C.dim, { font: 'bold', align: 'center', literal: true });
    } else {
        const target = isNum(el.target) ? el.target : null, col = on ? C.green : el.soc < 20 ? C.amber : C.text;
        cv.text(f(el.soc) + ' %', L + 30, T + 168, 120, col, { font: 'num', literal: true });
        // beside the figure: the power and when the target is reached, or that it is not charging
        const rx = L + lw - 30, o = { font: 'bold', align: 'right', literal: true };
        if (on) {
            cv.text(isNum(el.kw) ? f(Math.abs(el.kw), 1) + ' kW' : 'charging', rx, T + 106, 44, C.text, o);
            if (isNum(el.eta)) {
                cv.text(hm(el.eta) + ' to ' + (target || 80) + ' %', rx, T + 142, 22, C.text, { align: 'right', literal: true });
                cv.text('ready at ' + time(st.now + el.eta * 60000), rx, T + 170, 18, C.dim, { align: 'right', literal: true });
            }
        } else cv.text('not charging', rx, T + 106, 30, C.dim, o);
        // the bar takes the room the page has, its scale under it, the range on the card's foot
        const by = T + 210, bh = Math.max(64, Math.min(150, H - 304)), bx = L + 30, bw = lw - 74;
        batteryBar(cv, bx, by, bw, bh, el.soc, on && c ? c.soc0 : null, on ? target : null, on ? C.green : el.soc < 20 ? C.amber : C.blue);
        [0, 50, 100].forEach((q) => cv.text(q + ' %', bx + 8 + (bw - 16) * q / 100, by + bh + 30, 17, C.dim, { align: q === 0 ? 'left' : q === 100 ? 'right' : 'center', literal: true }));
        if (isNum(el.range)) cv.text((el.kind === 'phev' ? 'electric range ' : 'range ') + dist(el.range), L + 30, T + H - 26, 22, C.text, lit);
    }
    const x = L + lw + 14, w = R - x;
    UI.card(cv, x, T, w, H, on || !c ? 'This charge' : 'Last charge', { info: INFO.charging });
    if (!c) {
        cv.text('No charge seen yet', x + w / 2, T + H / 2, 24, C.dim, { font: 'bold', align: 'center', literal: true });
        return;
    }
    const rows = [['Added', '+' + f(add.soc) + ' %', C.green]];
    if (isNum(add.range)) rows.push(['Range added', '+' + dist(add.range), C.green]);
    rows.push(['From', f(c.soc0) + ' %'], ['Began', time(c.t0)]);
    if (!on) rows.push(['Ended', time(c.t)]);
    rows.push(['Time', hm(add.ms / 60000)]);
    const rp = Math.max(52, Math.min(62, (H - 100) / (rows.length - 1)));
    rows.forEach((r, i) => {
        const y = T + 76 + i * rp;
        cv.text(r[0], x + 20, y, 18, C.dim, lit);
        cv.text(r[1], x + w - 20, y, 22, r[2] || C.text, { font: 'bold', align: 'right', literal: true });
        if (i < rows.length - 1) cv.fillRect(x + 20, y + 22, w - 40, 1, C.hair);
    });
}

/* ---------- Last drive ---------- */

function pageDrive(cv, v, st) {
    const d = v.drives, now = st.now, s = d ? d.summary(now) : null, day = d ? d.day(now) : null;
    const lw = UI.pw(760);
    UI.card(cv, L, T, lw, UI.hh(), s && s.live ? 'This drive' : 'Last drive', { info: INFO.drive });
    if (!s) {
        cv.text('No drive yet today', L + lw / 2, T + 190, 30, C.dim, { font: 'bold', align: 'center', literal: true });
        cv.text('It starts by itself when the car moves.', L + lw / 2, T + 226, 16, C.dim, { align: 'center', literal: true });
    } else {
        const rows = [['Distance', dist(s.km, 1)], ['Time', hm(s.min)]];
        if (isNum(s.avg)) rows.push(['Average', f(U.speed(s.avg), 0) + ' ' + U.speedU]);
        // the average in its colour band (T224): blue to 9.9, white to 12.9, yellow to 15.9, red from 16 l/100 km
        if (isNum(s.fuel)) { const b = M.fuelBand(s.fuel); rows.push(['Fuel (trip computer)', f(s.fuel, 1) + ' l/100 km', b && b !== 'text' ? UI.STATUS[b] : C.text]); }
        if (isNum(s.lo)) { const lo = U.temp(s.lo), hi = U.temp(s.hi); rows.push(['Outside', Math.round(lo) === Math.round(hi) ? deg(s.lo) : f(lo) + ' to ' + deg(s.hi)]); }
        rows.push(['Started', M.shortTime(s.start, st.settings.clock) + (s.live ? ', still going' : '')]);
        rows.forEach((r, i) => {
            const y = T + 76 + i * 52;
            cv.text(r[0], L + 20, y, 18, C.dim, lit);
            cv.text(r[1], L + lw - 20, y, 22, r[2] || C.text, { font: 'bold', align: 'right', literal: true });
            if (i < rows.length - 1) cv.fillRect(L + 20, y + 22, lw - 40, 1, C.hair);
        });
    }
    const rx = L + lw + 14, rw = R - rx;
    if (!day || !day.n) {
        UI.card(cv, rx, T, rw, UI.hh(), 'Today', { info: INFO.today });
        cv.text('Nothing driven today', rx + rw / 2, T + 200, 22, C.dim, { font: 'bold', align: 'center', literal: true });
        return;
    }
    // the chart: km so far today, on even steps from the first drive's hour to the next hour after now
    const h0 = UI.T.carTime(day.pts[0][0]); h0.setMinutes(0, 0, 0);    // the car's hour (the head unit keeps UTC)
    const t0 = UI.T.fromCar(h0.getTime()), hrs = Math.max(4, Math.ceil((now - t0) / 3600000 / 4) * 4), t1 = t0 + hrs * 3600000, N = 181;
    const vals = [];
    for (let i = 0; i < N; i++) {
        const t = t0 + (t1 - t0) * i / (N - 1);
        let km = null;
        if (t <= now + 60000) {
            km = 0;
            for (let k = 0; k < day.pts.length && day.pts[k][0] <= t; k++) km = day.pts[k][1];
        }
        vals.push(U.dist(km));
    }
    const nl = 5, xl = [];
    for (let i = 0; i < nl; i++) xl.push(M.shortTime(t0 + (t1 - t0) * i / (nl - 1), st.settings.clock));
    UI.chart(cv, rx, T, rw, UI.hh() - 40, [{ values: vals, color: 'accent' }], { label: 'Today', info: INFO.today, min: 0, max: Math.max(5, U.dist(day.km) * 1.15), yUnit: U.distU, xLabels: xl });
    cv.text(day.n + (day.n === 1 ? ' drive, ' : ' drives, ') + dist(day.km, 1) + ', ' + hm(day.min), rx + 20, T + UI.hh() - 14, 17, C.text, lit);   // under the chart, which ends 40 above the card's bottom
}

/* ---------- Trips ---------- */

function pageTrips(cv, v, st) {
    TP.draw(cv, v, st, { x0: L, x1: R, y: T, h: UI.hh(), U: U, hm: hm, carTime: UI.T.carTime, time: (ms) => M.shortTime(ms, st.settings.clock),
        info: { list: INFO.trips, month: INFO.months, fuel: INFO.refuel } });
}

/* ---------- Valet (T188) ---------- */

/** A button with its right edge at right; returns its width. */
function btnAt(cv, right, y, label, fn, key, opts) {
    const bw = Math.ceil(cv.textWidth(label, 17, { font: 'label' })) + 48;
    UI.button(cv, right - bw, y, label, fn || null, Object.assign({ key: key }, opts || {}));
    return bw;
}
function msWord(ms) {
    const s = Math.max(1, Math.round(ms / 1000));
    return s < 60 ? s + ' s' : s < 3600 ? Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + (s % 60) + ' s' : '') : hm(s / 60);
}
/** One excess in words: what, when, how long, its peak. */
function valetEvent(e, lim, time) {
    if (e.kind === 'speed') return [time(e.at) + '  speed over ' + f(U.speed(lim.speed)) + ' ' + U.speedU, 'for ' + msWord(e.ms) + ', peak ' + f(U.speed(e.peak)) + ' ' + U.speedU];
    if (e.kind === 'rpm') return [time(e.at) + '  engine over ' + lim.rpm + ' rpm', 'for ' + msWord(e.ms) + ', peak ' + f(e.peak) + ' rpm'];
    return [time(e.at) + '  more than ' + distWord(lim.dist) + ' driven', 'in all ' + dist(e.peak / 1000, 1)];
}
const limitsWord = (l) => f(U.speed(l.speed)) + ' ' + U.speedU + ', ' + l.rpm + ' rpm, ' + distWord(l.dist) + ' driven';

function pageValet(cv, v, st, act) {
    const r = v.valet, time = (ms) => M.shortTime(ms, st.settings.clock), H = UI.hh();
    if (!r) return;
    if (r.on || !isNum(r.since)) {
        UI.card(cv, L, T, CW, H, 'Valet log', { info: INFO.valet });
        const cx = L + 40;
        cv.text(r.on ? 'On since ' + time(r.since) : 'Off', cx, T + 104, 40, r.on ? C.orange : C.text, { font: 'bold', literal: true });
        const lim = r.on ? r.limits : { speed: st.settings.valetSpeed, rpm: st.settings.valetRpm, dist: st.settings.valetDist };
        cv.text('Limits: ' + limitsWord(lim), cx, T + 150, 20, C.text, lit);
        cv.text(r.on ? 'The log shows when your PIN is typed again; that also switches it off.'
            : 'Before you hand the car over, switch it on with a 4 digit PIN of your choice.', cx, T + 186, 18, C.dim, lit);
        cv.text(r.on ? 'Top speed, engine speed, the distance driven and every limit passed are noted.' : 'The limits are in Settings. Nothing leaves this head unit.', cx, T + 214, 18, C.dim, lit);
        btnAt(cv, R - 24, T + H - 72, r.on ? 'Valet off' : 'Valet on', r.on ? act.valetOff : act.valetOn, 'sbvalet', { filled: true });
        return;
    }
    // the log, after the PIN: what happened, then each limit passed
    const lw = UI.pw(560), lim = r.limits;
    UI.card(cv, L, T, lw, H, 'While you were away', { info: INFO.valet });
    const rows = [['Time', time(r.since) + ' to ' + time(r.until)],
        ['Top speed', r.top.speed === null ? '--' : f(U.speed(r.top.speed)) + ' ' + U.speedU, r.top.speed > lim.speed],
        ['Top engine speed', r.top.rpm === null ? '--' : f(r.top.rpm) + ' rpm', r.top.rpm > lim.rpm],
        ['Driven', dist(r.km, 1), r.km * 1000 > lim.dist]];
    rows.forEach((q, i) => {
        const y = T + 76 + i * 52;
        cv.text(q[0], L + 20, y, 18, C.dim, lit);
        cv.text(q[1], L + lw - 20, y, 22, q[2] ? C.red : C.text, { font: 'bold', align: 'right', literal: true });
        if (i < rows.length - 1) cv.fillRect(L + 20, y + 22, lw - 40, 1, C.hair);
    });
    // one action row: the log's own action on the left, the main one filled on the right
    btnAt(cv, L + lw - 20, T + H - 66, 'Valet on', act.valetOn, 'sbvalet', { filled: true });
    UI.button(cv, L + 20, T + H - 66, 'Clear the log', act.valetClear, { key: 'sbvalclr' });
    const rx = L + lw + 14, rw = R - rx;
    UI.card(cv, rx, T, rw, H, 'Limits passed');
    if (!r.events.length) {
        cv.text('No limit passed', rx + rw / 2, T + H / 2, 28, C.green, { font: 'bold', align: 'center', literal: true });
        cv.text('Limits: ' + limitsWord(lim), rx + rw / 2, T + H / 2 + 34, 16, C.dim, { align: 'center', literal: true });
        return;
    }
    // the newest first, as many as fit, and how many more
    const per = 62, fit = Math.max(1, Math.floor((H - 70) / per)), list = r.events.slice().reverse();
    const shown = list.length > fit ? list.slice(0, fit - 1) : list;
    shown.forEach((e, i) => {
        const w = valetEvent(e, lim, time), y = T + 74 + i * per;
        cv.fillRect(rx + 20, y - 18, 4, 44, C.red);
        cv.text(w[0], rx + 36, y, 19, C.text, { font: 'bold', literal: true });
        cv.text(w[1], rx + 36, y + 24, 16, C.dim, lit);
    });
    if (shown.length < list.length) cv.text('and ' + (list.length - shown.length) + ' more', rx + 36, T + 74 + shown.length * per, 17, C.dim, lit);
}

/* ---------- Now playing (T442) ---------- */

/** One soft light: discs from wide and faint to small, in colour c, at alpha a (0..1). */
function softLight(cv, x, y, r, c, a) {
    for (let k = 10; k >= 1; k--) cv.circle(x, y, r * k / 10, UI.withAlpha(c, a * 0.035 * (11 - k) / 10 * 2));
}
/**
 * The album cover (nowplaying.js Cover): handed to the screen once per picture (kit record setImage), drawn upright and
 * whole in the square, centred; the software canvas of the PC pictures draws the pixels themselves.
 */
const REC = (function () { try { return require('./kit/record'); } catch (e) { return require('../../kit/runtime/record'); } })();
const COVER_ID = 0x5b0d0442;
let coverSent = null;
function coverArt(cv, x, y, w, img) {
    const k = Math.min(w / img.w, w / img.h), dw = img.w * k, dh = img.h * k, dx = x + (w - dw) / 2, dy = y + (w - dh) / 2;
    cv.roundRect(x, y, w, w, 18, [0, 0, 0, 140]);
    if (cv.image) {
        if (coverSent !== img) { REC.setImage(COVER_ID, img.w, img.h, img.data); coverSent = img; }
        cv.image(COVER_ID, dx, dy, dw, dh);
    }
    else if (cv.drawImage) cv.drawImage(img.data, img.w, img.h, dx, dy, dw, dh);
}
/** The cover's place while there is no picture: the album's two colours as a record sleeve with its disc. */
function sleeve(cv, x, y, w, cols) {
    cv.roundRect(x, y, w, w, 18, cols[1]);
    cv.gradientRect(x + 18, y, w - 36, w, [[0, cols[0]], [1, cols[1]]]);
    cv.roundRect(x, y, 18, w, 0, cols[0]);
    const cx = x + w / 2, cy = y + w / 2;
    cv.circle(cx, cy, w * 0.36, UI.withAlpha('#000000', 0.55));
    [0.3, 0.24, 0.18].forEach((q) => cv.circle(cx, cy, w * q, UI.withAlpha('#000000', 0.25)));
    cv.circle(cx, cy, w * 0.1, cols[0]);
    cv.circle(cx, cy, w * 0.02, '#000000');
}
function pagePlaying(cv, v, st) {
    const p = v.playing, H = UI.hh(), now = st.now || 0;
    if (!p) {
        UI.card(cv, L, T, CW, H, 'Now playing', { info: INFO.playing });
        cv.text('Nothing playing', UI.W / 2, T + H / 2 - 6, 30, C.dim, { font: 'bold', align: 'center', literal: true });
        cv.text('A song from a phone, CarPlay, Android Auto or USB shows here.', UI.W / 2, T + H / 2 + 30, 16, C.dim, { align: 'center', literal: true });
        return;
    }
    // the light: two soft colours that drift slowly while the song plays (two steps a second), still when paused
    // (inside the card: the discs stay within its edges)
    // with a cover the light takes the cover's own colours
    const ph = p.playing ? Math.floor(now / 500) / 2 : 0, a = p.playing ? 1 : 0.5;
    const hasCover = !!(p.coverImg && p.coverImg.w > 0 && p.coverImg.h > 0);
    const cols = hasCover && p.coverImg.colours ? p.coverImg.colours : p.colours;
    UI.card(cv, L, T, CW, H, 'Now playing', { info: INFO.playing });
    softLight(cv, L + CW * (0.3 + 0.06 * Math.sin(ph / 7)), T + H * (0.5 + 0.04 * Math.cos(ph / 9)), H * 0.44, cols[0], a);
    softLight(cv, L + CW * (0.7 + 0.06 * Math.cos(ph / 11)), T + H * (0.5 + 0.04 * Math.sin(ph / 8)), H * 0.42, cols[1], a);
    const cw = Math.min(H - 96, 300), cx = L + 32, cy = T + 64;
    if (hasCover) coverArt(cv, cx, cy, cw, p.coverImg);
    else sleeve(cv, cx, cy, cw, p.colours);
    const tx = cx + cw + 36, tw = R - 32 - tx;
    let y = T + 92;
    cv.text(p.source + (p.playing ? '' : p.state === 'pause' ? ', paused' : p.state === 'stop' ? ', stopped' : ''), tx, y, 16, p.playing ? C.dim : C.amber, { font: 'label', literal: true });
    y += 48;
    y += (UI.fitText(cv, p.title || p.album, tx, y, 36, C.text, { font: 'bold', raw: true }, tw) - 1) * 40 + 40;
    if (p.artist) y += (UI.fitText(cv, p.artist, tx, y, 24, C.text, { literal: true }, tw) - 1) * 28 + 32;
    if (p.album && p.title) UI.fitText(cv, p.album, tx, y, 19, C.dim, { raw: true }, tw);
    // how far into the song: a bar with the time gone and the length; a stream with no length only the time
    const by = cy + cw - 24;
    if (isNum(p.elapsed)) {
        if (isNum(p.total)) {
            const k = Math.max(0, Math.min(1, p.elapsed / p.total));
            cv.roundRect(tx, by, tw, 6, 3, C.hair);
            if (k > 0) cv.roundRect(tx, by, Math.max(6, tw * k), 6, 3, cols[0]);
            cv.text(NP.clock(p.total), tx + tw, by + 34, 16, C.dim, { align: 'right', literal: true });
        }
        cv.text(NP.clock(p.elapsed), tx, by + 34, 16, C.dim, lit);
    }
}

/* ---------- Weather (T793, weather.js) ---------- */

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayName = (key) => { const p = key.split('-'); return DAY_NAMES[new Date(+p[0], +p[1] - 1, +p[2]).getDay()]; };
/** A temperature's colour on the bars: blue in the cold, over green and yellow to red in the heat (°C). */
const HEAT = [[-15, '#7a8cff'], [0, '#5db4ff'], [10, '#54d6b0'], [18, '#9bd84f'], [25, '#ffc24b'], [33, '#ff6a4a']];
function heatColour(c) {
    if (c <= HEAT[0][0]) return HEAT[0][1];
    for (let i = 1; i < HEAT.length; i++) if (c <= HEAT[i][0]) return M.mixColour(HEAT[i - 1][1], HEAT[i][1], (c - HEAT[i - 1][0]) / (HEAT[i][0] - HEAT[i - 1][0]));
    return HEAT[HEAT.length - 1][1];
}
function drop(cv, x, y, s, c) { cv.circle(x, y, s * 0.36, c); cv.fill([[x - s * 0.33, y - s * 0.14], [x, y - s * 0.86], [x + s * 0.33, y - s * 0.14]], c); }
const whole = (c) => f(Math.round(U.temp(c)) || 0) + '°';   // never "-0"

function pageWeather(cv, v, st, act) {
    const w = v.weather || {}, H = UI.hh();
    if (!w.place) {
        UI.card(cv, L, T, CW, H, 'Weather', { info: INFO.weather });
        A.sky(cv, 'partly', UI.W / 2, T + H / 2 - 108, 120, false);
        // looked for by itself; no word from Datalog: what to do about it
        cv.text(!w.auto ? 'Pick a place' : w.lost ? 'Where you are is not known' : 'Looking for where you are', UI.W / 2, T + H / 2 + 4, 30, C.text, { font: 'bold', align: 'center', literal: true });
        const words = UI.wrap(cv, w.auto && w.lost ? 'Our Datalog app tells Standby where the car is: install it and open it once. Or choose a place yourself.'
            : 'The weather shows here, over your phone\'s internet. Where you are is sent only to about a kilometre.', 17, UI.pw(900));
        words.forEach((ln, i) => cv.text(ln, UI.W / 2, T + H / 2 + 38 + i * 24, 17, C.dim, { align: 'center', literal: true }));
        const bw = Math.ceil(cv.textWidth('Choose a place', 17, { font: 'label' })) + 48;
        UI.button(cv, UI.W / 2 - bw / 2, T + H / 2 + 46 + words.length * 24, 'Choose a place', act.wxOpen || null, { key: 'sbwxpick', filled: true });
        return;
    }
    const lw = UI.pw(700), rx = L + lw + 14, rw = R - rx, by = T + H - 66;
    UI.card(cv, L, T, lw, H, 'Weather', { info: INFO.weather });
    // the place, never cut: smaller, then on a second line
    const n = UI.fitText(cv, w.auto ? UI.litText(w.lost ? 'Where you were last' : 'Where you are') : w.place.name + (w.place.area ? ', ' + w.place.area : ''), L + 24, T + 74, 22, C.text, { font: 'bold', raw: true }, lw - 48);
    // when the forecast came, always there with it: an old one says so
    const day = w.at ? M.dayKey(w.at) : '';
    const when = w.at ? 'Updated ' + (day === M.dayKey(st.now) ? '' : UI.litText(dayName(day)) + ' ') + M.shortTime(w.at, st.settings.clock) : '';
    if (when) cv.text(when, L + 24, T + 74 + n * 24, 16, C.dim, { literal: true });
    const cy = T + 74 + (n - 1) * 24 + (when ? 20 : 0);
    if (w.now) {
        const s = WX.sky(w.now.code), room = by - cy, k = Math.min(150, room - 60), my = cy + 8 + (room - 34) / 2;
        A.sky(cv, s.art, L + 30 + k / 2, my, k, !w.now.day);
        const tx = L + 54 + k;
        cv.text(whole(w.now.t), tx, my + 18, 92, C.text, { font: 'num', literal: true });
        // beside the figure: what it feels like, the wind, the chance of rain today
        const today = w.days[0] && w.days[0].date === M.dayKey(st.now) ? w.days[0] : null, rows = [];
        if (isNum(w.now.feels)) rows.push(['Feels like', whole(w.now.feels)]);
        if (isNum(w.now.wind)) rows.push(['Wind', f(U.speed(w.now.wind)) + ' ' + U.speedU]);
        if (today) rows.push(['Today', whole(today.lo) + ' / ' + whole(today.hi)]);
        if (today && isNum(today.rain)) rows.push(['Rain or snow', f(today.rain) + ' %']);
        const x1 = L + lw - 24, x0 = Math.max(tx + 210, x1 - 250), y0 = my - rows.length * 17 + 22;
        UI.fitText(cv, s.text, tx, my + 52, 22, C.text, { font: 'bold' }, x0 - tx - 16);
        rows.forEach((r, i) => {
            cv.text(r[0], x0, y0 + i * 34, 16, C.dim);
            cv.text(r[1], x1, y0 + i * 34, 18, C.text, { font: 'bold', align: 'right', literal: true });
        });
    } else cv.text(w.busy ? 'Fetching the weather' : 'No forecast yet', L + 24, cy + 70, 28, C.dim, { font: 'bold', literal: true });
    // why nothing new came
    const bad = w.step === 'offline' || w.step === 'error';
    const wa = btnAt(cv, L + lw - 20, by, 'Another place', act.wxOpen, 'sbwxpick');
    // offline: what to do about it, in place of a Refresh that cannot help
    const off = w.step === 'offline', wb = btnAt(cv, L + lw - 32 - wa, by, off ? 'Get online' : 'Refresh', off ? act.wxNet : w.canRefresh ? act.wxRefresh : null, 'sbwxnow', { disabled: !off && !w.canRefresh });
    const note = bad ? w.text : w.busy && w.now ? 'Fetching the weather' : '', nw = lw - 24 - 44 - wa - wb - 16;
    if (note) { const q = UI.fitLines(cv, note, 16, null, nw); q.lines.forEach((ln, i) => cv.text(ln, L + 24, by + 30 - (q.lines.length - 1) * q.pitch / 2 + i * q.pitch, q.size, bad ? C.amber : C.dim, { literal: true })); }
    // the six days after today: the name, the sky, the chance of rain, and the day's span on the week's scale
    UI.card(cv, rx, T, rw, H, 'Next six days', {});
    const days = w.days.filter((d) => d.date > M.dayKey(st.now)).slice(0, 6);
    const src = 'Weather data by Open-Meteo.com';
    cv.text(src, rx + rw - 20, T + 30, 14, C.dim, { align: 'right', literal: true });
    if (!days.length) { cv.text(w.now ? 'This forecast is over' : 'Nothing to show yet', rx + rw / 2, T + H / 2 + 10, 22, C.dim, { font: 'bold', align: 'center', literal: true }); return; }
    const lo = Math.min.apply(null, days.map((d) => d.lo)), hi = Math.max.apply(null, days.map((d) => d.hi)), span = Math.max(4, hi - lo);
    const rh = Math.min(62, (H - 58) / 6), top = T + 50 + (H - 58 - rh * 6) / 2;
    const nameW = Math.max.apply(null, DAY_NAMES.map((d) => cv.textWidth(UI.litText(d), 18, { font: 'bold', literal: true })));
    const ix = rx + 20 + nameW + 34, px = ix + 38, bx0 = px + 122, bx1 = rx + rw - 76;
    days.forEach((d, i) => {
        const y = top + i * rh, m = y + rh / 2;
        if (i) cv.fillRect(rx + 20, y, rw - 40, 1, C.hair);
        cv.text(dayName(d.date), rx + 20, m + 6, 18, C.text, { font: 'bold' });
        A.sky(cv, WX.sky(d.code).art, ix, m, Math.min(46, rh - 8), false);
        if (isNum(d.rain)) { const on = d.rain >= 30, c = on ? C.blue : C.dim; drop(cv, px + 6, m + 3, 14, c); cv.text(f(d.rain) + ' %', px + 18, m + 6, 16, c, { literal: true }); }
        cv.text(whole(d.lo), bx0 - 10, m + 6, 18, C.dim, { align: 'right', literal: true });
        const a = bx0 + (bx1 - bx0) * (d.lo - lo) / span, b = bx0 + (bx1 - bx0) * (d.hi - lo) / span;
        cv.roundRect(bx0, m - 4, bx1 - bx0, 8, 4, C.hair);
        cv.rampRect(a, m - 4, Math.max(8, b - a), 8, 4, [0, 0.25, 0.5, 0.75, 1].map((q) => heatColour(d.lo + (d.hi - d.lo) * q)), a, Math.max(8, b - a));
        cv.text(whole(d.hi), rx + rw - 20, m + 6, 18, C.text, { font: 'bold', align: 'right', literal: true });
    });
}
/**
 * Choosing the place: the shared keyboard, then the places found as a list. e = st.wxEdit { text }, w: { found,
 * searching, searchErr }, moving: the keys wait until the car stands. act: wxKey(k), wxSearch(), wxPick(i), wxBack(),
 * wxCancel().
 */
function placeDialog(e, w, moving, act) {
    if (w.found && w.found.length) {
        return {
            label: 'Weather', title: 'Which one?', w: 940, h: 470,
            body: (c, x, y, bw, bh) => {
                const gap = 6, rh = Math.min(52, (bh + 6 - gap * 4) / 5);
                w.found.forEach((p, i) => {
                    const yy = y - 12 + i * (rh + gap);
                    UI.ctlFace(c, x, yy, bw, rh, 'ctl');
                    const nw = Math.min(bw * 0.48, c.textWidth(p.name, 20, { font: 'label', raw: true }));
                    const q = UI.fitLines(c, p.name, 20, { font: 'label', raw: true }, bw * 0.48);
                    q.lines.slice(0, 2).forEach((ln, k) => c.text(ln, x + 18, yy + rh / 2 + 7 + (k - (q.lines.length - 1) / 2) * 20, q.lines.length > 1 ? 16 : q.size, C.text, { font: 'label', raw: true }));
                    const r = UI.fitLines(c, p.area, 16, { raw: true }, bw - nw - 60);
                    r.lines.forEach((ln, k) => c.text(ln, x + bw - 18, yy + rh / 2 + 6 + (k - (r.lines.length - 1) / 2) * 17, r.lines.length > 1 ? 14 : r.size, C.soft, { align: 'right', raw: true }));
                    if (c.target) c.target(x, yy, bw, rh, () => act.wxPick(i), 'sbwx|' + i, 8);
                });
            },
            buttons: [{ label: 'Cancel', run: act.wxCancel }, { label: 'Search again', run: act.wxBack }],
        };
    }
    const msg = w.searching ? 'Searching' : w.searchErr || (w.found ? 'Nothing found. Try another spelling.' : '');
    return {
        label: 'Weather', labelColor: w.searchErr || w.found ? 'warm' : 'dim', title: '', note: msg, w: 940, h: 440,
        body: UI.keyboard({ text: e.text, max: WX.NAME_MAX, hint: 'A town, a village, a post code', id: 'sbwxkey', onKey: act.wxKey, moving: moving }),
        buttons: [{ label: 'Cancel', run: act.wxCancel }].concat(w.auto ? [] : [{ label: 'Where you are', run: act.wxHere }], w.offline && w.searchErr ? [{ label: 'Get online', run: act.wxNet }] : [], [{ label: 'Search', kind: 'primary', run: w.searching || moving || e.text.trim().length < 2 ? null : act.wxSearch }]),
    };
}
/** Why there is no internet, and installing the uplink (lib/uplink.js why). n = st.wxNet { title, text, install, busy }. */
function netDialog(n, act) {
    return { label: 'Internet uplink', labelColor: n.busy ? 'info' : 'warm', title: n.title, text: n.text, h: 420,
        buttons: n.busy ? [] : [{ label: n.install ? 'Cancel' : 'OK', kind: n.install ? undefined : 'primary', run: act.wxNetClose }]
            .concat(n.install ? [{ label: 'Install Internet uplink', kind: 'primary', run: act.wxInstall }] : []) };
}

/**
 * The PIN pad: four places, the digits 1 to 9, 0 and delete; every key a touch target and a controller stop.
 * p = st.pin { mode: 'new' | 'again' | 'stop', text, msg, wait }, act: pinKey(k), pinOk(), pinCancel().
 */
const PIN_TITLE = { new: 'Choose a 4 digit PIN', again: 'Type the same PIN again', stop: 'Type your PIN' };
function pinDialog(p, act) {
    const body = (c, x, y, w) => {
        const fy = y - 30, bw = 52;
        for (let i = 0; i < 4; i++) {
            const bx = x + i * (bw + 12);
            c.roundRect(bx, fy, bw, 52, 10, C.glassFill);
            if (i < p.text.length) c.circle(bx + bw / 2, fy + 26, 9, C.text);
        }
        const msg = p.wait ? 'Wait ' + p.wait + ' s' : p.msg || '';
        if (msg) c.text(msg, x + w, fy + 34, 17, C.amber, { align: 'right', literal: true });
        const keys = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['delete', '0', '']], kw = Math.floor((w - 2 * 10) / 3), kh = 46;
        keys.forEach((row, ri) => row.forEach((k, ci) => {
            if (!k) return;
            const kx = x + ci * (kw + 10), ky = fy + 66 + ri * (kh + 8);
            c.roundRect(kx, ky, kw, kh, 10, C.glassFill);
            c.text(k, kx + kw / 2, ky + kh / 2 + (k === 'delete' ? 6 : 8), k === 'delete' ? 18 : 22, k === 'delete' ? C.dim : C.text, { font: 'label', align: 'center', literal: true });
            if (c.target && act.pinKey) c.target(kx, ky, kw, kh, () => act.pinKey(k), 'sbpin|' + k, 8);
        }));
    };
    return {
        label: 'Valet log', title: PIN_TITLE[p.mode] || '', w: 560, h: 470, body: body,
        buttons: [{ label: 'Cancel', run: act.pinCancel }, { label: p.mode === 'stop' ? 'Show the log' : 'OK', kind: 'primary', run: act.pinOk }],
    };
}

/* ---------- How to use ---------- */

const TOPICS = [
    { title: 'The clock', draw: A.slotsArt,
        text: 'Standby is a calm screen for waiting in the car and for night drives. The big clock keeps every digit in its own slot, so nothing on the screen moves when a minute passes.\n\n' +
            'Under it: the date, and the outside temperature, the 12 V battery and the range, each when your car reports it.' },
    { title: 'The menu fades', draw: A.menuArt,
        text: 'On the Clock page the menu on the left slides away after a few seconds (Settings: Hide the menu after). Tap anywhere and it is back.',
        salon: { text: 'On the Clock page the row at the top fades after a few seconds (Settings: Hide the menu after). Tap anywhere, or turn the knob, and it is back.', draw: A.rowArt } },
    { title: 'Night', draw: A.nightArt,
        text: 'At night the clock turns to the app\'s own colour, dim, so it does not dazzle; with Follow ambient lighting on, that is the colour of the light in your cabin. Auto follows the car\'s own day and night (when it turns its screens dark); a car that does not say uses 20:00 to 07:00. Night dimming can also be always on or off.' },
    { title: 'The quiet night clock', draw: A.brightArt,
        text: 'At night only the time stays, large on black, with the outside temperature, your speed, both or nothing under it. Its brightness goes down to 15 %, so the screen stops lighting up the cabin; the screen\'s own backlight stays as the car sets it.\n\nSettings, Clock at night, As by day: the date and the small values stay at night too.' },
    { title: 'Seconds', draw: A.colonArt,
        text: 'Small seconds beside the time, a colon that blinks, or neither. With the colon only its colour changes; the hours and the minutes keep their places.' },
    { title: 'Glance', draw: A.iceArt,
        text: 'The car at a glance: outside with the ice warning (from 3 °C down), the 12 V battery, range, doors and windows, seat and wheel heating, and the climate, or the cabin temperature in the colour of what the climate does where your car sends it. A value shows only when your car reports it.' },
    { title: 'Charging', draw: A.batteryArt,
        text: 'On a plug-in hybrid or an electric car with the Paget96 Garage app Electric installed, Standby has a Charging page: the battery\'s charge in large figures, the power, when the charge target is reached, and the charge and range added since it began.\n\n' +
            'While the car charges the page takes the clock\'s place by itself, and the clock comes back when it is done. Settings, Charging page by itself turns that off. Not tried on a car yet.' },
    { title: 'Last drive', draw: A.dayArt,
        text: 'This drive (or the last one): distance, time, average, fuel and the outside temperature on the way. Today: every drive of the day on one line, kept across restarts.' },
    { title: 'Trips', draw: TP.art,
        text: 'A trip book that writes itself: every drive with its distance, time and fuel, the last six months, and what you drove since you last refuelled. It is kept on this head unit only and can be turned off in Settings.' },
    { title: 'Where I parked', draw: A.doorsArt,
        text: 'After a drive, Glance shows Parked here. Tap Write and type the level or the spot on the screen\'s keyboard. Back at the car, the Clock shows the note above the time until you drive off.\n\n' +
            'Kept on this head unit only, nothing is sent. Settings, Parking note turns it off.' },
    { title: 'Valet log', draw: A.valetArt,
        text: 'Before you hand the car to a valet or a garage, open Valet, tap Valet on and choose a 4 digit PIN. While it is on, Standby notes the top speed, the top engine speed, the distance driven, and every time a limit was passed: with its peak and how long it lasted.\n\n' +
            'Back at the car, tap Valet off and type the PIN: the log shows and the valet log is off. Five wrong PINs, then a minute\'s wait. The limits (45 km/h, 3500 rpm and 500 m by default) are in Settings and are taken when it goes on. The PIN is kept only as a salted hash, the log stays on this head unit and no position is read.' },
    { title: 'Wheel heating button', draw: A.heatArt,
        text: 'On a car that has steering wheel heating, Settings, When Standby opens can switch it: put Standby on one of the car\'s favourite buttons, and one press opens Standby and switches the heating on and off (or only on). Made for a heated wheel without its own switch.\n\n' +
            'It sends one request through the head unit\'s own climate service, else the wheel\'s own, and shows for a few seconds what the car says. Nothing is sent while the setting is Nothing, the default.' },
    { title: 'A key on the wheel', draw: A.keyArt,
        text: 'Settings, By a held wheel key: with Standby on the screen, a key you pick turns the page, or switches the steering wheel heating on a car that has it. Off until you turn it on.\n\n' +
            'Standing still with the ignition on, hold it for about 2 seconds and let go. It is the cruise control\'s Cancel until you tap Choose beside The key and hold another one. While you drive it does nothing.' },
    { title: 'Now playing', draw: A.slotsArt,
        text: 'The Now playing page shows the song the car plays now: from a phone over Bluetooth, CarPlay, Android Auto or USB. The album cover, title, artist, album and how far into the song, over a soft light in the cover\'s colours.\n\n' +
            'It only shows; play, pause and skip stay on the car\'s buttons. Without a cover a sleeve in the album\'s own colours takes its place.' },
    { title: 'Weather', draw: A.weatherArt,
        text: 'Settings, Weather page adds a page with the weather now and for the next six days where you are. Off until you turn it on. Our Datalog app tells it where the car is, so Datalog has to be installed. For another place, or without Datalog, tap Another place or Choose a place and type a town; typing waits while the car moves. Where you are in the same window goes back.\n\n' +
            'It comes from Open-Meteo.com through the MGU Store\'s Internet uplink and your phone, only while the page is open. Where you are is sent to about a kilometre; with a place picked, only that place. Without internet the last forecast stays, with its time.' },
    { title: 'Read only', draw: A.doorsArt,
        text: 'Standby only reads, except the wheel heating above, which is off until you set it. The 12 V voltage is read from the engine unit\'s battery sensor only while the Clock or Glance page is on the screen; everything else is what the car already broadcasts.\n\n' +
            'Valet notes the speed, the engine speed and the distance while the car is with a valet, behind a PIN of yours, on this head unit only.' },
    UI.DEMO_TOPIC,
];

// How to use: Standby's topics, then Send a report (the same in every app)
const HELP_TOPICS = TOPICS.concat([UI.REPORT_TOPIC, UI.DATA_TOPIC]);

// by the page's name: Weather and Charging are there only for some, so a number says nothing
/* the pages of the black look (black.js): the same values and the same actions, drawn anew */
const BLACK = require('./black')({ UI: UI, M: M, A: A, E: E, INFO: INFO, WX: WX, NP: NP, U: () => U, f: f, hm: hm, deg: (c, d) => deg(c, d), dist: (km, d) => dist(km, d), hex: hex, bgAt: bgAt,
    nightStep: nightStep, quiet: quiet, nightDark: nightDark, PARK_BLUE: PARK_BLUE, glanceCards: glanceCards, limitsWord: limitsWord, valetEvent: valetEvent, coverArt: coverArt, sleeve: sleeve, drop: drop, heatColour: heatColour });
const BLACK_PAGES = { Clock: BLACK.clock, Glance: BLACK.glance, 'Last drive': BLACK.drive, Trips: BLACK.trips, Valet: BLACK.valet };
BLACK_PAGES[PLAYING_TAB] = BLACK.playing; BLACK_PAGES[WEATHER_TAB] = BLACK.weather; BLACK_PAGES[CHARGING_TAB] = BLACK.charging;
const PAGES = { Clock: pageClock, Glance: pageGlance, 'Last drive': pageDrive, Trips: pageTrips, Valet: pageValet };
PAGES[PLAYING_TAB] = pagePlaying; PAGES[WEATHER_TAB] = pageWeather; PAGES[CHARGING_TAB] = pageCharging;

/** Settings as this car has them: no heating without a heated wheel, the picked key's own name, and what stands in its way. */
function rowsFor(st) {
    return (st.demo ? [E.DEMO_ROW] : []).concat(APP_ROWS.filter((r) => (!r.wheel || st.hasWheel) && (!r.electric || st.hasElectric)).map((r) => {
        if (r.key === 'theKey') return Object.assign({}, r, { options: [['try', st.keyName || 'Cancel key'], ['pick', 'Choose']] });
        if (r.key !== 'heldKey') return r;
        return Object.assign({}, r, { options: r.options.filter((o) => o[0] !== 'heat' || st.hasWheel) },
            st.keyListed === false ? { hint: 'This car does not list its wheel keys' } : st.keyTaken ? { hint: 'Another app answers to this key: choose another one' } : null);
    }));
}

function draw(cv0, v, st, t, act) {
    const bk = UI.look.black;
    // the shared Settings and How to use pages in the black look: no type under 22
    const cv = bk && (st.page === 'help' || st.page === 'settings') ? UI.bigType(cv0) : cv0;
    U = UNITS.of((st.settings || {}).units);
    if (st.page === 'help') {
        UI.howToUse(cv, HELP_TOPICS, st.topic || 0, t, { title: TITLE, onSelect: act.topic, onBack: act.back, onSettings: act.settings });
    } else if (st.page === 'settings' && st.report && st.report.active()) {
        UI.reportPage(cv, st.report, t, { title: TITLE, onHelp: () => { st.report.close(); act.help(); } });
    } else if (st.page === 'settings') {
        UI.settingsPage(cv, rowsFor(st), Object.assign({}, st.settings, { theKey: 'try' }), act.set, { title: TITLE, appLabel: 'Standby', onBack: act.back, onHelp: act.help,
            onReport: st.report ? () => st.report.open() : null, onLog: st.report ? () => st.report.openLog() : null });
    } else {
        head(cv, st, act);
        (bk ? BLACK_PAGES : PAGES)[(st.tabs || TABS)[st.tab || 0]](cv, v, st, act);
    }
    // the parking note's keyboard over the page; null once closed, so it fades out
    UI.dialogHold(cv, 'sbnote', st.page === 'main' && st.noteEdit ? noteDialog(st.noteEdit, act) : null, t);
    // choosing the weather's place
    UI.dialogHold(cv, 'sbwx', st.page === 'main' && st.wxEdit ? placeDialog(st.wxEdit, st.wxFind || {}, !!st.moving, act) : null, t);
    UI.dialogHold(cv, 'sbnet', st.page === 'main' && st.wxNet ? netDialog(st.wxNet, act) : null, t);
    // the valet log's PIN pad over the page
    UI.dialogHold(cv, 'sbpin', st.page === 'main' && st.pin ? pinDialog(st.pin, act) : null, t);
    // trying or picking the wheel key (lib/keypage.js)
    UI.dialogHold(cv, 'sbkey', st.page === 'settings' && st.keys ? st.keys.dialog(UI) : null, t);
    UI.overlay(cv, t);
}

/** What a press of the favourite button or a held wheel key did to the wheel heating (wheelheat.js), for a few seconds over the page. */
function wheelNote(cv, msg, a) {
    const size = 18, w = Math.ceil(cv.textWidth(msg.text, size, { font: 'bold' })) + 64, h = 56;
    const x = Math.round((UI.W - w) / 2), y = UI.H - h - 40;
    if (cv.alpha) cv.alpha(a);
    cv.roundRect(x, y, w, h, h / 2, C.glassFill);
    cv.circle(x + 30, y + h / 2, 6, msg.ok ? C.green : C.amber);
    cv.text(msg.text, x + 46, y + h / 2 + 6, size, C.text, { font: 'bold', literal: true });
    if (cv.alpha) cv.alpha(1);
}

/** Every setting's default: the Display block and Standby's own rows. */
const DEFAULTS = { panel: 'app' };       // the colour of the room in the Salon look (face.js)
UI.DISPLAY_SETTINGS.concat(APP_ROWS, [E.DEMO_ROW]).forEach((r) => { DEFAULTS[r.key] = r.default; });

/** What the Salon look (face.js) takes from here: the same values, words and helpers. */
const shared = { units: (s) => { U = UNITS.of((s || {}).units); return U; }, f, hm, deg, dist, hex, whole, dayName, heatColour, msWord, distWord, valetEvent, limitsWord, sleeve, PIN_TITLE, NAME_MAX: WX.NAME_MAX };
module.exports = { shared, draw, wheelNote, TABS, PLAYING_TAB, WEATHER_TAB, CHARGING_TAB, tabsOf, TOPICS, APP_ROWS, INFO, PAGES, DEFAULTS, glanceCards, TITLE, pinDialog, placeDialog, netDialog, heatColour, rowsFor };
