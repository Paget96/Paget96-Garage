// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health (Paget96 Garage, id p96_health): one look at the whole car. Faults by unit with their history, the 12 V
 * battery, the service items, tyres, fluids, a score from 0 to 100 and a report to share.
 *
 * Where the values come from:
 *   broadcast (always, also in the background, nothing is sent to the car):
 *     CDS statusEngineSpeed2, statusEngineTemperature, statusBattery2 (12 V charge %); Vehicle2 statusCarSpeed2 (the
 *     km Health counts itself, also read every second); TPMS statusTyrePressure (read every 10 s, as BMW's own x_call does)
 *     and the gear: VehicleInformation statusGearboxDrive, else Powertrain dataDisplayGearboxSecure, else (a manual G8x)
 *     DisplayDataServer functionalLibraryData (kit/cluster-gear.js)
 *   broadcast, only while the screen is shown (watching the cluster unasked disturbed other apps upstream):
 *     KombiInterface_2 cbsDataServiceList (service items), ccList / newCCMessage (Check Control names);
 *     CheckControlMaster basicList (the messages on now)
 *   diagnostic requests, only while the screen is shown (diaglink.js checks every one):
 *     19 02 / 19 17 to all units (fault and info memory), 0A to the engine (permanent emission faults), 19 03 / 04 /
 *     06 for an opened fault; 01 01 / 01 41 (OBD readiness, only while the Faults page is shown); 22 5853 or F442 (12 V voltage, lib/volts.js: the engine unit, else the gearbox or the high voltage battery's unit), 22 5811 (oil level), 22 4404 (oil km), 22 4163 (spark plug
 *     km) from the engine unit; 22 1001 / 1002 from the cluster before a service reset; 22 DC98 to DC9B from the brake
 *     unit (tyres, only when the car sent no tyre pressures for 150 s, at most every 2 min, T380)
 * The 12 V resting voltage has no broadcast signal: Health reads it the first time the screen is shown after the car
 * slept (setting Nightly battery check), never in the background.
 *
 * Writes (D19, D20), each only on a tap and its confirmation, with the engine off, never by itself:
 *   Clear faults    the units the user ticked (the engine unit never ticked for him, I22), the report saved first,
 *                   then 14 FF FF FF to each, a new scan shows what came back
 *   Reset (Service) one of the car's own service items, when the cluster allows it, then the item read again
 *
 * Reminders (I11): the app has no way to put up a notification (FINDINGS), so a service that comes near shows on
 * the home-screen widget and once in a dialog the next time Health is opened.
 */
const fs = require('fs');
const Bus = (function () { try { return require('./garage_bus'); } catch (e) { return require('../../lib/bus'); } })();   // what the car pushes by itself
const path = require('path');
const mgu = require('./kit/mgu');
const Sleep = require('./kit/sleep');
const Steady = require('./kit/steady');      // ages and pacing; Date.now() only for what is saved or shown as a date
const Durable = require('./kit/durable');
const { ScaledCanvas } = require('./kit/canvas');
const UI = require('./garage_ui');
const Report = require('./garage_report');
const M = require('./model');
const T = require('./texts');
const Uplink = (function () { try { return require('./garage_uplink'); } catch (e) { return require('../../lib/uplink'); } })();   // the internet through the MGU Store's uplink
const Online = require('./online');      // the words for fault codes from our pages, on a tap (D68)
const VIEW = require('./view');
const DEMO = require('./demo');
const E = require('./garage_engine');
const Live = require('./garage_live');     // units that went quiet, asked again (T51)
const Reads = (function () { try { return require('./garage_reads'); } catch (e) { return require('../../lib/reads'); } })();   // several values in one request (F110)
const GearOil = (function () { try { return require('./garage_gearoil'); } catch (e) { return require('../../lib/gearoil'); } })().GearOil;   // the gearbox oil's two sources (F137)
const Volts = (function () { try { return require('./garage_volts'); } catch (e) { return require('../../lib/volts'); } })();   // the 12 V voltage's source, per car (F136)
const BR = require('./battread');   // the battery's reads shared with our other apps (T709, I217)
const DC = require('./drivecheck');
const ML = require('./misfires');
const KN = require('./knocks');
const EV = require('./events');
const MON = require('./monitors');
const Variant = require('./variant');   // the cluster and head unit variant, from two files (I146)
const Storage = require('./storage');   // the wear of the head unit's eMMC, from two kernel files (I459)
const NetIp = require('./netip');   // the head unit's own IPv4 addresses, for SSH users, on the Share page only (T551)
const ClusterGear = require('./kit/cluster-gear');
const PL = require('./plausible');          // each unit: answers in time, values that make sense (T55)
const BC = require('./buscheck');           // what the car sends by itself, against itself (T124)
const UN = require('./garage_units');
const { HealthLink, ENGINE } = require('./diaglink');
const BODY = 0x40;                     // the body unit (BDC), the second VIN (I271)
const Running = (function () { try { return require('./kit/running'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; return require('../../kit/runtime/running'); } })();   // which Garage app a process is
const HU = require('./headunit');          // the head unit's processor, memory and apps, read only
const Keep = require('./keep');            // health.json with a .bak, a damaged one never written over (T231)
const ZF = require('./zf8hp');            // the ZF 8HP gearbox (T202), read only
const CF = require('./comfort');
const HT = require('./hunter');           // Compare, the developer page (T201, T308), read only
const WR = require('./watch');            // Rules, the Watchdog folded into Health (T5)
const WK = (function () { try { return require('./garage_wheelkey'); } catch (e) { return require('../../lib/wheelkey'); } })();   // a wheel key, held (T806)
const { KeyPage } = (function () { try { return require('./garage_keypage'); } catch (e) { return require('../../lib/keypage'); } })();
const FS = (function () { try { return require('./garage_flapshare'); } catch (e) { return require('../../lib/flapshare'); } })();   // the sign after it
const RC = require('./recorder');         // what the head unit saw before something odd, on a tap (T789)
const IDS = require('./idents');          // each unit's variant and software version, for a report (I46)
const DG = require('./diagnose');         // Diagnose, the Diagnose app folded into Health (T5), on the broadcasts only
const MDIFF = require('./mdiff');          // the rear M differential's lock (T448), read only
const CHG = require('./charging');         // how the 12 V battery is charged (owner 2026-12-10)
const DM = (function () { try { return require('./garage_drivemode'); } catch (e) { return require('../../lib/drivemode'); } })();   // Comfort, Sport, Eco Pro
const SC = require('./selfcheck');        // twelve rows to photograph instead of SSH (T497)
const PIN = (function () { try { return require('./garage_pin'); } catch (e) { return require('../../lib/pin'); } })();   // a PIN before Health changes anything in the car (T264)
const { Guard } = (function () { try { return require('./garage_guard'); } catch (e) { return require('../../lib/guard'); } })();   // its own timers, guarded (T656)

const PT = 'de.bmw.powertrain.Powertrain', VI = 'de.bmw.infrastructure.VehicleInformation', DDS = ClusterGear.DISPLAY_IFACE;
const FD = require('./fields');          // the car's broadcast fields, each tested against a known value (F230, T675)
const gearOf = FD.gear;
const CDS = 'de.bmw.infotainment.vehicle.CDS', VEH = 'de.bmw.infotainment.vehicle.Vehicle2', TPMS = 'de.bmw.infotainment.vehicle.TPMS';
const FES = 'de.bmw.infotainment.drivingexcitement.FES', MDRIVE = 'de.bmw.infotainment.misc.MDrive';
const KOMBI = 'de.bmw.infotainment.KombiInterface_2', CCM = 'de.bmw.infotainment.checkcontrol.CheckControlMaster';
const HOUR = 3600000, DAY = M.DAY;
const REST_AFTER = 3 * HOUR;          // parked this long: the voltage is a resting voltage

mgu.run({
    async start(ctx) {
        const { ui, settings, log } = ctx;
        // a timer that throws or rejects is logged with its place, at most a line a minute per name with the count, and
        // keeps running: uncaught, the kit ends the app (F229, T656: lib/guard.js, the same guard as the other apps)
        const guard = new Guard(log, { tag: 'health' });
        const safe = (name, fn) => guard.wrap(name, fn);
        UI.attach(ctx);         // the layout setting, and touch in the Standard layout
        const t0 = Date.now();

        /* ---------- what Health keeps (data/health.json) ---------- */
        const FILE = path.join(ctx.dataDir, 'health.json');
        T.setOnline(Online.load(ctx.dataDir));      // the words fetched earlier stay when the car is offline
        // a damaged file is moved aside, never written over, and Health goes on from the save before it (T231)
        const kept = Keep.load(fs, FILE, Date.now());
        let P = kept.data || {};
        if (kept.damaged || kept.from === 'bak') log.warn('health.json ' + (kept.damaged ? 'could not be read, kept as ' + path.basename(kept.damaged) : 'missing') + (kept.from === 'bak' ? ', went on from the save before' : ', started empty'));
        P = Object.assign({ log: {}, nights: [], starts: [], socHist: [], cold: {}, km: 0, engKm: 0, done: {}, parts: [], partsOff: [], scores: [],
            changes: [], seen: {}, mods: [], odo: null, reminded: {}, dcLearned: {}, dcDrives: [], obd: null, readyLast: null, lastDriveEnd: null, warm: null, rest: null, restAt: null, startMin: null, caps: {}, carKey: 'car' }, P);
        /** What this car supports, remembered per car (by its VIN, read from the engine unit when the screen first shows). */
        const caps = () => (P.caps[P.carKey] = P.caps[P.carKey] || {});
        const found = (k, yes) => { if (M.found(caps(), k, yes)) { save(); changed(); } };
        const charging = new CHG.Charging(P.charging);
        const headunit = new HU.HeadUnit(P.headunit, { running: Running.ids });
        /*
         * The car slept: Health was last running more than REST_AFTER ago and the engine has not run since it started.
         * The engine's stop is not always seen (the head unit may go down with it), so this counts as parked too; the
         * resting voltage used to wait for a stop Health never saw and stayed -- (owner 2026-12-10).
         */
        // Also a head unit that was suspended without Health being started again: a tick that comes hours late.
        let slept = !!(P.seenAt && t0 - P.seenAt > REST_AFTER), ranSinceStart = false, tickAt = t0, ticks = 0;
        const parkedNow = () => !!((P.lastDriveEnd && Date.now() - P.lastDriveEnd > REST_AFTER) || (slept && !ranSinceStart));
        // a tick a minute; a save every 5, so seenAt says when the car was last awake
        setInterval(safe('minute tick', () => {
            const now = Steady.now();
            if (now - tickAt > REST_AFTER) { slept = true; ranSinceStart = false; }
            tickAt = now;
            if (++ticks % 5 === 0) save();
        }), 60000);
        /*
         * F111: "this car has none" was noted from a read that got no answer or a stray refusal (every app sees every
         * unit's replies), and a value noted so is never asked again, so whole pages and values stayed away on cars that
         * have them. Now only a unit's own refusal, confirmed (lib/reads.js), notes it; what the old rule noted is forgotten
         * once, so it is asked again.
         */
        if (P.capsV !== 2) {
            Object.keys(P.caps || {}).forEach((car) => { const c = P.caps[car] || {}; Object.keys(c).forEach((k) => { if (c[k] === false) delete c[k]; }); });
            if (P.dcCaps) Object.keys(P.dcCaps).forEach((k) => { if (P.dcCaps[k] === false) delete P.dcCaps[k]; });
            P.capsV = 2;
        }
        delete P.vinRead;       // the VIN is now read once per start (I271), not once ever
        /** A unit's own "no such value" (not busy, not "not now"): the only answer that says "not on this car". */
        const refusal = Reads.none;
        let saveTimer = null;
        const save = () => {
            if (saveTimer) return;
            saveTimer = setTimeout(safe('save', () => {
                saveTimer = null;
                P.charging = charging.toJSON(); P.headunit = headunit.toJSON(); P.seenAt = Date.now();
                try { Keep.write(fs, FILE, JSON.stringify(P)); } catch (e) { log.warn('save: ' + e); }
            }), 2000);
        };
        const change = (kind, text) => {
            P.changes.unshift({ t: Date.now(), kind: kind, text: text });
            P.changes = P.changes.slice(0, 30);
            save();
        };

        /* ---------- live values ---------- */
        const bus = Bus.start(ctx, log, ['boost', 'gLong', 'torque', 'gLat', 'steer']);   // gLong: the forward g, for the Drive check (T124); torque, gLat, steer for Diagnose (T5)
        const live = { rpm: null, rpmAt: 0, speed: null, speedAt: 0, oil: null, coolant: null, soc: null, pressures: {}, pAt: 0, tyreTemps: {}, tAt: 0,
            cbs: null, cc: null, ccNames: new Map(), ccOn: new Map(), units: null, oilCl: null, oilKm: null, plugKm: null, volts: null };
        const gearOil = new GearOil();
        let shown = false, reading = false, version = 0;
        const changed = () => { version++; if (loop) loop.kick(); };
        const noValueFor = M.noValueDrop(live, safe('no value', changed));   // I366: a "no value" from the car drops the reading after 10 s
        /*
         * The engine is off: the car says ignition on without the engine (VehicleCondition 5 or 7), or the last engine speed
         * was 0. The car sends no new engine speed while the engine stands, so "within 5 s" said "running or not known" to an
         * engine that was off (owner 2026-12-09 04:33: "motor ugasen, i dalje pokazuje da ugasim motor").
         */
        let ranSinceScan = false, scanCar = null;     // the engine ran during or after the last scan; the car's state at it
        let carState = null, sigAt = 0;     // sigAt: when the car last sent a value (the Self check, T497)
        const engineStopped = () => !(live.speed > 0.5) && (carState != null && carState <= 7 ? !(live.rpm > 0 && Steady.now() - live.rpmAt < 3000) : live.rpm === 0);
        /*
         * Before a clear: the engine known to be off, asked of the engine unit itself (OBD 01 0C, a read) when the car's
         * own broadcasts have not said it (owner 2026-12-18: "I can't clear the engine fault codes"; with the ignition on
         * and the engine off a car may send no engine speed at all, so the clear said "switch the engine off first").
         */
        async function engineOffNow() {
            if (engineStopped()) return true;
            if (live.speed > 0.5 || (live.rpm > 0 && Steady.now() - live.rpmAt < 3000)) return false;
            try {
                await getLink();
                const r = await link.engineLink().physical(0x12, 0x01, [0x0C], 1500, (u) => (u[0] === 0x41 && u[1] === 0x0C) || (u[0] === 0x7F && u[1] === 0x01));
                if (r && r[0] === 0x41 && r.length >= 4) {
                    const rpm = ((r[2] << 8) | r[3]) / 4;
                    log.info('clear: engine speed from the engine unit ' + rpm + ' rpm');
                    if (rpm === 0) { live.rpm = 0; live.rpmAt = Steady.now(); }
                } else log.info('clear: the engine unit did not say its engine speed');
            } catch (e) { log.warn('clear: engine speed read: ' + e); }
            return engineStopped();
        }
        const stateNow = (v) => { sigAt = Steady.now(); const n = Sleep.stateOf(v); if (n !== null) carState = n; };
        ctx.signals.watch('de.bmw.infrastructure.VehicleCondition', '1', { VehicleCondition: stateNow, vehicleConditionNoCrc: stateNow }, log, { pollMs: 2000 }).catch(() => {});

        const link = new HealthLink(ctx.signals, log, { engineStopped: engineStopped });
        let linkReady = null;
        const getLink = () => linkReady || (linkReady = link.init().catch((e) => { log.warn('diagnostic link: ' + e); return link; }));
        const unitWatch = new Live.Units();            // which unit answers (lib/live.js, T51)
        const plaus = new PL.Plausible();              // each unit's timing and odd values (T55)
        const busc = new BC.BusCheck(P.busLearned);    // the car's own broadcasts against each other, no requests (T124)
        bus.onChange((id, v) => { sigAt = Steady.now(); if (id === 'gLong') { busc.feed('gLong', v, Steady.now()); live.gLong = v; live.gLongAt = Steady.now(); } });
        const reader = new Reads.Reader({
            // a read while the screen is not shown is not sent (undefined): it never counts as a unit that does not answer
            read: (addr, did) => (link.shown ? link.read(addr, did) : Promise.resolve(undefined)),
            readMany: (addr, dids) => (link.shown ? link.readMany(addr, dids) : Promise.resolve(undefined)),
            wake: (addr) => link.wake(addr),
        }, { units: unitWatch, onAsked: (addr, t, ms, r) => plaus.asked(addr, t, ms, r) });

        UI.T.source(() => settings.get('timeZone'));   // times shown in the car's zone (Display card, Time zone)
        UI.T.watchCluster(ctx.signals, log);           // Auto: the offset of the cluster's own clock, once it sends it
        // Demo data is On or Off, Off by default; it never turns on by itself (owner, 2026-11-26 20:20, D26)
        const useDemo = () => UI.demoOn(settings.get('demo'));

        /* ---------- broadcast signals, always ---------- */
        let lastSpeedT = 0;
        // one drive across a hybrid's engine stops and start-stop (T47): the Drive check and the warm-up go on with
        // the same drive; it ends once the engine is off and the car has stood still (E.DriveJoin)
        const join = new E.DriveJoin();
        const driveMode = new DM.DriveMode();
        const bg = [
            [FES, { statusFESVehicleDynamicSwitchHMI: (x) => { const raw = x && x.actualValueModeDrivingExperience; if (raw !== undefined && raw !== null && raw !== '' && raw !== 'SIGNAL_UNBEFUELLT') driveMode.fromCar(raw, DM.modeClass(raw) !== null); } }],
            [MDRIVE, { controlDisplayMSystems: (x) => { driveMode.fromM(x); } }],
            // the gear, for the misfire log: the gearbox's own, else (a manual) the one the cluster shows
            [VI, { statusGearboxDrive: (x) => { const g = gearOf(x && x.statusActualGearDrive); if (g !== undefined) { live.gear = g; live.ownGear = true; busc.feed('gear', g, Steady.now()); } } }],
            [PT, { dataDisplayGearboxSecure: (x) => { if (live.ownGear) return; const g = ClusterGear.read(x); live.clusterShows = !!g; if (!g && live.displayShows) return; live.gear = g ? g.gear : null; busc.feed('gear', live.gear, Steady.now()); } }],
            // a manual G8x sends neither: its gear is in the cluster's display data, used only when the two above show none
            [DDS, { functionalLibraryData: (x) => { const g = ClusterGear.readDisplay(x); live.displayShows = !!g; if (live.ownGear || live.clusterShows) return; live.gear = g ? g.gear : null; busc.feed('gear', live.gear, Steady.now()); } }],
            [CDS, {
                statusEngineSpeed2: (v) => {
                    const rpm = FD.rpm(v), was = live.rpm;
                    if (rpm === null) return;
                    live.rpm = rpm; live.rpmAt = Steady.now(); busc.feed('rpm', rpm, live.rpmAt);
                    if (rpm > 0) { P.lastDriveEnd = null; ranSinceStart = true; ranSinceScan = true; }
                    if (rpm === 0 && was > 0) { P.lastDriveEnd = Date.now(); join.stopped(Steady.now()); keepDrive(Steady.now()); save(); }
                    if (rpm > 0 && was === 0) {
                        const goOn = join.started(Steady.now());
                        if (!goOn) newDrive();
                        engineStarted(goOn);
                    }
                },
                statusEngineTemperature: (v) => {
                    const o = v && v.temperatureEngineOilDrive, c = v && v.temperatureEngineDrive;
                    const oc = E.engineTemp(o, 'oil'), cc = E.engineTemp(c, 'coolant');   // F307: out of range is no value
                    // why it went to "--" (T420): raw 255 is the car's own no value, any other a reading out of range
                    const why = (raw) => (typeof raw === 'number' && raw !== 255 ? { c: raw - 48 } : { none: true });
                    noValueFor('oil', o !== undefined && o !== null && oc === null, why(o));
                    noValueFor('coolant', c !== undefined && c !== null && cc === null, why(c));
                    if (oc !== null) noValueFor.ok('oil');
                    if (cc !== null) noValueFor.ok('coolant');
                    if (oc !== null) { live.oil = oc; busc.feed('oil', oc, Steady.now()); if (!caps().oilTemp) found('oilTemp', true); }
                    if (cc !== null) { live.coolant = cc; busc.feed('coolant', cc, Steady.now()); if (!caps().coolantTemp) found('coolantTemp', true); }
                },
                statusBattery2: (v) => {
                    const c = FD.soc(v);
                    if (c === null) return;
                    live.soc = c;
                    if (!caps().soc) found('soc', true);
                    const now = Date.now(), last = P.socHist[P.socHist.length - 1];
                    if (!last || Math.abs(now - last[0]) > HOUR) { P.socHist.push([now, c]); P.socHist = P.socHist.slice(-12); save(); }
                },
            }],
            [VEH, {
                statusCarSpeed2: (v) => {
                    const kmh = FD.speed(v), now = Steady.now();
                    if (kmh === null) return;
                    if (lastSpeedT && now - lastSpeedT < 5000 && kmh > 0.5) {
                        const d = kmh * (now - lastSpeedT) / HOUR;
                        P.km += d;
                        // the km the engine ran (T203): a plug-in hybrid's electric km do not age the air filter
                        if (!M.engineKnownOff(live.rpm, live.rpmAt, now)) P.engKm += d;
                        if (Math.random() < 0.02) save();
                    }
                    lastSpeedT = now; live.speed = kmh; live.speedAt = now; join.speed(now, kmh); busc.feed('speed', kmh, now);
                    if (!caps().speed) found('speed', true);
                },
            }],
            [TPMS, {
                // in the car's own units (lib/bus.js, the same for Datalog)
                statusTyrePressure: (v) => {
                    const bar = Bus.tyreBar;
                    const p = { FL: bar(v && v.actualValuePressureTyreFLH), FR: bar(v && v.actualValuePressureTyreFRH),
                        RL: bar(v && v.actualValuePressureTyreRLH), RR: bar(v && v.actualValuePressureTyreRRH) };
                    if (M.WHEELS.every((w) => p[w] == null)) return;
                    live.pressures = p; live.pAt = live.pCastAt = Steady.now(); live.pRead = false;
                    if (!caps().tpms) found('tpms', true);
                    coldReading(p);
                },
                // each tyre's temperature from the same sensors (owner, 2026-12-01 15:35: "zasto u health nema
                // temperature guma?"): in the car's own temperature unit
                statusTyreTemperature: (v) => {
                    const deg = Bus.tyreTemp;
                    const t = { FL: deg(v && v.actualValueTemperatureTyreFLH), FR: deg(v && v.actualValueTemperatureTyreFRH),
                        RL: deg(v && v.actualValueTemperatureTyreRLH), RR: deg(v && v.actualValueTemperatureTyreRRH) };
                    if (M.WHEELS.every((w) => t[w] == null)) return;
                    live.tyreTemps = t; live.tAt = Steady.now();
                },
                // the pressure the car itself asks for on each wheel (I206), as Datalog and HUD read it
                statusTargetTyrePressure: (v) => {
                    const bar = Bus.tyreBar;
                    const t = { FL: bar(v && v.targetPressureTyreFLH), FR: bar(v && v.targetPressureTyreFRH),
                        RL: bar(v && v.targetPressureTyreRLH), RR: bar(v && v.targetPressureTyreRRH) };
                    if (M.WHEELS.every((w) => t[w] == null)) return;
                    live.targets = t; live.tgAt = Steady.now();
                },
            }],
            // the Drive check's outside air and gearbox oil (as Datalog reads them)
            ['de.bmw.infrastructure.EnvironmentalInformation', {
                ExteriorTemperature: (v) => { const c = FD.outside(v); if (c !== null) { live.outside = c; busc.feed('outside', c, Steady.now()); } },
            }],
            ['de.bmw.infrastructure.analytics.BasicDataSet', {
                basicDataSet: (v) => {
                    // a 0, 255 or 65535 the car never filled is no value, never a number on the page (F277, T668)
                    const raw = FD.gearboxRaw(v);
                    if (raw !== null) gearOil.broadcast(raw, live.oil);
                    live.gearbox = gearOil.sure(Steady.now());                         // a car that never fills it: asked in sampleDrive
                },
            }],
        ];
        // re-read as often: the car sends its speed only when it changes, so at a steady speed the km went uncounted (F315)
        const POLL = {}; POLL[TPMS] = 10000; POLL[CDS] = 2000; POLL[VEH] = 1000;
        // every field Health listens to also goes to the Signal Hunter, only while it runs (T201)
        const hunt = new HT.Hunter();
        bg.forEach((b) => {
            const svc = b[0].split('.').pop();
            Object.keys(b[1]).forEach((k) => {
                const f = b[1][k];
                b[1][k] = function (x) { if (hunt.running) { try { hunt.feed(svc + '.' + k, x, Steady.now()); } catch (e) { log.warn('hunter: ' + e); } } return f.apply(this, arguments); };
            });
        });
        Promise.all(bg.map((b) => ctx.signals.watch(b[0], '1', b[1], log, POLL[b[0]] ? { pollMs: POLL[b[0]] } : undefined)))
            .then((all) => log.info('signals: ' + all.map((s) => s.iface.split('.').pop() + (s.error ? ' (' + s.error + ')' : '')).join(', ')))
            .catch((e) => log.warn('signals: ' + e));

        /** One cold tyre reading a day: parked for hours, or the coolant still cold, standing still. */
        function coldReading(p) {
            const now = Date.now(), parked = parkedNow();
            const cold = parked || (live.coolant != null && live.coolant < 35);
            if (!cold || live.speed > 0.5) return;
            const day = Math.floor(now / DAY);
            M.WHEELS.forEach((w) => {
                if (p[w] == null) return;
                const a = P.cold[w] = P.cold[w] || [];
                if (a.length && Math.floor(a[a.length - 1][0] / DAY) === day) return;
                a.push([now, Math.round(p[w] * 1000) / 1000]);
                P.cold[w] = a.slice(-28);
            });
            save();
        }

        /** The warm-up of this drive (oil, coolant every 30 s for 10 min) and the start dip, when the screen shows. */
        let warmTimer = null;
        function engineStarted(goOn) {
            if (startProbe) startProbe.started = Steady.now();
            if (goOn) return;          // the same drive: its warm-up stays
            const w = P.warm = { when: 'today', at: Date.now(), oil: [], coolant: [], minutes: 10 };
            const from = Steady.now();
            clearInterval(warmTimer);
            const take = () => {
                if (live.oil != null) w.oil.push(live.oil);
                if (live.coolant != null) w.coolant.push(live.coolant);
                if (w.oil.length > 20 || Steady.now() - from > 10.5 * 60000) { clearInterval(warmTimer); warmTimer = null; save(); }
            };
            take();
            warmTimer = setInterval(safe('warm-up', take), 30000);
        }

        /* ---------- while the screen is shown ---------- */
        let fg = null, ccMaster = false, ccMenu = null, ccTimer = null;
        const ccSince = new Map();
        /** The cluster's own message list, while the head unit's Check Control service has said nothing. */
        function fromMenu() {
            if (ccTimer) { clearTimeout(ccTimer); ccTimer = null; }
            if (ccMaster || !ccMenu || !fg) return;
            const on = M.ccStayed(ccMenu, ccSince, Steady.now());
            live.ccOn = new Map(on.map((k) => [k, { ccmId: k }]));
            // the first message still too new to tell a hint from a warning: not heard yet, rather than clear
            if (on.length || !ccMenu.length || live.cc !== null) live.cc = on.length;
            found('cc', true); changed();
            if (on.length < ccMenu.length) ccTimer = setTimeout(safe('check control', fromMenu), 5000);
        }
        function watchShown(on) {
            if (on && !fg) {
                const walk = (o, fn) => {
                    if (!o || typeof o !== 'object') return;
                    if (Array.isArray(o)) { o.forEach((x) => walk(x, fn)); return; }
                    fn(o);
                    Object.keys(o).forEach((k) => { if (o[k] && typeof o[k] === 'object') walk(o[k], fn); });
                };
                const names = (v) => walk(v, (o) => {
                    const id = o.cCIdentifer !== undefined ? o.cCIdentifer : o.cCIdentifier, nm = o.cCShortName || o.cCName;
                    if (id !== undefined && nm) { live.ccNames.set(id, String(nm)); found('cc', true); changed(); }
                });
                const find = (v, key) => {
                    if (!v || typeof v !== 'object') return null;
                    if (key in v) return v;
                    for (const k of Object.keys(v)) { const r = find(v[k], key); if (r) return r; }
                    return null;
                };
                const txt = (x) => String(x == null ? '' : x).replace(/[\x00-\x1f\x7f]/g, '').trim();
                fg = Promise.all([
                    ctx.signals.watch(KOMBI, '1', {
                        ccList: names, newCCMessage: names,
                        cbsDataServiceList: (v) => {
                            // a list, a struct around one, one item alone or an object of items; anything else is none
                            const inner = Array.isArray(v) ? v : (v && typeof v === 'object' && (v.cbsDataServiceList || v.value)) || v;
                            const arr = Array.isArray(inner) ? inner
                                : (inner && typeof inner === 'object') ? ('cBSIdentifier' in inner ? [inner] : Object.values(inner)) : [];
                            const list = arr.map((e) => {
                                const s = find(e, 'cBSIdentifier') || {};
                                return { id: s.cBSIdentifier, name: txt(s.cBSServcieName || s.cBSServiceName), way: txt(s.cBSServiceWay), date: txt(s.cBSServiceDate), colour: s.cBSColor };
                            }).filter((e) => e.id !== undefined);
                            serviceSeen(list);
                            if (list.length) found('cbs', true);
                            live.cbs = list; changed();
                        },
                    }, log, { pollMs: 60000 }),
                    ctx.signals.watch(CCM, '1', {
                        basicList: (v) => {
                            if (!ccMaster) { ccMaster = true; live.ccOn.clear(); }
                            walk(v, (o) => {
                                if (o.ccmId === undefined) return;
                                if (o.activeState === 'AKTIV' || o.activeState === 0) live.ccOn.set(o.ccmId, o); else live.ccOn.delete(o.ccmId);
                            });
                            // the list answered (empty or not): this car has Check Control
                            live.cc = live.ccOn.size; found('cc', true); changed();
                        },
                    }, log),
                    ctx.signals.watch('de.bmw.infotainment.KombiIF', '1', {
                        statusMenuCCMessage: (v) => { ccMenu = M.ccListed(v); fromMenu(); },
                    }, log),
                ]);
            } else if (!on && fg) {
                const f = fg; fg = null;
                f.then((l) => Promise.all(l.map((w) => w && w.shutdown && w.shutdown()))).catch(() => {});
            }
        }
        /** A service item whose distance or date jumped up: it was done (by us or a workshop). */
        function serviceSeen(list) {
            const before = P.cbsLast || {}, now = {};
            M.cbsItems(list, Date.now()).forEach((it) => {
                now[it.id] = it.frac;
                if (before[it.id] != null && it.frac != null && it.frac - before[it.id] > 0.3) change('ok', it.name + ' service done');
            });
            P.cbsLast = now; save();
        }

        /* ---------- scans and reads (only while shown) ---------- */
        /** must: units whose fault memory has to be asked again when they missed the question (the ones just cleared). */
        async function scan(must) {
            if (reading || useDemo()) return;
            let done = false;                    // the units answered this very scan
            reading = true; faultMsg = 'Reading the fault memories...'; faultMsgColor = 'info'; changed();
            try {
                await getLink();
                const units = new Map();
                let permRead = false;            // the permanent faults were answered in this scan
                const take = (res, mem) => res.replies.forEach((uds, addr) => {
                    const p = M.parseDtcReply(uds, res.params, mem);
                    const u = units.get(addr) || { addr: addr, dtcs: [], read: false, readInfo: false };
                    if (mem === 'fault' && p.ok) u.read = true;      // only this says what faults it holds (model addScan)
                    if (mem === 'info' && p.ok) u.readInfo = true;
                    p.dtcs.forEach((d) => u.dtcs.push(d));
                    units.set(addr, u);
                });
                const fm = await link.readMemory('fault', M.FAULT_MASK);
                take(fm, 'fault');
                // a unit that was busy, or silent though the last scan read it, is asked once more on its own; one that has
                // no such memory (11, 12) is not
                if (units.size) {
                    const none = (a) => { const r = fm.replies.get(a); return !!r && r[0] === 0x7F && (r[2] === 0x11 || r[2] === 0x12); };
                    const again = (must || []).concat(P.log.units || [], Array.from(units.keys()))
                        .filter((a, i, all) => all.indexOf(a) === i && !(units.get(a) || {}).read && !none(a));
                    for (const a of again.slice(0, Math.max(6, (must || []).length))) {
                        if (!shown) break;
                        try {
                            const r = await link.readFaultsOf(a, M.FAULT_MASK);
                            if (r) take({ params: fm.params, replies: new Map([[a, r]]) }, 'fault');
                        } catch (e) { log.warn('fault memory of ' + a.toString(16) + ': ' + e); }
                    }
                }
                if (units.size > 0) found('faults', true);      // no reply at all proves nothing (F111)
                // the info memory and permanent faults only where the car answered them before, or has not been asked yet
                if (shown && caps().info !== false) {
                    try {
                        const im = await link.readMemory('info', 0x0C);
                        let ok = false;
                        im.replies.forEach((u) => { if (u && u[0] === 0x59) ok = true; });
                        take(im, 'info');
                        if (ok) found('info', true);
                        else if (im.replies.size > 0 && Array.from(im.replies.values()).every(refusal)) found('info', false);
                    } catch (e) { log.warn('info memory: ' + e); }
                }
                if (shown && caps().perm !== false) {
                    try {
                        const pr = await link.readPermanent(), perm = M.parsePermanent(pr);
                        permRead = perm.ok;
                        if (perm.ok) found('perm', true); else if (refusal(pr)) found('perm', false);
                        if (perm.ok) { const u = units.get(ENGINE) || { addr: ENGINE, dtcs: [], read: false }; perm.dtcs.forEach((d) => u.dtcs.push(d)); units.set(ENGINE, u); }
                    } catch (e) { log.warn('permanent faults: ' + e); }
                }
                // no unit answered (ignition off): nothing was checked, which is not a car without faults (null, not an empty list)
                done = units.size > 0;
                live.units = units.size ? Array.from(units.values()) : null;
                lastScanAt = units.size ? Steady.now() : null;      // every scan, a tapped one too
                if (done) { ranSinceScan = live.rpm > 0 && !engineStopped(); scanCar = carState; }
                if (done) P.lastScan = { t: Date.now(), on: live.rpm > 0 && !engineStopped() ? true : engineStopped() ? false : null };
                const hadScan = !!P.log.lastAt;
                const added = !live.units ? [] : M.addScan(P.log, { at: Date.now(), km: null, units: live.units, perm: permRead });
                added.forEach((e) => {
                    const s = P.seen[e.code] = P.seen[e.code] || { count: 0 };
                    if (e.kind === 'first' || e.kind === 'again') { s.count++; s.last = e.t; }
                    const what = T.faultShort(e.code, false, e.addr);
                    if (e.kind === 'first') change('warm', what + ' fault stored');
                    if (e.kind === 'gone') change('ok', what + ' fault gone by itself');
                    if (e.kind === 'cleared') change('info', what + ' fault cleared');
                });
                const since = M.scanSummary(added, hadScan);
                faultMsg = live.units ? since || (ranSinceScan ? 'Read with the engine running. Before you clear: engine off, ignition on, then Read again.' : '') : 'No unit answered: ignition on?';
                faultMsgColor = live.units ? (since ? 'info' : null) : 'warm';
                save();
            } catch (e) {
                faultMsg = 'Scan failed: ' + (e.message || e); faultMsgColor = 'bad';
                log.warn('scan: ' + e);
            }
            reading = false; changed();
            return done;
        }
        const u16 = (r) => (r && r[0] === 0x62 && r.length >= 5 ? (r[3] << 8) | r[4] : null);
        const u32 = (r, at) => (r && r[0] === 0x62 && r.length >= 3 + at + 4 ? ((r[3 + at] << 24) | (r[4 + at] << 16) | (r[5 + at] << 8) | r[6 + at]) >>> 0 : null);
        /** Where this car's 12 V voltage comes from, found once and kept per car. */
        let voltsOf = null, voltsCar = null, vinDone = false, vinTries = 0;
        const batt = new BR.BattRead();
        const volts = () => {
            if (!voltsOf || voltsCar !== P.carKey) { voltsCar = P.carKey; voltsOf = new Volts.Volts({ saved: caps().voltSource, confirm: 1 }); }
            return voltsOf;
        };
        /** Health's own 12 V read, for lib/battshare.js: { volts, source } (T709). */
        const ownVolts = async () => {
            const v = await volts().read((unit, did) => reader.read(unit, [did]).then((o) => (link.shown ? o[did] : undefined)));
            return { volts: v, source: v != null && volts().source ? volts().source.id : null };
        };
        /*
         * Tyres by a read (I313, T380): only while the screen is shown, only when the car sent no tyre pressures for
         * 150 s, at most every 2 min, 22 DC98 to DC9B from the brake unit (fields.js). The same reply holds what is left
         * of each sensor's battery, which no car sends by itself: with the pressures there it is read every 30 min for
         * that alone. A cold sensor says less than it has, so the most it said since the start is shown. Not asked again
         * on this car once the unit itself said it has no such value (F111); a missed read is no proof.
         */
        const RDC_STALE_MS = 150000, RDC_EVERY_MS = 120000, RDC_LIFE_MS = 30 * 60000, RDC_LIFE_AGAIN_MS = 10 * 60000;
        let rdcAt = 0, lifeTry = 0;
        async function readRdc() {
            const now = Steady.now();
            if (caps().rdc === false || now - rdcAt < RDC_EVERY_MS) return;
            if (live.pCastAt && now - live.pCastAt < RDC_STALE_MS && lifeTry && now - lifeTry < (live.tyreLife ? RDC_LIFE_MS : RDC_LIFE_AGAIN_MS)) return;
            rdcAt = lifeTry = now;
            const dids = FD.RDC_DIDS;
            const got = await reader.read(FD.RDC, dids);
            if (!link.shown) return;
            const t = FD.rdcTyres(got);
            if (t) {
                if (!caps().rdc) found('rdc', true);
                const was = live.tyreLife || {}, life = {};
                M.WHEELS.forEach((w) => { life[w] = t.life[w] == null ? (was[w] == null ? null : was[w]) : Math.max(t.life[w], was[w] || 0); });
                live.tyreLife = life;
                if (live.pCastAt && Steady.now() - live.pCastAt < RDC_STALE_MS) return;   // the car spoke meanwhile
                const at = Steady.now();
                live.pressures = t.pressures; live.pAt = at; live.pRead = true;
                if (M.WHEELS.some((w) => t.temps[w] != null)) { live.tyreTemps = t.temps; live.tAt = at; }
                if (M.WHEELS.some((w) => t.targets[w] != null)) { live.targets = t.targets; live.tgAt = at; }
                coldReading(t.pressures);
            } else if (dids.every((d) => reader.none(FD.RDC, d))) found('rdc', false);
        }
        /** The engine unit's values: 12 V voltage (a resting one after the car slept), oil level, oil and spark plug km. */
        async function readEngine() {
            if (useDemo() || !shown) return;
            await getLink();
            try {
                /*
                 * The VIN from the engine and the body unit, once per start (I271, F256): a head unit moved to another car
                 * reads the new one; a start where neither answered asks again, up to three times. When the two differ
                 * (a unit from another car) Health keeps the car it had, takes neither, and the change list says so once.
                 */
                if (!vinDone && vinTries < 3) {
                    vinTries++;
                    const read = (unit) => link.read(unit, 0xF190).then(M.vinOf, () => null);
                    const pick = M.vinPick(await read(ENGINE), await read(BODY));
                    if (pick.mismatch) {
                        vinDone = true;
                        if (!P.vinMismatch) { P.vinMismatch = true; change('warm', 'The engine unit and the body unit report different VINs: one of them may come from another car'); }
                    } else if (pick.vin) {
                        vinDone = true; P.vinMismatch = false;
                        if (pick.vin !== P.carKey) {
                            // a new car (or the first time the VIN is read): keep what was found so far for it
                            if (P.carKey === 'car' && P.caps.car) { P.caps[pick.vin] = Object.assign(P.caps[pick.vin] || {}, P.caps.car); delete P.caps.car; }
                            P.carKey = pick.vin;
                        }
                        save();
                    }
                }
                // oil level, oil and plug km in one round (lib/reads.js); not asked once the car did not answer
                const want = [['oilLevel', 0x5811], ['oilKm', 0x4404], ['plugKm', 0x4163]].filter((q) => caps()[q[0]] !== false);
                const got = await reader.read(ENGINE, want.map((q) => q[1]));
                // the 12 V voltage, from whichever unit of this car has it (lib/volts.js); one of our apps' reading of the
                // last 3 s first, the car asked only when no other of our apps is asking (lib/battshare.js, T709)
                const br = await batt.read(['volts'], () => ownVolts());
                const v = br.volts;
                // "not on this car" only from the unit's confirmed refusal, never from a missed read (F111)
                if (v != null) found('volts', true); else if (br.own && volts().none) found('volts', false);
                const parked = parkedNow();
                if (v != null) {
                    live.voltsAt = Steady.now(); live.voltsOff = engineStopped();
                    if (br.own && volts().source && caps().voltSource !== volts().source.id) { caps().voltSource = volts().source.id; save(); }
                    live.volts = v;
                    if (engineStopped() && parked && settings.get('nightly') !== 'off') restReading(live.volts);
                }
                const ask = (k, did) => (caps()[k] === false ? null : got[did] || null);
                const oil = ask('oilLevel', 0x5811);
                if (oil && oil[0] === 0x62 && oil.length >= 4 && oil[3] !== 255) found('oilLevel', true); else if (reader.none(ENGINE, 0x5811)) found('oilLevel', false);
                if (oil && oil[0] === 0x62 && oil.length >= 4 && oil[3] !== 255) live.oilCl = oil[3];
                const okr = ask('oilKm', 0x4404), ok = u16(okr);
                if (ok != null) found('oilKm', true); else if (reader.none(ENGINE, 0x4404)) found('oilKm', false);
                if (ok != null) live.oilKm = ok * 10;
                const pk = u32(ask('plugKm', 0x4163), 6);
                if (pk != null && pk < 1000000) found('plugKm', true); else if (reader.none(ENGINE, 0x4163)) found('plugKm', false);
                if (pk != null && pk < 1000000) live.plugKm = pk;
                await readRdc();
                // which service items the cluster knows how to reset (22 10 02, a read): only those get a Reset
                if (caps().cbs && !caps().cbsIds) {
                    const r = await link.cbsResettable();
                    if (r && r[0] === 0x62) { const ids = []; for (let i = 3; i + 3 <= r.length; i += 3) ids.push(r[i]); caps().cbsIds = ids; save(); }
                }
            } catch (e) { log.warn('engine values: ' + e); }
            changed();
        }
        /** OBD readiness (I22), read only through ReadOnlyDiag, only while the Faults page is shown: PID 01 and, when the
         * car answers it, PID 41. What changed since the last read goes to History. */
        async function readReadiness() {
            if (useDemo() || !shown || V.page !== 1 || readingReady || caps().readiness === false) return;
            readingReady = true;
            try {
                await getLink();
                const raw01 = await link.readReadiness(0x01), r01 = M.parseReadiness(raw01, 0x01);
                if (r01.ok) found('readiness', true); else if (refusal(raw01)) found('readiness', false);
                if (!r01.ok) return;
                let r41 = null;
                if (caps().readinessDrive !== false) {
                    const raw41 = await link.readReadiness(0x41);
                    r41 = M.parseReadiness(raw41, 0x41, r01.engine);
                    if (r41.ok) found('readinessDrive', true); else if (refusal(raw41)) found('readinessDrive', false);
                }
                // km and minutes (warm-ups where there is no km) since the last clear: they say whether a clear went through (owner 2026-12-23)
                const since = {};
                for (const c of SINCE_CLEAR) {
                    if (noSince[c[1]] || (c[0] === 'warm' && since.km != null)) continue;
                    const raw = await link.readSinceClear(c[1]), v = M.parseSinceClear(raw, c[1]);
                    if (v != null) since[c[0]] = v; else if (refusal(raw)) noSince[c[1]] = true;
                }
                P.obd = { r01: r01, r41: r41 && r41.ok ? r41 : null, since: Object.keys(since).length ? since : null, at: Date.now() };
                const now = M.readiness(r01, r41);
                M.readinessChanges(P.readyLast, now).forEach((c) => change(c.kind, c.text));
                P.readyLast = { mil: now.mil, rows: now.rows.map((r) => ({ key: r.key, complete: r.complete })), ready: now.ready, total: now.total };
                save();
            } catch (e) { log.warn('readiness: ' + e); } finally { readingReady = false; changed(); }
        }
        const SINCE_CLEAR = [['km', 0x31], ['min', 0x4E], ['warm', 0x30]], noSince = {};     // noSince: a count this engine unit refuses, until Health starts again
        let readingReady = false, readyTimer = null;
        /*
         * The car's odometer (I201, T269): OBD 01 A6 from the engine unit, read only, now and once a minute while the
         * Service page is shown, after the cluster's own (22 D122). ODO_REFUSED refusals and a source is not asked
         * again until Health starts again.
         */
        const odoRefused = { cluster: 0, engine: 0 };
        let odoState = null, readingOdo = false, odoTimer = null;
        async function readOdometer() {
            const order = M.odoOrder(P.odo && P.odo.src).filter((src) => odoRefused[src] < M.ODO_REFUSED);
            if (useDemo() || !shown || V.page !== 3 || readingOdo || !order.length) return;
            readingOdo = true;
            try {
                await getLink();
                // the cluster's own odometer first (I313, T380), then OBD 01 A6; the one that answered is asked first next time
                for (let i = 0; i < order.length; i++) {
                    const src = order[i], raw = src === 'cluster' ? await link.clusterOdometer() : await link.readOdometer();
                    const km = src === 'cluster' ? M.parseClusterOdometer(raw) : M.parseOdometer(raw);
                    if (km != null) { P.odo = { km: km, at: Date.now(), counted: P.km, src: src }; if (!P.odo0 || P.odo0.km > km) P.odo0 = { km: km, at: P.odo.at }; odoState = null; odoRefused[src] = 0; save(); return; }
                    if (refusal(raw)) odoRefused[src]++;
                }
                odoState = M.ODO_SOURCES.every((src) => odoRefused[src] >= M.ODO_REFUSED) ? 'unsupported' : 'error';
            } catch (e) { odoState = 'error'; log.warn('odometer: ' + e); } finally { readingOdo = false; changed(); }
        }
        function watchOdometer() {
            const on = shown && V.page === 3;
            if (on && !odoTimer) { readOdometer(); odoTimer = setInterval(safe('odometer', readOdometer), 60000); }
            if (!on && odoTimer) { clearInterval(odoTimer); odoTimer = null; }
        }
        /** The odometer line with its source and quality, as the Done today and Modifications dialogs show it. */
        const odoLine = () => (useDemo() ? M.odoReading({ km: 48212.4, at: Date.now() - 30000, counted: 0 }, 0, null, Date.now(), settings.get('units'))
            : M.odoReading(P.odo, P.km, odoState, Date.now(), settings.get('units')));
        /** The odometer to write into a log entry: only a reading from the car of the last few minutes. */
        const odoNow = () => (P.odo && Date.now() - P.odo.at < M.ODO_LIVE_MS ? P.odo.km : null);

        /* ---------- the engine (lib/engine.js) and the Engine page's per-cylinder values ---------- */
        const engineStore = E.fileStore(fs, path.join(ctx.dataDir, 'engine.json'));
        let detector = null;
        const eng = { cyl: { misfire: {}, rough: {}, ignition: {} } };
        const demoCar = () => E.demoCar(settings.get('demoCar'));
        const engineNow = () => (useDemo() ? demoCar() : E.profile(detector ? detector.facts : engineStore.get() || {}));
        let readingEngine = false, engineValTimer = null, railMisses = 0, railSeen = false, railDidAt = null;
        /*
         * Which unit answers (lib/live.js, T51): a value is taken as "this car has none" only from a unit that answers
         * (a refusal is an answer), never from one that is asleep or went quiet (before, an engine unit asleep when
         * Health opened took the Engine page away for good on that car). A quiet unit is named on the Engine page and
         * asked again with one read every few seconds, not with every value.
         *
         * Every engine read goes through one batched reader (lib/reads.js, F110, made with the link above): it learns
         * each value's reply length and then asks up to eight of one unit in one request, so a page of 30 values takes
         * a handful of requests, not 30. Each request still counts for the quiet-unit rule (unitWatch) and the unit's
         * timing (T55, plaus).
         */
        /** One round of these reads ([{ addr, did }]) at once: { addr: { did: reply or null } }. */
        async function readAll(list) {
            const by = {};
            list.forEach((r) => { (by[r.addr] = by[r.addr] || []).push(r.did); });
            const addrs = Object.keys(by).map(Number), out = {};
            const got = await Promise.all(addrs.map((a) => reader.read(a, by[a])));
            addrs.forEach((a, i) => { out[a] = got[i]; });
            return out;
        }
        const replyOf = (got, addr, did) => (got[addr] && got[addr][did]) || null;
        /** Temperatures and pressures in the sentences as the shared Units setting shows them. */
        const unitFmt = () => {
            const u = UN.of(settings.get('units'));
            return { temp: (c) => Math.round(u.temp(c)) + ' ' + u.tempU, press: (b) => u.press(b).toFixed(u.pressD) + ' ' + u.pressU,
                pressN: (b, d) => u.press(b).toFixed(d) + ' ' + u.pressU };
        };
        /*
         * Every petrol engine unit is asked for the standard monitors first (monitors.js): the misfires of this drive, a
         * count that only goes up. The way that worked is kept for this car (caps misfireWay) and BMW's own counters,
         * which fall back by themselves, are then not asked; they stay for a unit without the monitors. monNew: the last
         * counts not yet in a Drive check sample, whichever page read them.
         */
        let mon = null, monCar = null, monNew = null;
        const cylReads = (p, c) => M.cylinderReads(p).filter((r) => (r.kind === 'misfire' && c.misfireWay ? false : c[r.kind] !== false));
        function monWay(w) {
            if (w) caps().misfireWay = w; else delete caps().misfireWay;
            eng.cyl.misfire = {};           // the two counts are never shown as one
            save();
            log.info('misfires: ' + (w ? 'from the standard monitors, ' + w : 'the standard monitors stopped answering'));
        }
        async function readMonitors(p) {
            const c = caps(), el = link.engineLink && link.engineLink();
            if (p.diesel || p.engine === false || !el || quietNow(0x12)) return;
            if (!mon || monCar !== P.carKey) {
                monCar = P.carKey;
                mon = new MON.MisfireMonitors({ way: c.misfireWay, onWay: monWay,
                    // the unit takes longer over service 06 than over the others
                    ask: (addr, sid, data, ok) => el.physical(addr, sid, data, sid === 0x06 ? 4000 : 1500, ok).catch(() => null) });
            }
            const got = await mon.read(p.cylinders, p.units, Steady.now());
            if (!got) return;
            monNew = { at: Steady.now(), counts: got, engineOn: mon.engineOn };
            got.forEach((v, i) => { if (v !== null) eng.cyl.misfire[i + 1] = v; });
        }
        /*
         * The lowest and highest of this drive, the knock per cylinder and the fuel trims (knocks.js), fed by both rounds
         * below, only while the engine runs. On a V8 each engine unit has its own mean knock (554C) for its own bank.
         */
        const seen = new KN.DriveMemory();
        let trims = null, trimCar = null;
        const engineTurns = () => live.rpm > 400 && Steady.now() - live.rpmAt < 5000;
        const knock2 = (p, c) => (p.knock && p.units === 2 && c.knock !== false ? [{ addr: 0x13, did: M.ENGINE_DIDS.knock.did }] : []);
        /** The fuel trims of this round into eng and vals (standard OBD, read only); a diesel has no such trim to show. */
        async function readTrims(p, c, vals) {
            const el = link.engineLink && link.engineLink();
            if (p.diesel || p.engine === false || !el || c.trim === false || !engineTurns() || quietNow(0x12)) return;
            if (!trims || trimCar !== P.carKey) {
                trimCar = P.carKey;
                trims = new KN.FuelTrims((pid) => el.physical(0x12, 0x01, [pid], 1500, (x) => (x[0] === 0x41 && x[1] === pid) || (x[0] === 0x7F && x[1] === 0x01)).catch(() => null));
            }
            const got = await trims.read(Steady.now());
            if (got === null) { found('trim', false); return; }
            Object.keys(got).forEach((k) => { eng[k] = vals[k] = got[k]; if (!c.trim) found('trim', true); });
        }
        /** One finished round: vals as read, cyl { rough, ignition } as read, and bank 2's own mean where there is one. */
        function remember(p, vals, cyl, got) {
            if (!engineTurns()) return;
            const K = M.ENGINE_DIDS.knock, two = p.units === 2, m2 = two ? M.decodeNum(K, K.did, replyOf(got, 0x13, K.did)) : null;
            const banks = p.knock && vals.knock != null ? E.cylinderBanks(p).map((b, i) => ({ cylinders: b.cylinders, mean: two && i ? m2 : vals.knock })) : [];
            seen.feed(vals, cyl, banks);
        }
        const quietNow = (addr) => unitWatch.quiet(addr, Steady.now());
        /** Reads the Engine page's values (cylinders sized by this engine, model.js cylinderReads) while it is shown. */
        async function readEngineValues() {
            if (useDemo() || !shown || (V.page !== 8 && !probing) || readingEngine) return;
            readingEngine = true;
            try {
                await getLink();
                const el = link.engineLink && link.engineLink();
                if (el && !detector) detector = new E.Detector(el, engineStore, log);
                if (detector && !detector.known()) await detector.run();
                const p = engineNow(), c = caps();
                // the whole page in one round (lib/reads.js): a quiet unit is asked with one probe, not one per value
                const cyl = cylReads(p, c);
                const keys = Object.keys(M.ENGINE_DIDS).filter((k) => c[M.ENGINE_DIDS[k].cap || k] !== false && !(k === 'knock' && !p.knock));
                const got = await readAll(cyl.concat(keys.map((k) => ({ addr: 0x12, did: M.ENGINE_DIDS[k].did })), knock2(p, c)));
                const vals = {}, per = { rough: {}, ignition: {} };
                if (!shown || (V.page !== 8 && !probing)) return;
                for (const r of cyl) {
                    const v = M.decodeNum(M.CYL_FMT[r.kind], r.did, replyOf(got, r.addr, r.did));
                    if (v != null) { eng.cyl[r.kind][r.cyl] = v; if (per[r.kind]) per[r.kind][r.cyl] = v; if (!c[r.kind]) found(r.kind, true); }
                    else if (r.cyl === 1 && r.addr === 0x12 && c[r.kind] !== true && reader.none(0x12, r.did)) found(r.kind, false);
                }
                for (const k of keys) {
                    const d = M.ENGINE_DIDS[k], cap = d.cap || k;
                    let v = M.decodeNum(d, d.did, replyOf(got, 0x12, d.did)), no = reader.none(0x12, d.did);
                    if (v != null && k === 'rail') railDidAt = Steady.now();
                    else if (v == null && k === 'rail' && el && M.pinned(railDidAt, Steady.now())) no = false;    // a miss, not the OBD form (F223)
                    else if (v == null && k === 'rail' && el) {
                        // the standard OBD form (01 23: rail pressure, kPa x 10), as diesels report it
                        // (three times without an answer: not asked again until the next start, unless it answered before:
                        // a unit quiet for a moment on the road is asked again)
                        const r = railMisses >= 3 && !railSeen ? null : await el.physical(0x12, 0x01, [0x23], 1500, (x) => (x[0] === 0x41 && x[1] === 0x23) || (x[0] === 0x7F && x[1] === 0x01)).catch(() => null);
                        if (r && r[0] === 0x41 && r.length >= 4) { v = ((r[2] << 8) | r[3]) * 10 / 100; railSeen = true; }
                        railMisses = r ? 0 : railMisses + 1;
                        no = no && Reads.none(r);          // neither form
                    }
                    if (v != null) { eng[k] = vals[k] = v; if (!c[cap]) found(cap, true); } else if (c[cap] !== true && k !== 'vanosEx' && no) found(cap, false);
                }
                await readTrims(p, c, vals);
                remember(p, vals, per, got);
                await readMonitors(p);
            } catch (e) { log.warn('engine page: ' + e); } finally { readingEngine = false; changed(); }
        }
        /* ---------- the Drive check (T35): while the car drives and Health is open ---------- */
        /*
         * Every 3 s with the engine running: a sample of everything the checks compare, read only: the broadcast values
         * (revs, temperatures, speed, outside, gearbox, tyres) and the engine unit's (per cylinder, knock, camshafts,
         * mixture, fuel pressure, load, the air and boost with its target). What the engine unit does not answer is
         * not asked again on this car (caps). At the engine's stop the drive's findings and what it learned are kept.
         */
        const misfires = new ML.MisfireLog(P.misfires);
        // what happened to the engine, one after the other, with the seconds before it (events.js; owner 2026-12-11)
        const evlog = new EV.EventLog(P.events);
        let dc = new DC.DriveCheck({ cylinders: 0, learned: P.dcLearned }), dcStart = null, readingDrive = false;
        const DRIVE_DIDS = M.DRIVE_DIDS;       // with the targets of the camshafts, mixture and fuel pressure (F199)
        async function sampleDrive() {
            if (useDemo() || !shown || readingDrive || readingEngine || !(live.rpm > 400)) return;
            readingDrive = true;
            const x = { t: Steady.now(), rpm: live.rpm, coolant: live.coolant, oil: live.oil, speed: live.speed, outside: live.outside, gearbox: live.gearbox, volts: live.volts, gear: live.gear };
            try {
                await getLink();
                await gearOil.poll((unit, did) => reader.read(unit, [did]).then((o) => (link.shown ? o[did] : undefined)), Steady.now());
                live.gearbox = x.gearbox = gearOil.sure(Steady.now());
                const p = engineNow(), c = caps(), dcap = P.dcCaps = P.dcCaps || {};
                if (p.cylinders && !dc.cylinders) dc.cylinders = p.cylinders;
                const per = { misfire: [], rough: [], ignition: [] };
                // the whole sample in one round (lib/reads.js): a few shared requests instead of one per value
                await readMonitors(p);
                const cyl = cylReads(p, c);
                const keys = Object.keys(M.ENGINE_DIDS).filter((k) => c[M.ENGINE_DIDS[k].cap || k] !== false && !(k === 'knock' && !p.knock));
                const dkeys = Object.keys(DRIVE_DIDS).filter((k) => dcap[k] !== false && !(DRIVE_DIDS[k].needs && c[DRIVE_DIDS[k].needs] === false));
                const got = await readAll(cyl.concat(keys.map((k) => ({ addr: 0x12, did: M.ENGINE_DIDS[k].did })),
                    dkeys.map((k) => ({ addr: 0x12, did: DRIVE_DIDS[k].did })), knock2(p, c)));
                if (!shown) return;
                const vals = {}, cylNow = { rough: {}, ignition: {} };
                for (const r of cyl) {
                    const v = M.decodeNum(M.CYL_FMT[r.kind], r.did, replyOf(got, r.addr, r.did));
                    if (v != null) { per[r.kind][r.cyl - 1] = v; eng.cyl[r.kind][r.cyl] = v; if (cylNow[r.kind]) cylNow[r.kind][r.cyl] = v; }
                }
                if (c.misfireWay) {
                    const fresh = monNew && x.t - monNew.at < 10000;
                    per.misfire = fresh ? monNew.counts : [];
                    x.misfireWay = 'drive'; x.engineOn = fresh ? monNew.engineOn : null;
                }
                monNew = null;
                x.misfire = per.misfire; x.rough = per.rough; x.ignition = per.ignition;
                for (const k of keys) {
                    const d = M.ENGINE_DIDS[k];
                    const v = M.decodeNum(d, d.did, replyOf(got, 0x12, d.did));
                    if (v != null) { x[k] = v; eng[k] = vals[k] = v; }
                }
                for (const k of dkeys) {
                    const v = M.decodeNum(DRIVE_DIDS[k], DRIVE_DIDS[k].did, replyOf(got, 0x12, DRIVE_DIDS[k].did));
                    // "this car has none" only from the engine unit's own confirmed refusal (F111), never a missed read
                    if (v != null) { x[k] = v; dcap[k] = true; } else if (dcap[k] !== true && reader.none(0x12, DRIVE_DIDS[k].did)) dcap[k] = false;
                }
                await readTrims(p, c, vals);
                remember(p, vals, cylNow, got);
                if (x.manifold != null && x.ambient != null) x.boost = x.manifold - x.ambient;
                else if (bus.get('boost') != null) x.boost = bus.get('boost');     // what the car pushes by itself (lib/bus.js)
                if (x.boostTargetAbs != null && x.ambient != null && x.boostTargetAbs > x.ambient) x.boostTarget = x.boostTargetAbs - x.ambient;
                const pr = live.pressures || {};
                if (Steady.now() - live.pAt < 60000) x.tyres = M.WHEELS.map((w) => pr[w]);
                if (dcStart == null) dcStart = x.t;
                dc.units = UN.of(settings.get('units'));      // its words in the driver's Units (T524)
                dc.feed(x);
                x.drive = dcStart;
                if (misfires.feed(x)) { P.misfires = misfires.save(); save(); }
                evlog.diesel = !!p.diesel;
                if (evlog.feed(x)) { P.events = evlog.save(); save(); }
                plaus.feed(x, p, unitFmt());
            } catch (e) { log.warn('drive check: ' + e); } finally { readingDrive = false; changed(); }
        }
        /**
         * The engine stopped (at): the drive's findings into the list (newest first, ten kept), what was learned kept.
         * While the same drive goes on (a hybrid, start-stop, T47) its entry is updated, each finding told once.
         */
        let dcSaid = {};
        function keepDrive(at) {
            P.busLearned = busc.learned();
            if (dc.n < 20) return;
            const f = dc.findings();
            const entry = { start: dcStart, at: at, minutes: Math.round((at - (dcStart || at)) / 60000), readings: dc.n,
                findings: f.map((q) => ({ check: q.check, words: q.words, evidence: q.evidence }))
                    .concat(busc.found(unitFmt()).map((q) => ({ check: 'bus|' + q.key, words: q.words, evidence: '' }))) };
            if (P.dcDrives[0] && dcStart != null && P.dcDrives[0].start === dcStart) P.dcDrives[0] = entry;
            else P.dcDrives.unshift(entry);
            P.dcDrives = P.dcDrives.slice(0, 10);
            P.dcLearned = dc.learned();
            entry.findings.forEach((q) => { if (!dcSaid[q.words]) { dcSaid[q.words] = true; change('warm', q.words); } });
            log.info('drive check: ' + dc.n + ' readings, ' + f.length + ' findings');
        }
        /** A new drive: a fresh Drive check from what was learned. */
        function newDrive() { dc = new DC.DriveCheck({ cylinders: 0, learned: P.dcLearned }); dcStart = null; dcSaid = {}; monNew = null; plaus.clear(); busc.clear(); seen.reset(); }
        setInterval(safe('drive check', sampleDrive), 3000);

        /** Once a start, after the first engine read: which Engine page values this car answers (the page shows only then). */
        let engineProbed = false, probing = false;
        async function probeEngine() {
            if (engineProbed || useDemo() || !shown) return;
            engineProbed = true;
            // readEngineValues reads only while the Engine page is shown, or once for the caps: the page itself is never
            // switched for it (it showed Engine for a moment and went back, owner 2026-12-09 04:38)
            probing = true;
            try { await readEngineValues(); } finally { probing = false; }
        }
        /** Every second while the Engine page is shown (a few shared requests, lib/reads.js); stops when it is left. Also once at start, for the page to appear. */
        function watchEngine() {
            const on = shown && V.page === 8;
            if (on && !engineValTimer) { readEngineValues(); engineValTimer = setInterval(safe('engine values', readEngineValues), 1000); }
            if (!on && engineValTimer) { clearInterval(engineValTimer); engineValTimer = null; }
        }
        /** Reads the readiness now and every 15 s while the Faults page is shown; stops when it is left. */
        function watchReadiness() {
            const on = shown && V.page === 1;
            if (on && !readyTimer) { readReadiness(); readyTimer = setInterval(safe('readiness', readReadiness), 15000); }
            if (!on && readyTimer) { clearInterval(readyTimer); readyTimer = null; }
        }

        /*
         * ---------- Rear M differential (T448): its variant once per start, its lock every 2 s while Fluids is shown ----------
         * Only the variants mdiff.js knows are read; a unit that names another one, or refuses 22 F150, is not asked again
         * for this car. Silence (no such unit) is asked again at the next start only.
         */
        let mdTimer = null, mdAsked = false, mdBusy = false;
        function watchMdiff() {
            const on = shown && V.page === 5 && caps().mdiff !== false;
            if (on && !mdTimer) { readMdiff(); mdTimer = setInterval(safe('rear differential', readMdiff), 2000); }
            if (!on && mdTimer) { clearInterval(mdTimer); mdTimer = null; }
        }
        async function readMdiff() {
            if (useDemo() || !shown || mdBusy) return;
            mdBusy = true;
            try {
                await getLink();
                if (!caps().mdiffVariant && !mdAsked) {
                    mdAsked = true;
                    const got = await reader.read(MDIFF.UNIT, [MDIFF.VARIANT_DID]);
                    const v = MDIFF.variantOf(got[MDIFF.VARIANT_DID]);
                    if (v && MDIFF.plan(v)) { caps().mdiffVariant = v; found('mdiff', true); save(); }
                    else if (v || reader.none(MDIFF.UNIT, MDIFF.VARIANT_DID)) found('mdiff', false);
                }
                const v = caps().mdiffVariant, p = v && MDIFF.plan(v);
                if (!p) return;
                const d = MDIFF.decode(v, await reader.read(MDIFF.UNIT, p.dids));
                if (d) { live.mdiff = Object.assign(d, { variant: p.name }); live.mdiffAt = Steady.now(); changed(); }
            } catch (e) { log.warn('rear differential: ' + e); } finally { mdBusy = false; }
        }

        /*
         * ---------- ZF 8HP gearbox (T202): its variant once per start after the scan, its values every 2 s (the slow ones
         * every 30 s) while its page is shown. Only the variants zf8hp.js knows are read; a unit that names another one, or
         * refuses 22 F150, is not asked again for this car. Read only: 22 and nothing else. ----------
         */
        let zfTimer = null, zfAsked = false, zfBusy = false, zfSlowAt = 0;
        async function probeZf() {
            if (useDemo() || !shown || zfAsked || caps().zfVariant || caps().zf === false) return;
            if (!live.units || !live.units.some((u) => u.addr === ZF.UNIT)) return;     // no gearbox unit answered the scan
            zfAsked = true;
            try {
                const got = await reader.read(ZF.UNIT, [ZF.VARIANT_DID]);
                const v = ZF.variantOf(got[ZF.VARIANT_DID]);
                if (v && ZF.plan(v)) { caps().zfVariant = v; found('zf', true); save(); }
                else if (v || reader.none(ZF.UNIT, ZF.VARIANT_DID)) found('zf', false);
            } catch (e) { log.warn('gearbox: ' + e); }
        }
        /**
         * What each unit calls itself (I46, idents.js): read only, after the scan, one unit after the other while Health is
         * shown, once per car and again after a week. For Send a report, and a new version goes to What changed (I474).
         */
        let idBusy = false;
        async function readIdents() {
            if (useDemo() || !shown || idBusy || !live.units) return;
            idBusy = true;
            try {
                const c = caps(), kept = c.idents = c.idents || {}, fresh = [];
                for (const a of IDS.plan(kept, live.units, Date.now())) {
                    const got = await reader.read(a, IDS.DIDS);
                    if (!shown || c !== caps()) break;        // left, or the VIN came and this is another car's list
                    const u = IDS.parse(got, kept[a], Date.now());
                    if (!u) continue;
                    if (IDS.changed(kept[a], u)) { fresh.push(a); log.info('was ' + IDS.logLine(a, kept[a])); }
                    kept[a] = u; log.info(IDS.logLine(a, u)); save();
                }
                if (fresh.length && c === caps()) change('info', IDS.news(fresh, M.unitName, kept[fresh[0]]));
            } catch (e) { log.warn('unit identities: ' + e); } finally { idBusy = false; }
        }
        function watchZf() {
            const on = shown && V.page === M.ZF_PAGE && !!caps().zfVariant;
            if (on && !zfTimer) { zfSlowAt = 0; readZf(); zfTimer = setInterval(safe('gearbox', readZf), 2000); }
            if (!on && zfTimer) { clearInterval(zfTimer); zfTimer = null; }
        }
        async function readZf() {
            if (useDemo() || !shown || zfBusy || reading) return;
            const v = caps().zfVariant, p = v && ZF.plan(v);
            if (!p) return;
            zfBusy = true;
            try {
                await getLink();
                const now = Steady.now(), slow = now - zfSlowAt >= 30000;
                const d = ZF.decode(v, await reader.read(ZF.UNIT, slow ? p.live.concat(p.slow) : p.live));
                if (slow) zfSlowAt = now;
                if (d) {
                    // the slow values stay between their reads; a live one not sent this time is no value
                    const keep = live.zf || {}, z = Object.assign({}, d, { name: p.name });
                    ['oilWindow', 'rpmWindow', 'hours', 'fill', 'bands'].forEach((k) => { if (z[k] == null && keep[k] != null) z[k] = keep[k]; });
                    live.zf = z; live.zfAt = now; changed();
                }
            } catch (e) { log.warn('gearbox: ' + e); } finally { zfBusy = false; }
        }

        /*
         * ---------- Comfort (T380, T376): nothing is asked until Read is tapped (the page lists the units and identifiers
         * first); then every 5 s while its page is shown, all of CF.PLAN on the first round, the heating after that.
         * Read only: 22 and the identifiers in comfort.js. ----------
         */
        const comfort = { got: null, at: null, on: false, first: true, busy: false, wheel: null };
        let comfortTimer = null;
        function watchComfort() {
            const on = shown && V.page === M.COMFORT_PAGE && comfort.on;
            if (on && !comfortTimer) { comfort.first = true; readComfort(); comfortTimer = setInterval(safe('comfort', readComfort), 5000); }
            if (!on && comfortTimer) { clearInterval(comfortTimer); comfortTimer = null; }
        }
        async function readComfort() {
            if (useDemo() || !shown || comfort.busy || reading) return;
            comfort.busy = true; changed();
            try {
                await getLink();
                const first = comfort.first;
                for (const p of CF.round(first)) {
                    if (!shown) return;
                    const got = await reader.read(p.addr, p.dids);
                    comfort.got = CF.merge(comfort.got, p.addr, got);
                    if (got && got[CF.WHEEL_DID] && p.addr === CF.BDC) comfort.wheel = CF.wheel(got[CF.WHEEL_DID], comfort.wheel);
                }
                comfort.first = false; comfort.at = Date.now();
            } catch (e) { log.warn('comfort: ' + e); } finally { comfort.busy = false; changed(); }
        }

        /*
         * ---------- Compare (T201, T308): the developer page, off by default. Only while its page is shown and running:
         * the body controller's LIN modules and what Learn found every 4 s; Learn one batch at a time. Read only: 22
         * through Health's read path, nothing else. ----------
         */
        const finder = { got: null, at: null, snaps: { on: [], off: [] }, learning: false, busy: false };
        let finderTimer = null;
        const devOn = () => settings.get('devPage') === 'on';
        function watchFinder() {
            const on = shown && devOn() && V.page === M.HUNTER_PAGE && hunt.running;
            if (on && !finderTimer) { finderTimer = setInterval(safe('finder', finderRound), HT.POLL_MS); finderRound(); }
            if (!on && finderTimer) { clearInterval(finderTimer); finderTimer = null; finder.learning = false; }
        }
        async function finderRound() {
            if (useDemo() || !shown || finder.busy || reading) return;
            finder.busy = true;
            try {
                await getLink();
                for (const p of HT.pollPlan(P.learn)) {
                    if (!shown) return;
                    const got = await reader.read(p.unit, p.dids);
                    finder.got = CF.merge(finder.got, p.unit, got);
                }
                finder.at = Date.now();
                // Learn: a few batches each round, so the reads above keep their pace
                for (let i = 0; finder.learning && i < 4 && shown; i++) {
                    const st = P.learn || (P.learn = HT.newLearn()), b = HT.learnNext(st);
                    if (!b) { finder.learning = false; save(); break; }
                    const r = await link.readMany(b.unit, b.ids);
                    let singles = null;
                    if (r && r[0] === 0x62) { singles = {}; for (const d of b.ids) singles[d] = await link.read(b.unit, d); }
                    HT.learnBatch(st, b, r === undefined ? null : r, singles);
                }
                if (finder.learning) save();
            } catch (e) { log.warn('finder: ' + e); } finally { finder.busy = false; changed(); }
        }
        const hunterView = (now) => {
            const mk = hunt.marks.length ? hunt.marks[hunt.marks.length - 1] : null;
            return { running: hunt.running, quiet: hunt.quiet(now), quietLeft: hunt.running ? Math.max(0, Math.ceil((hunt.start + HT.QUIET_MS - now) / 1000)) : 0,
                fields: hunt.fields(), noise: hunt.noiseCount(), mark: mk, marks: hunt.marks.length, changes: mk != null ? hunt.changes(mk, now) : null,
                lin: HT.snapshot(finder.got), at: finder.at, learning: finder.learning, learn: HT.learnProgress(P.learn), learned: HT.learnedCount(P.learn),
                learnDone: !!(P.learn && P.learn.done), absent: P.learn ? P.learn.absent.slice() : [],
                snaps: { on: finder.snaps.on.length, off: finder.snaps.off.length }, found: HT.compare(finder.snaps) };
        };

        /* ---------- Head unit: every 10 s while its page is shown, the second reading a second after the first ---------- */
        let huTimer = null, huFirst = null, huNone = false, freeMb = null, freeAt = 0;
        function watchHeadUnit() {
            const on = shown && V.page === M.HEADUNIT_PAGE;
            if (on && !huTimer) {
                readHeadUnit();
                huFirst = setTimeout(safe('head unit', readHeadUnit), 1000);      // the processor's share needs two readings
                huTimer = setInterval(safe('head unit', readHeadUnit), 10000);
            }
            if (!on && huTimer) { clearInterval(huTimer); clearTimeout(huFirst); huTimer = huFirst = null; headunit.rest(); save(); }
        }
        function readHeadUnit() {
            if (useDemo()) return;
            huNone = headunit.read(Steady.now()) === null;
            changed();
        }
        /*
         * Self check (T497): on a tap only, every row at once, done within 8 s. The internet rows ask our own pages, the
         * host Describe faults asks, and send nothing about the car; the rest read what Health has or one small file.
         */
        const check = { rows: null, at: null, running: false };
        let drawnAt = 0;
        async function selfCheck() {
            if (check.running) return;
            check.running = true; changed();
            try { await selfCheckRun(); } finally { check.running = false; changed(); }
        }
        async function selfCheckRun() {
            const l = Online.lease(ctx.dataDir);
            const dnsOf = () => new Promise((res, rej) => Uplink.lookupVia(l.dns, { allMs: SC.NET_MS })(Online.HOST, (e, a) => (e ? rej(new Error(Online.failWords(e))) : res(a))));
            const facts = await SC.gather({
                lease: () => l,
                dns: () => (l ? dnsOf() : null),
                tls: () => (l ? Online.get(Online.BASE + 'MANIFEST.json', l.dns, false, SC.NET_MS).then(() => true, (e) => { throw new Error(Online.failWords(e)); }) : null),
                clock: () => ({ now: Date.now(), floor: Online.CLOCK_FLOOR }),
                link: () => !!link.available,
                units: () => (live.units ? live.units.length : null),
                signals: () => (sigAt ? Steady.now() - sigAt : null),
                saved: () => { try { return Date.now() - fs.statSync(FILE).mtime.getTime(); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } },
                dataBytes: () => fs.readdirSync(ctx.dataDir).reduce((n, f) => { try { const s = fs.statSync(path.join(ctx.dataDir, f)); return n + (s.isFile() ? s.size : 0); } catch (e) { return n; } }, 0),
                storage: () => storageNow(),
                freeMb: () => HU.HeadUnit.free(),
                renderer: () => ({ kind: settings.get('renderer'), drawnMs: drawnAt ? Steady.now() - drawnAt : null }),
            }, { deadlineMs: SC.DEADLINE_MS });
            check.rows = SC.rows(facts); check.at = Date.now();
            log.info('self check: ' + SC.logLine(check.rows));
        }
        /** The free memory for the Overview: one small file, at most every 10 s while the screen is shown. */
        function freeNow(now) {
            if (shown && Math.abs(now - freeAt) >= 10000) { freeAt = now; freeMb = HU.HeadUnit.free(); }
            return freeMb;
        }

        /* ---------- Charging (owner 2026-12-10): every 2 s while its page is shown ---------- */
        let chargeTimer = null, chargeBusy = false;
        function watchCharging() {
            const on = shown && V.page === M.CHARGING_PAGE;
            if (on && !chargeTimer) { readCharging(); chargeTimer = setInterval(safe('charging', readCharging), 2000); }
            if (!on && chargeTimer) { clearInterval(chargeTimer); chargeTimer = null; }
        }
        async function readCharging() {
            if (useDemo() || !shown || chargeBusy || reading) return;
            chargeBusy = true;
            try {
                await getLink();
                const c = caps(), keys = Object.keys(CHG.DIDS).filter((k) => c['chg_' + k] !== false);
                // the battery's own values (12 V, the sensor's current and temperature) shared with our other apps
                // (lib/battshare.js, T709); the alternator's load is the engine unit's and asked as before
                const battKeys = keys.filter((k) => CHG.BATTERY[k]), restKeys = keys.filter((k) => !CHG.BATTERY[k]);
                const got = {}, asked = {};
                const readDids = async (ks) => {
                    if (!ks.length) return;
                    const o = await reader.read(ENGINE, ks.map((k) => CHG.DIDS[k].did));
                    ks.forEach((k) => { asked[k] = true; got[CHG.DIDS[k].did] = o[CHG.DIDS[k].did]; });
                };
                const br = await batt.read(['volts'].concat(battKeys.map((k) => CHG.BATTERY[k])), async (missing) => {
                    await readDids(battKeys.filter((k) => missing.indexOf(CHG.BATTERY[k]) >= 0));
                    const r = missing.indexOf('volts') >= 0 ? await ownVolts() : {};
                    battKeys.forEach((k) => { if (asked[k]) r[CHG.BATTERY[k]] = M.decodeNum(CHG.DIDS[k], CHG.DIDS[k].did, got[CHG.DIDS[k].did]); });
                    return r;
                });
                await readDids(restKeys);
                const v = br.volts;
                if (!shown) return;
                if (v != null) { live.volts = v; live.voltsAt = Steady.now(); live.voltsOff = engineStopped(); }
                const val = {};
                keys.forEach((k) => {
                    const d = CHG.DIDS[k], x = CHG.BATTERY[k] && br.shared.indexOf(CHG.BATTERY[k]) >= 0 ? br[CHG.BATTERY[k]] : M.decodeNum(d, d.did, got[d.did]);
                    if (x != null) { val[k] = x; if (!c['chg_' + k]) found('chg_' + k, true); } else if (asked[k] && c['chg_' + k] !== true && reader.none(ENGINE, d.did)) found('chg_' + k, false);
                });
                charging.sample({ t: Steady.now(), volts: v, current: val.current, alt: val.alt, temp: val.temp, rpm: engineStopped() ? 0 : live.rpm, speed: live.speed, mode: DM.modeClass(driveMode.now()) });
            } catch (e) { log.warn('charging: ' + e); } finally { chargeBusy = false; changed(); }
        }
        function chargingState(now) {
            const n = charging.now, fresh = n && now - n.t < 15000;
            return { now: fresh ? n : null, table: charging.table(), tips: charging.tips(unitFmt().temp), sign: charging.sign, mode: DM.modeClass(driveMode.now()),
                caps: { current: caps().chg_current === true, alt: caps().chg_alt === true, temp: caps().chg_temp === true }, soc: live.soc };
        }

        /** One resting voltage a night (the first after the car slept), into the 14 night chart. */
        function restReading(v) {
            const now = Date.now(), day = Math.floor(now / DAY), last = P.nights[P.nights.length - 1];
            P.rest = v; P.restAt = now;
            if (!last || Math.floor(last[0] / DAY) !== day) {
                P.nights.push([now, Math.round(v * 1000) / 1000]);
                P.nights = P.nights.slice(-14);
                const warn = settings.get('batteryWarn') || 12.4;
                if (v < warn) change('warm', '12 V battery rested at ' + v.toFixed(2) + ' V');
            }
            save();
        }
        /** The start dip: while the screen shows with the engine off, the voltage is read twice a second; the lowest in the
         * 4 s after the engine starts is the dip. */
        let startProbe = null;
        function probeStart(on) {
            if (on && !startProbe) {
                startProbe = { min: null, started: null, timer: null };
                const sp = startProbe;
                sp.timer = setInterval(safe('start dip', async () => {
                    if (!shown || useDemo() || reading) return;
                    const now = Steady.now();
                    if (!engineStopped() && !(sp.started && now - sp.started < 4000)) return;
                    const src = volts().source;
                    if (!src) return;
                    // the dip needs the car's own value of this moment: never a shared one, and asked only while no
                    // other of our apps is asking the battery's unit, what it read put there for them (T709)
                    if (!batt.mayAsk()) return;
                    let v = null;
                    try {
                        v = Volts.decode(src, await link.read(src.unit, src.did).catch(() => null));
                        if (v != null) batt.put({ volts: v, source: src.id });
                    } finally { batt.release(); }
                    if (v == null) return;
                    if (sp.started && now - sp.started < 4000) sp.min = sp.min == null ? v : Math.min(sp.min, v);
                    else if (sp.started && sp.min != null) {
                        P.startMin = sp.min; P.starts.push([Date.now(), sp.min]); P.starts = P.starts.slice(-14);
                        sp.started = null; sp.min = null; save(); changed();
                    }
                }), 500);
            } else if (!on && startProbe) { clearInterval(startProbe.timer); startProbe = null; }
        }

        /* ---------- the state the pages draw ---------- */
        let faultMsg = '', faultMsgColor = null, serviceMsg = '', serviceMsgColor = null, savedText = '';
        let demo = null, demoAt = 0;
        // the cluster and head unit variant do not change while the app runs: two small file reads, once (I146, T206)
        let variant = null;
        const variantNow = () => variant || (variant = Variant.read());
        // the eMMC wear moves by a tenth of its life in years: read once per start too (I459, T551)
        let storage = null;
        const storageNow = () => storage || (storage = Storage.read());
        // the unit's addresses change when it joins a hotspot: asked again at most every 30 s, never for the report (Q62)
        let ip = null, ipAt = 0, ipSeen = [];
        const ipNow = (now) => {
            // with the devices the unit already talks to, from the kernel's own table: no request sent (T194)
            if (!ip || now - ipAt > 30000) { ip = NetIp.list(); ipSeen = NetIp.neighbours(NetIp.readArp(), ip); ipAt = now; }
            return ip;
        };
        const values = () => {
            const o = {};
            VIEW.APP_ROWS.concat(UI.DISPLAY_SETTINGS, [E.DEMO_ROW]).forEach((r) => { o[r.key] = settings.get(r.key); });
            M.OURS.forEach((r) => { o[r.setting] = settings.get(r.setting); });
            o[PIN.ROW.key] = lock.on ? 'on' : 'off';
            return o;
        };
        // the gearbox oil for the car from above (T499): a value only while it is real, -- once it went quiet, nothing
        // on a car that never sent it
        let gearboxSeen = false;
        const gearboxNow = (now) => { const v = gearOil.sure(now); if (typeof v === 'number') gearboxSeen = true; return typeof v === 'number' ? v : gearboxSeen ? undefined : null; };
        /*
         * ---------- Rules (T5, the Watchdog folded into Health): every second, with or without Health's screen, on the
         * values Health already has from the car's broadcasts; nothing is asked of a unit for them. A firing is kept on
         * the Rules page (the newest first) and counted as new until the page is opened. ----------
         */
        P.rules = WR.normalize(P.rules);
        if (!Array.isArray(P.ruleEvents)) P.ruleEvents = [];
        const ruleEngine = new WR.Engine();
        let signOver = () => {};       // set below, with the signs
        const fresh = (v, at, now, ms) => (typeof v === 'number' && at && now - at < ms ? v : null);
        const ruleValues = (now) => {
            const gb = gearboxNow(now);
            return { oil: live.oil, coolant: live.coolant, gearbox: typeof gb === 'number' ? gb : null, outside: live.outside,
                speed: fresh(live.speed, live.speedAt, now, 10000), rpm: fresh(live.rpm, live.rpmAt, now, 10000), volts: fresh(live.volts, live.voltsAt, now, 120000),
                soc12: live.soc, brake: fresh(live.gLong, live.gLongAt, now, 3000) == null ? null : Math.max(0, -live.gLong) };
        };
        setInterval(safe('rules', () => {
            if (useDemo()) return;
            const now = Steady.now(), fired = ruleEngine.step(P.rules, ruleValues(now), now, WR.COOLDOWN_MS);
            if (!fired.length) return;
            fired.forEach((f) => { P.ruleEvents = WR.addEvent(P.ruleEvents, P.rules, f); log.info('rule ' + (f.i + 1) + ' fired: ' + WR.text(P.rules[f.i])); });
            P.rulesUnseen = shown && V.page === M.RULES_PAGE ? 0 : (P.rulesUnseen || 0) + fired.length;
            signOver('rule');
            save(); changed();
        }), 1000);
        const rulesView = (now) => {
            const vals = ruleValues(now);
            return { rules: P.rules, events: P.ruleEvents, unseen: P.rulesUnseen || 0, values: vals,
                states: P.rules.map((r, i) => ruleEngine.state(i, r, vals, now, WR.COOLDOWN_MS)) };
        };
        /*
         * Recorder (T789): the changes of the last 10 minutes, kept on a tap or when the cluster's clock goes to --:--.
         * On the broadcasts Health lists anyway and a few small kernel files; nothing is asked of a unit, and nothing is
         * read while the ignition is off, so a parked car can sleep.
         */
        const recorder = new RC.Recorder(P.recorder), seenNow = { clock: null, cc: null };
        ctx.signals.watch('de.bmw.infotainment.KombiIF', '1', {
            statusShowTimeDate: (v) => { const c = RC.clockShown(v); if (c !== null) seenNow.clock = c; },
            statusMenuCCMessage: (v) => { const l = M.ccListed(v); if (l) seenNow.cc = l; },
        }, log).catch(() => {});
        const keepRecorder = () => { P.recorder = recorder.save(); save(); changed(); };
        let recTick = 0, recSys = { bright: null, links: null, freeMb: null };
        setInterval(safe('recorder', () => {
            const now = Steady.now(), rpm = fresh(live.rpm, live.rpmAt, now, 10000);
            const use = carState === null ? (rpm > 0 ? true : null) : carState >= 7;
            if (use && recTick++ % 3 === 0) { recSys = RC.system(fs); recSys.freeMb = HU.HeadUnit.free(); }
            const kept = recorder.tick({ now: now, wall: Date.now(), use: use, clock: seenNow.clock, offset: seenNow.clock ? UI.T.clusterOffset() : null, cc: seenNow.cc,
                engine: rpm === null ? null : rpm > 0, volts: fresh(live.volts, live.voltsAt, now, 10000), soc: live.soc,
                freeMb: recSys.freeMb, bright: recSys.bright, links: recSys.links });
            if (kept) keepRecorder();
            else if (shown && V.page === M.RECORDER_PAGE && recorder.openAt !== null) changed();
        }), 2000);
        /*
         * ---------- Diagnose (T5, the Diagnose app folded into Health): 10 samples a second while the engine runs, with
         * or without Health's screen, on the values the car broadcasts; nothing is asked of a unit. What it learned is
         * kept in diagnose.json, what it found in diagnose-caught.json. ----------
         */
        const diag = new DG.Diag({ fs, dir: ctx.dataDir, log, date: Steady.date });
        const diagValues = (now) => {
            const rpm = fresh(live.rpm, live.rpmAt, now, 3000), torque = bus.get('torque');
            return { t: now, rpm, speed: fresh(live.speed, live.speedAt, now, 3000), gLong: fresh(live.gLong, live.gLongAt, now, 2000), gLat: bus.get('gLat'),
                torque, boost: bus.get('boost'), kW: typeof torque === 'number' && typeof rpm === 'number' ? torque * rpm / 9549 : null,
                oil: live.oil, coolant: live.coolant, outside: live.outside, soc12: live.soc, steer: bus.get('steer'), gear: typeof live.gear === 'number' ? live.gear : null };
        };
        let diagTick = 0;
        setInterval(safe('diagnose', () => {
            const now = Steady.now(), onPage = shown && V.page === M.DIAG_PAGE;
            if (onPage && ++diagTick % 10 === 0) changed();          // the page follows once a second
            if (useDemo()) return;
            const v = diagValues(now);
            if (v.rpm > 0) diag.sample(v);                            // only while the engine runs
        }), 100);
        process.on('exit', () => { try { diag.save(Steady.now()); } catch (e) { /* the last few minutes of learning */ } });
        const diagView = M.every(M.DIAG_VIEW_MS, (now) => diag.view(now));   // the page's numbers every 0.9 s, not every frame (T702)
        function build() {
            const now = Steady.now(), at = Date.now(), vals = values(), d = useDemo();     // now: ages of live values; at: dates kept in health.json
            let S;
            if (d) {
                if (!demo || now - demoAt > 60000 || demo.carId !== settings.get('demoCar')) { demo = DEMO.state(now, demoCar()); demo.carId = settings.get('demoCar'); demoAt = now; }
                S = Object.assign({}, demo, { demo: true, live: false, eng: DEMO.engineValues(now, demoCar()), dc: DEMO.driveCheck(now, demoCar(), UN.of(settings.get('units'))), misfires: DEMO.misfires(now, demoCar()), events: DEMO.events(now, demoCar()) });
                S.used = demo.used;
                S.comfort = CF.demo();
                S.recorder = RC.demo(at);
                S.hunter = HT.demo(now); S.dev = devOn(); S.watch = WR.demo(now);
                S.diagTest = P.diagTest; S.diag = V.page === M.DIAG_PAGE ? DG.demoDiag(now).view(now) : null;   // learned once, on the page only
            } else {
                const coolantLow = live.cc == null ? null : M.ccSays(Array.from(live.ccOn.keys()), live.ccNames, /coolant|kuehlm|kühlm/i);
                const washerLow = live.cc == null ? null : M.ccSays(Array.from(live.ccOn.keys()), live.ccNames, /washer|wasch/i);
                const done = P.done || {};
                const kmSince = (k) => (done[k] && done[k].km != null ? P.km - done[k].km : null);
                S = {
                    caps: caps(),
                    at: at, km: null, demo: false, live: live.rpm != null || link.available, units: live.units, log: P.log, cc: live.cc,
                    seen: seenFor(at), snapshots: {},
                    battery: { rest: P.rest, restAt: P.restAt, startMin: P.startMin, soc: live.soc, nights: P.nights, starts: P.starts, socHist: P.socHist.map((p) => p[1]),
                        // the last voltage read with the engine off, when there is no resting one yet
                        offNow: live.volts != null && live.voltsOff && now - live.voltsAt < 10 * 60000 ? live.volts : null },
                    charging: chargingState(now), headunit: headunit.now, headunitNone: huNone,
                    hunter: hunterView(now), dev: devOn(), watch: rulesView(now), diag: V.page === M.DIAG_PAGE ? diagView(now) : null, diagTest: P.diagTest, recorder: { list: recorder.list },
                    comfort: Object.assign(CF.summary(comfort.got, live.units, comfort.wheel), { at: comfort.at, busy: comfort.busy, on: comfort.on }),
                    mdiff: live.mdiff && now - live.mdiffAt < 10000 ? live.mdiff : null, zf: live.zf && now - live.zfAt < 10000 ? live.zf : null, freeMb: freeNow(now),
                    cbs: live.cbs || [],
                    used: { oil: live.oilKm, plugs: live.plugKm, air: M.engineKmSince(done.air, P.km, P.engKm), gearbox: kmSince('gearbox'),
                        coolant: done.coolant && done.coolant.t ? (at - done.coolant.t) / (365.25 * DAY) : null },
                    parts: P.parts, partsOff: P.partsOff, variant: variantNow(), storage: storageNow(), ip: ipNow(now), ipSeen: ipSeen,
                    pressures: live.pressures, pRead: !!live.pRead, tyreTemps: Steady.now() - live.tAt < 5 * 60000 ? live.tyreTemps : {}, tyreLife: live.tyreLife || null, cold: P.cold, coldNow: parkedNow(),
                    targets: live.targets && Steady.now() - live.tgAt < 5 * 60000 ? live.targets : null,
                    fluids: { oilCl: live.oilCl, oilTemp: live.oil, coolantTemp: live.coolant, coolantLow: coolantLow, washerLow: washerLow, gearboxTemp: gearboxNow(now),
                        noValue: live.noValue && (live.noValue.oil || live.noValue.coolant) ? { oil: live.noValue.oil, coolant: live.noValue.coolant } : null },
                    warm: P.warm ? { oil: P.warm.oil, coolant: P.warm.coolant, minutes: Math.max(1, P.warm.oil.length / 2), when: M.ago(P.warm.at, at) } : null,
                    scores: P.scores, changes: P.changes, obd: P.obd, eng: Object.assign({}, eng, { seen: seen.view() }), misfires: misfires.list, events: evlog.list,
                    // the engine unit stopped answering (lib/live.js): the Engine page names it and says it is asked again
                    engineQuiet: unitWatch.quiet(ENGINE, now) ? Live.unitName(ENGINE) : null,
                    dc: { checks: dc.checks(), findings: dc.findings(), drives: P.dcDrives, readings: dc.n, minutes: dcStart ? Math.round((now - dcStart) / 60000) : 0, driving: live.rpm > 400,
                        // what the car's own signals disagree on first: the per-unit lines that are fine come after
                        units: busc.lines(now, unitFmt()).concat(plaus.lines(now, { quiet: quietNow, name: Live.unitName })) },
                };
            }
            S.mods = M.modsFitted(P.mods);                                // your modifications, the same with the demo on (T269)
            S.engine = engineNow();
            S.keyName = WK.nameOf(keepKey()); S.keyList = keepHold.supported; S.keyTaken = keyTaken; S.keyPage = keyPage;
            M.derive(S, vals, (c, a) => (T.known(c, a, S.demo) ? T.faultShort(c, S.demo, a) : ''));
            S.reading = reading;
            if (d) S.checkedText = 'checked 2 min ago';
            else S.checkedText = lastScanAt ? 'checked ' + (now - lastScanAt < 60000 ? 'just now' : Math.round((now - lastScanAt) / 60000) + ' min ago') : reading ? 'checking...' : 'not checked yet';
            S.faultMsg = faultMsg; S.faultMsgColor = faultMsgColor; S.serviceMsg = serviceMsg; S.serviceMsgColor = serviceMsgColor; S.kmYear = useDemo() ? null : M.kmPerYear(P.odo0, P.odo);
            S.savedText = savedText;
            S.check = { rows: check.rows, at: check.at, running: check.running };   // the head unit's own, demo or not
            S.tyreSets = M.tyreSetsOf(P.tyreSets);                        // your own, the same with the demo on (T231)
            S.downBecause = d ? 'the rear left tyre and the stored charge air fault.' : '';
            S.baseline = baselineNow(S, d);
            if (!d && S.score.value != null && S.units) dailyScore(S.score.value);
            return S;
        }
        let lastScanAt = null;
        const seenFor = (now) => {
            const o = {};
            Object.keys(P.seen).forEach((c) => { const s = P.seen[c]; o[c] = { count: s.count, lastDays: s.last ? Math.floor((now - s.last) / DAY) : null, km: null }; });
            return o;
        };
        function dailyScore(v) {
            const day = Math.floor(Date.now() / DAY), last = P.scores[P.scores.length - 1];
            if (last && Math.floor(last[0] / DAY) === day) { last[1] = v; return; }
            P.scores.push([Date.now(), v]); P.scores = P.scores.slice(-120); save();
        }

        /* ---------- keep the last 10 minutes by a held wheel key (T806, lib/wheelkey.js) ----------
         * The Recorder's Something else tap, from the wheel: off until turned on; the keys are read only while it is
         * on or the page that picks one is open, and only standing with the ignition on. Never with the demo on.
         */
        const keepKey = () => WK.keyOf(P.wheelKey), keepOn = () => !useDemo() && settings.get('keepKey') === 'on';
        const keepSign = new FS.FlapShare({ app: 'p96_health' });
        let keySaid = null, keyTaken = null;
        // signs over other apps (T343): a rule that fired, the head unit busy or low on memory; off until turned on,
        // with the ignition on, and never while Health itself is on the screen (its pages say it)
        const signsOn = () => !useDemo() && settings.get('signs') === 'on';
        const huAlert = new HU.Alert({ fs: fs });
        signOver = (state) => { if (signsOn() && !shown) keepSign.put({ state: state, mode: null, why: null }); };
        setInterval(safe('head unit signs', () => {
            if (!signsOn() || !(carState >= 7)) { huAlert.rest(); return; }
            const k = huAlert.step(Steady.now());
            if (k) { log.info('sign: the head unit, ' + k); signOver(k); }
        }), HU.ALERT_MS);
        const tellKey = () => {
            const on = keepOn(), how = settings.get('keepSign') || 'on', use = on ? [{ key: keepKey(), from: WK.HOLD_MS, to: WK.LONG_MS }] : [], said = JSON.stringify(use);
            if (on) getLink().catch(() => { /* asked again */ });
            if (said !== keySaid && WK.publish('p96_health', 'Health', use)) keySaid = said;
            const signs = signsOn();
            keepSign.ready((on && how !== 'off') || signs ? { show: true, sound: on && how === 'sound' } : null);
            const taken = on ? WK.yields(keepKey(), WK.uses(), 'p96_health') : null;
            if (taken !== keyTaken) { keyTaken = taken; if (taken) log.info('wheel key: ' + taken + ' answers to it'); changed(); }
        };
        setInterval(safe('wheel key table', tellKey), 1000);
        const keepHold = new WK.Hold({ log: log, signals: ctx.signals, key: keepKey, now: () => Steady.now(),
            on: () => keepOn() && !keyTaken && link.available,
            // a parked car sends its speed only when it changes: an old exact 0 stands while the ignition is on (F554)
            car: () => ({ speed: live.speed === 0 && carState >= 7 ? 0 : fresh(live.speed, live.speedAt, Steady.now(), 2500), cond: carState, awake: carState === null ? fresh(live.rpm, live.rpmAt, Steady.now(), 5000) > 0 : carState >= 7 }),
            read: () => link.readKey(),
            onHold: () => {
                recorder.mark('other', Steady.now(), Date.now());
                V.recSel = 0; keepRecorder();
                log.info('wheel key held: the last minutes kept');
                if ((settings.get('keepSign') || 'on') !== 'off') keepSign.put({ state: 'kept', mode: null, why: null });
                if (shown) okDialog('Recorder', 'Last minutes kept', 'What changed in the last 10 minutes, and the 2 minutes from now, is on the Recorder page.', 'ok');
            } });
        const keyPage = new KeyPage({ hold: keepHold, app: 'p96_health', key: keepKey, live: () => link.available, now: () => Steady.now(),
            save: (k) => { P.wheelKey = k; save(); log.info('wheel key: ' + WK.nameOf(k)); tellKey(); changed(); },
            other: 'Put Health on one of the car\'s favourite buttons instead, and tap what happened on the Recorder page.' });
        setInterval(safe('wheel key', () => {
            const r = keepHold.tick();
            if (keyPage.mode) { if (V.mode !== 'settings') keyPage.close(); changed(); }
            return r;
        }), WK.TICK_MS);

        /* ---------- where the user is, and what the taps do ---------- */
        const V = { page: 0, mode: 'main', mem: 'fault', unit: null, first: 0, detail: null, histSel: 0, dialog: null, helpSel: 0, values: {} };
        // Settings, Send a report (lib/report.js): the VIN only when Health read it from the car and the user ticks it
        // and the page's own report (faults, battery, service, tyres) in the issue, the same lines Share shows (I46)
        V.report = Report.forApp(ctx, { vin: () => (/^[A-HJ-NPR-Z0-9]{17}$/.test(P.carKey || '') ? P.carKey : null),
            details: () => (!S ? null : S.demo ? ['Demo data on: no values from the car'] : String(S.report || '').split('\n').slice(1)
                .concat(M.codeLines(S.units, T.known), M.scanLine(P.lastScan), M.clearLines(P.lastClear), diag.lines(), RC.lines(recorder.list), IDS.missing(caps()), IDS.lines(caps().idents))),
            // the whole log's file holds every fault with its words: the report names the first six only (F594)
            whole: () => (!S || S.demo ? null : M.faultLines(S.units, (c, a) => T.faultShort(c, false, a), P.seen)) });
        let S = null;
        /*
         * The PIN lock (lib/pin.js, T264): off until the driver sets a PIN in Settings. Locked, the three things Health
         * sends that change the car (clear faults, clear info, reset a service item) ask for it after their own
         * confirmation; Cancel on the pad goes back to that. Everything Health reads, and its own lists, stay free.
         */
        const lock = PIN.fileLock(path.join(ctx.dataDir, 'pin.json'), Steady.now, log);
        setInterval(safe('pin', () => lock.tick()), 1000);
        const openDialog = (d) => { V.dialog = { d: d, open: true }; changed(); };
        const closeDialog = () => { if (V.dialog) V.dialog.open = false; changed(); };
        const okDialog = (label, title, text, color) => openDialog({ label: label, labelColor: color || 'dim', title: title, text: text, h: text && text.length > 260 ? 420 : 330,
            buttons: [{ label: 'OK', kind: 'primary', run: closeDialog }] });

        /** Writes the report (and the scan) to data/reports/: kept before a clear, so the mechanic can still see it. */
        function saveReport() {
            const dir = path.join(ctx.dataDir, 'reports');
            try { fs.mkdirSync(dir); } catch (e) { if (e.code !== 'EEXIST') throw e; }
            const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
            // flushed to the disk before the rename, so a power cut keeps the whole report or none (T732, F402)
            Durable.writeWhole(path.join(dir, 'health-' + stamp + '.txt'), [S.report, ''].concat(M.faultLines(S.units, (c, a) => T.faultShort(c, false, a), P.seen)).join('\n') + '\n', { fs: fs });
            Durable.writeWhole(path.join(dir, 'scan-' + stamp + '.json'), JSON.stringify(S.units || []), { fs: fs });
            const files = fs.readdirSync(dir);
            M.oldReports(files, 20).forEach((f) => { try { fs.unlinkSync(path.join(dir, f)); } catch (e) { log.warn('old report ' + f + ': ' + e.message); } });
            savedText = 'Report saved ' + M.dateText(Date.now()) + ', ' + UI.T.hhmm(Date.now()) + '. It is on the Share page too.';
            return true;
        }

        const A = {
            wheel: (w) => { V.wheel = w; A.tab(4); },
            tab: (i) => { V.page = i; V.detail = null; V.diagSel = null; V.diagSetup = false; if (i === M.RULES_PAGE && P.rulesUnseen) { P.rulesUnseen = 0; save(); } watchReadiness(); watchOdometer(); watchEngine(); watchCharging(); watchHeadUnit(); watchMdiff(); watchZf(); watchComfort(); watchFinder(); changed(); },
            hunterRun: () => { if (hunt.running) hunt.stop(); else { hunt.run(Steady.now()); finder.snaps = { on: [], off: [] }; } watchFinder(); changed(); },
            hunterMark: () => { hunt.mark(Steady.now()); changed(); },
            learn: () => { if (useDemo()) return; finder.learning = !finder.learning; if (finder.learning && P.learn && P.learn.done) P.learn = HT.newLearn(); changed(); },
            snap: (k) => { const s = HT.snapshot(finder.got); if (!Object.keys(s).length) return; const l = finder.snaps[k]; l.push(s); if (l.length > 2) l.shift(); changed(); },
            snapClear: () => { finder.snaps = { on: [], off: [] }; changed(); },
            rule: (i, what) => { P.rules = WR.edit(P.rules, i, what); ruleEngine.reset(i); save(); changed(); },
            rulesClear: () => { P.ruleEvents = []; P.rulesUnseen = 0; save(); changed(); },
            // Freeze opens what it kept, so the driver sees it at once; with no drive to keep it says so (T795)
            diagFreeze: () => {
                if (useDemo()) return;
                const it = diag.freeze(Steady.now());
                if (!it) return okDialog('Diagnose', 'Nothing to keep yet', 'Freeze keeps the last 30 s of driving. Start the engine first; after it stops there are 10 minutes to keep them.');
                V.diagSel = VIEW.diagKey(it); V.diagSetup = false;
                diagView.reset(); changed();
            },
            // a healthy baseline there already is replaced only after a yes
            diagHealthy: () => {
                if (useDemo()) return;
                const set = () => {
                    closeDialog();
                    if (!diag.saveHealthy(Steady.now())) return okDialog('Diagnose', 'Nothing learned yet', 'Health first learns how this car behaves. Drive until a check says USUAL, then save it.');
                    diagView.reset(); changed();
                };
                if (diag.healthyAt == null) return set();
                openDialog({ label: 'Diagnose', labelColor: 'warm', h: 330, title: 'Replace the healthy baseline?',
                    text: 'Do it only when the car runs well now: later drives are compared with this one, and the one from ' + M.dayMonthYear(diag.healthyAt) + ' is gone.',
                    buttons: [{ label: 'Cancel', run: closeDialog }, { label: 'Replace', kind: 'primary', run: set }] });
            },
            diagTest: () => {
                if (diag.test && !useDemo()) { if (!diag.testStop(Steady.now())) okDialog('Diagnose', 'Too short to keep', 'A test needs at least one second of driving with the engine running. Start it again and drive the sweep a little longer.'); }
                else V.diagSetup = !V.diagSetup;
                V.diagSel = null;
                changed();
            },
            // the garage test's three choices, kept for the next one, and its start (I489)
            diagPick: (what, id) => { P.diagTest = DG.pickTest(P.diagTest, what, id); if (!useDemo()) save(); changed(); },
            diagStart: () => { if (useDemo()) return; diag.testStart(DG.testOf(P.diagTest)); V.diagSetup = false; changed(); },
            diagSel: (id) => { V.diagSel = V.diagSel === id ? null : id; V.diagSetup = false; changed(); },
            comfortRead: () => { if (useDemo()) return; comfort.on = true; comfort.first = true; if (comfortTimer) readComfort(); else watchComfort(); changed(); },
            cyl: (k) => { V.cyl = k; changed(); },
            selfCheck: safe('self check', selfCheck),
            misfires: (off) => { V.mfOff = off; changed(); },
            recMark: (k) => { if (useDemo()) return; recorder.mark(k, Steady.now(), Date.now()); V.recSel = 0; keepRecorder(); },
            recSel: (i) => { V.recSel = i; changed(); },
            evSel: (i) => { V.evSel = i; changed(); },
            mem: (m) => { V.mem = m; V.first = 0; V.detail = null; changed(); },
            unit: (a) => { V.unit = V.unit === a ? null : a; V.first = 0; V.detail = null; if (V.mem === 'history') V.mem = 'fault'; changed(); },
            scroll: (d) => { V.first = Math.max(0, V.first + d); changed(); },
            histSel: (i) => { V.histSel = i; changed(); },
            detail: (d) => {
                V.detail = d; V.context = null; changed();
                if (useDemo() || d.mem === 'perm') return;
                V.context = { reading: true };
                // once more after a moment when the unit was busy or silent (his gearbox 2026-12-23: read at the second opening)
                const ask = () => getLink().then(() => link.readContext(d.addr, d.code));
                const again = () => new Promise((r) => setTimeout(r, 1500)).then(() => (V.detail === d ? ask() : null));
                ask().then((c) => (c.silent ? again() : c), (e) => { log.warn('fault details, once more: ' + e); return again(); }).then((c) => {
                    if (V.detail === d && c) { V.context = M.contextRows(c, T.unitFrames(d.addr)); changed(); }
                }).catch((e) => { log.warn('fault details: ' + e); if (V.detail === d) { V.context = { rows: [], failed: true }; changed(); } });
            },
            back: () => {
                if (V.mode !== 'main') V.mode = 'main'; else V.detail = null;
                changed();
            },
            help: () => { V.mode = V.mode === 'help' ? 'main' : 'help'; changed(); },
            settings: () => { V.mode = V.mode === 'settings' ? 'main' : 'settings'; changed(); },
            helpTopic: (i) => { V.helpSel = i; changed(); },
            setting: (k, v) => { if (k === 'keepWhich') { getLink().catch(() => { /* the page says it */ }); keyPage.open(v); return changed(); } if (k === PIN.ROW.key) { lock.set(v); return changed(); } settings.set(k, v, 'user'); changed(); },
            // the DEMO pill in the header: tapped (or pressed with the knob), the demo goes off at once
            demoOff: () => { settings.set('demo', 'off', 'user'); changed(); },
            save: () => {
                try { saveReport(); faultMsg = savedText; faultMsgColor = 'ok'; } catch (e) { faultMsg = 'Report not saved: ' + e.message; faultMsgColor = 'bad'; }
                changed();
            },
            describe: () => {
                const units = [];
                (S.units || []).forEach((u) => { if (u.dtcs.some((d) => !T.known(d.code, u.addr)) && units.indexOf(u.addr) < 0) units.push(u.addr); });
                if (!units.length) return okDialog('Describe faults', 'Every fault has its words', 'Nothing to look up.', 'ok');
                openDialog({ label: 'Describe faults', labelColor: 'info', h: 420, title: 'Look the faults up on the internet?',
                    text: 'Health downloads the words for the faults of ' + units.length + (units.length === 1 ? ' unit' : ' units') + ' from the Paget96 Garage pages (' + Online.HOST + ').\n\n'
                        + 'It needs the internet: your phone on USB with USB tethering (Android) or Personal Hotspot (iPhone) on is the easiest. '
                        + 'Nothing about your car is sent, not even the codes. The words are kept, so they stay when the car is offline.',
                    buttons: [{ label: 'Cancel', run: closeDialog }, { label: 'Download', kind: 'primary', run: () => describeNow(units) }] });
            },
            // Faults, Read again: the same reading as when the page opens, on a tap (owner 2026-12-23)
            readAgain: () => {
                if (useDemo()) { faultMsg = 'Demo data: nothing is read from the car.'; faultMsgColor = 'info'; return changed(); }
                if (!reading) scan([]).catch((e) => log.warn('read again: ' + e));
                changed();
            },
            askClear: (anyway) => {
                // on the Info memory tab its notes, else the faults (owner 2026-12-09 05:25: the info memory as the faults)
                const mem = V.mem === 'info' ? 'info' : 'fault';
                const units = (S.units || []).filter((u) => u.dtcs.some((d) => d.mem === mem));
                if (!units.length) return okDialog(mem === 'info' ? 'Clear info memory' : 'Clear fault memory', 'Nothing to clear', mem === 'info' ? 'No unit keeps a note in its info memory.' : 'No unit holds a fault in its fault memory.', 'ok');
                // every unit with a fault is ticked, except the engine unit: it needs its own tick (I22)
                let ticked = M.clearDefaults(units, mem);
                // opened from the engine unit's own list: that is the unit wanted, so it comes ticked (its warning shows)
                if (V.unit != null && M.isEngine(V.unit) && units.some((u) => u.addr === V.unit) && ticked.indexOf(V.unit) < 0) ticked = ticked.concat([V.unit]);
                // a list read with the engine running, or without the ignition, is not cleared blindly (owner 2026-12-23)
                const stop = useDemo() ? null : M.clearStop({ ran: ranSinceScan, running: live.rpm > 0 && !engineStopped(), car: carState, scanCar: scanCar });
                if (stop && !(anyway && stop.anyway)) {
                    const again = { label: 'Read again', kind: 'primary', run: () => { closeDialog(); A.readAgain(); } };
                    return openDialog({ label: mem === 'info' ? 'Clear info memory' : 'Clear fault memory', labelColor: 'warm', title: stop.title, text: stop.text, h: 420,
                        buttons: [{ label: 'Cancel', run: closeDialog }].concat(stop.anyway ? [{ label: 'Clear anyway...', run: () => { closeDialog(); A.askClear(true); } }] : [], stop.running ? [] : [again]) });
                }
                const h = {
                    tick: (a) => { ticked = ticked.indexOf(a) >= 0 ? ticked.filter((x) => x !== a) : ticked.concat([a]); show(); },
                    // All units ticks every unit, the engine unit too (his car 2026-12-22: E-Sys cleared all, we would not); pressed
                    // again with everything ticked, it goes back to all but the engine
                    all: () => { const every = M.clearAll(units, mem); ticked = every.every((a) => ticked.indexOf(a) >= 0) && every.some(M.isEngine) ? M.clearDefaults(units, mem) : every; show(); },
                    cancel: closeDialog,
                    run: () => lock.run(() => (mem === 'info' ? doClearInfo : doClear)(units.filter((u) => ticked.indexOf(u.addr) >= 0))),
                };
                const show = () => {
                    const d = VIEW.clearDialog(units, ticked, h, mem);
                    if (V.dialog && V.dialog.open && V.dialog.d.ticked) { V.dialog.d = d; changed(); } else openDialog(d);
                };
                show();
            },
            askReset: (it) => askReset(it),
            askDone: (o) => askDone(o),
            askTyreSets: () => askTyreSets(),
            askMods: () => askMods(),
            askBaseline: () => askBaseline(),
            togglePart: (p) => {
                const on = P.parts.indexOf(p) >= 0;
                P.parts = P.parts.filter((x) => x !== p); P.partsOff = P.partsOff.filter((x) => x !== p);
                if (on) P.partsOff.unshift(p); else P.parts.push(p);
                P.partsOff = P.partsOff.slice(0, 3);
                if (demo) { demo.parts = P.parts.slice(); demo.partsOff = P.partsOff.slice(); }
                save(); changed();
            },
            addPart: () => {
                const dlg = Object.assign({ label: 'Add a part', title: 'Pick what you plan to change', pick: [], note: UI.look.black ? 'Picked parts show on the Service page and in the report you share with your mechanic.' : undefined, noteQuiet: true }, VIEW.popupSize('part', { w: 1080, h: 460 }));
                dlg.body = VIEW.addPartBody(S, { dialog: dlg }, A);
                dlg.buttons = [{ label: 'Cancel', run: closeDialog }, { label: 'Add', kind: 'primary', run: () => {
                    dlg.pick.forEach((p) => { if (P.parts.indexOf(p) < 0) P.parts.push(p); P.partsOff = P.partsOff.filter((x) => x !== p); });
                    if (demo) demo.parts = P.parts.slice();
                    save(); closeDialog();
                } }];
                openDialog(dlg);
            },
            pick: (p) => {
                const dlg = V.dialog && V.dialog.d;
                if (!dlg || !dlg.pick) return;
                const i = dlg.pick.indexOf(p);
                if (i >= 0) dlg.pick.splice(i, 1); else dlg.pick.push(p);
                dlg.buttons[1].label = dlg.pick.length ? 'Add ' + dlg.pick.length : 'Add';
                changed();
            },
        };

        /** The dialog while units are cleared: which one is asked now, as a silent one takes a while. */
        const clearing = (label) => (a, i, n, again) => {
            const d = { label: label, labelColor: 'bad', title: 'Clearing ' + (i + 1) + ' of ' + n + (again ? ' once more...' : '...'), text: M.unitName(a) + '. Keep the engine off. A unit that does not answer takes up to half a minute.', h: 300, buttons: [] };
            if (V.dialog && V.dialog.open) { V.dialog.d = d; changed(); } else if (shown) openDialog(d);
        };
        /** The scan after a clear: waits for one already running. The units it read, or null (nothing is known then). */
        async function scanAfter(addrs) {
            await new Promise((r) => setTimeout(r, 1500));
            for (let i = 0; reading && i < 120; i++) await new Promise((r) => setTimeout(r, 500));
            return (await scan(addrs)) ? live.units : null;
        }
        /** Why a clear could not begin, in words for the driver; the log keeps the rest. */
        const notBegun = (e) => (/engine/i.test(String(e && e.message)) ? 'Switch the engine off, ignition on, and try again.' : 'The car took no request. Ignition on, Health open, and try again.');

        /** D19: the report saved, a grant (engine off, confirmed), 14 FF FF FF, a new scan, what came back. */
        async function doClear(units) {
            const engine = units.some((u) => M.isEngine(u.addr));
            const names = units.map((u) => M.unitName(u.addr));
            const what = 'Fault memory cleared: ' + names.slice(0, 2).join(', ') + (names.length > 2 ? ' and ' + (names.length - 2) + ' more' : '') + (engine ? ', readiness reset' : '');
            if (useDemo()) {
                openDialog({ label: 'Clear fault memory', labelColor: 'info', title: 'Clearing...', text: 'Demo data: nothing is sent to the car.', h: 300, buttons: [] });
                await new Promise((r) => setTimeout(r, 900));
                const picked = units.map((u) => u.addr);
                demo.units.forEach((u) => { if (picked.indexOf(u.addr) >= 0) u.dtcs = u.dtcs.filter((d) => d.mem !== 'fault' || u.addr === 0x12); });
                if (engine) demo.obd = DEMO.obdAfterClear();
                demo.changes.unshift({ t: Date.now(), kind: 'info', text: what });
                return openDialog({ label: 'Cleared (demo)', labelColor: 'warm', h: engine ? 420 : 330, title: 'Cleared ' + units.length + (units.length === 1 ? ' unit' : ' units'),
                    text: VIEW.clearedText(engine ? [0x12] : [], [], engine),
                    buttons: engine ? [{ label: 'OK', run: closeDialog }, { label: 'See readiness', kind: 'primary', run: () => { closeDialog(); A.tab(1); A.mem('ready'); } }]
                        : [{ label: 'OK', kind: 'primary', run: closeDialog }] });
            }
            if (!(await engineOffNow())) return okDialog('Not cleared', 'Switch the engine off first', 'Clearing works only with the engine off and the ignition on, and never while driving.', 'warm');
            try { saveReport(); } catch (e) { return okDialog('Not cleared', 'The report could not be saved', String(e.message || e) + '\n\nNothing was cleared.', 'bad'); }
            // what the car was like, for the report: a unit that refuses gives only a code, not what it waits for
            const state0 = carState, off0 = P.lastDriveEnd ? Math.round((Date.now() - P.lastDriveEnd) / 1000) : null;
            log.info('clear: car state ' + state0 + ', engine off for ' + off0 + ' s');
            let res;
            try {
                await getLink();
                const grant = link.grant('clear', { confirmed: true, reportSaved: true });
                openDialog({ label: 'Clear fault memory', labelColor: 'bad', title: 'Clearing...', text: 'Asking every unit to clear its fault memory. Keep the engine off.', h: 300, buttons: [] });
                res = await link.clearFaults(grant, units.map((u) => u.addr), 'fault', (a, i, n, again) => { M.markCleared(P.log, Date.now(), a); save(); clearing('Clear fault memory')(a, i, n, again); });
            } catch (e) { log.warn('clear: ' + e); return okDialog('Not cleared', 'Nothing was cleared', notBegun(e), 'bad'); }
            P.lastClear = { t: Date.now(), mem: 'fault', car: state0, off: off0, cleared: res.cleared, failed: res.failed, tries: res.tries };
            { const done = Date.now(); res.cleared.forEach((a) => M.markCleared(P.log, done, a, true)); save(); }
            log.info('clear: ' + res.cleared.length + ' cleared, ' + res.failed.map((f) => f.addr.toString(16) + ' ' + f.why).join(', '));
            if (shown) openDialog({ label: 'Clear fault memory', labelColor: 'info', title: 'Reading the fault memories...', text: 'Checking what came back.', h: 300, buttons: [] });
            // a new scan always follows, whatever failed: the page never keeps the list from before the clear
            res = M.clearResult(res, await scanAfter(units.map((u) => u.addr)), 'fault');
            const engineCleared = res.cleared.some(M.isEngine), back = res.back, unread = res.unread;
            if (res.cleared.length) change('info', M.clearedWhat('Fault', res.cleared) + (engineCleared ? ', readiness reset' : ''));
            if (engineCleared) await readReadiness();
            const text = VIEW.clearedText(back, res.failed, engineCleared, unread, state0);
            openDialog({ label: res.cleared.length ? 'Fault memory cleared' : 'Not cleared', labelColor: back.length || unread.length || res.failed.length || engineCleared ? 'warm' : 'ok', h: engineCleared || res.failed.length ? 420 : 330,
                title: 'Cleared ' + res.cleared.length + ' of ' + units.length + (units.length === 1 ? ' unit' : ' units'), text: text,
                buttons: engineCleared && M.has(caps(), 'readiness') ? [{ label: 'OK', run: closeDialog }, { label: 'See readiness', kind: 'primary', run: () => { closeDialog(); A.tab(1); A.mem('ready'); } }]
                    : [{ label: 'OK', kind: 'primary', run: closeDialog }] });
        }

        /** No internet: what the uplink says is missing; Install Internet uplink when it is not on the car (lib/uplink.js). */
        function offlineDialog() {
            const w = Uplink.why();
            log.info('describe: offline, ' + w.title);
            if (!w.install) return okDialog('Describe faults', w.title, w.text, 'warm');
            openDialog({ label: 'Describe faults', labelColor: 'warm', h: 420, title: w.title, text: w.text,
                buttons: [{ label: 'Cancel', run: closeDialog }, { label: 'Install Internet uplink', kind: 'primary', run: async () => {
                    openDialog({ label: 'Internet uplink', labelColor: 'info', title: 'Asking the MGU Store...', text: 'It downloads and installs Internet uplink.', h: 300, buttons: [] });
                    // the waiting dialog always ends, also when asking the Store throws (F249)
                    const r = await Uplink.install({ app: 'p96_health' }).catch((e) => ({ ok: false, text: 'The MGU Store could not be asked: ' + String((e && e.message) || e).slice(0, 160) + '.' }));
                    log.info('uplink install: ' + (r.ok ? 'asked' : r.text));
                    okDialog('Internet uplink', r.ok ? 'Installing' : 'Not installed', r.text, r.ok ? 'ok' : 'warm');
                } }] });
        }

        /** Fetches the words of the units' faults (online.js) and shows what came. */
        async function describeNow(units) {
            openDialog({ label: 'Describe faults', labelColor: 'info', title: 'Downloading...', text: 'Asking the Paget96 Garage pages for the words.', h: 300, buttons: [] });
            let r;
            try { r = await Online.fetchTexts(ctx.dataDir, units); } catch (e) { r = { got: 0, missing: [], error: String((e && e.message) || e), texts: null }; }
            if (r.texts) T.setOnline(r.texts);
            log.info('describe: ' + r.got + ' units read, ' + r.missing.length + ' not there' + (r.error ? ', ' + r.error : ''));
            changed();
            if (r.error === 'offline') return offlineDialog();
            if (r.error && !r.got) return okDialog('Describe faults', 'Nothing came', 'The download failed: ' + r.error + '. Check the connection and try again.', 'warm');
            const left = M.noWords(S.units, T.known);
            if (left.length) return openDialog(VIEW.wordsDialog(left, closeDialog));
            okDialog('Describe faults', 'Every fault has its words', 'The words are kept for when the car is offline.', 'ok');
        }

        /** The info memory of the ticked units (31 01 0F 06): the report saved, a grant (engine off, confirmed), a new scan. */
        async function doClearInfo(units) {
            const names = units.map((u) => M.unitName(u.addr));
            const what = 'Info memory cleared: ' + names.slice(0, 2).join(', ') + (names.length > 2 ? ' and ' + (names.length - 2) + ' more' : '');
            if (useDemo()) {
                openDialog({ label: 'Clear info memory', labelColor: 'info', title: 'Clearing...', text: 'Demo data: nothing is sent to the car.', h: 300, buttons: [] });
                await new Promise((r) => setTimeout(r, 900));
                const picked = units.map((u) => u.addr);
                demo.units.forEach((u) => { if (picked.indexOf(u.addr) >= 0) u.dtcs = u.dtcs.filter((d) => d.mem !== 'info'); });
                demo.changes.unshift({ t: Date.now(), kind: 'info', text: what });
                return openDialog({ label: 'Cleared (demo)', labelColor: 'ok', h: 330, title: 'Cleared ' + units.length + (units.length === 1 ? ' unit' : ' units'),
                    text: 'Nothing came back.', buttons: [{ label: 'OK', kind: 'primary', run: closeDialog }] });
            }
            if (!(await engineOffNow())) return okDialog('Not cleared', 'Switch the engine off first', 'Clearing works only with the engine off and the ignition on, and never while driving.', 'warm');
            try { saveReport(); } catch (e) { return okDialog('Not cleared', 'The report could not be saved', String(e.message || e) + '\n\nNothing was cleared.', 'bad'); }
            let res;
            try {
                await getLink();
                const grant = link.grant('clear', { confirmed: true, reportSaved: true });
                openDialog({ label: 'Clear info memory', labelColor: 'bad', title: 'Clearing...', text: 'Asking every ticked unit to clear its info memory. Keep the engine off.', h: 300, buttons: [] });
                res = await link.clearFaults(grant, units.map((u) => u.addr), 'info', clearing('Clear info memory'));
            } catch (e) { log.warn('clear info: ' + e); return okDialog('Not cleared', 'Nothing was cleared', notBegun(e), 'bad'); }
            log.info('clear info: ' + res.cleared.length + ' cleared, ' + res.failed.map((f) => f.addr.toString(16) + ' ' + f.why).join(', '));
            if (shown) openDialog({ label: 'Clear info memory', labelColor: 'info', title: 'Reading the fault memories...', text: 'Checking what came back.', h: 300, buttons: [] });
            res = M.clearResult(res, await scanAfter([]), 'info');
            const back = res.back, unread = res.unread;
            if (res.cleared.length) change('info', M.clearedWhat('Info', res.cleared));
            let text = back.length ? 'Notes again at once in: ' + back.map(M.unitName).join(', ') + '. A unit writes a note again while what it noted still holds.' : unread.length ? '' : 'Nothing came back.';
            if (unread.length) text += (text ? '\n\n' : '') + 'No answer after the clear: ' + unread.map(M.unitName).join(', ') + '. Scan again to see if a fault came back.';
            if (res.failed.length) text += '\n\nNot cleared: ' + res.failed.map((f) => M.unitName(f.addr) + ' (' + UI.litText(f.why) + ')').join(', ') + '.';
            openDialog({ label: res.cleared.length ? 'Info memory cleared' : 'Not cleared', labelColor: back.length || unread.length || res.failed.length ? 'warm' : 'ok', h: 330,
                title: 'Cleared ' + res.cleared.length + ' of ' + units.length + (units.length === 1 ? ' unit' : ' units'), text: text,
                buttons: [{ label: 'OK', kind: 'primary', run: closeDialog }] });
        }

        /** D20: is the item one Health resets, does the cluster allow it now, then the confirmation. */
        async function askReset(it) {
            if (!it.resettable) return okDialog('Service item', it.name, (it.left ? 'The car says: ' + it.left + '.\n\n' : '') + 'Health does not reset this item. A workshop resets it after the work.', it.color || 'dim');   // every item opens its detail (I251, T337)
            if (useDemo()) return confirmReset(it);
            if (!engineStopped()) return okDialog('Not now', 'Switch the engine off first', 'A service item is reset only with the engine off and the ignition on.', 'warm');
            try {
                await getLink();
                const ok = M.resettableNow(await link.cbsResettable());
                if (ok == null) return okDialog('Not now', 'The instrument cluster did not answer', 'Try again in a moment, with the ignition on.', 'warm');
                if (ok.indexOf(it.id) < 0) return okDialog('Not now', 'The car does not allow resetting ' + it.name.toLowerCase() + ' now', 'The instrument cluster decides which items may be reset. Some need a workshop or the part changed first.', 'warm');
            } catch (e) { return okDialog('Not now', 'Reset not available', String(e.message || e), 'warm'); }
            confirmReset(it);
        }
        function confirmReset(it) {
            openDialog({ label: 'Reset service item', labelColor: 'warm', h: 360, title: 'Reset ' + it.name.toLowerCase() + '?',
                text: 'Only after the work was done. The car then counts this item down again from today, as after a workshop service.\n\nNow: ' + (it.left || 'not known') + '.',
                note: 'Only with the engine off and the ignition on.',
                buttons: [{ label: 'Cancel', run: closeDialog }, { label: 'Yes, reset', kind: 'bad', run: () => lock.run(() => doReset(it)) }] });
        }
        async function doReset(it) {
            if (useDemo()) {
                const e = demo.cbs.filter((x) => x.id === it.id)[0];
                if (e) { if (e.way) e.way = M.fmtThousands(M.CBS[it.id].km || 30000) + ' km'; else e.date = (function () { const d = new Date(); d.setMonth(d.getMonth() + (M.CBS[it.id].months || 24)); return ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); })(); }
                return okDialog('Reset (demo)', it.name + ' reset', 'Demo data: nothing was sent to the car.', 'ok');
            }
            try {
                await getLink();
                const grant = link.grant('cbs', { confirmed: true });
                openDialog({ label: 'Reset service item', labelColor: 'warm', title: 'Resetting...', text: 'Keep the engine off.', h: 300, buttons: [] });
                const before = await link.cbsRecord().catch(() => null);
                const ok = await link.cbsReset(grant, M.resetRequest(it.id));
                const after = await link.cbsRecord().catch(() => null);
                const a = after && after[it.id], b = before && before[it.id];
                if (!ok) return okDialog('Not reset', it.name + ' was not reset', 'The instrument cluster refused it. Nothing changed.', 'bad');
                change('ok', it.name + ' reset');
                okDialog('Reset', it.name + ' reset', (a ? 'The cluster now says ' + a.avail + ' %' + (b ? ' (service ' + b.count + ' -> ' + a.count + ')' : '') + '. ' : '') + 'The list updates within a minute.', 'ok');
            } catch (e) { log.warn('reset: ' + e); okDialog('Not reset', it.name + ' was not reset', String(e.message || e), 'bad'); }
        }

        /** Our intervals: mark one done today (the km Health counts start again), or change its interval. */
        function askDone(o) {
            const def = M.OURS.filter((x) => x.key === o.key)[0];
            const byEngine = o.key === 'oil' || o.key === 'plugs';
            const step = def.unit === 'km' ? 500 : 1, min = def.unit === 'km' ? 1000 : 1, max = def.unit === 'km' ? 200000 : 10;
            const u = def.unit === 'km' ? 'km' : 'y';
            const slMin = def.unit === 'km' ? 1000 : 1, slMax = def.unit === 'km' ? 60000 : 10, slStep = def.unit === 'km' ? 1000 : 1;
            const get = (k, d) => { const v = settings.get(k); return v == null ? d : v; };
            const bump = (k, d, dir, lo) => { settings.set(k, Math.max(lo, Math.min(max, get(k, d) + dir * step)), 'user'); changed(); };
            const dlg = { label: 'Service interval', title: o.name, h: UI.look.black ? 560 : 470, w: UI.look.black ? 1100 : undefined,
                // (the words and the two sliders are drawn by the view, so the pictures show this very dialog)
                body: VIEW.intervalBody(() => {
                    const now = Steady.now(), stale = useDemo() || def.unit !== 'km' ? null : M.kmStale(live.speedAt, now, engineStopped());
                    return { key: o.key, byEngine: byEngine, engineItem: o.key === 'oil' ? 'oil service' : 'spark plug item', unit: u, km: def.unit === 'km',
                        yours: get(def.setting, def.every), factory: get(def.facSetting, def.fac), slMin: slMin, slMax: slMax, slStep: slStep,
                        bumpYours: (dir) => bump(def.setting, def.every, dir, min), bumpFactory: (dir) => bump(def.facSetting, def.fac, dir, 0),
                        setYours: (v) => { settings.set(def.setting, v, 'user'); changed(); }, setFactory: (v) => { settings.set(def.facSetting, v, 'user'); changed(); },
                        remind: def.unit === 'km' ? 'Past your interval: a reminder every ' + M.distText(M.REMIND_KM, settings.get('units')) + ' until it is done.' : 'Past your interval: a reminder every month until it is done.',
                        before: M.doneLine(P.doneLog, o.key, settings.get('units')),
                        stale: stale == null ? null : live.speedAt ? 'Km last counted at ' + UI.T.hhmm(live.speedAt) + ': no speed from the car since.' : 'No speed from the car yet: the km are not counted.',
                        odo: def.unit === 'km' ? odoLine() : null,
                        // your own km a year, once the odometer was read over 60 days (M.kmPerYear)
                        year: def.unit === 'km' ? M.yearLine(useDemo() ? 14500 : M.kmPerYear(P.odo0, P.odo), settings.get('units')) : null };
                }),
                buttons: byEngine ? [{ label: 'Close', kind: 'primary', run: closeDialog }] : [{ label: 'Close', run: closeDialog }, { label: 'Done today', kind: 'primary', run: () => {
                    // a km count that stopped while the engine runs is not written into the log (I171, T231)
                    const stale = useDemo() || def.unit !== 'km' ? null : M.kmStale(live.speedAt, Steady.now(), engineStopped());
                    if (stale != null) {
                        return okDialog('Not saved', 'The km count is behind', (live.speedAt ? 'Health has had no speed from the car for ' + Math.round(stale / 60000) + ' min'
                            : 'Health has had no speed from the car since it started') + ' while the engine runs, so its km may be short. Mark it done again once the car sends its speed, or with the engine off.', 'warm');
                    }
                    P.done[o.key] = { km: P.km, engKm: P.engKm, t: Date.now() };
                    const odo = useDemo() ? null : odoNow();
                    P.doneLog = M.logDone(P.doneLog, odo == null ? { key: o.key, km: P.km, t: Date.now() } : { key: o.key, km: P.km, odo: odo, t: Date.now() });
                    if (demo) demo.used[o.key] = 0;
                    change('ok', o.name + ' marked done');
                    closeDialog();
                } }] };
            openDialog(dlg);
        }

        /*
         * Your tyre sets (I171, T231): summer, winter, all-season, each with its pressure and size per axle, and which
         * one is on the car. Kept in health.json, never sent to the car.
         */
        let tyreSel = null;
        function askTyreSets() {
            const ts0 = M.tyreSetsOf(P.tyreSets);
            tyreSel = ts0.on || tyreSel || M.TYRE_SETS[0][0];
            const put = (ts) => { P.tyreSets = ts; save(); changed(); };
            const step = (axle, f, dir) => put(M.tyreStep(P.tyreSets, tyreSel, axle, f, dir));
            const h = {
                sel: () => tyreSel,
                pick: (k) => { tyreSel = k; changed(); },
                step: step,
                set: (axle, f, v) => put(M.tyreSet(P.tyreSets, tyreSel, axle, f, v)),      // a slider's place (the black look)
                onCar: (on) => { const t = M.tyreSetsOf(P.tyreSets); t.on = on ? tyreSel : null; put(t); },
            };
            openDialog(Object.assign({ label: 'Tyre sets', title: 'Your tyre sets' }, VIEW.popupSize('tyres', { h: 470 }), {
                body: VIEW.tyreSetsBody(() => P.tyreSets, () => ({ units: settings.get('units'), [UN.PRESS_KEY]: settings.get(UN.PRESS_KEY) }), h),   // the Pressure choice too (T719)
                buttons: [{ label: 'Close', kind: 'primary', run: closeDialog }] }));
        }

        /*
         * Modifications (I201, T269): pick one, then Fitted today or Removed today; the date and the km go into the log
         * (the car's odometer when it was read in the last minutes). Kept in health.json, never sent to the car.
         */
        /*
         * A baseline (I266, T344): a snapshot taken when you tap Set baseline now on the History page, then only what
         * differs from it. Kept in health.json, never sent. The demo shows one of a month ago and never saves.
         */
        function baselineNow(S0, demoOn) {
            if (demoOn) {
                const b = M.baselineOf(S0, S0.at - 30 * M.DAY);
                if (b.score != null) b.score += 4;
                if (b.faults) b.faults = b.faults.slice(1);
                b.rest = 12.62;
                return { t: b.t, diff: M.baselineDiff(b, S0) };
            }
            return P.baseline && typeof P.baseline.t === 'number' ? { t: P.baseline.t, diff: M.baselineDiff(P.baseline, S0) } : null;
        }
        function askBaseline() {
            const set = () => {
                if (useDemo()) return okDialog('Demo', 'Not saved', 'Demo data: the baseline is set from the car, with the demo off.', 'dim');
                const S0 = build();
                P.baseline = M.baselineOf(S0, Date.now());
                save();
                change('ok', 'Baseline set');
                closeDialog();
            };
            const b = build().baseline;
            openDialog(Object.assign({ label: 'Baseline', title: b ? 'Since your baseline of ' + M.dayMonthYear(b.t) : 'No baseline yet' }, VIEW.popupSize('baseline', { w: 1080, h: 520 }), {
                body: VIEW.baselineBody(() => (S && S.baseline) || null),
                buttons: [{ label: 'Close', run: closeDialog }, { label: b ? 'Set again now' : 'Set baseline now', kind: 'primary', run: set }] }));
        }

        let modSel = null;
        function askMods() {
            modSel = modSel || M.MODS[0];
            const mark = (on) => {
                const odo = useDemo() ? null : odoNow(), e = { name: modSel, on: on, t: Date.now(), km: P.km };
                if (odo != null) e.odo = odo;
                P.mods = M.logMod(P.mods, e);
                save();
                change('ok', modSel + (on ? ' fitted' : ' removed'));
                changed();
            };
            const h = { sel: () => modSel, pick: (k) => { modSel = k; changed(); } };
            openDialog(Object.assign({ label: 'Modifications', title: 'What you fitted or removed' }, VIEW.popupSize('mods', { w: 1080, h: 500 }), {
                body: VIEW.modsBody(() => P.mods, () => settings.get('units'), h, odoLine),
                buttons: [{ label: 'Close', run: closeDialog }, { label: 'Removed today', run: () => mark(false) }, { label: 'Fitted today', kind: 'primary', run: () => mark(true) }] }));
        }

        /* ---------- reminders (I11): once a day per item, when Health is opened; and the widget ---------- */
        function reminders(S0) {
            const due = [];
            (S0.service || []).forEach((s) => { if (s.color !== 'ok') due.push(s.name + ': ' + s.left); });
            (S0.ours || []).forEach((o) => { if (o.remindText) due.push(o.name + ': ' + o.remindText); else if (o.frac != null && o.frac < 0.1) due.push(o.name + ' (your interval): ' + o.leftText); });
            if (S0.tyres && S0.tyres.leak) due.push(M.WHEEL_NAMES[S0.tyres.leak] + ' tyre: losing about ' + S0.tyres.perWeekText + ' a week more than the others');
            const bv = M.batteryVerdict(S0.battery && S0.battery.rest, S0.values.batteryWarn);
            if (bv.color === 'warm' || bv.color === 'bad') due.push('12 V battery: ' + bv.word.toLowerCase());
            return due;
        }
        function remindOnOpen() {
            if (useDemo()) return;
            const S0 = build(), day = Math.floor(Date.now() / DAY);
            // an interval past yours: once per 500 km step (its remindKey), whatever the day; the rest once a day
            const stepOf = {};
            (S0.ours || []).forEach((o) => { if (o.remindKey) stepOf[o.name] = o.remindKey; });
            const keyOf = (r) => { const n = r.split(':')[0]; return stepOf[n] ? 'step|' + stepOf[n] : n; };
            const fresh = reminders(S0).filter((r) => { const k = keyOf(r); return k.indexOf('step|') === 0 ? !P.reminded[k] : P.reminded[k] !== day; });
            if (!fresh.length || V.dialog) return;
            fresh.forEach((r) => { P.reminded[keyOf(r)] = keyOf(r).indexOf('step|') === 0 ? 1 : day; });
            save();
            okDialog('Reminder', fresh.length === 1 ? 'Coming up' : fresh.length + ' things coming up', fresh.slice(0, 4).join('\n\n'), 'warm');
        }
        const wcan = {};
        function renderWidget(inst) {
            const S0 = build(), sw = ctx.spec.startWidget || {}, size = sw.size || [384, 256];
            const due = reminders(S0);
            if (inst) {
                // while the demo is on the small widget says so in its title, the big one carries the amber DEMO (D26, F80)
                const cells = { Title: [inst.big ? '' : S0.demo ? 'Health (demo)' : 'Health', 'Text'],
                    TextRecordings: [inst.big ? '' : 'Score ' + (S0.score.value == null ? '--' : S0.score.value) + (S0.units ? '  .  ' + M.realFaults(S0.units).length + ' faults' : ''), 'Text'],
                    TextCam: [inst.big ? '' : due[0] || 'Nothing due', 'Text'], ProgressbarVisible: [!inst.big, 'Bool'],
                    Progress: [!inst.big && S0.score.value != null ? S0.score.value / 100 : 0, 'Float'] };
                Object.keys(cells).forEach((k) => ctx.widget.set(inst.spawnId, k, cells[k][0], cells[k][1]));
            }
            const key = size.join('x'), cv = (wcan[key] = wcan[key] || new ScaledCanvas(size[0], size[1], sw.scale || 1)).clear([0, 0, 0, 0]);
            const x0 = Math.round(size[0] * 0.14), y0 = Math.round(size[1] * 0.2), x1 = size[0] - x0;
            const c = { ok: UI.C.green, warm: UI.C.amber, bad: UI.C.red, dim: UI.C.dim }[S0.score.color];
            cv.text('HEALTH', x0, y0 + 14, 16, UI.C.orange, { font: 'bold', spacing: 1.5 });
            if (S0.demo) cv.text(UI.DEMO_MARK, x1, y0 + 14, 16, UI.C.amber, { font: 'bold', align: 'right', spacing: 1, literal: true });
            cv.text(S0.score.value == null ? '--' : String(S0.score.value), x0, y0 + 76, 56, UI.C.text, { font: 'num' });
            cv.text(S0.score.word, x0 + 92, y0 + 74, 18, c, { font: 'bold' });
            cv.roundRect(x0, y0 + 90, x1 - x0, 8, 4, UI.C.track);
            if (S0.score.value != null) cv.roundRect(x0, y0 + 90, Math.max(8, (x1 - x0) * S0.score.value / 100), 8, 4, c);
            (due.length ? due.slice(0, 2) : ['Nothing due']).forEach((d, i) => cv.text(d, x0, y0 + 126 + i * 24, 16, due.length ? UI.C.amber : UI.C.dim));
            return cv.canvas;
        }
        if (ctx.widget) ctx.widget.loop(1, renderWidget);
        // the reminders also while Health is open: a 500 km step passed on this drive shows without opening it again
        setInterval(safe('reminder', () => { if (shown) remindOnOpen(); }), 30000);

        /* ---------- drawing ---------- */
        let lastFrame = 0;
        async function render() {
            const now = Steady.now(), fps = UI.frameFps(settings.get('fps'), now);
            if (now >= lastFrame && now - lastFrame < 1000 / fps - 2) return;      // (before: the clock was set back)
            lastFrame = now;
            // draw only what changed (D36): the page's state (V without its values) and the model's version
            const sig = UI.frameSig([V, version, lock.sig(), keyPage.sig()], ['values']);
            if (S && !UI.frameDue(sig, now)) return;
            S = build();
            V.values = S.values; S.lock = lock;
            const cv = UI.zoom(ctx.canvas(UI.RW, UI.RH));
            // only the pages this car has, as the page's own tab bar (a hidden page in the menu sent a tap back to Overview)
            const pages = M.pagesFor(S.caps, S);
            if (cv.chrome) cv.chrome.tabs = UI.look.black ? UI.groupMenu(VIEW.groupsFor(S), V.page, V.mode, VIEW.menuOpt(S)) : UI.menu(pages.map((i) => VIEW.TABS[i]), pages.indexOf(V.page), V.mode);
            if (V.dialog) {
                V.dialog.a = UI.anim('p96health|dialog', V.dialog.open ? 1 : 0, 200);
                if (!V.dialog.open && V.dialog.a <= 0) V.dialog = null;
            }
            VIEW.draw(cv, S, V, A, (now - t0) / 1000);
            UI.frameDrawn(cv, sig, now);
            await ui.image('MAIN_GFX', cv);
            drawnAt = Steady.now();
        }
        if (ctx.onTab) ctx.onTab((i) => {
            if (!S) return;                    // the page is not drawn yet
            const pages = M.pagesFor(S.caps, S);
            // the black look's menu of groups gives the page itself
            const gp = UI.look.black, p0 = UI.menuPick(gp ? null : pages, i), pick = gp && typeof p0 === 'number' ? pages.indexOf(p0) : p0;
            if (pick === 'more') changed(); else if (pick === 'help' || pick === 'settings') { V.mode = pick; changed(); } else if (pick >= 0 && pages[pick] != null) { V.mode = 'main'; A.tab(pages[pick]); }
        });
        ui.onClick('BTN_PAGE', () => { if (!S) return; const pages = M.pagesFor(S.caps, S); A.tab(pages[UI.nextTab(Math.max(0, pages.indexOf(V.page)), pages.length, 1)]); });
        ui.onClick('BTN_SCAN', () => { scan(); });
        if (ctx.hideButton) { ctx.hideButton('BTN_PAGE'); ctx.hideButton('BTN_SCAN'); }
        var loop = ctx.loop('MAIN', 60, render);   // the most; render() paces itself (UI.frameFps)

        let engineTimer = null;
        function setShown(on) {
            if (on === shown) return;
            shown = on;
            link.setShown(on);
            watchShown(on);
            probeStart(on);
            watchReadiness();
            watchOdometer();
            watchEngine();
            watchCharging();
            watchHeadUnit();
            watchMdiff();
            watchZf();
            watchComfort();
            watchFinder();
            clearInterval(engineTimer); engineTimer = null;
            if (on) {
                getLink().then(() => {
                    if (!shown) return;
                    (parkedNow() && engineStopped() ? readEngine() : Promise.resolve()).then(() => scan()).then(() => { return readEngine(); }).then(() => probeEngine()).then(() => probeZf()).then(() => { if (shown) remindOnOpen(); return readIdents(); });
                    clearInterval(engineTimer);        // shown, hidden and shown again before the link was up: one timer
                    engineTimer = setInterval(safe('engine read', () => { if (shown && !reading) return readEngine(); }), 60000);
                });
            } else { keyPage.close(); V.dialog = null; lock.hidden(); save(); }
            changed();
        }
        ui.onVisible((name, on) => { if (name === 'MAIN') setShown(on); });
        if (ui.isVisible('MAIN')) setShown(true);
        settings.onChange(() => changed());
        log.info('Health started' + (P.nights.length ? ', ' + P.nights.length + ' nights kept' : ''));
    },
});
