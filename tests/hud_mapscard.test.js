// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/** Our turn card and the one Maps on cluster draws (apps/p96_hud/mapscard.js, T778): node tests/hud_mapscard.test.js */
const assert = require('assert'), fs = require('fs'), net = require('net'), os = require('os'), path = require('path');
const { MapsCard, read, EVERY_MS, BUSY_MS, WAIT_MS } = require('../apps/p96_hud/mapscard');

const st = (o) => JSON.stringify(Object.assign({ ev: 'status', state: 'showing', cluster: 1, turn_card: 'top', carplay_card: 0 }, o));
assert.strictEqual(read(st({})), true);
assert.strictEqual(read(st({ turn_card: 'phone' })), true, 'the phone draws the card on its map');
assert.strictEqual(read(st({ turn_card: 'off' })), false);
assert.strictEqual(read(st({ turn_card: 'off', carplay_card: 1 })), true);
assert.strictEqual(read(st({ state: 'idle' })), false, 'no map up, no card');
assert.strictEqual(read(st({ cluster: 0 })), false, 'the map only on the HUD');
assert.strictEqual(read(st({ turn_card_blocked: 'off' })), false);
assert.strictEqual(read(st({ turn_card: undefined })), false, 'a version without the card, and iDrive 8');
assert.strictEqual(read('{"ev":"status","state":"error","reason":"busy"}'), null);
assert.strictEqual(read('{"ev":"log"}'), null);
assert.strictEqual(read('not json'), null);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mapscard-')), sock = path.join(dir, 'ctl.sock');
(async () => {
    const none = new MapsCard(null, sock);
    assert.strictEqual(none.drawn(0), null, 'nothing asked yet');
    none.look(0); await sleep(50);
    assert.strictEqual(none.drawn(50), false, 'Maps on cluster is not there');

    let reply = st({}) + '\n', open = 0, conns = 0, said = '';
    const srv = net.createServer((c) => { conns++; open++; c.on('data', (d) => { said += d; }); c.on('error', () => {}); c.on('close', () => { open--; }); if (reply) c.write('{"ev":"log"}\n' + reply); });
    await new Promise((r) => srv.listen(sock, r));
    const m = new MapsCard(null, sock);
    m.look(0); assert.strictEqual(m.drawn(10), null, 'our card waits for the answer');
    await sleep(80);
    assert.strictEqual(m.drawn(80), true);
    assert.strictEqual(open, 0, 'the line is free again for its own app');
    m.look(EVERY_MS - 1); assert.strictEqual(conns, 1, 'not asked before its time');
    reply = '{"ev":"status","state":"error","reason":"busy"}\n';
    m.look(EVERY_MS); await sleep(1150);
    assert.strictEqual(m.drawn(EVERY_MS + 90), true, 'busy: what was known stays');
    reply = st({ turn_card: 'off' }) + '\n';
    m.look(EVERY_MS + BUSY_MS); await sleep(80);
    assert.strictEqual(m.drawn(EVERY_MS + BUSY_MS + 90), false);
    reply = '';
    const mute = new MapsCard(null, sock);
    mute.look(0); assert.strictEqual(mute.drawn(WAIT_MS - 1), null); assert.strictEqual(mute.drawn(WAIT_MS), false, 'a service that says nothing holds our card no longer');
    mute.close(); m.close(); none.close();
    assert.strictEqual(said, '', 'nothing is ever sent to it');
    await new Promise((r) => srv.close(r)); if (fs.existsSync(sock)) fs.unlinkSync(sock); fs.rmdirSync(dir);
    console.log('ok   hud_mapscard');
})().catch((e) => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
