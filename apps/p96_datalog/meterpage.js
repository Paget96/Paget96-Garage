// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Runs beside a GPS meter (I91, meter.js), a result as a QR code, and the brake fade bars (I100, I204, brakes.js).
 *
 *   meterCard(cv, m, x, y, w, h, run, { info })                 the meter's time for one run, and what it says of later runs
 *   qrCard(cv, x, y, w, h, text, { info, label, wordsY })         a text as a QR code, read off the screen by a phone
 *   fadeBars(cv, x, y, w, h, fade, { dist, speed })             the stops in a row, newest right, and the word for them
 */
function lib() { try { return require('./garage_ui'); } catch (e) { return require('../../lib/ui'); } }
const UI = lib(), C = UI.C;
const QR = (function () { try { return require('./garage_qr'); } catch (e) { return require('../../lib/qr'); } })();
const M = require('./maths'), MT = require('./meter'), FADE_MIN = require('./brakes').FADE_MIN;
const isNum = (x) => typeof x === 'number' && isFinite(x);
const ltext = (cv, s, x, y, size, c, font, w) => UI.fitText(cv, s, x, y, size, c, { font: font || 'label', literal: true }, w);

function meterCard(cv, m, x, y, w, h, run, o) {
    const g = m.meter(), raw = run.result[M.finalKey(run.length)], ui = m.ui, given = g.of(run), of = g.offset(run);
    UI.card(cv, x, y, w, h, 'GPS meter', { info: o.info });
    if (!isNum(raw)) { ltext(cv, 'This run has no time.', x + 20, y + 84, 17, C.dim, null, w - 40); return; }
    if (!ui.meter || ui.meter.at !== run.at) ui.meter = { at: run.at, s: given === null ? raw : given };
    const e = ui.meter, step = (d) => () => { e.s = Math.round(Math.max(raw - MT.MAX_DIFF, Math.min(raw + MT.MAX_DIFF, e.s + d)) * 100) / 100; if (g.of(run) !== null) g.set(run, e.s); };
    ltext(cv, 'What your meter showed', x + 20, y + 72, 16, C.soft, null, w - 40);
    // the tenths and the hundredths each with their own - and +
    const sw = Math.floor((w - 40 - 14) / 2);
    UI.stepper(cv, x + 20 + sw, y + 108, null, { text: e.s.toFixed(2) + ' s', w: sw, onMinus: step(-0.1), onPlus: step(0.1), key: 'dlmt1' });
    UI.stepper(cv, x + w - 20, y + 108, null, { text: '0.01 s', w: sw, onMinus: step(-0.01), onPlus: step(0.01), key: 'dlmt2' });
    const bw = UI.button(cv, x + 20, y + 146, given === null ? 'Count it' : 'Leave it out', () => { g.set(run, given === null ? e.s : null); }, { key: 'dlmtset', filled: given === null });
    const words = of.s === null ? 'Runs set against it: ' + of.n + ' of ' + MT.NEED : 'Your meter reads ' + (Math.abs(of.s) < 0.005 ? 'the same' : Math.abs(of.s).toFixed(2) + ' s ' + (of.s > 0 ? 'more' : 'less')) + ', from ' + of.n + ' runs';
    const ls = UI.wrap(cv, words, 15, w - 40 - bw - 14).slice(0, 3);
    ls.forEach((ln, i) => ltext(cv, ln, x + 20 + bw + 14, y + 173 - (ls.length - 1) * 10 + i * 20, 15, of.s === null ? C.dim : C.green));
    // where the card is tall: what the meter's time does
    const top = y + 236;
    if (h >= 300) UI.wrap(cv, 'The run\'s own time stays. Once ' + MT.NEED + ' runs of this length are set, every run also shows as your meter would time it.', 16, w - 40).slice(0, Math.floor((h - 236) / 22))
        .forEach((ln, i) => ltext(cv, ln, x + 20, top + i * 22, 16, C.dim));
}

let last = { text: null, q: null };
function qrCard(cv, x, y, w, h, text, o) {
    UI.card(cv, x, y, w, h, o.label, { info: o.info });
    if (last.text !== text) { let q = null; try { q = QR.encode(Buffer.from(text, 'utf8'), { ecl: 'L', maxVersion: 20 }); } catch (e) { /* too long: said below */ } last = { text: text, q: q }; }
    const q = last.q, px = q ? Math.floor(Math.min(h - 54 - 16, w - 40) / (q.size + 8)) : 0;
    if (px < 2) { ltext(cv, 'Too much text for a code here.', x + 20, y + 90, 16, C.dim, null, w - 40); return; }
    const qw = (q.size + 8) * px, qx = x + 20, qy = y + 54;
    cv.roundRect(qx, qy, qw, qw, 10, '#ffffff');
    QR.draw(cv, q, qx, qy, px, { light: null });      // its quiet zone is the plate's edge
    // the words beside the code where there is room, else under it
    const side = w - qw - 54 >= 90, ww = side ? w - qw - 54 : w - 40, tx = side ? qx + qw + 14 : x + 20, ty = side ? qy + 22 + (o.wordsY || 0) : qy + qw + 26;
    UI.wrap(cv, side ? 'Scan it with your phone\'s camera: the result as text. Nothing is sent.' : 'Scan it with your phone\'s camera.', 15, ww).slice(0, side ? 7 : Math.max(0, Math.floor((y + h - 8 - ty) / 20) + 1))
        .forEach((ln, i) => ltext(cv, ln, tx, ty + i * 20, 15, C.soft));
}

const WORDS = { ok: ['The distance holds.', 'ok'], warm: ['Longer: the brakes are getting hot.', 'warm'], fading: ['Fading: let the brakes cool.', 'bad'] };
function fadeBars(cv, x, y, w, h, f, o) {
    ltext(cv, 'Hard stops in a row from ' + o.speed(f.from), x, y + 14, 15, C.dim, 'bold', w);
    const n = f.dists.length, top = Math.max.apply(null, f.dists), low = Math.min.apply(null, f.dists), base = y + h - 34, room = h - 34 - 48;
    const pitch = Math.min(86, w / Math.max(4, n)), bar = Math.min(58, pitch - 8), best = f.dists.indexOf(low);
    f.dists.forEach((d, i) => {
        const bx = x + i * pitch, bh = Math.max(6, d / top * room), col = i === n - 1 ? (f.word === 'fading' ? C.red : f.word === 'warm' ? C.amber : C.accent) : i === best ? C.green : UI.withAlpha(C.soft, 0.45);
        cv.roundRect(bx, base - bh, bar, bh, 7, col);
        UI.fitText(cv, o.dist(d), bx + bar / 2, base - bh - 7, 14, C.text, { align: 'center', literal: true, up: 6 }, pitch);
    });
    const wd = f.word ? WORDS[f.word] : null;
    ltext(cv, wd ? (f.pct >= 0.5 ? '+' + f.pct.toFixed(0) + ' %. ' : '') + wd[0] : 'Fade needs ' + FADE_MIN + ' hard stops in a row.', x, y + h - 10, 16, wd ? { ok: C.green, warm: C.amber, bad: C.red }[wd[1]] : C.dim, wd ? 'bold' : null, w);
}

module.exports = { meterCard, qrCard, fadeBars, FADE_WORDS: WORDS, FADE_MIN: FADE_MIN };
