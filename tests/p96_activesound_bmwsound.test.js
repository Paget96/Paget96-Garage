// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// The names of BMW's own engine sound in the head unit's list of signals: found, sorted, never a crash, nothing written.
const assert = require('assert');
const B = require('../apps/p96_activesound/bmwsound');
const cat = { interfaces: {
    'de.bmw.x.FES': { fields: { statusActualValueTorque2: { notifier: 1 }, engineSoundConfiguration: { getter: 1, notifier: 1, setter: 1 }, statusASDState: { notifier: 1 } }, methods: { setMotorSound: {}, other: {} } },
    'de.bmw.x.AudioSettings': { fields: { soundBass: { getter: 1 } } },
    'de.bmw.x.Tasdeck': { fields: { basdeck: { getter: 1 }, exhaustFlapState: {} } }, 'de.bmw.x.Odd': null } };
const r = B.find(JSON.stringify(cat));
assert.deepStrictEqual(r.lines, ['FES.engineSoundConfiguration:rsw', 'FES.statusASDState:s', 'FES.setMotorSound()', 'Tasdeck.exhaustFlapState:-', 'AudioSettings.soundBass:r']);
assert.strictEqual(r.engine, 4);
assert.deepStrictEqual(B.said(r, 1), ['BMW sound names: 4 of the engine, 1 other', 'FES.engineSoundConfiguration:rsw']);
['', '{', '[]', 'null', '{"interfaces":[]}', '{"interfaces":{}}'].forEach((x) => { const q = B.find(x); assert(Array.isArray(q.lines) && B.said(q, 4).length === 1, x); });
assert.strictEqual(B.read({ statSync() { const e = new Error('no'); e.code = 'EACCES'; throw e; } }).wrong, 'EACCES');
assert.strictEqual(B.read({ statSync: () => ({ size: 10 }), readFileSync: () => JSON.stringify(cat) }).lines.length, 5);
console.log('p96_activesound_bmwsound ok');
