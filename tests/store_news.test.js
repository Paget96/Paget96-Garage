// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * What's new under the description on an app's page in the MGU Store (tools/store_news.js): every app has it, in every
 * language it has a text in, the version of the package first, inside the updater's length, only signs the Store draws.
 *
 *   node tests/store_news.test.js
 */
const assert = require('assert');
const cp = require('child_process');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const { storeText, REPAIRS, MAX } = require('../tools/store_news');
const { newsFor } = require('../lib/news');
const app = (id) => JSON.parse(fs.readFileSync(path.join(ROOT, 'apps', id, 'app.json'), 'utf8'));
const IDS = fs.readdirSync(path.join(ROOT, 'apps'));
const RU = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'catalog_texts', 'ru.json'), 'utf8'));
let n = 0;
function test(name, fn) { fn(); n++; console.log('ok  ' + name); }

test('every app: the description, a free line, the version of the package, then its lines, newest first', () => {
    IDS.forEach((id) => {
        const a = app(id), t = storeText({ title: a.title, version: a.version, description: a.description });
        assert.ok(t.startsWith(a.description + '\n\nWhat\'s new ' + a.version + '\n\u00b7 '), id + ': ' + t);
        assert.ok(t.length <= MAX && t === t.trim(), id + ': ' + t.length + ' characters');
        const first = newsFor(a.title).filter((e) => e[0] === a.version), lines = t.split('\n').slice(3);
        assert.strictEqual(lines[0], '\u00b7 ' + (first.length ? first[0][1] : REPAIRS.en), id);
        // the Store's own font: letters, digits and these; anything else is drawn as "?" (package/fonts/inter.json)
        assert.ok(/^[\x20-\x7e\n\u00b0\u00b7\u2026\u2192]+$/.test(t), id + ': a sign the Store does not draw');
    });
});

test('Russian under the Russian description', () => {
    Object.keys(RU).forEach((id) => {
        const a = app(id), t = storeText({ title: a.title, version: a.version, description: RU[id].description, lang: 'ru' });
        assert.ok(t.startsWith(RU[id].description + '\n\nЧто нового ' + a.version + '\n\u00b7 '), id);
        assert.ok(t.length <= MAX, id);
        t.split('\n').slice(3).forEach((l) => assert.ok(/[а-я]/i.test(l), id + ': ' + l));
    });
});

test('an older line says its version; no news, a language without words: the description alone', () => {
    const news = newsFor('HUD'), t = storeText({ title: 'HUD', version: news[0][0], description: 'x' }).split('\n');
    const i = news.findIndex((e) => e[0] !== news[0][0]);
    assert.strictEqual(t[3 + i], '\u00b7 ' + news[i][0] + ': ' + news[i][1]);
    assert.strictEqual(storeText({ title: 'NO SUCH APP', version: '1.0.0', description: 'x' }), 'x');
    assert.strictEqual(storeText({ title: 'HUD', version: '9.9.9', description: 'x', lang: 'de' }), 'x');
    assert.strictEqual(storeText({ title: 'HUD', version: '9.9.9', description: 'x'.repeat(990) }), 'x'.repeat(990), 'no heading without a line');
});

test('the catalog carries it: the text of an app and of its languages', () => {
    let py = null;
    ['python3', 'python'].some((p) => { try { cp.execFileSync(p, ['-c', 'pass'], { stdio: 'ignore' }); py = p; return true; } catch (e) { return false; } });
    if (!py) { console.log('    skipped: no python'); return; }
    const a = app('p96_hud');
    const code = 'import json, sys; sys.path.insert(0, "tools"); import publish_catalog as P\n' +
        'a = json.loads(sys.argv[1]); print(json.dumps(P.with_news(a, P.catalog_texts({s["id"] for s in P.specs()})["p96_hud"])))';
    const got = JSON.parse(cp.execFileSync(py, ['-c', code, JSON.stringify(a)], { cwd: ROOT }).toString());
    assert.strictEqual(got[0], storeText({ title: a.title, version: a.version, description: a.description }));
    assert.deepStrictEqual(got[1].ru, { title: RU.p96_hud.title, description: storeText({ title: a.title, version: a.version, description: RU.p96_hud.description, lang: 'ru' }) });
});

console.log(n + ' tests');
