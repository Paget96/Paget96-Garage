// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * What must never change from one version of a package to the next, and what every package must carry (F241, T315).
 *
 * - The app's uuid and its entry point's uuid: a changed one installs a second copy beside the first. kit/tools/build.py
 *   makes them from the app's id (uuid5 in its own namespace), so they are pinned here: a new app adds its pair once.
 * - The shared files: tools/build.py copies lib/*.js into every app as garage_*.js at each build, so they cannot drift;
 *   what can go wrong is a lib file an app requires that the build does not copy (it happened once, T543).
 *   So every lib/*.js is in LIB, every garage_*.js an app requires is one LIB makes, and no app keeps a copy of its own.
 *
 *   node tests/package_ids.test.js
 */
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const tests = [];
function test(name, fn) { tests.push([name, fn]); }

const NS = '6b1d3a52-8f0e-4c4b-9a77-0d0c4d4e5f10';
// [app uuid, entry point uuid], as the head units have them installed
const PINNED = {
    p96_activesound: ['f753e1f3-6780-56ab-b0a1-8262636fea7c', '42dfdb9f-53db-5bae-86c3-e2e3cd161f6c'],
    p96_datalog: ['519a50c6-4f3a-50a2-801c-0c7d86d9037b', '704b0d9b-8baf-5709-86b5-1df05a5cc780'],
    p96_electric: ['336a81aa-0fa1-554f-9c34-32f222e1e96e', 'f2b59984-ae34-543a-a936-a043be3b8a1b'],
    p96_exhaust: ['13355540-dce3-52c7-bc17-46b2a1569a0f', '7ea3651a-409f-56bf-a880-25f024aec8ed'],
    p96_health: ['61c79cce-b89e-5c5b-8034-92492912f90f', 'b74fd5ad-ff53-5883-b839-abbe7e1874e1'],
    p96_hud: ['1b359c4a-1ecc-5fe0-afbf-659ba1c6433b', 'ebf8fcf3-1d42-5102-94bc-13b4c59fba14'],
    p96_lights: ['b9235a97-8bb7-59d4-90d8-c5e089944043', '2d5e5ac8-3114-58cf-9c65-d9b7a9f5a2d2'],
    p96_roadconditions: ['30f25ad6-61a2-505c-b00a-a374752a6ddc', '4289ddc6-4b1a-5e95-b68b-3b736d7b3060'],
    p96_standby: ['5642afc6-ff96-5400-88fd-9ebaf4059cc0', '92dd6827-d54e-5ea7-be9a-d04700a34ccc'],
    p96_video: ['7cac302e-0abe-5cc7-bc3b-60c20d0c58fb', '686d6751-11e1-5edf-9240-93336ddbf8c3'],
};

/** RFC 4122 version 5, as Python's uuid.uuid5. */
function uuid5(ns, name) {
    const h = crypto.createHash('sha1').update(Buffer.from(ns.replace(/-/g, ''), 'hex')).update(Buffer.from(name, 'utf8')).digest();
    h[6] = (h[6] & 0x0f) | 0x50;
    h[8] = (h[8] & 0x3f) | 0x80;
    const x = h.slice(0, 16).toString('hex');
    return [x.slice(0, 8), x.slice(8, 12), x.slice(12, 16), x.slice(16, 20), x.slice(20)].join('-');
}

const APPS = fs.readdirSync(path.join(ROOT, 'apps')).filter((d) => fs.existsSync(path.join(ROOT, 'apps', d, 'app.json'))).sort();
const KIT_BUILD = fs.readFileSync(path.join(ROOT, 'kit', 'tools', 'build.py'), 'utf8');
const BUILD = fs.readFileSync(path.join(ROOT, 'tools', 'build.py'), 'utf8');

test('the build makes the uuids the same way: its namespace, the app id and what', () => {
    assert.ok(KIT_BUILD.indexOf("NS = uuid.UUID('" + NS + "')") >= 0, 'the namespace changed');
    assert.ok(/def u\(app, what\):\s*\n\s*return str\(uuid\.uuid5\(NS, app \+ ':' \+ what\)\)/.test(KIT_BUILD), 'u() changed');
    assert.ok(KIT_BUILD.indexOf("'uuid': u(app_id, 'app')") >= 0, 'the app uuid is no longer u(app_id, \'app\')');
    assert.ok(KIT_BUILD.indexOf("'uuid': u(app_id, 'entry')") >= 0, 'the entry point uuid is no longer u(app_id, \'entry\')');
});

test('every app keeps its pinned app and entry point uuid', () => {
    assert.strictEqual(uuid5(NS, 'p96_hud:app'), PINNED.p96_hud[0], 'uuid5 here matches Python\'s');
    APPS.forEach((id) => {
        assert.ok(PINNED[id], id + ': a new app: pin its pair here once, [' + uuid5(NS, id + ':app') + ', ' + uuid5(NS, id + ':entry') + ']');
        assert.deepStrictEqual([uuid5(NS, id + ':app'), uuid5(NS, id + ':entry')], PINNED[id], id);
    });
});

const LIB = {};
(BUILD.match(/^LIB = \{([^}]*)\}/m) || ['', ''])[1].replace(/'([^']+\.js)': '([^']+\.js)'/g, (m, a, b) => { LIB[a] = b; return m; });

test('every lib file is copied into the packages', () => {
    assert.ok(Object.keys(LIB).length > 10, 'LIB read from tools/build.py');
    fs.readdirSync(path.join(ROOT, 'lib')).filter((f) => /\.js$/.test(f)).forEach((f) => assert.ok(LIB[f], 'lib/' + f + ' is not in tools/build.py LIB'));
    Object.keys(LIB).forEach((f) => assert.ok(fs.existsSync(path.join(ROOT, 'lib', f)), 'LIB names lib/' + f + ', which is not there'));
});

test('every garage_*.js an app or a lib file requires is one the build makes, and no app keeps its own copy', () => {
    const made = Object.keys(LIB).map((k) => LIB[k]);
    const look = (dir) => fs.readdirSync(dir).filter((f) => /\.js$/.test(f)).forEach((f) => {
        const src = fs.readFileSync(path.join(dir, f), 'utf8'), re = /require\('\.\/(garage_[a-z0-9_]+)'\)/g;
        let m;
        while ((m = re.exec(src))) assert.ok(made.indexOf(m[1] + '.js') >= 0, path.relative(ROOT, path.join(dir, f)) + ' requires ' + m[1] + ', which the build does not make');
    });
    look(path.join(ROOT, 'lib'));
    APPS.forEach((id) => {
        const dir = path.join(ROOT, 'apps', id);
        look(dir);
        fs.readdirSync(dir).forEach((f) => assert.ok(made.indexOf(f) < 0, 'apps/' + id + '/' + f + ': a copy of its own would be overwritten at the build'));
    });
});

let failed = 0;
for (const t of tests) {
    try { t[1](); console.log('ok   ' + t[0]); }
    catch (e) { failed++; console.log('FAIL ' + t[0] + '\n     ' + (e && e.stack || e)); }
}
console.log(tests.length + ' tests, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
