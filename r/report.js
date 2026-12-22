// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
/**
 * The page a Garage app's Send a report code opens (lib/report.js pack): unpacks the report from the address after the #,
 * shows it, copies it and opens GitHub's new issue with it. It runs on the phone alone and asks nothing of any server, and
 * what it shows came from an address anyone can write: only ever set as text, and the one link goes to our own issues.
 *
 * Old syntax on purpose, for old phones. tests/report_page.test.js reads every app's report with it.
 */
(function () {
'use strict';
var NEW_ISSUE = 'https://github.com/Paget96/Paget96-Garage/issues/new';
var MAX_TEXT = 20000;        // a report is under 3000 characters
var MAX_LINK = 7500;         // GitHub refuses an address over about 8000
// the same text as in lib/report.js, part of the way "1" is packed: never changed (a new one is a new number)
var DICT = [
    'Paget96 Garage the car with and not for from this answer request renderer screen signal reading value battery temperature pressure tyre fault memory of unit body module',
    'Road Conditions Standby Exhaust Electric HUD Video Datalog Health Lights ',
    'ModeDrivingExperience:EngineMode:SteeringMode:SuspensionMode:BrakeMode:COMFORT SPORT_PLUS SPORT ECO_PRO Drive mode: BMW colours off, the car on colour ',
    'write test at bus 1 (the light reads failed): uncaught: TypeError: Cannot read property \'x\' of undefined (at main.js:, model.js:, mgu.js:) request out of range 7F 19 31 7F 22 31 22 F6 A0 ETIMEDOUT ECONNREFUSED no internet timeout after 1500 ms',
    'followAmbient=false, demo=on, timeZone=cet, renderer=software, fps=30, units=imperial, theme=dark',
    'diesel, electric, no engine, 3 cylinders, 8 cylinders, two turbos, two engine units, one turbo, DPF, cylinders not found, engine unit index hybrid',
    'YouTube search: yt-dlp address: (name , link , answer , reading  ms),  KB, failed: ',
    'made yes, strikes 0, in yes, marker yes, store widgets yes, boot: Whole page: made no, strikes -, in no, marker no, store widgets no, boot: never ran',
    'Display: p96-renderd layer full 1920x720@0,0, scale 1 ox 0 whole, back column ours, HMI, renderer refused: , 60 fps 1.1 ms zero-copy readback, app 88 MB, available 1800 of 3800 MB, load 5.9 on 4 cores, top: node 35% vsomeipd 10% Hmi8 8% natp 8% store datalog hud lights',
    ' report ( lines left out to fit):\n  ',
    '(the 3 most, shortened to fit)\n',
    'Log: no warnings or errors',
    '41x 17:35 ERROR 17:35 WARN : no answer to  within ',
    '\nVIN: ',
    'Report from Health 1.5.\nApp: Health 1.5.\niDrive 8, firmware not known P18_24w07.3-1-4 P18_23w44.2-1-3\niDrive 7, firmware P18_23w',
    '\nEngine: not found yet',
    '\nEngine: petrol hybrid, 6 cylinders, one turbo, OPF',
    '\nEngine: petrol, 4 cylinders, one turbo, OPF',
    '\nStart: AUTOSTART 41 s after the unit, node 900 ms, first page ms, open  ms',
    '\nPerf: 32 min, fps 12 to 55 (avg 47), frame worst 38 ms, loop late up to 420 ms (3 times over 200), memory 98 to 129 MB, heap 45 MB',
    '\nReads: 12 812 ok 37 refused 4 silent avg 42 max 380 ms (F1A0); 40  ok avg  max  ms; 2 more',
    '\nSettings: all default\nSettings: ',
    '\nLog: 1 error, 2 warnings of 3 kinds\n17:',
].join('');

/* ---------- unpacking ---------- */

/** Every four digits are 13 bits: the bytes. */
function bytesOf(digits) {
    if (!/^(\d{4})+$/.test(digits)) throw new Error('digits');
    var out = [], acc = 0, n = 0;
    for (var i = 0; i < digits.length; i += 4) {
        var v = +digits.substr(i, 4);
        if (v > 8191) throw new Error('digits');
        acc = (acc << 13) | v; n += 13;
        while (n >= 8) { n -= 8; out.push((acc >>> n) & 255); acc &= (1 << n) - 1; }
    }
    return out;
}
var LEN = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
var LEN_X = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
var DIST = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
var ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
/** A Huffman table from code lengths: how many codes of each length, and the symbols in order. */
function table(lens) {
    var count = [], offs = [0, 0], syms = [], i;
    for (i = 0; i < 16; i++) count[i] = 0;
    for (i = 0; i < lens.length; i++) count[lens[i]]++;
    count[0] = 0;
    for (i = 1; i < 15; i++) offs[i + 1] = offs[i] + count[i];
    for (i = 0; i < lens.length; i++) if (lens[i]) syms[offs[lens[i]]++] = i;
    return { count: count, syms: syms };
}
/** Inflate (RFC 1951) with what is already known before it (dict): the bytes that follow. */
function inflate(src, dict, max) {
    var out = dict.slice(), pos = 0, bit = 0, last, type;
    function bits(n) {
        var v = 0;
        for (var i = 0; i < n; i++) {
            if (pos >= src.length) throw new Error('cut');
            v |= ((src[pos] >> bit) & 1) << i;
            if (++bit === 8) { bit = 0; pos++; }
        }
        return v;
    }
    function sym(t) {
        var code = 0, first = 0, index = 0;
        for (var len = 1; len < 16; len++) {
            code |= bits(1);
            var c = t.count[len];
            if (code - c < first) return t.syms[index + (code - first)];
            index += c; first = (first + c) << 1; code <<= 1;
        }
        throw new Error('code');
    }
    function put(b) { if (out.length - dict.length >= max) throw new Error('long'); out.push(b); }
    do {
        last = bits(1); type = bits(2);
        var i, lit, dist, lens = [];
        if (type === 0) {
            if (bit) { bit = 0; pos++; }
            var n = bits(16);
            if ((bits(16) ^ n) !== 0xFFFF) throw new Error('block');
            for (i = 0; i < n; i++) put(bits(8));
            continue;
        }
        if (type === 3) throw new Error('block');
        if (type === 1) {
            for (i = 0; i < 288; i++) lens[i] = i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8;
            lit = table(lens); lens = [];
            for (i = 0; i < 30; i++) lens[i] = 5;
            dist = table(lens);
        } else {
            var nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4;
            for (i = 0; i < 19; i++) lens[i] = 0;
            for (i = 0; i < nc; i++) lens[ORDER[i]] = bits(3);
            var cl = table(lens);
            lens = [];
            while (lens.length < nl + nd) {
                var s = sym(cl), prev = 0, rep = 1;
                if (s < 16) prev = s;
                else if (s === 16) { if (!lens.length) throw new Error('code'); prev = lens[lens.length - 1]; rep = 3 + bits(2); }
                else rep = s === 17 ? 3 + bits(3) : 11 + bits(7);
                while (rep--) lens.push(prev);
            }
            lit = table(lens.slice(0, nl)); dist = table(lens.slice(nl, nl + nd));
        }
        for (;;) {
            var v = sym(lit);
            if (v === 256) break;
            if (v < 256) { put(v); continue; }
            v -= 257;
            if (!(v < 29)) throw new Error('code');
            var l = LEN[v] + bits(LEN_X[v]), ds = sym(dist);
            if (!(ds < 30)) throw new Error('code');
            var d = DIST[ds] + bits(ds < 4 ? 0 : (ds >> 1) - 1);
            if (d > out.length) throw new Error('far');
            while (l--) put(out[out.length - d]);
        }
    } while (!last);
    return out.slice(dict.length);
}
/** What the address carries: { title, text }, or null when it is not a whole report. */
function read(hash) {
    var m = /^#?1(\d{4,20000})$/.exec(String(hash || ''));
    if (!m) return null;
    try {
        var dict = [], i, s = '', b;
        for (i = 0; i < DICT.length; i++) dict.push(DICT.charCodeAt(i));
        b = inflate(bytesOf(m[1]), dict, MAX_TEXT);
        for (i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
        s = decodeURIComponent(escape(s));
        i = s.indexOf('\n');
        if (i < 1 || s.indexOf('Report from ') !== 0) return null;
        return { title: s.slice(0, i), text: s.slice(i + 1) };
    } catch (e) { return null; }
}

/* ---------- GitHub ---------- */

/**
 * GitHub's new issue. In a browser the form takes "report"; the GitHub app knows no forms and takes "body", so both are
 * there. Too long for both: the form's, and the app's text is pasted (it is copied by then).
 */
function issueLink(r) {
    var head = NEW_ISSUE + '?template=report.yml&title=' + encodeURIComponent(r.title), text = encodeURIComponent(r.text);
    var both = head + '&report=' + text + '&body=' + encodeURIComponent('What happened:\n\n\n') + text;
    return both.length <= MAX_LINK ? both : (head + '&report=' + text).length <= MAX_LINK ? head + '&report=' + text : head;
}

/* ---------- the page ---------- */

var WORDS = {
    en: {
        lead: 'Nothing is sent yet. You send it from your own GitHub account.',
        open: 'Open GitHub', copy: 'Copy the report', copied: 'The report is copied.', failed: 'Could not copy. Press and hold the text below to copy it.',
        steps: ['Tap Open GitHub. The report is copied at the same time.',
            'Sign in if it asks. An account is free: an email, a password and a user name.',
            'Is the report not in the text there? Press and hold the text field and tap Paste.',
            'Write what happened, and send the issue.'],
        what: 'What the report says',
        fine: 'This page keeps nothing and sends nothing: the report came inside the QR code.',
        badTitle: 'This code did not come through whole', bad: 'In the car, open Settings, Send a report, Make QR code, and scan the code again with the phone camera, from a little closer.',
    },
    ru: {
        lead: 'Пока ничего не отправлено. Отчёт отправляете вы, со своего аккаунта GitHub.',
        open: 'Открыть GitHub', copy: 'Скопировать отчёт', copied: 'Отчёт скопирован.', failed: 'Не удалось скопировать. Нажмите и удерживайте текст ниже, чтобы скопировать его.',
        steps: ['Нажмите «Открыть GitHub». Отчёт при этом копируется.',
            'Войдите, если попросит. Аккаунт бесплатный: почта, пароль и имя пользователя.',
            'Отчёта там нет? Нажмите и удерживайте поле текста, затем «Вставить».',
            'Напишите, что произошло, и отправьте обращение.'],
        what: 'Что в отчёте',
        fine: 'Эта страница ничего не хранит и не отправляет: отчёт пришёл внутри QR-кода.',
        badTitle: 'Код прочитан не полностью', bad: 'В машине откройте Настройки, Отправить отчёт, Создать QR-код и отсканируйте код камерой телефона ещё раз, чуть ближе.',
    },
};
/** Copies at once, inside the tap: the page may be gone to GitHub a moment later. */
function copyNow(doc, text) {
    var a = doc.createElement('textarea'), ok = false;
    a.value = text; a.setAttribute('readonly', '');
    a.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
    doc.body.appendChild(a);
    try { a.focus(); a.select(); a.setSelectionRange(0, text.length); ok = doc.execCommand('copy'); } catch (e) { ok = false; }
    doc.body.removeChild(a);
    return ok;
}
function show(doc, win) {
    var $ = function (id) { return doc.getElementById(id); };
    var lang = /^ru/i.test((win.navigator && win.navigator.language) || '') ? 'ru' : 'en', w = WORDS[lang], r = read(win.location.hash);
    doc.documentElement.lang = lang;
    $('report').hidden = !r;
    $('title').textContent = r ? r.title : w.badTitle;
    $('lead').textContent = r ? w.lead : w.bad;
    if (!r) return;
    $('open').textContent = w.open; $('open').href = issueLink(r);
    $('copy').textContent = w.copy; $('what').textContent = w.what; $('fine').textContent = w.fine;
    $('text').textContent = r.text; $('said').textContent = '';
    $('steps').textContent = '';
    w.steps.forEach(function (x) { var li = doc.createElement('li'); li.textContent = x; $('steps').appendChild(li); });
    var said = function (ok) { $('said').textContent = ok ? w.copied : w.failed; };
    $('open').onclick = function () { said(copyNow(doc, r.text)); };
    $('copy').onclick = function () {
        if (copyNow(doc, r.text)) { said(true); return; }
        if (win.navigator.clipboard) win.navigator.clipboard.writeText(r.text).then(function () { said(true); }, function () { said(false); });
        else said(false);
    };
}
if (typeof module !== 'undefined') module.exports = { read: read, issueLink: issueLink, DICT: DICT, NEW_ISSUE: NEW_ISSUE, WORDS: WORDS };
else {
    show(document, window);
    window.addEventListener('hashchange', function () { show(document, window); });
}
})();
