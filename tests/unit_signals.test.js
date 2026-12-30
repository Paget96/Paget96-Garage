// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * tools/unit_signals.py (issues 3 and 12) against a pretend head unit, a list made from our own apps: with everything
 * there no app misses anything; without one interface, one field and one getter each is named, only at the apps that ask
 * for it; one reading command is sent and no copy of the list stays behind. Needs python3:
 *
 *   node tests/unit_signals.test.js
 */
const assert = require('assert');
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
let PY = null;
['python3', 'python'].some((p) => { try { cp.execFileSync(p, ['-c', 'pass'], { stdio: 'ignore' }); PY = p; return true; } catch (e) { return false; } });
if (!PY) { console.log('skip unit_signals.test.js: no python'); process.exit(0); }

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unitsignals-'));
try {
    // a unit that has all our apps ask for
    const full = { interfaces: {}, instanceIDs: {} };
    fs.readdirSync(path.join(ROOT, 'apps')).forEach((app) => {
        const f = path.join(ROOT, 'apps', app, 'app.json');
        if (!fs.existsSync(f)) return;
        const signals = JSON.parse(fs.readFileSync(f, 'utf8')).signals || {};
        Object.keys(signals).forEach((i) => {
            const s = signals[i], u = full.interfaces[i] = full.interfaces[i] || { fields: {}, methods: {}, events: {} };
            const ids = full.instanceIDs[i] = full.instanceIDs[i] || {};
            [].concat(s._instances || '1').forEach((n) => { ids[n] = 1; });
            (s._methods || []).forEach((n) => { u.methods[n] = { id: 1 }; });
            (s._broadcasts || []).forEach((n) => { u.events[n] = { id: 1 }; });
            ((s._find || {}).names || []).forEach((n) => { u.fields[n.replace(/[*^$]/g, '')] = { getter: { id: 1 }, notifier: { id: 1 } }; });
            Object.keys(s).filter((n) => n[0] !== '_').forEach((n) => { u.fields[n] = { getter: { id: 1 }, notifier: { id: 1 }, setter: { id: 1 } }; });
        });
    });
    // what the platform itself reads of an interface that the apps list too (kit/tools/build.py, with_platform)
    full.interfaces['de.bmw.infrastructure.EnvironmentalInformation'].fields.UnitBN2020 = { getter: { id: 1 }, notifier: { id: 1 } };
    const unit = path.join(dir, 'unit.json'), sent = path.join(dir, 'sent.txt'), fake = path.join(dir, 'fake_ssh.py');
    fs.writeFileSync(fake, 'import sys\nopen(sys.argv[1], "w").write(sys.argv[-1])\nsys.stdout.write(open(sys.argv[2]).read())\n');
    const ssh = [PY, fake, sent, unit].join(' ');
    const run = (db) => {
        fs.writeFileSync(unit, JSON.stringify(db));
        return cp.execFileSync(PY, ['tools/unit_signals.py', 'root@unit', '--ssh', ssh], { cwd: ROOT, env: Object.assign({}, process.env, { TMPDIR: dir }) }).toString();
    };
    const block = (out, app) => { const l = out.split(/\r?\n/), a = l.findIndex((x) => x.indexOf(app + ' ') === 0); let b = a + 1; while (/^ {4}/.test(l[b] || '')) b++; return l.slice(a, b); };

    let out = run(full);
    assert.ok(!/not on this unit/.test(out), 'nothing is missing on a unit that has it all:\n' + out);
    assert.strictEqual(fs.readFileSync(sent, 'utf8'), 'cat /etc/oap/someip/someip-interfaces.json', 'one reading command is sent');
    console.log('ok   a unit with every signal: nothing missing, only one file read');

    const less = JSON.parse(JSON.stringify(full));
    delete less.interfaces['de.bmw.dass.TrafficSignRecognition'];
    delete less.interfaces['de.bmw.infotainment.navigation.guiding.Guidance'].fields.finalDestinationInfo;
    delete less.interfaces['de.bmw.infotainment.connectivity.telephony.ConnectivityAggregator'].fields.aggregatedCallState.getter;
    out = run(less);
    const hud = block(out, 'p96_hud');
    assert.strictEqual(hud.length, 4, hud.join('\n'));
    assert.ok(/3 not on this unit/.test(hud[0]));
    assert.ok(hud.some((l) => l.trim() === 'de.bmw.dass.TrafficSignRecognition'), 'the interface');
    assert.ok(hud.some((l) => /Guidance: finalDestinationInfo$/.test(l)), 'the field');
    assert.ok(hud.some((l) => /ConnectivityAggregator: aggregatedCallState \(r\)$/.test(l)), 'the access');
    assert.deepStrictEqual(block(out, 'p96_exhaust').length, 1, 'an app that does not ask for them is not named');
    console.log('ok   a missing interface, field and getter are named, at the app that asks for them');
    assert.deepStrictEqual(fs.readdirSync(dir).filter((f) => /^garage-/.test(f)), [], 'no copy of the list stays');
    console.log('ok   no copy of the unit\'s list stays on the computer');
} finally {
    fs.rmSync(dir, { recursive: true, force: true });
}
