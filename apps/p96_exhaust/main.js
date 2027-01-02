// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
// The gear decoding is adapted from the idrive7-apps kit (kit/runtime/car.js), MIT, Copyright (c) 2026
// cauliflowermossgrape; see NOTICE.
'use strict';
/**
 * Exhaust (Paget96 Garage, id p96_exhaust): the exhaust from the engine to the tail pipe. The flap with your own rules,
 * the particulate filter and its regenerations, the catalyst warm-up, how the sound is made and how to get a better one
 * without changing anything, and a setup page of what the exhaust has.
 *
 * Where the values come from:
 *   broadcast (always, nothing is sent to the car): CDS statusEngineSpeed2, statusEngineTemperature (coolant);
 *     Vehicle2 statusCarSpeed2 (the km Exhaust counts itself, also read every second); VehicleInformation statusGearboxDrive / DataPowerTrain2
 *     (gear; a manual's from Powertrain dataDisplayGearboxSecure, a manual G8x's from DisplayDataServer
 *     functionalLibraryData, kit/cluster-gear.js); FES statusFESVehicleDynamicSwitchHMI and, on M cars, MDrive controlDisplayMSystems (drive mode,
 *     lib/drivemode.js); EnvironmentalInformation ExteriorTemperature
 *   the engine unit, 22 <DID> (several in one request, lib/reads.js) through the kit's read-only link, while the screen is shown (exlink.js):
 *     soot, ash, filter load and temperature, exhaust after the catalyst, exhaust camshaft, load (model.js CATALOG);
 *     with the screen closed and the engine running: the filter (soot, load, temperature) every 5 s, so a regeneration
 *     on the road is seen; and load and exhaust temperature once a second, while a rule on them can decide a flap
 *
 * The one write (D21): the exhaust flap, 2F 60 FD on the engine unit (exlink.js check() lets nothing else through),
 * only when the flap control is armed in Settings (Simulated by default), on a button press, a change of what the
 * rules decide or the car coming up. Opening the app sends nothing by itself. With Flap by a held key on (Off by
 * default) a hold of the cruise control's Cancel key is a button press too (cancelkey.js).
 */
const fs = require('fs');
const path = require('path');
const mgu = require('./kit/mgu');
const Steady = require('./kit/steady');
const UI = require('./garage_ui');
const Report = require('./garage_report');
const E = require('./garage_engine');
const M = require('./model');
const R = require('./rules');
const F = require('./flap');
const VIEW = require('./view');
const face = require('./face')();          // the Salon look, where the whole screen is ours (lib/salonapp.js)
const DEMO = require('./demo');
const { ExLink } = require('./exlink');
const CK = require('./cancelkey');       // the flap on the cruise control's Cancel key (I505)
const WK = (function () { try { return require('./garage_wheelkey'); } catch (e) { return require('../../lib/wheelkey'); } })();      // the wheel key the driver picked
const { KeyPage } = (function () { try { return require('./garage_keypage'); } catch (e) { return require('../../lib/keypage'); } })();
const FS = (function () { try { return require('./garage_flapshare'); } catch (e) { return require('../../lib/flapshare'); } })();    // what the flap did, for the cluster, the HUD and the tone
const RS = (function () { try { return require('./garage_regenshare'); } catch (e) { return require('../../lib/regenshare'); } })();      // the regeneration state for the HUD and the cluster (T755)
const { RpmWatch } = require('./rpmwatch');
const ClusterGear = (function () { try { return require('./kit/cluster-gear'); } catch (e) { return require('../../kit/runtime/cluster-gear'); } })();
const Sleep = (function () { try { return require('./kit/sleep'); } catch (e) { return require('../../kit/runtime/sleep'); } })();
const Durable = (function () { try { return require('./kit/durable'); } catch (e) { return require('../../kit/runtime/durable'); } })();   // saves survive a power cut (T580, F402)
const Reads = (function () { try { return require('./garage_reads'); } catch (e) { return require('../../lib/reads'); } })();   // several values in one request (F110)
const { DriveMode } = (function () { try { return require('./garage_drivemode'); } catch (e) { return require('../../lib/drivemode'); } })();
const PIN = (function () { try { return require('./garage_pin'); } catch (e) { return require('../../lib/pin'); } })();     // the optional PIN lock (T264)
const G = (function () { try { return require('./garage_guard'); } catch (e) { return require('../../lib/guard'); } })();   // own timers guarded (F286)

const CDS = 'de.bmw.infotainment.vehicle.CDS', VEH = 'de.bmw.infotainment.vehicle.Vehicle2', VI = 'de.bmw.infrastructure.VehicleInformation';
const FES = 'de.bmw.infotainment.drivingexcitement.FES', ENV = 'de.bmw.infrastructure.EnvironmentalInformation';
const PT = 'de.bmw.powertrain.Powertrain', MDRIVE = 'de.bmw.infotainment.misc.MDrive', DDS = ClusterGear.DISPLAY_IFACE;
const HOUR = 3600000, MIN = M.MIN, STALE = 5000;
const ENGINE_STOPPED_RPM = 400;     // a hybrid's stopped engine leaves its run-down value (kit/car.js)
// the gear: names or wire numbers (G1 = 3 .. G10 = 12, R = 1, N_OR_P = 2), and DataPowerTrain2's selection (_1 = 5 ..)
const GEARS = { G1: 1, G2: 2, G3: 3, G4: 4, G5: 5, G6: 6, G7: 7, G8: 8, G9: 9, G10: 10, R: -1, N_OR_P: 0 };
const gearOf = (x) => (typeof x === 'number' ? (x >= 3 && x <= 12 ? x - 2 : x === 1 ? -1 : x === 2 ? 0 : undefined) : GEARS[x]);
const selGear = (x) => { const n = typeof x === 'number' ? x : /^_\d$/.test(String(x)) ? 4 + Number(String(x).slice(1)) : undefined; return n >= 5 && n <= 13 ? n - 4 : n >= 1 && n <= 4 ? 0 : undefined; };
const ORD = ['', '1st', '2nd', '3rd'];

mgu.run({
    async start(ctx) {
        const { ui, settings, log } = ctx;
        // Exhaust's own timers and callbacks (F229, F286): one that throws or rejects is logged with its place, at most a
        // line a minute per name with the count, and never ends the app: uncaught, the kit ends it, and on the head unit
        // a crash wipes its data folder (lib/guard.js)
        const warned = {};
        const appGuard = new G.Guard(log, { tag: 'exhaust' });
        const safe = (name, fn) => appGuard.wrap(name, fn);
        face.attach(ctx);       // the layout setting, and touch in the Standard layout
        const t0 = Steady.now();
        // the car on Home turns with a finger, sideways only, 35 degrees either way (owner 2026-12-01 22:35, 23:13: 70 in all)
        const C3 = (() => { try { return require('./garage_car3d'); } catch (e) { try { return require('../../lib/car3d'); } catch (e2) { return null; } } })();
        // a finger turns it from about 18 degrees one way to 23 the other (owner 2026-12-11, his screenshots: "to da bude maksimum")
        const TURN = !C3 ? { view: () => ({ yaw: 2.5, pitch: 70 }), down() {}, move() {}, up() {} } : C3.Turner({ yaw: 2.5, pitch: 70 }, { minPitch: 70, maxPitch: 70, yawSpan: 21, rest: 6000 });
        let carDrag = false;
        // every handler the kit calls is guarded too (T690, F205): a throw in one is logged, never the app's end
        if (ctx.onTouch) ctx.onTouch(safe('touch', (phase, x, y) => {
            const t = Steady.now(), b = VIEW.carBox.box;
            if (phase === 1) {
                if (!b || V.page !== M.HOME || V.mode !== 'main' || V.dialog || x < b.x || x >= b.x + b.w || y < b.y || y >= b.y + b.h) return false;
                TURN.down(x, y, t); carDrag = true; changed(); return true;
            }
            if (carDrag) { if (phase === 2) TURN.move(x, y, t); else { TURN.up(t); carDrag = false; } changed(); return true; }
            return false;
        }));

        /* ---------- what Exhaust keeps (data/exhaust.json) ---------- */
        const FILE = path.join(ctx.dataDir, 'exhaust.json');
        let P = {};
        try { P = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { /* first start */ }
        P = Object.assign({ rules: R.defaults(), modes: {}, flapLog: [], regens: [], loads: [], loadsKm: [], drives: [], ash: [], km: 0,
            warm: null, warmWhen: null, warmOutside: null, lightOffs: [], starts: [], setup: Object.assign({}, M.SETUP_DEFAULT), caps: {}, carKey: 'car' }, P);
        P.setup = M.migrateSetup(P.setup);
        const caps = () => (P.caps[P.carKey] = P.caps[P.carKey] || {});
        let saveTimer = null;
        const save = () => {
            if (saveTimer) return;
            saveTimer = setTimeout(safe('save', () => {
                saveTimer = null;
                P.savedAt = Date.now();
                try { Durable.writeWhole(FILE, JSON.stringify(P), { fs }); } catch (e) { log.warn('save: ' + e); }   // flushed before the rename (T580)
            }), 2000);
        };
        let loop = null;
        const changed = () => { if (loop && loop.kick) loop.kick(); };
        const found = (k, yes) => { if (M.found(caps(), k, yes)) { save(); changed(); } };
        /*
         * F111: a value was noted as "not on this car" from one refusal, which may be another app's (every app sees every
         * unit's replies), and was never asked again. Now it takes the unit's refusals in a row (lib/reads.js, and
         * REFUSED_AFTER below for the OBD reads); what was noted is forgotten at every start, so each value is asked again (the flap has its own rule below).
         */
        {
            Object.keys(P.caps || {}).forEach((car) => { const c = P.caps[car] || {}; Object.keys(c).forEach((k) => { if (c[k] === false && k !== 'flap' && k !== 'flap2') delete c[k]; }); });
        }
        // T753: a "no flap" saved from a "not now" or busy answer before T726 is forgotten once, so the car is asked again
        if (!(P.capsV >= 3)) { if (M.forgetFlapNo(P)) log.info('flap: an unproven "no flap" forgotten, asked again'); P.capsV = 3; }
        const PROBE_AGAIN_MS = [1000, 2000, 5000, 10000];
        const FLAP_AFTER_START_MS = 1500;      // the engine unit is through the start
        const REFUSED_AFTER = 3, refusedRow = {};
        /** One more refusal of key in a row (true once it is REFUSED_AFTER), or an answer (clears the count). */
        const refusedNow = (key, refused) => { if (!refused) { delete refusedRow[key]; return false; } return (refusedRow[key] = (refusedRow[key] || 0) + 1) >= REFUSED_AFTER; };
        /* the engine (lib/engine.js): fuel, cylinders, one or two engine units, asked once and kept (engine.json) */
        const engineStore = E.fileStore(fs, path.join(ctx.dataDir, 'engine.json'));
        let detector = null;
        const engineFacts = () => (detector ? detector.facts : engineStore.get() || {});

        /* ---------- live values ---------- */
        const v = {}, at = {};
        const seenModes = new Set(), driveMode = new DriveMode();
        let ownGear = false;          // the gearbox itself sends the engaged gear
        let clusterShows = false, displayShows = false;   // a gear in Powertrain's cluster value, in the cluster's display data
        const put = (k, x) => { if (x === null || x === undefined || (typeof x === 'number' && !isFinite(x))) return; v[k] = x; at[k] = Steady.now(); };
        const fresh = (k, ms) => (at[k] && Steady.now() - at[k] < (ms || STALE) ? v[k] : null);

        /** A value the car sends only when it changes (gear, drive mode, a warm coolant): it holds while the car is heard (its speed, read again every second); else for ms. */
        const held = (k, ms) => (at[k] && at.speed && Steady.now() - at.speed < 10000 ? v[k] : fresh(k, ms));

        const link = new ExLink(ctx.signals, log);
        let linkReady = null;
        const getLink = () => linkReady || (linkReady = link.init().catch((e) => { log.warn('diagnostic link: ' + e); return link; }));
        getLink();
        /*
         * The engine unit's values go out several in one request (lib/reads.js, F110). A read while neither the screen
         * nor a flap rule wants values is not sent (undefined), so it never counts as a unit that stopped answering.
         */
        const reader = new Reads.Reader({
            read: (addr, did) => (link.reading ? link.value(did, addr) : Promise.resolve(undefined)),
            readMany: (addr, dids) => (link.reading ? link.values(dids, addr) : Promise.resolve(undefined)),
            wake: (addr) => link.wake(addr),
        });
        UI.T.source(() => settings.get('timeZone'));   // times shown in the car's zone (Display card, Time zone)
        UI.T.watchCluster(ctx.signals, log);           // Auto: the offset of the cluster's own clock, once it sends it
        let carSeen = false;
        // Demo data is On or Off, Off by default; it never turns on by itself (owner, 2026-11-26 20:20, D26)
        const useDemo = () => UI.demoOn(settings.get('demo'));

        /* ---------- drives, cold starts and the km (always, from the broadcasts) ---------- */
        // one drive across a hybrid's engine stops and start-stop (T47): the record is saved at every stop and
        // updated while the same drive goes on; its minutes are the engine's running time
        let drive = null, lastSpeedT = 0, warmRec = null;
        const join = new E.DriveJoin();
        function engineStarted() {
            const now = Steady.now(), cl = held('coolant', 60000);
            // an OPEN the engine unit took with the ignition only may be gone after the start: it goes again now, not at the hold's next turn (F590)
            setTimeout(safe('flap after the start', () => control.linkUp()), FLAP_AFTER_START_MS);
            if (join.started(now) && drive) drive.runFrom = now;
            else drive = { start: Steady.date(now), coolant: cl, runMs: 0, runFrom: now };
            if (cl != null && cl < M.COLD_COOLANT) {
                warmRec = { start: now, curve: [], outside: held('outside', 600000) };
                log.info('cold start, coolant ' + cl + ' °C');
            }
        }
        function engineStopped() {
            const now = Steady.now();
            join.stopped(now);
            if (drive && drive.runFrom != null) {
                drive.runMs += now - drive.runFrom; drive.runFrom = null;
                if (M.keepDrive(P, drive)) save();
            }
            warmRec = null;
            if (P.traces) save();
        }
        // an engine speed that stops coming while the engine runs: only logged, the rules do not see it (rpmwatch.js, I490)
        let cdsProxy = null;
        const rpmWatch = new RpmWatch({ log: log, now: () => Steady.now(),
            read: () => (cdsProxy ? cdsProxy.getValue('statusEngineSpeed2', 3000) : undefined) });
        setInterval(safe('engine speed watch', () => rpmWatch.tick(fresh('speed', 2500) != null)), 1000);
        const bg = [
            [CDS, {
                statusEngineSpeed2: (x) => {
                    const r = M.CAR.rpm(x);
                    if (r === null) return;
                    const rpm = r < ENGINE_STOPPED_RPM ? 0 : r, was = v.rpm;
                    put('rpm', rpm); carSeen = true; rpmWatch.got(rpm);
                    if (!caps().rpm) found('rpm', true);
                    if (rpm > 0 && !(was > 0)) engineStarted();
                    if (rpm === 0 && was > 0) engineStopped();
                },
                statusEngineTemperature: (x) => {
                    const c = x && x.temperatureEngineDrive;
                    const cc = E.engineTemp(c, 'coolant');   // F307: out of range is no value
                    if (cc !== null) { put('coolant', cc); if (!caps().coolant) found('coolant', true); }
                },
            }],
            [VEH, {
                statusCarSpeed2: (x) => {
                    const kmh = M.CAR.speed(x), now = Steady.now();
                    if (kmh === null) return;
                    if (lastSpeedT && now - lastSpeedT < 5000 && kmh > 0.5) P.km += kmh * (now - lastSpeedT) / HOUR;
                    lastSpeedT = now; put('speed', kmh); join.speed(now, kmh);
                    if (!caps().speed) found('speed', true);
                },
            }],
            [VI, {
                statusGearboxDrive: (x) => { const g = gearOf(x && x.statusActualGearDrive); if (g !== undefined) { ownGear = true; put('gear', g); if (!caps().gear) found('gear', true); } },
                DataPowerTrain2: (x) => { const g = selGear(x && x.statusGearSelectionDrive); if (g !== undefined) { if (g > 0) ownGear = true; put('gear', g); if (!caps().gear) found('gear', true); } },
            }],
            // a manual's gear, from the cluster; a gearbox that sends its own wins
            [PT, {
                dataDisplayGearboxSecure: (x) => {
                    const g = ClusterGear.read(x);
                    if (ownGear) return;
                    clusterShows = !!g;
                    if (g) { put('gear', g.gear); if (!caps().gear) found('gear', true); } else if (!displayShows) at.gear = 0;
                },
            }],
            // a manual G8x sends neither: its gear is in the cluster's display data, used only when the two above show none
            [DDS, {
                functionalLibraryData: (x) => {
                    const g = ClusterGear.readDisplay(x);
                    displayShows = !!g;
                    if (ownGear || clusterShows) return;
                    if (g) { put('gear', g.gear); if (!caps().gear) found('gear', true); } else at.gear = 0;
                },
            }],
            [FES, {
                statusFESVehicleDynamicSwitchHMI: (x) => {
                    const raw = (x && typeof x === 'object' ? x.actualValueModeDrivingExperience : x);
                    if (raw === undefined || raw === null || raw === '' || raw === 'SIGNAL_UNBEFUELLT') return;
                    // every value is kept, a mode this app does not know too: an unknown one used to be dropped, so the
                    // mode stayed at the last known one (owner, 2026-12-01: Sport plus and Sport individual not seen)
                    if (!seenModes.has(String(raw))) { seenModes.add(String(raw)); log.info('drive mode from the car: ' + raw + ' = ' + R.modeWords(raw)); }
                    driveMode.fromCar(raw, R.modeClass(raw) !== null);
                    put('mode', driveMode.now());
                    if (R.modeClass(raw) === null) return;
                    if (!caps().mode) found('mode', true);
                    if (R.isPhevMode(raw)) hybridRules();
                },
            }],
            // an M car's own engine setting: the usual mode above can stay at Comfort there (F121)
            [MDRIVE, {
                controlDisplayMSystems: (x) => {
                    if (!driveMode.fromM(x)) return;
                    const raw = 'M Drive ' + JSON.stringify(x.controlDisplayEngineMode);
                    if (!seenModes.has(raw)) { seenModes.add(raw); log.info('engine setting from the car: ' + raw); }
                    put('mode', driveMode.now());
                    if (!caps().mode) found('mode', true);
                },
            }],
            [ENV, {
                ExteriorTemperature: (x) => {
                    const c = M.CAR.outside(x);
                    if (c === null) return;
                    put('outside', c);
                    if (!caps().outside) found('outside', true);
                },
            }],
        ];
        // the speed re-read every second: the car sends it only when it changes, so at a steady speed the km went uncounted (F315)
        Promise.all(bg.map((b) => ctx.signals.watch(b[0], '1', b[1], log, b[0] === VEH ? { pollMs: 1000 } : undefined)))
            .then((all) => { cdsProxy = all[0].proxy; return all; })
            .then((all) => log.info('signals: ' + all.map((s) => s.iface.split('.').pop() + (s.error ? ' (' + s.error + ')' : '')).join(', ')))
            .catch((e) => log.warn('signals: ' + e));

        /* ---------- the engine unit's values while the screen is shown (the filter and the rules' few in the background: bgTick) ---------- */
        let shown = false, reading = false;
        const pick = {};                 // value -> the catalog entry that answered
        let catNow = null;
        /**
         * The values this engine has: a diesel's unit has its own identifiers. The fuel may become known only after some
         * were asked (or in an older version were always asked) by the petrol list: what that found is forgotten once.
         */
        const catalog = () => {
            const cat = M.catalogFor(engineFacts().fuel, engineFacts().index);
            if (cat !== catNow) { if (catNow) Object.keys(pick).forEach((k) => { delete pick[k]; }); catNow = cat; }
            if (M.isDieselCatalog(cat) && caps().list !== 'diesel') {
                const c = caps();
                Object.keys(M.CATALOG).concat(Object.keys(cat)).forEach((k) => { delete c[k]; delete v[k]; delete at[k]; });
                c.list = 'diesel';
                save(); changed();
            }
            return cat;
        };
        /**
         * These values in one round: { key: value or null }. Each key's first catalog entry that answers is used from
         * then on; until then the next entry is asked in a second round when the first is refused. All keys of a round go
         * out together, several in one request once the reader knows their lengths.
         */
        async function readValues(keys) {
            const cat = catalog(), c = caps(), out = {};
            let todo = keys.filter((k) => cat[k] && !(c[k] === false && !pick[k])).map((k) => ({ k: k, tries: pick[k] ? [pick[k]] : cat[k], i: 0, refused: 0 }));
            while (todo.length) {
                // each entry goes to its own unit (the engine unit 0x12 unless it names another, the AdBlue tank's 0x0B)
                const got = {};
                for (const u of Array.from(new Set(todo.map((q) => q.tries[q.i].unit || 0x12)))) {
                    got[u] = await reader.read(u, todo.filter((q) => (q.tries[q.i].unit || 0x12) === u).map((q) => q.tries[q.i].did));
                }
                const next = [];
                todo.forEach((q) => {
                    const e = q.tries[q.i], r = (got[e.unit || 0x12] || {})[e.did];
                    out[q.k] = null;
                    if (!r) return;                                          // no answer (ignition off) or the screen left
                    const x = M.decode(e, r);
                    if (x !== null) { pick[q.k] = e; found(q.k, true); out[q.k] = x; return; }
                    if (Reads.none(r)) q.refused++;                          // busy or "not now" is no proof (F111)
                    if (++q.i < q.tries.length) next.push(q);
                    else if (q.refused === q.tries.length && !pick[q.k]) found(q.k, false);
                });
                todo = next;
            }
            return out;
        }
        const FAST = ['egt', 'pfTemp', 'soot', 'load', 'engLoad', 'regenState', 'noxIn', 'noxOut'], SLOW = ['ash', 'exVanos', 'catO2', 'sinceKm', 'gapKm', 'adblueKm', 'scrClean', 'dpDde', 'lastSootFrom', 'lastSootTo', 'filterLeftKm', 'adblueL'];
        // a diesel's engine page (T103): asked with the slow values, so the page can appear, and every round while it shows;
        // the injectors only as many as the engine has cylinders. A petrol's list has none of these: nothing more is asked
        const ENGINE_FAST = ['rail', 'railAsk', 'boost', 'boostAsk', 'egr', 'egrAsk', 'airMass', 'airAsk'];
        const engineSlow = () => ['ambient', 'fuelSince'].concat(M.INJ.slice(0, Math.min(6, Number(engineFacts().cylinders) || 6)));
        const enginePage = () => { try { return V.page === M.ENGINE && V.mode === 'main'; } catch (e) { return false; } };
        let slowAt = 0;
        // the regeneration's temperatures follow the car's own filter, with the screen never opened too
        const realFigures = () => M.regenFigures(M.engineFor(engineFacts(), caps(), P.setup));
        const regen = new M.Regen(P.regens, realFigures, P.sinceKm, (t) => Steady.date(t));
        const regenShare = new RS.RegenShare();
        async function readLoop() {
            if (reading) return;
            reading = true;
            try {
                await getLink();
                while (shown) {
                    // one round that throws does not end the reads while the page shows: the next one goes out (F249)
                    try {
                        if (useDemo() || !link.available) { await sleep(1000); continue; }
                        const slow = Steady.now() - slowAt > 30000;
                        const keys = FAST.concat(slow || enginePage() ? ENGINE_FAST : [], slow ? SLOW.concat(engineSlow()) : []);
                        if (slow) slowAt = Steady.now();
                        if (slow) await readEngine();      // first: the fuel says which list to ask
                        const got = await readValues(keys);
                        Object.keys(got).forEach((k) => { if (shown && got[k] !== null) put(k, got[k]); });
                        afterRead();
                        if (slow && !ashLeftAsked) await logAshLeft();
                        await sleep(700);
                    } catch (e) {
                        const t = 'engine values: ' + (e && e.message ? e.message : e);
                        if (warned.readLoop !== t) { warned.readLoop = t; log.warn(t); }
                        await sleep(2000);
                    }
                }
            } finally { reading = false; }
        }
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        /**
         * A petrol filter's identifier 48D0 may be the distance left until it is full of ash (I509), its scale is not
         * known: read once a start and only logged, beside the ash and the km, so drives far apart show how it counts.
         */
        let ashLeftAsked = false;
        async function logAshLeft() {
            const ash = fresh('ash', 120000);
            if (ash == null || engineFacts().fuel === 'diesel' || M.isDieselCatalog(catalog())) return;
            const r = await link.value(0x48D0);
            if (!r) return;                                                 // no answer, or the screen left: the next slow round
            ashLeftAsked = true;
            log.info('filter life, raw 48D0: ' + Array.from(r).map((b) => (b < 16 ? '0' : '') + b.toString(16)).join(' ') + ', ash ' + ash + ' g, ' + Math.round(P.km) + ' km counted by the app');
        }
        /** The engine's facts once a start, and on a diesel the AdBlue tank (OBD 01 85), every 30 s with the slow values. */
        async function readEngine() {
            const el = link.engineLink && link.engineLink();
            if (!el) return;
            if (!detector) detector = new E.Detector(el, engineStore, log);
            if (!detector.known()) { await detector.run(); changed(); }
            if (detector.facts.fuel === 'diesel' && caps().adblue !== false) {
                const r = await el.physical(0x12, 0x01, [0x85], 1500, (x) => (x[0] === 0x41 && x[1] === 0x85) || (x[0] === 0x7F && x[1] === 0x01)).catch(() => null);
                const lv = E.parseAdBlue(r);
                if (lv != null) { refusedNow('adblue', false); put('adblue', lv); found('adblue', true); } else if (r && refusedNow('adblue', Reads.none(r))) found('adblue', false);
            }
            // the standard OBD values T33 adds: the pressure across the particulate filter per bank (01 7A, 7B) and the
            // catalysts' own temperatures (01 3C bank 1, 3D bank 2); each asked until the car says it has none
            const obd = async (key, pid, parse) => {
                if (caps()[key] === false) return;
                const r = await el.physical(0x12, 0x01, [pid], 1500, (x) => (x[0] === 0x41 && x[1] === pid) || (x[0] === 0x7F && x[1] === 0x01)).catch(() => null);
                const x = parse(r, pid);
                if (x != null) { refusedNow(key, false); put(key, x); found(key, true); } else if (r && refusedNow(key, Reads.none(r) || r[0] === 0x41)) found(key, false);
            };
            if (detector.facts.engine !== false) {
                await obd('dp1', 0x7A, E.parseFilterDp); await obd('dp2', 0x7B, E.parseFilterDp);
                await obd('catT1', 0x3C, E.parseCatTemp); await obd('catT2', 0x3D, E.parseCatTemp);
            }
        }
        /** The regenerations kept once one ended. */
        function keepRegens() {
            if (!regen.changed) return;
            regen.changed = false; P.regens = regen.history; save(); changed();
            const r = P.regens[0];
            if (r && !r.unseen) log.info('regeneration over: ' + r.mins + ' min, soot ' + r.sootBefore + ' to ' + r.sootAfter + ' g, highest ' + r.peak + ' °C' + (r.cut ? ', cut short' : ''));
        }
        /**
         * The diesel filter's regeneration state for the HUD and the cluster (T755, regenshare.js): only from a read just
         * made, on a DPF, never the demo's; a state not known removes the note.
         */
        function shareRegen(now, pf) {
            try {
                const dpf = !useDemo() && M.engineFor(engineFacts(), caps(), P.setup).filter === 'dpf';
                const st = RS.stateOf({ dpf: dpf, running: !!regen.cur, regenState: fresh('regenState'), pfTemp: pf, soot: fresh('soot') });
                if (!st) { regenShare.clear(); return; }
                const end = Number(settings.get('regenEnd') || M.REGEN_TARGET) || M.REGEN_TARGET, r = regen.now(now, end) || {};
                const sinceKm = fresh('sinceKm', 120000), byCar = M.untilByAverage(sinceKm, fresh('gapKm', 120000));
                const untilKm = byCar != null ? byCar : M.untilBySoot(fresh('soot'), sinceKm, fresh('lastSootTo', 120000), fresh('lastSootFrom', 120000));
                regenShare.put(st, { start: r.start == null ? r.start : Steady.date(r.start), mins: r.mins, soot: fresh('soot'), progress: r.progress, minsLeft: r.minsLeft, untilKm: untilKm });
            } catch (e) { /* nothing shared this round */ }
        }
        let lastSootAt = 0, lastLoadAt = 0, lastLoadKm = -1e9, lastAshKm = -1e9;
        function afterRead() {
            const now = Steady.now(), date = Steady.date(now), was = regen.cur, hidden = !shown;
            // a car that refuses the filter's temperature: the exhaust's after the catalyst, which is what enters the filter
            const pf = fresh('pfTemp') != null ? fresh('pfTemp') : caps().pfTemp === false ? fresh('egt') : null;
            if (drive) P.traces = M.filterTrace(P.traces, drive.start, { pfTemp: pf, soot: fresh('soot') }, hidden, realFigures().hot);
            regen.feed(now, { pfTemp: pf, soot: fresh('soot'), load: fresh('load'), km: Math.round(P.km), odo: P.km,
                state: fresh('regenState'), sinceKm: fresh('sinceKm', 5000) });
            if (regen.cur && !was) log.info('regeneration started: soot ' + regen.cur.sootBefore + ' g, filter ' + Math.round(regen.cur.peak) + ' °C' + (hidden ? ', screen closed' : ''));
            keepRegens();
            // the counter is kept, so one that finished with the app closed is noticed at the next start
            if (regen.since != null && (P.sinceKm == null || Math.abs(P.sinceKm - regen.since) >= 1)) { P.sinceKm = regen.since; save(); }
            // the longest stretch between two the app saw, for the bar on the engine page (T453)
            if (regen.since != null && regen.since > (P.sinceLongest || 0) + 1) { P.sinceLongest = Math.round(regen.since); save(); }
            shareRegen(now, pf);
            const soot = fresh('soot');
            if (soot != null && now - lastSootAt > 10 * MIN) { lastSootAt = now; P.soots = (P.soots || []).concat([[date, Math.round(soot * 10) / 10]]).filter((p) => date - p[0] < 57 * M.DAY).slice(-1400); save(); }
            const load = fresh('load');
            if (load != null && now - lastLoadAt > 10 * MIN) { lastLoadAt = now; P.loads.push([date, Math.round(load * 10) / 10]); P.loads = P.loads.filter((p) => date - p[0] < 57 * M.DAY).slice(-1400); save(); }
            if (load != null && P.km - lastLoadKm > 10) { lastLoadKm = P.km; P.loadsKm.push([Math.round(P.km), Math.round(load * 10) / 10]); P.loadsKm = P.loadsKm.slice(-300); }
            const ash = fresh('ash', 60000);
            if (ash != null && P.km - lastAshKm > 200) {
                lastAshKm = P.km;
                const last = P.ash[P.ash.length - 1];
                if (!last || Math.abs(last[1] - ash) > 0.01 || P.km - last[0] > 2000) { P.ash.push([Math.round(P.km), Math.round(ash * 100) / 100]); P.ash = P.ash.slice(-200); save(); }
            }
            const cat = fresh('catO2', 60000);
            if (cat != null || fresh('egt') != null) P.setupFound = Object.assign(P.setupFound || {}, { cat: true });
            if (fresh('soot') != null) P.setupFound = Object.assign(P.setupFound || {}, { opf: true });
            // the cold start's warm-up curve, every 5 s for 5 minutes, with the screen closed too
            if (warmRec) {
                const s = Math.round((now - warmRec.start) / 1000), egt = fresh('egt'), cl = held('coolant', 60000);
                const lastS = warmRec.curve.length ? warmRec.curve[warmRec.curve.length - 1][0] : -5;
                if (egt != null && s - lastS >= 4) warmRec.curve.push([s, Math.round(egt), cl == null ? null : Math.round(cl)]);
                if (s > 300) {
                    if (warmRec.curve.length > 10) {
                        P.warm = warmRec.curve; P.warmWhen = 'Last cold start, ' + M.clock(Steady.date(warmRec.start)); P.warmOutside = warmRec.outside;
                        const lo = M.lightOff(warmRec.curve.map((p) => [p[0], p[1]]));
                        if (lo != null) { P.lightOffs.push(lo); P.lightOffs = P.lightOffs.slice(-10); }
                        save();
                    }
                    warmRec = null;
                }
            }
        }

        /* ---------- the flap ---------- */
        // no arming (owner 2026-12-02 01:52: the app works at once); the demo never reaches the car (its own control)
        const armed = () => true;
        // engine running or ignition on; a car that does not say its state goes by its engine speed, where it sends one
        const carState = Sleep.of(ctx.signals, log);
        const awake = () => fresh('rpm') > 0 || (carState.ignition() === null ? !at.rpm : carState.ignition());
        const closeLimit = () => F.limitOf(settings.get('closeLimit'));
        /** The engine speed a CLOSE goes by: a fresh one, 0 for an engine that surely stands (ignition only or off; the car stands and its last speed was 0), else null. */
        const engineRpm = () => {
            const r = fresh('rpm');
            if (r !== null) return r;
            return carState.state === 7 || carState.ignition() === false || (v.rpm === 0 && v.speed === 0 && carState.ignition()) ? 0 : null;
        };
        const mayClose = () => F.guard(true, false, engineRpm(), closeLimit(), armed()).why;
        const control = new F.FlapControl({ link: link, armed: armed, awake: awake, mayClose: mayClose, hold: () => settings.get('hold') !== false && settings.get('hold') !== 'off',
            mhd: () => settings.get('mhdFlap') === 'on', log: log, onChange: changed, guard: appGuard });
        const demoControl = new F.FlapControl({ link: null, armed: () => false, log: { info() {}, warn() {} }, onChange: changed, guard: appGuard });
        let demoFlaps = 1;
        demoControl.setUnits([{ addr: 0x12, el: true }]);
        /** The demo car of Settings (lib/engine.js DEMO_CARS): its flaps on the demo flap control. */
        const demoCar = () => E.demoCar(settings.get('demoCar'));
        function demoUnits() {
            const n = demoCar().flaps;
            if (n === demoFlaps) return;
            demoFlaps = n;
            demoControl.setUnits(n === 2 ? [{ addr: 0x12, el: true }, { addr: 0x13, el: true }] : n ? [{ addr: 0x12, el: true }] : [], 1);
        }
        const rules = new R.Rules(P.rules);
        /** A plug-in hybrid, seen by its own driving modes: its Electric modes rule, once, switched off (T331). */
        function hybridRules() {
            if (P.hybridRule || useDemo()) return;
            if (!rules.list.some((r) => r.when && r.when.kind === 'mode' && r.when.value === 'eco')) rules.list.push(R.hybridRule(rules.nextId()));
            P.hybridRule = true; P.rules = rules.list;
            log.info('plug-in hybrid: the Electric modes rule added (off)');
            save(); changed();
        }
        const demoRules = new R.Rules(R.defaults());
        let probed = false, probeTimer = null, probeTries = 0;
        /** The engine unit was asleep at the probe: again after 1, 2 and 5 s, then every 10 s, only with the screen shown, the ignition on or the engine running. */
        const probeLater = () => {
            if (probeTimer) return;
            probeTimer = setTimeout(safe('probe again', () => {
                probeTimer = null;
                if (probed) return;
                if (link.available && (shown || fresh('rpm') > 0 || carState.ignition() === true)) { link.wake(0x12); probe(); } else probeLater();
            }), PROBE_AGAIN_MS[Math.min(probeTries++, PROBE_AGAIN_MS.length - 1)]);
        };
        // called from timers, the link, settings and the screen without waiting: a rejection is the guard's, not the app's end
        const probe = safe('flap probe', () => probeOnce());
        async function probeOnce() {
            if (probed) return;
            await getLink();
            if (!link.available) return;
            probed = true;
            try {
                const units = await link.probe();
                if (!units.length && !link.answered) { probed = false; probeLater(); return; }       // no answer is no proof (F111)
                // a "not now" or busy refusal is no proof either: what was found counts, what was not is asked again (T726, F268)
                if (units.length > 0 || !link.unsure) found('flap', units.length > 0);
                if (units.length > 1 || !link.unsure) found('flap2', units.length > 1);
                if (units.length > 0 || !link.unsure) P.setupFound = Object.assign(P.setupFound || {}, { flaps: units.length });
                // what the engine unit reports fills in only what the driver has not set: a removed flap still answers
                if (units.length && !(P.setupUser || {}).flaps) P.setup.flaps = String(Math.min(2, units.length));
                control.setUnits(units, Number(settings.get('leftIs')) || 1);
                save(); changed();
                if (link.unsure && units.length < 2) { probed = false; probeLater(); }
            } catch (e) { probed = false; probeLater(); log.warn('flap probe: ' + e); }
        }
        link.onAvailable(safe('link', (on) => { if (on) { probeTries = 0; control.linkUp(); if (armed() || shown) probe(); } changed(); }));
        const guard = {}, decided = {};
        /** The sign on our own page: what the flap did after a held key, or why it was not closed. */
        let sign = null, signAt = 0, noClose = null;
        const showSign = (r) => { sign = FS.words(r); signAt = Steady.now(); setTimeout(safe('flap sign', changed), FS.SHOW_MS + 100); };
        const modeOf = (side) => P.modes[side] || P.modes.both || 'OEM';
        /** The rule values now: stale ones are none (an rpm older than 5 s holds no rule). */
        const ruleVals = () => {
            const d = UI.T.carNow();   // the car's time of day (the head unit keeps UTC)
            return { rpm: fresh('rpm'), speed: fresh('speed'), load: fresh('engLoad'), gear: held('gear', 10000), mode: held('mode', 3600000),
                coolant: held('coolant', 60000), minutes: d.getHours() * 60 + d.getMinutes(), egt: fresh('egt') };
        };
        function detailOf(r, vals) {
            if (!r) return 'no rule holds';
            const c = r.when, x = R.valueOf(c.kind, vals);
            if (c.kind === 'rpm') return R.thousands(x) + ' rpm' + (vals.gear > 0 ? ', ' + (ORD[vals.gear] || vals.gear + 'th') + ' gear' : '');
            if (c.kind === 'mode') return (R.modeWords(x) || '') + ' selected';
            if (c.kind === 'time') return 'at ' + R.hhmm(x);
            if (c.kind === 'gear') return (ORD[x] || x + 'th') + ' gear';
            const k = R.KINDS[c.kind];
            return k.label.toLowerCase().replace(' temp', '') + ' ' + R.amountText(c.kind, x);
        }
        /*
         * The week's time per state counts only while the car is on: an "off" entry in the flap's log ends the last state,
         * and what the flap does goes on from the next start. An app that ended with the car on is closed at its last save.
         */
        const weekOff = (t) => {
            const p = P.flapLog[0];
            if (!p || p.off) return;
            P.flapLog.unshift({ t: Math.max(p.t, t || Date.now()), action: 'OEM', off: true }); save();
        };
        const weekOn = (side, dd, r) => {
            if (!P.flapLog[0] || !P.flapLog[0].off || dd.action !== 'OEM') return;       // (an OPEN or CLOSE is logged as it goes)
            P.flapLog.unshift({ t: Date.now(), action: 'OEM', rule: null, reason: dd.reason, side: side, quiet: true }); save();
        };
        if (P.flapLog.length) weekOff(P.savedAt || P.flapLog[0].t);
        /** A few times a second: what the rules and the buttons want, and the flap sent there when it changed. */
        function flapTick() {
            const d = useDemo(), ctl = d ? demoControl : control, rs = d ? demoRules : rules;
            const vals = d ? Object.assign({ minutes: 18 * 60 + 42 }, DEMO.values(Date.now())) : ruleVals();
            rs.tick(vals);
            const limit = closeLimit();
            ctl.sides().forEach((side) => {
                const r = rs.pick(side);
                const dd = F.decide({ mode: d ? (demoModes[side] || demoModes.both || 'AUTO') : modeOf(side), rule: r, rpm: d ? vals.rpm : engineRpm(), limit: limit, armed: !d && armed(), paused: guard[side] });
                guard[side] = dd.paused;
                decided[side] = dd;
                const f = ctl.flaps[side];
                if (d) { if (f.requested !== dd.action) ctl.set(side, dd.action, true); return; }      // the demo's own flap does what its rules say
                if (!caps().flap) return;
                if (!awake()) { weekOff(); return; }              // switched off: goes when it is on
                weekOn(side, dd, r);
                if (dd.action === f.sent && !f.busy) return;
                if (f.busy && f.requested === dd.action) return;
                if (armed() && !link.available) return;           // the car asleep: goes when it comes up
                const prev = P.flapLog[0];
                ctl.set(side, dd.action);
                if (!prev || prev.action !== dd.action || prev.reason !== dd.reason) {
                    P.flapLog.unshift({ t: Date.now(), action: dd.action, rule: r && dd.action === r.action ? r.name : null, reason: dd.reason, detail: detailOf(r, vals), side: side });
                    P.flapLog = P.flapLog.slice(0, 400);
                    save();
                }
            });
        }
        setInterval(safe('flap', flapTick), 250);

        /**
         * With the screen closed, AUTO keeps working (D25): the values a switched-on rule needs from the engine unit (load,
         * exhaust temperature; F34) are read about once a second, only while a real flap is in AUTO and the engine runs
         * (the rpm broadcast): a parked car is never asked, so it can sleep (F82).
         *
         * The filter is read too, every 5 s while the engine runs: a regeneration comes on the road, with the map or
         * another app on the display, and before that none of those was seen (owner 2026-12-16).
         */
        let bgBusy = false, watchAt = 0;
        async function bgTick() {
            // the engine off for 2 minutes during one: kept now, the head unit may be off before the next drive
            if (regen.idle(Steady.now())) keepRegens();
            if (shown || reading || bgBusy) return;
            const auto = !useDemo() && caps().flap && fresh('rpm') > 0 && control.sides().some((s) => modeOf(s) === 'AUTO');
            const watch = useDemo() ? [] : M.watchKeys({ caps: caps(), fuel: engineFacts().fuel, running: fresh('rpm') > 0 });
            const due = watch.length > 0 && Math.abs(Steady.now() - watchAt) >= M.WATCH_MS - 500;      // (the tick is a second)
            const keys = Array.from(new Set((auto ? rules.diagKeys() : []).concat(due ? watch : [])));
            link.setBackground(keys.length > 0 || watch.length > 0);
            if (!keys.length) return;
            if (due) watchAt = Steady.now();
            bgBusy = true;
            try {
                await getLink();
                if (link.available && !shown) {
                    const got = await readValues(keys);
                    Object.keys(got).forEach((k) => { if (got[k] !== null) put(k, got[k]); });
                    if (due && !shown) afterRead();
                }
            } catch (e) { log.warn('background values: ' + e); }
            bgBusy = false;
        }
        setInterval(safe('background values', bgTick), 1000);

        /* ---------- the state the pages draw ---------- */
        const hist = { egt: [], load: [], rpm: [], seq: 0 };
        setInterval(safe('history', () => {
            if (useDemo()) return;
            [['egt', 'egt'], ['load', 'load'], ['rpm', 'rpm']].forEach((q) => { const a = hist[q[0]]; a.push(fresh(q[1], 10000)); if (a.length > 60) a.shift(); });
            hist.seq++;
        }), 1000);
        const values = () => {
            const o = {};
            VIEW.APP_ROWS.concat(UI.DISPLAY_SETTINGS, [E.DEMO_ROW]).forEach((r) => { const x = settings.get(r.key); if (x !== undefined) o[r.key] = r.key === 'closeLimit' ? String(closeLimit()) : r.key === 'leftIs' || r.key === 'regenEnd' ? String(x) : x; });
            return o;
        };
        let demoS = null, demoAt = 0, demoSetup = null;
        const demoModes = {};
        const modes = () => (useDemo() ? demoModes : P.modes);
        function build() {
            const now = Date.now(), d = useDemo();
            let S;
            const ctl = d ? demoControl : control, rs = d ? demoRules : rules;
            if (d) {
                if (!demoS || now - demoAt > 1000 || demoS.carId !== settings.get('demoCar')) { demoS = DEMO.state(now, demoCar()); demoS.carId = settings.get('demoCar'); demoAt = now; }
                demoUnits();
                const car = demoCar();
                S = Object.assign({}, demoS, { v: DEMO.values(now, car), setup: demoSetup || DEMO.setupFor(car), caps: M.capsForCar(car), engine: car });
            } else {
                // a diesel's own pressure across the filter (44ED) where the standard OBD 01 7A gives none (model.js CATALOG_DIESEL)
                const c = caps(), dpObd = fresh('dp1', 120000), dpDde = fresh('dpDde', 120000), dpOwn = dpObd == null && c.dp1 !== true && c.dpDde === true;
                S = { demo: false, at: now, live: carSeen || link.available, caps: dpOwn ? Object.assign({}, c, { dp1: true }) : c, v: {
                    rpm: v.rpm === 0 ? held('rpm') : fresh('rpm'), speed: fresh('speed'), gear: held('gear', 10000), mode: held('mode', 3600000), coolant: held('coolant', 60000),
                    outside: held('outside', 600000), soot: fresh('soot', 10000), ash: fresh('ash', 120000), load: fresh('load', 10000), pfTemp: fresh('pfTemp', 10000),
                    egt: fresh('egt', 10000), exVanos: fresh('exVanos', 120000), engLoad: fresh('engLoad', 10000), adblue: fresh('adblue', 120000), dp1: dpOwn ? dpDde : dpObd, dp2: fresh('dp2', 120000), catT1: fresh('catT1', 120000), catT2: fresh('catT2', 120000),
                    regenState: fresh('regenState', 10000), sinceKm: fresh('sinceKm', 120000), gapKm: fresh('gapKm', 120000),
                    lastSootFrom: fresh('lastSootFrom', 120000), lastSootTo: fresh('lastSootTo', 120000), filterLeftKm: fresh('filterLeftKm', 120000), adblueL: fresh('adblueL', 120000),
                    adblueKm: fresh('adblueKm', 120000), noxIn: fresh('noxIn', 10000), noxOut: fresh('noxOut', 10000), scrClean: fresh('scrClean', 120000),
                    rail: fresh('rail', 10000), railAsk: fresh('railAsk', 10000), boost: fresh('boost', 10000), boostAsk: fresh('boostAsk', 10000), ambient: fresh('ambient', 120000),
                    egr: fresh('egr', 10000), egrAsk: fresh('egrAsk', 10000), airMass: fresh('airMass', 10000), airAsk: fresh('airAsk', 10000), fuelSince: fresh('fuelSince', 120000),
                    inj: M.INJ.map((k) => fresh(k, 120000)), sinceLongest: P.sinceLongest || null },
                    hist: hist, regens: P.regens, loads: P.loads, soots: P.soots || [], loadsKm: P.loadsKm, drives: P.drives, ash: P.ash, kmNow: Math.round(P.km),
                    warm: P.warm, warmWhen: P.warmWhen, warmOutside: P.warmOutside, lightOffs: P.lightOffs, starts: P.starts,
                    flapLog: P.flapLog.filter((c) => !c.off && !c.quiet).slice(0, 5), flapWeekLog: P.flapLog, setup: P.setup, setupFound: P.setupFound || {} };
            }
            S.keyList = cancelKey.supported; S.keyName = WK.nameOf(flapKey()); S.keySeen = keySeen(); S.sign = sign && Steady.now() - signAt < FS.SHOW_MS ? sign : null;
            if (!S.engine) S.engine = M.engineFor(engineFacts(), S.caps, S.setup);
            S.fig = E.filterFigures(S.engine);
            S.until = M.untilNext(S.v.load, S.loadsKm, S.fig.mark);
            S.mark = S.fig.mark;
            S.rules = rs.list; S.held = rs.held;
            S.active = {};
            const views = {};
            ctl.sides().forEach((s) => { views[s] = ctl.view(s); const dd = decided[s]; if (dd && dd.rule && dd.action === dd.rule.action) S.active[s] = dd.rule.id; });
            const sideMode = {};
            ctl.sides().forEach((s) => { sideMode[s] = d ? (demoModes[s] || demoModes.both || 'AUTO') : modeOf(s); });
            S.flap = { sides: ctl.sides(), views: views, decided: Object.assign({}, decided), mode: sideMode[ctl.sides()[0]], sideMode: sideMode, armed: !d && armed() };
            // a diesel's regeneration: progress and time left down to the soot it ends near (Settings, I131)
            const regenEnd = S.engine && S.engine.filter === 'dpf' ? Number(settings.get('regenEnd') || M.REGEN_TARGET) || M.REGEN_TARGET : null;
            if (!d) S.regen = regen.now(Steady.now(), regenEnd);
            else if (V.regenDemo) S.regen = DEMO.regenNow(regenEnd);
            // the diesel filter's messages (T453): once a drive, once a regeneration, for 20 s (model.js dieselNotice)
            if (!d) {
                const sv = S.v, byCar = M.untilByAverage(sv.sinceKm, sv.gapKm);
                P.notes = P.notes || {};
                S.notice = M.dieselNotice({ dpf: !!(S.engine && S.engine.filter === 'dpf'), driveId: drive && fresh('rpm') > 0 ? drive.start : null,
                    regenStart: S.regen ? S.regen.start : null, untilKm: byCar != null ? byCar : M.untilBySoot(sv.soot, sv.sinceKm, sv.lastSootTo, sv.lastSootFrom),
                    typicalMins: M.typicalRegenMins(P.regens) }, P.notes, now);
                if (P.notes.changed) { delete P.notes.changed; save(); }
            }
            return S;
        }

        /* ---------- where the user is, and what the taps do ---------- */
        const V = { page: M.HOME, mode: 'main', side: 'both', ruleFirst: 0, dialog: null, helpSel: 0, edit: null, editPart: 'when', values: {} };
        // Settings, Send a report (lib/report.js), with the held wheel key while it is on and what the filter did on the last drives
        let keyLines = null;
        V.report = Report.forApp(ctx, { details: () => (keyLines ? keyLines() : []).concat(M.traceLines(P.traces, P.regens, Date.now())) });
        let S = null;
        const openDialog = (d) => { V.dialog = { d: d, open: true }; changed(); };
        const closeDialog = () => { if (V.dialog) V.dialog.open = false; V.edit = null; changed(); };
        const curRules = () => (useDemo() ? demoRules : rules);
        const saveRules = () => { if (!useDemo()) { P.rules = rules.list; save(); } changed(); };
        const editIndex = () => curRules().list.map((r) => r.id).indexOf(V.edit.id);
        const reopen = () => { if (V.edit) { V.dialog = { d: VIEW.ruleDialog(S || build(), V, A, editIndex()), open: true, a: V.dialog ? V.dialog.a : 0 }; changed(); } };
        const cond = () => V.edit[V.editPart === 'and' && V.edit.and ? 'and' : 'when'];

        const A = {
            tab: (i) => { V.page = i; changed(); },
            // a filter message put away before its 20 s (T453)
            noticeOff: () => { if (S && S.notice && P.notes) { P.notes[S.notice.key + 'At'] = 0; save(); } changed(); },
            help: () => { V.mode = V.mode === 'help' ? 'main' : 'help'; changed(); },
            settings: () => { V.mode = V.mode === 'settings' ? 'main' : 'settings'; changed(); },
            back: () => { V.mode = 'main'; changed(); },
            // the DEMO pill in the header: tapped (or pressed with the knob), the demo goes off at once
            demoOff: () => { settings.set('demo', 'off', 'user'); changed(); },
            signOff: () => { sign = null; changed(); },
            helpTopic: (i) => { V.helpSel = i; changed(); },
            setting: (k, x) => {
                if (k === PIN.ROW.key) { lock.set(x); return changed(); }
                if (k === 'flapKey') { if (x === 'pick') lock.run(() => { keyPage.open('pick'); changed(); }); else keyPage.open('try'); return changed(); }
                // disarming hands the flap back, and the shared rows (units, theme, language) change nothing on the car: no PIN
                if (VIEW.OWN_KEYS.indexOf(k) < 0 || (k === 'arm' && x === 'off')) return A.settingNow(k, x);
                lock.run(() => A.settingNow(k, x));
                changed();
            },
            settingNow: (k, x) => {
                if (k === 'arm' && x === 'on' && !armed()) return askArm();
                if (k === 'arm' && x === 'off' && armed()) return disarm();
                settings.set(k, x, 'user');
                if (k === 'leftIs') control.setUnits(control.units, Number(x) || 1);
                if (k === 'hold' || k === 'arm') control.settingsChanged();
                changed();
            },
            flapSide: (s) => { V.side = s; changed(); },
            // all: both flaps, whichever side the page has picked. false: a CLOSE over the engine speed limit, dropped (owner, 2026-12-23)
            flapMode: (m, all) => {
                const no = m === 'CLOSED' && !useDemo() ? mayClose() : null;
                if (no) {
                    log.info('CLOSE not taken: ' + (no === 'rpm' ? 'engine over ' + closeLimit() + ' rpm' : 'no engine speed'));
                    noClose = { state: 'failed', mode: 'closed', why: no === 'rpm' ? 'high' : 'nospeed' };
                    showSign(noClose); changed();
                    return false;
                }
                const ctl = useDemo() ? demoControl : control;
                const sides = !all && V.side && V.side !== 'both' && ctl.flaps[V.side] ? [V.side] : ctl.sides();
                const mo = modes();
                sides.forEach((s) => { mo[s] = m; });
                if (ctl.flaps.both) mo.both = m;
                save();
                // a press always sends what it asks (even when it is what was sent last)
                if (!useDemo()) {
                    flapTick();
                    sides.forEach((s) => { const dd = decided[s]; if (dd && (!armed() || link.available)) control.set(s, dd.action, true); });
                } else sides.forEach((s) => { flapTick(); const dd = decided[s]; if (dd) demoControl.set(s, dd.action, true); });
                changed();
                return true;
            },
            ruleToggle: (id) => { const r = curRules().list.filter((x) => x.id === id)[0]; if (r) { r.on = !r.on; saveRules(); } },
            ruleScroll: (dir) => { V.ruleFirst = Math.max(0, (V.ruleFirst || 0) + dir); changed(); },
            ruleOpen: (id) => {
                const r = id == null ? null : curRules().list.filter((x) => x.id === id)[0];
                V.edit = R.draft(r);
                if (!r) { const k = M.kindsFor(useDemo() ? M.ALL_CAPS : caps()); if (k.indexOf(V.edit.when.kind) < 0) V.edit.when = R.condFor(k[0]); }
                V.editPart = 'when';
                V.dialog = null;
                reopen();
            },
            closeDialog: closeDialog,
            openDialog: openDialog,
            part: (p) => { V.editPart = p; reopen(); },
            kind: (k) => { const p = V.editPart === 'and' && V.edit.and ? 'and' : 'when'; V.edit[p] = R.condFor(k, V.edit[p]); reopen(); },
            op: (o) => { cond().op = o; reopen(); },
            modeValue: (m) => { cond().value = m; reopen(); },
            step: (dir, part) => { R.stepCond(cond(), dir, part); reopen(); },
            // the black look's slider: the value it was let go on (the rule being edited, nothing is sent to the car)
            setValue: (shown, part) => { R.setCond(cond(), shown, part); reopen(); },
            action: (a) => { V.edit.action = a; reopen(); },
            flapOf: (s) => { V.edit.flap = s; reopen(); },
            addAnd: () => { V.edit.and = R.condFor(V.edit.when.kind === 'mode' ? 'rpm' : 'mode'); V.editPart = 'and'; reopen(); },
            dropAnd: () => { delete V.edit.and; V.editPart = 'when'; reopen(); },
            ruleSave: () => {
                const rs = curRules(), d = V.edit;
                if (!d.flap || d.flap === 'both') delete d.flap;
                if (d.id == null) { d.id = rs.nextId(); d.name = R.autoName(d); rs.list.push(d); }
                else {
                    const i = editIndex();
                    const old = rs.list[i];
                    if (!old || JSON.stringify(old.when) !== JSON.stringify(d.when) || old.action !== d.action) d.name = old && /^(Quiet start|Full throttle|Night|Town speed)$/.test(old.name) && old.when.kind === d.when.kind ? old.name : R.autoName(d);
                    if (i >= 0) rs.list[i] = d;
                }
                rs.set(rs.list);
                saveRules(); closeDialog();
            },
            ruleDelete: () => { const rs = curRules(), i = editIndex(); if (i >= 0) { rs.list.splice(i, 1); rs.set(rs.list); } saveRules(); closeDialog(); },
            ruleUp: () => { const rs = curRules(), i = editIndex(); if (i > 0) { const x = rs.list[i]; rs.list[i] = rs.list[i - 1]; rs.list[i - 1] = x; rs.set(rs.list); } saveRules(); closeDialog(); },
            setup: (k, x) => {
                if (useDemo()) demoSetup = Object.assign({}, demoSetup || (demoS ? demoS.setup : M.SETUP_DEFAULT), { [k]: x });
                else { P.setup[k] = x; P.setupUser = Object.assign(P.setupUser || {}, { [k]: true }); save(); }
                changed();
            },
        };
        /*
         * The PIN lock (lib/pin.js, T264): off until the driver sets a PIN in Settings. Locked, OPEN, CLOSE, the rules and
         * the flap's settings ask for it first; looking around never does, nor AUTO, which gives the flap back to the rules
         * and the car. What was set before goes on as set: the rules, the favourite button, the Cancel key (flapMode).
         */
        const lock = V.lock = PIN.fileLock(path.join(ctx.dataDir || '.', 'pin.json'), () => Steady.now(), log);
        const flapMode = A.flapMode;
        lock.guard(A, ['tab', 'noticeOff', 'help', 'settings', 'back', 'demoOff', 'helpTopic', 'setting', 'settingNow', 'flapSide', 'flapMode', 'ruleScroll', 'closeDialog', 'openDialog', 'setup']);
        A.flapMode = (m, all) => { if (m === 'AUTO') return flapMode(m, all); lock.run(() => flapMode(m, all)); changed(); };
        setInterval(safe('pin', () => lock.tick()), 1000);
        function askArm() {
            openDialog({ label: 'Flap control', labelColor: 'warm', h: 400, title: 'Arm the flap control?',
                text: 'From now on the app commands the real exhaust flap, the way a workshop tester does: BMW\'s own flap control on the engine unit, OPEN, CLOSE and hand back (CAR). The rules on the Flap page decide in AUTO.\n\nCAR always hands it back to the car. The engine unit takes back a command it is not sent again within about 20 s.',
                note: 'Try it standing first. Disarm it before a workshop visit or an emissions test.',
                buttons: [{ label: 'Cancel', run: closeDialog }, { label: 'Yes, arm it', kind: 'bad', run: () => { settings.set('arm', 'on', 'user'); control.settingsChanged(); closeDialog(); probe(); } }] });
        }
        /** Disarming hands every flap that the app holds back to the car first, then sends nothing any more. */
        async function disarm() {
            const held = control.sides().filter((s) => control.flaps[s].sent !== 'OEM');
            if (held.length && link.available) { try { await Promise.all(held.map((s) => control.set(s, 'OEM', true))); } catch (e) { log.warn('hand back: ' + e); } }
            settings.set('arm', 'off', 'user');
            control.settingsChanged();
            changed();
        }

        /* ---------- drawing ---------- */
        let lastFrame = 0;
        const faceAct = Object.assign({}, A, { set: A.setting });
        async function render() {
            const now = Steady.now(), fps = UI.frameFps(settings.get('fps'), now);
            if (now >= lastFrame && now - lastFrame < 1000 / fps - 2) return;      // (before: the clock was set back)
            lastFrame = now;
            S = build();
            V.values = values();
            V.values[PIN.ROW.key] = lock.on ? 'on' : 'off'; V.values.flapKey = 'try';
            // draw only what changed (D36): the page's state (V without its values); moving values and animations keep drawing
            // the moving numbers in the signature, rounded: a new value draws on the next frame, not after the 200 ms rest
            const vv = S.v || {}, r1 = (x) => (typeof x === 'number' ? Math.round(x * 100) : null);
            const live = Object.keys(vv).sort().map((k) => r1(vv[k]));
            const sig = UI.frameSig([V, S.flap && S.flap.views, S.flap && S.flap.mode, S.active, S.held, live, V.carView, lock.sig(), keyPage.sig(), S.sign, S.keyList, S.keySeen], ['values', 'lock', 'keys']);
            const st = { page: V.mode, tab: V.page, settings: V.values, report: V.report, demo: S.demo, keys: V.keys, lock: lock, moving: !S.demo && vv.speed > 3, edit: V.edit, dialog: V.dialog };
            if (await face.render({ v: S, st: st, act: faceAct, t: (now - t0) / 1000, sig: sig, moving: st.moving })) { if (V.dialog && !V.dialog.open) V.dialog = null; return; }
            if (!UI.frameDue(sig, now)) return;
            const cv = UI.zoom(ctx.canvas(UI.RW, UI.RH));
            const pages = M.pagesFor(S.caps, S.engine), names = M.tabsFor(S.engine);
            if (cv.chrome) cv.chrome.tabs = UI.groupMenu(M.groupsFor(S.caps, S.engine), V.page, V.mode);
            void pages; void names;
            if (V.dialog) {
                V.dialog.a = UI.anim('p96exhaust|dialog', V.dialog.open ? 1 : 0, 200);
                if (!V.dialog.open && V.dialog.a <= 0) V.dialog = null;
            }
            V.carView = TURN.view(now);
            VIEW.draw(cv, S, V, A, (now - t0) / 1000);
            UI.frameDrawn(cv, sig, now);
            await ui.image('MAIN_GFX', cv);
        }
        const pagesNow = () => M.pagesFor(S ? S.caps : caps(), S ? S.engine : null);
        const step = (dir) => { const p = pagesNow(), i = p.indexOf(V.page); V.page = p[UI.nextTab(Math.max(0, i), p.length, dir)]; V.mode = 'main'; changed(); };
        if (ctx.onTab) ctx.onTab(safe('tab', (i) => {
            const pick = UI.menuPick(null, i);     // the group's page, or help, settings
            if (pick === 'more') changed();
            else if (pick === 'help' || pick === 'settings') { V.mode = pick; changed(); }
            else if (typeof pick === 'number' && pick >= 0) { V.mode = 'main'; A.tab(pick); }
        }));
        ui.onClick('BTN_PAGE', safe('next page', () => step(1)));
        ui.onClick('BTN_PREV', safe('previous page', () => step(-1)));
        ui.onClick('BTN_SETTINGS', safe('settings button', () => A.settings()));
        if (ctx.hideButton) { ctx.hideButton('BTN_PAGE'); ctx.hideButton('BTN_PREV'); }
        loop = ctx.loop('MAIN', 60, render);   // the most; render() paces itself (UI.frameFps)

        let hiddenAt = 0;
        function setShown(on) {
            if (on === shown) return;
            shown = on;
            link.setShown(on);
            if (on) {
                safe('engine values', readLoop)(); probe();
                // back after a minute or more: Home, the flap's buttons in reach (owner 2026-11-27 22:20, proposed (claude))
                if (hiddenAt && Steady.now() - hiddenAt > 60000 && V.mode === 'main' && !V.dialog) V.page = M.HOME;
                openAction();
            } else { V.dialog = null; V.edit = null; keyPage.close(); lock.hidden(); save(); hiddenAt = Steady.now(); }
            changed();
        }
        /** The app opened: what the settings say a press on its favourite button does to the flap. */
        function openAction() {
            const act = settings.get('openAction') || 'none', S0 = S || build();
            if (act === 'none' || !M.has(S0.caps, 'flap')) return;
            const mo = modes(), ctl = useDemo() ? demoControl : control, cur = mo.both || mo[ctl.sides()[0]] || 'AUTO';
            const m = act === 'open' ? 'OPEN' : act === 'close' ? 'CLOSED' : cur === 'OPEN' ? 'AUTO' : 'OPEN';
            V.page = M.HOME; V.mode = 'main';
            log.info('opened: the flap set to ' + m + ' (' + act + ')');
            flapMode(m);
        }
        /** The flap on a held wheel key: read only while the setting is on, the ignition is on and its flap is known; on the road too. */
        const flapKey = () => WK.keyOf(P.wheelKey);
        const share = new FS.FlapShare();
        let keySaid = null;
        /** The other apps learn which key is taken, and that a sign may come, so the HUD app is ready for it. */
        const tellKey = () => {
            const on = !useDemo() && !!CK.actionOf(settings.get('cancelFlap')) && caps().flap === true, how = settings.get('flapSign') || 'on';
            const use = on ? [{ key: flapKey(), from: WK.HOLD_MS, to: WK.LONG_MS }] : [], said = JSON.stringify(use);
            if (said !== keySaid && WK.publish('p96_exhaust', 'Exhaust', use)) keySaid = said;
            share.ready(on && how !== 'off' ? { show: true, sound: how === 'sound' } : null);
        };
        setInterval(safe('wheel key table', tellKey), 1000);
        /** After a hold: once every flap's command is over and read back, what the car says, on the page and for the others. */
        const tellFlap = async (m) => {
            const sides = control.sides(), there = !armed() || link.available;
            if (there) await Promise.all(sides.map((s) => control.flaps[s].flight));
            const r = FS.result(m, sides.map((s) => control.view(s)), there);
            // (notNow is not in the view: a "not now" is held and sent again)
            if (r.why === 'refused' && sides.some((s) => control.flaps[s].notNow)) r.why = 'busy';
            log.info('wheel key: flap ' + r.state + (r.why ? ' (' + r.why + ')' : ''));
            if ((settings.get('flapSign') || 'on') === 'off') return;
            showSign(r); share.put(r); changed();
        };
        const cancelKey = new CK.CancelKey({ log: log, signals: ctx.signals, key: flapKey,
            action: () => (!useDemo() && caps().flap && link.available ? settings.get('cancelFlap') : null),
            // a standing car may send its speed only when it changes: an old exact 0 stands while the ignition is known to be on
            car: () => ({ speed: v.speed === 0 && carState.ignition() ? 0 : fresh('speed', 2500), cond: carState.state, awake: awake() }),
            read: () => link.readKey(),
            onHold: (action) => {
                const mo = modes(), m = CK.nextMode(action, mo.both || mo[control.sides()[0]] || 'AUTO');
                log.info('wheel key held: the flap set to ' + m);
                if (flapMode(m, true) === false) { if ((settings.get('flapSign') || 'on') !== 'off') share.put(noClose); return; }
                tellFlap(m).catch((e) => log.warn('flap sign: ' + (e && e.message || e)));
            } });
        /** What the held key saw last, for its row in Settings; null while the setting is off. */
        const keySeen = () => (useDemo() || !CK.actionOf(settings.get('cancelFlap')) ? null : !link.available ? 'Now: no link to the car, wheel keys are not read' : caps().flap ? cancelKey.seen() : null);
        keyLines = () => (keySeen() ? cancelKey.lines() : []);
        const keyPage = V.keys = new KeyPage({ hold: cancelKey, app: 'p96_exhaust', key: flapKey, live: () => link.available, now: () => Steady.now(),
            save: (k) => { P.wheelKey = k; save(); log.info('wheel key: ' + WK.nameOf(k)); tellKey(); changed(); },
            other: 'Put Exhaust on one of the car\'s favourite buttons instead. With Settings, When the app opens, one press sets the flap and shows it.' });
        setInterval(safe('wheel key', () => { const r = cancelKey.tick(); if (keyPage.mode) changed(); return r; }), CK.TICK_MS);
        ui.onVisible(safe('shown', (name, on) => { if (name === 'MAIN') setShown(on); }));
        if (ui.isVisible && ui.isVisible('MAIN')) setShown(true);
        settings.onChange(safe('setting', (k) => { if (k === 'arm' || k === 'hold') control.settingsChanged(); if (k === 'arm' && armed()) probe(); changed(); }));
        if (armed()) probe();
        log.info('Exhaust started' + (armed() ? ', flap control armed' : ', flap control simulated'));
    },
});
