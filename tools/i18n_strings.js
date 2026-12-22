// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Every text the Garage apps draw, gathered by drawing their pages: each tools/*_shots.js runs with GARAGE_I18N_LOG set,
 * so kit/runtime/i18n.js t() writes down each text it is asked for. The texts no shot draws are added from the source
 * by tools/i18n_static.js (F423). A catalog is then checked against that list.
 *
 *   node tools/i18n_strings.js                 the texts, one JSON string a line, in tools/i18n/strings.jsonl
 *   node tools/i18n_strings.js --missing ru    also the ones kit/runtime/locales/garage/ru.json does not turn
 *                                              (tools/i18n/missing-ru.jsonl), and how many
 *
 * Numbers alone, units alone and texts without a letter are left out: they are drawn as they are in every language.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'i18n');
const args = process.argv.slice(2);
const lang = args[0] === '--missing' ? args[1] : null;
const SHOTS = fs.readdirSync(__dirname).filter((f) => /_shots\.js$/.test(f)).concat(['datalog_preview.js']);

fs.mkdirSync(OUT, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'garage-i18n-'));
// each script writes its own log (two at once in one file would mix their lines); as many at a time as the computer has
// cores, the longest first
const logs = SHOTS.map((f) => path.join(tmp, f + '.jsonl'));
function draw(f, k) {
    return new Promise((ok) => {
        const cp = spawn(process.execPath, [path.join(__dirname, f), path.join(tmp, f.replace(/\.js$/, '') + (f === 'settings_shots.js' ? '.png' : ''))],
            { cwd: ROOT, env: Object.assign({}, process.env, { GARAGE_I18N_LOG: logs[k] }), stdio: 'ignore' });
        const t = setTimeout(() => cp.kill(), 20 * 60000);
        cp.on('error', () => { /* close follows */ });
        cp.on('close', (code) => { clearTimeout(t); console.log(f + ': ' + (code === 0 ? 'drawn' : 'ended with ' + code)); ok(); });
    });
}
const todo = SHOTS.map((f, k) => k).reverse();
const worker = () => (todo.length ? (() => { const k = todo.shift(); return draw(SHOTS[k], k).then(worker); })() : Promise.resolve());
Promise.all(Array.from({ length: Math.max(1, Math.min(4, os.cpus().length)) }, worker)).then(gather);

function gather() {
    const seen = new Set(), lits = new Set();
    const unit = /^[\d\s.,:+\-/%~]*(km\/h|mph|rpm|bar|psi|Nm|lb-ft|kW|hp|PS|V|A|Ah|W|kWh|l|gal|km|mi|s|ms|min|h|Hz|fps|dB|g)?$/;
    logs.forEach((log) => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n') : []).forEach((ln) => {
        if (!ln) return;
        const v = JSON.parse(ln), s = (Array.isArray(v) ? v[1] : v).trim();
        if (!/[A-Za-z]{2}/.test(s) || unit.test(s)) return;
        (Array.isArray(v) ? lits : seen).add(s);
    }));
    // a literal text found inside a whole text is a piece of it being wrapped (a line, or the words measured so far), not a
    // label of its own; a label is one word or a few with a capital and no sentence end
    const wholes = Array.from(seen).filter((s) => s.indexOf(' ') > 0).map((s) => ' ' + s.replace(/\s+/g, ' ') + ' ');
    lits.forEach((s) => {
        if (seen.has(s)) return;
        const piece = /\s/.test(s) || /^[a-z("]/.test(s) || /[.,:;)]$/.test(s);
        if (piece && wholes.some((w) => w.indexOf(' ' + s.replace(/\s+/g, ' ') + ' ') >= 0 || w.indexOf(' ' + s.replace(/\s+/g, ' ')) >= 0)) return;
        seen.add(s);
    });
    // the texts no shot draws (a fault page, a unit name, a rare state), read from the source (F423)
    require('./i18n_static').scan(ROOT).forEach((s) => seen.add(s));
    // and what the modules put together themselves (a text over several lines of source, a paragraph after another)
    require('./i18n_static').built(ROOT).forEach((s) => seen.add(s));
    const all = Array.from(seen).sort();
    fs.writeFileSync(path.join(OUT, 'strings.jsonl'), all.map((s) => JSON.stringify(s)).join('\n') + '\n');
    console.log(all.length + ' texts in tools/i18n/strings.jsonl');
    if (lang) {
        const I = require(path.join(ROOT, 'kit', 'runtime', 'i18n'));
        if (I.setLanguage(lang) !== lang) { console.log('no catalog kit/runtime/locales/garage/' + lang + '.json'); process.exitCode = 1; }
        else {
            // a text that comes out of t() with no letter of the language and still an English word of 3 letters or more is
            // not turned (a turned one keeps names like Datalog, AdBlue or Submit, which stay as the car and GitHub show them)
            const own = { ru: /[\u0400-\u04ff]/ }[lang] || /[^\x00-\x7f]/;
            const paras = (s) => s.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
            // a popup's text is turned whole, else one paragraph at a time (lib/ui.js wrap): the paragraphs left are listed
            const open = new Set();
            all.forEach((s) => { if (own.test(I.t(s))) return; paras(s).forEach((p) => { if (!own.test(I.t(p))) open.add(p); }); });
            const miss = Array.from(open).sort().filter((s) => /[A-Za-z]{3}/.test(I.t(s).replace(/\b(BMW|MGU|HUD|OBD|DSC|DTC|DME|DDE|BDC|LIN|CAN|GPS|USB|OPF|DPF|RPM|ECU|xDrive|iDrive|Garage|Paget96|PayPal|Telegram|GitHub|Instagram|TikTok|YouTube|English|Sport|Datalog|Health|Lights|Standby|Video|Electric|VANOS|MHD|ppm|psi|Mph|Check Control|Road Conditions)\b/g, '')));
            fs.writeFileSync(path.join(OUT, 'missing-' + lang + '.jsonl'), miss.map((s) => JSON.stringify(s)).join('\n') + (miss.length ? '\n' : ''));
            console.log(miss.length + ' of ' + all.length + ' not turned whole into ' + lang + ': tools/i18n/missing-' + lang + '.jsonl');
            if (miss.length) process.exitCode = 1;
        }
    }
    fs.rmSync(tmp, { recursive: true, force: true });
}
