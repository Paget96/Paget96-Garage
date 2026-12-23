// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The language is picked in Settings, All apps, and every Garage app follows it at run time (owner 2026-12-15, issue #3
 * asked for Russian). Here: the Russian catalog switches on and off without a restart, sentences with numbers in them are
 * turned whole, every value keeps its {0} places and its line breaks, no value has a long dash, and every letter of every
 * value is in the Cyrillic atlas that each package carries (else a word would be drawn with holes on the car).
 *
 *   node tests/i18n_switch.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const I18N = require('../kit/runtime/i18n');

const RU = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'kit', 'runtime', 'locales', 'garage', 'ru.json'), 'utf8'));
const FONT = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'kit', 'runtime', 'fonts', 'cyrillic.json'), 'utf8'));

assert.deepStrictEqual(I18N.languages().slice(0, 1), ['en']);
assert.ok(I18N.languages().includes('ru'), 'ru is offered');

assert.strictEqual(I18N.t('Settings'), 'Settings');
let changed = 0;
const off = I18N.onChange(() => { changed++; });
assert.strictEqual(I18N.setLanguage('ru'), 'ru');
assert.ok(changed >= 1, 'listeners hear the switch');
assert.strictEqual(I18N.t('Settings'), 'Настройки');
assert.strictEqual(I18N.t('Lap 17'), 'Круг 17');
assert.strictEqual(I18N.t('RUNNING  120 km/h'), 'ЗАЕЗД  120 км/ч');
assert.strictEqual(I18N.t('Fault memory (2)'), 'Ошибки (2)');
assert.strictEqual(I18N.t('active now: Open above 3 000 rpm, back below 2 500'), 'сейчас действует: Открыть выше 3 000 об/мин, вернуть ниже 2 500');
assert.strictEqual(I18N.t('a text no catalog has'), 'a text no catalog has');
assert.strictEqual(I18N.setLanguage('xx'), 'en', 'an unknown language falls back to English');
assert.strictEqual(I18N.t('Settings'), 'Settings');
if (typeof off === 'function') off();

const glyphs = new Set(Object.keys(FONT.sizes[0].glyphs).map(Number));
const holes = new Map();
Object.keys(RU).forEach((k) => {
    const v = RU[k];
    const places = (s) => (s.match(/\{\d\}/g) || []).sort().join();
    assert.strictEqual(places(v), places(k), 'places kept: ' + k);
    assert.strictEqual(v.split('\n').length, k.split('\n').length, 'line breaks kept: ' + k);
    assert.ok(!/[\u2013\u2014]/.test(v), 'no long dash: ' + k);
    for (const ch of v) {
        const cp = ch.codePointAt(0);
        if (cp === 10 || glyphs.has(cp)) continue;
        holes.set(ch, (holes.get(ch) || 0) + 1);
    }
});
assert.strictEqual(holes.size, 0, 'letters not in the Cyrillic atlas: ' + Array.from(holes.keys()).map((c) => JSON.stringify(c) + ' U+' + c.codePointAt(0).toString(16)).join(', '));

const ui = fs.readFileSync(path.join(__dirname, '..', 'lib', 'ui.js'), 'utf8');
assert.ok(/SHARED_KEYS\s*=\s*\[[^\]]*'language'/.test(ui), 'the language is one of the settings every app shares');
// a bare range takes numbers only: these came out as Russian around English words (2026-12-22)
I18N.setLanguage('ru');
assert.strictEqual(I18N.t('4 to 6 °C'), 'от 4 до 6 °C');
assert.ok(!/^от /.test(I18N.t('Any words to go here')), 'words around "to" are no range');
assert.strictEqual(I18N.t('heating to 22 °C, fan 3'), 'обогрев до 22 °C, вентилятор 3');
// nor a sentence that merely holds "of" or ends in a template's word: fault words came out half turned (2026-12-23)
assert.strictEqual(I18N.t('Code 2 of 5'), 'Код 2 из 5');
['Gateway: rotation rate out of range', 'Otherwise check that unit, its wiring and the 12 V battery',
    'the engine computer stored an internal fault'].forEach((s) => assert.strictEqual(I18N.t(s), s, 'a sentence with no translation stays whole'));
// volts is a unit, a small v the mark of a done line; what the driver types is never turned (canvas and recorder, raw)
assert.strictEqual(I18N.t('V'), 'В');
assert.strictEqual(I18N.t('v'), 'v');
{
    const { Recorder } = require('../kit/runtime/record'), rec = new Recorder(400, 200);
    const as = (o) => rec.textWidth('News', 20, Object.assign({ font: 'label' }, o)), en = as({ raw: true });
    assert.notStrictEqual(as({ literal: true }), en, 'a literal text is turned');
    I18N.setLanguage('en');
    assert.strictEqual(as({ literal: true }), en, 'raw is the text as typed');
}
console.log('i18n switch: ok, ' + Object.keys(RU).length + ' Russian texts');
