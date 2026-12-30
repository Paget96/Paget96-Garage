// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Lights: the car's wiring. The ambient light (lights.js, over the body controller's LIN buses), the light sequences
 * and the high beam flashes (lamps.js and strobe.js, the body controller's own light functions) come from
 * idrive7-apps' Ambient config (MIT; the sequences from Paget96's Exterior Lights, PR #254).
 *
 * The gate (allowed): nothing is sent until Settings, Light control is Armed. Sequences and flashes also need the
 * car to stand still (kit parked.js: the speed, a car that never sent one does not count as standing). The car
 * locked and left: nothing at all. Before anything is armed no request goes to the car, not even a read.
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const path = require('path');
const Sleep = require('./kit/sleep');
const mgu = require('./kit/mgu');
const UI = require('./garage_ui');
const Report = require('./garage_report');
const P = require('./pages');
const { replyTo } = require('./kit/diag');
const C3 = (function () { try { return require('./garage_car3d'); } catch (e) { return require('../../lib/car3d'); } })();
const PR = require('./presets');
const PF = require('./profiles');
// (named CARV: start() has its own CV, the coding read, which hid this one from the flow show)
const CARV = require('./carview');
const CH = require('./charge');
const { Search } = require('./search');
const CO = require('./comfort');
const DR = require('./door');
const STILL = require('./still');
const { turns, allInTurn } = require('./turns');
// every link to the car in this app in one turn, the library's paint read too (F192)
try { allInTurn(require('./kit/diag').Diag); } catch (e) { /* no kit here (previews): nothing is sent */ }
const AMB = (function () { try { return require('./garage_ambient'); } catch (e) { return require('../../lib/ambient'); } })();
const DM = (function () { try { return require('./garage_drivemode'); } catch (e) { return require('../../lib/drivemode'); } })();
const TS = (function () { try { return require('./garage_turnside'); } catch (e) { return require('../../lib/turnside'); } })();
const E = (function () { try { return require('./garage_engine'); } catch (e) { return require('../../lib/engine'); } })();
const GD = (function () { try { return require('./garage_guard'); } catch (e) { return require('../../lib/guard'); } })();
const PIN = (function () { try { return require('./garage_pin'); } catch (e) { return require('../../lib/pin'); } })();
const { Silent } = require('./silent');
const SL = require('./slots');
const RF = require('./roof');
const MC = require('./menu');
const LK = require('./looks');
const PWR = require('./power');
const DV = require('./driving');
const NK = require('./nightkey');
const { KeyPage } = (function () { try { return require('./garage_keypage'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require('../../lib/keypage'); } })();
const SCN = require('./scenes');
const CM = require('./carmap');


mgu.run({
    async start(ctx) {
        const { ui, settings, log } = ctx;
        // a timer or callback that throws is logged (with its place, then at most a line a minute) and keeps running:
        // uncaught, the kit ends the app, and on the head unit a crash wipes the app's data (F229, F286, T655)
        const guard = new GD.Guard(log, { tag: 'lights' });
        const safe = (name, fn) => guard.wrap(name, fn);
        UI.attach(ctx);
        const val = (k) => { const v = settings.get(k); return v !== undefined && v !== null ? v : P.DEFAULTS[k]; };
        const now = () => Date.now();
        // an identifier a unit says it does not have is not asked again for 30 min (F277)
        const noSuch = new CM.NoSuch(now);
        const t0 = now();
        const usingDemo = () => val('demo') === 'on';
        // no arming (owner 2026-12-02 01:52): everything goes to the car at once, only the demo stays on the drawing
        const armed = () => !usingDemo();
        // the effects while driving that need the lights found with no colour of ours on (Dimmer at night needs one)
        const driveWants = () => val('turnGlow') === 'on' || val('shiftFlash') === 'on';

        /* ---------- the car: speed, locked and left ---------- */
        let left = false, ignition = null, shown = false, vstate = null;      // ignition: null until the car says it
        const still = STILL.gate(now, STILL.steady);       // the speed, with its age: an old 0 is no standing still (F342)
        ctx.signals.watch('de.bmw.infotainment.vehicle.Vehicle2', '1', {
            statusCarSpeed2: (v) => still.take(v),
        }, log, { pollMs: 2000 }).catch(() => {});
        ctx.signals.watch('de.bmw.infrastructure.VehicleCondition', '1', {
            VehicleCondition: (v) => { const n = Sleep.stateOf(v); if (n !== null) { left = n <= 3; ignition = n >= 7; vstate = n; } },
            vehicleConditionNoCrc: (v) => { const n = Sleep.stateOf(v); if (n !== null) { left = n <= 3; ignition = n >= 7; vstate = n; } },
        }, log).catch(() => {});
        const moving = () => still.moving();
        // the car's own Ambient light menu: which colour slot it is on (read only, shown on the Ambient page)
        let carAmbient = null, iuk = null, bmw = settings.get('bmwOnly') === true;
        /*
         * BMW colours only (slots.js, T547): Lights writes no colour of its own and moves the car's own menu to another of
         * its numbered colours, the car's place before the first write kept to go back to. Only with the car standing by
         * (not the demo, not locked and left).
         */
        const slots = new SL.Slots({ log, before: settings.get('bmwSlotBefore'),
            may: () => { const no = allowed('ambient'); return no === 'simulated' ? 'only in the car, not in the demo' : no; },
            keep: (n) => { try { settings.set('bmwSlotBefore', n, 'app'); } catch (e) { /* not saved */ } },
            set: (s) => (iuk && iuk.proxy ? ctx.signals.set(iuk.proxy, 'ambientLightInteriorColour', s, 4000) : Promise.reject(new Error('the car\'s ambient light does not answer'))) });
        // what each place of that menu shows, on the dash and on the floor (menu.js), learned from the reads below
        const menu = new MC.Menu({ saved: settings.get('menuColours'), keep: (o) => { try { settings.set('menuColours', o, 'app'); } catch (e) { /* not saved */ } } });
        let menuOff = false, carRaw = null, frontSaid = 'not read yet', hungNow = false;
        const menuNow = () => (slots.slot && !menuOff ? menu.of(slots.slot, String(driveMode.now() || '')) : null);
        // the ambient light in the roof follows the cabin's colour through that same menu (roof.js); off by default
        const roof = new RF.Roof({ slots, log, saved: settings.get('roof'), hueOf: AMB.hueOf, white: AMB.WHITE, front: (n) => { const c = menu.of(n, ''); return c && c.both ? c.front : null; },
            keep: (o) => { try { settings.set('roof', o, 'app'); } catch (e) { /* not saved */ } } });
        const renewSoon = () => { if (lights && (V.ours || V.night) && !V.roofLearn) lights.renew(); };
        // the car's own light for the turn signal draws on the same LEDs and leaves them in its colour: ours go on again once
        // the signal is over, not at the next renewal
        const turn = new DV.Turn(), dayNight = new DV.DayNight(), shift = new DV.Shift();      // the cabin while driving, below
        const turnOver = new TS.TurnOver(safe('turn signal renew', renewSoon));
        ctx.signals.watch('de.bmw.body.Light', '1', {
            StatusFunctionsIndicators: (v) => { turnOver.feed(v); turn.feed(v, now()); }, StatusFunctionsIndicators2: (v) => { turnOver.feed(v); turn.feed(v, now()); },
        }, log).catch(() => {});
        ctx.signals.watch('de.bmw.infotainment.misc.ComfortFunctionIuK', '1', {
            // the car sends an object ({ statusHueInteriorLight, ... }); its raw JSON once showed on the page (owner photo,
            // 2026-12-01 15:42). Shown: the hue as the car sends it, 4095 and up meaning none; never raw JSON
            // most cars send only a place in the car's own colour menu
            statusAmbientLightInteriorColour: (v) => {
                carRaw = v; menuOff = AMB.statusOf(v).place === '';
                carAmbient = CM.ambientText(AMB.statusOf(v).hue, v);
                const was = slots.slot;
                slots.heard(v);
                // our own move of the menu: the car may draw its colour over the others, ours go on again, and once more
                // after its fade
                if (slots.slot !== was && roof.heard(slots.slot)) { setTimeout(safe('roof renew', renewSoon), 300); setTimeout(safe('roof renew', renewSoon), 2300); }
            },
        }, log).then((r) => { iuk = r; }, () => {});

        /* ---------- the body controller, only once armed ---------- */
        let tellColour = () => {}, asked = false, diag = null, lights = null, lamps = null, linking = null, search = null, comfort = false, linkWhy = null, finding = null;
        // which way to the lamps this car has; asked again at a Play when the first search (the head unit just on) found none
        const findLamps = () => {
            if (!finding) {
                finding = lamps.find().then(() => lamps.findFog()).catch((e) => log.warn('lamps: ' + e)).then(() => {
                    finding = null;
                    // the fog strobe shows in Flash only once the car is known to be a G05 or G06
                    if (V.group === 'Flash' && V.playAt == null) presets = listOf('Flash');
                });
            }
            return finding;
        };
        const allowed = (what) => {
            if (!armed()) return 'simulated';
            if (left) return 'the car is locked and left';
            if (what !== 'ambient' && moving() !== false) return moving() ? 'the car is moving' : still.why();
            // a BCP_SP21's high beam strobe: a fresh valid 0 before every flash (still.js stopped())
            if (what === 'parked' && !still.stopped()) return 'the car is not known to stand still';
            // the front fogs one side at a time answered only with the ignition on and the engine off (state 7, PRUEFEN_ANALYSE_DIAGNOSE)
            if (what === 'fogs' && vstate !== 7) return vstate >= 8 ? 'the engine is running (it works only with the engine off)' : 'the ignition is off (switch it on without starting the engine)';
            return null;
        };
        async function link() {
            if (lamps || linking || !armed()) return linking;
            linking = (async () => {
                try {
                    const { Diag } = require('./kit/diag');
                    const { Lights } = require('./lights');
                    const { Lamps } = require('./lamps');
                    const d = await new Diag(ctx.signals, log).init();
                    // init() never throws: without its link everything after it failed for good, and said nothing
                    if (!d.p) throw new Error(d.error || 'no diagnostic link');
                    diag = turns(d); linkWhy = null;
                    lights = new Lights({ diag, log, known: settings.get('lightsKnown'), bdc: settings.get('lightsBdc') });
                    footwells();
                    lights.on('found', safe('lights found', () => { if (!lights.blind && settings.get('frontHung') && asked) settings.set('frontHung', false, 'app'); asked = false; if (UI.look.ambient && !V.ours && !V.night && !comfort) UI.look.ambient.read(lights.lights, now() - 30000); try { settings.set('lightsKnown', lights.lights, 'app'); if (settings.get('lightsBdc') !== lights.bdc) settings.set('lightsBdc', lights.bdc, 'app'); } catch (e) { /* not saved */ } }));
                    lamps = new Lamps({ diag, log, allowed: (w) => (V.run ? allowed(w === 'fogs' || w === 'parked' ? w : 'lamps') : 'you stopped it'), hold: (on) => lights.hold('strobe', on), units: () => val('units') });
                    if (comfort) lights.hold('comfort', true);
                    // looked for only with someone in the car; a car that never says so: only while the app is on screen
                    const guard = Sleep.of(ctx.signals, log);
                    search = new Search({ lights, log, hangs: settings.get('lightsHangs'), may: () => armed() && !left && !comfort && !(lamps && lamps.running) && !(CV.read && CV.read.state.running) && (shown || guard.state !== null),
                        keep: (n) => { try { settings.set('lightsHangs', n, 'app'); } catch (e) { /* not saved */ } } });
                    // the colour chosen last is put on again (kept until The car's own colour or Stop all)
                    lights.hold('left', left);
                    if (V.ours) applyAmbient();
                    if (V.night) lights.dark(true);
                    lamps.on('beat', safe('beat', (b) => { if (V.playAt != null && V.run) V.playAt = now() - ((b + V.run.from) % PF.BEATS) * V.run.ms; }));
                    findLamps();
                    search.tick();
                } catch (e) { linkWhy = String((e && e.message) || e).slice(0, 80); log.warn('body controller: ' + e); diag = null; lights = null; lamps = null; search = null; }
                linking = null;
            })();
            return linking;
        }

        setInterval(safe('search', () => { if (search) search.tick(); }), 1000);
        setInterval(safe('link', () => { if (!lamps && armed() && (shown || (!left && (V.ours || V.night || V.modes.on || driveWants() || holdWants())))) return link(); }), 10000);      // a link that did not open: tried again, with a colour to put on also off the screen (the head unit just on)
        // another tool colouring the same lights (comfort.js): ours writes nothing meanwhile, and says so on the page
        let comfortNear = false;          // the Comfort tool runs, its own colours off (the page says so when ours fail)
        const lookComfort = () => {
            comfortNear = CO.running(require('fs'));
            const on = CO.colouring(require('fs'));
            if (on === comfort) return;
            comfort = on;
            log.info('lights: the Comfort tool ' + (on ? 'colours the cabin, Lights stands aside' : 'is off, Lights writes again'));
            if (!lights) return;
            // what our lights show is no longer what we wrote last: every one is written again
            if (!on) putBack();
            lights.hold('comfort', on);
        };
        lookComfort();
        /*
         * What is chosen now put on again after a pause, not what the lights were given before it: a drive mode (or a
         * colour) that came while the car was locked and left is kept but not sent, so on the owner's G20 a drive in
         * Sport left the front red at the next start in Comfort until Stop all (2026-12-16). show() with nothing known
         * as written gives every bus back first, as Stop all does.
         */
        const putBack = () => {
            lights._last.clear();
            applyAmbient();
            lights.redraw();
        };
        // locked and left: no colour is written; someone back in the car: the colours chosen go on again
        let wasLeft = false;
        setInterval(safe('left', () => {
            if (left && V.night) { if (lights) lights.hold('left', true); night(false, 'the car is locked and left'); }
            if (!lights || left === wasLeft) return;
            wasLeft = left;
            if (!left) { putBack(); roof.again(); }
            lights.hold('left', left);
        }), 1000);
        setInterval(safe('comfort', lookComfort), 10000);
        // the colour Lights puts on the front of the cabin, for every Garage app (lib/ambient.js); the car's own: null
        tellColour = () => {
            const r = V.regionColours, front = r.dash || r.frontDoors, on = V.ours && !V.roofLearn && lights && !left && !comfort && armed();
            // only what the car took: a colour chosen whose writes were refused is not what the dash shows (owner 2026-12-09 04:00)
            const c = !on || !lights.lit() ? null : front ? front.rgb : V.sceneSent && !V.scene.own ? V.scene.upper.rgb : null;
            /*
             * None of ours on: the colour of the car's own menu, as read (menu.js). With BMW colours only the apps stayed red
             * through all twelve (owner 2026-12-23): they knew a place's colour only from a read that had to come first, and
             * a read left out or one without an answer said nothing. There a place not read yet counts as seen on a G20.
             */
            const idle = !V.ours && !V.night && !V.roofLearn && !left && !comfort && armed(), m = idle ? menuNow() : null;
            if (UI.look.ambient) UI.look.ambient.ours(c || (m && (m.sure || bmw) ? m.front : null));
        };
        // the car's own colour for the drawn car: { front, floor } as its menu's place was read, else the colour the car itself
        // says (a hue), as every app takes it; null: not known
        const carShows = () => {
            const m = menuNow();
            if (m && (m.sure || bmw)) return m;
            const h = UI.look.ambient && UI.look.ambient.hue ? UI.look.ambient.hue() : null;
            if (h === null || h === undefined) return null;
            const x = h / 4095 * 6, c = h === AMB.WHITE ? [255, 244, 230] : [Math.abs(x - 3) - 1, 2 - Math.abs(x - 2), 2 - Math.abs(x - 4)].map((q) => Math.round(255 * Math.max(0, Math.min(1, q))));
            return { front: c, floor: c, sure: false, both: true };
        };
        setInterval(safe('colour for the apps', () => tellColour()), 500);      // (ours() writes only a change, and again every 8 s)

        // the roof: the cabin's colour as chosen (the dash's own when it has one); a Rainbow leaves it where it is
        const roofColour = () => {
            if (!V.ours || !armed()) return null;
            const r = V.regionColours.dash || V.regionColours.frontDoors;
            return r ? r.rgb : V.sceneSent && !V.scene.own ? V.scene.upper.rgb : null;
        };
        setInterval(safe('roof', () => {
            const rgb = roofColour(), runs = !!rgb && V.scene.kind === 'rainbow' && !V.scene.own;
            roof.tick(rgb, !bmw && !comfort && !runs && !allowed('ambient'));
        }), 500);
        /*
         * Learn the colours (roof.js learn): our colours off, the menu stepped 1 to 12 and the front light read at each.
         * Parked only: the whole cabin changes colour for about a minute.
         */
        const roofCar = {
            ok: () => {
                const no = allowed('lamps');
                if (no) return no === 'simulated' ? 'only in the car, not in the demo' : no;
                if (ignition === false) return 'the ignition is off';
                if (bmw) return 'BMW colours only is on';
                if (comfort) return 'the Comfort tool colours the cabin';
                if (!lights || !lights.lights.length) return 'the car\'s lights are not found yet';
                if (lights.blind || frontHung()) return 'the lights of this car do not answer a read: tap the numbers by eye';
                if (openDoors.length) return 'a door is open';
                if (V.run || V.playAt != null) return 'a show is running';
                if (CV.read && CV.read.state.running) return 'the coding is being read';
                return null;
            },
            begin: async () => {
                night(false, 'the roof\'s colours are being learned');
                V.roofLearn = true;
                Object.keys(V.regionColours).forEach((k) => lights.overlay('reg|' + k, null));
                lights.carColour();
                for (let i = 0; i < 20 && frontBusy; i++) await new Promise((res) => setTimeout(res, 250));
            },
            read: () => {
                const n = slots.slot, mode = String(driveMode.now() || '');
                return lights.readFront(MC.FLOOR.concat(AMB.FRONT)).then((r) => { if (r && r.lights && slots.slot === n) menu.saw(n, mode, AMB.frontOf(r.lights), MC.floorOf(r.lights)); return r; });
            },
            // (a car that lists no light on the floor: its dash)
            colourOf: (l) => MC.floorOf(l) || AMB.frontOf(l),
            hung: () => { if (!left && ignition !== false) { hungNow = true; settings.set('frontHung', true, 'app'); } },
            end: async () => {
                V.roofLearn = false;
                if (slots.before !== null && !(roof.on && roofColour())) roof.release();
                if (lights && V.ours) putBack(); else frontSoon(2500);
            },
        };

        /*
         * The front light's own colour (owner 2026-12-09 04:23: "on mora uvek da cita"), for a car that names only a place in
         * its menu: one read of one bus when the drive mode or the place changed, the lights went back to the car, the app
         * came on screen, and every 30 s while Ambient shows. Never while a colour of ours is on (that one is known), and
         * not again in a car whose body controller did not answer (frontHung, until Look again finds the lights), but once
         * after each start: one answer that never came had left it off for good.
         */
        let frontDue = null, frontBusy = false, frontAt = 0, where = null, doorAt = -Infinity;
        const frontSoon = (ms) => { frontDue = now() + ms; };
        const frontHung = () => !!settings.get('frontHung') && (hungNow || !lights || lights.blind);
        setInterval(safe('front light', () => {
            const t = now(), A = UI.look.ambient;
            // (as lib/ambient.js heard it, so what is read is kept for the mode it belongs to; the car fades over a second)
            if (A && A.where() !== where) { where = A.where(); frontDue = t + 1500; }
            if (openDoors.length) doorAt = t;
            if (frontDue === null && shown && st.page === 'main' && st.tab === 0 && Math.abs(t - frontAt) > 30000) frontDue = t;
            if (frontDue === null || t < frontDue || frontBusy || V.roofLearn || !lights || !lights.lights.length || !A) return;
            if (V.ours || V.night || menuOff || !(A.wants() || slots.slot) || frontHung()) { frontDue = null; frontAt = t; return; }
            if (!armed() || left || ignition === false || comfort || lights.held || (search && (search.busy || search.due !== null)) || (CV.read && CV.read.state.running)) return;
            frontDue = null; frontBusy = true; frontAt = t;
            const n = slots.slot, mode = String(driveMode.now() || ''), quiet = t - doorAt > 20000;
            lights.readFront(AMB.FRONT).then((r) => {
                // (locked or switched off meanwhile: no answer says nothing about this car)
                if (r && r.hung) { if (!left && ignition !== false) { hungNow = true; frontSaid = 'no answer'; settings.set('frontHung', true, 'app'); log.warn('lights: the read of the front light got no answer, not read again'); } return; }
                frontSaid = r && r.lights ? 'answered' : 'refused or busy';
                if (!r || !r.lights || V.ours || V.night || V.roofLearn) return;
                if (settings.get('frontHung')) settings.set('frontHung', false, 'app');
                // (moved on meanwhile: read again for the new place. An open door makes the floor white, the car's entry light)
                if (slots.slot === n && String(driveMode.now() || '') === mode && n) {
                    const floor = quiet && !openDoors.length ? MC.floorOf(r.lights) : null;
                    if (floor) roof.saw(n, floor);
                    // (told to the apps that run without Lights too: lib/ambient.js takes a read only with none of ours said)
                    if (menu.saw(n, mode, AMB.frontOf(r.lights), floor)) { A.ours(null); A.read(r.lights, t); tellColour(); }
                } else if (!n) A.read(r.lights, t);
            }).catch((e) => log.warn('front light: ' + e)).then(() => { frontBusy = false; });
        }), 250);

        /* ---------- what is on screen ---------- */
        const st = { page: 'main', tab: 0, topic: 0, settings: {}, status: 'WAIT', statusColor: 'dim', demo: false, now: t0 };
        // the drive mode signals' raw values, each logged once when it changes (F417, T601)
        const dmRaw = { FES: null, 'M Drive': null, last: null, bdc: null };
        // a raw value short enough for a report line: no quotes or braces, the fields the car left not filled dropped and
        // the words every field shares ("controlDisplayEngineMode" is EngineMode)
        const dmShort = (json) => {
            if (json === undefined || json === null || json === '') return 'nothing';
            return String(json).replace(/"[^"]*":"?SIGNAL_UNBEFUELLT"?,?/g, '').replace(/\b(controlDisplay|actualValue|status)(?=[A-Z])/g, '')
                .replace(/["{}]/g, '').replace(/,+$/, '').replace(/,/g, ', ') || 'not filled';
        };
        const dmRawSeen = (name, v) => {
            let s;
            try { s = (v && typeof v === 'object') ? JSON.stringify(v) : String(v); } catch (e) { s = String(v); }
            if (s === dmRaw[name]) return;
            const was = dmRaw[name];
            dmRaw[name] = s;
            dmRaw.last = name + ' at ' + new Date().toISOString().slice(11, 19) + (was == null ? ', first value' : ', before: ' + dmShort(was));
            log.info('lights: drive mode signal ' + name + ': ' + (s.length > 250 ? dmShort(s).slice(0, 250) : s));
            dmBdcSoon();
        };
        /*
         * What an M car says of its M setups (F536), for the log and Send a report alone: nothing goes by it yet. Apart from
         * dmRaw: a hybrid's value may move all the time, so it is no "Last change", asks no read of the body module, and
         * is in the log at most M_LOGS times.
         */
        const M_LOGS = 30, mRaw = {}, mLogs = {};
        const mSeen = (name) => (v) => {
            if (v === undefined || v === null) return;
            let s;
            try { s = typeof v === 'object' ? JSON.stringify(v) : String(v); } catch (e) { s = String(v); }
            if (s === mRaw[name]) return;
            mRaw[name] = s; mLogs[name] = (mLogs[name] || 0) + 1;
            if (name === 'M setup') mOn = CM.mSetup(v);
            if (mLogs[name] <= M_LOGS) log.info('lights: ' + name + ': ' + (s.length > 250 ? dmShort(s).slice(0, 250) : s) + (mLogs[name] === M_LOGS ? ' (changes often, no longer logged)' : ''));
        };
        let mOn = null;
        // (a report line each once the car sent one; the setup among the first lines, which a long report keeps)
        const mLine = (n) => (mRaw[n] === undefined ? [] : [n + ': ' + (n === 'M setup' && mOn ? mOn + ', ' : '') + dmShort(mRaw[n])]);
        /*
         * T450 (I397): the body module's own drive mode, 22 E468, one byte numbered as FES numbers it (1 Sport, 4 Comfort,
         * 7 ECO PRO). Read only, once 4 s after either signal changed, into the log and Send a report: whether an XM's body
         * module sees Sport while FES stays at Comfort (F417). Nothing goes by it yet.
         */
        let dmBdcT = null;
        const dmBdcSoon = () => {
            if (dmBdcT) clearTimeout(dmBdcT);
            dmBdcT = setTimeout(safe('drive mode read', () => { dmBdcT = null; readDmBdc().catch(() => {}); }), 4000);
        };
        async function readDmBdc() {
            if (usingDemo() || left || ignition === false || readBusy || (lamps && lamps.running) || (CV.read && CV.read.state.running)) return;
            readBusy = true;
            try {
                let d = null;
                try { d = await reader(); } catch (e) { return; }
                const addr = lights && lights.bdc ? lights.bdc : 0x40, ask = [0xE4, 0x68];
                if (noSuch.skip(addr, 0xE468)) return;
                let r = null;
                try { r = await d.physical(addr, 0x22, ask, 1500, replyTo(0x22, ask)); } catch (e) { r = null; }
                noSuch.heard(addr, 0xE468, r);
                const v = r && r[0] === 0x62 && r.length > 3 ? r[3] : null;
                const s = v === null ? (r && r[0] === 0x7f ? 'refused' : 'no answer') + ' at ' + addr.toString(16).toUpperCase()
                    : v + ' (' + (DM.modeClass(v) || 'other') + ')';
                if (s !== dmRaw.bdc) log.info('lights: drive mode in the body module (22 E468): ' + s);
                dmRaw.bdc = s;
            } finally { readBusy = false; }
        }
        /*
         * Send a report carries how Lights reaches this car's lights (a 2023 XM on iDrive 8, 2026-12-11: one light, the
         * cabin stayed blue whatever was picked, a show lit nothing): the search's lines, whether the colours go blind
         * (writes taken, nothing read back), the drive mode as the car sends it and BMW colours' place. Nothing else.
         */
        st.report = Report.forApp(ctx, { details: () => {
            // (an XM on iDrive 8 stayed in Comfort put in Sport, F417: what each of the two signals sends comes first, short
            // and a line each, so none is cut: its three reports of 2026-12-16 came without them)
            const L = ['FES: ' + dmShort(dmRaw.FES), 'M Drive: ' + dmShort(dmRaw['M Drive'])].concat(mLine('M setup'), 'Last change: ' + (dmRaw.last || 'none'), 'Body module E468: ' + (dmRaw.bdc || 'not read'));
            if (noSuch.list().length) L.push('Not asked for 30 min (not supported): ' + noSuch.list().join(', '));
            const hx = (n) => (typeof n === 'number' ? n.toString(16).toUpperCase() : '-');
            L.push('Lights: ' + (lights ? lights.state + ', ' + lights.lights.length + (lights.blind ? ' (blind: writes taken, nothing read back)' : '') + ', body module at ' + hx(lights.bdc) + (lights.kind ? ' ' + lights.kind : '') : 'not linked yet' + (linkWhy ? ' (' + linkWhy + ')' : '')));
            if (lights && lights.error) L.push('Last error: ' + lights.error);
            L.push('Drive mode: ' + (driveMode.now() == null ? 'not sent' : String(driveMode.now())) + ', BMW colours ' + (bmw ? 'on' : 'off') + ', the car on colour ' + (slots.slot || '-'));
            const none = ['M setup', 'M configuration', 'M Hybrid'].filter((n) => mRaw[n] === undefined);
            L.push.apply(L, mLine('M configuration').concat(mLine('M Hybrid'), none.length ? none.join(', ') + ': not sent' : []));
            L.push(roof.line());
            // what the car on the page is drawn from (it stood in a colour of its own on the owner's G20, 2026-12-23)
            L.push('Drawn cabin: ' + (V.scene ? (V.scene.own ? 'the car\'s own colour' : V.scene.kind + ' ' + ((V.scene.upper && V.scene.upper.rgb) || []).join(' ')) : 'no colour') + ', ours ' + (V.ours ? 'on' : 'off') + ', regions ' + (Object.keys(V.regionColours || {}).join(' ') || 'none') + ', colours per mode ' + (V.modes && V.modes.on ? 'on' : 'off'));
            { const pace = CV.read && CODING.paceLine(CV.read.state); if (pace) L.push(pace); }
            // why the apps have the colour they have (the owner's G20 stayed red through the twelve, 2026-12-23)
            L.push('Ambient menu: ' + dmShort(carRaw ? JSON.stringify(carRaw) : null).slice(0, 200));
            { const m = menuNow(); L.push('App colour: ' + (val('followAmbient') === false ? 'does not follow the ambient light' : 'follows the ambient light') + ', the front light ' + (frontHung() ? 'does not answer' : frontSaid) + (m ? ', this colour of the menu ' + (m.sure ? 'read as ' : 'not read, taken as ') + m.front.join(' ') + (m.both ? ', floor ' + m.floor.join(' ') : '') : '')); }
            if (driveWants() || val('nightDim') === 'on') L.push('Driving: signal ' + (val('turnGlow') === 'on' ? turn.side(now()) || 'none' : 'off') + ', day or night ' + (dayNight.now(now()) || 'not sent') + ', shift flash ' + (val('shiftFlash') === 'on' ? 'at ' + pointNow() + ' rpm' : 'off'));
            if (lamps) L.push('Outside lamps: ' + (lamps.kind || lamps.unverified || '-') + (lamps.fnAt ? ' at ' + hx(lamps.fnAt) : '')
                + (lamps.note ? ', ' + lamps.note : ''));
            if (lights) lights.trace.forEach((x) => L.push(x));
            return L;
        } });
        // the light shows: the ready made ones and the user's own (profiles.js), shown a group at a time
        const PFILE = path.join(ctx.dataDir, 'profiles.json'), store = PF.load(PFILE);
        // a body controller that flashes the high beam only (a BCP_SP21, strobe.js): Flash alone is shown, without left and
        // right; the other groups and the user's own shows would all be refused
        const flashOnly = () => armed() && !!(lamps && lamps.only);
        const listOf = (g) => PF.inGroup(g, store).filter((p) => (p.pattern !== 'fogSides' || (lamps && lamps.fogSides === true)) && !(p.pattern === 'alternate' && flashOnly()));
        let presets = listOf('Party');
        const V = { view: { yaw: 0, pitch: 30, roll: 0 }, region: 'all', customOpen: false, custom: settings.get('customColour') || null, regionColours: {}, strips: [], paused: null, outsideWant: settings.get('outsideWant') || {}, live: { on: true, rows: [], note: null }, preset: 0, scene: { kind: 'solid', upper: { rgb: P.COLOURS[4][1], bright: 70 }, lower: { rgb: P.COLOURS[4][1], bright: 70 }, speed: 2 },
            flash: { pattern: 'both', rate: 'normal' }, playAt: null };

        // the colours chosen stay on when the app is left and come back at the next start
        const kept = settings.get('ambientKept');
        if (kept && kept.scene && kept.scene.upper && kept.scene.lower && !bmw) { V.scene = kept.scene; V.regionColours = kept.regions || {}; V.ours = true; }
        const keepAmbient = () => {
            const on = !V.scene.own && V.sceneSent || Object.keys(V.regionColours).length;
            try { settings.set('ambientKept', on ? { scene: V.scene, sent: !!V.sceneSent, regions: V.regionColours } : null, 'app'); } catch (e) { /* not saved */ }
        };
        V.sceneSent = !!(kept && kept.sent);
        const applyAmbient = () => {
            if (V.roofLearn) return;
            if (V.sceneSent && !V.scene.own) lights.show(V.scene);
            Object.keys(V.regionColours).forEach(overRegion);
        };
        const overRegion = (key) => {
            const c = V.regionColours[key];
            // (a single strip with its own colour keeps it when its region takes a colour after it: the overlay set last wins)
            const single = /^loc\|/.test(key);
            lights.overlay('reg|' + key, c ? (l) => P.inRegion(l, key) && (single || !V.regionColours['loc|' + l.loc]) : null, () => ({ rgb: c.rgb, bright: c.bright }), true);
        };
        // from ({ rgb, bright }, a change of drive mode with Fade into the new colour on): 1.5 s from it into the scene, then the scene
        const sendScene = (from) => { if (bmw) return; V.sceneSent = V.ours = !V.scene.own; keepAmbient(); if (armed()) link().then(() => { if (lights && !V.roofLearn && !allowed('ambient')) { if (V.scene.own) lights.carColour(); else lights.show(from ? Object.assign({}, V.scene, { kind: 'cross', from: from, then: V.scene }) : V.scene); } }); };
        /*
         * A colour for each drive mode (owner 2026-12-09 03:16: red in Sport, blue in Comfort), off by default: a change of
         * mode puts that mode's colour on the whole cabin, through the same scene as a colour tapped. A region's own colour
         * goes then, and so does Rainbow: with either on, a change of mode was not seen (owner 2026-12-09 04:00). The gate
         * is the same: nothing once the car is locked and left.
         */
        V.modes = Object.assign({}, P.MODE_COLOURS, settings.get('modeColours') || {});
        const driveMode = new DM.DriveMode(), modeNow = () => DM.modeFine(driveMode.now());
        const keepModes = () => { try { settings.set('modeColours', V.modes, 'app'); } catch (e) { /* not saved */ } };
        let modeOn = null, modePend = null;
        /*
         * A new drive mode counts once it holds MODE_HOLD_MS, as in lib/ambient.js (owner 2026-12-10 01:34: in Comfort with no
         * change every app went red for about 7 s and back). A value of a moment (M Drive's engine setting or the usual mode
         * flicking while the car starts something) turned the cabin and every app to that mode's colour and back. The
         * first mode after the start, and a colour picked by hand (force), go at once.
         */
        const MODE_HOLD_MS = 3000;
        // what the last change of mode did, on the By drive mode card (owner 2026-12-11 23:05: the colours did not follow
        // the mode for a while after the start, and nothing on the screen said why)
        const said = (m, what) => { V.modeLast = { m: m, at: now(), what: what }; };
        /** The cabin's scene and its regions as a saved look has them (not the look's drive mode colours). */
        const wear = (lk) => {
            const regions = Object.keys(lk.regions), was = Object.keys(V.regionColours);
            V.ours = true;
            V.regionColours = JSON.parse(JSON.stringify(lk.regions));
            V.scene = JSON.parse(JSON.stringify(lk.scene));
            if (lights) was.filter((k) => regions.indexOf(k) < 0).forEach((k) => lights.overlay('reg|' + k, null));
            sendScene();
            regions.forEach(sendRegion);
        };
        // a mode that wears a look (I393): what the cabin was before it, { scene (the look's), kind, bright }, so the next
        // mode's plain colour does not keep that look's effect; gone once anything was picked by hand (another scene then)
        let worn = null;
        const modeColour = (force, held) => {
            const m = modeNow();
            if (!force && !held && m && modeOn && m !== modeOn) {
                if (modePend && modePend.m === m) return;
                if (modePend) clearTimeout(modePend.t);
                log.info('lights: drive mode ' + m + ' seen, waiting ' + MODE_HOLD_MS / 1000 + ' s for it to hold');
                said(m, 'waiting ' + MODE_HOLD_MS / 1000 + ' s for it to hold');
                modePend = { m: m, t: setTimeout(safe('drive mode hold', () => { modePend = null; if (modeNow() === m) modeColour(false, true); }), MODE_HOLD_MS) };
                return;
            }
            if (modePend && m === modeOn) { clearTimeout(modePend.t); log.info('lights: drive mode ' + modePend.m + ' did not hold'); modePend = null; }
            const was = modeOn;
            if (m && m !== was) roof.again();
            if (m) modeOn = m;
            // Sport Plus and Sport Individual get a row of their own on the card once the car has been in them
            if ((m === 'plus' || m === 'individual') && !(V.modes.seen && V.modes.seen[m])) { V.modes.seen = Object.assign({}, V.modes.seen, { [m]: true }); keepModes(); }
            if (m && (m !== was || force)) {
                if (bmw) said(m, 'nothing sent: BMW colours only is on');
                else if (!V.modes.on) said(m, 'nothing sent: Change the colour with the drive mode is off');
            }
            if (bmw || !V.modes.on || !m || (m === was && !force)) return;
            const at = LK.lookOf(V.modes, m, V.looks);
            if (at >= 0) {
                const base = worn && worn.scene === V.scene ? worn : { kind: V.scene.kind, bright: V.scene.upper.bright };
                wear(V.looks[at]);
                worn = { scene: V.scene, kind: base.kind, bright: base.bright };
                log.info('lights: ' + m + ', its saved look ' + (at + 1));
                said(m, 'its look put on');
                return;
            }
            const changed = !!(worn && worn.scene === V.scene);
            if (changed) V.scene = Object.assign({}, V.scene, { kind: worn.kind, upper: { rgb: V.scene.upper.rgb, bright: worn.bright } });
            worn = null;
            const rgb = P.modeRgb(V.modes, m), up = V.scene.upper, regions = Object.keys(V.regionColours);
            V.ours = true;
            V.regionColours = {};
            // (Fade through its colours would hide the mode's colour, as Rainbow would: both become Solid in it)
            const runs = V.scene.kind === 'rainbow' || V.scene.kind === 'fade';
            if (!regions.length && !runs && !changed && V.sceneSent && !V.scene.own && up.rgb.join() === rgb.join()) { said(m, 'the cabin already has its colour'); return; }
            // Fade into the new colour (on by default): from the colour the cabin had, when it had one of ours and the
            // mode changed (not the first mode after the start)
            const from = V.modes.cross !== false && was && V.sceneSent && !V.scene.own && !regions.length ? { rgb: up.rgb.slice(), bright: up.bright } : null;
            V.scene = Object.assign({}, V.scene, { own: false, kind: runs ? 'solid' : V.scene.kind, upper: { rgb: rgb, bright: up.bright }, lower: { rgb: rgb, bright: up.bright } });
            log.info('lights: ' + m + ', its colour ' + rgb.join(', ') + (from ? ', faded into over 1.5 s' : ''));
            said(m, 'its colour sent to the lights');
            sendScene(from);
            if (lights) regions.forEach((k) => lights.overlay('reg|' + k, null));
        };
        /*
         * Saved looks (looks.js): up to 8, each the whole cabin (scene, regions' own colours, drive mode colours). Putting
         * one on is the same writes as picking its colours by hand, through the same gate; nothing in BMW colours only.
         */
        V.looks = LK.clean(settings.get('looks'));
        V.looksSel = null;
        const keepLooks = () => { try { settings.set('looks', V.looks, 'app'); } catch (e) { /* not saved */ } };
        const lookOn = (i) => {
            const lk = V.looks[i];
            if (!lk) return;
            if (bmw) { V.looksNote = 'BMW colours only is on: turn it off to put a look on'; return; }
            V.looksNote = null;
            night(false);
            log.info('lights: saved look ' + (i + 1) + ' put on');
            // (the crossing is a choice of its own, not part of a look)
            V.modes = Object.assign({}, P.MODE_COLOURS, JSON.parse(JSON.stringify(lk.modes)), { cross: V.modes.cross !== false, seen: V.modes.seen, look: V.modes.look }); keepModes();
            const regions = Object.keys(lk.regions);
            // the car's own colour, no region of its own: as The car's own colour does (the drive mode colours as the look has them)
            if (lk.scene.own && !regions.length) { stopAll('saved look', true); return; }
            wear(lk);
        };
        ctx.signals.watch('de.bmw.infotainment.drivingexcitement.FES', '1', { statusFESVehicleDynamicSwitchHMI: (v) => {
            dmRawSeen('FES', v);
            const raw = CM.fesRaw(v);
            if (raw === null) return;
            if (String(raw) !== String(driveMode.raw)) log.info('lights: drive mode from the car: ' + raw + ' = ' + DM.modeFine(raw));
            driveMode.fromCar(raw, DM.modeClass(raw) !== null); modeColour();
        } }, log, { pollMs: 1000 }).catch(() => {});
        /*
         * The Power effect (power.js): the engine's torque and speed as the car broadcasts them, listened to from the first
         * time Lights is on the screen or the effect is on, so a car that only has its colours set is not listened to more.
         * The effect is offered once the car has sent a torque (an electric car sends none), and always in the demo.
         */
        const power = new PWR.Power();
        let powerOn = false;
        const powerListen = () => {
            if (powerOn) return;
            powerOn = true;
            ctx.signals.watch('de.bmw.infotainment.drivingexcitement.FES', '1', { statusActualValueTorque2: (v) => power.torque(PWR.torqueOf(v), now()) }, log).catch(() => {});
            ctx.signals.watch('de.bmw.infotainment.vehicle.CDS', '1', { statusEngineSpeed2: (v) => { const n = PWR.rpmOf(v), t = now(); power.rpm(n, t); shiftFeed(n, t); } }, log).catch(() => {});
        };
        const powerRuns = () => V.scene.kind === 'power' && !V.scene.own;
        setInterval(safe('power', () => {
            if (shown || powerRuns() || val('shiftFlash') === 'on') powerListen();
            if (powerRuns()) SCN.setPower(usingDemo() ? PWR.demoLevel(now()) : power.level(now()));
        }), 100);
        ctx.signals.watch('de.bmw.infotainment.misc.MDrive', '1', { controlDisplayMSystems: (v) => { dmRawSeen('M Drive', v); if (driveMode.fromM(v)) modeColour(); } }, log, { pollMs: 1000 }).catch(() => {});
        ctx.signals.watch('de.bmw.infotainment.misc.MDrive', '1', { controlDisplayMSystemsMDrive: mSeen('M setup'), statusMConfigurationMDrive: mSeen('M configuration'), statusMHybrid2: mSeen('M Hybrid') }, log).catch(() => {});
        /*
         * Night (I510): every ambient light off at one press, the colour chosen kept underneath, and back at the next. Not
         * kept over a restart. It ends when a colour, an effect or a look is picked by hand, at Stop all and once the car is
         * locked and left; a change of drive mode changes only what comes back after it. Not in BMW colours only or while
         * the Comfort tool colours the cabin: Lights writes nothing then. In the demo only the drawing goes dark.
         */
        const nightMay = () => !bmw && !comfort && !V.roofLearn && !left;
        const night = (on, why) => {
            if (!!on === !!V.night || (on && !nightMay())) return;
            V.night = !!on;
            log.info('lights: night ' + (on ? 'on, the ambient light off' : 'over') + (why ? ', ' + why : ''));
            if (lights) lights.dark(V.night && armed()); else if (on && armed()) link();
            if (!on && !V.ours) frontSoon(2500);
        };
        /*
         * Night by a held wheel key (nightkey.js): only while standing with the ignition on, only once a key was picked. The
         * keys are read over the one link of this app, not during a show or a coding read, and not where Night could do
         * nothing. A key another Garage app answers to is left to it.
         */
        const nightKey = () => NK.keyOf(settings.get('nightWheelKey'));
        const holdWants = () => val('nightHold') === 'on' && !!nightKey();
        let keyTaken = false, keySaid = null;
        const tellKey = () => {
            const wants = armed() && holdWants(), was = keyTaken;
            keyTaken = wants && NK.taken(nightKey(), NK.WK.uses());
            if (keyTaken !== was) log.info('night key: ' + (keyTaken ? 'another app answers to it, not used' : 'free, used again'));
            const use = wants && !keyTaken ? NK.use(nightKey()) : [], said = JSON.stringify(use);
            if (said !== keySaid && NK.WK.publish(NK.APP, NK.TITLE, use)) keySaid = said;
        };
        const nightHold = new NK.WK.Hold({ log: log, signals: ctx.signals, key: () => nightKey() || NK.WK.CANCEL,
            on: () => armed() && holdWants() && !keyTaken && !!diag && !V.run && V.playAt == null && !(CV.read && CV.read.state.running) && (V.night || nightMay()),
            car: () => ({ speed: still.stopped() ? 0 : null, cond: vstate, awake: !left }),
            read: () => (diag ? diag.physical(0x40, 0x22, [0xE4, 0xB4], 1600, (u) => (u[0] === 0x62 && u[1] === 0xE4 && u[2] === 0xB4) || (u[0] === 0x7F && u[1] === 0x22)) : Promise.resolve(null)),
            onHold: () => night(!V.night, 'the wheel key held') });
        const keyPage = new KeyPage({ hold: nightHold, app: NK.APP, key: nightKey, other: NK.OTHER, live: () => armed() && !!(diag || linking), log: log, now: STILL.steady,
            save: (k) => {
                settings.set('nightWheelKey', k, 'user'); settings.set('nightHold', 'on', 'user');
                log.info('night key: ' + NK.WK.nameOf(k)); tellKey();
            } });
        const openKeys = (mode) => { if (armed()) link(); keyPage.open(nightKey() ? mode : 'pick'); };
        setInterval(safe('wheel key table', tellKey), 1000);
        setInterval(safe('wheel key', () => nightHold.tick()), NK.WK.TICK_MS);
        const go = (i) => { st.page = 'main'; st.tab = (i + P.TABS.length) % P.TABS.length; };
        // a region's own colour: laid over the lights of that region (lights.js overlay), the rest keep the scene
        // a colour for the region picked (All: the whole cabin's scene)
        const setColour = (rgb) => {
            if (bmw) return;
            night(false);
            V.ours = true;
            // (by drive mode: a colour picked by hand is for now, the next change of mode puts that mode's on; owner 2026-12-09 04:23)
            // a region, one light, or Lines or Backlight: each region of the group
            if (V.region !== 'all') {
                members().forEach((k) => { const was = V.regionColours[k]; V.regionColours[k] = { rgb: rgb, bright: was ? was.bright : V.scene.upper.bright }; sendRegion(k); });
                return;
            }
            // Fade: the colour goes into the place picked of its colours
            if (V.scene.kind === 'fade' && Array.isArray(V.scene.colours)) {
                const cs = V.scene.colours.slice(), i = Math.max(0, Math.min(cs.length - 1, V.fadeSel || 0));
                cs[i] = rgb.slice();
                V.scene = Object.assign({}, V.scene, { own: false, colours: cs, upper: { rgb: cs[0], bright: V.scene.upper.bright }, lower: { rgb: cs[1], bright: V.scene.upper.bright } }); sendScene();
                return;
            }
            V.scene =Object.assign({}, V.scene, { own: false, upper: { rgb: rgb, bright: V.scene.upper.bright }, lower: { rgb: rgb, bright: V.scene.upper.bright } }); sendScene();
        };
        // the regions the chip picked stands for (pages.js membersOf: Lines and Backlight are several)
        const members = () => P.membersOf(V.region, lights && lights.lights.length ? lights.lights : null);
        const sendRegion = (key) => {
            if (bmw) return;
            V.ours = true; keepAmbient();
            if (!armed()) return;
            link().then(() => { if (lights && !V.roofLearn && !allowed('ambient')) overRegion(key); });
        };
        // a show stopped (Stop, the app left, the car moves): the lamps and the cabin go back to what they had
        const stopShow = (why) => {
            if (why && V.playAt != null) log.info('lights: show stopped, ' + why);
            V.playAt = null; V.paused = null; V.run = null;
            try { if (lamps) lamps.stop(); } catch (e) { /* stopping */ }
        };
        // Stop all: the sequence or the flashes stopped, every light given back to the car
        const stopAll = (why, keep) => {
            stopShow();
            night(false);
            turn.stop(); driveClear();
            try { if (lights) { lights.lights.forEach((l, i) => lights.overlay('charge|' + i, null)); Object.keys(V.regionColours).forEach((k) => lights.overlay('reg|' + k, null)); lights.carColour(); } } catch (e) { /* stopping */ }
            if (V.modes.on && !keep) { V.modes.on = false; keepModes(); }
            V.regionColours = {}; V.strips = []; V.scene = Object.assign({}, V.scene, { own: true }); V.ours = false; V.sceneSent = false; keepAmbient();
            if (why) log.info('lights: stopped, ' + why);
            frontSoon(2500);
        };
        /*
         * An open door: that door's line blinks red (owner, 2026-11-27 00:40: as the car's own warning does on cars that
         * have it; which lights: door.js), over whatever colour is on, until the door shuts. Setting Open door red; armed only.
         */
        let openDoors = [];
        // with a door open the footwells are the car's own: its bright white entry light, not a colour of ours
        const footwells = () => { if (lights) lights.carOwn('entry', openDoors.length ? (l) => /^Footwell/.test((l && l.name) || '') : null); };
        // Open door red "Car's own" (the default; always on a car seen to warn by itself, owner 2026-12-15: "Moj sistem ima to
        // vec po defaultu"): the open door's lights are the car's while the door is open, so the body module's own warning
        // shows and no colour of ours fights it
        const doorMode = () => (settings.get('doorNative') ? 'car' : val('doorRed'));
        let doorCheck = null;            // the door whose line is being looked at (nativeCheck below)
        const carDoors = () => {
            if (!lights) return;
            // (every light of the door, not its line alone: F584)
            lights.carOwn('door', openDoors.length && (doorCheck || doorMode() === 'car') ? (l) => (doorMode() === 'car' ? openDoors : [doorCheck]).some((k) => DR.carsOf(lights.lights, k).indexOf(l) >= 0) : null);
        };
        /*
         * Does the car warn by itself? The open door's line is left to the car and its bus read while the door stays open,
         * every 0.7 s from 1.5 s after it opened (the car's warning blinks); red on the line alone (door.js nativeRed) is
         * kept (doorNative) and Open door red shows greyed with the reason (owner 2026-12-15: "gray out ukoliko auto to
         * ima"). Checked with Open door red on ours too, before ours blinks: it was not, so a car with the warning never
         * greyed once ours had been picked (owner 2026-12-16). After DOOR_CHECKS doors without it, not looked for again.
         */
        const DOOR_CHECKS = 3, DOOR_READS = 5, DOOR_WAIT_MS = 20000;
        const doorUnsure = () => !settings.get('doorNative') && (settings.get('doorChecked') || 0) < DOOR_CHECKS;
        const nativeCheck = async (k) => {
            const door = DR.lightsOf(lights.lights, k, false), until = now() + DOOR_WAIT_MS;
            let reads = 0;
            await new Promise((r) => setTimeout(r, 1500));
            while (reads < DOOR_READS && now() < until && openDoors.indexOf(k) >= 0 && lights && armed() && !bmw) {
                // (the car still counts as left as the door opens: the reads wait for it, with the writes)
                const r = lights.held ? null : await lights.readFront(door.map((l) => l.loc)).catch(() => null);
                if (r && r.hung) return;
                if (r && r.lights) {
                    if (DR.nativeRed(r.lights, door)) {
                        settings.set('doorNative', true, 'app');
                        lights.log.info('lights: the car blinks the open door\'s line red itself: Open door red left to it');
                        return;
                    }
                    // (the other lights red as well: that read says nothing)
                    if (DR.tells(r.lights, door)) reads++;
                }
                await new Promise((res) => setTimeout(res, 700));
            }
            if (reads < DOOR_READS) return;
            settings.set('doorChecked', (settings.get('doorChecked') || 0) + 1, 'app');
            lights.log.info('lights: no red of the car\'s own on the open door\'s line (' + settings.get('doorChecked') + ' of ' + DOOR_CHECKS + ')');
        };
        let redOn = [];                  // the doors ours blinks on
        const ourRed = () => {
            if (!lights) return;
            const want = armed() && !bmw && doorMode() === 'on' && !doorCheck ? openDoors : [];
            redOn.filter((k) => want.indexOf(k) < 0).forEach((k) => lights.overlay('door|' + k, null));
            want.filter((k) => redOn.indexOf(k) < 0).forEach((k) => lights.overlay('door|' + k, (l) => DR.lightsOf(lights.lights, k, val('doorTwo') === 'on').indexOf(l) >= 0, DR.blink));
            redOn = want.slice();
        };
        const doorsNow = (opened) => {
            if (!lights) return;
            if (opened && !doorCheck && doorUnsure() && !lights.blind && armed() && !bmw && DR.lightsOf(lights.lights, opened, false).length) {
                doorCheck = opened;
                nativeCheck(opened).catch((e) => log.warn('door check: ' + e)).then(() => { doorCheck = null; carDoors(); ourRed(); });
            }
            carDoors();
            ourRed();
        };
        ctx.signals.watch('de.bmw.body.DoorsWindowsRoofMirrors', '1', {
            CentralLockingSystemAndPanelStatus: (v) => {
                const now2 = CM.openDoors(v, Object.keys(DR.DOORS));
                if (now2.join() === openDoors.join()) return;
                const was = openDoors, opened = now2.filter((k) => was.indexOf(k) < 0)[0];
                openDoors = now2;
                footwells();
                doorsNow(opened);
                if (lights || !armed() || bmw || !now2.length || doorMode() !== 'on') return;
                link().then(() => doorsNow(openDoors.indexOf(opened) >= 0 ? opened : null));
            },
        }, log).catch(() => {});

        /*
         * The cabin while driving (driving.js, I104, I270), three switches, off by default: the door line on the side of
         * the turn signal blinks amber with it, our colours at half brightness once the car says night, a short soft flash at the
         * shift point. The same writes and gate as every colour. An open door, Night, a show, BMW colours only and the
         * Comfort tool come first.
         */
        const driveMay = () => !!lights && lights.lights.length > 0 && !allowed('ambient') && !bmw && !comfort && !V.roofLearn && !V.night && V.playAt == null && !V.run && !openDoors.length;
        let glow = null, glowT = null, glowLit = false, flashT = null;
        const glowSet = (side) => {
            if (side === glow) return;
            glow = side; clearTimeout(glowT); glowT = null;
            if (!lights) return;
            if (!side) { lights.overlay('turn', null); return; }
            // (still: the overlay writes only at its own two changes a flash, not at every frame, so the other apps' reads
            // get the link between them)
            const b = DV.blinkLights(lights.lights, side, UI.rhd(), lights.writeMs, turn.half);
            glowLit = turn.lit(now(), b.every);
            lights.overlay('turn', (l) => b.lights.indexOf(l) >= 0, () => ({ rgb: DV.AMBER, bright: glowLit ? DV.glowBright(dayNight.now(now())) / lights._dim : 0 }), true);
            const beat = () => {
                const t = now(), lit = turn.lit(t, b.every);
                if (lit !== glowLit) { glowLit = lit; lights.redraw(); }
                glowT = setTimeout(safe('turn glow', beat), Math.max(20, Math.min(100, turn.next(t, b.every))));
            };
            beat();
        };
        const shiftEnd = () => { clearTimeout(flashT); flashT = null; if (lights) lights.overlay('shift', null); };
        const driveClear = () => { glowSet(null); if (flashT) shiftEnd(); };
        // the engine, for its red line: asked once (reads only) with the flash on, kept in this app's folder as the HUD does
        const engineStore = E.fileStore(require('fs'), path.join(ctx.dataDir || '.', 'engine.json'));
        let detector = null, engineAsks = 0, engineAt = 0;
        let point = null;
        const pointNow = () => { const own = Number(val('redline')); return (own > 0 ? own : E.revScale(detector ? detector.profile() : E.profile(engineStore.get() || {})).redline) - 300; };
        const shiftPoint = (t) => { if (!point || t < point.t || t - point.t > 3000) point = { t: t, rpm: pointNow() }; return point.rpm; };
        const engineLook = (t) => {
            if (!diag || val('shiftFlash') !== 'on' || Number(val('redline')) > 0 || engineAsks >= 5 || t - engineAt < 30000) return;
            if (!armed() || left || ignition !== true || readBusy || (lamps && lamps.running) || (CV.read && CV.read.state.running)) return;
            if (!detector) detector = new E.Detector(diag, engineStore, log);
            if (detector.known()) return;
            engineAsks++; engineAt = t;
            detector.run().catch((e) => log.warn('engine: ' + e));
        };
        function shiftFeed(n, t) {
            if (val('shiftFlash') !== 'on') return;
            const at = shift.feed(n, t, { point: shiftPoint(t), nm: t - power.nmT < PWR.OLD_MS ? power.nm : null, moving: moving() === true });
            if (!at || !driveMay()) return;
            const mine = DV.shiftLights(lights.lights);
            if (!mine.length) return;
            const rgb = DV.flashColour(lights.at(mine[0]));
            clearTimeout(flashT);
            lights.overlay('shift', (l) => mine.indexOf(l) >= 0, () => ({ rgb: rgb, bright: DV.flashBright(dayNight.now(now())) / lights._dim }), true);
            flashT = setTimeout(safe('shift flash end', shiftEnd), DV.FLASH_MS);
        }
        ctx.signals.watch('de.bmw.infotainment.vehicle.Vehicle', '1', { statusDayNightChangeOver: (v) => dayNight.feed(v, now()) }, log).catch(() => {});
        setInterval(safe('driving', () => {
            const t = now();
            if (lights) lights.dim(val('nightDim') === 'on' && dayNight.now(t) === 'night' ? DV.NIGHT_DIM : 1);
            const may = driveMay();
            glowSet(may && val('turnGlow') === 'on' ? turn.side(t) : null);
            if (!may && flashT) shiftEnd();
            engineLook(t);
        }), 100);

        /*
         * The charge light (charge.js, D43): while a hybrid or electric car charges (the Electric app's shared values),
         * the cabin fills to the charge level for a few seconds when charging starts and at each 10 % step, then every
         * light goes back to the car. Setting Charge light, off by default; the gate above (locked and left: nothing)
         * still applies, and a show playing is not interrupted.
         */
        const charge = new CH.ChargeLight();
        const chargeClear = () => { if (lights) lights.lights.forEach((l, i) => lights.overlay('charge|' + i, null)); };
        setInterval(safe('charge light', () => {
            const t = now();
            if (!charge.tick(E.electricShare(require('fs'), t), armed() && val('chargeLight') === 'on' && !bmw, t)) return;
            if (V.playAt != null || V.night) return;
            const soc = charge.soc, at0 = charge.at;
            link().then(() => {
                if (!lights || allowed('ambient')) return;
                lights.lights.forEach((l, i) => {
                    const u = CH.cabinU(CARV.lightU(l));
                    lights.overlay('charge|' + i, (x) => x === l, (ms) => CH.lightAt(u, ms, soc));
                });
                setTimeout(safe('charge light end', () => { if (charge.at === at0) chargeClear(); }), CH.SHOW_MS + 100);
            }).catch((e) => log.warn('charge light: ' + e));
        }), 5000);

        /* ---------- the lamps as the car drives them now: reads only, while Lamps now is on ---------- */
        // Over the one link everything here uses (turns.js). Every way it cannot read is written on the card instead of
        // "Reading..." (owner, 2026-12-01 15:17).
        let readBusy = false;
        async function reader() {
            await link();
            if (!diag) throw new Error(linkWhy || 'no diagnostic link');
            return diag;
        }
        async function readLive() {
            if (!V.live.on || st.tab !== 2 || !shown || readBusy) return;
            if (lamps && lamps.running) { V.live.note = 'A show is running: read again when it ends'; return; }
            if (CV.read && CV.read.state.running) { V.live.note = 'The coding is being read: the lamps after it'; return; }
            if (usingDemo()) { V.live.rows = []; V.live.note = 'Demo values are on: turn Demo off in Settings to read the car'; return; }
            readBusy = true;
            try {
                let d = null;
                try { d = await reader(); } catch (e) { V.live.rows = []; V.live.note = 'The car\'s diagnostics did not open: ' + String((e && e.message) || e).slice(0, 80); return; }
                const rows = [];
                let asked = 0, answered = 0, none = 0;
                const rd = async (addr, did) => {
                    if (noSuch.skip(addr, did)) { none++; return null; }
                    asked++;
                    // only this read's answer: every app hears every answer of the unit (our own colour writes too)
                    const ask = [did >> 8, did & 255];
                    let r = null;
                    try { r = await d.physical(addr, 0x22, ask, 1500, replyTo(0x22, ask)); } catch (e) { r = null; }
                    noSuch.heard(addr, did, r);
                    if (r && r[0] === 0x62) { answered++; return r; }
                    return null;
                };
                for (const side of [[0x43, 'Left'], [0x44, 'Right']]) {
                    const r = await rd(side[0], 0xD6DB);           // FLM02 (a G20's LED headlights): 15 channels of 5 bytes, PWM % first
                    if (!r || r.length !== 3 + 15 * 5) continue;  // D6DB also exists on 14- and 17-channel units
                    let lit = 0;
                    for (let ch = 0; ch < 15; ch++) { const pwm = r[3 + ch * 5]; if (pwm) { lit++; rows.push([side[1] + ' headlight, channel ' + (ch + 1), pwm + ' %', true]); } }
                    if (!lit) rows.push([side[1] + ' headlight', 'all off', false]);
                }
                const b = await rd(0x40, 0xE3B9);                   // the body controller's lamp outputs (BDC_G05)
                if (b && b.length === 68) { let n = 0; for (let i = 4; i < b.length; i++) if (b[i]) n++; rows.push(['Body controller outputs on', String(n), false]); }
                V.live.rows = rows;
                V.live.note = rows.length ? null : answered ? 'The car answered with no lamp data'
                    : !asked && none ? 'This car\'s headlights and body controller have no lamp data: asked again in 30 min'
                    : 'No answer from the headlights or the body controller (' + asked + ' asked)';
            } finally { readBusy = false; }
        }
        setInterval(safe('lamps now', () => { readLive().catch(() => {}); }), 1500);
        // a read asked for while driving starts as soon as the car stands still (codingRead)
        setInterval(safe('coding read', () => {
            if (CV.waiting && !codingHold() && !(CV.retryAt > now()) && !(CV.read && CV.read.state.running)) { CV.retryAt = 0; codingRead(CV.full).catch((e) => { CV.note = String(e).slice(0, 90); }); }
        }), 1000);

        /* ---------- reading the coding (coding.js): reads only, every read kept as a backup ---------- */
        const CODING = require('./coding'), WAIT_STILL = 'Waiting for the car to stand still: the read goes on by itself', WAIT_ON = 'Waiting for the ignition: the read goes on by itself when it is on';
        // what the read waits for now: only a standing car with the ignition on answers for every unit (owner, 2026-12-09 00:50)
        const codingHold = () => (moving() ? WAIT_STILL : ignition === false || left ? WAIT_ON : false);
        const CV = { read: null, codes: null, page: 0, saved: null, list: CODING.listDumps(ctx.dataDir) };
        async function codingRead(full) {
            CV.full = !!full; CV.ask = false;
            if (usingDemo()) { CV.note = 'Demo values are on: turn Demo off in Settings to read the car'; return; }
            // pressed while driving (owner 2026-12-05 04:09: "kliknem na dugme, sada vozim auto i nista nije ucitalo"): the
            // read waits and starts by itself once the car stands still, instead of a note that is easy to miss
            if (codingHold()) { CV.waiting = true; CV.note = codingHold(); return; }
            CV.waiting = false; CV.note = null;
            let d;
            try { d = await reader(); } catch (e) { CV.note = 'The car\'s diagnostics did not open: ' + String((e && e.message) || e).slice(0, 80); return; }
            CV.note = null; CV.codes = null; CV.page = 0;
            // what was found before is asked again, the search goes on where it stopped (owner, 2026-12-09 00:03)
            CV.read = CODING.reader(d, log, { map: CODING.loadMap(ctx.dataDir), keep: (m) => CODING.saveMap(ctx.dataDir, m), away: codingHold, full: CV.full,
                carOn: () => ignition === true && !left, yieldTo: () => !!(lights && lights.writing) });
            const dump = await CV.read.run();
            // the car drove off, or was switched off: never read on the move, but nobody has to press it again at the next stop (owner, 2026-12-09 00:16)
            const why = CV.read.state.note;
            if (why === WAIT_STILL || why === WAIT_ON) { CV.waiting = true; CV.full = false; CV.read.state.note = null; CV.note = why; CV.dump = dump; return; }
            // the ignition on and a unit silent: kept, and asked again in 20 s, up to 5 times in a row; what was read is not lost
            if (CV.read.state.retry && (CV.tries = (CV.tries || 0) + 1) <= 5) { CV.retryAt = now() + 20000; CV.waiting = true; CV.full = false; }
            else if (!CV.read.state.retry) CV.tries = 0;
            // (a try that read nothing is no backup: only kept once something was read, or the tries are over)
            if (CV.waiting && !CV.read.state.found) { CV.dump = dump; return; }
            CV.saved = CODING.saveDump(ctx.dataDir, dump);
            if (!CV.saved) CV.note = 'Read, but the copy could not be saved in the app\'s folder';
            CV.list = CODING.listDumps(ctx.dataDir);
            CV.dump = dump;
            // what changed since the read before (owner 2026-12-10, start-stop: read, change it in a coding app, read again)
            CV.changes = CV.list.length > 1 ? CODING.diffDumps(CODING.loadDump(CV.list[1].file), dump) : null;
            if (CV.changes && CV.changes.length) log.info('coding read: changed since the read before: ' + CV.changes.map(CODING.changeLine).join('; '));
        }
        const act = {
            tab: (i) => go(i),
            help: () => { st.page = 'help'; },
            settings: () => { st.page = 'settings'; },
            back: () => { st.page = 'main'; },
            topic: (i) => { st.topic = i; },
            set: (k, v) => {
                if (k === PIN.ROW.key) { lock.set(v); return; }
                // the wheel key for Night: its page, and turned on with no key yet it asks for the key first
                if (k === 'nightKey' || (k === 'nightHold' && v === 'on' && !nightKey())) { lock.run(() => openKeys(v === 'try' ? 'try' : 'pick')); return; }
                // the shared rows (units, theme, language) change nothing on the car
                if (P.OWN_KEYS.indexOf(k) < 0) { act.setNow(k, v); return; }
                lock.run(() => act.setNow(k, v));
            },
            setNow: (k, v) => { settings.set(k, v, 'user'); if (k === 'demo' && v !== 'on') link(); if (k === 'demo' && v === 'on') stopAll('demo'); },
            stopAll: () => stopAll('Stop all'),
            lookAgain: () => { asked = true; settings.set('doorChecked', 0, 'app'); if (search) search.again(); else link(); },
            region: (k) => { V.region = k; },
            // the controller's buttons on the Ambient page: a push round (dir -1 or 1), leaning back (dp 1) or straight above (-1)
            // each holds the car there for 10 s (owner, 2026-11-27 00:59), then it turns on by itself from that pose
            turn: (dir, dp) => {
                const cab = !SPIN.goal && V.view.free && slantNow() ? P.cabinNow() : null;     // from where the cabin stands
                if (cab) { V.view.yaw = cab.yaw; V.view.elev = cab.elev; }
                SPIN.opening = false;
                const g = SPIN.goal || { yaw: V.view.yaw, pitch: V.view.pitch };
                SPIN.goal = { yaw: dir ? Math.round((g.yaw + dir * 45) / 45) * 45 : g.yaw, pitch: dp < 0 ? 0 : dp ? Math.min(P.MAX_PITCH, Math.max(g.pitch, 0) + 15) : g.pitch };
                SPIN.held = now(); SPIN.vy = 0;
            },
            outTab: (i) => { V.outTab = i; },
            outside: (k, v) => { V.outsideWant = Object.assign({}, V.outsideWant, { [k]: v }); settings.set('outsideWant', V.outsideWant, 'user'); },
            coding: () => { st.page = 'coding'; CV.list = CODING.listDumps(ctx.dataDir); },
            codingRead: () => { CV.tries = 0; CV.retryAt = 0; if (!CV.read || !CV.read.state.running) codingRead().catch((e) => { CV.note = String(e).slice(0, 90); }); },
            codingAsk: (on) => { CV.ask = !!on; },
            codingFull: () => { CV.tries = 0; CV.retryAt = 0; if (!CV.read || !CV.read.state.running) codingRead(true).catch((e) => { CV.note = String(e).slice(0, 90); }); },
            codingStop: () => { if (CV.waiting) { CV.waiting = false; CV.note = null; return; } if (CV.read) CV.read.stop(); },
            codingShow: () => {
                const dump = CV.dump || (CV.list[0] ? JSON.parse(require('fs').readFileSync(CV.list[0].file, 'utf8')) : null);
                if (!dump) return;
                CV.codes = CODING.codesOf(dump, P.QR_ROOM); CV.page = 0;
            },
            codingPage: (d) => { if (CV.codes) CV.page = Math.max(0, Math.min(CV.codes.length - 1, CV.page + d)); },
            codingClose: () => { if (CV.codes) CV.codes = null; else if (CV.ask) CV.ask = false; else { st.page = 'main'; } },
            // the lamps are read live whenever the Outside page is open, never a choice (owner 2026-12-01 22:16: "uvek pravo stanje")
            live: () => { V.live.on = true; readLive().catch(() => {}); },
            pause: () => {
                const p = presets[V.preset];
                V.paused = V.playAt != null ? Math.floor((now() - V.playAt) / PF.msOf(p, store)) % PF.BEATS : 0;
                V.playAt = null; V.run = null;
                if (lamps) lamps.stop();
            },
            demoOff: () => settings.set('demo', 'off', 'user'),
            modesOpen: (on) => { V.modesOpen = !!on; },
            // the light in the roof (roof.js), in the Colour card's place
            roofOpen: (on) => { V.roofOpen = !!on; if (!roof.learning) roof.note = null; },
            // switched on with no colour known it could not follow: the colours are learned at once (parked; else the page says why)
            roofOn: (on) => { if (roof.learning) return; roof.turn(on); if (on && !roof.full && !roof.hand.length) act.roofLearn(); },
            roofPick: (n) => { const no = allowed('ambient'); if (no) roof.note = no === 'simulated' ? 'only in the car, not in the demo' : no; else roof.pick(n); },
            roofLearn: () => { if (roof.learning) roof.stopLearn(); else roof.learn(roofCar).catch((e) => { V.roofLearn = false; log.warn('roof: ' + e); }); },
            // Saved looks (looks.js), in the Colour card's place: a tap puts a look on and picks its place
            looksOpen: (on) => { V.looksOpen = !!on; V.looksNote = null; V.looksName = null; V.looksAsk = false; },
            looksPick: (i) => { V.looksSel = i; V.looksNote = null; lookOn(i); },
            // the cabin as it is now: over the place picked, else into the first empty one
            looksSave: () => {
                let i = V.looksSel;
                if (i == null) i = V.looks.indexOf(null);
                if (i == null || i < 0) { V.looksNote = 'All 8 places hold a look: pick one to save over'; return; }
                const was = V.looks[i], lk = LK.of(was ? was.name : 'Look ' + (i + 1), V.scene, V.regionColours, V.modes);
                if (!lk) return;
                V.looks[i] = lk; V.looksSel = i; keepLooks();
                V.looksNote = was ? 'Saved over ' + was.name : 'Saved as ' + lk.name;
            },
            looksRename: () => { const lk = V.looks[V.looksSel]; if (lk) V.looksName = { text: lk.name }; },
            looksKey: (k) => { if (V.looksName) V.looksName = { text: UI.keyPress(V.looksName.text, k, LK.NAME_MAX) }; },
            looksNameSave: () => {
                const lk = V.looks[V.looksSel], name = V.looksName ? LK.nameOf(V.looksName.text) : '';
                if (lk && name) { lk.name = name; keepLooks(); }
                V.looksName = null;
            },
            looksNameCancel: () => { V.looksName = null; },
            looksDelete: () => { if (V.looks[V.looksSel]) V.looksAsk = true; },
            looksDeleteYes: () => { if (V.looks[V.looksSel]) {
                    // a mode that wore it has its colour again, also when another look is saved into the place later
                    const worns = V.modes.look || {};
                    Object.keys(worns).forEach((m) => { if (worns[m] === V.looksSel) worns[m] = null; });
                    V.looks[V.looksSel] = null; keepLooks(); keepModes(); V.looksNote = null;
                } V.looksAsk = false; },
            looksDeleteNo: () => { V.looksAsk = false; },
            // BMW colours only (slots.js): every colour of ours given back first, then only the car's own menu is moved
            bmwOpen: (on) => { V.bmwOpen = !!on; V.bmwNote = null; },
            bmwOnly: (on) => {
                if (!!on === bmw) return;
                if (on) {
                    if (lights) openDoors.forEach((k) => lights.overlay('door|' + k, null)); redOn = [];
                    chargeClear();
                    // (a colour for each drive mode rests with it and is back on after it)
                    stopAll('BMW colours only', true);
                    roof.release();
                }
                bmw = !!on; V.bmwNote = null;
                log.info('lights: BMW colours only ' + (bmw ? 'on, Lights writes no colour of its own' : 'off'));
                try { settings.set('bmwOnly', bmw, 'app'); } catch (e) { /* not saved */ }
                if (!bmw && V.modes.on) modeColour(true);
            },
            bmwSlot: (n) => { if (!bmw) act.bmwOnly(true); V.bmwNote = slots.pick(n); },
            // the way out of BMW colours only, a button where every other page has its Done: with it the only way was the
            // switch at the top (owner 2026-12-23)
            bmwLeave: () => { act.bmwOnly(false); act.bmwOpen(false); },
            bmwBack: () => { V.bmwNote = slots.back(); },
            modes: (on) => { if (on) night(false); V.modes.on = !!on; keepModes(); if (on) modeColour(true); },
            modesCross: (on) => { V.modes.cross = !!on; keepModes(); },
            // a colour tapped for a mode takes its look off
            modeColour: (m, rgb) => { V.modes[m] = rgb; if (V.modes.look) V.modes.look = Object.assign({}, V.modes.look, { [m]: null }); keepModes(); if (m === modeNow()) modeColour(true); },
            // a mode's look: the next saved one at each tap, after the last the mode's colour again
            modeLook: (m) => {
                const i = LK.nextLook(V.modes, m, V.looks);
                V.modes.look = Object.assign({}, V.modes.look, { [m]: i < 0 ? null : i }); keepModes();
                if (m === modeNow()) modeColour(true);
            },
            colour: (rgb) => setColour(rgb),
            // Custom: a palette instead of the tiles; the colour picked there is kept for next time
            customOpen: () => { V.customOpen = !V.customOpen; },
            customPick: (rgb) => { V.custom = rgb; try { settings.set('customColour', rgb, 'app'); } catch (e) { /* not saved */ } setColour(rgb); },
            // a region back to what All shows
            /*
             * A single strip (T572): a tap on the cabin picks one light, which gets a chip of its own (picked, so the next
             * colour goes to it alone); a second tap on it gives it back to its region, its own colour gone.
             */
            strip: (l) => {
                if (!l || l.loc == null) return;
                const key = 'loc|' + l.loc, list = lights && lights.lights.length ? lights.lights : null;
                if (V.strips.indexOf(key) >= 0 || V.regionColours[key]) {
                    V.strips = V.strips.filter((k) => k !== key);
                    if (V.regionColours[key]) { delete V.regionColours[key]; sendRegion(key); }
                    const rg = P.regionOf(l);
                    if (V.region === key) V.region = P.regionsOf(list || [l]).some((r) => r[0] === rg) ? rg : 'all';
                    log.info('lights: ' + (l.name || key) + ' back to its region');
                    return;
                }
                V.strips.push(key); V.region = key;
                log.info('lights: ' + (l.name || key) + ' picked on its own');
            },
            regionReset: (k) => { night(false); P.membersOf(k, lights && lights.lights.length ? lights.lights : null).forEach((m) => { delete V.regionColours[m]; sendRegion(m); }); },
            effect: (kind) => {
                night(false);
                // Fade starts from the colour on and one beside it in the list, the first place picked
                const more = {};
                if (kind === 'fade' && !(Array.isArray(V.scene.colours) && V.scene.colours.length >= 2)) more.colours = LK.fadeStart(V.scene.upper.rgb, P.COLOURS);
                if (kind === 'fade') V.fadeSel = 0;
                V.scene = Object.assign({}, V.scene, more, { kind: kind, own: false }); sendScene();
            },
            // Fade's places: a tap picks one, a tap on the one picked takes it out (two stay), + adds one (five at most)
            fadeSlot: (i) => {
                const cs = (V.scene.colours || []).slice();
                if (i < cs.length) {
                    if (V.fadeSel === i && cs.length > 2) { cs.splice(i, 1); V.fadeSel = Math.min(i, cs.length - 1); }
                    else { V.fadeSel = i; return; }
                } else if (cs.length < 5) { cs.push(LK.fadeNext(cs, P.COLOURS)); V.fadeSel = cs.length - 1; }
                else return;
                night(false);
                const b = V.scene.upper.bright;
                V.scene = Object.assign({}, V.scene, { own: false, colours: cs, upper: { rgb: cs[0], bright: b }, lower: { rgb: cs[1], bright: b } }); sendScene();
            },
            fadeSpeed: (n) => { if ([1, 2, 3].indexOf(n) >= 0) { night(false); V.scene = Object.assign({}, V.scene, { speed: n, own: false }); sendScene(); } },
            bright: (d) => {
                night(false);
                // a chosen region gets its own brightness (owner 2026-12-02 01:26): it keeps the colour it shows and
                // takes the step on its own; All sets every region
                if (V.region !== 'all') {
                    members().forEach((k) => {
                        const own = V.regionColours[k] || { rgb: V.scene.upper.rgb, bright: V.scene.upper.bright };
                        V.regionColours[k] = { rgb: own.rgb, bright: Math.max(10, Math.min(100, own.bright + d)) };
                        sendRegion(k);
                    });
                    return;
                }
                const b = Math.max(10, Math.min(100, V.scene.upper.bright + d));
                V.scene = Object.assign({}, V.scene, { own: false, upper: { rgb: V.scene.upper.rgb, bright: b }, lower: { rgb: V.scene.lower.rgb, bright: b } }); sendScene();
                Object.keys(V.regionColours).forEach((k) => { V.regionColours[k].bright = b; sendRegion(k); });
            },
            night: () => night(!V.night, 'the Night button'),
            // (for now too: the drive mode colours stay on)
            carOwn: () => stopAll('the car\'s own colour', true),
            pick: (i) => { if (V.playAt == null) { V.preset = i; V.edit = false; V.paused = null; } },
            group: (g) => { if (V.playAt != null) return; V.group = g; presets = listOf(g); V.preset = 0; V.edit = false; V.paused = null; },
            // editing: a ready made show is copied into Yours first, then that copy is the one edited
            edit: () => {
                if (V.playAt != null) return;
                const p = presets[V.preset]; if (!p) return;
                if (p.ready) { PF.copy(p, store); V.group = 'Yours'; presets = listOf('Yours'); V.preset = store.mine.length - 1; PF.save(PFILE, store); }
                V.edit = !V.edit || p.ready;
            },
            done: () => { V.edit = false; PF.save(PFILE, store); },
            cell: (beat, fn) => { const p = presets[V.preset]; if (!p || p.ready) return; if (fn === 'amb') PF.ambNext(p, beat); else PF.toggle(p, beat, fn); PF.save(PFILE, store); },
            speed: (d) => { const p = presets[V.preset]; if (!p || V.playAt != null) return; PF.speedOf(p, store, d); PF.save(PFILE, store); },
            smooth: (on) => { const p = presets[V.preset]; if (!p || V.playAt != null) return; PF.setSmooth(p, store, on); PF.save(PFILE, store); },
            remove: () => {
                const p = presets[V.preset]; if (!p || p.ready || V.playAt != null) return;
                store.mine.splice(V.preset, 1); PF.save(PFILE, store);
                V.edit = false; V.preset = Math.max(0, V.preset - 1);
                if (!store.mine.length) { V.group = 'Party'; presets = listOf('Party'); V.preset = 0; }
            },
            play: () => {
                // Go on after a pause: the sequence turned so it starts at the beat it stopped on
                const p = presets[V.preset], from = V.paused || 0;
                if (!p || V.playAt != null) return;
                V.playAt = now() - from * PF.msOf(p, store); V.paused = null; V.note = null;
                // the stalk starts the Flash show played last (stalk.js)
                if (V.group === 'Flash') try { settings.set('stalkPreset', p.name, 'app'); } catch (e) { /* not kept */ }
                if (armed()) runShow(p, from);
            },
            stop: () => stopShow(),
        };
        /*
         * A show on the car. It is over when the car's run ends (lamps.js), not before: the page took "not running yet" for
         * "ended" while the run was still opening its session, so a show's cabin colour never came on and the cabin went dark
         * after it. The cabin's colour goes out with the beat's lamps, on the same link (lights.js step()).
         */
        async function runShow(p, from, byStalk) {
            const run = { from: from, ms: PF.msOf(p, store), stalk: !!byStalk };
            V.run = run;
            const mine = () => V.run === run, say = (t) => { if (mine()) V.note = t; };
            let cabin = null;
            try {
                await link();
                if (!lamps) { say('The car\'s diagnostics did not open' + (linkWhy ? ': ' + linkWhy : '')); return; }
                if (!lamps.kind && !lamps.unverified) { say('Looking for the car\'s light functions...'); await findLamps(); }
                const why = allowed(lamps.only ? 'parked' : 'lamps');
                if (!mine()) return;
                if (why || V.roofLearn) { say('Not started: ' + (why || 'the roof\'s colours are being learned')); return; }
                V.note = null;
                if (p.pattern === 'fogSides') { await lamps.fogStrobe({ per: 3, rate: PF.rateOf(run.ms) }); return; }
                if (p.kind === 'flash') { await lamps.start({ lights: 'high', pattern: p.pattern, rate: PF.rateOf(run.ms) }); return; }
                const beats = p.beats.slice(from).concat(p.beats.slice(0, from));
                if (!comfort && !bmw && lights.lights.length && (p.kind === 'flow' || (p.amb && p.amb.some(Boolean)))) {
                    const rgb = V.scene.upper.rgb;
                    cabin = (b) => {
                        const k = (b + from) % PF.BEATS, c = PF.ambAt(p, k), w = PF.flowW(k);
                        return lights.step(p.kind === 'flow' ? (l) => ({ rgb: rgb, bright: Math.round(100 * CARV.flowAt(CARV.lightU(l), w)) })
                            : () => (c ? { rgb: c, bright: 100 } : { rgb: [0, 0, 0], bright: 0 }), 2);
                    };
                }
                await lamps.play(beats, { beatMs: run.ms, loops: 10, cabin: cabin });
            } catch (e) { log.warn('show: ' + e); say('The show stopped: ' + String((e && e.message) || e).slice(0, 80)); } finally {
                if (cabin) lights.stepsDone();
                if (mine()) { V.run = null; V.playAt = null; }
            }
        }
        // safeguards beside Stop all: leaving the app stops a show, and so does the car moving (lamps.js also stops a run
        // after 30 s by itself, and the car switches each flash off on its own). The ambient colour stays on.
        /*
         * The high beam flashes from the stalk (stalk.js; owner yes 2026-12-08, Q21 item 2): off until a number of pulls is set.
         * N quick pulls while parked start the Flash show last played (else the first); the stalk held (2 s, or as set) stops it. Read
         * every 100 ms, only once the setting is on; the same gates as a show from the page (allowed: parked, not left).
         */
        const { Stalk, Beams } = require('./stalk');
        const beams = new Beams();
        let stalk = null, stalkWatch = false, stalkTick = null;
        const stalkHold = () => Math.round(1000 * Number(val('stalkHold'))) || 2000;
        const stalkOver = () => { clearInterval(stalkTick); stalkTick = null; const s = stalk && stalk.seen(); if (s) log.info('lights: the high beam signal while it flashed: ' + s); if (stalk) stalk.running(false, now()); };
        const stalkPulls = () => { const n = Number(settings.get('stalkFlash')); return n >= 2 && n <= 5 ? n : 0; };
        const flasherOn = CM.flasherOn;
        function stalkSay(r) {
            if (r === 'stop') { if (V.run && V.run.stalk) { stopShow('the stalk was held'); } return; }
            if (r !== 'start' || V.run || V.playAt != null || !armed()) return;
            const why = allowed(lamps && lamps.only ? 'parked' : 'lamps');
            if (why) { log.info('lights: stalk pulls seen, not started: ' + why); return; }
            const flash = listOf('Flash'), name = settings.get('stalkPreset'), p = flash.filter((q) => q.name === name)[0] || flash[0];
            if (!p) return;
            log.info('lights: ' + stalk.pulls + ' pulls of the stalk: ' + p.name);
            V.playAt = now(); V.paused = null; stalk.running(true, now());
            // a stalk held brings no new event on a car that only says changes: the state is fed again while it flashes (F519)
            clearInterval(stalkTick);
            stalkTick = setInterval(safe('stalk', () => { if (stalk && stalk.run) stalkSay(stalk.feed(beams.on, now())); }), 100);
            runShow(p, 0, true).then(stalkOver, stalkOver);
        }
        function stalkSetup() {
            const n = stalkPulls();
            if (!n) { stalk = null; return; }
            if (!stalk || stalk.pulls !== n || stalk.hold !== stalkHold()) stalk = new Stalk({ pulls: n, hold: stalkHold() });
            if (stalkWatch) return;
            stalkWatch = true;
            ctx.signals.watch('de.bmw.infotainment.vehicle.Vehicle2', '1', {
                statusLightStatus: (v) => { if (beams.flasher(flasherOn(v)) && stalk) stalk.fresh(); if (stalk && stalkPulls()) stalkSay(stalk.feed(beams.on, now())); },
            }, log, { pollMs: 100 }).catch((e) => { stalkWatch = false; log.warn('stalk: ' + e); });
            // a car whose flasher status stays off when the stalk is pulled (an XM): its main beam instead (stalk.js Beams)
            ctx.signals.watch('de.bmw.body.Light', '1', {
                LampExterior2: (v) => { if (!v || beams.usesFlasher) return; beams.main(v.controlFunctionMainBeam); if (stalk && stalkPulls()) stalkSay(stalk.feed(beams.on, now())); },
            }, log).catch(() => {});
        }
        stalkSetup();
        settings.onChange(() => stalkSetup());
        // a car that never says its state (F316): left after 15 minutes without driving or anyone using the app
        const silent = new Silent(now());
        const silentLeft = (l) => {
            if (l === left) return;
            left = l;
            log.info(l ? 'lights: the car says no vehicle state and was not driven or used for 15 minutes: counted as left' : 'lights: in use again');
        };
        setInterval(safe('silent car', () => {
            if (vstate !== null) return;
            const t = now();
            if (shown || moving() || V.run) silent.use(t);
            silentLeft(silent.left(t));
        }), 1000);
        const OPEN_WAIT_MS = 20000;
        ui.onVisible((name, on) => {
            if (name !== 'MAIN') return;
            shown = !!on;
            if (on && vstate === null) { silent.use(now()); silentLeft(false); }
            if (on) { frontSoon(500); if (armed()) link(); }
            // a favourite button as the night button; not in the first moments, when the head unit puts the last app back by itself
            if (on && val('openAction') === 'night' && now() - t0 > OPEN_WAIT_MS) { st.page = 'main'; st.tab = 0; night(!V.night, 'the app opened'); }
            if (!on) { stopShow('the app left the screen'); keyPage.close(); lock.hidden(); }
        });
        // a show started standing still stops when the car moves, and when its speed stops coming (F342)
        setInterval(safe('show guard', () => { if (V.run && armed() && moving() !== false) stopShow(moving() ? 'the car moves' : still.why()); }), 500);
        /*
         * The PIN lock (lib/pin.js, T264): off until the driver sets a PIN in Settings. Locked, every control that changes
         * the car or what is sent asks for it first; these never do: the pages, picking what a colour is for, reading, and
         * all that stops, gives back or darkens. What was set before (drive mode colours, the stalk) goes on as set.
         */
        const lock = PIN.fileLock(path.join(ctx.dataDir || '.', 'pin.json'), STILL.steady, log);
        lock.guard(act, ['tab', 'help', 'settings', 'back', 'topic', 'set', 'setNow', 'stopAll', 'stop', 'pause', 'night', 'carOwn', 'bmwBack', 'bmwLeave', 'lookAgain', 'region', 'turn', 'outTab', 'live',
            'coding', 'codingRead', 'codingAsk', 'codingFull', 'codingStop', 'codingShow', 'codingPage', 'codingClose', 'modesOpen', 'roofOpen', 'looksOpen', 'bmwOpen', 'customOpen',
            'looksNameCancel', 'looksDeleteNo', 'pick', 'group', 'done']);
        setInterval(safe('pin', () => lock.tick()), 1000);
        ui.onClick('BTN_PAGE', () => go(st.tab + 1));
        ui.onClick('BTN_PREV', () => go(st.tab - 1));
        ui.onClick('BTN_SETTINGS', () => { st.page = st.page === 'settings' ? 'main' : 'settings'; });
        ctx.onTab((i) => {
            const pick = UI.menuPick(P.TABS, i);
            if (pick === 'help' || pick === 'settings') st.page = pick; else if (pick >= 0) go(pick);
        });
        /*
         * The app starts with the head unit (app.json autostart; owner 2026-12-09 21:14: the drive mode colours came on only
         * once Lights was opened, and every other app followed a colour the cabin did not have). Then the link to the body
         * controller opens at once only when there is something to put on: a colour kept or the drive mode colours. Else it
         * opens when the app is opened, a door opens with Open door red, or a charge shows, as before.
         */
        if (armed() && (V.ours || V.modes.on || driveWants() || holdWants())) link();

        // the shows listed follow what the car can play, once that is known and when Demo data is switched
        let onlyWas = false;
        const syncShows = () => {
            const only = flashOnly();
            if (only === onlyWas || V.playAt != null) return;
            onlyWas = only;
            act.group(only ? 'Flash' : V.group);
        };

        function values(t) {
            const p = presets[V.preset] || presets[0];
            const beatF = V.playAt != null || !armed() ? ((t - (V.playAt || t0)) / PF.msOf(p, store)) % PF.BEATS : 0, beat = Math.floor(beatF);
            return {
                lock: lock, keys: keyPage, nightKey: { key: nightKey(), list: nightHold.supported, taken: keyTaken }, night: !!V.night, nightMay: nightMay(), doorNative: !!settings.get('doorNative'), armed: armed(), moving: usingDemo() ? false : moving(), presets: presets, preset: V.preset, beatF: beatF, smoothOf: (q) => PF.smoothOf(q, store), msOf: (q) => PF.msOf(q, store), group: V.group, edit: V.edit, mineCount: store.mine.length, playing: V.playAt != null, beat: beat, flash: V.flash,
                ambient: { state: lights ? lights.state : null, n: lights ? lights.lights.length : 0, blind: !!(lights && lights.blind), lights: lights ? lights.lights : [], scene: V.scene, ours: !!V.ours && armed(), error: V.ours && lights ? lights.error : null, hung: !V.ours && frontHung(), looking: !!(search && search.busy), comfort: comfort && armed(), comfortNear: !comfort && armed() && comfortNear },
                carAmbient: carAmbient, bmw: { on: bmw, open: !!V.bmwOpen || bmw, slot: slots.slot, before: slots.before, busy: slots.busy, error: slots.error, note: V.bmwNote || null,
                    colours: Array.from({ length: MC.PLACES }, (_, i) => { const c = menu.of(i + 1, String(driveMode.now() || '')); return c.sure ? c : null; }) },
                carMenu: (!V.ours || V.scene.own) && armed() ? carShows() : null, modes: V.modes, modesOpen: !!V.modesOpen, mode: modeNow(), modeLast: V.modeLast || null, modeLink: lights ? null : linkWhy,
                fadeSel: V.fadeSel || 0, power: usingDemo() || power.seen || powerRuns(),
                roof: { open: !!V.roofOpen, on: roof.on, slot: slots.slot, before: roof.moved ? slots.before : null, busy: slots.busy, learning: roof.learning, note: roof.note, waits: roof.waits, colours: Array.from({ length: RF.PLACES }, (_, i) => roof.colourOf(i + 1)), learned: Object.keys(roof.known).length, ours: !!roofColour() },
                looks: { open: !!V.looksOpen, list: V.looks, sel: V.looksSel, note: V.looksNote || null, name: V.looksName || null, ask: !!V.looksAsk,
                    on: V.looks.map((lk) => !!lk && LK.same(lk, V.scene, V.regionColours, V.modes)) }, modeRaw: driveMode.now(), view: V.view, region: V.region, regionColours: V.regionColours, strips: V.strips,paused: V.paused, outsideWant: V.outsideWant, outside: {}, live: V.live, outTab: V.outTab || 0, outView: OUT.view(t),
                coding: { state: CV.read ? CV.read.state : null, changes: CV.changes || null, note: CV.note, waiting: !!CV.waiting, saved: CV.saved, list: CV.list, codes: CV.codes, page: CV.page, ask: !!CV.ask },
                lamps: { kind: lamps ? lamps.kind : null, flashOnly: flashOnly(), unknown: armed() && !!(lamps && lamps.unverified), running: (lamps && lamps.running) || (V.run ? 'sequence' : null), note: V.note || (lamps ? lamps.note : null), noteType: V.note ? 'warn' : lamps ? lamps.noteType : null },
            };
        }

        V.group = 'Party'; V.edit = false;

        /* ---------- the car on the Ambient page turns like a 3D model (owner, 2026-11-27 00:45) ----------
         * Left alone it goes round slowly and without end, leaning back and up again in a long slow wave; a finger turns
         * it (across: round, up and down: leaning), lets go with the speed it had, and it eases back into its own turn. */
        // it opens seen from straight above (owner, 2026-11-27 00:59), held a moment, then starts to turn and lean
        const CRUISE = 14, REST_MS = 10000, OPEN_MS = 3000;
        const SPIN = { vy: 0, pitch: 0, held: now() - REST_MS + OPEN_MS, goal: { yaw: 0, pitch: 0 }, drag: null, at: now(), free: 0 };
        V.view.pitch = 0;
        const SHOW_YAW = 100, SHOW_PITCH = 30;
        /*
         * Opening, nothing turns by itself while the pictures of the other angles are still being made (owner 2026-12-23:
         * "ne laguje prstom, ali laguje njegova inicijalna animacija"): the slanted cabin stands in its rest pose from the
         * first picture on, the car on Shows is side on already, and the one on Outside begins its tour after its rest.
         */
        SPIN.opening = true;
        const slantNow = () => st.tab === 0 && !!(P.cabinSlant && P.cabinSlant());
        let tabWas = null;
        function spin(t) {
            const dt = Math.min(0.1, (t - SPIN.at) / 1000); SPIN.at = t;
            if (st.tab === 2 && tabWas !== 2) { OUT.down(0, 0, t); OUT.up(t); }      // (its rest starts now)
            tabWas = st.tab;
            if (SPIN.drag) return;
            const free = (SPIN.opening && slantNow()) || t - SPIN.held > REST_MS, s = (t - SPIN.free) / 1000;
            V.view.free = free;
            // the slanted cabin eases to its rest pose on its own (pages.js cabinView); this view is then the one Shows opens with
            if (free && slantNow()) {
                V.view.yaw = SHOW_YAW; V.view.pitch = SPIN.pitch = SHOW_PITCH; SPIN.vy = 0; SPIN.goal = null; SPIN.free = t;
                return;
            }
            if (!free) {
                // held: a button's pose eased to, or a finger's let-go speed dying out where it was left
                if (SPIN.goal) {
                    const dy = ((SPIN.goal.yaw - V.view.yaw) % 360 + 540) % 360 - 180;
                    V.view.yaw = (V.view.yaw + dy * Math.min(1, dt * 4) + 360) % 360;
                    SPIN.pitch += (SPIN.goal.pitch - SPIN.pitch) * Math.min(1, dt * 4);
                } else { SPIN.vy *= Math.max(0, 1 - dt * 1.5); V.view.yaw = (V.view.yaw + SPIN.vy * dt + 360) % 360; }
                V.view.pitch = Math.max(0, Math.min(P.MAX_PITCH, SPIN.pitch));
                SPIN.free = t; SPIN.lean = SPIN.pitch;
                return;
            }
            // Shows: left alone the car comes to rest side on, a little toward its nose, so a show's front and rear
            // lamps are both in view and a flow runs along it (owner 2026-12-01 23:46: turning, the show could not be
            // seen as it is on the car)
            if (st.tab === 1) {
                const dy = ((SHOW_YAW - V.view.yaw) % 360 + 540) % 360 - 180;
                V.view.yaw = (V.view.yaw + dy * Math.min(1, dt * 1.5) + 360) % 360;
                SPIN.vy = 0; SPIN.goal = null;
                return;
            }
            // on its own: slowly round without end, leaning back and up in a long wave from the pose it was left in
            const cruise = CRUISE + 5 * Math.sin(s * 0.11);               // its own speed drifts a little, never backwards
            SPIN.vy += (cruise - SPIN.vy) * Math.min(1, dt * 0.6);
            V.view.yaw = (V.view.yaw + SPIN.vy * dt) % 360;
            const want = 30 + 16 * Math.sin(s * 0.23) + 5 * Math.sin(s * 0.07);
            SPIN.pitch += (want - SPIN.pitch) * Math.min(1, dt * 0.35);
            V.view.pitch = Math.max(0, Math.min(P.MAX_PITCH, SPIN.pitch));
            SPIN.goal = null;
        }
        // the car on Outside turns with a finger too (OS X: every model turns), carries on and settles back
        // (only round: from straight above it is another picture, the car jumped there, owner 2026-12-09 00:51)
        const OUT = C3.Turner({ yaw: 35, pitch: 72 }, { minPitch: 72, maxPitch: 72, rest: 15000, tour: 18000 });
        let outDrag = false;
        if (ctx.onTouch) ctx.onTouch((phase, x, y) => {
            UI.frameWake();      // a finger on the screen: draw at once (D36)
            const t = now();
            if (phase === 1 && st.page === 'main' && st.tab === 2) {
                const ob = P.outBox();
                if (x < ob.x || x >= ob.x + ob.w || y < ob.y || y >= ob.y + ob.h) return false;
                OUT.down(x, y, t); outDrag = true; return true;
            }
            if (outDrag) { if (phase === 2) OUT.move(x, y, t); else { OUT.up(t); outDrag = false; } return true; }
            if (phase === 1) {
                const b = P.viewBox();
                if (st.page !== 'main' || st.tab > 1 || x < b.x || x >= b.x + b.w || y < b.y || y >= b.y + b.h) return false;
                // on Ambient the cabin picks up from where it stands (it eased back to straight while left alone)
                if (st.tab === 0 && V.view.free) {
                    if (P.cabinSlant && P.cabinSlant()) { const c = P.cabinNow(); V.view.yaw = c.yaw; V.view.elev = c.elev; }
                    else V.view.yaw = P.cabinAngle ? P.cabinAngle() : 0;
                }
                SPIN.drag = { x: x, y: y, t: t, x0: x, y0: y, way: null }; SPIN.vy = 0; V.view.free = false; SPIN.opening = false;
                // a tap that does not move the cabin picks a single strip (T572)
                SPIN.tap = st.tab === 0 ? { x: x, y: y, t: t } : null;
                return true;
            }
            const d = SPIN.drag;
            if (!d) return false;
            if (SPIN.tap && phase === 2 && Math.hypot(x - SPIN.tap.x, y - SPIN.tap.y) >= 14) SPIN.tap = null;
            if (SPIN.tap && phase !== 2) {
                const tp = SPIN.tap; SPIN.tap = null;
                if (st.tab === 0 && t - tp.t < 600) {
                    const l = P.pickStrip(tp.x, tp.y, lights && lights.lights.length ? lights.lights : null, UI.rhd());
                    if (l) act.strip(l);
                }
            }
            const dt = Math.max(1, t - d.t), dx = x - d.x, dy = y - d.y;
            if (phase === 2 && st.tab === 0 && P.cabinSlant && P.cabinSlant()) {
                // the slanted cabin: sideways turns it round, up and down looks from higher or lower (30 to 75 degrees, at rest 45, owner 2026-12-01 23:44)
                // one of the two a touch: a finger going sideways never holds its height, and each height is other pictures
                if (!d.way && Math.hypot(x - d.x0, y - d.y0) >= 14) d.way = Math.abs(y - d.y0) > Math.abs(x - d.x0) * 1.5 ? 'up' : 'round';
                if (d.way !== 'up') V.view.yaw = (V.view.yaw + dx * 0.45) % 360;
                const er = P.cabinRange();   // only the heights the car file has (30 to 45 while 60 and 75 still render)
                if (d.way === 'up') V.view.elev = Math.max(er[0], Math.min(er[1], (V.view.elev != null ? V.view.elev : 45) + dy * 0.2));
                SPIN.vy = d.way === 'up' ? 0 : SPIN.vy * 0.5 + (dx * 0.45 / dt * 1000) * 0.5;
                SPIN.drag = Object.assign(d, { x: x, y: y, t: t });
            } else if (phase === 2 && st.tab === 0) {
                // Ambient: the cabin seen from above turns in its plane, so it follows the finger round its middle (the
                // angle the finger moved about the centre; a sideways push turned it back the other way past halfway,
                // owner 2026-12-01 23:38)
                const b = P.viewBox(), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
                let da = (Math.atan2(y - cy, x - cx) - Math.atan2(d.y - cy, d.x - cx)) * 180 / Math.PI;
                da = ((da + 540) % 360) - 180;
                if (Math.hypot(x - cx, y - cy) < 24) da = 0;               // over the middle the angle jumps: hold
                V.view.yaw = (V.view.yaw + da) % 360;
                SPIN.vy = SPIN.vy * 0.5 + (da / dt * 1000) * 0.5;
                SPIN.drag = { x: x, y: y, t: t };
            } else if (phase === 2) {
                V.view.yaw = (V.view.yaw + dx * 0.45) % 360;
                SPIN.pitch = Math.max(0, Math.min(P.MAX_PITCH, SPIN.pitch - dy * 0.3));     // up leans it back
                V.view.pitch = SPIN.pitch;
                SPIN.vy = SPIN.vy * 0.5 + (dx * 0.45 / dt * 1000) * 0.5;      // what it carries on with when let go
                SPIN.drag = { x: x, y: y, t: t };
            } else {
                if (t - d.t > 120) SPIN.vy = 0;                            // held still before letting go: it stays put
                SPIN.vy = Math.max(-720, Math.min(720, SPIN.vy));
                SPIN.drag = null; SPIN.held = t; SPIN.goal = null;          // 10 s where the finger left it, then on its own
            }
            return true;
        });

        const keys = Object.keys(P.DEFAULTS);
        let last = 0;
        async function render() {
            const t = now(), fps = UI.frameFps(val('fps'), t);
            if (t >= last && t - last < 1000 / fps - 4) return;      // (t before last: the clock was set back)
            last = t;
            spin(t);
            keys.forEach((k) => { st.settings[k] = val(k); });
            st.settings[PIN.ROW.key] = lock.on ? 'on' : 'off';
            st.demo = usingDemo(); st.now = t;
            st.status = armed() ? 'LIVE' : 'DEMO'; st.statusColor = armed() ? 'ok' : 'warm';
            syncShows();
            // draw only what changed (D36): the page's state and the view (V: the car's turn, regions, the show playing)
            const sig = UI.frameSig([st.page, st.tab, st.topic, st.settings, st.status, st.demo, V, lock.sig(), keyPage.sig(), nightHold.supported, keyTaken, comfort, [bmw, slots.slot, slots.busy, slots.error, slots.before, carAmbient], [roof.on, roof.note, roof.waits, roof.learning, roof.known, roof.hand], lights && [lights.state, lights.lights.length, lights.error], driveMode.now(), !!(search && search.busy), lamps && [lamps.running, lamps.note, lamps.kind, lamps.unverified]], ['view', 'live']);
            if (!UI.frameDue(sig, t)) return;
            const cv = UI.zoom(ctx.canvas(UI.RW, UI.RH));
            if (cv.chrome) cv.chrome.tabs = UI.menu(P.TABS, st.tab, st.page);
            P.draw(cv, values(t), st, (t - t0) / 1000, act);
            UI.frameDrawn(cv, sig, t);
            await ui.image('MAIN_GFX', cv);
        }
        ctx.loop('MAIN', 60, render);   // the most; render() paces itself (UI.frameFps)
        process.on('exit', () => { try { if (lamps && lamps.running) lamps.stop(); if (lights) lights.stop(); } catch (e) { /* leaving */ } });
        log.info('Lights started' + (armed() ? '' : ', demo'));
    },
});
