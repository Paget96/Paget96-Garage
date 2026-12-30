// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * What's new on an app's page in the MGU Store. The Store has no field for it: its page shows the description, line by
 * line, so tools/publish_catalog.py puts the news under it, from the same lib/news.js as Settings, What's new.
 *
 *   <description>
 *
 *   What's new 0.1.270
 *   · a line of this version, one after the other
 *   · 0.1.269: a line of an older version
 *
 * The dot is the one round sign the Store's own font has (package/fonts/inter.json there); a larger bullet is drawn as "?".
 * The page cuts what does not fit its box, from the foot, so the newest stands first. A version without a line of its
 * own says REPAIRS. At most MAX characters: the updater cuts a longer text.
 *
 *   echo '[{"title": "HUD", "version": "0.1.270", "description": "...", "lang": "ru"}]' | node tools/store_news.js
 */
const fs = require('fs');
const path = require('path');
const { newsFor } = require('../lib/news');
const LOCALES = path.join(__dirname, '..', 'kit', 'runtime', 'locales', 'garage');
const HEAD = 'What\'s new';
const REPAIRS = { en: 'Small repairs.', ru: 'Небольшие исправления.' };
const MAX = 1000;

/** The words of a language, or null where a line has no translation: English news under a translated text reads broken. */
function dictOf(lang) {
    if (!lang || lang === 'en') return null;
    const f = path.join(LOCALES, lang + '.json');
    return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
}

/** The description with the app's news under it; o = { title (app.json's), version, description, lang (en when not given) }. */
function storeText(o) {
    const list = newsFor(o.title), dict = dictOf(o.lang), repairs = REPAIRS[o.lang || 'en'];
    const word = (s) => (dict ? dict[s] : s);
    if (!list.length || !repairs || !word(HEAD)) return o.description;
    const lines = list.filter((e) => word(e[1])).map((e) => '\u00b7 ' + (e[0] === o.version ? '' : e[0] + ': ') + word(e[1]));
    if (!list.some((e) => e[0] === o.version)) lines.unshift('\u00b7 ' + repairs);
    let text = o.description + '\n\n' + word(HEAD) + ' ' + o.version, n = 0;
    while (n < lines.length && text.length + 1 + lines[n].length <= MAX) text += '\n' + lines[n++];
    return n ? text : o.description;
}

module.exports = { storeText, REPAIRS, MAX };

if (require.main === module) {
    process.stdout.write(JSON.stringify(JSON.parse(fs.readFileSync(0, 'utf8')).map(storeText)));
}
