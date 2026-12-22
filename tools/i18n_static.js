// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The static half of tools/i18n_strings.js: every quoted text in the apps, lib/ and the kit's pages that reads like a
 * label or a sentence, found by reading the source instead of drawing the pages. The shots tools only see the pages
 * they draw, so a fault page, a unit name or a rare state never reached the list (F423: 49 reported missing in
 * Russian while about 1 300 were not turned).
 *
 *   node tools/i18n_static.js        the texts, one JSON string a line, on stdout
 *
 * Plain node, Node 8 compatible. Comments, regular expressions and texts with ${} in them are skipped; so are object
 * keys, compared values (=== 'Ready', case 'X':) and texts on a line that logs, throws or requires.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIRS = ['apps', 'lib', path.join('kit', 'runtime')];
const SKIP_DIRS = /^(node_modules|vendor|locales|data|test|tests)$/;
const SKIP_FILES = /^(i18n\.js|.*_data\.js|.*\.min\.js)$/;
const MAX_BYTES = 400 * 1024;
// a line that writes to the log, throws or loads a module: its texts are never drawn
const NOT_DRAWN = /\b(log|warn|debug|info|trace)\s*\(|console\.|\bthrow\b|new Error|\brequire\s*\(|\bemit\s*\(|\.on\s*\(|setHeader/;
const UNIT = /^[\d\s.,:+\-/%~]*(km\/h|mph|rpm|bar|psi|Nm|lb-ft|kW|hp|PS|V|A|Ah|W|kWh|l|gal|km|mi|s|ms|min|h|Hz|fps|dB|g)?$/;

// a token before which a / starts a regular expression, not a division
const REGEX_AFTER = /[(,=:[!&|?{};+\-*%<>~^]$|^$|\b(return|typeof|case|do|else|in|of|void|yield|await)$/;

/** Every plain quoted text of a source: [{ text, line, before, after }], comments and regular expressions skipped. */
function literals(src) {
    const out = [];
    let i = 0, prev = '', line = 1;
    const n = src.length;
    while (i < n) {
        const c = src[i];
        if (c === '\n') { line++; i++; continue; }
        if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
        if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
        if (c === '/' && src[i + 1] === '*') {
            const e = src.indexOf('*/', i + 2), end = e < 0 ? n : e + 2;
            line += (src.slice(i, end).match(/\n/g) || []).length;
            i = end; continue;
        }
        if (c === '"' || c === "'" || c === '`') {
            const start = i, startLine = line;
            let j = i + 1, text = '', dynamic = false, depth = 0;
            while (j < n) {
                const d = src[j];
                if (d === '\\') {
                    const e = src[j + 1];
                    text += e === 'n' ? '\n' : e === 't' ? '\t' : e === 'u' || e === 'x' ? '\u0000' : e;
                    if (e === '\n') line++;
                    j += 2; continue;
                }
                if (d === '\n') { line++; if (c !== '`') break; }
                if (c === '`' && d === '$' && src[j + 1] === '{') {
                    // skip the ${...}, nested braces and all
                    dynamic = true; depth = 1; j += 2;
                    while (j < n && depth > 0) { if (src[j] === '{') depth++; else if (src[j] === '}') depth--; else if (src[j] === '\n') line++; j++; }
                    continue;
                }
                if (d === c) break;
                text += d; j++;
            }
            const lineStart = src.lastIndexOf('\n', start) + 1;
            const lineEnd = src.indexOf('\n', j);
            if (!dynamic && text.indexOf('\u0000') < 0) {
                out.push({ text: text, line: startLine, before: prev, after: (src.slice(j + 1).match(/^\s*(===?|!==?|:|\))?/) || [''])[0].trim(), source: src.slice(lineStart, lineEnd < 0 ? n : lineEnd) });
            }
            i = j + 1; prev = 'str'; continue;
        }
        if (c === '/' && REGEX_AFTER.test(prev)) {
            // a regular expression: up to its closing / outside a [class]
            let j = i + 1, cls = false;
            while (j < n && src[j] !== '\n') {
                if (src[j] === '\\') { j += 2; continue; }
                if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false;
                else if (src[j] === '/' && !cls) break;
                j++;
            }
            j++;
            while (j < n && /[a-z]/.test(src[j])) j++;
            i = j; prev = 'regex'; continue;
        }
        const w = /^[A-Za-z_$][\w$]*/.exec(src.slice(i, i + 64));
        if (w) { prev = w[0]; i += w[0].length; continue; }
        const num = /^\d[\w.]*/.exec(src.slice(i, i + 64));
        if (num) { prev = 'num'; i += num[0].length; continue; }
        // an operator of more than one sign (===, !==, &&) is kept whole
        prev = /[=!<>&|+\-*%]/.test(c) && /^[=!<>&|+\-*%]{1,2}$/.test(prev) && src[i - 1] === prev.slice(-1) ? prev + c : c;
        i++;
    }
    return out;
}

/** Does a quoted text read like something a page draws (a label, a state, a sentence)? */
function drawn(lit) {
    const s = lit.text.trim();
    if (!/^[A-Z]/.test(s) || !/[A-Za-z]{2}/.test(s) || UNIT.test(s)) return false;
    // one word with a path, a key or an identifier in it: 'ArrowUp', 'A.B', 'p96_video', 'E_APP'
    if (!/\s/.test(s) && (/[a-z][A-Z]/.test(s) || /[\/_=.#@$\\<>{}[\]|]/.test(s))) return false;
    // markup, a path or a format string
    if (/^<|\.(js|json|png|ttf|so|py)\b|^[A-Z]:\\|%[sd]/.test(s)) return false;
    // an object key ({ 'Fault': ...) and a compared value (=== 'Ready', case 'Ready':)
    if (lit.after === ':' && /[{,]$/.test(lit.before)) return false;
    if (lit.before === 'case' || /[=!]=$/.test(lit.before) || /^[=!]==?$/.test(lit.after)) return false;
    if (NOT_DRAWN.test(lit.source)) return false;
    return true;
}

function files(dir, list) {
    let names;
    try { names = fs.readdirSync(dir); } catch (e) { return list; }
    names.sort().forEach((f) => {
        const p = path.join(dir, f);
        let st;
        try { st = fs.statSync(p); } catch (e) { return; }
        if (st.isDirectory()) { if (!SKIP_DIRS.test(f)) files(p, list); }
        else if (/\.js$/.test(f) && !SKIP_FILES.test(f) && st.size <= MAX_BYTES) list.push(p);
    });
    return list;
}

/** Every drawn-looking quoted text under apps/, lib/ and kit/runtime/ of a tree, sorted, once each. */
function scan(root) {
    const seen = new Set();
    DIRS.forEach((d) => files(path.join(root || ROOT, d), []).forEach((f) => {
        literals(fs.readFileSync(f, 'utf8')).forEach((lit) => { if (drawn(lit)) seen.add(lit.text.trim()); });
    }));
    return Array.from(seen).sort();
}

/**
 * The texts the apps' modules hold once loaded: the popups, the help topics, the settings rows and their choices. A text
 * written over several lines of source is one text only here, so the scan above never sees it whole. The names that
 * hold a drawn text are listed (DRAWN_KEYS); an app's main.js is left out, it starts the app.
 */
const DRAWN_KEYS = /^(text|note|title|label|hint|sub|body|name|group|what|more|why|do)$/;
function walk(o, depth, seen, out) {
    if (!o || depth > 8 || seen.has(o)) return;
    seen.add(o);
    Object.keys(o).forEach((k) => {
        let v;
        try { v = o[k]; } catch (e) { return; }
        if (typeof v === 'string') { if ((DRAWN_KEYS.test(k) || (Array.isArray(o) && /[a-z] [a-z]/.test(v))) && /[A-Za-z]{3}/.test(v) && /[a-z]/.test(v)) out.add(v.trim()); }
        else if (v && typeof v === 'object') walk(v, depth + 1, seen, out);
    });
}
function held(root) {
    const out = new Set(), apps = path.join(root || ROOT, 'apps');
    fs.readdirSync(apps).forEach((app) => {
        let names;
        try { names = fs.readdirSync(path.join(apps, app)); } catch (e) { return; }
        names.filter((f) => /\.js$/.test(f) && f !== 'main.js' && !SKIP_FILES.test(f)).forEach((f) => {
            let m;
            try { m = require(path.join(apps, app, f)); } catch (e) { return; }   // a part that needs the car's own modules
            walk(m, 0, new Set(), out);
        });
        try { walk(JSON.parse(fs.readFileSync(path.join(apps, app, 'app.json'), 'utf8')).settings || {}, 0, new Set(), out); } catch (e) { /* no app */ }
    });
    walk(require(path.join(root || ROOT, 'lib', 'ui.js')), 0, new Set(), out);
    return Array.from(out).sort();
}
/** held() in a process of its own: a module may keep a timer or change something shared. */
function built(root) {
    const r = require('child_process').spawnSync(process.execPath, [__filename, '--held', root || ROOT], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (r.status !== 0) throw new Error('i18n_static --held: ' + (r.stderr || r.error));
    return r.stdout.split('\n').filter((l) => l[0] === '"').map((l) => JSON.parse(l));
}

module.exports = { literals, drawn, scan, built };

if (require.main === module) {
    const own = process.argv[2] === '--held';
    process.stdout.write((own ? held(process.argv[3]) : scan()).map((s) => JSON.stringify(s)).join('\n') + '\n', () => process.exit(0));
}
