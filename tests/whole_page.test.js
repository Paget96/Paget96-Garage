// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The whole-screen page has another name in the HMI since p96-renderd 0.3.14. An app and a renderer of two versions must
 * never meet on it: the page of the one does not show the surface of the other, and the app would be an empty screen.
 * So the offer has a number of its own (caps 65536), and the older one (512) is neither sent nor taken.
 *   node tests/whole_page.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const { RenderClient } = require(path.join(ROOT, 'kit', 'runtime', 'renderd'));
const log = { info() {}, warn() {}, error() {} };
const msg = (type, words) => { const b = Buffer.alloc(8 + words.length * 4); b.writeUInt32LE(type, 0); b.writeUInt32LE(words.length * 4, 4); words.forEach((v, i) => b.writeUInt32LE(v >>> 0, 8 + i * 4)); return b; };

/** What an app whose page is the whole screen asks for, told these caps. */
function asked(caps) {
    const c = new RenderClient('p96_test', log, { native: true, embed: true, full: true });
    const out = [];
    c._write = (b) => { out.push(b); return true; };
    c._data(Buffer.concat([msg(0x4d520101, [1, 3, caps, 0, 0, 0, 0, 0, 0, 1920, 720, 1024, 60000, 0, 0, 1920, 720]), msg(101, [1, 1920, 720, 1])]));
    const m = out.find((b) => b.readUInt32LE(0) === 0x4d520001);
    return { mode: c.mode, sent: [m.readUInt32LE(8), m.length > 12 ? m.readUInt32LE(12) : 0] };
}
assert.deepStrictEqual(asked(65536), { mode: 'full', sent: [2, 1] });
console.log('ok   the renderer with our page\'s template: the whole screen');
assert.deepStrictEqual(asked(512), { mode: 'layer', sent: [1, 0] });
console.log('ok   an older renderer, or the Store\'s: its own layer, never a page of another name');
assert.deepStrictEqual(asked(0), { mode: 'layer', sent: [1, 0] });
console.log('ok   no template: its own layer');

// an app of before knows 512 alone: the renderer must not send it, and a start's marker of before must not count
const src = (f) => fs.readFileSync(path.join(ROOT, 'renderer', 'src', f), 'utf8');
const caps = /enum \{\s*CAP_TOUCH_ROUTE[\s\S]*?\n\};/.exec(src('proto.h'))[0];
assert.ok(/CAP_EMBED_OWN = 65536,/.test(caps) && !/= 512\b/.test(caps));
assert.ok(/"own"\)\) k = PAGE_FULL/.test(src('pages.c')) && !/strcmp\(name, "full"\)/.test(src('pages.c')));
assert.ok(/line\('own', fullSurfaceId/.test(fs.readFileSync(path.join(ROOT, 'renderer', 'js', 'hmi_template.js'), 'utf8')));
console.log('ok   an app not updated yet is offered no whole screen, nor anyone by a marker of before');
