// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Health's Engine page run whole on a pretend B48: main.js with the kit's own modules, signals and a diagnostic link
 * whose engine unit knocks on cylinder 2. The knock per cylinder, the fuel trims and the lowest and highest reach the
 * page, the trims are asked only while the engine runs, and nothing but reads is sent.
 *
 *   node tests/p96_health_engine.smoke.js        (Node 8 or newer; about 25 s)
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const temp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), n));
process.env.MGU_LINK_CLAIMS = temp('mgu-link-');      // not the claims of a test beside it
process.env.P96_TMP = temp('p96-share-');
const ROOT = path.join(__dirname, '..'), RT = path.join(ROOT, 'kit', 'runtime'), LIB = path.join(ROOT, 'lib'), APP = path.join(ROOT, 'apps', 'p96_health');
const { Recorder } = require(path.join(RT, 'record'));
const dir = path.join(temp('p96he-'), 'p96_health');
fs.mkdirSync(dir);
fs.readdirSync(APP).filter((f) => /\.js(on)?$/.test(f)).forEach((f) => fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(APP, f))));
fs.readdirSync(LIB).filter((f) => /\.js$/.test(f)).forEach((f) => fs.writeFileSync(path.join(dir, 'garage_' + (f === 'cartime.js' ? 'time.js' : f)), fs.readFileSync(path.join(LIB, f))));
fs.mkdirSync(path.join(dir, 'kit'));
fs.symlinkSync(path.join(ROOT, 'salon'), path.join(dir, 'salon'), 'junction');      // the look library, as tools/build.py with_salon puts it
fs.readdirSync(RT).forEach((f) => { if (f !== 'mgu.js') fs.symlinkSync(path.join(RT, f), path.join(dir, 'kit', f)); });
fs.writeFileSync(path.join(dir, 'kit', 'mgu.js'), 'module.exports = { run: (a) => { global.__p96app = a; } };');
fs.mkdirSync(path.join(dir, 'data'));
fs.writeFileSync(path.join(dir, 'data', 'engine.json'), JSON.stringify({ v: 1, facts: { fuel: 'petrol', cylinders: 4, units: 1, index: '0F2710' } }));

const drawn = [], sent = [], watchers = {}, handlers = [], warns = [];
{ const text0 = Recorder.prototype.text; Recorder.prototype.text = function (s) { drawn.push(String(s)); return text0.apply(this, arguments); }; }
const hx = (n) => (n < 16 ? '0' : '') + n.toString(16).toUpperCase(), s16 = (v) => { const r = Math.round(v) & 0xFFFF; return [r >> 8, r & 0xFF]; };
let knocks = false;
const DME = { 0x554C: () => [knocks ? 0xFE : 0], 0x452E: () => s16(245), 0x452C: () => s16(-182), 0x5889: () => s16(4096), 0x58EF: () => s16(32000),
    0x4A49: () => s16(180), 0x4A4A: () => s16(knocks ? 150 : 180), 0x4A4C: () => s16(180), 0x4A4D: () => s16(180),
    0x4A30: () => s16(8), 0x4A31: () => s16(-8), 0x4A32: () => s16(0), 0x4A33: () => s16(4) };
const OBD = { 0x00: [0x06, 0, 0, 0], 0x06: [130], 0x07: [124] };
function reply(target, sid, data) {
    if (target !== 0x12) return null;
    if (sid === 0x22) {
        const out = [0x62];
        for (let i = 0; i + 1 < data.length; i += 2) { const f = DME[(data[i] << 8) | data[i + 1]]; if (f) out.push.apply(out, [data[i], data[i + 1]].concat(f())); }
        return out.length > 1 ? out : [0x7F, 0x22, 0x31];
    }
    if (sid === 0x01 && OBD[data[0]]) return [0x41, data[0]].concat(OBD[data[0]]);
    return [0x7F, sid, 0x12];
}
const signals = {
    watch(iface, inst, h) { const w = watchers[iface] || (watchers[iface] = {}); Object.keys(h).forEach((f) => { const was = w[f], fn = h[f]; w[f] = was ? (v) => { was(v); fn(v); } : fn; }); return Promise.resolve(() => {}); },
    proxy() { return Promise.resolve({ fake: true }); },
    on(p, name, fn) { handlers.push(fn); return Promise.resolve(); },
    onAvailable(p, fn) { setTimeout(() => fn(true), 10); return Promise.resolve(); },
    call(p, method, req) {
        const data = Array.prototype.slice.call((req && req.udsData) || []);
        sent.push(hx(req.targetAddress) + ' ' + hx(req.serviceID) + ' ' + data.map(hx).join(' '));
        const r = reply(req.targetAddress, req.serviceID, data);
        if (r) setTimeout(() => handlers.forEach((h) => h({ udsResponse: Buffer.from([0, 0, 0, 0, 0, 0, req.targetAddress, 0, 0].concat(r)) })), 5);
        return Promise.resolve('NO_ERROR');
    },
};
const store = { demo: 'off' }, changes = [], clicks = {};
let visible = null, render = null, last = null;
const note = (s) => warns.push(String(s));
const ctx = {
    log: { info() {}, warn: note, error: note }, signals: signals, dataDir: path.join(dir, 'data'),
    settings: { get: (k) => store[k], set: (k, v) => { store[k] = v; changes.forEach((f) => f(k)); }, onChange: (f) => changes.push(f) },
    spec: JSON.parse(fs.readFileSync(path.join(APP, 'app.json'), 'utf8')),
    ui: { image: (n, cv) => { last = cv; return Promise.resolve(); }, onClick: (b, f) => { clicks[b] = f; }, onVisible: (f) => { visible = f; }, isVisible: () => false },
    canvas: (w, h) => { const r = new Recorder(w, h); r.extra = h > 600 ? 0 : 150; return r; },
    loop: (name, fps, fn) => { render = fn; return { kick() {} }; }, onTab() {}, hideButton() {}, widget: { loop: () => ({ kick() {} }), draw() {}, onClick() {} },
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const trimAsks = () => sent.filter((s) => /^12 01 0[06789]$/.test(s)).length;
async function go(ms, rpm) {
    for (let i = 0; i < ms; i += 200) {
        const w = watchers['de.bmw.infotainment.vehicle.CDS'];
        if (w && w.statusEngineSpeed2) w.statusEngineSpeed2({ actualValueRPMEngineCrankshaft: rpm * 4 });
        await sleep(200);
        await render();
    }
}
async function until(ms, rpm, ok) { for (let i = 0; i < ms && !ok(); i += 400) await go(400, rpm); return ok(); }
const said = (w) => drawn.some((s) => s.indexOf(w) >= 0);

(async () => {
    require(path.join(dir, 'main.js'));
    await global.__p96app.start(ctx);
    await go(600, 0);
    visible('MAIN', true);
    await go(3000, 0);
    assert.strictEqual(trimAsks(), 0, 'the trims were asked with the engine off');
    // the Engine page needs no taps here: the Drive check reads the same values every 3 s
    await until(12000, 1800, () => trimAsks() >= 3);
    assert.ok(sent.indexOf('12 01 06') >= 0 && sent.indexOf('12 01 07') >= 0, 'the trims were not read: ' + sent.slice(-20).join(' | '));
    assert.ok(sent.indexOf('12 01 08') < 0, 'a trim the unit does not list was asked');
    for (let i = 0; i < 20 && !said('PER CYLINDER') && !said('FUEL TRIM') && !said('Waiting for the engine unit'); i++) { drawn.length = 0; clicks.BTN_PAGE(); await go(400, 1800); }
    assert.ok(await until(6000, 1800, () => said('PER CYLINDER')), 'no Engine page: ' + drawn.slice(0, 60).join('|'));
    // it knocks on cylinder 2 for a while, twice
    // (each state until it was read twice: the scan of all units holds the link for a while after the start)
    const rounds = () => sent.filter((q) => /^12 22 .*4A 4A/.test(q)).length;
    const hold = async (on) => { knocks = on; const n0 = rounds(); assert.ok(await until(20000, 1800, () => rounds() >= n0 + 2), 'the engine unit is not read any more'); await go(400, 1800); };
    for (let i = 0; i < 2; i++) { await hold(true); await hold(false); }
    const seg = await until(4000, 1800, () => last.targets.some((q) => /^p96seg\|cylview/.test(q.key)));
    assert.ok(seg, 'no choice of the value: ' + last.targets.map((q) => q.key).join(', '));
    drawn.length = 0;
    const all = last.targets.filter((q) => /^p96seg\|cylview/.test(q.key));
    if (process.env.SHOW) console.log(all.map((q) => q.key).join(', '));
    all[all.length - 1].run();
    await go(1500, 1800);
    const page = Array.from(new Set(drawn)).join('|');
    assert.ok(/Cylinder 2 knocked most: 2 times, up to 3\.0 ° this drive/.test(page), page);
    assert.ok(/max 0\.8/.test(page), 'the highest mean: ' + page);
    // the engine stops: nothing more is asked over OBD for the trims
    await go(1500, 0);
    const n = trimAsks();
    await go(2500, 0);
    assert.strictEqual(trimAsks(), n, 'the trims were asked with the engine off');
    sent.forEach((s) => assert.ok(/^[0-9A-F]{2} (01|06|09|0A|19|22) /.test(s) || /^[0-9A-F]{2} (0A|3E|07|03) ?/.test(s), 'not a read: ' + s));
    assert.ok(!warns.some((s) => /engine page|drive check/.test(s)), warns.join(' | '));
    console.log('ok   the Engine page on a pretend car: ' + sent.length + ' reads');
    process.exit(0);
})().catch((e) => { console.error('FAIL ' + (e.stack || e)); console.error(warns.slice(0, 10).join('\n')); process.exit(1); });
