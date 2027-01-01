// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * bench_live.js - how late Datalog's live values are, from the engine unit to the needle, on a pretend engine unit.
 *
 *   node tools/bench_live.js [reply ms, default 150] [seconds, default 40] [root of another copy, to compare]
 *
 * The real reader (apps/p96_datalog/dme.js) on the real read link (kit/runtime/readonly-diag.js, diag.js) asks a pretend
 * petrol engine unit that answers after `reply ms`. Its manifold pressure and its boost target swing between closed and
 * full throttle as a driver's foot does. Each value's lateness is the shift in time at which the shown curve fits the true one best:
 *   read     as the app has it after the engine unit's answer
 *   number   after the clock of the model (50 ms, where the copy still draws from it) and the glide (glide.js): the number on the ring
 *   needle   after the ring's own spring (lib/ui.js fineGauge)
 * The reply time of a real car is not known here: Send a report says it (selftest.js). Nothing is sent to a car.
 */
const path = require('path');
const REPLY = Number(process.argv[2]) || 150, SECS = Number(process.argv[3]) || 40;
const ROOT = path.resolve(process.argv[4] || path.join(__dirname, '..')), APP = path.join(ROOT, 'apps', 'p96_datalog');
const { ReadOnlyDiag } = require(path.join(ROOT, 'kit', 'runtime', 'readonly-diag'));
const D = require(path.join(APP, 'dme')), { Glide } = require(path.join(APP, 'glide')), G = require(path.join(ROOT, 'kit', 'runtime', 'gauges'));
const W = (function () {                     // the ring's spring, read from the code so the bench follows it
    const s = require('fs').readFileSync(path.join(ROOT, 'lib', 'ui.js'), 'utf8').match(/G\.smooth\('fg\|'[^\n]*?f\(o\.value\), ([A-Z_0-9.]+)\)/);
    return s ? Number(s[1]) || 24 : 24;
})();
const ms = () => { const t = process.hrtime(); return t[0] * 1e3 + t[1] / 1e6; };

/* ---------- the pretend engine unit ---------- */
const T0 = ms();
// the foot goes down and up again every 5.2 s; the pressure follows it in 0.5 s, the target in 0.1 s
const swing = (t, rise) => { const p = (t - T0) % 5200, a = Math.max(0, Math.min(1, p / rise)), b = Math.max(0, Math.min(1, (p - 2600) / rise)); return a - b; };
const TRUE = { manifold: (t) => 0.6 + 1.6 * swing(t, 500), boostTargetAbs: (t) => 1.0 + 1.3 * swing(t, 100), pedal: (t) => 95 * swing(t, 60) };
const REST = { intake: 20, charge: 30, kPa: 100, torque: 200, egt: 500, wastegate: 20, wgDuty: 30, knock: 0, lambda: 1, rail: 150, coolantTarget: 90, thermostat: 10, fan: 20, fanRpm: 600 };
const ALL = Object.assign({}, D.DIDS, D.COOL);
function data(did, t) {
    const d = ALL[did];
    if (!d) return null;
    const x = TRUE[d.name] ? TRUE[d.name](t) : REST[d.name];
    let raw = Math.round((x - (d.offset || 0)) / (d.factor == null ? 1 : d.factor));
    if (raw < 0) raw += Math.pow(2, 8 * d.bytes);
    const out = [];
    for (let k = d.bytes - 1; k >= 0; k--) out.push(Math.floor(raw / Math.pow(256, k)) & 0xFF);
    return out;
}
let sent = 0, kinds = {};
function answer(sid, b, t) {
    if (sid === 0x22) {
        let out = [0x62];
        for (let i = 0; i < b.length; i += 2) {
            const did = ('0' + b[i].toString(16)).slice(-2).toUpperCase() + ('0' + b[i + 1].toString(16)).slice(-2).toUpperCase(), x = data(did, t);
            if (!x) return [0x7F, 0x22, 0x31];
            out = out.concat([b[i], b[i + 1]], x);
        }
        return out;
    }
    if (sid === 0x01) {
        // lists the low side fuel pressure, the timing and the fuel rate, no ethanol share
        if (b[0] === 0x00) return [0x41, 0x00, 0x00, 0x44, 0x00, 0x01];
        if (b[0] === 0x40) return [0x41, 0x40, 0x00, 0x00, 0x00, 0x05];
        return b[0] === 0x0A ? [0x41, 0x0A, 100] : b[0] === 0x0E ? [0x41, 0x0E, 150] : b[0] === 0x5E ? [0x41, 0x5E, 1, 0] : [0x7F, 0x01, 0x12];
    }
    return [0x7F, sid, 0x11];
}
let onReply = () => {};
const signals = {
    proxy: () => Promise.resolve({}), onAvailable: (p, fn) => { fn(true); return Promise.resolve(); }, watch: () => Promise.resolve({ available: false }),
    on: (p, name, fn) => { onReply = fn; return Promise.resolve(); },
    call: (p, name, q) => {
        sent++; kinds[q.serviceID === 0x22 && q.udsData.length > 2 ? 'shared' : 'single'] = (kinds[q.serviceID === 0x22 && q.udsData.length > 2 ? 'shared' : 'single'] || 0) + 1;
        // the unit reads its values half way through the trip
        setTimeout(() => { const u = answer(q.serviceID, Array.from(q.udsData), ms()); setTimeout(() => onReply({ errorCode: 'NO_ERROR', udsResponse: Buffer.from([0, 0, 0, 0, 0, 0, q.targetAddress, 0, 0].concat(u)) }), REPLY / 2); }, REPLY / 2);
        return Promise.resolve('NO_ERROR');
    },
};
const log = { info() {}, warn(x) { console.error(x); }, error(x) { console.error(x); } };

/* ---------- what the app has and draws ---------- */
const L = {}, rec = { manifold: [], boostTargetAbs: [], pedal: [] }, came = { manifold: [], boostTargetAbs: [], pedal: [], fuelRate: [], timing: [], coolantTarget: [] };
const glide = new Glide(['manifold']);
let v = {};
/** The shift (ms) at which the drawn curve fits the true one best. */
function late(name, rows, k) {
    let best = null;
    for (let d = 0; d <= 2500; d += 10) {
        let e = 0;
        rows.forEach((r) => { const x = TRUE[name](r.t - d) - r[k]; e += x * x; });
        if (best === null || e < best.e) best = { e, d };
    }
    return best.d;
}
(async () => {
    const link = await new ReadOnlyDiag(signals, log, { busyMs: 50, lanes: 2 }).init();
    const dme = new D.DmeReader(link, { log, petrol: () => true, onValues: (x) => Object.keys(x).forEach((k) => { L[k] = x[k]; if (came[k]) came[k].push(ms()); }) });
    dme.start();
    const fresh = /m\.fresh\(/.test(require('fs').readFileSync(path.join(APP, 'main.js'), 'utf8'));      // drawn from the newest reading
    const tick = setInterval(() => { v = Object.assign({}, L); }, 50);
    const draw = setInterval(() => {
        const t = ms(), g = glide.view(fresh ? Object.assign({}, L) : v, t);
        if (t - T0 < 8000) { if (typeof g.manifold === 'number') G.smooth('ring', g.manifold, W); return; }          // the first rounds learn what the unit has
        rec.manifold.push({ t, read: L.manifold, number: g.manifold, needle: G.smooth('ring', g.manifold, W) });
        ['boostTargetAbs', 'pedal'].forEach((k) => rec[k].push({ t, read: L[k] }));
    }, 33);
    setTimeout(() => {
        clearInterval(tick); clearInterval(draw); dme.stop();
        const gaps = (k) => { const a = came[k].filter((t) => t - T0 > 8000), g = a.slice(1).map((t, i) => t - a[i]).sort((x, y) => x - y); return { mid: Math.round(g[g.length >> 1]), worst: Math.round(g[g.length - 1]) }; };
        const m = gaps('manifold'), bt = gaps('boostTargetAbs'), pd = gaps('pedal');
        console.log('reply ' + REPLY + ' ms: ' + (sent / SECS).toFixed(1) + ' requests a second (' + JSON.stringify(kinds) + ')');
        console.log('  boost    late: read ' + late('manifold', rec.manifold, 'read') + ', number ' + late('manifold', rec.manifold, 'number') + ', needle ' + late('manifold', rec.manifold, 'needle') + ' ms; comes every ' + m.mid + ' ms, longest wait ' + m.worst);
        console.log('  target   late: read ' + late('boostTargetAbs', rec.boostTargetAbs, 'read') + ' ms; comes every ' + bt.mid + ' ms, longest wait ' + bt.worst);
        console.log('  pedal    late: read ' + late('pedal', rec.pedal, 'read') + ' ms; comes every ' + pd.mid + ' ms, longest wait ' + pd.worst);
        console.log('  asked on their own, longest wait (marked old after 6000 ms, before after 4000): ' + ['fuelRate', 'timing', 'coolantTarget'].map((k) => k + ' ' + (came[k].length > 2 ? gaps(k).worst : '-') + ' ms').join(', '));
        process.exit(0);
    }, SECS * 1000);
})();
