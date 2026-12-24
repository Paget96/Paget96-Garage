// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Video's pages: pure drawing from the state, no car wiring, so the same code draws the head unit's screen and the
 * pictures on a PC.
 *
 *   draw(cv, S, V, t, act)
 *     S:   { pic(l): a link's own picture or null (thumbs.js), links (model.Links), status, statusColor, demo, now, date (the head unit's, else now), settings, park: 'parked' | 'driving' | 'unknown',
 *            phone: { address, on, why }, added: { ok, why, name, at } | null,
 *            warn, remind: a dialog of Video while driving is open (the warning before it goes on, the drive's reminder)
 *            player: { ready, why, id, active, state, at, dur, live, says, vw, vh (the picture's size),
 *                      wait: on its way (the ring turns), waited: for how many seconds }, report,
 *            over: false while the controls are hidden over a playing picture (the whole screen), else they show
 *            yt: { ready, busy, why, query, searched, list } (the YouTube page: what the last search found) }
 *     V:   { page: 'main' | 'help' | 'settings' | 'video' | 'type', tab, filter, more, found (the page of the videos found), sel, topic, ask,
 *            typed: { text, caps, sym, why, mode } (the address typed on the screen; mode 'search': YouTube's words) }
 *     act: { tab(i), help(), settings(), back(), topic(i), set(k, v), demoOff(), filter(name), more(d), open(id), close(),
 *            fav(id), remove(id), play(id), skip(s), step(id, d), type(tab), typeKey(k), typeCaps(), typeSym(), typeSave(), typeCancel(),
 *            search(), saveFound(id), over() (a tap on the picture: the controls again), shape('fill' | 'fit'),
 *            warnYes(), warnNo(), reminded() }
 *     t:   seconds, for the illustrations
 *
 * The picture shows only while parked; while driving the sound goes on and the page says the picture comes back when
 * the car stands. With Settings, Video while driving on (off by default, and only after its warning was accepted) it also
 * shows while the car moves, for the passengers; each drive then starts with a reminder (owner, 2026-12-23).
 */
const UI = (function () { try { return require('./garage_ui'); } catch (e) { return require('../../lib/ui'); } })();
const UNITS = (function () { try { return require('./garage_units'); } catch (e) { return require('../../lib/units'); } })();
const QR = (function () { try { return require('./garage_qr'); } catch (e) { return require('../../lib/qr'); } })();
const M = require('./model');
const C = UI.C, T = UI.CONTENT_TOP, L = UI.MARGIN, R = UI.W - UI.MARGIN;
const TITLE = 'VIDEO';
const TABS = ['My links', 'Add a link', 'YouTube'];
const lit = { literal: true }, right = { align: 'right', literal: true }, mid = { align: 'center', literal: true };
const PER_PAGE = 8, FOUND_PAGE = 6;

/* ---------- the pictures in place of a video's own (the player draws the real one) ---------- */

const SKY = [['#2b1d4f', '#f08a4b', '#1c1330', '#2c1b45'], ['#0d3b66', '#8fd3f4', '#0b2b3d', '#14506b'], ['#06121f', '#1f4e79', '#040b12', '#0c2438'],
    ['#5b2333', '#f7c59f', '#2a1018', '#4a1a28'], ['#12372a', '#b5d99c', '#0a2018', '#1b4d38']];
const hash = (s) => { let h = 7; String(s).split('').forEach((c) => { h = (h * 31 + c.charCodeAt(0)) % 9973; }); return h; };
/** Sky, sun and two hills: few shapes, so a page of tiles stays cheap. */
function scene(cv, x, y, w, h, n) {
    const s = SKY[n % SKY.length], st = 12;
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    for (let i = 0; i < st; i++) { const a = Math.round(h * i / st); cv.fillRect(x, y + a, w, Math.ceil(h / st) + 1, UI.mix(s[0], s[1], i / st)); }
    const sx = x + w * (n % 2 ? 0.78 : 0.2), sy = y + h * 0.5;
    cv.circle(sx, sy, h * 0.14, UI.withAlpha('#ffe9c4', 0.2));
    cv.circle(sx, sy, h * 0.08, UI.withAlpha('#ffe9c4', 0.95));
    cv.fillRect(x, y + Math.round(h * 0.62), w, h - Math.round(h * 0.62), s[3]);
    cv.fillRect(x, y + Math.round(h * 0.8), w, h - Math.round(h * 0.8), s[2]);
}
/** The video's own picture, whole, on its own dark colour, or the drawn scene until it is there (S.pic, thumbs.js). */
function picture(cv, x, y, w, h, l, S) {
    const im = S.pic ? S.pic(l) : null;
    if (!im) { scene(cv, x, y, w, h, hash(l.id + l.url)); return; }
    const k = Math.min(w / im.w, h / im.h), dw = im.w * k, dh = im.h * k;
    if (dw < w - 1 || dh < h - 1) cv.fillRect(x, y, w, h, im.back);
    if (cv.image) cv.image(im.image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    else if (cv.drawImage && im.data) cv.drawImage(im.data, im.w, im.h, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}
function playMark(cv, x, y, r) {
    cv.circle(x, y, r, UI.withAlpha('#000000', 0.45));
    cv.fill([[x - r * 0.3, y - r * 0.45], [x - r * 0.3, y + r * 0.45], [x + r * 0.5, y]], '#ffffff');
}
/** A five pointed star, for a favourite. */
function star(cv, x, y, r, c) {
    // five convex kites round the centre: a fill of the concave outline is not drawn the same by every renderer
    const pt = (i, q) => { const a = -Math.PI / 2 + i * Math.PI / 5; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; };
    for (let k = 0; k < 5; k++) cv.fill([[x, y], pt(k * 2 - 1, r * 0.45), pt(k * 2, r), pt(k * 2 + 1, r * 0.45)], c);
}
function badge(cv, x, y, s, red) {
    const w = cv.textWidth(s, 15, lit) + 18;
    cv.roundRect(x - w, y, w, 24, 6, red ? '#b3261e' : UI.withAlpha('#000000', 0.7));
    cv.text(s, x - w / 2, y + 18, 15, '#ffffff', mid);
}

/* ---------- My links ---------- */

/**
 * What stands under a tile's picture: the whole name (never cut, on as many lines as it needs) and its source under the
 * last of them. { name: its lines, first, label: where they stand, h: how high it all is }.
 */
function under(cv, l, w) {
    const f = UI.fitLines(cv, l.name, 20, lit, w - 36), n = f.lines.length, first = n > 1 ? 19 : 26, label = first + (n - 1) * f.pitch + (n > 1 ? 23 : 26);
    // one word wider than the tile has no place to break: its line is drawn smaller
    const wide = Math.max.apply(null, f.lines.map((s) => cv.textWidth(s, f.size, lit)));
    if (wide > w - 36) f.size = f.size * (w - 36) / wide;
    const from = UI.fitLines(cv, l.label, 16, lit, w - 36);
    return { name: f, from: from, first: first, label: label, h: label + 13 + (from.lines.length - 1) * from.pitch };
}
/** The tiles of a page, four in a row; the pictures of one row are equally high, whatever the names under them need. */
function tiles(cv, list, y, w, h, g, S, act) {
    for (let r = 0; r * 4 < list.length; r++) {
        const row = list.slice(r * 4, r * 4 + 4), feet = row.map((l) => under(cv, l, w)), foot = Math.max.apply(null, feet.map((f) => f.h));
        row.forEach((l, i) => tile(cv, L + i * (w + g), y + r * (h + g), w, h, l, S, act, feet[i], foot));
    }
}
function tile(cv, x, y, w, h, l, S, act, u, foot) {
    const ph = Math.max(40, h - foot);
    UI.card(cv, x, y, w, h, '');
    picture(cv, x + 10, y + 10, w - 20, ph - 10, l, S);
    playMark(cv, x + w / 2, y + 5 + ph / 2, 22);
    if (l.live) badge(cv, x + w - 18, y + ph - 32, 'LIVE', true);
    else if (l.dur) badge(cv, x + w - 18, y + ph - 32, M.fmtTime(l.dur));
    if (!l.live && l.dur && l.pos) {
        cv.roundRect(x + 10, y + ph - 4, w - 20, 4, 2, UI.withAlpha('#ffffff', 0.3));
        cv.roundRect(x + 10, y + ph - 4, Math.max(4, (w - 20) * M.clamp(l.pos / l.dur, 0, 1)), 4, 2, C.accent);
    }
    if (l.fav) star(cv, x + 32, y + 32, 11, C.amber);
    u.name.lines.forEach((s, i) => cv.text(s, x + 18, y + ph + u.first + i * u.name.pitch, u.name.size, C.text, lit));
    u.from.lines.forEach((s, i) => cv.text(s, x + 18, y + ph + u.label + i * u.from.pitch, u.from.size, C.dim, lit));
    if (cv.target) cv.target(x, y, w, h, () => act.open(l.id), 'vlink|' + l.id);
}
/** One video as a row: its picture (16:9, whole), beside it the whole name and the channel. */
function row(cv, x, y, w, h, l, S, act) {
    UI.card(cv, x, y, w, h, '');
    const ph = Math.round(h - 8), pw = Math.round(ph * 16 / 9), tx = x + 4 + pw + 18, tw = x + w - 14 - tx;
    picture(cv, x + 4, y + 4, pw, ph, l, S);
    playMark(cv, x + 4 + pw / 2, y + 4 + ph / 2, 18);
    if (l.live) badge(cv, x + pw - 4, y + ph - 26, 'LIVE', true);
    else if (l.dur) badge(cv, x + pw - 4, y + ph - 26, M.fmtTime(l.dur));
    if (!l.live && l.dur && l.pos) {
        cv.roundRect(x + 4, y + ph, pw, 4, 2, UI.withAlpha('#ffffff', 0.3));
        cv.roundRect(x + 4, y + ph, Math.max(4, pw * M.clamp(l.pos / l.dur, 0, 1)), 4, 2, C.accent);
    }
    if (l.fav) star(cv, x + 22, y + 22, 10, C.amber);
    const n = UI.fitLines(cv, l.name, 20, lit, tw), from = UI.fitLines(cv, l.label, 16, lit, tw);
    // in the middle of the row's height, the name and the channel as one block
    const all = n.lines.length * n.pitch + 4 + from.lines.length * from.pitch;
    let ty = y + Math.max(6, (h - all) / 2) + n.pitch - 5;
    n.lines.forEach((s) => { cv.text(s, tx, ty, n.size, C.text, lit); ty += n.pitch; });
    ty += 2;
    from.lines.forEach((s) => { cv.text(s, tx, ty, from.size, C.dim, lit); ty += from.pitch; });
    if (cv.target) cv.target(x, y, w, h, () => act.open(l.id), 'vlink|' + l.id);
}
/** The page of the videos found that shows. */
function foundAt(S, V) { return M.clamp(V.found || 0, 0, Math.max(0, Math.ceil(((S.yt && S.yt.list) || []).length / FOUND_PAGE) - 1)); }
function pageLinks(cv, S, V, act) {
    const fs = S.links.filters(), f = fs.indexOf(V.filter) >= 0 ? V.filter : 'All', list = S.links.shown(f);
    const n = f === M.USB_FILTER ? list.length : S.links.list.length;
    const count = f === M.USB_FILTER ? (n === 1 ? '1 video on the USB stick' : n + ' videos on the USB stick') : (n === 1 ? '1 link, kept in the car' : n + ' links, kept in the car');
    if (fs.length > 1) UI.textTabs(cv, L, T, Math.min(R - L - 24 - Math.ceil(cv.textWidth(count, 18, right)), fs.length * 150), fs, fs.indexOf(f), (i) => act.filter(fs[i]), 'vf');
    cv.text(count, R, T + 28, 18, C.dim, right);
    if (!list.length) {
        const h = UI.hh() - 58;
        UI.card(cv, L, T + 58, R - L, h, 'No links yet');
        cv.text('Open Add a link and scan its code with your phone.', L + (R - L) / 2, T + 58 + h / 2, 22, C.text, mid);
        cv.text('Video files, live streams, whole lists and YouTube. They stay in the car.', L + (R - L) / 2, T + 58 + h / 2 + 34, 18, C.dim, mid);
        UI.button(cv, L + (R - L) / 2 - 80, T + 58 + h / 2 + 70, 'Add a link', () => act.tab(1), { filled: true, key: 'vadd' });
        return;
    }
    const pages = Math.ceil(list.length / PER_PAGE), p = M.clamp(V.more || 0, 0, pages - 1), shown = list.slice(p * PER_PAGE, p * PER_PAGE + PER_PAGE);
    const cols = 4, g = 14, top = T + 58, h = (UI.hh() - 58 - 14) / 2, w = (R - L - g * (cols - 1)) / cols;
    // long names (a YouTube video's) leave a tile no room for its picture: the page is then rows, the names beside the pictures
    if (shown.some((l) => under(cv, l, w).name.lines.length > 2)) {
        const rh = (UI.hh() - 58 - 3 * 8) / 4, rw = (R - L - g) / 2;
        shown.forEach((l, i) => row(cv, L + (i % 2) * (rw + g), top + Math.floor(i / 2) * (rh + 8), rw, rh, l, S, act));
    } else tiles(cv, shown, top, w, h, g, S, act);
    if (pages > 1) {
        const by = T + 6;
        if (p > 0) UI.button(cv, R - 420, by, 'Back', () => act.more(-1), { key: 'vprev' });
        cv.text((p + 1) + ' of ' + pages, R - 300, by + 30, 17, C.dim, lit);
        if (p < pages - 1) UI.button(cv, R - 220, by, 'More', () => act.more(1), { key: 'vnext' });
    }
}

/** The links or videos whose pictures the page shows, in its order. */
function onPage(S, V) {
    if (V.page === 'video') { const l = S.links.get(V.sel); return l ? [l] : []; }
    if (V.page !== 'main' || V.tab === 1) return [];
    if (V.tab === 2) { const p = foundAt(S, V); return (S.yt && !S.yt.busy && !S.yt.why && S.yt.list || []).slice(p * FOUND_PAGE, p * FOUND_PAGE + FOUND_PAGE); }
    const fs = S.links.filters(), list = S.links.shown(fs.indexOf(V.filter) >= 0 ? V.filter : 'All');
    const p = M.clamp(V.more || 0, 0, Math.max(0, Math.ceil(list.length / PER_PAGE) - 1));
    return list.slice(p * PER_PAGE, p * PER_PAGE + PER_PAGE);
}

/* ---------- Add a link ---------- */

function pageAdd(cv, S, V, act, t) {
    const h = UI.hh(), lw = UI.pw(430), x = L + lw + 14, w = R - x;
    UI.card(cv, L, T, lw, h, 'Scan with your phone', { info: INFO.phone });
    const a = S.phone && S.phone.address;
    if (a) {
        const q = QR.encode(a, { ecl: 'M' }), px = Math.max(2, Math.min(Math.floor((h - 120) / (q.size + 8)), Math.floor((lw - 40) / (q.size + 8)))), qw = (q.size + 8) * px;   // inside the card, 20 px each side
        cv.roundRect(L + (lw - qw) / 2, T + 54, qw, qw, 12, '#ffffff');
        QR.draw(cv, q, L + (lw - qw) / 2, T + 54, px, { light: null });   // its quiet zone is the plate's edge
        cv.text('phone and car on the same Wi-Fi', L + lw / 2, T + h - 20, 17, C.dim, mid);
    } else {
        UI.fitText(cv, (S.phone && S.phone.why) || 'The car has no local network now.', L + 22, T + 110, 20, C.text, lit, lw - 44);
        UI.fitText(cv, 'Connect the car to Wi-Fi or a phone\'s hotspot, then open this page again.', L + 22, T + 180, 17, C.dim, lit, lw - 44);
        UI.fitText(cv, 'Or type the link on this screen: Type the link.', L + 22, T + 214, 17, C.dim, lit, lw - 44);
    }
    UI.card(cv, x, T, w, h, 'What plays', { info: INFO.kinds });
    const rows = [['YouTube', 'a video, a playlist or a channel'], ['Video files', 'MP4, MKV, WebM, from a link or a USB stick'], ['Live streams', 'm3u8'],
        ['Whole lists', 'm3u, each entry its own video']];
    // the rows share the room over the action row at the card's foot
    const RS = Math.max(40, Math.min(54, (h - 66 - 24 - 82) / 5));
    rows.forEach((r, i) => {
        cv.circle(x + 32, T + 82 + i * RS, 6, C.green);
        cv.text(r[0], x + 50, T + 89 + i * RS, 20, C.text, lit);
        cv.text(r[1], x + 230, T + 89 + i * RS, 17, C.dim, lit);
    });
    cv.circle(x + 32, T + 82 + 4 * RS, 6, C.red);
    UI.fitText(cv, 'Netflix, HBO, Disney+, Prime and other protected services do not play.', x + 50, T + 89 + 4 * RS, 17, C.dim, lit, w - 74);
    // without a phone: the address typed on the screen
    const tb = Math.ceil(cv.textWidth('Type the link', 17, { font: 'label' })) + 48;
    UI.button(cv, x + w - 20 - tb, T + h - 66, 'Type the link', () => act.type(1), { key: 'vtype' });
    const ad = S.added;
    if (ad && S.now - ad.at < 20000) {
        const col = ad.ok ? C.green : C.amber, nw = w - 44 - tb - 14;
        // as high as its lines need, on the button's line, the words in its middle
        const said = ad.ok ? 'Saved: ' + ad.name : ad.why, fl = UI.fitLines(cv, said, 18, lit, nw - 36), more = (fl.lines.length - 1) * fl.pitch, nh = Math.max(52, 28 + more);
        cv.roundRect(x + 22, T + h - 18 - nh, nw, nh, 10, UI.withAlpha(col, 0.18));
        UI.fitText(cv, said, x + 40, T + h - 18 - nh / 2 - more / 2 + 6, 18, C.text, lit, nw - 36);
    }
}

/* ---------- YouTube: a search without signing in ---------- */

function note(cv, x, y, w, h, title, a, b) {
    UI.card(cv, x, y, w, h, title);
    UI.fitText(cv, a, x + w / 2, y + h / 2, 22, C.text, mid, w - 60);
    if (b) UI.fitText(cv, b, x + w / 2, y + h / 2 + 34, 18, C.dim, mid, w - 60);
}
function pageYouTube(cv, S, V, act) {
    const y = S.yt || {}, on = !!y.ready, w = R - L, sw = 170, fw = w - sw - 14 - 230, words = y.query || '';
    cv.roundRect(L, T, fw, 46, 12, UI.withAlpha(C.text, 0.08));
    // without the YouTube part there is nothing to search with: the field then takes a YouTube link, so it is never dead
    const run = on ? act.search : () => act.type(2);
    UI.fitText(cv, words || (on ? 'Search YouTube' : 'Type a YouTube link'), L + 20, T + 31, 22, words ? C.text : C.dim, lit, fw - 40);
    if (cv.target) cv.target(L, T, fw, 46, run, 'vysfield', 12);
    UI.button(cv, L + fw + 14, T, on ? 'Search' : 'Type a link', run, { filled: true, key: 'vysearch', disabled: on && !!y.busy });
    const list = y.list || [], pages = on && !y.busy && !y.why ? Math.ceil(list.length / FOUND_PAGE) : 0, p = foundAt(S, V);
    if (pages > 1) {
        // the next videos found, at the right end: Back keeps its place while there is nothing before
        const wide = (t) => Math.ceil(cv.textWidth(UI.litText(t), 17, { font: 'label' })) + 48, x = R - wide('More');   // as UI.button() makes them
        UI.button(cv, x, T, 'More', () => act.more(1), { key: 'vynext', disabled: p >= pages - 1 });
        UI.button(cv, x - 10 - wide('Back'), T, 'Back', () => act.more(-1), { key: 'vyprev', disabled: p < 1 });
    } else UI.fitText(cv, 'without signing in', R, T + 30, 17, C.dim, right, 220);
    const top = T + 58, h = UI.hh() - 58;
    if (!on) {
        note(cv, L, top, w, h, 'YouTube', 'YouTube search needs the Garage player, installed with Video from the MGU Store.', 'A YouTube link can be kept already: type it above, or send it from your phone in Add a link.');
        return;
    }
    if (y.busy) {
        note(cv, L, top, w, h, 'YouTube', 'Looking on YouTube...', y.waited > 1 ? y.waited + ' s' : null);
        spinner(cv, L + w / 2, top + h / 2 - 66, 26, S.now, C.text);
        return;
    }
    if (y.why) { note(cv, L, top, w, h, 'YouTube', y.why, null); return; }
    if (!list.length) {
        note(cv, L, top, w, h, 'YouTube', y.searched ? 'Nothing found for "' + words + '".' : 'Tap Search and type what to look for.',
            'Nothing is signed in, and a video is kept in My links only when you save it.');
        return;
    }
    // two columns of rows, the picture whole on the left and the name beside it: a YouTube name is long
    const g = 14, tw = (w - g) / 2, th = (h - 2 * 10) / 3;
    list.slice(p * FOUND_PAGE, p * FOUND_PAGE + FOUND_PAGE).forEach((l, i) => row(cv, L + (i % 2) * (tw + g), top + Math.floor(i / 2) * (th + 10), tw, th, l, S, act));
}

/* ---------- Type a link: the keyboard on the car's screen, for the touch screen and the iDrive controller ---------- */

// the head unit gives an app no keyboard of its own; these rows hold what an address needs
const KEYS = { letters: ['1234567890', 'qwertyuiop', 'asdfghjkl-', 'zxcvbnm_'], symbols: ['1234567890', '-_.:/?=&%#', '~+@!,;*$\'', '()[]|^'] };
const PIECES = ['https://', 'www.', 'youtu.be/', '.com', '.', '/', ':', '?', '=', '&'];
const KH = 50, KG = 8;
/** The end of a long address, where the typing is: '...' and as much of the end as fits. */
const raw = Object.assign({ raw: true }, lit);   // what is typed, never turned into the language
function tailFit(cv, s, size, w) {
    if (cv.textWidth(s, size, raw) <= w) return s;
    let lo = 0, hi = s.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cv.textWidth('...' + s.slice(m), size, raw) <= w) hi = m; else lo = m + 1; }
    return '...' + s.slice(lo);
}
function key(cv, x, y, w, label, run, k, on) {
    cv.roundRect(x, y, w, KH, 10, on ? C.accent : UI.withAlpha(C.text, 0.12));
    // a letter and a piece of an address are typed as they stand, in every language
    const typed = label.length === 1 || PIECES.indexOf(label) >= 0;
    cv.text(label, x + w / 2, y + 33, label.length > 2 ? 18 : 22, on ? '#ffffff' : C.text, typed ? Object.assign({ raw: true }, mid) : mid);
    if (cv.target) cv.target(x, y, w, KH, run, k, 10);
}
/** The verdict under the field: what the typed address is, or why it is not kept. */
function typedSays(text, why, mode) {
    if (why) return [why, C.amber];
    if (mode === 'search') return ['Words to look for on YouTube. Nothing is signed in.', C.dim];
    if (!text) return ['For example example.com/video.mp4 or youtu.be/... Upper case with ABC.', C.dim];
    const k = M.kindOf(text), no = M.refusal(k);
    if (k.kind === 'bad') return ['Not a whole address yet.', C.dim];
    if (no) return [no, C.red];
    return ['Kept as: ' + k.label, C.green];
}
function pageType(cv, S, V, act) {
    const e = V.typed || { text: '' }, w = R - L, wide = (t) => Math.ceil(cv.textWidth(UI.litText(t), 17, { font: 'label' })) + 48;   // as UI.button() makes them
    // the two buttons end on the right margin in every language, the field has the rest
    const bw = wide('Cancel') + 12 + wide(e.mode === 'search' ? 'Search' : 'Save'), fw = w - bw - 14;
    cv.roundRect(L, T, fw, 56, 12, UI.withAlpha(C.text, 0.08));
    cv.strokeRoundRect(L, T, fw, 56, 12, 1.5, C.accent);
    const shown = tailFit(cv, e.text, 24, fw - 44), tw = e.text ? cv.textWidth(shown, 24, raw) : 0;
    if (e.text) cv.text(shown, L + 20, T + 37, 24, C.text, raw);
    cv.fillRect(L + 22 + tw, T + 13, 2, 30, C.accent);
    let bx = L + fw + 14;
    bx += UI.button(cv, bx, T + 2, 'Cancel', act.typeCancel, { key: 'vtcancel' }) + 12;
    const search = e.mode === 'search';
    UI.button(cv, bx, T + 2, search ? 'Search' : 'Save', act.typeSave, { filled: true, key: 'vtsave', disabled: !e.text });
    const say = typedSays(e.text, e.why, e.mode);
    UI.fitText(cv, say[0], L + 4, T + 88, 18, say[1], lit, w - 8);
    const rows = KEYS[e.sym ? 'symbols' : 'letters'], kw = Math.min(120, Math.floor((w - 11 * KG) / 12)), top = T + 104;
    rows.forEach((row, r) => {
        const y = top + r * (KH + KG), cells = row.split(''), last = r === rows.length - 1, n = cells.length + (last ? 2 : 0);
        let x = L + (w - (n * (kw + KG) - KG + (last ? kw : 0))) / 2;
        if (last) { key(cv, x, y, kw * 1.5, e.sym ? 'abc' : '#+=', act.typeSym, 'vtsym'); x += kw * 1.5 + KG; }
        cells.forEach((ch) => {
            const c = e.caps && !e.sym ? ch.toUpperCase() : ch;
            key(cv, x, y, kw, c, () => act.typeKey(c), 'vtk|' + ch);
            x += kw + KG;
        });
        if (last) key(cv, x, y, kw * 1.5, 'delete', () => act.typeKey('del'), 'vtdel');
    });
    // the pieces every address has, and upper case for the letters (YouTube's names mix both)
    const y = top + rows.length * (KH + KG), pw = Math.floor((w - (PIECES.length + 1) * KG) / (PIECES.length + 2));
    let x = L;
    key(cv, x, y, pw * 2, 'ABC', act.typeCaps, 'vtcaps', !!e.caps && !e.sym); x += pw * 2 + KG;
    // a search has words: one wide space key in place of the pieces of an address
    if (search) { key(cv, x, y, R - x, 'space', () => act.typeKey(' '), 'vtp|space'); return; }
    PIECES.forEach((p) => { key(cv, x, y, pw, p, () => act.typeKey(p), 'vtp|' + p); x += pw + KG; });
}

/* ---------- one link: play it, the picture parked or as the user set it ---------- */

const SKIP = 10;
/** Is the player busy with this link (playing, paused, waiting), so its place and time are the player's. */
const playing = (S, l) => !!(S.player && S.player.id === l.id && S.player.active);
function controls(cv, x, y, w, l, S, col) {
    const on = playing(S, l), live = on ? S.player.live : l.live, dur = live ? 0 : (on && S.player.dur) || l.dur || 0;
    // while its address is looked for the player knows neither its place nor its length: the link's own
    const pos = Math.min(on && S.player.state !== 'finding' ? S.player.at : (l.pos || 0), dur || Infinity), f = dur ? pos / dur : 0;
    // (over the picture the page is dark by day too: in the black look the bar is then white, not the day's deep ink)
    const hi = col && UI.look.black ? col : C.accent;
    cv.roundRect(x, y, w, 6, 3, UI.withAlpha(col || C.text, 0.25));
    if (dur) { cv.roundRect(x, y, Math.max(6, w * f), 6, 3, hi); cv.circle(x + w * f, y + 3, 10, hi); }
    cv.text(live ? 'LIVE' : M.fmtTime(pos), x, y + 38, 18, live ? C.red : (col || C.text), lit);
    if (dur) cv.text(M.fmtTime(dur), x + w, y + 38, 18, col || C.dim, right);
}
/**
 * Previous, back 10 s, play or pause, on 10 s, next: one row centred on cx, as on the page pictures. Without the player
 * the row is there at 40 % and nothing in it can be pressed; a live stream has no -10 and +10.
 */
function transport(cv, cx, cy, S, l, act, col) {
    col = col || C.text;
    const ready = !!(S.player && S.player.ready), on = playing(S, l), live = on ? S.player.live : l.live;
    const paused = !on || S.player.state !== 'playing', g = 116;
    const at = (k, x, run, ok) => { if (ok && cv.target) cv.target(x - 40, cy - 32, 80, 64, run, k, 12); };
    if (!ready && cv.alpha) cv.alpha(0.4);
    let x = cx - 2 * g;
    cv.fillRect(x - 17, cy - 17, 5, 34, col); cv.fill([[x + 15, cy - 17], [x + 15, cy + 17], [x - 10, cy]], col);
    at('vprevl', x, () => act.step(l.id, -1), ready);
    x = cx - g;
    cv.text('-' + SKIP, x, cy + 8, 22, live ? UI.withAlpha(col, 0.35) : col, mid);
    at('vbk10', x, () => act.skip(-SKIP), ready && !live);
    cv.circle(cx, cy, 32, UI.withAlpha(col, 0.16));
    if (on && S.player.wait) spinner(cv, cx, cy, 24, S.now, col);
    else if (paused) cv.fill([[cx - 11, cy - 18], [cx - 11, cy + 18], [cx + 19, cy]], col);
    else { cv.roundRect(cx - 15, cy - 17, 10, 34, 3, col); cv.roundRect(cx + 5, cy - 17, 10, 34, 3, col); }
    at('vpp', cx, () => act.play(l.id), ready);
    x = cx + g;
    cv.text('+' + SKIP, x, cy + 8, 22, live ? UI.withAlpha(col, 0.35) : col, mid);
    at('vfw10', x, () => act.skip(SKIP), ready && !live);
    x = cx + 2 * g;
    cv.fill([[x - 15, cy - 17], [x - 15, cy + 17], [x + 10, cy]], col); cv.fillRect(x + 12, cy - 17, 5, 34, col);
    at('vnextl', x, () => act.step(l.id, 1), ready);
    if (!ready && cv.alpha) cv.alpha(1);
}
/** The ring that turns while something is on its way; t: ms. */
function spinner(cv, x, y, r, t, col) {
    const a = (t % 1200) * 0.3, k = Math.max(3, r * 0.14);
    cv.arc(x, y, r - k, r, 0, 360, UI.withAlpha(col, 0.18));
    // (the black look: the ambient light on a page, white over the picture, which is dark by day too)
    cv.arc(x, y, r - k, r, a, a + 90, !UI.look.black ? C.accent : col === '#ffffff' ? col : UI.amb(1, true), { round: true });
}
/** May the picture show: parked, or Video while driving on (a car that sends no speed counts as moving). */
const shows = (S) => S.park === 'parked' || S.settings.moving === true;
/** What the page says under the name: the player's own state first, then the park check, then where it continues. */
function says(S, l) {
    if (!S.player.ready) return S.player.why;
    if (playing(S, l) && S.player.says) return S.player.says;
    if (!shows(S) && S.park === 'driving') return 'The picture comes back when you park.';
    if (!shows(S)) return 'The car sends no speed now: sound only, to be safe.';
    if (!playing(S, l) && S.settings.resume !== false && S.links.resumeAt(l.id)) return 'Continues at ' + M.fmtTime(l.pos) + '.';
    return '';
}
/**
 * The app's whole area on the screen, in the page's px: from the screen's left edge (the side menu's room too, which stands
 * left of the page's x 0) to its right one, and from under the car's own strip to the bottom. free: from where a target of
 * ours gets its taps (left of it is the car's back arrow column, where a tap is the car's Back). The strip itself is BMW's:
 * it is drawn over every app, with the warnings and the camera, and nothing here tries to cover it.
 */
function area(cv) {
    const rail = UI.railOn(cv), b = (rail && UI.look.bare) || {}, h = UI.H + Math.max(0, Math.floor(Number(cv.extra) || 0));
    if (!rail) return { x: 0, y: 0, w: UI.W, h: h, free: 0, top: 0 };
    // the menu's room as the kit placed it (a folded menu on the whole-screen page keeps the open one's place)
    const x = -Math.max(UI.railW(), Math.round((b.rail || 0) / UI.ZOOM)) - (b.hmiBack ? 4 : 0), y = UI.RAIL_TOP - 5;
    return { x: x, y: y, w: UI.W - x, h: h + 5 - y, free: b.hmiBack ? 0 : Math.ceil(84 / (cv.__zk || 1)), top: y };
}
/** Where the video goes in the area a: its shape is w to h. fill: over all of a, what does not fit cut off evenly. */
function placed(a, w, h, fill) {
    if (!(w > 0 && h > 0)) return { x: a.x, y: a.y, w: a.w, h: a.h };
    const k = fill ? Math.max(a.w / w, a.h / h) : Math.min(a.w / w, a.h / h);
    return { x: a.x + (a.w - w * k) / 2, y: a.y + (a.h - h * k) / 2, w: w * k, h: h * k };
}
/** The same picture either way (its shape is the area's, or not known yet): there is nothing to choose. */
const sameShape = (a, w, h) => !(w > 0 && h > 0) || Math.abs(w / h / (a.w / a.h) - 1) < 0.02;
/**
 * The picture over the app's whole area: playing or paused, and parked or with Video while driving on. The renderer draws
 * the player's frames (UI.video); the name, the back arrow and the controls are over it, on a shade at the top and the
 * bottom, and go a few seconds after the last touch while it plays. A tap anywhere brings them back.
 */
function pageFull(cv, S, V, act) {
    const l = S.links.get(V.sel), a = area(cv), white = '#ffffff', p = S.player, fill = S.settings.shape !== 'fit';
    const x1 = a.x + a.w, y1 = a.y + a.h, cx = a.x + a.w / 2, inL = a.x + Math.max(L, a.free + 16), inR = x1 - L;
    cv.fillRect(a.x, 0, a.w + 4, y1 + 24, '#000000');
    // the demo has no player: its own picture stands in for the video
    const vw = S.demo ? 1280 : p.vw, vh = S.demo ? 720 : p.vh, q = placed(a, vw, vh, fill), clip = fill && cv.clip && cv.noclip;
    if (clip) cv.clip(a.x, a.y, a.w + 4, a.h + 24);
    let drawn = true;
    if (S.demo) scene(cv, q.x, q.y, q.w, q.h, hash(l.id + l.url));
    else if (p.file) drawn = UI.video(cv, q.x, q.y, q.w, q.h, 0);
    if (clip) cv.noclip();
    if (!drawn) UI.fitText(cv, 'The picture needs the Garage renderer: Settings, Renderer, Garage GPU. The sound goes on.', cx, a.y + a.h / 2, 22, white, mid, a.w - 160);
    // on its way, or not coming: the video's own picture, darkened, so it is plain which one
    if (!S.demo && !p.file && S.pic && S.pic(l)) { picture(cv, a.x, a.y, a.w, a.h, l, S); cv.fillRect(a.x, a.y, a.w, a.h, UI.withAlpha('#000000', 0.62)); }
    if (S.over === false) { if (cv.target) cv.target(a.x, a.y, a.w, a.h, () => act.over(), 'vfover'); return; }
    for (let i = 0; i < 6; i++) cv.fillRect(a.x, a.y + i * 14, a.w + 4, 14, UI.withAlpha('#000000', 0.5 - i * 0.08));
    cv.fillRect(a.x, y1, a.w + 4, 24, UI.withAlpha('#000000', 0.62));
    for (let i = 0; i < 8; i++) cv.fillRect(a.x, y1 - (i + 1) * 20, a.w + 4, 20, UI.withAlpha('#000000', 0.62 - i * 0.07));
    // under the car's own strip (the arrow, the name and what it says were drawn there once, so a video on its way looked
    // like a dead Play: the owner's car, 2026-12-22)
    const cy = a.y + 48;
    cv.line(inL + 20, cy - 14, inL + 8, cy, 3, white); cv.line(inL + 8, cy, inL + 20, cy + 14, 3, white);
    if (cv.target) cv.target(inL - 12, cy - 30, 64, 60, () => act.close(), 'vfback', 12);
    UI.fitText(cv, l.name, inL + 44, cy + 9, 26, white, lit, a.w / 2);
    const s = says(S, l), mid0 = a.y + (a.h - 116) / 2;
    if (p.wait) {
        spinner(cv, cx, mid0 - 34, 34, S.now, white);
        UI.fitText(cv, s, cx, mid0 + 40, 24, white, mid, a.w - 160);
        if (p.waited > 1) cv.text(p.waited + ' s', cx, mid0 + 74, 20, UI.withAlpha(white, 0.7), mid);
    } else if (p.state === 'failed') {
        const n = UI.fitText(cv, s, cx, mid0 - 24, 24, white, mid, a.w - 200);
        UI.button(cv, cx - 80, mid0 + 10 + (n - 1) * 30, 'Try again', () => act.play(l.id), { filled: true, key: 'vagain' });
    } else if (s) UI.fitText(cv, s, inR, cy + 8, 18, white, right, a.w / 2 - 120);
    // the bar and its times stand on the page margin both sides (nothing in them is pressed, so the car's Back column is free for them)
    controls(cv, a.x + L, y1 - 116, a.w - 2 * L, l, S, white);
    transport(cv, cx, y1 - 42, S, l, act, white);
    // what a press gives: the whole picture with black beside it, or the whole screen with its edges cut
    if (!sameShape(a, vw, vh)) {
        const say = fill ? 'Whole picture' : 'Fill the screen', bw = Math.ceil(cv.textWidth(say, 17, { font: 'label' })) + 48;
        if (UI.look.black) {
            // over the picture the page is dark by day too: the same button as a fine white capsule, where the kit's own stands
            cv.roundRect(inR - bw, y1 - 68, bw, 52, 26, UI.withAlpha('#000000', 0.35));
            cv.strokeRoundRect(inR - bw + 0.5, y1 - 67.5, bw - 1, 51, 26, 1, UI.withAlpha(white, 0.6));
            cv.text(say, inR - bw / 2, y1 - 36, 17, white, { font: 'label', align: 'center' });
            if (cv.target) cv.target(inR - bw - 5, y1 - 74, bw + 10, 64, () => act.shape(fill ? 'fit' : 'fill'), 'p96button|vshape', 26);
        } else UI.button(cv, inR - bw, y1 - 64, say, () => act.shape(fill ? 'fit' : 'fill'), { key: 'vshape' });
    }
}

/* ---------- video while driving: the warning before it is on, and the reminder in each drive ---------- */

const WARN = { title: 'Video while driving is a risk', text: ['A video the driver can see takes the eyes off the road and can cause a crash. In many countries it is against the law.',
    'It is only for the front passenger and the people in the back. The driver must not watch.', 'You turn it on yourself and you are responsible for how it is used.'] };
const REMIND = { title: 'The driver must not watch', text: ['The picture stays on while the car moves, for the passengers only. Eyes on the road.'] };
function warnDialog(d, label, buttons, h) {
    const body = (c, x, y, w) => {
        let yy = y + 6;
        d.text.forEach((s) => { UI.wrap(c, s, 21, w).forEach((ln) => { c.text(ln, x, yy, 21, C.text, { font: 'label', literal: true }); yy += 29; }); yy += 12; });
    };
    return { label: label, labelColor: 'warm', title: d.title, w: 1000, h: h, body: body, buttons: buttons };
}
/** The dialog that is open: asking before the setting goes on, or the drive's first picture; null for none. */
function driveDialog(S, act) {
    if (S.warn) return warnDialog(WARN, 'Video while driving', [{ label: 'Cancel', run: act.warnNo }, { label: 'I understand, turn it on', kind: 'primary', run: act.warnYes }], 420);
    if (S.remind) return warnDialog(REMIND, 'Video while driving', [{ label: 'OK', kind: 'primary', run: act.reminded }], 260);
    return null;
}
function pageVideo(cv, S, V, act, t) {
    const l = S.links.get(V.sel);
    if (!l) return;
    const h = UI.hh(), w = R - L, parked = shows(S);
    UI.card(cv, L, T, w, h, parked ? l.name : 'Sound only while driving', { info: INFO.park });
    // fits the smallest page (about 305 high) and anchors the controls to the bottom on a taller one
    const ph = Math.round(Math.max(146, Math.min(236, h - 48 - 132))), pw = Math.round(ph * 16 / 9);
    picture(cv, L + 24, T + 48, pw, ph, l, S);
    if (!parked) cv.fillRect(L + 24, T + 48, pw, ph, UI.withAlpha('#000000', 0.35));
    const tx = L + 24 + pw + 30, tw = R - 24 - tx;
    UI.fitText(cv, l.name, tx, T + 80, 30, C.text, Object.assign({ up: 32 }, lit), tw);   // a long name's second line stands above the label
    cv.text(l.label, tx, T + 106, 18, C.dim, lit);
    const say = says(S, l);
    // a line that needs two lines (a longer language) moves the buttons and the bar down, so nothing lies on it
    const sn = say ? UI.fitText(cv, say, tx, T + 134, 19, C.text, lit, tw) : 1, more = Math.max(0, (Number(sn) || 1) - 1);
    const by = T + 150 + more * 22;
    let bx = tx;
    bx += UI.button(cv, bx, by, l.yt ? 'Back to YouTube' : 'Back to my links', () => act.close(), { key: 'vback' }) + 12;
    // a video on the stick is the stick's: no star and nothing removed from it; one YouTube found is saved or not
    if (l.yt) {
        const kept = !!(S.links.kept && S.links.kept(l.url));
        bx += UI.button(cv, bx, by, kept ? 'In my links' : 'Save to my links', () => act.saveFound(l.id), { key: 'vsave', disabled: kept }) + 12;
    } else if (!l.usb) {
        bx += UI.button(cv, bx, by, l.fav ? 'Unfavourite' : 'Favourite', () => act.fav(l.id), { key: 'vfav' }) + 12;
        bx += UI.button(cv, bx, by, V.ask === l.id ? 'Tap again to remove' : 'Remove', () => act.remove(l.id), { key: 'vdel' }) + 12;
    }
    controls(cv, L + 24, Math.max(T + 215 + more * 14, T + h - 110), w - 48, l, S);
    transport(cv, L + w / 2, T + h - 34, S, l, act);
}

/* ---------- illustrations for How to use and the (i) popups ---------- */

function phoneArt(cv, x, y, w, h, t) {
    const cx = x + w / 2, k = (t % 4) / 4;
    cv.roundRect(cx - 170, y + 40, 120, 200, 18, '#1d2633');
    cv.roundRect(cx - 160, y + 56, 100, 160, 8, '#2c3a52');
    cv.roundRect(cx - 150, y + 120, 80, 16, 4, UI.withAlpha('#ffffff', 0.7));
    cv.roundRect(cx + 40, y + 70, 140, 140, 8, '#ffffff');
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if ((i * 7 + j * 3) % 4 < 2) cv.fillRect(cx + 52 + i * 20, y + 82 + j * 20, 16, 16, '#000000');
    const dx = cx - 40 + k * 70;
    cv.line(cx - 40, y + 140, dx, y + 140, 4, C.accent);
    cv.text('the link goes from your phone to the car', cx, y + h - 26, 15, C.dim, mid);
}
function parkArt(cv, x, y, w, h, t) {
    const moving = Math.floor(t / 3) % 2 === 1, cx = x + w / 2;
    scene(cv, cx - 200, y + 30, 240, 135, 1);
    if (moving) { cv.fillRect(cx - 200, y + 30, 240, 135, UI.withAlpha('#000000', 0.75)); cv.text('sound only', cx - 80, y + 104, 20, '#ffffff', mid); }
    cv.text(moving ? '50 km/h' : 'standing', cx + 130, y + 100, 28, moving ? C.amber : C.green, Object.assign({ font: 'bold' }, mid));
    cv.text('the picture only while the car stands', cx, y + h - 26, 15, C.dim, mid);
}
function kindsArt(cv, x, y, w, h, t) {
    const k = Math.floor(t / 1.5) % 5, items = [['MP4', C.green], ['m3u8', C.green], ['m3u', C.green], ['YouTube', C.green], ['Netflix', C.red]];
    items.forEach((q, i) => {
        const bx = x + 30 + i * ((w - 60) / 5), on = i === k;
        // the black look: the kinds as plain words, the one in turn with a short line in its state's colour
        if (UI.look.black) {
            const bw = (w - 60) / 5 - 12, lv = q[1] === C.red ? 'bad' : 'ok';
            cv.text(q[0], bx + bw / 2, y + h / 2 + 8, 18, on ? UI.stateInk(lv) : UI.blackInk(0.82), { font: on ? 'bold' : 'label', align: 'center', literal: true });
            if (on) cv.fillRect(bx + bw / 2 - 16, y + h / 2 + 22, 32, 3, UI.stateInk(lv));
            return;
        }
        cv.roundRect(bx, y + h / 2 - 40, (w - 60) / 5 - 12, 80, 12, UI.withAlpha(q[1], on ? 0.5 : 0.18));
        cv.text(q[0], bx + ((w - 60) / 5 - 12) / 2, y + h / 2 + 8, 18, C.text, mid);
    });
    cv.text('protected services never play', x + w / 2, y + h - 26, 15, C.dim, mid);
}
function resumeArt(cv, x, y, w, h, t) {
    const f = 0.2 + 0.6 * ((t % 5) / 5), bx = x + 40, bw = w - 80, by = y + h / 2;
    cv.roundRect(bx, by, bw, 8, 4, UI.withAlpha(C.text, 0.25));
    cv.roundRect(bx, by, bw * f, 8, 4, C.accent);
    cv.circle(bx + bw * f, by + 4, 12, C.accent);
    cv.text('continues where you stopped', x + w / 2, y + h - 26, 15, C.dim, mid);
}

function shapeArt(cv, x, y, w, h, t) {
    const fill = Math.floor(t / 2.5) % 2 === 0, bw = 380, bh = 125, bx = x + (w - bw) / 2, by = y + h / 2 - bh / 2 - 10;
    cv.roundRect(bx - 8, by - 8, bw + 16, bh + 16, 12, '#1d2633');
    cv.fillRect(bx, by, bw, bh, '#000000');
    const q = fill ? { x: bx, w: bw } : { x: bx + (bw - bh * 16 / 9) / 2, w: bh * 16 / 9 };
    scene(cv, q.x, by, q.w, bh, 1);
    cv.text(fill ? 'Fill the screen' : 'Whole picture', x + w / 2, y + h - 26, 15, C.dim, mid);
}

const INFO = {
    phone: { label: 'Scan with your phone', title: 'Adding a link with your phone', draw: phoneArt,
        text: 'While this page is open, the car shows a small page on its local network. Scan the code, paste the link, give it a name if you like, and it is saved in the car.\n\n' +
            'The phone and the car must be on the same network: the car on your Wi-Fi, or your phone\'s hotspot. The code is new every time and the page closes when you leave this one.' },
    kinds: { label: 'What plays', title: 'Which links play', draw: kindsArt,
        text: 'Video files (MP4, MKV, WebM) from a link or a USB stick, live streams (m3u8), whole lists (m3u) and YouTube videos, playlists and channels.\n\n' +
            'Netflix, HBO, Disney+, Prime and other protected services do not play: their video is encrypted and needs a licensed player. A link does not change that.' },
    park: { label: 'Sound only while driving', title: 'The picture only while parked', draw: parkArt,
        text: 'The picture shows only while the car stands, by its own speed, for a few seconds. As soon as it moves, the picture goes and the sound goes on. When the car sends no speed, the app stays on the safe side: sound only.\n\n' +
            'For the front passenger and the people in the back there is Settings, Video while driving. It is off until you turn it on and accept its warning. The driver must not watch.' },
};

/* ---------- How to use and Settings ---------- */

const TOPICS = [
    { title: 'Your links', draw: resumeArt,
        text: 'Video keeps your links in the car: a video file, a live stream, a whole list or YouTube. Each one has its name, its folder and a star for your favourites, and it continues where you stopped.\n\n' +
            'My links shows them with their pictures; the filters on top show Live streams, your folders and Favourites once there are some. Settings, When a video ends plays the next one or the same one again.\n\n' +
            'With a USB stick in, the filter USB stick shows the video files on it (MP4, MKV, WebM, MOV, TS, AVI). They stay on the stick and also continue where you stopped.' },
    { title: 'Adding a link', draw: phoneArt, text: INFO.phone.text + '\n\nWithout a phone: Type the link opens a keyboard on the screen, for a finger or the iDrive controller. ' +
        'The line under the address says what it is before you save it.' },
    { title: 'What plays', draw: kindsArt, text: INFO.kinds.text + '\n\nYouTube can stop working for a while when YouTube changes something, until the app is updated.' },
    { title: 'YouTube', draw: kindsArt,
        text: 'The YouTube page searches YouTube without signing in: tap Search, type what to look for, and the videos found show with their pictures. Tap one to play it, ' +
            'and Save to my links keeps it with your links. A search is not kept.\n\n' +
            'YouTube links play the same way; a playlist or a channel starts with its first video. Videos that need a sign in do not play. ' +
            'When YouTube changes something, it can stop working for a while, until Video is updated.' },
    { title: 'While driving', draw: parkArt, text: INFO.park.text + '\n\nWith it on, each drive starts with a short reminder. The car draws its own warnings and its camera over the video.' },
    { title: 'The size of the picture', draw: shapeArt,
        text: 'The screen is much wider than most videos. Fill the screen uses all of it and cuts the top and the bottom of the picture. Whole picture cuts nothing and leaves black beside it.\n\n' +
            'The button over the picture changes between the two, and so does Settings, Picture size. The strip at the top with the clock is the car\'s own: no app can cover it.' },
    { title: 'Pause by a wheel key', draw: parkArt,
        text: 'Settings, Play and pause by a wheel key (off by default): standing still, hold the key you chose for about 2 seconds and let go, and the video pauses or goes on.\n\n' +
            'It starts with the cruise control\'s Cancel key; The key, Choose picks another one. While you drive it does nothing, and the keys are read only while a video plays or waits.' },
    { title: 'Internet', draw: phoneArt,
        text: 'Links play over the car\'s internet: its own, your Wi-Fi or a phone\'s hotspot. Without it nothing from a link can play; videos on a USB stick need no internet.\n\n' +
            'The app sends nothing about you anywhere: the links stay in the car.' },
    // the shared topic without its Demo car line: the demo links are the same for every car
    UI.demoTopic({ car: false }),
];
const HELP_TOPICS = TOPICS.concat([UI.REPORT_TOPIC, UI.DATA_TOPIC]);

const APP_ROWS = [
    { key: 'resume', label: 'Continue where I stopped', hint: 'A video starts where you stopped it last time', type: 'bool', default: true },
    { key: 'shape', label: 'Picture size', hint: 'Fill cuts the edges of the picture, Whole leaves black beside it', type: 'choice', default: 'fill', options: [['fill', 'Fill'], ['fit', 'Whole']] },
    { key: 'atEnd', label: 'When a video ends', hint: 'Next goes on through the list you opened it from', type: 'choice', default: 'stop', options: [['stop', 'Stop'], ['next', 'Next'], ['repeat', 'Repeat']] },
    // off until its warning is accepted (main.js): the owner's decision of 2026-12-23, for the passengers
    { key: 'moving', label: 'Video while driving', hint: 'For passengers only, at your own risk. Off: the picture only while parked', type: 'bool', default: false },
    // play and pause on a held wheel key (T806, lib/wheelkey.js): off until turned on; Cancel, or the one the driver picked
    { key: 'playKey', group: 'Play and pause by a wheel key', label: 'Play and pause by a held key', hint: 'Standing still: hold the key for 2 s and let go. Read only while a video plays or waits', type: 'choice', default: 'off', options: [['off', 'Off'], ['on', 'On']] },
    { key: 'playWhich', group: 'Play and pause by a wheel key', label: 'The key', hint: 'Tap its name to try it, Choose to hold another one', type: 'choice', default: 'try', options: [['try', 'Cancel key'], ['pick', 'Choose']] },
    UNITS.ROW,
];
/** The wheel key's rows as this car has them: the key's own name, and plain words where it cannot be used. */
function keyRow(r, S) {
    if (r.key === 'playWhich') return Object.assign({}, r, { options: [['try', S.keyName || 'Cancel key'], ['pick', 'Choose']] });
    if (r.key !== 'playKey') return r;
    if (S.keyList === false) return Object.assign({}, r, { hint: 'This car does not list its wheel keys. Play and pause stay on the screen' });
    return S.keyTaken ? Object.assign({}, r, { hint: 'Another app answers to this key. Choose another one below' }) : r;
}

/* ---------- the frame ---------- */

/** The whole page for the picture: this link playing or paused, parked or with Video while driving on. */
function full(S, V) { const l = S.links.get(V.sel); return !!l && shows(S) && playing(S, l); }
function tabsWidth(cv) { return TABS.reduce((s, x) => s + Math.ceil(cv.textWidth(x, 20, { font: 'bold' })) + 64, 0) - 8 + 20; }
// the black look (lib/ui.js setBlack): its pages are in black.js, by day on the light page. The picture over the whole
// screen (pageFull) is the same in every look
UI.setBlack(true, true);
// its pages are pictures with white words on them: a dialog dims them the dark way by day too
UI.setPictureVeil(true);
const BLACK = require('./black')({ UI, M, QR, INFO, picture, playMark, star, badge, spinner, transport, playing, shows, says, foundAt, typedSays, tailFit, KEYS, PIECES, PER_PAGE, FOUND_PAGE });
function draw(cv0, S, V, t, act) {
    const bk = UI.look.black;
    // the shared Settings and How to use pages in the black look: no type under 22
    const cv = bk && (V.page === 'help' || V.page === 'settings') ? UI.bigType(cv0) : cv0;
    if (V.page === 'help') {
        UI.howToUse(cv, HELP_TOPICS, V.topic || 0, t, { title: TITLE, onSelect: act.topic, onBack: act.back, onSettings: act.settings });
    } else if (V.page === 'settings' && S.report && S.report.active()) {
        UI.reportPage(cv, S.report, t, { title: TITLE, onHelp: () => { S.report.close(); act.help(); } });
    } else if (V.page === 'settings') {
        UI.settingsPage(cv, APP_ROWS.map((r) => keyRow(r, S)), S.settings, act.set, { title: TITLE, appLabel: 'Video', onBack: act.back, onHelp: act.help,
            onReport: S.report ? () => S.report.open() : null, onLog: S.report ? () => S.report.openLog() : null });
        UI.dialogHold(cv, 'vkey', S.keyPage ? S.keyPage.dialog(UI) : null, t);
    } else if (V.page === 'video' && full(S, V)) {
        pageFull(cv, S, V, act);
    } else {
        UI.background(cv);
        UI.tabs(cv, TABS, V.tab || 0, { w: tabsWidth(cv), onSelect: act.tab });
        UI.title(cv, TITLE, null, null, { clock: false });
        if (UI.clock && !(UI.standard && UI.standard(cv))) UI.clock(cv, UI.MARGIN, UI.CLOCK_CY, S.date || S.now);
        UI.header(cv, { status: S.status, statusColor: S.statusColor, demo: !!S.demo, onDemo: act.demoOff, onHelp: act.help, onSettings: act.settings });
        const PG = bk ? BLACK : { pageVideo, pageType, pageAdd, pageYouTube, pageLinks };
        if (V.page === 'video') PG.pageVideo(cv, S, V, act, t);
        else if (V.page === 'type') PG.pageType(cv, S, V, act);
        else if ((V.tab || 0) === 1) PG.pageAdd(cv, S, V, act, t);
        else if (V.tab === 2) PG.pageYouTube(cv, S, V, act);
        else PG.pageLinks(cv, S, V, act);
    }
    UI.dialogHold(cv, 'vdrive', driveDialog(S, act), t);
    UI.overlay(cv, t);
}

const DEFAULTS = {};
UI.DISPLAY_SETTINGS.concat(APP_ROWS).forEach((r) => { DEFAULTS[r.key] = r.default; });

module.exports = { draw, full, shows, area, placed, onPage, TABS, TOPICS, APP_ROWS, INFO, DEFAULTS, TITLE, PER_PAGE, KEYS, PIECES, typedSays };
