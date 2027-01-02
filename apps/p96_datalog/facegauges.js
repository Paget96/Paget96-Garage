// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** Datalog in the Salon look: Now, and the gauges behind it (Boost, Temps, Before and after, Tyres, Warm-up). See face.js. */
const Q = require('./facekit');
const { S, UI, Steady, P, M, INFO, X, tr, isNum, W, LEFT, say, cap, line, sentence, temp, press, baro, speed, text, pct, thousands, ex, waiting, big, tint, alarm, chart, recorded, minute } = Q;

/* ---------- Now ---------- */
/** The driver's own warning as one of the smaller values; a tap mutes it, as on its card in the other look. */
function warning(p, m, U, w) {
    const q = w.temp ? temp(U, w.v) : w.press ? press(U, w.v) : { value: isNum(w.v) ? w.v.toFixed(1) : '--', unit: '' };
    return Object.assign({ key: 'w|' + w.key, text: w.label, c: w.muted ? p.c.mute : p.c.warn, run: w.muted ? null : () => m.muteWarning(w.key) }, q);
}
const limitText = (U, w) => text(w.temp ? temp(U, w.limit) : w.press ? press(U, w.limit) : { value: String(w.limit), unit: '' }).trim();
/** The values this car reports, the ones that say most first: what is over a limit of the driver's own, a run, then the oils. */
function others(p, f, face, U) {
    const m = f.v, v = m.v, go = (page) => (P.tabsFor(m).indexOf(page) >= 0 ? () => f.act.tab(page) : null), old = !m.isDemo() && m.oldKeys ? m.oldKeys : {}, out = [], log = m.log(), cool = m.coolDown ? m.coolDown() : null;
    (m.warnings ? m.warnings() : []).slice(0, 2).forEach((w) => out.push(warning(p, m, U, w)));
    if (cool && !cool.done) out.push({ key: 'cool', value: String(Math.round(cool.left)), unit: 's', text: 'Turbo cool-down', c: p.c.warn, run: ex(face, 'coolDown') });
    if (log.state === 'run') out.push({ key: 'run', value: X.secs(log.elapsed(m.lastT || Steady.now())), unit: 's', text: 'Running', run: go('Runs') });
    const heat = (k, name) => { if (m.has(k)) { const z = M.zone(k, v[k]); out.push(Object.assign({ key: k, text: name, c: old[k] ? p.c.faint : z === 'bad' ? p.c.bad : null, run: go('Temps') }, temp(U, v[k]))); } };
    heat('oil', 'Engine oil'); heat('gearbox', 'Gearbox'); heat('charge', 'Charge air'); heat('coolant', 'Coolant'); heat('intake', 'Intake air');
    if (m.has('tyres')) { const low = lowest(v.tyres); out.push(Object.assign({ key: 'tyres', text: 'Lowest tyre', run: go('Tyres') }, press(U, low && v.tyres.p[low]))); }
    heat('outside', 'Outside air');
    if (m.has('kPa')) out.push(Object.assign({ key: 'kPa', text: 'Outside pressure', run: go('Correction') }, baro(U, v.kPa)));
    return out;
}
/** Every value of the page as the driver finds it behind the big one. */
function everything(m, U) {
    const v = m.v, log = m.log(), last = log.last, rows = [], put = (k, name, q, more) => { if (m.has(k)) rows.push([name, text(q) + (more ? ', ' + more : '')]); };
    const over = (a, b, t) => (isNum(a) && isNum(b) ? say(t, X.signed(U.dtemp(a - b), 0) + ' ' + U.tempU) : ''), word = (k) => tr(M.zoneWords(k, v[k])), low = m.has('tyres') ? lowest(v.tyres) : null;
    if (m.has('boost')) rows.push(['Target', text(press(U, m.boostTarget()))]);
    put('oil', 'Engine oil', temp(U, v.oil), word('oil')); put('gearbox', 'Gearbox', temp(U, v.gearbox), word('gearbox')); put('coolant', 'Coolant', temp(U, v.coolant), word('coolant'));
    put('intake', 'Intake air', temp(U, v.intake), over(v.intake, v.outside, '{0} against outside')); put('charge', 'Charge air', temp(U, v.charge), over(v.charge, v.intake, '{0} over intake')); put('outside', 'Outside air', temp(U, v.outside));
    put('kPa', 'Outside pressure', baro(U, v.kPa), tr(X.trend(m.h1.kPa, 0.05)));
    if (low) rows.push(['Lowest tyre', low + ' ' + text(press(U, v.tyres.p[low]))]);
    if (last && isNum(last.result[M.finalKey(last.length)])) rows.push(['Last run', X.secs(last.result[M.finalKey(last.length)]) + ' s']);
    return rows;
}
const lowest = (ty) => { const q = (ty || {}).p || {}, ks = M.WHEELS.filter((k) => isNum(q[k])); return ks.length ? ks.reduce((a, k) => (q[k] < q[a] ? k : a), ks[0]) : null; };
/** What the car and the run log wait for, in a sentence. */
function runSays(m) {
    const st = m.log().state;
    return st === 'run' ? tr('A run is being measured.') : st === 'ready' ? tr('Ready for a run: go when you want.') : '';
}
function now(p, f, face) {
    const m = f.v, v = m.v, U = P.units(m), boost = m.has('boost'), target = m.boostTarget(), best = m.log().last ? m.log().last.boostPeak : null, over = boost && isNum(v.boost) && isNum(target) && v.boost > target + 0.1, loud = (m.warnings ? m.warnings() : []).filter((w) => !w.muted)[0], cool = m.coolDown ? m.coolDown() : null, l = others(p, f, face, U);
    face.room(p, 't');
    face.thing(p, 'datalog', 1262, 556, 430);
    Q.top(p, f, face);
    const q = boost ? { value: press(U, v.boost).value } : m.has('speed') ? { value: speed(U, v.speed).value } : { value: '--' };
    const first = boost ? (isNum(best) ? say('{0} of boost, best {1}.', U.pressU, press(U, best).value) : say('{0} of boost, target {1}.', U.pressU, press(U, target).value)) : m.has('speed') ? say('{0} now.', U.speedU) : '';
    const more = loud ? say(loud.below ? '{0} is under your {1}. Tap it to mute.' : '{0} is over your {1}. Tap it to mute.', loud.label, limitText(U, loud)) : cool ? tr(cool.done ? 'The turbo is cool: fine to switch off.' : 'Keep idling, then switch off.') : runSays(m);
    face.one(p, { big: q.value === '--' ? waiting(p) : { text: q.value, size: 290, c: over ? p.c.warn : p.c.ink }, says: [q.value === '--' ? '' : first, more].filter(Boolean).join(' '), values: l.slice(0, 3),
        about: () => face.explain(INFO[boost ? 'boost' : 'run'], () => everything(m, U)) });
    if (boost && P.tabsFor(m).indexOf('Boost') >= 0) p.press(1080, 130, 760, p.h - 180, 'dial', () => f.act.tab('Boost'), 300), p.ring('dial', 1080, 130, 760, p.h - 180, 300);
}

/* ---------- Boost ---------- */
function boost(p, f, face) {
    const m = f.v, v = m.v, U = P.units(m), last = m.log().last, target = m.boostTarget(), peak = last ? last.boostPeak : null, reach = last ? M.timeToTarget(last.trace, target, 2) : null, wg = m.has('wastegate'), two = m.has('boost2'), rec = recorded(m, 'Pressure over the last run', 'Pressure, last minute');
    face.room(p, 'g');
    Q.top(p, f, face);
    const bank = isNum(v.banksApart) ? say(v.banksApart < 0 ? 'Bank 2 is {0} lower.' : 'Bank 2 is {0} higher.', text(press(U, Math.abs(v.banksApart)))) : two ? say('Bank 2: {0}.', text(press(U, v.boost2))) : m.car().turbos === 2 ? tr('Two turbos, one manifold.') : '';
    face.one(p, { big: isNum(v.boost) ? { text: press(U, v.boost).value, size: 290 } : waiting(p), w: LEFT, says: [isNum(v.boost) ? say(two ? '{0} of boost at bank 1, target {1}.' : '{0} of boost, target {1}.', U.pressU, press(U, target).value) : '', bank].filter(Boolean).join(' '),
        values: [Object.assign({ key: 'manifold', text: 'Manifold, absolute', run: minute(face, m, 'manifold', 'manifold', 'Manifold, absolute', U.press, { unit: U.pressU, d: U.pressD, least: U.pressSpan }) }, press(U, v.manifold)), Object.assign({ key: 'ambient', text: 'Outside, absolute', run: minute(face, m, 'ambient', 'ambient', 'Outside, absolute', U.press, { unit: U.pressU, d: U.pressD, least: U.pressSpan }) }, press(U, v.ambient))],
        about: minute(face, m, 'boost', 'boost', 'Boost', U.press, { unit: U.pressU, d: U.pressD, least: U.pressSpan, live: () => [['Target', text(press(U, target))]] }) });
    const ser = (k, name, o) => Object.assign({ name: name, l: rec.get(k).map(U.press) }, o), series = [ser('boost', two ? 'Boost, bank 1' : 'Boost')];
    if (two && (!rec.run || X.column(rec.run, 'boost2').some(isNum))) series.push(ser('boost2', 'Boost, bank 2')); else series.push(ser('manifold', 'Manifold'));
    series.push(ser('ambient', 'Outside'));
    const hasWg = wg && (!rec.run || X.column(rec.run, 'wastegate').some(isNum));
    if (hasWg) series.push({ name: 'Wastegate, 0 to 100 %', l: rec.get('wastegate'), pct: true, c: p.c.faint });
    const items = [chart(p, face, { key: 'chart', title: rec.title, high: 388, series: series, unit: U.pressU, d: U.pressD, least: U.pressSpan, slots: rec.slots, foot: rec.foot, run: ex(face, hasWg ? 'pressureWgChart' : 'pressureChart') })];
    items.push(line(p, { key: 'peak', name: 'Peak on the last run', big: isNum(peak) ? text(press(U, peak)) : '--', sub: !last ? 'No run yet' : isNum(reach) ? say('Reached the target in {0} s', reach.toFixed(1)) : 'Did not reach the target', c: last && !isNum(reach) ? p.c.warn : null, run: ex(face, 'targetPeak') }, W));
    if (wg) {
        const sm = X.wastegateSamples(m), story = M.wastegateStory(sm.pairs, sm.target);
        if (story.idle === null && sm.from === 'last run') story.idle = M.wastegateStory(m.h1.boost.map((b, i) => [b, m.h1.wastegate[i]])).idle;
        const st = M.wastegateWords(story, (b) => text(press(U, b)));
        const sub = [sentence(M.wastegateState(v.wastegate)), m.has('wastegate2') ? say('Bank 2: {0}.', pct(v.wastegate2)) : isNum(v.wgDuty) ? say('Actuator {0}.', pct(v.wgDuty)) : '', sentence(st.text)].filter(Boolean).join(' ');
        items.push(line(p, { key: 'wg', name: 'Wastegate', sub: sub, big: pct(v.wastegate), c: alarm(p, st.level), run: ex(face, 'wastegate', () => [['From', tr(sm.from)]]) }, W));
    }
    face.list(p, 'boost', items, { x: 920, w: W });
}

/* ---------- Temps ---------- */
const TEMPS = [['oil', 'Engine oil', 'oil'], ['coolant', 'Coolant', 'coolant'], ['gearbox', 'Gearbox oil', 'gearbox'], ['intake', 'Intake air', 'intake'], ['charge', 'Charge air', 'charge'], ['egt', 'Exhaust gas', 'temps']];
function temps(p, f, face) {
    const m = f.v, v = m.v, U = P.units(m), guess = !m.has('gearbox') && isNum(v.gearboxGuess), rows = TEMPS.filter((r) => m.has(r[0]) || (guess && r[0] === 'gearbox')), at = (k) => (guess && k === 'gearbox' ? v.gearboxGuess : v[k]), h = m.h10;
    if (m.ui.tempsView === 'ba' && m.drives) { beforeAfter(p, f, face); return; }
    face.room(p, 'g');
    Q.top(p, f, face);
    // the one that is too hot leads, else the engine oil
    const hot = rows.filter((r) => !(guess && r[0] === 'gearbox') && M.zone(r[0], v[r[0]]) === 'bad')[0], lead = hot || rows[0], z = lead && M.zone(lead[0], at(lead[0])), c = lead ? at(lead[0]) : null;
    const col = (r) => (guess && r[0] === 'gearbox' ? null : M.zone(r[0], at(r[0])) === 'bad' ? p.c.bad : null), rest = rows.filter((r) => r !== lead), see = (r) => (h[r[0]] ? () => face.recent(INFO[r[2]], () => [['Now', tr(M.zoneWords(r[0], at(r[0])))]], { name: r[1], list: h[r[0]].map(U.temp), unit: U.tempU, from: '10 min ago', full: 120, least: U.tempSpan }) : ex(face, r[2]));
    face.one(p, { big: isNum(c) ? { text: temp(U, c).value, unit: U.tempU, size: 280, c: z === 'bad' ? p.c.bad : p.c.ink } : waiting(p), w: LEFT, says: lead ? say('{0}: {1}.', lead[1], M.zoneWords(lead[0], c)) : '', about: lead ? see(lead) : null,
        values: rest.slice(0, 3).map((r) => Object.assign({ key: r[0], text: guess && r[0] === 'gearbox' ? 'Gearbox, not confirmed' : r[1], c: col(r), run: see(r) }, temp(U, at(r[0])))) });
    const items = [], lines = [['oil', 'Engine oil'], ['gearbox', 'Gearbox oil'], ['charge', 'Charge air'], ['coolant', 'Coolant']].filter((q) => m.has(q[0])).slice(0, 3);
    items.push(chart(p, face, { key: 'chart', title: 'Last 10 minutes', high: 392, series: lines.map((q) => ({ name: q[1], l: h[q[0]].map(U.temp) })), unit: U.tempU, least: U.tempSpan, slots: 120, foot: [[0, '10 min ago'], [1, 'now']], run: ex(face, 'tempsChart') }));
    rest.slice(3).forEach((r) => items.push(line(p, { key: r[0], name: r[1], sub: cap(M.zoneWords(r[0], at(r[0]))), big: text(temp(U, at(r[0]))), c: col(r), run: see(r) }, W)));
    const cool = m.has('coolant') ? cooling(m, U) : null;
    if (cool) items.push(line(p, { key: 'cooling', name: 'Cooling', sub: cool, raw: false, run: ex(face, 'coolant') }, W));
    if (m.drives) items.push(face.row(p, { key: 'ba', text: 'Before and after', sub: 'What a new part, a map or new oil changed', end: { icon: 'right' }, run: () => { m.ui.tempsView = 'ba'; } }, W));
    face.list(p, 'temps', items, { x: 920, w: W });
}
/** What the cooling does: target, thermostat and fan, as far as the car says it. */
function cooling(m, U) {
    const val = (k) => (m.has(k) && isNum(m.v[k]) ? m.v[k] : null), tg = val('coolantTarget'), th = val('thermostat'), fan = val('fan'), rpm = val('fanRpm'), out = [];
    if (tg !== null) out.push(say('Target {0}.', text(temp(U, tg))));
    if (th !== null) out.push(say('Thermostat {0} open.', pct(th)));
    if (fan !== null) out.push(rpm !== null && rpm > 0 ? say('Fan {0}, {1} rpm.', pct(fan), thousands(rpm)) : say('Fan {0}.', pct(fan)));
    else if (rpm !== null) out.push(say('Fan {0} rpm.', thousands(rpm)));
    return out.length ? out.join(' ') : null;
}
/** The drives before a marked change against those after (beforeafter.js). */
function beforeAfter(p, f, face) {
    const m = f.v, U = P.units(m), d = m.drives(), c = d.compare(), at = m.lastT || Steady.now(), armed = d.armed(at), now = m.date(), foot = p.h - 104, changed = (c.rows || []).filter((r) => r.changed && !r.traffic).length;
    face.room(p, 'g');
    Q.top(p, f, face);
    const about = ex(face, 'beforeAfter');
    face.one(p, { big: c.rows ? { text: String(changed), unit: say('of {0}', c.rows.filter((r) => !r.traffic).length), size: 270 } : { text: c.mark === null ? 'No mark yet' : 'Too early', size: 150, lines: 2, c: p.c.mute }, w: LEFT, about: about,
        says: c.rows ? say('Values changed since {0}: {1} drives before, {2} after.', X.dayName(c.mark, now), c.before, c.after) : c.mark === null ? 'Fit a part, a map or new oil, then mark the change before you drive off.' : say('Marked {0}, {1}: {2} drives before, {3} after.', X.dayName(c.mark, now), X.clock(c.mark), c.before, c.after) });
    const items = [], t = (v) => text(temp(U, v)), b = (v) => text(press(U, v));
    if (!c.rows) { if (c.reason) items.push(face.words(p, 'why', sentence(c.reason), W, { size: 34, w: 800 })); items.push(face.words(p, 'how', 'Drives of 3 minutes or more count. The drives before the mark set what is normal for your car.', W)); } else c.rows.forEach((r) => {
        const hot = r.key !== 'boost', fmt = hot ? t : b, spread = hot ? Math.max(1, Math.round(U.dtemp(r.spread || 0))) + ' ' + U.tempU : b(r.spread);
        items.push(line(p, { key: 'ba|' + r.key, name: r.label, big: r.traffic ? null : fmt(r.after), c: r.changed ? p.c.warn : null,
            sub: r.traffic ? say(r.changed ? 'Changed. It depends on traffic, so it is not compared.' : 'The same. It depends on traffic, so it is not compared.') : say(r.changed ? 'Changed: it was {0}, and {1} up or down is normal.' : 'Within what is normal: it was {0}, and {1} up or down is normal.', fmt(r.before), spread), run: about }, W));
    });
    face.list(p, 'ba', items, { x: 920, w: W, bottom: foot - 16 });
    p.pills(920, foot, [{ key: 'mark', text: armed ? 'Tap again to mark' : 'Mark a change', icon: armed ? 'check' : null, run: () => d.press(m.lastT || Steady.now()) }]);
}

/* ---------- Tyres ---------- */
const WHEEL = { FL: 'Front left', FR: 'Front right', RL: 'Rear left', RR: 'Rear right' };
function tyres(p, f, face) {
    const m = f.v, U = P.units(m), ty = m.v.tyres || {}, q = ty.p || {}, tt = ty.t || {}, target = m.setting('tyreTarget'), cold = m.cold || {}, low = lowest(ty), hue = { [UI.C.red]: p.c.bad, [UI.C.amber]: p.c.warn }, col = (k) => hue[X.tyreColour(q[k], target)] || p.c.ink, note = M.tyreNote(q, U.pressU === 'bar' ? null : (d) => U.press(d).toFixed(1) + ' ' + U.pressU);
    face.room(p, 'g');
    Q.top(p, f, face);
    face.one(p, { big: low ? { text: press(U, q[low]).value, unit: U.pressU, size: 270, c: col(low) } : waiting(p), w: 620, says: [low && note.odd !== low ? say('The lowest, {0}.', tr(WHEEL[low]).toLowerCase()) : '', tr(note.text)].filter(Boolean).join(' '), about: ex(face, 'tyresNow'),
        values: [Object.assign({ key: 'target', text: 'Your target, hot', run: ex(face, 'tyreNote', null, () => say('The car sends {0} from its tyre sensors, about once a minute.', m.has('tyreTemp') ? 'pressure and temperature' : 'the pressure')) }, press(U, target))] });
    // the car from above, and at each wheel what its tyre has now
    p.rise(face.t0 + 80, (dy) => {
        const cx = 1310, cy = 112 + (p.h - 130) / 2 + dy, k = Math.min(1.75, (p.h - 160) / 300), cols = {};
        M.WHEELS.forEach((w) => { cols[w] = X.tyreColour(q[w], target); });
        UI.carWithTyres(p.cv, cx, cy, k, cols);
        M.WHEELS.forEach((w) => {
            const left = w[1] === 'L', x = cx + (left ? -1 : 1) * 130 * k, y = cy + (w[0] === 'F' ? -1 : 1) * 92 * k, al = { align: left ? 'right' : 'left' };
            p.text(text(press(U, q[w])), x, y + 2, 56, col(w), Object.assign({ w: 900, sp: -0.035, raw: true }, al));
            p.text(tr(WHEEL[w]) + (m.has('tyreTemp') ? ', ' + text(temp(U, tt[w])) : ''), x, y - 52, 27, p.c.mute, Object.assign({ raw: true }, al));
            if (isNum(cold[w]) && isNum(q[w])) p.text(say('Cold it was {0}', text(press(U, cold[w]))), x, y + 42, 27, p.c.mute, Object.assign({ raw: true }, al));
        });
        p.press(800, 112, 1040, p.h - 130, 'wheels', ex(face, 'coldHot', () => M.WHEELS.filter((w) => isNum(cold[w]) && isNum(q[w])).map((w) => [WHEEL[w], press(U, cold[w]).value + ' > ' + text(press(U, q[w]))])), 40);
        p.ring('wheels', 800, 112, 1040, p.h - 130, 40);
    });
}

/* ---------- Warm-up ---------- */
function warmup(p, f, face) {
    const m = f.v, U = P.units(m), st = m.warmup(), A = M.W, eta = st.eta || {}, parts = st.parts, back = X.warmJump(m, st, Steady.now()), names = { oil: 'Engine oil', gearbox: 'Gearbox', coolant: 'Coolant' }, ks = ['oil', 'gearbox', 'coolant'].filter((k) => parts[k]), foot = p.h - 104;
    const sh = st.shift || { rpm: st.redline, cold: false }, gates = ['oil', 'gearbox'].filter((k) => parts[k]), gk = gates.length ? gates : ks.filter((k) => k === 'coolant'), cold = gk.filter((k) => !parts[k].warm), left = cold.map((k) => eta[k]);
    face.room(p, 'g');
    Q.top(p, f, face);
    face.one(p, { big: { text: X.rpmText(st.rpm), size: 250, c: st.cold ? p.c.warn : p.c.ink }, w: LEFT, about: ex(face, 'warmLimit'),
        says: st.known === false ? 'rpm is the limit until the car says a temperature.' : st.by ? say('rpm is safe now, held by {0}.', X.HOLDS[st.by]) : st.cold ? 'rpm is safe now.' : 'rpm, the whole range: everything is warm.',
        values: ks.map((k) => Object.assign({ key: k, text: names[k], run: ex(face, 'warmPart', () => [['Warm', pct(parts[k].f * 100)], ['Warm at', text(temp(U, A.WARM[k]))]]) }, temp(U, parts[k].c))) });
    const items = [], full = !st.cold ? 'Now' : !cold.length || left.some((e) => !isNum(e)) ? null : say('{0} min', Math.max.apply(null, left));
    items.push(line(p, { key: 'full', name: 'Full revs', big: full, c: st.cold ? null : p.c.ok, run: ex(face, 'warmEta'),
        sub: !st.cold ? say('Warm: the redline, {0} rpm.', X.rpmText(st.redline)) : !gk.length ? 'No engine temperature read yet: the cold limit holds until one is.'
            : [full ? '' : tr('Not known yet.'), say('{0} rpm once warm.', X.rpmText(st.redline)), full ? tr('A guess from the last two minutes of warming.') : ''].filter(Boolean).join(' ') }, W));
    if (isNum(st.cool) && st.cool > 0) items.push(line(p, { key: 'cool', name: 'Before you switch off', big: st.cool + ' s', c: p.c.warn, sub: 'Let it idle, or drive gently that long, so the turbo cools. Our numbers, not BMW figures.', run: ex(face, 'warmCool') }, W));
    items.push(line(p, { key: 'shift', name: 'Shift at', big: X.rpmText(sh.rpm) + ' rpm', sub: sh.cold ? 'Lower while it is cold; the HUD shows the same' : 'The HUD shows the same', run: ex(face, 'warmLimit') }, W));
    ks.forEach((k) => {
        const q = parts[k], e = eta[k], role = st.by === k ? 'Holds the rev limit now.' : k === 'coolant' ? 'Warms first; the revs follow the oils.' : q.warm ? '' : 'The revs follow it too.';
        items.push(line(p, { key: 'part|' + k, name: X.WARM_NAME[k], big: pct(q.f * 100), c: st.by === k ? p.c.warn : null, sub: [role ? tr(role) : '', isNum(e) && e > 0 ? say('Warm in about {0} min.', e) : q.warm ? tr('Warm.') : tr('Not warming yet.'), q.warm ? '' : say('Warm at {0}.', text(temp(U, A.WARM[k])))].filter(Boolean).join(' '), run: ex(face, 'warmPart') }, W));
    });
    items.push(face.heading(p, 'While it warms'));
    A.ADVICE.forEach((t, i) => items.push(face.words(p, 'advice' + i, t, W - 20)));
    face.list(p, 'warm', items, { x: 920, w: W, bottom: back !== null ? foot - 16 : undefined });
    if (back !== null) p.pills(920, foot, [{ key: 'stay', text: say('Back to Now in {0} s, tap to stay', back), run: () => { m.ui.warmJump = { stay: true, seen: Steady.now() }; } }]);
}

module.exports = { Now: now, Boost: boost, Temps: temps, Tyres: tyres, 'Warm-up': warmup };
