// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Settings, What's new (lib/news.js) and the codes on About: every app has its lines, newest first, none from a version
 * that is not out, all of them in Russian; every line can be reached on both screens; a tap on a link shows its code.
 *
 *   node tests/news.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const { Recorder } = require(path.join(ROOT, 'kit', 'runtime', 'record'));
const UI = require(path.join(ROOT, 'lib', 'ui'));
const { NEWS, newsFor } = require(path.join(ROOT, 'lib', 'news'));
const RU = JSON.parse(fs.readFileSync(path.join(ROOT, 'kit', 'runtime', 'locales', 'garage', 'ru.json'), 'utf8'));
let n = 0;
function test(name, fn) { fn(); n++; console.log('ok  ' + name); }
const num = (v) => v.split('.').reduce((a, x) => a * 10000 + Number(x), 0);

/** One frame of draw(rec): its texts and its targets. */
function frame(draw) {
    const rec = new Recorder(UI.W, UI.H), texts = [], targets = [], text = rec.text;
    rec.text = function (s, x, y) { texts.push({ s: String(s), x: x, y: y }); return text.apply(rec, arguments); };
    rec.target = (x, y, w, h, run, key) => { targets.push({ x: x, y: y, w: w, h: h, run: run, key: key }); };
    draw(rec);
    return { texts: texts, targets: targets };
}
const target = (f, key) => f.targets.filter((t) => t.key === key)[0];

test('every app has news under the title its Settings page has, newest first, and none from a version to come', () => {
    fs.readdirSync(path.join(ROOT, 'apps')).forEach((id) => {
        const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps', id, 'app.json'), 'utf8'));
        const list = newsFor(app.title.toUpperCase());
        assert.ok(list.length, id + ' has no line in lib/news.js');
        assert.ok(num(list[0][0]) <= num(app.version), id + ': ' + list[0][0] + ' is newer than ' + app.version);
        list.forEach((e, i) => { if (i) assert.ok(num(e[0]) <= num(list[i - 1][0]), id + ': ' + e[0] + ' stands under an older one'); });
    });
    assert.deepStrictEqual(newsFor('NO SUCH APP'), []);
    assert.deepStrictEqual(newsFor(), []);
});

test('every line is in Russian', () => {
    Object.keys(NEWS).forEach((k) => NEWS[k].forEach((e) => assert.ok(RU[e[1]], k + ': ' + e[1])));
});

test('What\'s new is a section before About, only where there is news', () => {
    assert.deepStrictEqual(UI.settingsSections([], [], { title: 'HEALTH' }).slice(-2).map((s) => s.n), ['What\'s new', 'About']);
    assert.ok(!UI.settingsSections([], [], { title: 'X' }).some((s) => s.news));
});

test('every line of every app is reached with the down button, inside the page, on a tall and a low one', () => {
    [[1200, 400], [900, 290]].forEach((size) => Object.keys(NEWS).forEach((k) => {
        const seen = [];
        let f = null;
        for (let page = 0; page < 20; page++) {
            f = frame((rec) => UI.newsSection(rec, 40, 120, size[0], size[1], { title: k }));
            f.texts.forEach((t) => {
                assert.ok(t.y <= 120 + size[1], k + ': under the page: ' + t.s);
                if (/^\d+\.\d+\.\d+$/.test(t.s)) seen.push(t.s);
            });
            const down = target(f, 'p96setdown');
            if (!down) break;
            down.run();
        }
        assert.deepStrictEqual(seen, NEWS[k].map((e) => e[0]), k + ' at ' + size);
        for (let up = target(f, 'p96setup'); up; up = target(f, 'p96setup')) { up.run(); f = frame((rec) => UI.newsSection(rec, 40, 120, size[0], size[1], { title: k })); }
    }));
});

test('About: a tap on a line shows its code, a second tap the donate code again, and the lines stay where they are', () => {
    const about = () => frame((rec) => UI.aboutSection(rec, 40, 120, 1200, 380, { onReport: () => {} }));
    const has = (f, s) => f.texts.some((t) => t.s === s);
    let f = about();
    assert.ok(has(f, 'Scan to donate'));
    const before = f.texts.filter((t) => t.s === '@paget96')[0];
    assert.strictEqual(f.targets.filter((t) => /^p96link/.test(t.key)).length, UI.LINKS.length);
    target(f, 'p96link|0').run();
    f = about();
    assert.ok(!has(f, 'Scan to donate') && has(f, 'Scan with your phone'));
    assert.strictEqual(f.texts.filter((t) => t.s === 'Suggest an idea').length, 2, 'the line and the name under the code');
    assert.strictEqual(f.texts.filter((t) => t.s === '@paget96')[0].x, before.x);
    target(f, 'p96link|0').run();
    assert.ok(has(about(), 'Scan to donate'));
});

test('the idea code opens a form that is there', () => {
    const m = /template=(.+)$/.exec(UI.LINKS[0][2]);
    assert.ok(fs.existsSync(path.join(ROOT, '.github', 'ISSUE_TEMPLATE', m[1])));
    UI.LINKS.forEach((l) => assert.ok(/^https:\/\//.test(l[2]), l[0]));
});

console.log(n + ' tests');
