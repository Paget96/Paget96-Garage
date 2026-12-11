// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** The side menu (lib/ui.js rail): drawn in the car's full screen layout, tappable while in, gone when slid away. */
const assert = require('assert');
const path = require('path');
const UI = require(path.join(__dirname, '..', 'lib', 'ui'));
const { Recorder } = require(path.join(__dirname, '..', 'kit', 'runtime', 'record'));
let failed = 0;
function test(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack || e)); } }
UI.useRail(true);
function frame() {
    const r = new Recorder(UI.W, UI.H); r.place = { full: true }; r._extra = 190;
    UI.menu(['Now', 'Runs', 'Dyno'], 1, 'main'); UI.title(r, 'TEST'); UI.header(r, {});
    return r;
}
test('every page and How to use and Settings, each a target left of the page', () => {
    UI.setRailShown(1);
    const t = frame().targets.filter((q) => q.key.indexOf('p96rail|') === 0);
    assert.strictEqual(t.length, 5);
    t.forEach((q) => assert.ok(q.x < 0 && q.x + q.w <= 0, q.key));
});
test('slid away: no targets; half way: none either', () => {
    UI.setRailShown(0);
    assert.strictEqual(frame().targets.filter((q) => q.key.indexOf('p96rail|') === 0).length, 0);
    UI.setRailShown(0.4);
    assert.strictEqual(frame().targets.filter((q) => q.key.indexOf('p96rail|') === 0).length, 0);
    UI.setRailShown(1);
});
test('the room below the page grows the content height', () => {
    frame();
    assert.ok(UI.hh() > 392 && UI.bottom() > 504);
});
test('a level down: the rail narrows to a < that goes up, the list is gone', () => {
    let up = 0;
    UI.setUp(() => { up++; }, 'All rules');
    const r = new Recorder(UI.W, UI.H); r.place = { full: true }; r._extra = 190;
    UI.menu(['Now', 'Runs', 'Dyno'], 1, 'main'); UI.setUp(() => { up++; }, 'All rules'); UI.header(r, {});
    assert.strictEqual(r.targets.filter((q) => q.key.indexOf('p96rail|') === 0).length, 0);
    const u = r.targets.find((q) => q.key === 'p96up');
    assert.ok(u && u.x < 0, 'the < is in the rail');
    u.run();
    assert.strictEqual(up, 1);
    assert.ok(UI.railW() <= 130)   // room for the car's back arrow column (84 px) and our < right of it;
    UI.setUp(null);
});
test('a long Settings list: the entry after the chosen one always shows whole, so About can be reached', () => {
    // Lights' Settings on the owner's car (photo 2026-12-11 23:19): seven sections, Statistics chosen, About under the
    // edge, and neither a tap nor the knob could pick it
    const names = ['Lights', 'All apps', 'Display', 'Demo', 'Time', 'Statistics', 'About'];
    UI.setRailShown(1);
    for (let sel = 0; sel < names.length - 1; sel++) {
        let r = null, picked = null;
        // the list glides (G.smooth runs on the clock): frames over a second
        for (let k = 0; k < 60; k++) {
            const until = Date.now() + 20; while (Date.now() < until) { /* the clock moves */ }
            r = new Recorder(UI.W, UI.H); r.place = { full: true }; r._extra = 0;
            UI.menu(['Now', 'Runs', 'Dyno'], 1, 'main'); UI.setUp(() => {}, 'Settings');
            UI.setSubRail(names.map((n) => ({ n: n, icon: 'info' })), sel, (i) => { picked = i; });
            UI.header(r, {});
        }
        const t = r.targets.filter((q) => q.key.indexOf('p96rail|') === 0);
        t.forEach((q) => assert.ok(q.h > 0 && q.y + q.h <= UI.bottom() + 1, q.key + ' inside the list'));
        const next = t.find((q) => q.key === 'p96rail|' + (sel + 1));
        assert.ok(next && next.h >= 70, names[sel] + ' chosen: ' + names[sel + 1] + ' is a whole target');
        next.run(); assert.strictEqual(picked, sel + 1);
    }
    UI.setUp(null);
});
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
