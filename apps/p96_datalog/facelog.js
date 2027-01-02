// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** Datalog in the Salon look: the saved runs by session, one of them opened, and two of them compared. See face.js. */
const Q = require('./facekit');
const { S, UI, P, M, INFO, X, tr, isNum, W, LEFT, say, cap, line, temp, baro, text, ex, chart, views, table, code } = Q;
const MT = require('./meter');
const X2 = 920;

module.exports = (R) => {
    const { time, when, When } = R;
    /** What a run was, over its time: a curve of its trace, in the units shown. */
    const curve = (run, key, conv, end) => X.traceOver(run, key, end).map(conv), endOf = (r) => (r.trace && r.trace.length ? r.trace[r.trace.length - 1][0] : 12), over = (end) => [[0, 'start'], [1, Math.round(end) + ' s']];

    function log(p, f, face) {
        const m = f.v, ui = m.ui, U = P.units(m), ses = M.sessions(m.log().runs), now = m.date();
        if (ui.logSession >= ses.length) ui.logSession = 0;
        face.room(p, 'g');
        Q.top(p, f, face);
        if (ui.logCompare) { compare(p, f, face); return; }
        const open = ui.logRun !== null && ui.logRun !== undefined ? m.runAt(ui.logRun) : null, s = ses[ui.logSession || 0];
        if (open) { opened(p, f, face, open, s); return; }
        if (!s) {
            face.one(p, { w: LEFT, big: { text: 'No runs saved yet', size: 150, lines: 3, c: p.c.mute }, says: 'Every run you drive is kept here with its splits and its air.', about: ex(face, 'logRuns') });
            return;
        }
        const len = s.runs[s.runs.length - 1].length, best = M.bestRun(s.runs, len, true, m.setting('slopeLimit')), fk = M.finalKey(len), all = ses.reduce((a, q) => a + q.runs.length, 0), many = (n) => say(n === 1 ? '{0} run' : '{0} runs', n);
        face.one(p, { w: LEFT, big: best ? { text: X.secs(best.result[fk]), unit: 's', size: 270 } : { text: '--', size: 270 }, about: ex(face, 'logSessions'), says: say('The best of {0} over {1}, {2}.', many(s.runs.length), U.dist(len), when(s.start, now)),
            values: [Object.assign({ key: 'air', text: 'Air then' }, temp(U, s.runs[0].intake)), Object.assign({ key: 'kPa', text: 'Pressure then' }, baro(U, s.runs[0].kPa)), { key: 'all', text: 'Runs saved', value: String(all), unit: '' }].filter((q) => q.value !== '--') });
        const v = ui.logList === 'sessions' ? 'sessions' : 'runs';
        views(p, 'log', v, [['runs', 'Runs'], ['sessions', 'Sessions']], (k) => { ui.logList = k; });
        const items = v === 'runs' ? s.runs.map((r, i) => R.runLine(p, f, r, i + 1, best, () => { ui.logRun = r.at; ui.logSplits = false; })).reverse() : ses.map((q, i) => {
            const l = q.runs[q.runs.length - 1].length, b = M.bestRun(q.runs, l, true, m.setting('slopeLimit')), air = [m.has('intake') && isNum(q.runs[0].intake) ? say('air {0}', text(temp(U, q.runs[0].intake))) : '', isNum(q.runs[0].kPa) ? text(baro(U, q.runs[0].kPa)) : ''].filter(Boolean);
            return line(p, { key: 'ses|' + i, name: When(q.start, now), raw: true, big: b ? time(b.result[M.finalKey(l)]) : '--', c: i === ui.logSession ? p.c.ok : null, sub: [many(q.runs.length), U.dist(l)].concat(air).join(', '), run: () => { ui.logSession = i; ui.logList = 'runs'; } }, W);
        });
        face.list(p, 'log|' + v, items, { x: X2, w: W, top: 212, bottom: p.h - 116 });
        const pair = m.comparePair(), can = pair[0] && pair[1] && pair[0] !== pair[1];
        p.pills(X2, p.h - 100, [{ key: 'cmp', text: 'Compare two runs', off: !can, run: () => { ui.logCompare = true; } }]);
    }

    /* ---------- one run ---------- */
    function opened(p, f, face, run, s) {
        const m = f.v, ui = m.ui, U = P.units(m), now = m.date(), n = s ? s.runs.indexOf(run) + 1 : 0, view = ui.logSplits === 'meter' || ui.logSplits === 'qr' ? ui.logSplits : ui.logSplits ? 'splits' : 'charts', end = X.runLabels(endOf(run)).end;
        R.oneRun(p, f, face, run, { verdict: true, says: n > 0 ? say('Run {0}, {1}, {2}.', n, U.dist(run.length), when(run.at, now)) : say('{0}, {1}.', U.dist(run.length), when(run.at, now)) });
        views(p, 'run', view, [['charts', 'Charts'], ['splits', 'Splits'], ['meter', 'GPS meter'], ['qr', 'QR code']], (k) => { ui.logSplits = k === 'charts' ? false : k === 'splits' ? true : k; });
        const cmp = { key: 'cmprun', text: 'Compare this run', quiet: true, run: () => { ui.cmpA = run.at; if (ui.cmpB === run.at) ui.cmpB = null; ui.logCompare = true; } };
        if (view === 'qr') { code(p, face, MT.runText([[U.dist(run.length), X.secs(run.result[M.finalKey(run.length)]) + ' s' + (run.rollout ? ', rollout' : '')]].concat(P.splitRows(run, U, 0, m.meter().as(run))), 'Datalog, ' + X.dayName(run.at, 1) + ' ' + X.clock(run.at))); return; }
        if (view === 'meter') { meter(p, f, face, run); return; }
        const items = [], foot = over(end);
        if (view === 'charts') {
            const gears = (run.shifts || []).filter((q) => q[0] > 0 && q[0] < end), two = m.has('boost'), high = p.h - 212 - 130;
            items.push(chart(p, face, { key: 'speed', title: say('Speed, {0}', U.speedU), high: high, series: [{ name: 'Speed', l: curve(run, 'v', U.speed, end) }], least: 20, ticks: gears.map((q) => [q[0] / end, String(q[1])]), foot: foot, run: ex(face, 'lastRun', () => gears.map((q) => [say('Into gear {0}', q[1]), q[0].toFixed(1) + ' s'])) }));
            if (two) items.push(chart(p, face, { key: 'boost', title: say('Boost, {0}', U.pressU), high: high, series: [{ name: 'Boost', l: curve(run, 'boost', U.press, end), c: face.colour }], d: U.pressD, least: U.pressSpan, foot: foot, run: ex(face, 'boost') }));
        } else {
            if (M.heatSoaked(run)) items.push(line(p, { key: 'soak', name: 'Heat soak', c: p.c.warn, sub: 'The intercooler was still warm from before, so this run is slower than the car can do.', run: ex(face, 'heatSoak') }, W));
            items.push(table(p, { key: 'own', title: 'Timed on the run', rows: P.splitRows(run, U, 0, m.meter().as(run)), run: ex(face, 'lastRun') }));
            items.push.apply(items, traced(p, face, U, run));
        }
        face.list(p, 'run|' + view, items, { x: X2, w: W, top: 212, bottom: p.h - 116 });
        p.pills(X2, p.h - 100, [cmp]);
    }
    /** The times to every 10 km/h or 10 mph, and the longer windows, read from what the run kept. */
    function traced(p, face, U, run) {
        const sp = M.runSpeeds(run), k = U.mph ? 1.609344 : 1, rows = [];
        (U.mph ? [[60, 130]] : [[100, 200], [200, 300]]).forEach((q) => { const t = M.traceWindow(sp.rows, q[0] * k, q[1] * k); if (t !== null) rows.push([q[0] + ' - ' + q[1] + ' ' + U.speedU, time(t)]); });
        M.speedSplits(sp.rows, U.mph ? 16.09344 : 10).forEach((q) => rows.push(['0 - ' + Math.round(U.speed(q.v)) + ' ' + U.speedU, time(q.t)]));
        if (!rows.length) return [face.words(p, 'nospeeds', 'This run kept no speeds to read.', W)];
        const out = [], about = ex(face, 'runSplits');
        for (let i = 0; i < rows.length; i += 6) out.push(table(p, { key: 'tr|' + i, title: i ? null : 'Read from the trace', rows: rows.slice(i, i + 6), run: about }));
        out.push(face.words(p, 'from', sp.raw ? (sp.rate ? say('Worked out from every speed the car sent, {0} a second.', sp.rate) : 'Worked out from every speed the car sent.') : 'Worked out from the speed kept every 0.2 s.', W));
        return out;
    }
    /** What the driver's own GPS meter showed for this run, set in tenths and hundredths. */
    function meter(p, f, face, run) {
        const m = f.v, ui = m.ui, g = m.meter(), raw = run.result[M.finalKey(run.length)], given = g.of(run), of = g.offset(run), c = p.c;
        if (!isNum(raw)) { p.block(p.lines('This run has no time.', 34, W), X2, 250, 34, 1.25, c.mute); return; }
        if (!ui.meter || ui.meter.at !== run.at) ui.meter = { at: run.at, s: given === null ? raw : given };
        const e = ui.meter, step = (d) => () => { e.s = Math.round(Math.max(raw - MT.MAX_DIFF, Math.min(raw + MT.MAX_DIFF, e.s + d)) * 100) / 100; if (g.of(run) !== null) g.set(run, e.s); };
        p.text('What your meter showed', X2, 250, 32, c.mute);
        p.text(e.s.toFixed(2) + ' ' + tr('s'), X2, 352, 108, c.ink, { w: 900, sp: -0.045, raw: true });
        p.pills(X2, 380, [['-0.1', -0.1], ['-0.01', -0.01], ['+0.01', 0.01], ['+0.1', 0.1]].map((q) => ({ key: 'm' + q[0], text: q[0], quiet: true, run: step(q[1]) })));
        const says = of.s === null ? say('{0} of {1} runs set against it.', of.n, MT.NEED) : Math.abs(of.s) < 0.005 ? say('Your meter reads the same, from {0} runs.', of.n) : say(of.s > 0 ? 'Your meter reads {0} s more, from {1} runs.' : 'Your meter reads {0} s less, from {1} runs.', Math.abs(of.s).toFixed(2), of.n);
        p.block(p.lines(says, 30, W, { w: 800 }), X2, 498, 30, 1.25, of.s === null ? c.ink : c.ok, { w: 800 });
        const end = p.pills(X2, p.h - 100, [{ key: 'count', text: given === null ? 'Count it' : 'Leave it out', quiet: given !== null, run: () => { g.set(run, given === null ? e.s : null); } }]);
        p.pills(end, p.h - 100, [{ key: 'mwhy', icon: 'help', quiet: true, run: ex(face, 'gpsMeter', null, () => say('The run\'s own time stays. Once {0} runs of this length are set, every run also shows as your meter would time it.', MT.NEED)) }]);
    }

    /* ---------- two runs ---------- */
    function compare(p, f, face) {
        const m = f.v, ui = m.ui, U = P.units(m), now = m.date(), pair = m.comparePair(), a = pair[0], b = pair[1], runs = m.log().runs;
        if (!a || !b || a === b) { face.one(p, { w: LEFT, big: { text: 'Two runs are needed', size: 150, lines: 3, c: p.c.mute }, says: 'Drive one more, and the two stand here side by side.', about: ex(face, 'compare') }); return; }
        const fa = M.finalKey(a.length), fb = M.finalKey(b.length), air = m.has('intake') && m.has('kPa'), flat = (r, k) => (isNum(r.grade) ? (Math.abs(r.grade) < 0.003 ? r.result[k] : r.flat && isNum(r.flat[k]) ? r.flat[k] : M.flatTime(k, r.result[k], r.grade)) : null);
        const ca = air ? M.correctTime(a.result[fa], a.cf, true) : null, cb = air ? M.correctTime(b.result[fb], b.cf, true) : null, raw = isNum(a.result[fa]) && isNum(b.result[fb]) ? b.result[fb] - a.result[fa] : null, corr = isNum(ca) && isNum(cb) ? cb - ca : null, by = isNum(raw) && isNum(corr) ? raw - corr : null;
        face.one(p, { w: LEFT, big: isNum(raw) ? { text: Math.abs(raw).toFixed(2), unit: 's', size: 270 } : { text: '--', size: 270 }, about: ex(face, 'compare'),
            says: [isNum(raw) ? tr(Math.abs(raw) < 0.005 ? 'Run B was as quick as run A.' : raw < 0 ? 'Run B was quicker than run A.' : 'Run B was slower than run A.') : '', !air ? '' : isNum(by) ? say('The air explains {0} s of it.', X.signed(by, 2)) : tr('No air data for one of the runs.')].filter(Boolean).join(' '),
            values: [{ key: 'A', text: say('Run A, {0}', when(a.at, now)), value: X.secs(a.result[fa]), unit: 's', c: p.c.ink }, { key: 'B', text: say('Run B, {0}', when(b.at, now)), value: X.secs(b.result[fb]), unit: 's', c: null }] });
        // which two: each from the list of all runs kept
        const pick = (k, r, other) => () => face.ask({ title: say('Run {0}', k), tiles: false, v: r.at, options: runs.slice().reverse().slice(0, 40).map((q) => [q.at, When(q.at, now) + ': ' + time(q.result[M.finalKey(q.length)]), null, U.dist(q.length)]), set: (at) => { ui[k === 'A' ? 'cmpA' : 'cmpB'] = at; if (ui[other] === at) ui[other] = null; } });
        const rows = [[say('{0}, as driven', U.dist(a.length)), a.result[fa], b.result[fb], 1]];
        if (air) rows.push(['In standard air', ca, cb, 1]);
        if (isNum(a.grade) || isNum(b.grade)) rows.push(['On a flat road', flat(a, fa), flat(b, fb), 1]);
        const win = a.window && b.window && String(a.window) === String(b.window) ? a.window : null;
        M.splitsFor(Math.min(a.length, b.length), win, { mph: U.mph }).forEach((q) => { if (q.key !== fa && q.key !== fb) rows.push([q.label, a.result[q.key], b.result[q.key], 1]); });
        rows.push([say('Trap speed, {0}', U.speedU), U.speed(a.trap && a.trap[fa]), U.speed(b.trap && b.trap[fb]), -1], ['Reaction', a.reaction, b.reaction, 1]);
        const shown = rows.map((r) => { const d = isNum(r[1]) && isNum(r[2]) ? r[2] - r[1] : null, n = r[3] < 0 ? 1 : 2; return Object.assign([r[0], X.fix(r[1], n), X.fix(r[2], n), X.signed(d, n)], { c: !isNum(d) ? null : (r[3] > 0 ? d < -0.005 : d > 0.05) ? p.c.ok : (r[3] > 0 ? d > 0.005 : d < -0.05) ? p.c.bad : null }); });
        const end = X.runLabels(Math.max(endOf(a), endOf(b))).end, foot = over(end), two = (key, conv) => [{ name: 'Run A', l: curve(a, key, conv, end), c: p.c.ink }, { name: 'Run B', l: curve(b, key, conv, end), c: face.colour }], items = [];
        items.push(table(p, { key: 'cmp', head: ['A', 'B', 'B - A'], rows: shown, c: (r, k) => (k === 2 ? r.c : null), run: ex(face, 'compare') }));
        items.push(S.beside([face.row(p, { key: 'pickA', text: 'Run A', sub: When(a.at, now), end: { icon: 'low' }, run: pick('A', a, 'cmpB') }, (W - 12) / 2), face.row(p, { key: 'pickB', text: 'Run B', sub: When(b.at, now), end: { icon: 'low' }, run: pick('B', b, 'cmpA') }, (W - 12) / 2)], W, 2, 12));
        if (m.has('boost')) items.push(chart(p, face, { key: 'cboost', title: 'Boost', high: 360, series: two('boost', U.press), unit: U.pressU, d: U.pressD, least: U.pressSpan, foot: foot, run: ex(face, 'cmpBoost') }));
        else items.push(chart(p, face, { key: 'cspeed', title: 'Speed', high: 360, series: two('v', U.speed), unit: U.speedU, least: 20, foot: foot, run: ex(face, 'compare') }));
        if (m.has('charge')) items.push(chart(p, face, { key: 'ccharge', title: 'Charge air', high: 360, series: two('charge', U.temp), unit: U.tempU, least: U.tempSpan, foot: foot, run: ex(face, 'cmpCharge') }));
        const l = [];
        if (m.has('intake')) l.push([say('Intake air, {0}', U.tempU), X.fix(U.temp(a.intake), 0), X.fix(U.temp(b.intake), 0)]);
        if (m.has('kPa')) l.push([say('Pressure, {0}', U.baroU), X.fix(U.baro(a.kPa), U.baroD), X.fix(U.baro(b.kPa), U.baroD)]);
        if (air) l.push(['Factor', X.fix(a.cf, 3), X.fix(b.cf, 3)]);
        if (l.length) items.push(table(p, { key: 'cair', title: 'The air of the two', head: ['A', 'B'], rows: l, run: ex(face, 'cmpAir') }));
        face.list(p, 'cmp', items, { x: X2, w: W });
    }
    return log;
};
