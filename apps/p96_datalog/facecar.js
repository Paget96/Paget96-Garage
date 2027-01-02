// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** Datalog in the Salon look: what holds the car back and the pull check, the efficiency, the fuel mix and the E85 stations, xDrive, the incline, the engine unit. See face.js. */
const Q = require('./facekit');
const { S, UI, Steady, P, M, INFO, X, tr, isNum, heavy, W, LEFT, say, cap, line, sentence, press, speed, text, thousands, ex, waiting, chart, views, table } = Q;
const FM = require('./fuelmix'), IN = X.IN, XV = X.XV, XVM = X.XVM, XD = X.XD, ART = require('./art'), ECO = require('./economypage');
const X2 = 920, FOOT = 104;
const when = (at, now) => Q.day(at, now, true) + ' ' + X.clock(at);
/** A question that a second tap within 5 s answers. */
let asked = { what: null, at: 0 };
const sure = (what) => asked.what === what && Steady.now() - asked.at < 5000;
const twice = (what, run) => () => { if (sure(what)) { asked = { what: null, at: 0 }; run(); } else asked = { what: what, at: Steady.now() }; };

/* ---------- Bottleneck ---------- */
const STATE = { limit: 'Limit', watch: 'Near limit', ok: 'Fine' };
const tone = (p, st) => (st === 'limit' || st === 'stop' || st === 'wait' ? p.c.bad : st === 'watch' || st === 'note' ? p.c.warn : st === 'ok' ? p.c.ok : p.c.mute);
function bottleneck(p, f, face) {
    const m = f.v, ui = m.ui, U = P.units(m);
    face.room(p, 'g');
    Q.top(p, f, face);
    const d = m.limits().verdict({ temp: (c) => Math.round(U.temp(c)) + ' ' + U.tempU, dtemp: (c) => Math.round(U.dtemp(c)) + ' ' + U.tempU, press: (b) => X.fix(U.press(b), U.pressD) + ' ' + U.pressU });
    if (ui.bnView === 'pull') { pull(p, f, face, U); return; }
    if (ui.bnOpen) { const c = d.checks.filter((q) => q.key === ui.bnSel)[0]; if (c) { check(p, f, face, U, d, c); return; } }
    const hard = isNum(m.v.pedal) && m.v.pedal >= 85, close = d.checks.filter((q) => q.state === 'watch').length;
    face.one(p, { w: LEFT, about: ex(face, 'bottleneck'), big: d.first ? { text: d.first.label, size: 130, lines: 2 } : { text: d.stretches ? 'Nothing holds it back' : 'Nothing to judge yet', size: 130, lines: 2, c: d.stretches ? p.c.ink : p.c.mute },
        says: [d.first ? say('Upgrade this first: {0}', sentence(tr(d.first.upgrade))) : tr(d.stretches ? close ? 'What is close to its limit has a word. More hard pulls make it surer.' : 'More hard pulls make it surer.' : 'Every value is judged only under full throttle for 3 s or more, never at a cruise.'), hard ? tr('This pull is being measured now.') : ''].filter(Boolean).join(' '),
        values: d.stretches ? [{ key: 'pulls', text: d.stretches === 1 ? 'Hard pull' : 'Hard pulls', value: String(d.stretches), unit: '' }, { key: 'hard', text: 'At full throttle', value: String(d.hardSeconds), unit: 's' }] : [] });
    views(p, 'bn', 'all', [['all', 'What holds it back'], ['pull', 'Pull check']], (k) => { ui.bnView = k === 'pull' ? 'pull' : null; });
    face.list(p, 'checks', d.checks.map((c) => line(p, { key: 'bn|' + c.key, name: c.label, big: STATE[c.state] ? tr(STATE[c.state]) : null, c: tone(p, c.state), sub: c.state === 'nodata' ? 'This car does not report it, or not yet under full throttle.' : c.words, run: () => { ui.bnSel = c.key; ui.bnOpen = true; } }, W)), { x: X2, w: W, top: 212 });
}
/** One check: why, its values now, every hard pull with the lines it is judged by, and what helps. */
function check(p, f, face, U, d, c) {
    const m = f.v, sr = c.state === 'nodata' ? null : m.limits().series(c.key, 24), conv = (q) => (!sr || !isNum(q) ? null : sr.kind === 'temp' ? U.temp(q) : sr.kind === 'dtemp' ? U.dtemp(q) : sr.kind === 'press' || sr.kind === 'rail' ? U.press(q) : sr.kind === 'nm' ? U.torque(q) : sr.kind === 'lambda' ? U.mix(q) : q);
    const live = (X.BN_LIVE[c.key] || []).filter((q) => m.has(q[0])), vals = live.map((q) => { const t = X.bnValue(U, q[2], m.v[q[0]]), i = t.lastIndexOf(' '); return { key: q[0], text: q[1], value: i > 0 ? t.slice(0, i) : t, unit: i > 0 ? t.slice(i + 1) : '' }; });
    face.one(p, { w: LEFT, about: ex(face, 'bottleneckOne', () => live.map((q) => [q[1], X.bnValue(U, q[2], m.v[q[0]])])), big: { text: c.label, size: 120, lines: 2, c: p.c.ink }, says: [c.state === 'nodata' ? '' : cap(tr(X.BN_STATE[c.state])) + '.', sentence(tr(c.words))].filter(Boolean).join(' '), values: vals.slice(0, 3) });
    const items = [], l = sr ? sr.values.map(conv) : [], unit = !sr ? '' : sr.kind === 'temp' || sr.kind === 'dtemp' ? U.tempU : sr.kind === 'press' || sr.kind === 'rail' ? U.pressU : sr.kind === 'deg' ? '°' : sr.kind === 'pct' ? '%' : sr.kind === 'nm' ? U.torqueU : sr.kind === 'lambda' && U.afr ? 'AFR' : '';
    if (l.some(isNum)) items.push(bars(p, { key: 'each', title: say('Each hard pull: {0}', tr(sr.label) + (unit ? ', ' + unit : '')), l: l, lo: conv(sr.lo), hi: conv(sr.hi), d: sr.kind === 'press' ? U.pressD : sr.kind === 'deg' ? 1 : sr.kind === 'lambda' ? U.mixD : 0, zero: sr.kind !== 'temp' && sr.kind !== 'nm', high: 300, foot: 'newest', tone: (v, lo, hi) => (sr.kind === 'nm' ? p.c.ink : isNum(hi) && v >= hi ? p.c.bad : isNum(lo) && v >= lo ? p.c.warn : p.c.ink) }));
    if (c.evidence) items.push(face.words(p, 'evid', sentence(tr(c.evidence)), W, { w: 800 }));
    if (c.state !== 'nodata' && c.state !== 'ok') items.push(face.words(p, 'todo', say('What to do: {0}', sentence(tr(c.upgrade))), W));
    if (live.length > 3) items.push(table(p, { key: 'nowt', title: 'Now', rows: live.map((q) => [q[1], X.bnValue(U, q[2], m.v[q[0]])]) }));
    if (!items.length) items.push(face.words(p, 'none', tr(c.state === 'nodata' ? 'The car has not sent what this needs during a hard pull.' : 'Nothing recorded yet.'), W));
    face.list(p, 'check', items, { x: X2, w: W });
}
/** Values side by side as bars, with the lines they are judged by. o: { key, title, l, under (a word under each), top (over each), lo, hi, d, zero, high, tone, on (the one meant), foot, run } */
function bars(p, o) {
    return { high: o.high, keys: o.run ? [o.key] : [], draw: (x, y, w) => {
        const c = p.c, nums = o.l.filter(isNum), lines = [[o.lo, c.warn], [o.hi, c.bad]].filter((q) => isNum(q[0])), top = (Math.max.apply(null, nums.concat(lines.map((q) => q[0]))) || 1) * 1.08, bot = o.zero ? Math.min(0, Math.min.apply(null, nums)) : Math.min.apply(null, nums) * 0.9;
        p.text(o.title, x, y + 32, 30, c.ink, Object.assign({ most: w }, heavy));
        const gy = y + 96, gh = o.high - 96 - (o.under ? 46 : 20), right = lines.length ? 90 : 0, gw = w - right, pitch = Math.min(110, gw / o.l.length), bw = Math.min(64, pitch - 8), at = (v) => gy + gh - (v - bot) / Math.max(1e-9, top - bot) * gh;
        lines.forEach((q) => { if (q[0] > bot && q[0] < top) { p.cv.fillRect(x, at(q[0]) - 1.5, gw, 3, q[1]); p.text(q[0].toFixed(o.d), x + w, at(q[0]) + 9, 26, q[1], { align: 'right', w: 800, raw: true }); } });
        o.l.forEach((v, i) => {
            if (!isNum(v)) return;
            const bx = x + i * pitch, by = at(v), on = o.on === i, last = i === o.l.length - 1, col = o.tone ? o.tone(v, o.lo, o.hi) : on ? c.ok : c.faint;
            p.cv.roundRect(bx, by, bw, Math.max(4, gy + gh - by), Math.min(10, bw / 2), col);
            if (o.top || last) p.text(v.toFixed(o.d), bx + bw / 2, by - 10, 26, o.top && on ? c.ok : c.ink, { align: 'center', w: 800, raw: true });
            if (o.under) p.text(o.under[i], bx + bw / 2, gy + gh + 34, 26, o.here === i ? c.ink : c.mute, { align: 'center', w: o.here === i ? 800 : 600, raw: true });
        });
        if (o.run) { p.press(x - 14, y - 6, w + 28, o.high, o.key, o.run, 26); p.ring(o.key, x - 14, y - 6, w + 28, o.high, 26); }
    } };
}
/** Is the car ready for a hard pull, and was the last one healthy (pullcheck.js); the superknock counter where the engine unit gives it. */
function pull(p, f, face, U) {
    const m = f.v, v = m.v, now = m.lastT || Date.now(), rd = m.pullReady(), q = m.lastPull(), kc = v.knockCyl || null, c = p.c, head = { ok: 'Fine', watch: 'Keep an eye', stop: 'Stop' };
    const row = (id) => (r, i) => line(p, { key: id + i, name: r.label, sub: r.words, big: r.value == null ? null : X.bnValue(U, r.kind, r.value), c: r.state === 'ok' ? null : tone(p, r.state) }, W);
    const vals = [];
    if (q && q.state) vals.push({ key: 'last', text: 'Last hard pull', value: tr(head[q.state]), unit: '', c: q.state === 'ok' ? null : tone(p, q.state), run: ex(face, 'pullLast') });
    if (isNum(v.superknock)) vals.push({ key: 'super', text: 'Superknock, ever', value: String(v.superknock), unit: '', c: v.superSince > 0 ? c.bad : null, run: ex(face, 'superknock') });
    face.one(p, { w: LEFT, about: ex(face, 'pullReady'), big: { text: rd.word === 'READY' ? 'Ready' : rd.word === 'WAIT' ? 'Wait' : rd.word ? cap(rd.word.toLowerCase()) : 'Not known yet', size: rd.word ? 230 : 130, lines: 2, c: rd.word === 'READY' ? c.ok : rd.word ? c.warn : c.mute },
        says: sentence(tr(rd.why || (rd.rows.some((r) => r.state === 'note') ? 'Nothing in the way of a hard pull, but mind the amber values.' : 'Every value the car sends is where it should be for a hard pull.'))), values: vals });
    views(p, 'bn', 'pull', [['all', 'What holds it back'], ['pull', 'Pull check']], (k) => { m.ui.bnView = k === 'pull' ? 'pull' : null; });
    const items = [face.heading(p, 'Before a pull')].concat(rd.rows.map(row('rd')));
    items.push(face.heading(p, q ? say('The last pull, {0}, {1} s at full throttle', when(q.at, now), q.seconds.toFixed(0)) : 'The last pull'));
    if (!q) items.push(face.words(p, 'nopull', 'Hold full throttle for 3 s or more and its verdict shows here, and in the head row for 20 s.', W));
    else {
        const top = q.rows[0];
        items.push(face.words(p, 'pw', q.state === 'stop' ? say('No more pulls until you know why: {0}.', tr(top.label)) : q.state === 'watch' ? say('Over a watch line: {0}.', tr(top.label)) : q.state ? tr('Nothing over its limit.') : q.rows.length && q.missing && q.missing.length ? say('No verdict, the car did not send: {0}.', q.missing.map(tr).join(', ')) : tr('The car gave nothing to judge it by.'), W, { w: 800 }));
        q.rows.forEach((r, i) => items.push(row('lp')(r, i)));
    }
    if (isNum(v.superknock) || kc) {
        items.push(face.heading(p, 'Knock'));
        if (isNum(v.superSince)) items.push(face.words(p, 'sk', say(v.superSince > 0 ? '{0} new superknock events since Datalog started.' : 'No new superknock event since Datalog started.', v.superSince), W, { w: 800 }));
        if (kc) items.push(table(p, { key: 'cyl', title: 'Knock sensor against its level, V ms', head: ['Sensor', 'Level'], rows: kc.sig.map((s, i) => [say('Cylinder {0}', i + 1), X.fix(s, 2), X.fix(kc.ref[i], 2)]), c: (r, k) => (k === 0 && Number(r[1]) >= Number(r[2]) ? c.warn : null), run: ex(face, 'superknock') }));
        else items.push(face.words(p, 'nk', 'The knock sensors come while the engine unit answers.', W));
    }
    face.list(p, 'pull', items, { x: X2, w: W, top: 212 });
}

/* ---------- Efficiency ---------- */
function efficiency(p, f, face) {
    const m = f.v, U = P.units(m), e = m.economyView(), BAND = ECO.BAND, c = p.c, unit = U.imp ? 'mpg' : 'l/100 km', burn = (q) => (U.imp ? (q > 0 ? 235.215 / q : null) : q), show = (q) => { const b = burn(q); return isNum(b) && b < 1000 ? b.toFixed(1) : '--'; }, v = m.v.speed, B = e.best;
    face.room(p, 'g');
    Q.top(p, f, face);
    const b = isNum(v) ? e.bands.filter((q) => v >= q.v && v < q.v + BAND)[0] : null, more = b && B ? Math.max(1, Math.round((b.per100 / B.per100 - 1) * 100)) : 0, vals = [];
    if (B) vals.push({ key: 'best', text: 'Burned there', value: show(B.per100), unit: unit });
    if (B && b) vals.push({ key: 'nowb', text: 'At your speed now', value: show(b.per100), unit: unit, c: b === B ? c.ok : null });
    if (B && B.gear && !b) vals.push({ key: 'gear', text: 'Best gear', value: String(B.gear), unit: '' });
    face.one(p, { w: LEFT, vw: 800, about: ex(face, 'economy'), big: B ? { text: say('{0} to {1}', Math.round(U.speed(B.v)), Math.round(U.speed(B.v + BAND))), unit: U.speedU, size: 190, raw: true } : { text: 'Still learning', size: 170, lines: 2, c: c.mute },
        says: B ? [say('Your car burns least here. {0}', tr(ECO.SCOPE[e.scope])), b && b !== B ? say('Your speed now takes {0} % more.', more) : ''].filter(Boolean).join(' ') : say('Hold a steady speed for a few minutes at different speeds, with the engine warm and Datalog on the screen. Speeds still needed: {0}.', e.learning), values: vals });
    const items = [], bs = e.best && e.bands.length > 11 ? e.bands.slice(Math.max(0, Math.min(e.bands.length - 11, e.bands.indexOf(e.best) - 4))).slice(0, 11) : e.bands.slice(0, 11);
    if (bs.length) items.push(bars(p, { key: 'eco', title: say('Fuel at a steady speed, {0}, from this speed on, {1}', unit, U.speedU), l: bs.map((q) => burn(q.per100)), under: bs.map((q) => String(Math.round(U.speed(q.v)))), top: true, zero: true, d: 1, high: 330, on: B ? bs.map((q) => q.v).indexOf(B.v) : -1, here: b ? bs.indexOf(b) : -1, run: ex(face, 'economyBars', () => bs.filter((q) => q.gear).map((q) => [say('Best gear from {0}', Math.round(U.speed(q.v)) + ' ' + U.speedU), String(q.gear)])) }));
    else items.push(face.words(p, 'noeco', 'Nothing yet. A speed shows after 1 km at it.', W));
    const t5 = Math.round(U.temp(5)), t20 = Math.round(U.temp(20)), names = { c: say('Under {0}', t5 + ' ' + U.tempU), m: say('{0} to {1}', t5, t20 + ' ' + U.tempU), w: say('Over {0}', t20 + ' ' + U.tempU) }, kinds = ['slope', 'temp', 'mode'].filter((k) => e.change.some((q) => q.kind === k));
    kinds.forEach((k) => {
        const rows = e.change.filter((q) => q.kind === k);
        rows.sort((a, z) => (ECO.ORDER[k] ? ECO.ORDER[k].indexOf(a.key) - ECO.ORDER[k].indexOf(z.key) : a.per100 - z.per100));
        items.push(table(p, { key: 'ch|' + k, title: say('{0}, at the best speed', tr(ECO.KIND[k])), rows: rows.slice(0, 4).map((q) => [k === 'slope' ? ECO.SLOPES[q.key] : k === 'temp' ? names[q.key] : q.key, show(q.per100) + ' ' + unit]), run: ex(face, 'economyChange') }));
    });
    if (!kinds.length) items.push(face.words(p, 'nochange', 'What changes it shows once the best speed was driven on another slope, at another temperature or in another driving mode.', W));
    items.push(face.words(p, 'from', say('Learned from {0} of steady driving. Always within the speed limit.', U.mph ? Math.round(e.km * 0.621371) + ' ' + tr('miles') : Math.round(e.km) + ' km'), W));
    const wipe = !m.isDemo() && e.km > 0;
    face.list(p, 'eco', items, { x: X2, w: W, gap: 24, bottom: wipe ? p.h - FOOT - 16 : undefined });
    if (wipe) p.pills(X2, p.h - FOOT, [{ key: 'clear', text: sure('eco') ? 'Tap again' : 'Start over', quiet: true, run: twice('eco', () => m.economy().clear()) }]);
}

/* ---------- Fuel mix ---------- */
/** A number with - and + at its sides. o: { key, name, text, less, more (null where it ends) } */
function stepper(p, o) {
    return { high: 96, keys: [o.key + '|-', o.key + '|+'], draw: (x, y, w) => {
        const c = p.c, cy = y + 48, vw = 150, bx = x + w - 20 - vw - 160, round = (at, icon, run, k) => { p.faded(run ? 1 : 0.35, () => { p.cv.circle(at + 40, cy, 36, c.line); p.icon(icon, at + 23, cy - 17, 34); }); p.ring(k, at + 4, cy - 36, 72, 72, 36); p.press(at, cy - 40, 80, 80, k, () => { if (run) run(); }, 40); };
        p.cv.roundRect(x, y, w, 96, 30, S.plate(c));
        p.text(o.name, x + 30, cy + 11, 30, c.ink, Object.assign({ most: bx - x - 50 }, heavy));
        round(bx, 'minus', o.less, o.key + '|-'); round(bx + 80 + vw, 'plus', o.more, o.key + '|+');
        p.text(o.text, bx + 80 + vw / 2, cy + 12, 34, c.ink, { w: 800, sp: -0.01, raw: true, align: 'center' });
    } };
}
const volume = (U, l, d) => ({ value: (U.imp ? l / X.GAL : l).toFixed(d), unit: U.imp ? 'gal' : 'l' });
function fuel(p, f, face) {
    const m = f.v, ui = m.ui, U = P.units(m), c = p.c, eth = X.ethanolNow(m), can = m.isDemo() || eth != null || m.has('ethanol') || m.setting('e85Stations') === true;
    face.room(p, 'g');
    Q.top(p, f, face);
    const pick = () => { if (can) views(p, 'fuel', ui.fuelView === 'stations' ? 'stations' : 'mix', [['mix', 'Calculator'], ['stations', 'E85 stations']], (k) => { ui.fuelView = k === 'stations' ? 'stations' : null; }); return can ? 212 : 108; };
    if (ui.fuelView === 'stations' && can) { pick(); stations(p, f, face, U); return; }
    const inp = P.fuelInputs(m), r = FM.blend(inp), full = r.reach === 'full', vol = (l) => volume(U, l, 1), mix = { key: 'after', text: 'Mix after it', value: 'E' + Math.round(r.result), unit: '', c: r.reach === 'ok' || full ? null : c.warn }, petrol = Object.assign({ key: 'petrol', text: 'Petrol to add' }, vol(r.petrol || 0)), e85 = Object.assign({ key: 'e85', text: 'E85 to add' }, vol(r.e85 || 0));
    const note = full ? tr(inp.to < 100 ? 'Nothing to add for that level.' : 'The tank is full.') : r.reach === 'low' ? tr('Already over the target: petrol only gets closest.') : r.reach === 'high' ? tr('E85 only cannot reach the target.') : '';
    const aim = inp.to < 100 ? say('for E{0} with the tank at {1} %.', Math.round(inp.target), inp.to) : say('to fill up to E{0}.', Math.round(inp.target));
    const why = eth != null ? (m.has('ethanol') && isNum(m.v.ethanol) ? tr('Ethanol in the tank, read from the engine unit.') : tr(X.mhdLine(ui.mhd))) : ui.mhd ? tr(X.mhdLine(ui.mhd)) : tr(m.has('ethanol') ? 'The engine unit has not sent the share yet.' : 'This engine does not report its ethanol share, so set it here.');
    face.one(p, { w: LEFT, big: eth != null ? { text: 'E' + Math.round(eth), size: 270, raw: true } : full ? { text: 'Nothing to add', size: 150, lines: 2 } : { text: e85.value, unit: e85.unit, size: 270 }, about: ex(face, eth != null ? 'ethanol' : 'blend'),
        says: [eth != null ? '' : full ? '' : say('of E85 {0}', aim), note, why].filter(Boolean).join(' '), values: full ? [mix] : eth != null ? [e85, petrol, mix] : [petrol, mix] });
    const top = pick(), row = X.rowsFor(m).filter((q) => q.key === 'tankSize')[0], UN = Q.lib('./garage_units', '../../lib/units'), mu = row ? UN.rowIn(row, m.setting('units')) : null, tank = Number(m.setting('tankSize')) || 60, tr1 = mu ? mu.row : row, shown = Math.round(mu ? mu.show(tank) : tank), put = (nv) => m.settings && m.settings.set('tankSize', mu ? mu.store(nv) : nv);
    const items = [];
    if (tr1) items.push(stepper(p, { key: 'tank', name: 'Fuel tank', text: shown + ' ' + tr(tr1.unit), less: shown > tr1.min ? () => put(Math.max(tr1.min, shown - tr1.step)) : null, more: shown < tr1.max ? () => put(Math.min(tr1.max, shown + tr1.step)) : null }));
    X.FUEL_IN.forEach((q) => {
        const k = q[0], F = ui.fuel;
        if (k === 'now' && inp.sensor) { items.push(table(p, { key: 'sens', rows: [[q[1], tr('from the engine')]] })); return; }
        items.push(stepper(p, { key: 'in|' + k, name: q[1], text: F[k] + ' %', less: F[k] > q[3] ? () => { F[k] = Math.max(q[3], F[k] - q[5]); } : null, more: F[k] < q[4] ? () => { F[k] = Math.min(q[4], F[k] + q[5]); } : null }));
    });
    const fq = m.v.fuelQ, fa = m.v.fuelAdapt;
    if (fq || isNum(fa)) items.push(table(p, { key: 'fq', title: 'Fuel quality, as the engine unit sends it', rows: [['Adapted to', isNum(fa) ? 'raw ' + fa : '--']].concat(fq ? [['History', fq.entries.map((e) => e.q).join('  ')], ['Counters', fq.counts.join(', ')]] : []), run: ex(face, 'ethanol') }));
    face.list(p, 'blend', items, { x: X2, w: W, top: top, gap: 12 });
}
/** What each station's E85 held: nearest first, a tap takes its share into the calculator; the newest fill and what became of it. */
function stations(p, f, face, U) {
    const m = f.v, ui = m.ui, c = p.c, s = m.stations(), on = m.isDemo() || m.setting('e85Stations') === true, now = m.lastT || Date.now(), list = on ? s.list() : [], q = on ? s.last() : null, foot = p.h - FOOT, btn = [];
    const words = !on ? 'Turned on, Datalog remembers where you filled E85 and works out what it really held. The places stay in the car.' : !q ? 'No E85 fill measured yet. Fill 15 litres or more, then drive with Datalog on the screen.' : q.out ? 'Left out of the average.' : X.FILL_WORDS[q.state] || '';
    face.one(p, { w: LEFT, about: ex(face, 'stations'), big: q && isNum(q.share) ? { text: 'E' + Math.round(q.share), size: 270, raw: true, c: q.state === 'ok' && !q.out ? c.ink : c.mute } : { text: on ? 'No fill seen yet' : 'Off', size: 170, lines: 2, c: c.mute }, says: [q ? tr('Your last fill.') : '', tr(words)].filter(Boolean).join(' '),
        values: q ? [Object.assign({ key: 'added', text: 'Added, about' }, volume(U, q.to - q.from, 0)), { key: 'at', text: Q.day(q.at, now), value: X.clock(q.at), unit: '' }] : [] });
    if (q && q.state === 'ok') btn.push({ key: 'out', text: q.out ? 'Count it' : 'Leave it out', quiet: true, run: () => s.leaveOut() });
    if (!m.isDemo()) {
        btn.unshift({ key: 'on', text: on ? 'Turn off' : 'Turn on', quiet: on, run: () => { if (m.settings) m.settings.set('e85Stations', !on, 'user'); } });
        if (s.fills.length) btn.push({ key: 'forget', text: sure('e85') ? 'Tap again' : 'Forget all', quiet: true, run: twice('e85', () => s.clear()) });
    }
    if (btn.length) p.pills(X2, foot, btn);
    if (list.length) face.list(p, 'stations', list.map((z) => line(p, { key: 'st|' + z.id, name: say('Station {0}', z.id) + (z.km === null ? '' : ', ' + say('{0} away', U.mph ? (z.km * 0.621371).toFixed(1) + ' ' + tr('miles') : z.km.toFixed(1) + ' km')), raw: true, big: 'E' + Math.round(z.avg),
        sub: [say(z.n === 1 ? '{0} fill' : '{0} fills', z.n), say('last {0}', Q.day(z.last, now, true)), z.n > 1 ? say('from E{0} to E{1}', Math.round(z.lo), Math.round(z.hi)) : '', '+/- ' + Math.max(1, Math.round(z.err)) + ' %'].filter(Boolean).join(', ') + '. ' + tr('Tap to use it in the calculator.'),
        run: () => { P.fuelInputs(m); ui.fuel.e85 = Math.max(50, Math.min(100, Math.round(z.avg))); ui.fuelView = null; } }, W)), { x: X2, w: W, top: 212, bottom: btn.length ? foot - 16 : undefined });
}

/* ---------- xDrive ---------- */
function xdrive(p, f, face) {
    const m = f.v, v = m.v, U = P.units(m), c = p.c, x0 = X.xdNow(m), on = x0.state === 'normal', off = x0.state === 'off', wh = v.wheels || x0.wheels || null, own = !v.wheels && !!x0.wheels, ax = XV.axles(wh, v.speed), weak = x0.weak || [], braking = x0.braking || [];
    face.room(p, 'g');
    Q.top(p, f, face);
    const awd = m.isDemo() ? { mode: '4WD', derated: false } : v.awd || null, d = ax ? U.speed(ax.diff) : null;
    face.one(p, { w: 620, vw: 660, about: ex(face, 'xdriveState'), big: on ? { text: 'Normal', size: 200 } : off ? { text: 'Off', size: 270, c: c.bad } : waiting(p, 'Asking the DSC', 130),
        says: [tr(on ? 'All four wheels can be driven.' : off ? 'Rear-wheel drive until it is back.' : 'The car has not said yet how xDrive stands.'), awd && awd.derated ? say('{0}, less than usual: the car says so.', awd.mode || 'xDrive') : '', braking.length ? say('The car brakes {0} by itself.', braking.join(', ')) : ''].filter(Boolean).join(' '),
        values: ax ? [Object.assign({ key: 'fa', text: 'Front axle', run: ex(face, 'xdriveAxles') }, speed(U, ax.front)), Object.assign({ key: 'ra', text: 'Rear axle', run: ex(face, 'xdriveAxles') }, speed(U, ax.rear)), { key: 'di', text: 'Front minus rear', value: Math.abs(d) < 0.5 ? '0' : (d > 0 ? '+' : '') + d.toFixed(1), unit: U.speedU, run: ex(face, 'xdriveAxles') }] : [] });
    // the drivetrain from above: the rear always driven, the front through the transfer case
    const k = Math.min(1.45, (p.h - 190) / 305), cx = X2 + 240, cy = 108 + (p.h - 170) / 2, fy = cy - 98 * k, ry = cy + 96 * k, tc = cy - 10 * k, half = 66 * k, hot = face.colour, front = on ? hot : off ? c.bad : c.line;
    UI.carTop(p.cv, cx, cy, k);
    [[cx, tc, cx, ry, hot], [cx - half, ry, cx + half, ry, hot], [cx, tc, cx, fy, front], [cx - half, fy, cx + half, fy, front]].forEach((q) => p.cv.line(q[0], q[1], q[2], q[3], 11, q[4]));
    p.cv.roundRect(cx - 22, tc - 17, 44, 34, 9, front);
    M.WHEELS.forEach((w, i) => {
        const left = i % 2 === 0, wy = i < 2 ? fy : ry, tx = cx + (left ? -1 : 1) * (half + 40), brk = braking.indexOf(w) >= 0, dim = weak.indexOf(w) >= 0, o = { align: left ? 'right' : 'left', raw: true };
        p.text(wh && isNum(wh[w]) ? speed(U, wh[w]).value : '--', tx, wy + 10, 44, brk ? c.bad : dim ? c.mute : c.ink, Object.assign({ w: 900, sp: -0.03 }, o));
        p.text(brk ? 'braked' : dim ? 'weak' : U.speedU, tx, wy + 44, 26, brk ? c.bad : c.mute, { align: o.align });
    });
    p.press(cx - 230, 108, 460, p.h - 150, 'train', ex(face, 'xdriveTrain'), 40); p.ring('train', cx - 230, 108, 460, p.h - 150, 40);
    // how the torque is split: as the car says it, else what the transfer case sends to the front axle
    const rs = m.isDemo() ? (on ? 62 : 100) : isNum(v.rearShare) ? v.rearShare : null, fnm = rs === null && isNum(x0.front) ? x0.front : null, split = [], car = m.car ? m.car() : null;
    if (rs !== null) split.push(['Front axle', Math.round(100 - rs) + ' %'], ['Rear axle', Math.round(rs) + ' %']);
    else if (fnm !== null) {
        split.push(['Front axle', x0.frontOpen ? tr('clutch open') : U.torqueText(fnm) + ' ' + U.torqueU]);
        const est = x0.frontOpen ? null : XVM.splitEstimate(fnm, v.torque, v.gearGuessed ? null : v.gear, !!(car && car.hybrid), v.speed);
        if (x0.frontOpen) split.push(['Rear axle', tr('all of it')]); else if (est !== null) split.push(['Rear axle, estimate', say('about {0} %', est)]);
    }
    const dv = x0.dsc && XD.VARIANTS[x0.dsc], items = [], x = X2 + 500, w = 1848 - x;
    if (split.length) items.push(table(p, { key: 'split', title: 'Torque', rows: split, run: ex(face, 'xdriveTrain') }));
    items.push(table(p, { key: 'units', title: 'Units', rows: [['Transfer case', x0.vtg || '--'], ['DSC', dv ? dv.name : x0.dsc || '--']].concat(awd && awd.mode ? [['Mode', awd.mode]] : []).concat([['Off by a held key', tr(m.setting(XD.SETTING) === true ? 'On' : 'Off')]]), run: ex(face, 'xdriveUnits', () => (x0.dsc ? [['DSC', (dv ? dv.name + ', ' : '') + x0.dsc]] : [])) }));
    if (!ax) items.push(face.words(p, 'axw', say('The axles are compared while the car drives over {0}.', Math.round(U.speed(10)) + ' ' + U.speedU), w, { size: 28 }));
    if (own) items.push(face.words(p, 'own', 'The wheel speeds come from the brake unit.', w, { size: 28 }));
    face.list(p, 'xd', items, { x: x, w: w, gap: 26 });
}

/* ---------- Incline ---------- */
function incline(p, f, face) {
    const m = f.v, ui = m.ui, c = p.c, v = X.inclineNow(m, f.t || 0), deg = (n) => (isNum(n) ? (n > 0.049 ? '+' : '') + n.toFixed(1) + '°' : '--'), foot = p.h - FOOT, has = isNum(v.pitch), flat = (n) => Math.abs(n) < 0.5;
    face.room(p, 'g');
    Q.top(p, f, face);
    face.one(p, { w: LEFT, about: ex(face, 'inclinePitch'), big: has ? { text: deg(v.pitch), size: 270, raw: true, c: v.old ? c.mute : c.ink } : waiting(p, m.isDemo() ? '' : 'No angle yet', 190),
        says: !has ? [v.why ? sentence(tr(v.why)) : '', say('From the airbag unit\'s sensor while this page is open; nothing over {0} km/h.', IN.MAX_KMH)].filter(Boolean).join(' ') : [tr(flat(v.pitch) ? 'The car stands level.' : v.pitch > 0 ? 'The nose points up.' : 'The nose points down.'), isNum(v.roll) ? tr(flat(v.roll) ? 'It does not lean.' : v.roll > 0 ? 'It leans to the right.' : 'It leans to the left.') : '', v.old ? tr('This is an older value.') : ''].filter(Boolean).join(' '),
        values: has ? [{ key: 'grade', text: 'Slope', value: Math.abs(IN.grade(v.pitch)).toFixed(0), unit: '%', run: ex(face, 'inclinePitch') }, { key: 'roll', text: 'Side lean', value: deg(v.roll), unit: '', run: ex(face, 'inclineRoll') }] : [] });
    [['side', v.pitch, 'inclinePitch', 1.45], ['rear', v.roll, 'inclineRoll', 1.7]].forEach((q, i) => {
        const x = X2 + i * 500, w = i ? 408 : 480, h = foot - 150;
        face.art(p, (cv, ax, ay, aw, ah) => ART.tiltCar(cv, ax + aw / 2, ay + ah * 0.72, q[3] * Math.min(1, aw / (i ? 300 : 360)), isNum(q[1]) ? q[1] : 0, q[0]), x, 120, w, h, 0, 1.3);
        p.press(x, 108, w, h, 'tilt' + i, ex(face, q[2]), 40); p.ring('tilt' + i, x, 108, w, h, 40);
    });
    const b = [{ key: 'zero', text: 'Zero here', off: !!v.demo || v.pitch === null, run: () => { const r = m.incline ? m.incline.zero() : 'Not on this car'; ui.incMsg = r || 'Zero set: this ground reads 0 now'; } }];
    if (v.zero) b.push({ key: 'unzero', text: 'Clear zero', quiet: true, run: () => { m.incline.clearZero(); ui.incMsg = 'Zero cleared'; } });
    const end = p.pills(X2, foot, b), t = p.lines(ui.incMsg ? sentence(tr(ui.incMsg)) : v.demo ? 'Demo: a car on a hump and a camber.' : 'Not checked on a car of ours yet.', 28, 1848 - end - 30);
    p.block(t, end + 24, foot + 40 - t.length * 18, 28, 1.3, c.mute);
}

/* ---------- Engine ---------- */
const ENGINE = { LIVE: ['Live', 'The engine unit answers.'], 'NO ANSWER': ['No answer', 'The engine unit does not answer now.'], 'NO LINK': ['No link', 'The way to the engine unit does not open.'], DEMO: ['Demo', 'Sample values, nothing is read from the car.'], WAITING: ['Waiting', 'The way to the engine unit is being opened.'] };
function engine(p, f, face) {
    const m = f.v, ui = m.ui, U = P.units(m), c = p.c, foot = p.h - FOOT;
    face.room(p, 'g');
    Q.top(p, f, face);
    if (ui.engCap) { capture(p, f, face); return; }
    if (ui.engFacts) { facts(p, f, face); return; }
    const ev = (m.engineView && m.engineView()) || { state: 'WAITING', rows: [] }, state = ENGINE[ev.state] ? ev.state : 'WAITING', off = ev.engineOff === true;
    const rows = ev.rows && ev.rows.length ? ev.rows : Object.keys(X.DME.DIDS).map((k) => ({ id: k, name: X.DME.DIDS[k].name, raw: null, value: null, why: state === 'DEMO' ? 'demo' : state === 'NO LINK' ? 'no link' : 'reading' })), got = rows.filter((r) => isNum(r.value)).length, bad = state === 'NO ANSWER' || state === 'NO LINK';
    face.one(p, { w: LEFT, about: ex(face, 'engineUnit'), big: { text: ENGINE[state][0], size: 200, lines: 2, c: bad ? c.bad : state === 'WAITING' ? c.mute : c.ink }, says: [tr(ENGINE[state][1]), off ? tr('The engine is off: some values come only while it runs.') : ''].filter(Boolean).join(' '), values: [{ key: 'got', text: say('values of {0}', rows.length), value: String(got), unit: '' }] });
    const btn = [{ key: 'cap', text: 'Capture 30 s', off: !m.capture || m.isDemo(), run: () => { ui.engCap = true; ui.capRun = (ui.capRun || 0) + 1; m.capture.start(); } }];
    if (m.setting('carFacts') === true) btn.push({ key: 'facts', text: 'Car facts', quiet: true, run: () => { ui.engFacts = true; } });
    p.pills(X2, foot, btn);
    face.list(p, 'engine', rows.map((r) => { const d = X.ENGINE_ROWS[r.name] || [r.name, ''], no = !r.raw && (r.why === 'refused' || r.why === 'no answer' || r.why === 'busy'); return line(p, { key: 'en|' + r.id, name: d[0], big: isNum(r.value) ? X.engineValue(U, d[1], r.value) : '--', c: isNum(r.value) ? null : no ? c.warn : c.mute, sub: r.id + ': ' + tr(X.engineWhy(r, off)) }, W); }), { x: X2, w: W, bottom: foot - 16 });
}
function facts(p, f, face) {
    const m = f.v, c = p.c, v = m.facts ? m.facts.view() : null;
    face.one(p, { w: LEFT, about: ex(face, 'facts'), big: v ? { text: String(v.signals), size: 270 } : { text: m.isDemo() ? 'Not in the demo' : 'Off', size: 170, lines: 2, c: c.mute }, says: !v ? tr(m.isDemo() ? 'Nothing is read then.' : 'Turn Car facts on in Settings.') : [tr('signals the car sent.'), tr(v.keys !== null ? 'Hold the wheel keys one after another, two seconds each.' : 'Keep Datalog on the screen while you drive.')].join(' '), values: [] });
    if (!v) { face.thing(p, 'datalog', X2 + W / 2, p.h - 90, 400); return; }
    face.list(p, 'facts', [table(p, { key: 'facts', title: 'The file', rows: [['Signal names read', v.count ? String(v.count) : tr(v.wrong ? 'Not readable' : 'Reading...')], ['Control unit answers', v.answered + ' / ' + v.asked], ['Not on this car', String(v.refused)], ['File size', Math.max(1, Math.round(v.size / 1024)) + ' KB'], ['Wheel keys', v.keys === null ? tr('Off') : v.keys + ' s']], run: ex(face, 'facts') })], { x: X2, w: W, bottom: p.h - FOOT - 16 });
    p.pills(X2, p.h - FOOT, [{ key: 'keys', text: v.keys !== null ? 'Stop' : 'Wheel keys', run: () => m.facts.keys() }]);
}
function capture(p, f, face) {
    const m = f.v, ui = m.ui, c = p.c, v = m.capture ? m.capture.view() : { state: 'idle', rows: [], left: 0 }, n = v.rows.length, most = X.CAP.MAX_ROWS, no = v.state === 'moved' || v.state === 'nospeed', num = X.capNum;
    const words = { running: 'seconds left. Keep the car standing.', moved: 'The car moved: a capture runs only on a standing car.', nospeed: 'No speed from the car: a capture starts only on a car known to stand.', idle: 'Not started.' }[v.state];
    face.one(p, { w: LEFT, about: ex(face, 'capture'), big: v.state === 'running' ? { text: String(v.left), size: 290 } : v.state === 'done' && n ? { text: String(n), size: 290 } : { text: no ? 'Stopped' : 'Nothing came', size: 170, lines: 2, c: no ? c.warn : c.mute }, says: words ? tr(words) : n ? [tr('values came in 30 s.'), n >= most ? say('These are the first {0}.', most) : ''].filter(Boolean).join(' ') : tr('The car sent nothing in 30 s.'), values: v.state === 'running' ? [{ key: 'sofar', text: 'Values so far', value: String(n), unit: '' }] : [] });
    if (v.state !== 'running') p.pills(X2, p.h - FOOT, [{ key: 'again', text: 'Again', off: !m.capture || m.isDemo(), run: () => { ui.capRun = (ui.capRun || 0) + 1; m.capture.start(); } }]);
    if (n) face.list(p, 'cap' + (ui.capRun || 0), v.rows.map((r) => { const txt = r.min == null && r.texts.length > 1; return line(p, { key: 'cap|' + r.key, name: r.key, raw: true, big: num(r.first), sub: [txt ? say('{0} names', r.texts.length) : r.min == null ? '' : say('least {0}, most {1}', num(r.min), num(r.max)), say('came {0} times', r.count)].filter(Boolean).join(', ') }, W); }), { x: X2, w: W, bottom: v.state !== 'running' ? p.h - FOOT - 16 : undefined });
    else face.thing(p, 'datalog', X2 + W / 2, p.h - 150, 330);
}

module.exports = { Bottleneck: bottleneck, Efficiency: efficiency, 'Fuel mix': fuel, xDrive: xdrive, Incline: incline, Engine: engine };
