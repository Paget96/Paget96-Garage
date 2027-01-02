// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** Datalog in the Salon look: the last run with the brakes and the rolling times, the dyno sheet, the shift times, the air. See face.js. */
const Q = require('./facekit');
const { S, UI, Steady, P, M, INFO, X, tr, isNum, heavy, W, LEFT, say, cap, line, sentence, temp, press, baro, speed, text, pct, thousands, ex, waiting, alarm, chart, recorded, minute, views, table, code } = Q;
const BR = require('./brakes'), RL = require('./rolling'), FADE = { ok: 'The distance holds.', warm: 'The brakes are getting hot.', fading: 'Fading: let the brakes cool.' };
const SAFE = 'Only on closed roads or a strip. Never in traffic.';
const X2 = 920;

const time = (s) => (isNum(s) ? X.secs(s) + ' ' + tr('s') : '--');
const speed1 = (U, v) => (isNum(v) ? X.fix(U.speed(v), 1) + ' ' + U.speedU : '--');
const kmh = (U, v) => Math.round(U.speed(v)) + ' ' + U.speedU;
const dist = (U, d) => (U.mph ? (d * 3.28084).toFixed(0) + ' ft' : d.toFixed(1) + ' ' + tr('m'));
/** The day and the time of something saved, inside a sentence. */
const when = (at, now) => Q.day(at, now, true) + ' ' + X.clock(at);
const When = (at, now) => tr(X.dayName(at, now)) + ' ' + X.clock(at);
/** The words at the foot of a page of its right half. */
const foot = (p, t) => p.text(t, X2, p.h - 22, 28, p.c.warn, { w: 800, most: W });

/* ---------- a run ---------- */
/** The big value of a saved run and what stands around it. o: { label, verdict } */
function oneRun(p, f, face, run, o) {
    const m = f.v, U = P.units(m), fk = M.finalKey(run.length), raw = run.result[fk], vd = o.verdict ? M.verdict(run, m.setting('slopeLimit')) : null, meter = m.meter ? m.meter().as(run) : null, first = M.splitsFor(run.length, run.window, { mph: U.mph }).filter((s) => s.key !== fk && isNum(run.result[s.key])), lead = first.filter((s) => /^(0|60)?\s*-?\s*(100|60)\b/.test(s.label))[0] || first[first.length - 1];
    const says = [o.says, isNum(run.cf) ? say('{0} s in standard air, so hot and cold days compare.', X.secs(M.correctTime(raw, run.cf, true))) : m.has('intake') && m.has('kPa') ? tr('No air data for this run: not corrected.') : '', vd ? (vd.ok ? tr('A valid run.') : say('Not valid: {0}.', tr(vd.why))) : ''].filter(Boolean).join(' ');
    face.one(p, { w: LEFT, big: isNum(raw) ? { text: X.secs(raw), unit: 's', size: 270, c: vd && !vd.ok ? p.c.warn : p.c.ink } : waiting(p), says: says, about: ex(face, 'lastRun', () => P.splitRows(run, U, 0, meter)),
        values: [lead ? { key: 'split', text: lead.label, value: X.secs(run.result[lead.key]), unit: 's' } : null, isNum(run.trap && run.trap[fk]) ? { key: 'trap', text: 'Trap speed', value: X.fix(U.speed(run.trap[fk]), 1), unit: U.speedU } : null, isNum(run.reaction) ? { key: 'reaction', text: 'Reaction', value: X.secs(run.reaction), unit: 's' } : isNum(run.vmax) ? { key: 'vmax', text: 'Top speed', value: kmh(U, run.vmax).split(' ')[0], unit: U.speedU } : null].filter(Boolean) });
}
/** A saved run in one row: its time large, and what the other look's table says of it. */
function runLine(p, f, r, n, best, run) {
    const m = f.v, U = P.units(m), fk = M.finalKey(r.length), steep = M.tooSteep(r, m.setting('slopeLimit')), hot = !steep && r !== best && M.heatSoaked(r);
    const air = [m.has('intake') ? r.intake : undefined, m.has('charge') ? r.charge : undefined].filter((q) => q !== undefined).map((q) => X.fix(U.temp(q), 0)).join(' / ');
    return line(p, { key: 'run|' + r.at, name: say('Run {0}', n) + (r === best ? ', ' + tr('the best') : ''), raw: true, big: time(r.result[fk]), c: r === best ? p.c.ok : steep || hot ? p.c.warn : null,
        sub: [steep ? tr('Downhill.') : hot ? tr('Heat soak.') : '', [r.length === m.setting('runLength') ? '' : U.dist(r.length), isNum(r.cf) ? say('{0} s in standard air', X.secs(M.correctTime(r.result[fk], r.cf, true))) : '', isNum(r.trap && r.trap[fk]) ? say('trap {0}', speed1(U, r.trap[fk])) : '', air ? say('air {0}', air + ' ' + U.tempU) : ''].filter(Boolean).join(', ')].filter(Boolean).join(' '), run: run }, W);
}
const openRun = (f, r) => () => { const m = f.v, ses = M.sessions(m.log().runs); m.ui.logSession = Math.max(0, ses.findIndex((s) => s.runs.indexOf(r) >= 0)); m.ui.logRun = r.at; m.ui.logSplits = false; m.ui.logCompare = false; f.act.tab('Log'); };

/* ---------- Last run, with the brakes and the rolling times ---------- */
const VIEWS = [['runs', 'Runs today'], ['brakes', 'Brakes'], ['rolling', 'Rolling']];
function runs(p, f, face) {
    const m = f.v, U = P.units(m), log = m.log(), v = m.ui.runsView === 'brakes' || m.ui.runsView === 'rolling' ? m.ui.runsView : 'runs';
    face.room(p, 'g');
    Q.top(p, f, face);
    if (m.lights.phase !== 'off') { lastOne(p, f, face); lights(p, f, face); return; }
    views(p, 'runs', v, VIEWS, (k) => { m.ui.runsView = k === 'runs' ? null : k; m.ui.brakesQr = false; });
    if (v === 'brakes') { brakes(p, f, face); return; }
    if (v === 'rolling') { rolling(p, f, face); return; }
    lastOne(p, f, face);
    const items = [], l = m.sessionRuns(), running = log.state === 'run', limit = m.setting('slopeLimit');
    if (running) {
        const live = log.live().result, done = M.splitsFor(m.setting('runLength'), log.win, { mph: U.mph }).filter((s) => isNum(live[s.key]));
        if (done.length) items.push(table(p, { key: 'live', title: 'So far', rows: done.map((s) => [s.label, time(live[s.key])]) }));
        else items.push(face.words(p, 'sofar', 'The splits come in here as the car passes them.', W, { size: 32 }));
    } else if (!l.length) items.push(face.words(p, 'none', 'No runs in this session yet. Stop, wait until the car says ready, and go.', W, { size: 34, w: 800 }));
    if (!running && l.length) {
        const best = M.bestRun(l, l[l.length - 1].length, true, limit);
        l.slice().reverse().forEach((r, i) => items.push(runLine(p, f, r, l.length - i, best, openRun(f, r))));
    }
    if (!running) {
        if (l.some((r) => isNum(r.cf))) items.push(face.words(p, 'std', 'Standard air: the time this run would take at 25 °C and 99 kPa (SAE J1349). Warm air costs power, so this way runs on hot and cold days compare.', W));
        if (m.has('intake') && m.has('charge')) items.push(face.words(p, 'air', 'Air: after the filter, then before the throttle.', W));
        items.push(face.words(p, 'from', m.setting('rollout') === true ? 'Times start after the first 30 cm (rollout).' : 'Times start when the car moves.', W));
    }
    // the start lights, offered while the car stands ready; the button says what is missing
    const why = log.state === 'ready' ? (m.isDemo() ? null : X.SLW(m.v)) : null, pill = log.state === 'ready';
    face.list(p, 'runs', items, { x: X2, w: W, top: 212, bottom: pill ? p.h - 120 : undefined });
    if (pill) p.pills(X2, p.h - 104, [{ key: 'lights', text: why ? say('Start lights: {0}', tr(why)) : 'Start lights', off: !!why, run: () => m.lights.arm(Steady.now(), m.setting('lightsKind')) }]);
}
function lastOne(p, f, face) {
    const m = f.v, U = P.units(m), log = m.log(), run = log.last, now = m.date();
    if (log.state === 'run') {
        const lv = log.live(), race = m.raceWords().replace(/^, /, '');
        face.one(p, { w: LEFT, big: { text: X.secs(log.elapsed(m.lastT || Steady.now())), unit: 's', size: 270 }, says: [say('Running, {0} m so far.', Math.round(lv.dist)), race ? cap(tr(race)) + '.' : ''].filter(Boolean).join(' '), values: [Object.assign({ key: 'speed', text: 'Speed' }, speed(U, m.v.speed))] });
        return;
    }
    const ready = log.state === 'ready' ? tr('Ready: go when you want.') : '';
    if (run) { oneRun(p, f, face, run, { says: [ready, say(run.rollout ? 'The last run, {0} with rollout, {1}.' : 'The last run, {0}, {1}.', U.dist(run.length), when(run.at, now))].filter(Boolean).join(' ') }); return; }
    face.one(p, { w: LEFT, big: { text: ready ? 'Ready' : 'No run yet', size: 190, lines: 2, c: ready ? p.c.ok : p.c.mute }, says: ready ? 'Go when you want.' : 'Stop the car, wait until it says ready, then go.', about: ex(face, 'lastRun') });
}

/* ---------- the start lights ---------- */
const LAMP = { red: [232, 50, 44], green: [37, 199, 101], amber: [242, 165, 26] }, SAYS = { count: 'Wait for green', hold: 'Wait for green', go: 'Go', early: 'Too early', missed: 'The lights went out' };
function lights(p, f, face) {
    const m = f.v, l = m.lights, c = p.c, now = Steady.now(), n = l.n || 5, res = l.result, cx = X2 + W / 2, r = Math.min(62, W / n / 2.7), step = r * 2.6, tree = l.kind === 'sport' || l.kind === 'pro';
    if (l.phase === 'go') l.drawn(now);
    if (l.busy || l.phase === 'go') p.m.busy = true;             // (the lamps come on in the very frame they are due)
    for (let i = 0; i < n; i++) {
        const x = cx + (i - (n - 1) / 2) * step, on = (l.phase === 'count' || l.phase === 'hold') && i < l.lit, col = l.phase === 'early' ? LAMP.red : on ? (tree ? LAMP.amber : LAMP.red) : l.phase === 'go' || l.phase === 'done' ? LAMP.green : null;
        if (col) { p.cv.circle(x, 220, r + 16, col.concat([40])); p.cv.circle(x, 220, r + 8, col.concat([60])); }
        p.cv.circle(x, 220, r, col || c.line);
    }
    const mid = (t, y, size, ink, o) => p.text(t, cx, y, size, ink, Object.assign({ align: 'center', most: W }, o));
    if (l.phase === 'done' && res) {
        mid(Math.round(res.total * 1000) + ' ' + tr('ms'), 424, 130, c.ink, { w: 900, sp: -0.045, raw: true });
        mid(res.you === null ? (res.foot ? 'From green to the first touch of the pedal.' : 'From green until the car moved.') : say(res.foot ? 'You {0} ms, the car {1} ms, to the first touch of the pedal.' : 'You {0} ms, the car {1} ms.', Math.round(res.you * 1000), Math.round(res.car * 1000)), 480, 32, c.mute);
    } else {
        mid(SAYS[l.phase] || '', 424, l.phase === 'go' ? 130 : 84, l.phase === 'go' ? c.ok : l.phase === 'early' ? c.bad : c.ink, { w: 900, sp: -0.035 });
        if (l.phase === 'early' && res) mid(say('{0} ms before green', Math.round(res.early * 1000)), 480, 32, c.mute);
        else if (l.phase === 'missed') mid(say('No start within {0} s.', Math.round(require('./startlights').WAIT_MS / 1000)), 480, 32, c.mute);
    }
    const ready = m.log().state === 'ready' && (m.isDemo() || !X.SLW(m.v)), y = p.h - 104;
    p.pills(X2, y, l.busy ? [{ key: 'cancel', text: 'Cancel', run: () => l.cancel() }] : [{ key: 'again', text: 'Again', off: !ready, run: () => l.arm(Steady.now(), m.setting('lightsKind')) }, { key: 'close', text: 'Close', quiet: true, run: () => l.cancel() }]);
    p.pill(1848 - 80, y, { key: 'lightsabout', icon: 'help', quiet: true, run: ex(face, 'startLights') });
}

/* ---------- Brakes ---------- */
const road = (U, s, own) => (isNum(s.grade) ? [cap(tr(M.slopeWords(s.grade))), isNum(s.flatTime) ? say('on a flat road {0}', own) : ''].filter(Boolean).join(': ') + '.' : '');
function brakes(p, f, face) {
    const m = f.v, U = P.units(m), b = m.brakes(), st = BR.starts(U.mph), now = m.date(), last = b.stops[b.stops.length - 1] || null, about = ex(face, 'brakes'), limit = m.setting('slopeLimit');
    const bests = st.map((s) => [s, b.best(s, limit)]), hard = last ? [isNum(last.peakG) ? last.peakG.toFixed(2) + ' g' : '', isNum(last.peakBar) ? Math.round(U.press(last.peakBar)) + ' ' + U.pressU : ''].filter(Boolean).join(', ') : '';
    face.one(p, { w: LEFT, about: about, big: last ? { text: X.secs(last.time), unit: 's', size: 270 } : { text: 'No stop yet', size: 170, lines: 2, c: p.c.mute },
        says: last ? [say('From {0} to a stop in {1}, {2}.', kmh(U, last.from), dist(U, last.dist), when(last.at, now)), hard ? say('At the hardest {0}.', hard) : '', road(U, last, isNum(last.flatTime) ? time(last.flatTime) + ', ' + dist(U, last.flatDist) : '')].filter(Boolean).join(' ') : say('From {0} or more, brake to a standstill: Datalog times it by itself.', kmh(U, st[0])),
        values: bests.filter((q) => q[1]).slice(0, 3).map((q) => ({ key: 'best|' + q[0], text: say('Best from {0}', kmh(U, q[0])), value: isNum(q[1].dist) ? dist(U, q[1].dist).split(' ')[0] : '--', unit: U.mph ? 'ft' : 'm', run: () => face.explain(INFO.brakes, () => bests.map((k) => [say('Best from {0}', kmh(U, k[0])), k[1] ? time(k[1].time) + ', ' + dist(U, k[1].dist) : '--'])) })) });
    if (m.ui.brakesQr && b.stops.length) { code(p, face, X.brakesText(m)); p.pills(X2, p.h - 92, [{ key: 'noqr', text: 'Back to the stops', quiet: true, run: () => { m.ui.brakesQr = false; } }]); return; }
    const items = [], fd = b.fade();
    if (fd) items.push(fading(p, U, fd, about));
    b.stops.slice(0, -1).reverse().slice(0, 12).forEach((s, i) => items.push(line(p, { key: 'stop|' + i, name: say('From {0}', kmh(U, s.from)), raw: true, sub: [When(s.at, now), time(s.time), isNum(s.peakG) ? s.peakG.toFixed(2) + ' g' : ''].filter(Boolean).join(', '), big: dist(U, s.dist), run: about }, W)));
    if (!items.length) items.push(face.words(p, 'how', last ? 'The stops before this one come in here, and how the brakes hold in several hard stops in a row.' : 'The best stop from each speed stays here, and how the brakes hold in several hard stops in a row.', W, { size: 32 }));
    face.list(p, 'brakes', items, { x: X2, w: W, top: 212, bottom: p.h - 130 });
    if (b.stops.length) { const k = { key: 'qr', text: 'QR code', quiet: true, run: () => { m.ui.brakesQr = true; } }; p.pill(1848 - 200, p.h - 96, k); }
    p.block(p.lines(SAFE, 28, 620, { w: 800 }), X2, p.h - 78, 28, 1.2, p.c.warn, { w: 800 });
}
/** The hard stops in a row as bars, each its real distance, and what they say about the brakes. */
function fading(p, U, fd, about) {
    const c = p.c, n = fd.dists.length, top = Math.max.apply(null, fd.dists), low = Math.min.apply(null, fd.dists), wd = fd.word ? FADE[fd.word] : null, tone = { fading: c.bad, warm: c.warn }[fd.word] || null;
    return { high: 300, keys: ['fade'], draw: (x, y, w) => {
        p.text(say('Hard stops in a row from {0}', kmh(U, fd.from)), x, y + 32, 30, c.ink, Object.assign({ most: w }, heavy));
        const pitch = Math.min(150, w / Math.max(4, n)), bar = pitch - 20;
        fd.dists.forEach((d, i) => { const bx = x + i * pitch, bh = d / top * 130, last = i === n - 1; p.cv.roundRect(bx, y + 234 - bh, bar, bh, 14, last ? tone || p.face || c.pill : i === fd.dists.indexOf(low) ? c.ok : c.line); p.text(dist(U, d), bx + bar / 2, y + 222 - bh, 28, c.ink, { align: 'center', w: 800, raw: true, most: pitch }); });
        p.text(wd ? (fd.pct >= 0.5 ? say('{0} % longer.', fd.pct.toFixed(0)) + ' ' : '') + tr(wd) : say('Fade needs {0} hard stops in a row.', BR.FADE_MIN), x, y + 278, 30, tone || c.mute, { most: w, w: 800 });
        p.press(x - 14, y - 6, w + 28, 300, 'fade', about, 26); p.ring('fade', x - 14, y - 6, w + 28, 300, 26);
    } };
}

/* ---------- Rolling ---------- */
function rolling(p, f, face) {
    const m = f.v, U = P.units(m), r = m.rolls(), ws = RL.windows(U.mph), now = m.date(), last = r.times[r.times.length - 1] || null, about = ex(face, 'rolling'), limit = m.setting('slopeLimit');
    const span = (a, b) => say('{0} to {1}', Math.round(U.speed(a)), Math.round(U.speed(b)) + ' ' + U.speedU), bests = ws.map((q) => [q, r.best(q[0], q[1], limit)]);
    face.one(p, { w: LEFT, about: about, big: last ? { text: X.secs(last.time), unit: 's', size: 270 } : { text: 'No pull yet', size: 170, lines: 2, c: p.c.mute },
        says: last ? [say('From {0}, {1}.', span(last.from, last.to), when(last.at, now)), last.pedal ? '' : tr('The pedal was not read.'), road(U, last, isNum(last.flatTime) ? time(last.flatTime) : '')].filter(Boolean).join(' ') : say('Accelerate through {0} or {1}: Datalog times it by itself.', span(ws[0][0], ws[0][1]), span(ws[1][0], ws[1][1])),
        values: bests.filter((q) => q[1]).map((q) => ({ key: 'best|' + Math.round(q[0][0]), text: say('Best {0}', span(q[0][0], q[0][1])), value: X.secs(q[1].time), unit: 's', c: p.c.ok, run: about })) });
    const items = r.times.slice(0, -1).reverse().slice(0, 12).map((s, i) => line(p, { key: 'roll|' + i, name: cap(span(s.from, s.to)), raw: true, sub: When(s.at, now), big: time(s.time), run: about }, W));
    if (!items.length) items.push(face.words(p, 'how', 'The pulls before the last one come in here. Any pull counts: nothing has to be started.', W, { size: 32 }));
    face.list(p, 'rolling', items, { x: X2, w: W, top: 212, bottom: p.h - 64 });
    foot(p, SAFE);
}

/* ---------- Dyno ---------- */
/** Power and torque over the revs, each on its own scale from nothing to its peak; the pinned pull faint behind them. */
function curves(p, face, o) {
    const c = p.c, sh = o.sh, b = o.base, tone = face.colour, high = o.high, all = sh.rpm.concat(b ? b.rpm : []), lo = Math.floor(Math.min.apply(null, all) / 1000), hi = Math.ceil(Math.max.apply(null, all) / 1000), at = (r) => (r / 1000 - lo) / Math.max(1, hi - lo);
    const mp = Math.max(sh.peakPower.v, b ? b.peakPower.v : 0) * 1.08, mt = Math.max(sh.peakTorque.v, b ? b.peakTorque.v : 0) * 1.08, pts = (s, l, mx) => ({ runs: [s.rpm.map((r, i) => [at(r), Math.max(0, l[i]) / mx])] });
    return { high: high, keys: ['sheet'], draw: (x, y, w) => {
        let kx = x;
        const ly = y + (o.title ? 72 : 26);
        if (o.title) p.text(o.title, x, y + 32, 30, c.ink, Object.assign({ most: w }, heavy));
        o.names.forEach((q, i) => { p.cv.circle(kx + 9, ly - 9, 8, i ? c.ink : tone); p.text(q, kx + 27, ly, 26, c.mute, { most: w / 2 - 40 }); kx += Math.min(w / 2 - 40, p.width(q, 26)) + 62; });
        const gy = ly + 28, gh = y + high - 56 - gy, ticks = [];
        for (let k = lo; k <= hi; k++) ticks.push([(k - lo) / Math.max(1, hi - lo), k === hi ? say('{0} rpm', k + ' 000') : String(k) + ' 000']);
        if (hi - lo < 7 && ticks.length > 2 && p.width(ticks[ticks.length - 1][1], 26) + p.width('0 000', 26) / 2 + 12 > w / (hi - lo)) ticks.splice(ticks.length - 2, 1);      // (no room beside the last one)
        if (b) { p.graph(x, gy, w, gh, Object.assign({ c: c.faint, thick: 4 }, pts(b, b.power, mp))); p.graph(x, gy, w, gh, Object.assign({ c: c.faint, thick: 4 }, pts(b, b.torque, mt))); }
        p.graph(x, gy, w, gh, Object.assign({ c: c.ink }, pts(sh, sh.torque, mt)));
        p.graph(x, gy, w, gh, Object.assign({ c: tone, levels: [{ at: 0, text: '' }], foot: ticks.filter((t, i) => hi - lo < 7 || i % 2 === (hi - lo) % 2) }, pts(sh, sh.power, mp)));
        [[sh.peakTorque, mt, c.ink], [sh.peakPower, mp, tone]].forEach((q) => { const qx = x + at(q[0].rpm) * w, qy = gy + (1 - q[0].v / q[1]) * gh; p.cv.circle(qx, qy, 11, c.solid); p.cv.circle(qx, qy, 7, q[2]); });
        p.press(x - 14, y - 6, w + 28, high, 'sheet', ex(face, 'dyno'), 26); p.ring('sheet', x - 14, y - 6, w + 28, high, 26);
    } };
}
function dyno(p, f, face) {
    const m = f.v, v = m.v, U = P.units(m), pull = m.shownPull(), now = m.date(), eng = X.sheet(pull), mo = m.motionSheet ? m.motionSheet(pull) : null, has = !!(mo && !mo.why && eng), use = has && m.ui.dynoSrc === 'motion', sh = use ? mo : eng;
    const pw = (h) => U.powerOfHp(h), tq = (n) => U.torque(n), P0 = (h) => Math.round(pw(h)) + ' ' + U.powerU, T0 = (n) => U.torqueText(n) + ' ' + U.torqueU, live = isNum(v.torque) && isNum(v.rpm) ? Math.max(0, X.hpOf(v.torque, v.rpm)) : null;
    face.room(p, 'g');
    Q.top(p, f, face);
    const nowRow = line(p, { key: 'live', name: 'Now', big: live !== null ? P0(live) : '--', sub: cap([isNum(v.gear) && v.gear > 0 ? say(v.gearGuessed ? 'gear {0}, estimated' : 'gear {0}', v.gear) : '', isNum(v.rpm) ? thousands(v.rpm) + ' rpm' : '', isNum(v.torque) ? T0(v.torque) : '', live !== null ? U.otherPower(live) : ''].filter(Boolean).join(', ')), run: ex(face, 'dyno') }, W), how = 'How: 2nd or 3rd gear, from about 2 000 rpm, full throttle to the shift point, only on a closed road.';
    if (!sh) {
        face.one(p, { w: LEFT, big: { text: 'No pull yet', size: 170, lines: 2, c: p.c.mute }, says: 'In 2nd or 3rd gear, from about 2 000 rpm, go full throttle up to the shift point. Only on a closed road or strip.', about: ex(face, 'dyno') });
        face.list(p, 'dyno', [nowRow], { x: X2, w: W });
        return;
    }
    const base = m.dynoBase ? m.dynoBase() : null, mine = !!(base && base.at === pull.at), bs = base && !mine ? (use ? m.motionSheet(base) : X.sheet(base)) : null, b = bs && !bs.why && bs.rpm.length > 1 ? bs : null;
    const gain = (d, u) => (Math.round(d) === 0 ? tr('the same as the baseline') : say(d > 0 ? '{0} over the baseline' : '{0} under the baseline', Math.abs(Math.round(d)) + ' ' + u)), off = has ? Math.round((mo.peakPower.v / eng.peakPower.v - 1) * 100) : null;
    face.one(p, { w: LEFT, big: { text: String(Math.round(pw(sh.peakPower.v))), unit: U.powerU, size: 270 }, about: ex(face, 'peakPower', () => [['In the other unit', U.otherPower(sh.peakPower.v)], ['At', X.rpmText(sh.peakPower.rpm) + ' rpm']].concat(use ? [['At the wheels', P0(mo.peakWheel.v)]] : has ? [['From the motion', P0(mo.peakPower.v)]] : [])),
        says: [say('{0} gear, {1}.', cap(X.ORD(pull.gear)), when(pull.at, now)), use ? say('From the motion of the car: {0} at the wheels.', P0(mo.peakWheel.v)) + ' ' + (off === 0 ? tr('The same as the engine unit says.') : say(off > 0 ? '{0} % over what the engine unit says.' : '{0} % under what the engine unit says.', Math.abs(off))) : tr(sh.corrected ? 'At the engine, corrected for the air, an estimate.' : 'At the engine, an estimate.'), b ? cap(gain(pw(sh.peakPower.v) - pw(b.peakPower.v), U.powerU)) + '.' : ''].filter(Boolean).join(' '),
        values: [{ key: 'torque', text: say('Torque, at {0} rpm', X.rpmText(sh.peakTorque.rpm)), value: U.torqueText(sh.peakTorque.v), unit: U.torqueU, run: ex(face, 'peakTorque', () => [['In the other unit', U.otherTorque(sh.peakTorque.v)], ['At', X.rpmText(sh.peakTorque.rpm) + ' rpm']].concat(b ? [['Baseline', T0(b.peakTorque.v)]] : [])) }] });
    let top = 108;
    if (has) top = views(p, 'src', use ? 'motion' : 'engine', [['engine', 'From the engine unit'], ['motion', 'From the motion']], (k) => { m.ui.dynoSrc = k; });
    const items = [curves(p, face, { sh: sh, base: b, high: has ? 306 : 400, title: has ? '' : tr('Dyno sheet'), names: [say('Power, peak at {0} rpm', X.rpmText(sh.peakPower.rpm)), tr('Torque')] }), nowRow];
    const note = mine ? 'This pull is the baseline: the next ones are drawn over it.' : b ? say('Faint: the baseline, {0} gear, {1}.', X.ORD(base.gear), when(base.at, now)) : base ? say('The baseline of {0} cannot be drawn on this sheet.', when(base.at, now)) : '';
    if (note) items.push(face.words(p, 'base', note, W));
    items.push(face.words(p, 'how', how, W));
    face.list(p, 'dyno', items, { x: X2, w: W, top: top, bottom: m.togglePin ? p.h - 116 : undefined });
    if (m.togglePin) p.pills(X2, p.h - 100, [{ key: 'pin', text: mine ? 'Unpin the baseline' : 'Pin as the baseline', quiet: mine, run: () => m.togglePin(pull) }]);
}

/* ---------- Shift times ---------- */
function shifts(p, f, face) {
    const m = f.v, U = P.units(m), D = m.shifts(), v = m.ui.shiftsView || 'up', seen = D.ups.filter((r) => r.n && isNum(r.avg)), n = seen.reduce((a, r) => a + r.n, 0), avg = n ? seen.reduce((a, r) => a + r.avg * r.n, 0) / n : null, best = seen.filter((r) => isNum(r.best)).reduce((a, r) => (!a || r.best < a.best ? r : a), null), kicks = D.kick.filter((r) => r.n && isNum(r.avg)), kn = kicks.reduce((a, r) => a + r.n, 0);
    face.room(p, 'g');
    Q.top(p, f, face);
    face.one(p, { w: LEFT, about: ex(face, 'shifts'), big: isNum(avg) ? { text: avg.toFixed(2), unit: 's', size: 270 } : { text: 'No shift yet', size: 170, lines: 2, c: p.c.mute },
        says: isNum(avg) ? say('The average upshift under load, {0} seen.', n) : 'Drive with some load: the time of every upshift comes in by itself.',
        values: [best ? { key: 'best', text: say('Quickest, {0}', best.ch), value: best.best.toFixed(2), unit: 's', c: p.c.ok, run: ex(face, 'shifts') } : null, kn ? { key: 'kick', text: 'Kickdown, average', value: (kicks.reduce((a, r) => a + r.avg * r.n, 0) / kn).toFixed(2), unit: 's', run: ex(face, 'kickdown') } : null, isNum(D.gearbox) ? Object.assign({ key: 'oil', text: 'Gearbox now', run: ex(face, 'oilBands') }, temp(U, D.gearbox)) : null].filter(Boolean) });
    views(p, 'shv', v, [['up', 'Upshifts'], ['kick', 'Kickdown'], ['oil', 'By oil'], ['pull', 'Pull']], (k) => { m.ui.shiftsView = k; });
    const items = [], sec = (s) => s.toFixed(2) + ' ' + tr('s'), slow = (s) => (isNum(s) && s > 0.3 ? p.c.warn : null);
    if (v === 'up') D.ups.forEach((r) => items.push(line(p, { key: 'up|' + r.ch, name: r.ch, raw: true, big: isNum(r.avg) ? sec(r.avg) : '--', c: slow(r.avg), run: ex(face, 'shifts'),
        sub: isNum(r.avg) ? [say('{0} seen', r.n), isNum(r.best) ? say('the best tenth {0}', sec(r.best)) : '', isNum(r.last) ? say('the last {0}', sec(r.last)) : ''].filter(Boolean).join(', ') : 'Not seen yet' }, W)));
    else if (v === 'kick') {
        if (!D.kick.some((r) => r.n || r.held)) items.push(face.words(p, 'nokick', 'No kickdown yet. With the oil warm, press the pedal fully from a steady speed.', W, { size: 34, w: 800 }));
        else D.kick.forEach((r) => items.push(line(p, { key: 'kick|' + r.mode, name: r.mode, big: isNum(r.avg) ? sec(r.avg) : '--', run: ex(face, 'kickdown'), sub: r.n || r.held ? [isNum(r.best) ? say('The best {0}.', sec(r.best)) : '', say('The gear was held {0} of {1} times.', r.held, r.n + r.held)].filter(Boolean).join(' ') : 'Not seen yet' }, W)));
    } else if (v === 'oil') {
        const deg = (c) => Math.round(U.temp(c)) + ' ' + U.tempU, band = [say('Under {0}', deg(40)), say('{0} to {1}', deg(40), deg(70)), say('{0} to {1}', deg(70), deg(100)), say('Over {0}', deg(100))];
        D.oil.forEach((r, i) => items.push(line(p, { key: 'oil|' + i, name: band[i] || r.band, raw: true, big: isNum(r.avg) ? sec(r.avg) : '--', c: slow(r.avg), sub: r.n ? say('{0} seen', r.n) : 'Not seen yet', run: ex(face, 'oilBands') }, W)));
    } else items.push(pulls(p, face, D));
    face.list(p, 'shifts|' + v, items, { x: X2, w: W, top: 212 });
}
/** How hard each gear pulls over the revs: the darker, the harder. */
function pulls(p, face, D) {
    const c = p.c, tone = face.colour, rows = D.pull.length, cols = D.pull[0].length, high = p.h - 212 - 36;
    let max = 0;
    D.pull.forEach((r) => r.forEach((g) => { if (isNum(g) && g > max) max = g; }));
    return { high: high, keys: ['pull'], draw: (x, y, w) => {
        p.text('How hard each gear pulls: the stronger the colour, the harder.', x, y + 30, 28, c.mute, { most: w });
        const gx = x + 52, gy = y + 56, cw = (w - 52) / cols, ch = (high - 56 - 50) / rows;
        D.pull.forEach((r, i) => { p.text(String(i + 1), x + 12, gy + i * ch + ch / 2 + 10, 28, c.ink, { w: 800, raw: true }); r.forEach((g, k) => p.cv.roundRect(gx + k * cw + 2, gy + i * ch + 2, cw - 4, ch - 4, 8, isNum(g) && max > 0 ? tone.slice(0, 3).concat([Math.round(40 + 215 * g / max)]) : c.line)); });
        ['2', '3', '4', '5', '6'].forEach((k, i) => p.text(i === 4 ? say('{0} rpm', k + ' 000') : k + ' 000', gx + (i * 4) * cw, gy + rows * ch + 34, 26, c.mute, { align: i ? 'center' : 'left', raw: true }));
        p.press(x - 14, y - 6, w + 28, high, 'pull', ex(face, 'pullGrid'), 26); p.ring('pull', x - 14, y - 6, w + 28, high, 26);
    } };
}

/* ---------- Correction ---------- */
function correction(p, f, face) {
    const m = f.v, v = m.v, U = P.units(m), can = m.has('intake') && m.has('kPa'), cf = can ? M.sae(v.intake, v.kPa) : null, da = can ? M.densityAltitude(v.intake, v.kPa) : null, rec = recorded(m, 'Air over the last run', 'Air, last minute');
    const gap = (a) => (isNum(a) && isNum(v.outside) ? X.signed(U.dtemp(a - v.outside), 0) + ' ' + U.tempU : null), last = (k, info, name) => minute(face, m, k, info, name, U.temp, { unit: U.tempU, least: U.tempSpan, live: () => (k !== 'outside' && gap(v[k]) ? [['Against outside', gap(v[k])]] : []) });
    face.room(p, 'g');
    Q.top(p, f, face);
    const vals = [['outside', 'Outside air', 'outside'], ['intake', 'Air after the filter', 'intake'], ['charge', 'Before the throttle', 'charge']].filter((q) => m.has(q[0])).map((q) => Object.assign({ key: q[0], text: q[1], run: last(q[0], q[2], q[1]) }, temp(U, v[q[0]])));
    if (can) face.one(p, { w: LEFT, vw: 800, values: vals, about: ex(face, 'correction', () => [['Density altitude', isNum(da) ? alt(U, da) : '--']]), big: isNum(cf) ? { text: cf.toFixed(3), size: 270, c: cf > 1.003 ? p.c.warn : p.c.ink } : waiting(p),
        says: isNum(cf) ? [tr(cf > 1.003 ? 'The air is thinner than standard: the engine makes less than it could.' : cf < 0.997 ? 'The air is denser than standard: the engine makes more than usual.' : 'This is standard air.'), isNum(da) ? say('As if you were {0} high.', alt(U, da)) : ''].filter(Boolean).join(' ') : '' });
    else { const q = vals[0]; face.one(p, { w: LEFT, big: q ? { text: q.value, unit: q.unit, size: 270 } : waiting(p), says: q ? q.text : '', about: q && q.run, values: vals.slice(1) }); }
    const items = [], ser = [['outside', 'Outside'], ['intake', 'After the filter'], ['charge', 'Before the throttle']].filter((q) => m.has(q[0])).map((q) => ({ name: q[1], l: rec.get(q[0]).map(U.temp) }));
    if (ser.length) items.push(chart(p, face, { key: 'chart', title: rec.title, high: 392, series: ser, unit: U.tempU, least: U.tempSpan, slots: rec.slots, foot: rec.foot, run: ex(face, 'airChart') }));
    if (m.has('intake') && gap(v.intake)) items.push(line(p, { key: 'g1', name: 'After the filter, against outside', big: gap(v.intake), sub: 'Heat from the engine bay', run: last('intake', 'intake', 'Air after the filter') }, W));
    if (m.has('charge') && gap(v.charge)) items.push(line(p, { key: 'g2', name: 'Before the throttle, against outside', big: gap(v.charge), sub: 'Heat the intercooler still holds', run: last('charge', 'charge', 'Before the throttle') }, W));
    if (m.has('kPa')) items.push(line(p, { key: 'kPa', name: 'Outside pressure', big: text(baro(U, v.kPa)), sub: 'From the engine unit', run: minute(face, m, 'kPa', 'ambient', 'Outside pressure', U.baro, { unit: U.baroU, d: U.baroD, least: U.baroSpan, live: () => [] }) }, W));
    face.list(p, 'air', items, { x: X2, w: W });
}
const alt = (U, m) => (U.imp ? Math.round(m * 3.28084) + ' ft' : Math.round(m) + ' ' + tr('m'));

module.exports = { Runs: runs, Dyno: dyno, Shifts: shifts, Correction: correction, Log: require('./facelog')({ oneRun, runLine, when, When, time, speed1 }) };
