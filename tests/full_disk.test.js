// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** A full disk never costs what was saved before: settings, clips, light sequences. node tests/full_disk.test.js */
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'full-disk-'));

// the settings' own writer, cut from the runtime as it runs (it loads the car's SDK, which is not here)
const src = fs.readFileSync(path.join(__dirname, '../kit/runtime/mgu.js'), 'utf8');
const body = /static writeWhole\(file, text\) \{([\s\S]*?)\n    \}\n/.exec(src)[1];
const settingsWrite = new Function('fs', 'require', 'file', 'text', body);
const clip = require('../lib/clip'), presets = require('../apps/p96_lights/presets');
const WRITERS = {
    settings: (f, n) => settingsWrite(fs, require, f, JSON.stringify({ n: n, name: 'Šišanje' })),
    clips: (f, n) => { const s = new clip.Store({ file: f, keep: 3 }); s.clips = [{ at: n }]; s.save(); },
    sequences: (f, n) => { const l = presets.load('/none'); l[0].name = 'n' + n; presets.save(f, l); },
};
const real = fs.writeSync;
try {
    Object.keys(WRITERS).forEach((name) => {
        const f = path.join(dir, name + '.json');
        WRITERS[name](f, 1);
        const before = fs.readFileSync(f, 'utf8');
        JSON.parse(before);
        // the disk takes a few bytes and then no more
        let left = 5;
        fs.writeSync = (fd, buf, at, len) => {
            if (!left) { const e = new Error('ENOSPC'); e.code = 'ENOSPC'; throw e; }
            left = 0;
            return real(fd, buf, at, Math.min(5, len));
        };
        try { WRITERS[name](f, 2); } catch (e) { assert.strictEqual(e.code, 'ENOSPC'); }
        fs.writeSync = real;
        assert.strictEqual(fs.readFileSync(f, 'utf8'), before, name + ': the saved file stays');
        // it takes them a few at a time: all of it is written
        fs.writeSync = (fd, buf, at, len) => real(fd, buf, at, Math.min(7, len));
        WRITERS[name](f, 3);
        fs.writeSync = real;
        assert.ok(JSON.stringify(JSON.parse(fs.readFileSync(f, 'utf8'))).indexOf('3') > 0, name);
    });
    assert.deepStrictEqual(fs.readdirSync(dir).filter((n) => /tmp$/.test(n)), [], 'nothing left behind');
} finally {
    fs.writeSync = real;
    fs.readdirSync(dir).forEach((n) => fs.unlinkSync(path.join(dir, n)));
    fs.rmdirSync(dir);
}
console.log('full_disk ok');
