// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Datalog in the Salon look: the Cockpit, the driver's own sets of tiles (cockpit.js). The first of speed, boost, revs, torque,
 * power, gear and slip angle in a set is the one big value (without one of them the first tile), the next three stand under it, the
 * others at the right; the revs and the boost have their bar, the G meter, the tyres and the wheels their picture. See face.js.
 */
const Q = require('./facekit');
const { S, UI, Steady, P, M, X, tr, isNum, heavy, W, LEFT, say, cap, line, speed } = Q;
const CKS = require('./cockpit'), SD = require('./slide'), SB = X.SB;
const X2 = 920, KW = 0.7457;
const ABOUT = { title: 'Cockpit', text: 'Your own sets of values. Arrange changes a set: what is in it, its order, its name.\n\nThe first of speed, boost, revs, torque, power, gear and slip angle stands large. The next three stand under it, the others at the right.' };
const MAIN = ['speed', 'boost', 'rpm', 'torque', 'power', 'gear', 'slip'], PICTURE = ['tyres', 'wheels', 'g'];
const UPSHIFT = { 'SPOT ON': ['Spot on', 'ok'], EARLY: ['Early', ''], LATE: ['Late', 'warm'], 'COLD REV': ['Cold rev', 'warm'], LIMITER: ['Limiter', 'bad'] };
/** One tile as a value and its name: pages.js tileSpec's, the two dials as their numbers. */
function spec(p, m, k) {
    if (k === 'slip') { const s = m.slide(), a = s.now ? Math.abs(s.now.angle) : null; return { value: isNum(a) ? a.toFixed(0) + '°' : '--', unit: '', text: 'Slip angle', go: 'Drift', c: isNum(a) && a >= SD.ON_DEG ? p.c.warn : null, more: !s.ready ? 'Drive a few corners first.' : '' }; }
    if (k === 'power') { const u = m.powerUnits ? m.powerUnits() : { hp: true }, n = m.has('power') && isNum(m.v.power) ? m.v.power : null; return { value: n === null ? '--' : String(Math.round(u.hp ? n / KW : n)), unit: u.hp ? 'hp' : 'kW', text: 'Power', go: 'Dyno', more: n === null ? '' : u.hp ? Math.round(n) + ' kW' : Math.round(n / KW) + ' hp' }; }
    const g = P.tileSpec(m, k), v = g.value, num = isNum(v) ? k === 'rpm' ? String(Math.round(v / 10) * 10) : v.toFixed(g.decimals || 0) : v == null ? '--' : String(v), side = (q) => (q && q[0] !== null && q[0] !== undefined ? q[0] + ' ' + tr(q[1]) : '');
    const deg = String(g.unit || '').trim() === '\u00b0';
    return { value: num + (deg && num !== '--' ? '\u00b0' : ''), unit: deg ? '' : String(g.unit || '').trim(), text: CKS.BY[k].name, go: g.go, c: g.color === 'amber' ? p.c.warn : g.color === 'red' ? p.c.bad : g.color === 'green' ? p.c.ok : null, more: [side(g.left), side(g.right)].filter(Boolean).join(', '), word: k === 'gear' && v != null ? g.caption : '' };
}
const value = (p, f, k) => { const m = f.v, q = spec(p, m, k); return { key: 'ck|' + k, text: q.text, value: q.value, unit: q.value === '--' ? '' : q.unit.length > 8 ? '' : q.unit, c: q.c, run: q.go && P.tabsFor(m).indexOf(q.go) >= 0 ? () => f.act.tab(q.go) : null }; };

/** The bar of the revs (the shift band, then the red zone; cold, red from the safe limit) or of the boost, with the most of the last 3 s. */
function scale(p, m, k, y, big) {
    const c = p.c, U = P.units(m), v = m.v, x = X2, bw = W, by = y + 50, bh = 22, rpm = k === 'rpm', live = rpm ? v.rpm : v.boost, q = spec(p, m, k);
    let top, red = null, band = null;
    if (rpm) { const st = m.warmup(), cold = st.cold && P.tabsFor(m).indexOf('Warm-up') >= 0; top = st.max > 0 ? st.max : st.redline; red = cold ? st.rpm : st.redline; band = SB.bandOf({ shift: st.shift ? st.shift.rpm : null, redline: st.redline, cold: cold }, m.setting(SB.KEY)); } else top = m.boostTop();
    if (!m.ckPeak) m.ckPeak = new CKS.Peak(3000);
    const pk = m.ckPeak.feed(k + (m.isDemo() ? '|demo' : ''), isNum(live) ? Math.max(0, live) : null), word = (n) => (rpm ? X.rpmText(n) : U.press(n).toFixed(U.pressD) + ' ' + tr(U.pressU));
    const up = rpm && m.upshift ? m.upshift() : null, sh = rpm && !up && m.shift ? m.shift() : null, say1 = up ? UPSHIFT[up.word] || [up.word, ''] : sh ? [sh === 'up' ? 'Shift up' : 'Shift down', sh === 'up' ? 'ok' : 'warm'] : null;
    let at = x + p.text(q.text, x, y + 34, 30, c.ink, heavy) + 20;
    if (!big) at += p.text(q.value === '--' ? '--' : word(live), at, y + 34, 30, q.c || c.ink, { w: 900, sp: -0.02, raw: true }) + 20;
    if (say1) p.text(say1[0], at, y + 34, 30, Q.tint(p, say1[1]) || c.ink, heavy);
    if (isNum(pk)) p.text(say('Peak {0}', word(pk)), x + bw, y + 34, 28, c.mute, { align: 'right', w: 800 });
    if (!(top > 0)) return;
    const fx = (n) => x + bw * Math.max(0, Math.min(1, n / top)), val = isNum(live) ? Math.max(0, live) : 0, seg = (a, b, col) => { if (b > a) p.cv.fillRect(fx(a), by, fx(b) - fx(a), bh, col); }, a0 = isNum(band) ? band : isNum(red) ? red : top, r0 = isNum(red) ? red : top, pale = (q1) => [q1[0], q1[1], q1[2], 70], yellow = SB.COLOUR.slice(0, 3);
    p.cv.roundRect(x, by, bw, bh, bh / 2, c.line);
    if (isNum(band)) seg(band, r0, pale(yellow));
    if (isNum(red)) seg(red, top, pale(c.bad));
    if (val > 0) p.cv.roundRect(x, by, Math.max(bh, fx(Math.min(val, a0)) - x), bh, bh / 2, c.ink);
    if (isNum(band)) seg(band, Math.min(val, r0), yellow);
    if (isNum(red)) { seg(red, Math.min(val, top), c.bad); p.cv.roundRect(fx(red) - 2, by - 6, 4, bh + 12, 2, c.bad); }
    if (isNum(pk)) p.cv.roundRect(fx(pk) - 2, by - 6, 5, bh + 12, 2.5, c.ink);
}
/** The G meter: where the car's weight goes, with the most since the last tap on it. */
function gmeter(p, f, face, x, y, w, h) {
    const m = f.v, v = m.v, c = p.c, up = m.setting('gTop') === 'brake' ? -1 : 1, tall = w < 360, r = tall ? Math.min((h - 70) / 2, w / 2 - 12) : Math.min(h / 2 - 8, w * 0.27), cx = tall ? x + w / 2 : x + r + 8, cy = tall ? y + r + 2 : y + h / 2, one = (n) => Math.max(-1, Math.min(1, isNum(n) ? n : 0)), pk = m.gPeak || {}, tot = isNum(v.gLong) && isNum(v.gLat) ? Math.hypot(v.gLong, v.gLat) : null;
    [1, 2, 3].forEach((k) => p.cv.arc(cx, cy, r * k / 3 - 1.5, r * k / 3 + 1.5, 0, 360, c.line));
    p.cv.line(cx - r, cy, cx + r, cy, 2, c.line); p.cv.line(cx, cy - r, cx, cy + r, 2, c.line);
    if (!f.st.moving) (m.gTrail || []).forEach((q, i, a) => { if (i % 2 === 0) p.cv.circle(cx + one(q[0]) * r, cy - one(q[1] * up) * r, 4, [c.mute[0], c.mute[1], c.mute[2], Math.round(110 * (i + 1) / a.length)]); });
    p.cv.circle(cx + one(v.gLat) * r, cy - one((isNum(v.gLong) ? v.gLong : 0) * up) * r, 13, face.colour);
    const tx = cx + r + 26, g = (n) => (isNum(n) ? Math.abs(n).toFixed(2) : '--'), room = x + w - tx, rows = [['Total', tot, pk.total], ['Along', v.gLong, pk.long], ['Across', v.gLat, pk.lat]], step = Math.min(86, h / 3);
    if (tall) { const s = g(tot) + ' g'; p.text(s, cx, cy + r + 40, 36, c.ink, { w: 900, sp: -0.03, raw: true, align: 'center' }); if (isNum(pk.total)) p.text(tr('most') + ' ' + pk.total.toFixed(2), cx, cy + r + 68, 26, c.mute, { raw: true, align: 'center' }); } else rows.forEach((q, i) => {
        const ry = cy - step * 1.5 + i * step;
        p.text(g(q[1]) + ' g', tx, ry + 36, 38, c.ink, { w: 900, sp: -0.03, raw: true, most: room });
        p.text(tr(q[0]) + (isNum(q[2]) ? ', ' + tr('most') + ' ' + q[2].toFixed(2) : ''), tx, ry + 66, 26, c.mute, { most: room, raw: true });
    });
    const run = m.gPeakReset ? () => m.gPeakReset() : null;
    p.press(x - 8, y, w, h, 'gpeak', run, 30); p.ring('gpeak', x - 8, y, w, h, 30);
}
/** The car from above with the tyres' pressures and temperatures, or the speed of every wheel, at its corners. */
function corners(p, f, k, x, y, w, h) {
    const m = f.v, v = m.v, c = p.c, U = P.units(m), cw = Math.min(h * 0.46, w * 0.4), kk = Math.min(h / 305, cw / 140), cx = x + w / 2, cy = y + h / 2, ty = v.tyres || { p: {}, t: {} }, ws = v.wheels, hot = m.has('tyreTemp');
    UI.carTop(p.cv, cx, cy, kk);
    M.WHEELS.forEach((n, i) => {
        const left = i % 2 === 0, tx = cx + (left ? -1 : 1) * (70 * kk + 14), wy = cy + (i < 2 ? -92 : 92) * kk, o = { align: left ? 'right' : 'left', raw: true }, spin = k === 'wheels' && ws && isNum(v.speed) && ws[n] > Math.max(v.speed + 4, v.speed * 1.08);
        p.text(k === 'tyres' ? (isNum(ty.p[n]) ? U.press(ty.p[n]).toFixed(U.pressD) : '--') : ws && isNum(ws[n]) ? speed(U, ws[n]).value : '--', tx, wy + 10, 38, spin ? c.warn : c.ink, Object.assign({ w: 900, sp: -0.03 }, o));
        p.text(k === 'tyres' ? (hot ? (isNum(ty.t[n]) ? Math.round(U.temp(ty.t[n])) + ' ' + U.tempU : '--') : tr(U.pressU)) : spin ? tr('spins') : tr(U.speedU), tx, wy + 42, 26, spin ? c.warn : c.mute, o);
    });
    const go = k === 'tyres' && P.tabsFor(m).indexOf('Tyres') >= 0 ? () => f.act.tab('Tyres') : null;
    if (go) { p.press(x, y, w, h, 'ck|' + k, go, 30); p.ring('ck|' + k, x, y, w, h, 30); }
}
function cockpit(p, f, face) {
    const m = f.v, ui = m.ui, c = p.c, st = P.sets(m), set = st.cur();
    if (ui.cname && st.list[ui.cname.i]) { rename(p, f, face, st); return; }
    if (ui.cedit != null && st.list[ui.cedit]) { editor(p, f, face, st); return; }
    ui.cedit = null; ui.cname = null;
    if (ui.carr) { arrange(p, f, face, st); return; }
    face.room(p, 'g');
    Q.top(p, f, face);
    // the sets, and the way to change them
    const aw = f.st.moving ? 0 : p.pill(1848 - p.width('Arrange', 31, { w: 800, sp: -0.005 }) - 80, 108, { key: 'arrange', text: 'Arrange', quiet: true, run: () => { ui.carr = true; } }), room = W - aw - 20;
    const cells = st.list.map((q, i) => ({ key: 'set|' + i, text: q.name, on: i === st.sel, run: () => st.select(i) })), o = { id: 'sets', high: 80 };
    if (p.choice(0, 0, cells, o, true) <= room) p.choice(X2, 108, cells, o);
    else p.pill(X2, 108, { key: 'sets', text: set.name, icon: 'low', quiet: true, run: () => face.ask({ title: 'Your sets', options: st.list.map((q, i) => [i, q.name]), v: st.sel, set: (i) => st.select(i) }) });
    const keys = CKS.layout(set.tiles).map((q) => q.key);
    if (!keys.length) {
        face.one(p, { w: LEFT, big: { text: 'An empty set', size: 170, lines: 2, c: c.mute }, says: say('Pick from {0} values and put them in the order you like. The first one stands large.', CKS.TILES.length), values: [] });
        p.pills(X2, p.h - 104, [{ key: 'fill', text: 'Add values', run: () => { ui.cedit = st.sel; } }]);
        return;
    }
    const num = keys.filter((k) => PICTURE.indexOf(k) < 0), main = num.filter((k) => MAIN.indexOf(k) >= 0)[0] || num[0] || null, bars = ['rpm', 'boost'].filter((k) => keys.indexOf(k) >= 0 && m.has(k)), rest = num.filter((k) => k !== main && bars.indexOf(k) < 0), pics = keys.filter((k) => PICTURE.indexOf(k) >= 0);
    const q = main ? spec(p, m, main) : null, none = num.concat(pics.filter((k) => k !== 'g')).filter((k) => !(k === 'alt' ? m.has('kPa') : m.has(k))).length, go = q && q.go && P.tabsFor(m).indexOf(q.go) >= 0;
    face.one(p, { w: LEFT, vw: 800, big: q ? (q.value === '--' ? { text: 'No value yet', size: 150, lines: 2, c: c.mute } : { text: main === 'rpm' ? X.rpmText(m.v.rpm) : q.value, unit: main === 'rpm' ? 'rpm' : q.unit, size: 270, c: q.c, raw: main !== 'rpm' }) : { text: set.name, size: 170, lines: 2, raw: true },
        says: q ? [cap(tr(q.word || q.text)) + (q.more && !/\.$/.test(q.more) ? ', ' + q.more : '') + '.', /\.$/.test(q.more) ? tr(q.more) : '', none ? tr('A value with -- has not come from this car yet.') : ''].filter(Boolean).join(' ') : '', values: rest.slice(0, 3).map((k) => value(p, f, k)), about: go ? () => f.act.tab(q.go) : () => face.explain(ABOUT) });
    let y = 214;
    bars.forEach((k) => { scale(p, m, k, y, k === main); y += 96; });
    const extra = rest.slice(3), high = p.h - 22 - y;
    /** What is left over, two beside each other (one where a picture stands beside them). */
    const values = (x, w, l, cols) => { const rows = Math.ceil(l.length / cols), ph = Math.min(128, (p.h - 22 - y) / rows), cw = w / cols; l.forEach((k, i) => { const d = value(p, f, k), vx = x + (i % cols) * cw, vy = y + Math.floor(i / cols) * ph, size = Math.min(64, ph * 0.56), tw = p.text(d.value, vx, vy + size * 0.86, size, d.c || c.ink, { w: 900, sp: -0.045, raw: true }); if (d.unit) p.text(d.unit, vx + tw + 10, vy + size * 0.86, 28, d.c || c.ink, { w: 800, raw: true }); p.text(d.text, vx, vy + size * 0.86 + 34, 27, c.mute, { most: cw - 20 }); if (d.run) { p.press(vx - 12, vy - 6, cw - 8, ph - 4, d.key, d.run, 24); p.ring(d.key, vx - 12, vy - 6, cw - 8, ph - 4, 24); } }); };
    if (!pics.length) { if (extra.length) { y += 20; values(X2, W, extra, extra.length > 4 ? 3 : 2); } return; }
    const col = extra.length ? 230 : 0, all = pics.map((k) => (k === 'g' && pics.length < 3 ? 1.45 : 1)), one = (W - col) / all.reduce((a, b) => a + b, 0);
    let px = X2;
    pics.forEach((k, i) => { const pw = one * all[i]; if (k === 'g') gmeter(p, f, face, px, y, pw - 16, Math.min(high, 340)); else corners(p, f, k, px, y, pw - 16, high); px += pw; });
    if (extra.length) values(X2 + W - col + 16, col - 16, extra, 1);
}

/* ---------- to arrange the sets ---------- */
let sure = { i: null, at: 0 };
const asks = (i) => sure.i === i && Steady.now() - sure.at < 5000;
const twice = (i, run) => () => { if (asks(i)) { sure = { i: null, at: 0 }; run(); } else sure = { i: i, at: Steady.now() }; };
/** A row with its name and the buttons at its right. */
function row(p, key, name, sub, btn, raw) {
    const c = p.c, h = 104, size = { w: 800, sp: -0.005 }, bw = (b) => (b.text ? p.width(b.text, 31, size) + 80 : 80);
    return { high: h, keys: btn.filter((b) => !b.off).map((b) => b.key), draw: (x, y, w) => {
        p.cv.roundRect(x, y, w, h, 30, S.plate(c));
        let bx = x + w - 12 - btn.reduce((a, b) => a + bw(b) + 10, -10);
        p.text(name, x + 30, y + (sub ? 48 : 63), 32, c.ink, Object.assign({ raw: raw, most: bx - x - 50 }, heavy));
        if (sub) p.text(sub, x + 30, y + 82, 27, c.mute, { most: bx - x - 50 });
        btn.forEach((b) => { p.pill(bx, y + 12, Object.assign({ quiet: true }, b)); bx += bw(b) + 10; });
    } };
}
function arrange(p, f, face, st) {
    const ui = f.v.ui, n = st.list.length, foot = p.h - 104;
    face.room(p, 'g');
    face.sub(p, 'Your sets');
    face.list(p, 'sets', st.list.map((s, i) => row(p, 'set' + i, s.name, say(s.tiles.length === 1 ? '{0} value' : '{0} values', s.tiles.length) + (i === st.sel ? ', ' + tr('shown now') : ''), [{ key: 'up' + i, icon: 'up', off: i === 0, run: () => st.move(i, -1) }, { key: 'dn' + i, icon: 'low', off: i === n - 1, run: () => st.move(i, 1) },
        { key: 'ren' + i, text: 'Rename', run: () => { ui.cname = { i: i, text: s.name }; } }, { key: 'val' + i, text: 'Values', run: () => { ui.cedit = i; } }, { key: 'del' + i, text: asks(i) ? 'Tap again' : 'Delete', off: n < 2, run: twice(i, () => st.remove(i)) }])), { bottom: foot - 16 });
    p.pills(72, foot, [{ key: 'new', text: 'New set', off: n >= CKS.MAX_SETS, run: () => { const k = st.add(); if (k >= 0) ui.cedit = k; } }, { key: 'ready', text: asks('ready') ? 'Tap again' : 'Restore the ready sets', quiet: true, run: twice('ready', () => st.restore()) }]);
}
/** The values of a set: the ones in it at the left in their order, all the others at the right. */
function editor(p, f, face, st) {
    const m = f.v, i = m.ui.cedit, set = st.list[i], l = set.tiles, main = l.filter((k) => MAIN.indexOf(k) >= 0)[0] || l.filter((k) => PICTURE.indexOf(k) < 0)[0];
    face.room(p, 'g');
    face.sub(p, say('Values of {0}', set.name), { right: [{ key: 'rename', text: 'Rename', icon: 'pen', run: () => { m.ui.cname = { i: i, text: set.name }; } }] });
    const swap = (k, d) => () => { const q = l.slice(), a = q.indexOf(k), t = q[a + d]; q[a + d] = k; q[a] = t; if (CKS.layout(q).length === q.length) st.setTiles(i, q); };
    const can = (a, d) => { const q = l.slice(); if (a + d < 0 || a + d >= q.length) return false; const t = q[a + d]; q[a + d] = q[a]; q[a] = t; return CKS.layout(q).length === q.length; };
    const half = 868, big = (k) => (k === main ? 'Stands large' : PICTURE.indexOf(k) >= 0 ? 'Drawn' : k === 'rpm' || k === 'boost' ? 'With its bar' : null);
    face.list(p, 'in', l.length ? l.map((k, a) => row(p, 'in' + k, CKS.BY[k].name, big(k), [{ key: 'u|' + k, icon: 'up', off: !can(a, -1), run: swap(k, -1) }, { key: 'd|' + k, icon: 'low', off: !can(a, 1), run: swap(k, 1) }, { key: 'x|' + k, icon: 'minus', run: () => st.take(i, k) }])) : [face.words(p, 'noin', 'Nothing in this set yet. Tap a value at the right to put it in.', half)], { x: 72, w: half, gap: 12 });
    const rest = CKS.TILES.filter((t) => l.indexOf(t.key) < 0), fits = rest.filter((t) => CKS.fits(l, t.key));
    face.list(p, 'out', fits.length ? fits.map((t) => { const q = PICTURE.indexOf(t.key) < 0 ? spec(p, m, t.key) : null; return line(p, { key: 'add|' + t.key, name: t.name, sub: q ? (q.value === '--' ? 'No value from this car yet' : null) : 'Drawn, takes the room of two', big: q && q.value !== '--' ? q.value + (q.unit ? ' ' + q.unit : '') : '+', run: () => st.insert(i, t.key) }, half); }) : [face.words(p, 'noout', 'The set is full: take one out with the minus to make room.', half)], { x: 72 + half + 40, w: half, gap: 12 });
}
function rename(p, f, face, st) {
    const ui = f.v.ui, e = ui.cname;
    face.typing(p, { title: 'Rename', text: e.text, max: CKS.NAME_MAX, hint: 'The name of this set', moving: f.st.moving, onKey: (k) => { e.text = UI.keyPress(e.text, /^[A-Z]$/.test(k) && /\S$/.test(e.text) ? k.toLowerCase() : k, CKS.NAME_MAX); }, right: [{ key: 'save', text: 'Save', icon: 'check', chip: true, on: true, run: () => { st.rename(e.i, e.text); ui.cname = null; } }] });
}

module.exports = { Cockpit: cockpit };
