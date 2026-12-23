// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Active Sound: the car's wiring. The engine's speed and torque, which the car sends anyway, go to the sound service
 * (the Store tool p96-sound, synth.js), which makes the sound; route.js asks the car's audio manager to play it over the
 * music. model.js decides when it may play. Nothing is written to a control unit and no volume is ever set.
 *
 * Signals (all read only, each optional):
 *   CDS.statusEngineSpeed2, FES.statusActualValueTorque2     engine speed and torque (lib/bus.js)
 *   Vehicle2.statusCarSpeed2                                 the end of parking; the test run only while the car stands
 *   VehicleInformation.statusGearboxDrive                    quiet in reverse
 *   ConnectivityAggregator.aggregatedCallState               quiet during a call
 *   VehicleCondition, InternalTasu                           a held wheel key, only while that setting is on; the car's
 *                                                            colour, read once by lib/ui.js as in every Garage app
 *   KombiIF.statusShowTimeDate                               the cluster's clock (lib/cartime.js)
 *
 * Off at every start: the switch is never saved. It starts with the car only so that the wheel key works.
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const fs = require('fs');
const path = require('path');
const mgu = require('./kit/mgu');
const Steady = require('./kit/steady');   // a clock that never goes back
const durable = require('./kit/durable');   // a save that survives a power cut (F402)
const UI = require('./garage_ui');
const Bus = require('./garage_bus');
const Report = require('./garage_report');
const M = require('./model');
const P = require('./pages');
const { Synth } = require('./synth');
const Bmw = require('./bmwsound');
const { Route } = require('./route');
const { callState, RING_MS, CALL_MAX_MS } = require('./garage_sound');
const G = (function () { try { return require('./garage_guard'); } catch (e) { return require('../../lib/guard'); } })();   // built app, repo
const WK = (function () { try { return require('./garage_wheelkey'); } catch (e) { return require('../../lib/wheelkey'); } })();   // a wheel key, held
const { KeyPage } = (function () { try { return require('./garage_keypage'); } catch (e) { return require('../../lib/keypage'); } })();

const TICK_MS = 100;           // the decisions while the sound is on; off, every REST_TICKS of them
const REST_TICKS = 5;
const STANDS_MS = 5000;        // a speed not sent again for this long is not known, unless the car stood
const AGAIN_MS = 300;          // the car says nothing new but the value still counts (lib/bus.js, 2 s): said again
const TAKEN_MS = 4000, TAKEN_MOST = 4, TAKEN_IN_MS = 60000;      // the car took the speakers: wait, and after so many times stay off
const SLOW_MS = 6000;          // no sound this long after it should play: the page says why

mgu.run({
    async start(ctx) {
        const { ui, settings, log } = ctx;
        // a timer or callback of our own that throws or rejects is logged (lib/guard.js, F229, F286) and keeps running:
        // uncaught, the kit ends the app, and on the head unit a crash can wipe its data folder
        const guard = new G.Guard(log, { tag: 'activesound' });
        const safe = (name, fn) => guard.wrap(name, fn);
        UI.attach(ctx);
        const val = (k) => { const v = settings.get(k); return v !== undefined && v !== null ? v : P.DEFAULTS[k]; };
        const now = () => Steady.now();
        UI.T.source(() => val('timeZone'));
        const usingDemo = () => UI.demoOn(val('demo'));

        /* ---------- what the car sends ---------- */
        const live = { speed: null, speedAt: 0, gear: null, call: 0, callAt: 0 };
        let heard = false, callOdd = false;
        const speed = (t) => (live.speed !== null && (live.speed < 1 || t - live.speedAt <= STANDS_MS) ? live.speed : null);
        // a lost "call over" never keeps the sound off for good: a ring counts for 90 s, a call for 4 hours (lib/sound.js)
        const inCall = (t) => !!live.call && t - live.callAt < (live.call === 1 ? RING_MS : CALL_MAX_MS);
        [
            ['de.bmw.infotainment.vehicle.Vehicle2', { statusCarSpeed2: (v) => { live.speed = M.speedOf(v); live.speedAt = now(); if (live.speed !== null) heard = true; } }],
            ['de.bmw.infrastructure.VehicleInformation', { statusGearboxDrive: (v) => { const g = M.gearOf(v && v.statusActualGearDrive); if (g !== undefined) { live.gear = g; if (g === -1) tick(); } } }],
            ['de.bmw.infotainment.connectivity.telephony.ConnectivityAggregator', { aggregatedCallState: (v) => {
                const n = callState(v);
                if (n === null) { if (!callOdd) { callOdd = true; log.info('call state not read: ' + String(JSON.stringify(v)).slice(0, 80)); } return; }
                if (n !== live.call) { live.call = n; live.callAt = now(); if (n) tick(); }
            } }],
            ['de.bmw.infotainment.KombiIF', { statusShowTimeDate: (v) => UI.T.cluster(v) }],
        ].forEach((w) => {
            const short = w[0].split('.').pop(), h = {};
            Object.keys(w[1]).forEach((f) => { h[f] = safe(short, w[1][f]); });
            // the cluster's clock is only drawn: not re-read while the app is hidden, read once when shown (T707)
            ctx.signals.watch(w[0], '1', h, log, short === 'KombiIF' ? { pollMs: 15000, hiddenPoll: false } : undefined)
                .then((s) => log.info('signal ' + short + (s.error ? ' error: ' + s.error : ' subscribed')))
                .catch((e) => log.warn('signal ' + short + ': ' + (e && e.message || e)));
        });

        /* ---------- the sound ---------- */
        const S = { on: false, runAt: null, why: 'off', play: false, problem: null, since: null, taken: [], waitTo: -Infinity };
        const synth = new Synth({ log: log }), load = new M.Load(), gate = new M.Gate();
        const route = new Route({ signals: ctx.signals, log: log, dir: ctx.dataDir, isPrompt: M.isPrompt, onTaken: safe('speakers taken', () => {
            const t = now();
            S.taken = S.taken.filter((q) => t - q < TAKEN_IN_MS).concat([t]);
            S.waitTo = t + TAKEN_MS;
            if (S.taken.length >= TAKEN_MOST) { set(false, 'the car took the speakers ' + S.taken.length + ' times'); S.problem = 'taken'; }
        }) });
        const listening = () => S.runAt !== null;
        let fedAt = -Infinity;
        function feed(rpm, l, t) { synth.feed(rpm, l, fedAt > 0 ? (t - fedAt) / 1000 : 0.0625); fedAt = t; }
        const bus = Bus.start(ctx, log, ['rpm', 'torque']);
        bus.onChange(safe('bus', (id, x) => {
            heard = true;
            if (id !== 'rpm') return;
            const t = now(), l = load.feed(x, bus.get('torque'), Number(val('fullNm')), t);
            if (S.play && !listening()) feed(x, l, t);
        }));
        function set(on, by) {
            if (on === S.on) return;
            S.on = on; S.problem = null; S.runAt = null;
            if (on) S.taken = [];
            log.info('the sound ' + (on ? 'on' : 'off') + ' (' + by + ')');
            tick();
        }
        function listen() {
            const t = now(), v = speed(t);
            if (listening()) S.runAt = null; else if (v === null || v < 1) { S.runAt = t; S.problem = null; S.taken = []; }
            tick();
        }
        let n = 0;
        /** What should play now, told to the service and to the audio manager. */
        function tick() {
            const t = now();
            let run = listening() ? M.runAt((t - S.runAt) / 1000) : null;
            // the test run waits for the speakers, so that its start is heard
            if (run && synth.state !== 'running') { S.runAt = Math.max(S.runAt, t - 300); run = M.runAt((t - S.runAt) / 1000); }
            const v = speed(t);
            if (listening() && (!run || (v !== null && v >= 1))) { S.runAt = null; run = null; }
            const demo = usingDemo() && !run;
            const q = gate.look({ on: S.on && !demo, listen: !!run, call: inCall(t), gear: live.gear, speed: v, rpm: bus.get('rpm'), prompt: route.prompt() }, t);
            // asked for during a call or in reverse: not played later on its own
            if (run && (q.why === 'call' || q.why === 'reverse' || q.why === 'prompt')) { S.runAt = null; run = null; S.problem = 'quiet'; }
            S.why = q.why; S.play = q.play && t >= S.waitTo;
            const active = S.on || !!run;
            route.watch(active && !demo);
            route.want(S.play);
            synth.tell({ on: S.play && route.state === 'joined', engine: M.indexOf(val('engine')), volume: val('volume'), tone: val('tone'), crackle: val('crackle') });
            if (run) feed(run.rpm, run.load, t);
            else if (S.play && t - fedAt >= AGAIN_MS && bus.get('rpm') !== null) feed(bus.get('rpm'), load.v, t);
            // no sound although it should play: after a while the page says why
            if (!active) { S.since = null; return; }
            if (!S.play || synth.state === 'running') { S.since = null; if (S.play || S.problem !== 'quiet') S.problem = null; return; }
            if (S.since === null) S.since = t;
            if (t - S.since < SLOW_MS) return;
            S.problem = route.state !== 'joined' ? 'speakers' : synth.state === 'off here' ? 'service' : synth.state === 'not taken' ? 'not taken' : synth.state === 'no input' ? 'input' : null;
            if (listening() && S.problem) S.runAt = null;       // the page keeps the reason
        }
        setInterval(safe('sound', () => { if (S.on || listening() || route.id !== null || synth.s || ++n % REST_TICKS === 0) tick(); }), TICK_MS);
        process.on('exit', safe('exit', () => { route.stop(); synth.stop(); }));

        /* ---------- on and off by a held wheel key (lib/wheelkey.js), off until turned on ---------- */
        const KEY_FILE = path.join(ctx.dataDir, 'wheelkey.json');
        let key = WK.CANCEL, keyLink = null, keySaid = null, keyTaken = null, carState = null, shown = false;
        try { key = WK.keyOf(JSON.parse(fs.readFileSync(KEY_FILE, 'utf8')).key); } catch (e) { /* Cancel */ }
        const keyOn = () => !usingDemo() && val('soundKey') === 'on';
        /** The read only link, made once something has to be read. */
        const keyLinkUp = () => {
            if (keyLink) return;
            const { ReadOnlyDiag } = require('./kit/readonly-diag');
            carState = require('./kit/sleep').of(ctx.signals, log);
            keyLink = new ReadOnlyDiag(ctx.signals, log);
            keyLink.init().catch((e) => log.warn('wheel key link: ' + (e && e.message || e)));
        };
        const tellKey = () => {
            const on = keyOn(), use = on ? [{ key: key, from: WK.HOLD_MS, to: WK.LONG_MS }] : [], said = JSON.stringify(use);
            if (on) keyLinkUp();
            if (said !== keySaid && WK.publish('p96_activesound', 'Active Sound', use)) keySaid = said;
            const taken = on ? WK.yields(key, WK.uses(), 'p96_activesound') : null;
            if (taken !== keyTaken) { keyTaken = taken; if (taken) log.info('wheel key: ' + taken + ' answers to it'); }
        };
        setInterval(safe('wheel key table', tellKey), 1000);
        const hold = new WK.Hold({ log: log, signals: ctx.signals, key: () => key, now: now, on: () => keyOn() && !keyTaken, moving: true,
            // a parked car sends its speed only when it changes: an old exact 0 stands while the ignition is on (F554)
            car: () => ({ speed: live.speed === 0 && carState && carState.ignition() ? 0 : speed(now()), cond: carState ? carState.state : null, awake: true }),
            read: () => (keyLink ? keyLink.read(0x40, 0xE4B4, 1600) : Promise.resolve(null)),
            onHold: () => set(!S.on, 'wheel key') });
        const keyPage = new KeyPage({ hold: hold, app: 'p96_activesound', key: () => key, now: now,
            save: (k) => { key = k; try { durable.writeWhole(KEY_FILE, JSON.stringify({ v: 1, key: k })); } catch (e) { log.warn('save: ' + e); } log.info('wheel key: ' + WK.nameOf(k)); tellKey(); },
            other: 'The switch stays on the screen: the round button on Sound.' });
        setInterval(safe('wheel key', () => { if (keyPage.mode && (!shown || st.page !== 'settings')) keyPage.close(); return hold.tick(); }), WK.TICK_MS);

        /* ---------- the screen ---------- */
        const t0 = now();
        const st = { page: 'main', tab: 0, topic: 0, settings: {}, status: 'WAIT', statusColor: 'dim', demo: false, now: 0, phase: 0, level: 0 };
        const go = (i) => { st.page = 'main'; st.tab = (i + P.TABS.length) % P.TABS.length; };
        const act = {
            tab: (i) => go(i),
            help: () => { st.page = 'help'; },
            settings: () => { st.page = 'settings'; },
            back: () => { st.page = 'main'; },
            topic: (i) => { st.topic = i; },
            set: (k, v) => { if (k === 'soundWhich') { keyLinkUp(); keyPage.open(v); return; } settings.set(k, v, 'user'); },
            demoOff: () => settings.set('demo', 'off', 'user'),
            toggle: () => set(!S.on, 'screen'),
            listen: listen,
            engine: (id) => { settings.set('engine', id, 'user'); tick(); },
            step: (k, d) => { settings.set(k, M.clamp(Number(val(k)) + d, 0, 100), 'user'); tick(); },
        };
        // read once, when a report is opened: the names go whole into the log, the first few into the report
        let bmwSaid = null;
        const bmw = () => { if (!bmwSaid) { bmwSaid = Bmw.read(fs); Bmw.said(bmwSaid, 80).forEach((x) => log.info(x)); } return bmwSaid; };
        st.report = Report.forApp(ctx, { details: () => ['Sound: ' + (S.on ? 'on' : 'off') + ', ' + S.why + (S.problem ? ', problem: ' + S.problem : '') + ', engine ' + val('engine') + ', volume ' + val('volume'),
            'Load from: ' + (load.by || 'nothing yet') + ', taken ' + S.taken.length + ' times', synth.line()].concat(route.lines(), Bmw.said(bmw(), 4)) });
        ui.onClick('BTN_PAGE', () => go(st.tab + 1));
        ui.onClick('BTN_PREV', () => go(st.tab - 1));
        ui.onClick('BTN_SETTINGS', () => { st.page = st.page === 'settings' ? 'main' : 'settings'; });
        ui.onVisible((name, on) => { shown = !!on; });
        ctx.onTab((i) => {
            const pick = UI.menuPick(P.TABS, i);
            if (pick === 'help' || pick === 'settings') st.page = pick; else if (pick >= 0) go(pick);
        });

        const keys = Object.keys(P.DEFAULTS);
        let last = 0;
        async function render() {
            shown = true;
            const t = now(), fps = UI.frameFps(val('fps'), t);
            if (t - last < 1000 / fps - 4) return;
            const dt = Math.min(0.2, (t - last) / 1000);
            last = t;
            keys.forEach((k) => { st.settings[k] = val(k); });
            const d = usingDemo(), on = d || heard, run = listening() ? M.runAt((t - S.runAt) / 1000) : null, rpm = bus.get('rpm');
            const v = d ? M.Demo.values(t - t0) : { rpm: rpm, load: rpm === null ? null : load.v, speed: speed(t) };
            if (run) { v.rpm = run.rpm; v.load = run.load; }
            // the drawing turns about thirty times slower than the engine, so that every cylinder is seen to fire
            st.phase = (st.phase + dt * (M.isNum(v.rpm) ? v.rpm : 0) / 120 / 32) % 1;
            st.demo = d; st.status = on ? 'LIVE' : 'WAIT'; st.statusColor = on ? 'ok' : 'dim'; st.now = t; st.date = Date.now();
            st.on = S.on; st.listen = listening(); st.why = S.why; st.problem = S.problem;
            st.plays = synth.state === 'running'; st.level += ((st.plays ? Math.min(1, synth.level / 70) : 0) - st.level) * Math.min(1, dt * 10);
            st.keyName = WK.nameOf(key); st.keyList = hold.supported; st.keyTaken = keyTaken; st.keyPage = keyPage;
            // draw only what changed (D36)
            const sig = UI.frameSig([st.page, st.tab, st.topic, st.settings, st.status, st.demo, st.on, st.listen, st.why, st.problem, st.plays, Math.round(st.level * 40), Math.round(st.phase * 400), v.rpm, v.speed, st.keyName, st.keyList, st.keyTaken, keyPage.sig()]);
            if (!UI.frameDue(sig, t)) return;
            const cv = UI.zoom(ctx.canvas(UI.RW, UI.RH));
            // where the kit runs the screen, it draws the tabs and routes their taps to ctx.onTab (F10)
            if (cv.chrome) cv.chrome.tabs = UI.menu(P.TABS, st.tab, st.page);
            P.draw(cv, v, st, (t - t0) / 1000, act);
            UI.frameDrawn(cv, sig, t);
            await ui.image('MAIN_GFX', cv);
        }
        ctx.loop('MAIN', 60, render);   // the most; render() paces itself (UI.frameFps)
        log.info('Active Sound started, off');
    },
});
