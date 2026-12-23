// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The line icons: every page of every app has one of its own, no entry is three dots, and each icon is drawn in two
 * colours, the second one the theme's (blue by default, turned with the page when it follows the ambient light).
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const UI = require('../lib/ui');
const { Recorder } = require('../kit/runtime/record');
const at = (p) => path.join(__dirname, '..', p);

const src = fs.readFileSync(at('lib/ui.js'), 'utf8');
const i0 = src.indexOf('function drawIcon('), body = src.slice(i0, src.indexOf('\n}\n', i0));
const known = (body.match(/name === '([a-z]+)'/g) || []).map((m) => m.slice(10, -1));
assert(known.length > 40, 'the icons were found: ' + known.length);

// every page name the apps give the menu
const E = require('../apps/p96_electric/pages');
const pages = {
    datalog: require('../apps/p96_datalog/pages').TABS, health: require('../apps/p96_health/view').TABS, hud: require('../apps/p96_hud/pages').TABS,
    lights: require('../apps/p96_lights/pages').TABS, roadconditions: require('../apps/p96_roadconditions/pages').TABS, standby: require('../apps/p96_standby/pages').TABS,
    video: require('../apps/p96_video/pages').TABS, activesound: require('../apps/p96_activesound/pages').TABS,
    electric: ['phev', 'bev', 'mhev', 'none', 'unknown'].reduce((o, k) => o.concat(E.tabsFor({ kind: k, settings: { readings: true } })), []),
};
Object.keys(pages).forEach((app) => {
    assert(pages[app] && pages[app].length, app + ' names its pages');
    pages[app].forEach((n) => assert(known.indexOf(UI.iconFor(n)) >= 0, app + ': the page "' + n + '" has no icon of its own (ICON_OF in lib/ui.js)'));
});
const X = require('../apps/p96_exhaust/model'), caps = {};
X.CAPS.forEach((k) => { caps[k] = true; });
X.groupsFor(caps, null).forEach((g) => assert(known.indexOf(g.icon) >= 0, 'exhaust: "' + g.name + '" has no icon'));
UI.settingsSections([], [], {}).forEach((s) => assert(known.indexOf(s.icon) >= 0, 'Settings: "' + s.n + '" has no icon'));

// nobody asks for the dots
['lib', 'apps'].forEach(function walk(d) {
    fs.readdirSync(at(d)).forEach((f) => {
        const p = d + '/' + f;
        if (fs.statSync(at(p)).isDirectory()) walk(p);
        else if (/\.js$/.test(f)) assert(!/icon: 'more'|\|\| 'more'/.test(fs.readFileSync(at(p), 'utf8')), p + ' draws the three dots for an icon');
    });
});

// two colours in every icon (the plus alone is one sign), one where the caller gives the same twice
const draw = (n, a, b) => { const r = new Recorder(60, 60); UI.drawIcon(r, n, 30, 30, 40, a, b); return Buffer.from(Uint32Array.from(r.words()).buffer).toString('hex'); };
known.concat(['list']).filter((n) => n !== 'plus').forEach((n) => {
    assert.notStrictEqual(draw(n, '#ffffff', '#ff0000'), draw(n, '#ffffff', '#00ff00'), n + ' has a part in the second colour');
    assert.notStrictEqual(draw(n, '#ffffff', '#ff0000'), draw(n, '#222222', '#ff0000'), n + ' has a part in the first colour');
});
// left out, the second colour is the theme's, in both themes
['light', 'dark'].forEach((th) => {
    UI.setTheme(th);
    assert.strictEqual(draw('gauge', '#ffffff'), draw('gauge', '#ffffff', UI.THEMES[th].icon), th + ': the theme\'s own colour');
});
console.log('icons: ' + known.length + ' drawn, every page of every app has one');
