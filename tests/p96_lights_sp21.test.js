// SPDX-License-Identifier: GPL-3.0-only
'use strict';
// Lights' high beam strobe on a BCP_SP21 body controller (apps/p96_lights/strobe.js) against the controller as its
// software reads: what it sends, how long the high beam is lit, the driver's own high beam, and how a run ends.
//   node tests/p96_lights_sp21.test.js
const { Strobe } = require('../apps/p96_lights/strobe');

let fails = 0, checks = 0;
const ok = (c, msg) => { checks++; if (!c) { fails++; console.log('FAIL ' + msg); } };
const hex = (b) => b.map((x) => (x < 16 ? '0' : '') + x.toString(16).toUpperCase()).join(' ');
const log = { info() {}, warn() {} };

(async () => {
    // BCP_SP21 (0x10, 22 D542 33 bytes): the controller as its software reads. Each 20 ms cycle takes the last light function
    // write, its countdown is time / 2 cycles, counted down every cycle; the high beam is lit while the driver's own
    // request or that countdown is on; time 0 ends the countdown only; leaving the session does not end it.
    {
        const sp21 = (clock, o) => {
            const opt = o || {}, sent = [], lit = [];
            let t = 0, slot = null, count = 0, driver = !!opt.driver, writes = 0, session = 1;
            const status = () => { const b = new Array(27).fill(0); b[5] = driver || count > 0 ? 1 : 0; return [0x62, 0xD5, 0x42].concat(b, [0xFD, 0xFD, 0xFD]); };
            const run = (to) => {
                while (t + 20 <= to) {
                    t += 20;
                    if (slot) { if (slot[0] === 5) count = slot[1] >> 1; slot = null; }
                    lit.push([t, driver || count > 0, driver]);
                    if (count) count--;
                }
            };
            return {
                sent, lit, run, get t() { return t; },
                async physical(target, sid, data) {
                    sent.push(hex([target, sid].concat(data)));
                    clock.t += opt.latency || 200; run(clock.t);
                    await new Promise((r) => setImmediate(r));
                    if (target !== 0x10) return null;
                    if (sid === 0x22) return data[0] === 0xD5 && data[1] === 0x42 ? status() : [0x7F, 0x22, 0x31];
                    if (sid === 0x10) { session = data[0]; return [0x50, data[0], 0, 0x32, 0x01, 0xF4]; }
                    if (sid !== 0x2E || data[0] !== 0xD5 || data[1] !== 0x42) return [0x7F, sid, 0x31];
                    if (data.length !== 6) return [0x7F, 0x2E, 0x13];
                    if (session !== 3) return [0x7F, 0x2E, 0x31];
                    const el = (data[2] << 8) | data[3];
                    if (el >= 0x20 || el === 0x15) return [0x7F, 0x2E, 0x31];
                    writes++;
                    if (opt.lostAfter != null && writes > opt.lostAfter) { if (writes === opt.lostAfter + 1) slot = [el, (data[4] << 8) | data[5]]; throw new Error('transport lost'); }
                    if (opt.nrc) return [0x7F, 0x2E, opt.nrc];
                    slot = [el, (data[4] << 8) | data[5]];
                    return [0x6E, 0xD5, 0x42];
                },
            };
        };
        const makeSp21 = (o) => {
            const clock = { t: 0 }, diag = sp21(clock, o), asked = [];
            const s = new Strobe({ diag, log, allowed: (what) => { asked.push(what); return o && o.gate ? o.gate(clock.t - diag.from) : null; }, now: () => clock.t,
                sleep: (ms) => new Promise((r) => { clock.t += Math.max(ms, 1); diag.run(clock.t); setImmediate(r); }) });
            diag.from = Infinity;
            // find(), then the run's times counted from its start
            const found = async () => { const k = await s.find(); diag.from = clock.t; diag.lit.length = 0; diag.reads = diag.sent.splice(0); asked.length = 0; return k; };
            return { s, diag, clock, asked, found };
        };
        // the longest time the high beam is lit with the driver's request off
        const own = (lit) => { let n = 0, max = 0; lit.forEach((c) => { n = c[1] && !c[2] ? n + 20 : 0; max = Math.max(max, n); }); return max; };
        const runs = {};
        for (const [name, o] of [['driver off', {}], ['the driver\'s high beam on', { driver: true }], ['slow replies', { latency: 1400 }]]) {
            const { s, diag, clock, asked, found } = makeSp21(o);
            const k = await found();
            ok(k === 'fn' && s.fnAt === 0x10 && s.mask === null && diag.reads.every((x) => /^(40|10) 22 D5 42$/.test(x)),
                'BCP_SP21 ' + name + ': found at 0x10 with light function reads only, no headlight unit asked');
            diag.sent.length = 0;
            const run = s.start({ pattern: 'both', rate: 'fast' });
            const tick = () => (clock.t - diag.from >= 8000 ? s.stop() : setImmediate(tick)); setImmediate(tick);
            await run;
            clock.t += 2000; diag.run(clock.t);
            const flashes = diag.sent.filter((x) => /^10 2E D5 42 00 05 00 [0-9A-F]{2}$/.test(x) && !/ 00 00$/.test(x));
            ok(diag.sent[0] === '10 10 03' && diag.sent.slice(-2).join() === '10 2E D5 42 00 05 00 00,10 10 01'
                && diag.sent.every((x) => /^10 (10 0[13]|2E D5 42 00 05 00 [0-9A-F]{2})$/.test(x)) && flashes.length >= (o.latency ? 3 : 10),
                'BCP_SP21 ' + name + ': only the high beam at 0x10, ' + flashes.length + ' flashes, time 0 and 10 01 at the end');
            if (!o.driver) ok(own(diag.lit) > 0 && own(diag.lit) <= 160 && !diag.lit[diag.lit.length - 1][1], 'BCP_SP21 ' + name + ': each flash lit at most 160 ms, dark after (' + own(diag.lit) + ' ms)');
            ok(asked.length > 2 && asked.every((w) => w === 'parked'), 'BCP_SP21 ' + name + ': the gate asked for a parked run each flash');
            runs[name] = diag.sent.join();
        }
        // the driver's own high beam on changes nothing the strobe sends: no read of it, no refusal, no other cleanup
        ok(runs['driver off'] === runs['the driver\'s high beam on'], 'BCP_SP21: the same requests with the driver\'s high beam on');
        // the link lost after some flashes: nothing more can be sent, and the last flash ends by itself
        {
            const { s, diag, found } = makeSp21({ lostAfter: 4 });
            await found();
            await s.start({ pattern: 'police' });
            const end = diag.t; diag.run(end + 3000);
            const on = diag.lit.filter((c) => c[1]).map((c) => c[0]);
            ok(on.length && on[on.length - 1] <= end && own(diag.lit) <= 160 && s.running === null && /refused \(no answer\)|stopped/.test(s.note),
                'BCP_SP21 link lost: ends by itself within a flash, the run stopped (' + s.note + ')');
        }
        // refused: no flash, the session left
        for (const nrc of [0x22, 0x31, 0x33]) {
            const { s, diag, found } = makeSp21({ nrc });
            await found();
            await s.start({ pattern: 'police' });
            ok(diag.sent.filter((x) => / 2E /.test(x) && !/ 00 00$/.test(x)).length === 1 && diag.sent[diag.sent.length - 1] === '10 10 01' && !diag.lit.some((c) => c[1]),
                'BCP_SP21 NRC ' + hex([nrc]) + ': stops at the first flash, nothing lit (' + s.note + ')');
        }
        // moving during a run: stopped at the next flash
        {
            const { s, diag, found } = makeSp21({ gate: (t) => (t > 3000 ? 'the car standing still: no' : null) });
            await found();
            await s.start({ pattern: 'police' });
            ok(/standing still/.test(s.note) && diag.sent.slice(-2).join() === '10 2E D5 42 00 05 00 00,10 10 01', 'BCP_SP21 moving: stopped and handed back (' + s.note + ')');
        }
        // what it does not do there: the light show, in turn
        {
            const { s, diag, found } = makeSp21({});
            await found();
            await s.show({}); const a = s.note;
            await s.start({ pattern: 'alternate' }); const b = s.note;
            ok(diag.sent.length === 0 && /not with this car/.test(a) && /not with this car/.test(b), 'BCP_SP21: no light show, no in turn, nothing sent (' + a + ' / ' + b + ')');
        }
        // the gate as main.js has it for a BCP_SP21 (allowed('parked'): a fresh speed not moving, then still.js stopped()),
        // the speed re-read every 2 s (speed(t) from the run's start; undefined: no answer), with the test's clock
        {
            const STILL = require('../apps/p96_lights/still');
            const POLL_MS = 2000;
            const runWith = async (speed) => {
                const m = makeSp21({}), g = STILL.gate(() => m.clock.t);
                let polled = 0;
                m.s.allowed = () => {
                    while (polled + POLL_MS <= m.clock.t) { polled += POLL_MS; const v = speed(polled - m.diag.from); if (v !== undefined) g.take({ speedVehicleCentreOfGravity: v }); }
                    return g.moving() !== false || !g.stopped() ? 'the car is not known to stand still' : null;
                };
                if (speed(-1) !== undefined) g.take({ speedVehicleCentreOfGravity: speed(-1) });
                await m.found();
                if (speed(0) !== undefined) g.take({ speedVehicleCentreOfGravity: speed(0) });
                polled = m.clock.t;
                const run = m.s.start({ pattern: 'police' });
                let done = false;
                const tick = () => (done ? null : m.clock.t - m.diag.from >= 12000 ? m.s.stop() : setImmediate(tick)); setImmediate(tick);
                await run; done = true;
                const flashes = m.diag.sent.filter((x) => /^10 2E D5 42 00 05 00 [0-9A-F]{2}$/.test(x) && !/ 00 00$/.test(x)).length;
                return { flashes, took: m.clock.t - m.diag.from, note: m.s.note, sent: m.diag.sent };
            };
            const handedBack = (r) => r.sent.slice(-2).join() === '10 2E D5 42 00 05 00 00,10 10 01';
            const still = await runWith(() => 0);
            ok(still.flashes > 20 && /Strobe stopped$/.test(still.note) && handedBack(still), 'standstill run: a fresh 0 all along runs until Stop (' + still.flashes + ' flashes, ' + still.note + ')');
            // a reading that is no 0 stops it at the flash after its poll; no reading, once the last 0 is STOP_MS old
            const soon = 3000 + POLL_MS + 1000, stale = 3000 + STILL.STOP_MS + POLL_MS + 1000;
            for (const [name, speed, by] of [['the speed stops coming', (t) => (t < 3000 ? 0 : undefined), stale], ['2 km/h', (t) => (t < 3000 ? 0 : 128), soon], ['invalid', (t) => (t < 3000 ? 0 : 65535), soon]]) {
                const r = await runWith(speed);
                ok(r.flashes > 0 && /stand still/.test(r.note) && r.took <= by && handedBack(r),
                    'standstill run, ' + name + ' after 3 s: stopped at a flash, handed back (' + r.took + ' ms, ' + r.note + ')');
            }
            const none = await runWith(() => undefined);
            ok(none.sent.length === 0 && /stand still/.test(none.note), 'standstill run: no speed read, nothing sent (' + none.note + ')');
        }
    }
    console.log('lights sp21: ' + checks + ' checks, ' + fails + ' failed');
    process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
