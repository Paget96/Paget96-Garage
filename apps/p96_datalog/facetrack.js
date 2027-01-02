// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** Datalog in the Salon look: the laps and their times, the drift scene and a slide played again, the steering, the clips. See face.js. */
const Q = require('./facekit');
const { S, UI, Steady, P, M, INFO, X, tr, isNum, heavy, W, LEFT, say, cap, line, press, speed, text, thousands, ex, waiting, chart, views, table } = Q;
const { LP, DH, Clip } = X, SD = require('./slide');
const X2 = 920, RAD = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const alpha = (c, a) => [c[0], c[1], c[2], a];
/** The colours of the road while the track is learned (lapspage.js drawRoad). */
const trackInk = (p, face) => ({ under: p.c.line, line: face.colour, text: p.c.mute, plate: S.plate(p.c), dot: (q) => dot(p, q, face.colour) });
function dot(p, q, c) { p.cv.circle(q[0], q[1], 26, alpha(c, 60)); p.cv.circle(q[0], q[1], 15, [255, 255, 255]); p.cv.circle(q[0], q[1], 11, c); }
/** The learned track: parts [[from, to, colour]] over it, and a short line across where a lap starts. */
function track(p, tk, to, parts) {
    const run = (u, v, w, col) => { const l = LP.piece(tk, to, u, v); if (l.length > 1) UI.curve(p.cv, l, w, col); };
    run(0, 1, 26, p.c.line);
    parts.forEach((q) => run(q[0], q[1], 12, q[2]));
    const s = to(tk.pts[0]), e = to(tk.pts[2]), dx = e[0] - s[0], dy = e[1] - s[1], k = 24 / Math.max(0.001, Math.sqrt(dx * dx + dy * dy));
    p.cv.line(s[0] - dy * k, s[1] + dx * k, s[0] + dy * k, s[1] - dx * k, 7, p.c.ink);
}

/* ---------- Laps ---------- */
function laps(p, f, face) {
    const m = f.v, U = P.units(m), l = m.laps(), v = l.view(m.lapNow()), c = p.c, B = l.best, last = l.laps[l.laps.length - 1], d = v.running && isNum(v.delta) ? v.delta : null, level = d !== null && Math.abs(d) < 0.005, foot = p.h - 104, box = [X2 + 30, 130, W - 60, p.h - 270], best = ex(face, 'lapBest');
    face.room(p, 'g');
    Q.top(p, f, face);
    const t = (k, name, s, tone, run) => ({ key: k, text: name, value: LP.lapTime(s, 2), unit: '', c: tone, run: run }), vals = [];
    if (d !== null) vals.push({ key: 'gap', text: level ? 'Level with your best' : d < 0 ? 'Ahead of your best' : 'Behind your best', value: Math.abs(d).toFixed(2), unit: 's', c: level ? null : d < 0 ? c.ok : c.warn, run: ex(face, 'lapNow') });
    if (B) vals.push(t('best', say('Best, lap {0}', B.n), B.time, null, best));
    if (last && B && last.n !== B.n) vals.push(t('last', 'Last lap', last.time, null, best));
    const could = l.couldBe();
    if (could && vals.length < 3) vals.push(t('could', 'Could be', could, null, ex(face, 'lapCould')));
    const big = v.running ? { text: LP.lapTime(v.time, 1, true), size: 250, raw: true } : { size: 170, lines: 2, c: c.mute, text: l.state === 'off' ? 'No session' : l.state === 'learn' ? 'Learning' : !v.fresh ? 'No position' : v.far ? 'Away from the track' : 'At the line' };
    const run = l.path && l.path.length > 1 ? l.run - (l.path[0].run || 0) : 0;
    const says = l.state === 'off' ? 'Start a session, then drive one lap: Datalog learns the track from it and times every lap after that.'
        : l.state === 'learn' ? (l.path.length > 2 ? say('{0} so far. Drive one whole lap, the track is learned from it.', LP.length(U, run)) : tr(v.fresh ? 'Drive on. The track shows here as you drive it.' : 'Waiting for the car\'s position.'))
            : v.running ? (d === null ? say('Lap {0}. No best lap to compare with yet.', v.n) : say('Lap {0}. Your best lap runs along as the grey dot.', v.n)) : tr(!v.fresh ? 'The car sends no position now.' : v.far ? 'The next lap starts when you cross the line again.' : 'The lap starts when you cross the line.');
    face.one(p, { w: LEFT, big: big, says: says, values: vals.slice(0, 3), about: ex(face, 'lapNow', () => (could ? [['Could be', LP.lapTime(could, 2)]] : [])) });
    if (l.state === 'off') { face.thing(p, 'datalog', X2 + W / 2, p.h - 150, 330); p.pills(X2, foot, [{ key: 'start', text: 'Start a session', run: () => l.begin(false) }]); return; }
    if (l.state === 'learn') {
        if (l.path.length > 2) { p.cv.clip(X2, 108, W, p.h - 226); LP.drawRoad(p.cv, l, v.car, box[0], box[1] - 10, box[2], box[3] + 20, trackInk(p, face)); p.cv.noclip(); }
        p.pills(X2, foot, [{ key: 'line', text: 'Start line here', off: !v.fresh || !l.back, run: () => l.lineHere() }, { key: 'stop', text: 'Stop', quiet: true, run: () => l.stop() }]);
        return;
    }
    const to = LP.fit(l.track.pts, box[0], box[1], box[2], box[3]);
    track(p, l.track, to, v.parts.map((q) => [q[0], q[1], q[2] === null ? c.ink : q[2] <= 0 ? c.ok : c.warn]));
    if (v.ghost !== null) { const g = LP.place(l.track, to, v.ghost); p.cv.circle(g[0], g[1], 13, c.mute); }
    if (v.running) dot(p, LP.place(l.track, to, v.s / l.track.len), face.colour); else if (v.car && !v.lost) dot(p, to(v.car), face.colour);
    p.press(X2, 108, W, p.h - 226, 'track', ex(face, 'lapTrack'), 40); p.ring('track', X2, 108, W, p.h - 226, 40);
    const end = p.pills(X2, foot, [{ key: 'new', text: 'New session', quiet: true, run: () => { m.ui.lapnew = true; } }]);
    p.text(say('{0}, learned on your first lap', LP.length(U, l.track.len)), 1848, foot + 50, 28, c.mute, { align: 'right', most: 1828 - end });
}
function lapTimes(p, f, face) {
    const m = f.v, U = P.units(m), l = m.laps(), B = l.best, n = l.laps.length, c = p.c, v = m.ui.lapView === 'track' ? 'track' : 'laps', sec = l.bestSec(), could = l.couldBe(), foot = p.h - 104, same = (a, b) => Math.abs(a - b) < 1e-9;
    face.room(p, 'g');
    Q.top(p, f, face);
    face.one(p, { w: LEFT, big: B ? { text: LP.lapTime(B.time, 2), size: 230, raw: true } : { text: 'No lap yet', size: 170, lines: 2, c: c.mute }, about: ex(face, 'lapList'),
        says: !B ? (l.state === 'off' ? 'Start a session, then drive one lap: Datalog learns the track from it and times every lap after that.' : 'No whole lap yet. Your fastest one will stand here.') : [say(n === 1 ? 'The best of {0} lap.' : 'The best of {0} laps.', n), could ? say('It could be {0} with your best sectors.', LP.lapTime(could, 2)) : ''].filter(Boolean).join(' '),
        values: B && sec && sec.length ? sec.map((s, i) => ({ key: 's' + i, text: say('Best sector {0}', i + 1), value: isNum(s) ? s.toFixed(1) : '--', unit: 's', run: ex(face, 'lapCould') })).filter((q) => q.value !== '--') : [] });
    p.pills(X2, foot, [l.state === 'off' ? { key: 'start', text: 'Start a session', run: () => l.begin(false) } : { key: 'new', text: 'New session', run: () => { m.ui.lapnew = true; } }]);
    if (!B) { face.thing(p, 'datalog', X2 + W / 2, p.h - 150, 330); return; }
    views(p, 'lap', v, [['laps', 'Every lap'], ['track', 'Speed round the track']], (k) => { m.ui.lapView = k; });
    if (v === 'laps') {
        // the newest first; the best keeps its colour wherever it is
        face.list(p, 'laps', l.laps.slice().reverse().map((q) => line(p, { key: 'lap|' + q.n, name: q.n === B.n ? say('Lap {0}, the best', q.n) : say('Lap {0}', q.n), raw: true, big: LP.lapTime(q.time, 2), c: q.n === B.n ? c.ok : null, run: ex(face, 'lapList', () => q.sec.map((s, j) => [say('Sector {0}', j + 1), s.toFixed(1) + ' s' + (same(s, sec[j]) ? ', ' + tr('your best') : '')])),
            sub: [q.n === B.n ? '' : say('{0} s behind the best', LP.behind(q.time, B.time).replace('+', '')), say('sectors {0}', q.sec.map((s) => s.toFixed(1)).join(' / '))].filter(Boolean).join(', ') }, W)), { x: X2, w: W, top: 212, bottom: foot - 16 });
        return;
    }
    const lo = Math.min.apply(null, B.v), hi = Math.max.apply(null, B.v), parts = [], K = 60, mix = (a, b, k) => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * k));
    for (let i = 0; i < K; i++) parts.push([i / K, Math.min(1, (i + 1.15) / K), mix(c.bad, c.ok, hi > lo ? (B.v[Math.round((i + 0.5) * LP.N / K)] - lo) / (hi - lo) : 0.5)]);
    track(p, l.track, LP.fit(l.track.pts, X2 + 30, 236, W - 60, foot - 290), parts);
    p.press(X2, 206, W, foot - 230, 'speedmap', ex(face, 'lapSpeed'), 40); p.ring('speedmap', X2, 206, W, foot - 230, 40);
    const t2 = say('{0} at the fastest', text(speed(U, hi))), t1 = say('{0} at the slowest', text(speed(U, lo))), o = { w: 800, align: 'right' };
    p.text(t1, 1848, foot + 32, 28, c.bad, o); p.text(t2, 1848, foot + 68, 28, c.ok, o);
}

/* ---------- Drift ---------- */
const side = (left) => (left ? 'to the left' : 'to the right'), deg = (n) => Math.abs(n).toFixed(0) + '°', hue = (p, a) => (a >= 55 ? p.c.bad : a >= 30 ? p.c.warn : p.c.ink);
/** The car on its way, with its marks, its smoke and the angle on the ground round it (driftscene.js), in the page's right half. */
function scene(p, face, sc, y, h, o) {
    face.art(p, (cv, x, yy, w, hh) => sc.draw(cv, x + w / 2, yy + hh * (o && o.up || 0.5), Object.assign({ soft: true, left: x, right: x + w, top: yy - 4, bottom: yy + hh, paint: UI.look.theme === 'light' ? Q.lib('./garage_car3d', '../../lib/car3d').paint().concat(['day']) : Q.lib('./garage_car3d', '../../lib/car3d').paint(), colour: DH.colour }, o)), X2 - 130, y, W + 222, h, 0, 1.12);
}
function stars(p, x, y, r, n) {
    for (let k = 0; k < 5; k++) { const pts = []; for (let i = 0; i < 10; i++) { const a = i * 36 * RAD, q = i % 2 ? r * 0.44 : r; pts.push([x + k * r * 2.6 + Math.sin(a) * q, y - Math.cos(a) * q]); } p.cv.fill(pts, k < n ? [242, 165, 26] : p.c.line); }
}
function drift(p, f, face) {
    const m = f.v;
    face.room(p, 'g');
    Q.top(p, f, face);
    if (m.ui.drift === 'list') slides(p, f, face); else if (isNum(m.ui.drift)) again(p, f, face); else live(p, f, face);
}
function live(p, f, face) {
    const m = f.v, v = m.v, U = P.units(m), c = p.c, s = m.slide(), now = Steady.now(), L = DH.live, sc = L.scene, n = s.now, foot = p.h - 104, no = DH.lacks(v), on = s.live;
    DH.events(s, now);
    sc.step(now, DH.dataOf(m));
    const d = n ? { angle: n.angle, front: n.front, rear: n.rear, counter: n.counter, turn: n.turn, g: n.g, steady: n.steady, kmh: v.speed } : DH.plain(v, sc.trail) || {}, known = isNum(d.angle), a = known ? Math.abs(d.angle) : 0;
    const e = !on && L.end && now - L.end.t < DH.END_MS ? L.end.e : null;
    const what = no ? say('The car does not send its {0} now. Without it there is no angle.', tr(no)) : !s.ready ? 'Drive a few normal corners first: Datalog learns which way this car counts its sensors.'
        : known && a >= 3 ? [say(d.angle > 0 ? 'The nose points to the left. The rear tyres slip {0}, the front ones {1}.' : 'The nose points to the right. The rear tyres slip {0}, the front ones {1}.', deg(d.rear), deg(d.front)), d.steady > 0.5 ? tr('Held steady.') : ''].filter(Boolean).join(' ')
            : say('Straight. A slide counts from {0} at {1}. Only on a closed course, never on the road.', SD.ON_DEG + '°', text(speed(U, SD.MIN_KMH)));
    const live1 = () => [['Front tyres slip', isNum(d.front) ? deg(d.front) : '--'], ['Rear tyres slip', isNum(d.rear) ? deg(d.rear) : '--'], ['Turn', isNum(d.turn) ? Math.abs(d.turn).toFixed(0) + ' °/s' : '--'], ['Side g', isNum(d.g) ? Math.abs(d.g).toFixed(2) + ' g' : '--'], ['Held steady', isNum(d.steady) ? Math.round(d.steady * 100) + ' %' : '--']];
    face.one(p, { w: 620, vw: 660, big: known ? { text: deg(a), size: 290, c: a >= SD.ON_DEG ? hue(p, a) : c.ink, raw: true } : waiting(p, no ? 'No signal' : 'Not known yet', 130), says: what, about: ex(face, 'slip', live1),
        values: [Object.assign({ key: 'speed', text: 'Speed', run: ex(face, 'slipTyres', live1) }, speed(U, d.kmh)), known ? { key: 'counter', text: 'Counter steer', value: deg(d.counter), unit: '', run: ex(face, 'slip', live1) } : { key: 'road', text: 'Steering', value: isNum(d.road) ? deg(d.road) : '--', unit: '' }, { key: 'turn', text: 'Turn', value: isNum(d.turn) ? Math.abs(d.turn).toFixed(0) : '--', unit: '°/s', run: ex(face, 'slip', live1) }] });
    scene(p, face, sc, 84, foot - 84, { up: 0.54 });
    // what the slide is worth while it lasts, and for a few seconds what it was
    if (on) {
        L.shown += (on.points - L.shown) * 0.22;
        p.text(thousands(L.shown), X2 + W - 130, 190, 76, c.ink, { w: 900, sp: -0.04, align: 'right', raw: true });
        p.text('x' + on.mult, X2 + W, 190, 64, on.mult >= 4 ? c.bad : on.mult >= 2 ? c.warn : c.ink, { w: 900, sp: -0.03, align: 'right', raw: true });
        p.text('points', X2 + W - 130, 226, 28, c.mute, { align: 'right' });
        L.toasts.filter((q) => now - q.t < 2200).slice(0, 2).forEach((q, i) => p.text(tr(q.text) + '  +' + thousands(q.points), X2 + W, 268 + i * 40, 30, c.warn, { w: 800, align: 'right', raw: true }));
    } else if (e) {
        const q = e.slide, spin = e.kind === 'spin', g = SD.gradeOf(e.points);
        p.lie(X2, 112, W, 124, 34); p.cv.roundRect(X2, 112, W, 124, 34, c.solid);
        if (p.covered) p.covered(X2, 112, W, 124);
        p.text(spin ? 'Spin' : q.record ? say('New best: {0}', tr(g.name).toLowerCase()) : g.name, X2 + 32, 164, 38, spin ? c.bad : q.record ? c.ok : c.ink, heavy);
        p.text(spin ? 'No points for this one.' : slideWords(U, q), X2 + 32, 208, 27, c.mute, { most: W - 300 });
        if (!spin) { stars(p, X2 + W - 330, 150, 15, g.stars); p.text(thousands(e.points), X2 + W - 32, 200, 60, c.ink, { w: 900, sp: -0.04, align: 'right', raw: true }); }
    }
    const end = p.pills(X2, foot, [{ key: 'slides', text: s.best ? say('Slides, best {0}', thousands(s.best.points)) : 'Slides', quiet: true, run: () => { m.ui.drift = 'list'; } }]);
    dsc(p, f, face, end, foot, now);
    if (sc.lively || e || on) p.m.busy = true;
}
/** DSC and DTC by the car's own buttons (stability.js): the three states once they are turned on, before that one that asks. */
function dsc(p, f, face, x, y, now) {
    const m = f.v, ds = m.ds, c = p.c;
    if (!ds) return;
    if (m.setting('dscButtons') !== true) { p.pill(1848 - p.width('DSC and DTC', 31, { w: 800, sp: -0.005 }) - 80, y, { key: 'dscask', text: 'DSC and DTC', quiet: true, run: () => { m.ui.dwarn = true; } }); return; }
    const v = ds.view(now), still = v.can.dtc && v.can.off, t = v.text || (!v.mode ? 'The car does not say how its DSC stands.' : still ? '' : 'DTC and DSC off: only while the car stands still.');
    const cells = DH.DSC.map((q) => ({ key: 'dsc|' + q[0], text: q[1], on: v.mode === q[0], run: () => { if (v.can[q[0]] || v.mode === q[0]) ds.press(q[0], Steady.now()); } })), o = { id: 'dsc', high: 80, most: 1848 - x - 10 }, w = p.choice(0, 0, cells, o, true);
    p.choice(1848 - w, y, cells, o);
    if (t) p.text(t, 1848, y - 20, 28, v.bad ? c.warn : c.mute, { align: 'right', w: 800, most: W });
}
const metres = (U, n) => (U.imp ? Math.round(n * 3.28084) + ' ft' : n + ' ' + tr('m'));
/** A slide in words: its time and length, and how often it changed sides, or why its numbers are not trusted. */
const slideWords = (U, q) => [deg(q.peak) + ' ' + tr(side(q.left)), q.secs.toFixed(1) + ' ' + tr('s'), metres(U, q.metres), q.spin ? '' : q.doubt && q.doubt.length ? tr(SD.DOUBT[q.doubt[0]]) + ', ' + tr('no best') : q.links ? say(q.links === 1 ? '{0} change of side' : '{0} changes of side', q.links) : tr('one side')].filter(Boolean).join(', ');
function slides(p, f, face) {
    const m = f.v, U = P.units(m), s = m.slide(), best = s.best, now = m.date(), c = p.c, rows = (best ? [best] : []).concat(s.list.slice().reverse().filter((q) => q !== best)), when = (at) => tr(X.dayName(at, now)) + ' ' + X.clock(at);
    face.one(p, { w: LEFT, big: best ? { text: thousands(best.points), size: 230, raw: true } : { text: 'No slide yet', size: 170, lines: 2, c: c.mute }, about: ex(face, 'slides'), says: best ? say('points, your best slide: {0}.', slideWords(U, best)) : say('A slide counts from {0} at {1}. Only on a closed course, never on the road.', SD.ON_DEG + '°', text(speed(U, SD.MIN_KMH))),
        values: best ? [{ key: 'grade', text: 'Rating', value: tr(SD.gradeOf(best.points).name), unit: '' }] : [] });
    if (!rows.length) { face.thing(p, 'datalog', X2 + W / 2, p.h - 150, 330); return; }
    face.list(p, 'slides', rows.map((q, i) => line(p, { key: 'slide|' + q.at, name: q === best ? say('{0}, the best', when(q.at)) : when(q.at), raw: true, big: q.spin ? null : thousands(q.points), c: q === best ? c.ok : null, sub: [q.spin ? tr('Spin') : tr(SD.gradeOf(q.points).name), slideWords(U, q)].join(', ') + (s.tape(q.at) ? '. ' + tr('Tap to play it again.') : ''), run: s.tape(q.at) ? () => DH.open(m, q.at) : ex(face, 'slides') }, W)), { x: X2, w: W });
}
/** A slide played again: from any side, as slow as wanted, to any moment of it. */
function again(p, f, face) {
    const m = f.v, U = P.units(m), c = p.c, s = m.slide(), at = m.ui.drift, tape = s.tape(at), q = s.list.filter((k) => k.at === at)[0] || (s.best && s.best.at === at ? s.best : null), A = DH.play;
    if (!tape || !q) { m.ui.drift = 'list'; slides(p, f, face); return; }
    if (A.at !== at) DH.open(m, at);
    const now = Steady.now(), first = tape.rows[0][0], end = tape.rows[tape.rows.length - 1][0], sc = A.scene, real = A.last ? clamp(now - A.last, 0, 100) : 0, dt = A.run ? real * A.speed : 0;
    A.last = now;
    if (dt > 0) { A.ms = Math.min(end, A.ms + dt); sc.advance(dt / 1000, DH.tapeData(SD.tapeAt(tape, A.ms))); if (A.ms >= end) { A.run = false; A.over = true; } }
    const V = DH.VIEWS[A.view], d = SD.tapeAt(tape, A.ms), a = Math.abs(d.angle), way = Math.sign(d.angle) || 1;
    if (V[1] === null) { if (A.run) A.turn += real * 0.024; } else { const g = ((V[1] - A.turn % 360 + 540) % 360) - 180; A.turn += g * (1 - Math.exp(-real / 180)); if (Math.abs(g) > 0.3) p.m.busy = true; }
    if (A.run) p.m.busy = true;
    face.one(p, { w: 620, vw: 700, big: { text: deg(a), size: 290, c: a >= SD.ON_DEG ? hue(p, a) : c.ink, raw: true }, about: ex(face, 'slip', () => [['Front tyres slip', deg(d.front)], ['Rear tyres slip', deg(d.rear)], ['Side g', Math.abs(d.g).toFixed(2) + ' g'], ['Held steady', Math.round(DH.steadyAt(tape, A.ms) * 100) + ' %']]),
        says: say('The rear tyres slip {0}, the front ones {1}. {2} points so far, x{3}.', deg(d.rear), deg(d.front), thousands(d.points), Math.max(1, Math.round(d.mult))), values: [Object.assign({ key: 'speed', text: 'Speed' }, speed(U, d.kmh)), { key: 'counter', text: 'Counter steer', value: deg(Math.max(0, -way * d.road)), unit: '' }, { key: 'g', text: 'Side g', value: Math.abs(d.g).toFixed(2), unit: 'g' }] });
    const foot = p.h - 104, ty = foot - 56;
    scene(p, face, sc, 74, ty - 46, { view: A.turn, up: 0.52 * (ty - 116) / (ty - 46) });      // (the smoke goes on behind the strip)
    // the angle over the whole slide, to the left up and to the right down; a tap goes there
    const top = Math.max(30, q.peak), N = 72, px = (ms) => X2 + W * (ms - first) / Math.max(1, end - first);
    for (let i = 0; i < N; i++) { const ms = first + (end - first) * (i + 0.5) / N, k = SD.tapeAt(tape, ms).angle, h = clamp(Math.abs(k) / top, 0, 1) * 34; p.cv.roundRect(X2 + W * i / N + 1, k > 0 ? ty - h : ty, W / N - 2, Math.max(3, h), 2, ms <= A.ms ? hue(p, Math.abs(k)) : c.line); }
    p.cv.roundRect(px(A.ms) - 2, ty - 38, 5, 76, 2.5, face.colour);
    for (let i = 0; i < 12; i++) p.press(X2 + W * i / 12, ty - 40, W / 12, 80, 'seek' + i, () => DH.seek(tape, first + (end - first) * (i + 0.5) / 12), 10), p.ring('seek' + i, X2 + W * i / 12, ty - 40, W / 12, 80, 14);
    const si = DH.SPEEDS.map((z) => z[0]).indexOf(A.speed);
    p.pills(X2, foot, [{ key: 'run', text: A.over ? 'Again' : A.run ? 'Pause' : 'Play', run: () => { if (A.over) { DH.seek(tape, first); A.run = true; } else A.run = !A.run; } }, { key: 'speedof', text: say('Speed {0}', DH.SPEEDS[si][1]), quiet: true, run: () => { A.speed = DH.SPEEDS[(si + 1) % DH.SPEEDS.length][0]; } },
        { key: 'from', text: ['From behind', 'From the side', 'From the front', 'All round'][A.view], quiet: true, run: () => { A.view = (A.view + 1) % DH.VIEWS.length; } }]);
}

/* ---------- Steering ---------- */
function steering(p, f, face) {
    const m = f.v, c = p.c, s = m.steerNow || { wheel: null, road: null, ratio: 15.5, learned: false, ready: false, turn: null, asked: null, how: null, g: null }, pk = m.steerPeak || { left: 0, right: 0, turn: 0 }, ep = !m.isDemo() && m.eps ? m.eps.view() : null, has = isNum(s.wheel);
    face.room(p, 'g');
    Q.top(p, f, face);
    const how = s.how === 'understeer' ? 'Understeer: it turns less than you steer.' : s.how === 'oversteer' ? 'Oversteer: it turns more than you steer.' : s.how ? 'The car turns as you steer.' : s.ready ? '' : 'Learning the car in a few gentle corners.';
    face.one(p, { w: 620, vw: 760, big: has ? { text: deg(Math.round(s.wheel)), size: 270, raw: true } : waiting(p), about: ex(face, 'steerWheel', () => [['Ratio', '1:' + s.ratio.toFixed(1)]].concat(ep && isNum(ep.deg) ? [['EPS pinion, not confirmed', deg(ep.deg)]] : [])), says: [has ? tr(Math.abs(s.wheel) < 2 ? 'The steering wheel is straight.' : s.wheel > 0 ? 'The steering wheel, to the left.' : 'The steering wheel, to the right.') : tr('The car sends no steering angle.'), tr(how)].filter(Boolean).join(' '),
        values: [{ key: 'road', text: 'Front wheels', value: isNum(s.road) ? Math.abs(s.road).toFixed(1) + '°' : '--', unit: '', run: ex(face, 'steerWheel') }, { key: 'turn', text: 'Turn', value: isNum(s.turn) ? Math.abs(s.turn).toFixed(1) : '--', unit: '°/s', c: s.how === 'understeer' ? c.warn : s.how === 'oversteer' ? c.bad : null, run: ex(face, 'steerTurn') }, { key: 'g', text: isNum(s.g) && Math.abs(s.g) >= 0.02 ? (s.g > 0 ? 'Sideways, to the left' : 'Sideways, to the right') : 'Sideways', value: isNum(s.g) ? Math.abs(s.g).toFixed(2) : '--', unit: 'g', run: ex(face, 'steerG') }] });
    // the wheel as the driver holds it
    const cx = X2 + 210, cy = 300, r = 150, a = has ? s.wheel : 0, rim = has ? c.ink : c.line, at = (d, k) => [cx + k * Math.sin((-a + d) * RAD), cy - k * Math.cos((-a + d) * RAD)];
    p.cv.arc(cx, cy, r - 13, r + 13, 0, 360, rim);
    [90, 270, 180].forEach((d) => { const q = at(d, r - 12), i = at(d, 40); p.cv.line(i[0], i[1], q[0], q[1], 22, rim); });
    p.cv.circle(cx, cy, 52, rim);
    const t0 = at(-7, r), t1 = at(0, r), t2 = at(7, r); p.cv.polyline([t0, t1, t2], 26, face.colour);
    p.press(cx - 180, cy - 180, 360, 360, 'wheel', ex(face, 'steerWheel'), 180); p.ring('wheel', cx - 180, cy - 180, 360, 360, 180);
    // what the steering asks for and the highest of this start
    const x = X2 + 440, w = 1848 - x + 20, items = [table(p, { key: 'ask', title: 'How fast it turns', rows: [['It turns', isNum(s.turn) ? Math.abs(s.turn).toFixed(1) + ' °/s' : '--'], ['You ask for', isNum(s.asked) && isNum(s.turn) ? Math.abs(s.asked).toFixed(1) + ' °/s' : '--']], run: ex(face, 'steerTurn') }),
        table(p, { key: 'peaks', title: 'Highest this start', rows: [['To the left', pk.left.toFixed(2) + ' g'], ['To the right', pk.right.toFixed(2) + ' g'], ['Turn', pk.turn.toFixed(0) + ' °/s']], run: ex(face, 'steerG') })];
    face.list(p, 'steer', items, { x: x, w: w - 20, gap: 26 });
    p.text(say(s.learned ? 'Ratio 1:{0}, learned on this car' : 'Ratio 1:{0}, usual for a BMW until learned', s.ratio.toFixed(1)), X2, p.h - 40, 28, c.mute, { most: W });
}

/* ---------- Clips ---------- */
const whyOf = (c) => tr(X.CLIP_WHY[c.reason] || c.reason);
function clips(p, f, face) {
    const m = f.v, U = P.units(m), ui = m.ui, c = p.c, l = m.clips().slice().reverse(), now = m.date(), rec = m.clipRecorder(), on = m.setting('clipRec') === 'on', when = (q) => tr(X.dayName(q.at, now)) + ' ' + X.clock(q.at);
    face.room(p, 'g');
    Q.top(p, f, face);
    const state = !on ? 'Recording is off. Turn it on in Settings.' : rec.pending ? say('Saving: {0}.', whyOf(rec.pending).toLowerCase()) : 'Recording the last minute.', q = ui.clipOpen ? l.filter((k) => k.at === ui.clipAt)[0] : null;
    if (q) { replay(p, f, face, q); return; }
    const pk = l.length ? l[0].peaks || Clip.peaks(l[0]) : null;
    face.one(p, { w: LEFT, about: ex(face, 'clips'), big: pk ? { text: X.fix(pk.g, 2), unit: 'g', size: 270 } : { text: 'No clip yet', size: 170, lines: 2, c: c.mute },
        says: pk ? [say('The newest clip, {0}: {1}.', Q.day(l[0].at, now, true) + ' ' + X.clock(l[0].at), whyOf(l[0]).toLowerCase()), tr(state)].join(' ') : [on ? tr('A hard brake or a large g saves the last minute here.') : '', tr(state)].filter(Boolean).join(' '),
        values: pk ? [Object.assign({ key: 'top', text: 'Top speed' }, speed(U, pk.speed)), { key: 'brake', text: 'Hardest braking', value: X.fix(pk.brake, 2), unit: 'g' }].concat(isNum(pk.boost) ? [Object.assign({ key: 'boost', text: 'Most boost' }, press(U, pk.boost))] : []) : [] });
    if (!l.length) { face.thing(p, 'datalog', X2 + W / 2, p.h - 90, 400); return; }
    face.list(p, 'clips', l.map((k) => { const z = k.peaks || Clip.peaks(k); return line(p, { key: 'clip|' + k.at, name: whyOf(k), raw: true, big: X.fix(z.g, 2) + ' g', sub: [when(k), say('top {0}', text(speed(U, z.speed))), say('brake {0} g', X.fix(z.brake, 2)), isNum(z.boost) ? say('boost {0}', text(press(U, z.boost))) : ''].filter(Boolean).join(', '), run: () => { ui.clipAt = k.at; ui.clipOpen = true; ui.clipPlay = null; } }, W); }), { x: X2, w: W });
}
function replay(p, f, face, q) {
    const m = f.v, U = P.units(m), ui = m.ui, c = p.c, len = Clip.length(q), pl = ui.clipPlay, wall = Steady.now();
    let s = pl ? (pl.run ? pl.from + (wall - pl.t) / 1000 : pl.from) : len;
    if (pl && pl.run && s >= len) { s = len; ui.clipPlay = { run: false, from: len, t: wall }; }
    s = clamp(s, 0, len);
    const val = (k) => { const v = Clip.at(q, k, s); return isNum(v) ? v : null; }, ev = (q.at - q.start) / 1000, playing = !!(pl && pl.run), g = (k) => (isNum(val(k)) ? X.fix(val(k), 2) : '--'), rel = s - ev;
    const all = () => [['Speed', text(speed(U, val('speed')))], ['Revs', isNum(val('rpm')) ? thousands(val('rpm')) + ' rpm' : '--'], ['g along', g('gLong') + ' g'], ['g across', g('gLat') + ' g']].concat(q.ch.boost && q.ch.boost.some(isNum) ? [['Boost', text(press(U, val('boost')))]] : []);
    face.one(p, { w: LEFT, big: Object.assign({ size: 270 }, isNum(val('speed')) ? { text: speed(U, val('speed')).value, unit: U.speedU } : { text: '--' }), about: ex(face, 'replay', all),
        says: [whyOf(q) + (Math.abs(rel) < 0.05 ? '.' : ':'), Math.abs(rel) < 0.05 ? tr('This is the moment.') : say(rel < 0 ? '{0} s before it.' : '{0} s after it.', Math.abs(rel).toFixed(1)), isNum(val('rpm')) ? say('Revs {0}.', thousands(val('rpm'))) : ''].filter(Boolean).join(' '),
        values: [{ key: 'gl', text: 'g along', value: g('gLong'), unit: 'g' }, { key: 'gt', text: 'g across', value: g('gLat'), unit: 'g' }].concat(q.ch.boost && q.ch.boost.some(isNum) ? [Object.assign({ key: 'boost', text: 'Boost' }, press(U, val('boost')))] : []) });
    const n = 60, tt = [];
    for (let i = 0; i < n; i++) tt.push(len * i / (n - 1));
    const col = (fn) => tt.map(fn), high = (p.h - 108 - 160) / 2, mark = [[ev / Math.max(0.1, len), '']], where = { at: s / Math.max(0.1, len) }, foot = [[0, say('{0} s ago', Math.round(len))], [1, 'end']];
    const items = [chart(p, face, { key: 'cspeed', title: say('Speed, {0}', U.speedU), high: high, series: [{ name: 'Speed', l: col((t) => { const v = Clip.at(q, 'speed', t); return isNum(v) ? U.speed(v) : null; }) }], least: 20, foot: [], ticks: mark, at: where.at, run: ex(face, 'replay') }),
        chart(p, face, { key: 'cg', title: 'All the g together', high: high, series: [{ name: 'g', c: face.colour, l: col((t) => { const a = Clip.at(q, 'gLong', t), b = Clip.at(q, 'gLat', t); return isNum(a) || isNum(b) ? Math.sqrt((a || 0) * (a || 0) + (b || 0) * (b || 0)) : null; }) }], d: 1, unit: 'g', least: 0.4, foot: foot, ticks: mark, at: where.at, run: ex(face, 'replay') })];
    face.list(p, 'replay', items, { x: X2, w: W, bottom: p.h - 110 });
    const go = (to) => () => { const at = clamp(to, 0, len); ui.clipPlay = { run: playing, from: at, t: Steady.now() }; };
    p.pills(X2, p.h - 100, [{ key: 'play', text: playing ? 'Pause' : 'Play', run: () => { ui.clipPlay = playing ? { run: false, from: s, t: Steady.now() } : { run: true, from: s >= len ? 0 : s, t: Steady.now() }; } }, { key: 'less', text: '-5 s', quiet: true, run: go(s - 5) }, { key: 'event', text: 'To the moment', quiet: true, run: go(ev) }, { key: 'plus', text: '+5 s', quiet: true, run: go(s + 5) }]);
    if (playing) p.m.busy = true;
}

module.exports = { Laps: laps, 'Lap times': lapTimes, Drift: drift, Steering: steering, Clips: clips };
