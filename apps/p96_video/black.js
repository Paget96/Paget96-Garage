// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Video in the black look, by day on the light page. Its subject is the videos themselves: their pictures stand on the
 * page with no box round them, the whole name and the source under or beside each, and the actions are words. One link's
 * page has its picture large, its name beside it and the player's row under both.
 *
 * Only the drawing is new. Every word, every action and every rule of the page (which links a page holds, what can be
 * pressed while the car moves or the player is not ready) is the one the other themes' pages have (pages.js). The picture
 * over the whole screen (pageFull there) is not touched.
 */
module.exports = function (X) {
    const UI = X.UI, C = UI.C, M = X.M, QR = X.QR, INFO = X.INFO;
    const { ink, SOFT, room, text, fit, linesOf, caps, lane, action } = UI.blackParts;
    const tw = (cv, s, size, font) => Math.ceil(cv.textWidth(UI.litText(String(s)), size || 22, { font: font || 'label', literal: true }));
    const rawW = (cv, s, size) => Math.ceil(cv.textWidth(String(s), size || 22, { font: 'label', literal: true, raw: true }));
    const RAW = { raw: true };
    // a favourite's star on a picture: the night's yellow by day too
    const STAR = '#ffc83d';
    function head(cv, x, y, title, inf) {
        const w = caps(cv, x, y + 34, title);
        if (inf) { UI.infoIcon(cv, x + w + 22, y + 28); UI.infoTarget(cv, x + w, y + 2, 48, 48, inf); }
        return w;
    }
    const rule = (cv, x, y, w) => cv.fillRect(x, y, w, 1, ink(0.12));
    /** A link's or a video's own words, as they are written: never turned into the language. */
    const own = (cv, s, size, w, font) => UI.fitLines(cv, String(s), size, { font: font || 'label', literal: true, raw: true }, w);
    const ownAt = (cv, s, x, y, size, c, w, font) => UI.fitText(cv, String(s), x, y, size, c, { font: font || 'label', literal: true, raw: true }, w);

    /** A video's picture with its play mark, its length or LIVE, how far it was watched and its star. */
    function shot(cv, x, y, w, h, l, S, r) {
        X.picture(cv, x, y, w, h, l, S);
        X.playMark(cv, x + w / 2, y + h / 2, r || 22);
        if (l.live) X.badge(cv, x + w - 8, y + h - 32, 'LIVE', true);
        else if (l.dur) X.badge(cv, x + w - 8, y + h - 32, M.fmtTime(l.dur));
        if (!l.live && l.dur && l.pos) {
            // (on a picture the night's inks by day too: a picture is dark whatever the page is)
            cv.fillRect(x, y + h - 5, w, 5, UI.withAlpha('#000000', 0.45));
            cv.fillRect(x, y + h - 5, Math.max(5, w * M.clamp(l.pos / l.dur, 0, 1)), 5, '#ffffff');
        }
        if (l.fav) X.star(cv, x + 24, y + 24, 12, STAR);
    }
    /** The whole name and the source of a link, w wide: { n, f, h }. */
    function words(cv, l, w) {
        const n = own(cv, l.name, 22, w, 'bold'), f = own(cv, l.label, 22, w);
        return { n: n, f: f, h: n.lines.length * n.pitch + f.lines.length * f.pitch };
    }
    function wordsAt(cv, l, x, y, w, k) {
        ownAt(cv, l.name, x, y + 24, 22, ink(), w, 'bold');
        ownAt(cv, l.label, x, y + 24 + k.n.lines.length * k.n.pitch, 22, ink(SOFT), w);
    }
    /** One video as a row: its picture (16:9, whole) and beside it the whole name and the source. */
    function rowsOf(cv, key, list, x, y, w, h, S, act, most) {
        const g = 30, cw = Math.floor((w - g) / 2), n = Math.ceil(list.length / 2), parts = [];
        const rh0 = Math.floor((h - 8) / most), pw = Math.round(Math.min(rh0 - 14, 150) * 16 / 9), tx = pw + 20, twd = cw - tx - 4;
        for (let r = 0; r < n; r++) {
            const pair = list.slice(r * 2, r * 2 + 2), ks = pair.map((l) => words(cv, l, twd)), rh = Math.max(rh0, Math.max.apply(null, ks.map((k) => k.h)) + 16);
            parts.push({ h: rh, draw: (yy) => pair.forEach((l, i) => {
                const cx = x + i * (cw + g), ph = Math.round(pw * 9 / 16);
                shot(cv, cx, yy + (rh - 1 - ph) / 2, pw, ph, l, S, 18);
                wordsAt(cv, l, cx + tx, yy + Math.max(6, (rh - 1 - ks[i].h) / 2) - 2, twd, ks[i]);
                rule(cv, cx, yy + rh - 1, cw);
                if (cv.target) cv.target(cx, yy, cw, rh - 1, () => act.open(l.id), 'vlink|' + l.id, 6);
            }) });
        }
        lane(cv, key, x, y, w, h, parts);
    }
    /** Back, where it is, More: a page of the list before and after, as words. Right edge at xr; returns its width. */
    function pager(cv, xr, y, p, pages, act, kb, kn) {
        const mw = action(cv, xr, y, 'More', () => act.more(1), 'p96button|' + kn, { right: true, loud: false, off: p >= pages - 1 });
        const s = (p + 1) + ' of ' + pages, sw = tw(cv, s);
        text(cv, UI.litText(s), xr - mw - 14 - sw, y + 29, 22, ink(SOFT));
        const bw = action(cv, xr - mw - 28 - sw, y, 'Back', () => act.more(-1), 'p96button|' + kb, { right: true, loud: false, off: p < 1 });
        return mw + sw + bw + 28;
    }

    /* ---------- My links ---------- */

    function pageLinks(cv, S, V, act) {
        const k = room(), L = k.L, R = k.R, T0 = k.T0, B = k.B, w = R - L;
        const fs = S.links.filters(), f = fs.indexOf(V.filter) >= 0 ? V.filter : 'All', list = S.links.shown(f);
        const n = f === M.USB_FILTER ? list.length : S.links.list.length;
        const count = f === M.USB_FILTER ? (n === 1 ? '1 video on the USB stick' : n + ' videos on the USB stick') : (n === 1 ? '1 link, kept in the car' : n + ' links, kept in the car');
        const pages = Math.ceil(list.length / X.PER_PAGE), p = M.clamp(V.more || 0, 0, Math.max(0, pages - 1));
        let xr = R;
        if (pages > 1) xr -= pager(cv, R, T0 + 4, p, pages, act, 'vprev', 'vnext') + 20;
        const cw = tw(cv, count);
        // the count stands at the right while there is room beside the filters, else it gives way to them
        const tabsW = fs.length > 1 ? fs.reduce((a, s) => a + tw(cv, s) + 28, 0) : 0;
        if (xr - L - tabsW >= cw + 24) { text(cv, UI.litText(count), xr - cw, T0 + 33, 22, ink(SOFT)); xr -= cw + 24; }
        else if (fs.length < 2) fit(cv, count, L, T0 + 33, 22, ink(SOFT), xr - L);
        if (fs.length > 1) UI.textTabs(cv, L, T0 + 6, Math.min(xr - L, fs.length * 170), fs, fs.indexOf(f), (i) => act.filter(fs[i]), 'vf');
        const top = T0 + 62, h = B - top;
        if (!list.length) {
            const cx = L + w / 2, cy = top + h / 2 - 50;
            fit(cv, 'No links yet', cx, cy - 34, 30, ink(), w - 80, { font: 'light', align: 'center' });
            fit(cv, 'Open Add a link and scan its code with your phone.', cx, cy + 6, 22, ink(), w - 80, { align: 'center' });
            const F = linesOf(cv, 'Video files, live streams, whole lists and YouTube. They stay in the car.', 22, w - 80);
            fit(cv, 'Video files, live streams, whole lists and YouTube. They stay in the car.', cx, cy + 40, 22, ink(SOFT), w - 80, { align: 'center' });
            const aw = tw(cv, 'Add a link') + 44;
            action(cv, cx - aw / 2, cy + 40 + F.lines.length * F.pitch, 'Add a link', () => act.tab(1), 'p96button|vadd');
            return;
        }
        const shown = list.slice(p * X.PER_PAGE, p * X.PER_PAGE + X.PER_PAGE);
        const cols = 4, g = 22, cwd = Math.floor((w - g * (cols - 1)) / cols), th = Math.floor((h - 10) / 2);
        const feet = shown.map((l) => words(cv, l, cwd - 4));
        // long names (a YouTube video's) leave a tile no room for its picture: the page is then rows, the names beside the pictures
        if (feet.some((q) => q.n.lines.length > 2 || q.h + 16 > th - 70)) { rowsOf(cv, 'vrows', shown, L, top, w, h, S, act, 4); return; }
        for (let r = 0; r * cols < shown.length; r++) {
            const rowL = shown.slice(r * cols, r * cols + cols), fr = feet.slice(r * cols, r * cols + cols), foot = Math.max.apply(null, fr.map((q) => q.h)) + 16, ph = th - foot - 8;
            rowL.forEach((l, i) => {
                const x = L + i * (cwd + g), y = top + r * (th + 10);
                shot(cv, x, y, cwd, ph, l, S);
                wordsAt(cv, l, x + 2, y + ph + 6, cwd - 4, fr[i]);
                if (cv.target) cv.target(x, y, cwd, th, () => act.open(l.id), 'vlink|' + l.id, 6);
            });
        }
    }

    /* ---------- Add a link ---------- */

    function pageAdd(cv, S, V, act) {
        const k = room(), L = k.L, R = k.R, T0 = k.T0, B = k.B, lw = Math.round((R - L) * 0.33), x = L + lw + 44, w = R - x, top = T0 + 50;
        head(cv, L, T0, 'Scan with your phone', INFO.phone);
        const a = S.phone && S.phone.address;
        if (a) {
            const F = linesOf(cv, 'phone and car on the same Wi-Fi', 22, lw), fh = F.lines.length * F.pitch + 8;
            const q = QR.encode(a, { ecl: 'M' }), px = Math.max(2, Math.min(Math.floor((B - top - fh - 12) / (q.size + 8)), Math.floor((lw - 20) / (q.size + 8)))), qw = (q.size + 8) * px;
            cv.roundRect(L, top + 6, qw, qw, 12, '#ffffff');
            QR.draw(cv, q, L, top + 6, px, { light: null });   // its quiet zone is the plate's edge
            fit(cv, 'phone and car on the same Wi-Fi', L, top + 6 + qw + 34, 22, ink(SOFT), lw);
        } else {
            let y = top + 30;
            [[(S.phone && S.phone.why) || 'The car has no local network now.', ink()], ['Connect the car to Wi-Fi or a phone\'s hotspot, then open this page again.', ink(SOFT)], ['Or type the link on this screen: Type the link.', ink(SOFT)]].forEach((q) => {
                const F = linesOf(cv, q[0], 22, lw);
                fit(cv, q[0], L, y, 22, q[1], lw);
                y += F.lines.length * F.pitch + 14;
            });
        }
        head(cv, x, T0, 'What plays', INFO.kinds);
        const rows = [['YouTube', 'a video, a playlist or a channel'], ['Video files', 'MP4, MKV, WebM, from a link or a USB stick'], ['Live streams', 'm3u8'], ['Whole lists', 'm3u, each entry its own video']];
        const nw = Math.max.apply(null, rows.map((r) => tw(cv, r[0], 22, 'bold'))) + 30, parts = rows.map((r) => {
            const F = linesOf(cv, r[1], 22, w - 26 - nw), h = Math.max(1, F.lines.length) * F.pitch + 20;
            return { h: h, draw: (y) => {
                cv.circle(x + 8, y + 24, 5, UI.stateInk('ok'));
                text(cv, UI.litText(r[0]), x + 26, y + 32, 22, ink(), { font: 'bold' });
                fit(cv, r[1], x + 26 + nw, y + 32, 22, ink(SOFT), w - 26 - nw);
                rule(cv, x, y + h - 1, w);
            } };
        });
        const no = 'Netflix, HBO, Disney+, Prime and other protected services do not play.', NF = linesOf(cv, no, 22, w - 26);
        parts.push({ h: NF.lines.length * NF.pitch + 20, draw: (y) => { cv.circle(x + 8, y + 24, 5, UI.stateInk('bad')); fit(cv, no, x + 26, y + 32, 22, ink(), w - 26); } });
        // without a phone: the address typed on the screen
        const tb = tw(cv, 'Type the link') + 44, ad = S.added, fresh = ad && S.now - ad.at < 20000;
        const said = fresh ? (ad.ok ? 'Saved: ' + ad.name : ad.why) : '', SF = fresh ? linesOf(cv, said, 22, w - tb - 24 - 34) : null, fh = Math.max(52, SF ? SF.lines.length * SF.pitch + 12 : 0);
        lane(cv, 'vkinds', x, top, w, B - fh - 8 - top, parts);
        action(cv, R, B - fh + 2, 'Type the link', () => act.type(1), 'p96button|vtype', { right: true });
        if (fresh) {
            if (ad.ok) cv.circle(x + 10, B - fh + 22, 6, UI.stateInk('ok')); else UI.stateSign(cv, 'warm', x + 12, B - fh + 22, 22);
            fit(cv, said, x + 34, B - fh + 30, 22, ad.ok ? ink() : UI.stateInk('warm'), w - tb - 24 - 34);
        }
    }

    /* ---------- YouTube ---------- */

    function note(cv, x, y, w, h, a, b, up) {
        const A = linesOf(cv, a, 22, w - 80), cy = y + h / 2 - (A.lines.length * A.pitch) / 2 + (up || 0);
        fit(cv, a, x + w / 2, cy, 22, ink(), w - 80, { align: 'center' });
        if (b) fit(cv, b, x + w / 2, cy + A.lines.length * A.pitch + 8, 22, ink(SOFT), w - 80, { align: 'center' });
    }
    function pageYouTube(cv, S, V, act) {
        const k = room(), L = k.L, R = k.R, T0 = k.T0, B = k.B, w = R - L, y = S.yt || {}, on = !!y.ready, words0 = y.query || '', fy = T0 + 4;
        // without the YouTube part there is nothing to search with: the field then takes a YouTube link, so it is never dead
        const run = on ? act.search : () => act.type(2);
        const list = y.list || [], pages = on && !y.busy && !y.why ? Math.ceil(list.length / X.FOUND_PAGE) : 0, p = X.foundAt(S, V);
        let xr = R;
        if (pages > 1) xr -= pager(cv, R, fy, p, pages, { more: act.more }, 'vyprev', 'vynext') + 16;
        else { const s = 'without signing in', sw = Math.min(tw(cv, s), 300); fit(cv, s, xr - sw, fy + 29, 22, ink(SOFT), 300); xr -= sw + 20; }
        const sl = on ? 'Search' : 'Type a link', sw2 = tw(cv, sl) + 44, fw = xr - sw2 - 14 - L;
        UI.ctlFace(cv, L, fy, fw, 44, 'field');
        if (words0) ownAt(cv, X.tailFit(cv, words0, 22, fw - 44), L + 20, fy + 29, 22, ink(), fw - 20);
        else fit(cv, on ? 'Search YouTube' : 'Type a YouTube link', L + 20, fy + 29, 22, ink(0.6), fw - 40);
        if (cv.target) cv.target(L, fy, fw, 44, run, 'vysfield', 22);
        action(cv, L + fw + 14, fy, sl, run, 'p96button|vysearch', { off: on && !!y.busy });
        const top = T0 + 62, h = B - top;
        if (!on) { note(cv, L, top, w, h, 'YouTube search needs the Garage player, installed with Video from the MGU Store.', 'A YouTube link can be kept already: type it above, or send it from your phone in Add a link.'); return; }
        if (y.busy) {
            note(cv, L, top, w, h, 'Looking on YouTube...', y.waited > 1 ? y.waited + ' s' : null, 30);
            X.spinner(cv, L + w / 2, top + h / 2 - 50, 26, S.now, ink());
            return;
        }
        if (y.why) { note(cv, L, top, w, h, y.why, null); return; }
        if (!list.length) {
            note(cv, L, top, w, h, y.searched ? 'Nothing found for "' + words0 + '".' : 'Tap Search and type what to look for.', 'Nothing is signed in, and a video is kept in My links only when you save it.');
            return;
        }
        // two columns of rows, the picture whole on the left and the name beside it: a YouTube name is long
        rowsOf(cv, 'vyrows', list.slice(p * X.FOUND_PAGE, p * X.FOUND_PAGE + X.FOUND_PAGE), L, top, w, h, S, act, 3);
    }

    /* ---------- Type a link ---------- */

    const KH = 50, KG = 8;
    function key(cv, x, y, w, label, run, k, on) {
        cv.roundRect(x, y, w, KH, 10, on ? UI.amb(1, true) : ink(0.1));
        // a letter and a piece of an address are typed as they stand, in every language
        const typed = label.length === 1 || X.PIECES.indexOf(label) >= 0, c = on ? (UI.look.day ? '#ffffff' : '#000000') : ink();
        if (typed) cv.text(label, x + w / 2, y + 33, 22, c, { align: 'center', literal: true, raw: true });
        else fit(cv, label, x + w / 2, y + 33, 22, c, w - 8, { align: 'center' });
        if (cv.target) cv.target(x, y, w, KH, run, k, 10);
    }
    function pageType(cv, S, V, act) {
        const k = room(), L = k.L, R = k.R, T = k.T0 + 6, e = V.typed || { text: '' }, w = R - L, search = e.mode === 'search';
        // the two actions end on the right margin in every language, the field has the rest
        const sw = tw(cv, search ? 'Search' : 'Save') + 44, cw = tw(cv, 'Cancel') + 44, fw = w - sw - cw - 12 - 14;
        cv.strokeRoundRect(L + 0.5, T + 0.5, fw - 1, 55, 14, 1.5, UI.amb(1, true));
        const shown = X.tailFit(cv, e.text, 24, fw - 44), twd = e.text ? cv.textWidth(shown, 24, { literal: true, raw: true }) : 0;
        if (e.text) cv.text(shown, L + 20, T + 37, 24, ink(), { literal: true, raw: true });
        cv.fillRect(L + 22 + twd, T + 13, 2, 30, UI.amb(1, true));
        action(cv, L + fw + 14, T + 6, 'Cancel', act.typeCancel, 'p96button|vtcancel', { loud: false });
        action(cv, R, T + 6, search ? 'Search' : 'Save', act.typeSave, 'p96button|vtsave', { right: true, off: !e.text });
        const say = X.typedSays(e.text, e.why, e.mode), lv = say[1] === C.amber ? 'warm' : say[1] === C.red ? 'bad' : say[1] === C.green ? 'ok' : null;
        if (lv === 'warm' || lv === 'bad') UI.stateSign(cv, lv, L + 14, T + 78, 20);
        else if (lv === 'ok') cv.circle(L + 12, T + 80, 5, UI.stateInk('ok'));
        fit(cv, say[0], L + (lv ? 32 : 4), T + 88, 22, lv === 'warm' || lv === 'bad' ? UI.stateInk(lv) : ink(lv ? 1 : SOFT), w - 40);
        const rows = X.KEYS[e.sym ? 'symbols' : 'letters'], kw = Math.min(120, Math.floor((w - 11 * KG) / 12)), top = T + 104;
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
        const y = top + rows.length * (KH + KG), pw = Math.floor((w - (X.PIECES.length + 1) * KG) / (X.PIECES.length + 2));
        let x = L;
        key(cv, x, y, pw * 2, 'ABC', act.typeCaps, 'vtcaps', !!e.caps && !e.sym); x += pw * 2 + KG;
        // a search has words: one wide space key in place of the pieces of an address
        if (search) { key(cv, x, y, R - x, 'space', () => act.typeKey(' '), 'vtp|space'); return; }
        X.PIECES.forEach((pc) => { key(cv, x, y, pw, pc, () => act.typeKey(pc), 'vtp|' + pc); x += pw + KG; });
    }

    /* ---------- one link ---------- */

    /** Where the video is, as a fine line with its two times under it. */
    function controls(cv, x, y, w, l, S) {
        const on = X.playing(S, l), live = on ? S.player.live : l.live, dur = live ? 0 : (on && S.player.dur) || l.dur || 0;
        // while its address is looked for the player knows neither its place nor its length: the link's own
        const pos = Math.min(on && S.player.state !== 'finding' ? S.player.at : (l.pos || 0), dur || Infinity), f = dur ? pos / dur : 0;
        cv.roundRect(x, y, w, 6, 3, ink(0.22));
        if (dur) { cv.roundRect(x, y, Math.max(6, w * f), 6, 3, UI.levelInk()); cv.circle(x + w * f, y + 3, 9, ink()); }
        if (live) { cv.circle(x + 7, y + 31, 6, UI.stateInk('bad')); text(cv, UI.litText('LIVE'), x + 22, y + 39, 22, ink(), { font: 'bold' }); }
        else text(cv, M.fmtTime(pos), x, y + 39, 22, ink());
        if (dur) text(cv, M.fmtTime(dur), x + w, y + 39, 22, ink(SOFT), { align: 'right' });
    }
    function pageVideo(cv, S, V, act) {
        const l = S.links.get(V.sel);
        if (!l) return;
        const k = room(), L = k.L, R = k.R, T0 = k.T0, B = k.B, w = R - L, parked = X.shows(S), top = T0 + 50;
        const hw = head(cv, L, T0, !parked ? 'Sound only while driving' : S.settings.moving === true ? 'Video while driving' : INFO.park.title, INFO.park);
        const foot = B - T0 < 400 ? 112 : 126, ph = Math.round(Math.max(120, Math.min(300, B - top - foot - 16))), pw = Math.round(ph * 16 / 9);
        X.picture(cv, L, top + 6, pw, ph, l, S);
        if (!parked) cv.fillRect(L, top + 6, pw, ph, UI.withAlpha('#000000', 0.45));
        if (l.fav) X.star(cv, L + 24, top + 30, 12, STAR);
        const tx = L + pw + 36, twd = R - tx, say = X.says(S, l);
        // the name, where it is from, what the page says and the actions, one under the other; a long language takes more lines
        const acts = [[l.yt ? 'Back to YouTube' : 'Back to my links', () => act.close(), 'vback', false]];
        // a video on the stick is the stick's: no star and nothing removed from it; one YouTube found is saved or not
        if (l.yt) { const kept = !!(S.links.kept && S.links.kept(l.url)); acts.push([kept ? 'In my links' : 'Save to my links', () => act.saveFound(l.id), 'vsave', kept]); }
        else if (!l.usb) { acts.push([l.fav ? 'Unfavourite' : 'Favourite', () => act.fav(l.id), 'vfav', false]); acts.push([V.ask === l.id ? 'Tap again to remove' : 'Remove', () => act.remove(l.id), 'vdel', false, V.ask === l.id ? 'bad' : null]); }
        const N = own(cv, l.name, 44, twd, 'light'), big = N.lines.length > 2 || B - T0 < 480 ? 30 : 44, N2 = big === 44 ? N : own(cv, l.name, 30, twd, 'light'), F = own(cv, l.label, 22, twd), SF = say ? linesOf(cv, say, 22, twd) : null;
        const parts = [
            { h: N2.lines.length * N2.pitch + 8, draw: (y) => { ownAt(cv, l.name, tx, y + N2.size, big, ink(), twd, 'light'); } },
            { h: F.lines.length * F.pitch + 6, draw: (y) => { ownAt(cv, l.label, tx, y + 24, 22, ink(SOFT), twd); } },
        ];
        if (SF) parts.push({ h: SF.lines.length * SF.pitch + 8, draw: (y) => { fit(cv, say, tx, y + 26, 22, ink(), twd); } });
        // the actions in rows of as many as fit
        const rowsA = [[]];
        let ax = 0;
        acts.forEach((a) => { const aw = tw(cv, a[0]) + 44; if (ax && ax + aw > twd) { rowsA.push([]); ax = 0; } rowsA[rowsA.length - 1].push(a); ax += aw + 12; });
        // the actions are always there: under the words while there is room; on a low screen on the heading's line, at the
        // right; else on the line over the player's row, the words a finger list over them
        const wordsH = parts.reduce((q, pt) => q + pt.h, 0) + 6, ah = rowsA.length * 54, allW = acts.reduce((q, a) => q + tw(cv, a[0]) + 56, 0) - 12;
        const row = (list, bx, y) => list.forEach((a) => { bx += action(cv, bx, y, a[0], a[1], 'p96button|' + a[2], { off: a[3], level: a[4] }) + 12; });
        if (top + wordsH + 4 + ah <= B - foot) { rowsA.forEach((rw, i) => row(rw, tx, top + wordsH + 4 + i * 54)); lane(cv, 'vone', tx, top, twd, wordsH, parts); }
        else if (L + hw + 70 + allW <= R) { row(acts, R - allW, T0 + 4); lane(cv, 'vone', tx, top, twd, B - foot - top, parts); }
        else { const ay = B - foot - ah; rowsA.forEach((rw, i) => row(rw, tx, ay + i * 54)); lane(cv, 'vone', tx, top, twd, ay - top, parts); }
        controls(cv, L, B - foot + (foot < 126 ? 8 : 14), w, l, S);
        X.transport(cv, L + w / 2, B - 36, S, l, act, ink());
    }

    return { pageLinks, pageAdd, pageYouTube, pageType, pageVideo };
};
