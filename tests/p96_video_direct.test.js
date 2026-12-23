// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Video's short way to YouTube (apps/p96_video/direct.js), how youtube.js uses it before yt-dlp, and the small pictures
 * (thumbs.js): the answers read, the visitor's number sent back, a refused connection, one more try for a broken one,
 * yt-dlp for the rest, an address that does not play asked for the other way, the pictures two at a time, decoded in
 * pieces, kept for the saved links only. No network. Plain node, Node 8 compatible:
 *
 *   node tests/p96_video_direct.test.js
 */
const assert = require('assert');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_video');
const D = require(path.join(APP, 'direct'));
const YT = require(path.join(APP, 'youtube'));
const T = require(path.join(APP, 'thumbs'));

const tests = [];
function test(name, fn) { tests.push([name, fn]); }
const ID = 'abcdefghijk', URL = 'https://youtu.be/' + ID;

/* ---------- what YouTube answers ---------- */
const vid = (id, o) => ({ videoRenderer: Object.assign({ videoId: id, title: { runs: [{ text: 'Title ' }, { text: id.slice(-1) }] }, ownerText: { runs: [{ text: 'Channel' }] }, lengthText: { simpleText: '9:12' } }, o) });
const FOUND = { contents: { a: [{ itemSectionRenderer: { contents: [
    { adSlotRenderer: { x: vid('advert00000') } }, vid('aaaaaaaaaa1'), { reelShelfRenderer: { items: [vid('short000000')] } },
    vid('aaaaaaaaaa2', { lengthText: undefined, badges: [{ metadataBadgeRenderer: { style: 'BADGE_STYLE_TYPE_LIVE_NOW' } }] }), vid('bad id'),
] } }] } };
const fmt = (o) => Object.assign({ url: 'https://r1.example.com/v?x=' + JSON.stringify(o).length, bitrate: 1000 }, o);
const V720 = fmt({ mimeType: 'video/mp4; codecs="avc1.4d401f"', width: 1280, height: 720 });
const A2 = fmt({ mimeType: 'audio/mp4; codecs="mp4a.40.2"', audioChannels: 2, bitrate: 128000 });
const answer = (formats, o) => Object.assign({ playabilityStatus: { status: 'OK' }, videoDetails: { title: 'A lap', lengthSeconds: '552' }, streamingData: { adaptiveFormats: formats } }, o);

test('the id in every form of a YouTube address, and nothing else', () => {
    ['https://www.youtube.com/watch?v=', 'youtu.be/', 'https://m.youtube.com/watch?list=x&v=', 'https://youtube.com/shorts/', 'https://www.youtube.com/live/', 'https://www.youtube-nocookie.com/embed/']
        .forEach((a) => assert.strictEqual(D.videoId(a + ID), ID, a));
    ['https://www.youtube.com/playlist?list=PLabcdefghijk', 'https://example.com/watch?v=' + ID, 'https://youtu.be/' + ID + 'x', 'https://example.com/?u=https://youtu.be/' + ID, '', null]
        .forEach((a) => assert.strictEqual(D.videoId(a), null, String(a)));
});
test('the search: its videos in order, no adverts or shorts, a live one without a length', () => {
    assert.deepStrictEqual(D.parseFound(FOUND), [
        { id: 'aaaaaaaaaa1', title: 'Title 1', channel: 'Channel', duration: 552, live: false }, { id: 'aaaaaaaaaa2', title: 'Title 2', channel: 'Channel', duration: 0, live: true }]);
    [null, {}, { contents: {} }, { contents: [1, 'a', null] }].forEach((o) => assert.strictEqual(D.parseFound(o), null));
    assert.strictEqual(D.seconds('1:02:33'), 3753); assert.strictEqual(D.seconds('LIVE'), 0);
});
test('the address: H.264 up to 720 and stereo AAC in the video\'s language', () => {
    const big = fmt({ mimeType: 'video/mp4; codecs="avc1.640028"', width: 1920, height: 1080 }), vp9 = fmt({ mimeType: 'video/webm; codecs="vp9"', width: 1280, height: 720 });
    const small = fmt({ mimeType: 'video/mp4; codecs="avc1.4d401e"', width: 640, height: 360 }), six = fmt({ mimeType: 'audio/mp4; codecs="mp4a.40.2"', audioChannels: 6, bitrate: 400000 });
    const r = D.pick(answer([big, vp9, small, V720, six, A2]));
    assert.ok(r.ok && r.url === V720.url && r.audio === A2.url && r.dur === 552 && r.title === 'A lap' && r.ua === D.UA);
    const up = fmt({ mimeType: 'video/mp4; codecs="avc1"', width: 720, height: 1280 });
    assert.strictEqual(D.pick(answer([small, up, A2])).url, up.url, 'a phone\'s upright video');
    const de = Object.assign({}, A2, { url: 'https://r1.example.com/de', bitrate: 200000, audioTrack: { audioIsDefault: false } }), own = Object.assign({}, A2, { url: 'https://r1.example.com/own', audioTrack: { audioIsDefault: true } });
    assert.strictEqual(D.pick(answer([V720, de, own])).audio, own.url, 'not a dubbed voice');
    [['LOGIN_REQUIRED', { playabilityStatus: { status: 'LOGIN_REQUIRED' } }], ['live', answer([V720, A2], { videoDetails: { isLive: true } })], ['no plain address', answer([big, A2])],
        ['no plain address', answer([Object.assign({}, V720, { url: 'file:///etc/passwd' }), A2])], ['no status', null]].forEach((x) => assert.deepStrictEqual(D.pick(x[1]), { ok: false, why: x[0] }));
});
test('the visitor\'s number: asked for first, sent back, a new one once when it is refused', () => {
    const d = new D.Direct({ now: () => 1000 }), asked = [];
    let n = 0;
    d.request = (o) => {
        asked.push(o);
        const what = /v1\/(\w+)/.exec(o.path)[1], v = o.head['X-Goog-Visitor-Id'];
        const body = what === 'visitor_id' ? { responseContext: { visitorData: 'visitor' + (++n) + '%3D%3D' } } : v === 'visitor2==' ? answer([V720, A2]) : { playabilityStatus: { status: 'LOGIN_REQUIRED' } };
        return Promise.resolve({ status: 200, body: Buffer.from(JSON.stringify(body)), t: { all: 1, bytes: 1 } });
    };
    return Promise.all([d.warm(), d.warm()]).then(() => {
        assert.strictEqual(asked.length, 1, 'one question for two that wait');
        return d.address(ID);
    }).then((x) => {
        assert.ok(x.r.ok);
        assert.deepStrictEqual(asked.map((o) => /v1\/(\w+)/.exec(o.path)[1]), ['visitor_id', 'player', 'visitor_id', 'player']);
        assert.strictEqual(asked[3].body.context.client.visitorData, 'visitor2==');
        assert.ok(asked.every((o) => o.host === D.HOST && !o.head.Authorization && !o.head.Cookie), 'nobody is signed in');
    });
});
test('a connection that is refused is an error with its reason, not a throw', () => new Promise((ok) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const port = s.address().port; s.close(() => ok(port)); });
}).then((port) => new D.Direct().request({ host: '127.0.0.1', port: port, path: '/', ms: 3000 })).then(() => assert.fail('answered'), (e) => {
    assert.strictEqual(e.code, 'ECONNREFUSED'); assert.ok(D.offline(e)); assert.ok(e.t && e.t.all >= 0);
}));

/* ---------- YouTube first, yt-dlp for the rest ---------- */
const LONG = JSON.stringify({ title: 'long', duration: 5, url: 'https://long.example.com/v' });
const GOOD = { r: { ok: true, url: 'https://r1.example.com/v', audio: 'https://r1.example.com/a', ua: 'x', dur: 9, live: false, title: 't' }, t: { name: 1, connect: 2, answer: 3, all: 400, bytes: 2048 } };
const broke = (code) => Object.assign(new Error(code), { code: code });
function rig(address, search, ready) {
    const r = { t: 0, asked: 0, runs: 0, stopped: 0, says: [] };
    r.yt = new YT.YouTube({ now: () => r.t, ready: () => ready !== false, log: { info: (s) => r.says.push(s), warn: (s) => r.says.push(s) },
        direct: { address: () => { r.asked++; return address(r.asked); }, search: () => { r.asked++; return search(r.asked); } },
        run: () => {
            r.runs++;
            let end;
            const p = new Promise((res) => { end = res; if (!r.hang) setTimeout(() => res({ code: 0, out: LONG, err: '' }), 1); });
            p.stop = () => { r.stopped++; end({ code: -1, out: '', err: '', why: 'stop' }); };
            return p;
        } });
    return r;
}
test('a video: YouTube\'s own answer, without yt-dlp; asked ahead, Play has it already', () => {
    const r = rig(() => Promise.resolve(GOOD));
    r.yt.ahead(URL, false);
    return r.yt.resolve(URL).then((x) => {
        assert.ok(x.ok && x.way === 'direct' && x.url === GOOD.r.url);
        assert.strictEqual(r.asked, 1); assert.strictEqual(r.runs, 0);
        assert.ok(/^YouTube 0\.4 s/.test(r.yt.said.address), r.yt.said.address);
        assert.ok(!r.says.some((s) => s.indexOf(ID) >= 0 || /https?:/.test(s)), 'the log has neither the id nor an address');
        // it did not play: yt-dlp is asked, and stays asked for this link
        assert.strictEqual(r.yt.forget(URL), true);
        return r.yt.resolve(URL);
    }).then((x) => {
        assert.ok(x.ok && /long\.example/.test(x.url)); assert.strictEqual(r.asked, 1); assert.strictEqual(r.runs, 1);
        assert.strictEqual(r.yt.forget(URL), false, 'the long way\'s own failure starts nothing by itself');
    });
});
test('a refusal, a playlist or a site goes to yt-dlp; without it the page says so', () => {
    const r = rig(() => Promise.resolve({ r: { ok: false, why: 'live' }, t: GOOD.t })), none = rig(() => Promise.resolve({ r: { ok: false, why: 'live' }, t: GOOD.t }), null, false);
    return r.yt.resolve(URL).then((x) => {
        assert.ok(x.ok); assert.strictEqual(r.runs, 1);
        return r.yt.resolve('https://www.youtube.com/playlist?list=PL1');
    }).then(() => { assert.strictEqual(r.asked, 1); assert.strictEqual(r.runs, 2); return none.yt.resolve(URL); })
        .then((x) => assert.ok(!x.ok && /not installed/.test(x.why) && none.runs === 0));
});
test('the other way: the page says why, and the report keeps what the short way said (the owner\'s car, 2026-12-23)', () => {
    const r = rig(() => Promise.resolve({ r: { ok: false, why: 'LOGIN_REQUIRED' }, t: GOOD.t })), dead = rig(() => Promise.resolve(GOOD));
    return r.yt.resolve(URL).then(() => {
        assert.ok(/^YouTube 0\.4 s.*LOGIN_REQUIRED; then yt-dlp /.test(r.yt.said.address), r.yt.said.address);
        assert.ok(/wanted a sign in/.test(r.yt.slowSays(URL)));
        return dead.yt.resolve(URL);
    }).then(() => {
        dead.yt.forget(URL, 'The server does not give this video to the car.');
        return dead.yt.resolve(URL);
    }).then(() => {
        assert.ok(/^YouTube 0\.4 s.*did not play: The server does not give this video to the car\.; then yt-dlp /.test(dead.yt.said.address), dead.yt.said.address);
        assert.ok(/did not start/.test(dead.yt.slowSays(URL)));
        assert.ok(/^Finding the video another way/.test(dead.yt.slowSays('https://youtu.be/xxxxxxxxxxx')));
    });
});
test('the internet: a broken connection is tried once more, none at all is said at once', () => {
    const again = rig((n) => (n === 1 ? Promise.reject(broke('ECONNRESET')) : Promise.resolve(GOOD)));
    const dead = rig(() => Promise.reject(broke('ETIMEDOUT'))), off = rig(() => Promise.reject(broke('ENETUNREACH')), () => Promise.reject(Object.assign(new Error('x'), { step: 'name' })));
    return Promise.all([again.yt.resolve(URL), dead.yt.resolve(URL), off.yt.resolve(URL), off.yt.search('g20')]).then((x) => {
        assert.ok(x[0].ok && again.asked === 2 && again.runs === 0);
        assert.ok(!x[1].ok && x[1].net && dead.asked === 2 && dead.runs === 0);
        assert.ok(!x[2].ok && /No internet/.test(x[2].why) && off.runs === 0);
        assert.ok(!x[3].ok && /Search again/.test(x[3].why));
    });
});
test('stopped while yt-dlp looks: the program ends, and the next Play asks anew', () => {
    const r = rig(() => Promise.resolve({ r: { ok: false, why: 'x' }, t: GOOD.t }));
    r.hang = true;
    const p = r.yt.resolve(URL);
    return new Promise((ok) => setTimeout(ok, 5)).then(() => {
        assert.ok(r.yt.slow(URL)); r.yt.cancel(URL); assert.ok(!r.yt.slow(URL));
        return p;
    }).then((x) => { assert.ok(!x.ok && x.stopped && r.stopped === 1); r.hang = false; return r.yt.resolve(URL); }).then((x) => assert.ok(x.ok));
});
test('the search: YouTube\'s answer; not understood, yt-dlp', () => {
    const list = D.parseFound(FOUND), r = rig(null, (n) => Promise.resolve({ list: n === 1 ? list : null, status: 200, t: GOOD.t }));
    return r.yt.search('g20').then((x) => {
        assert.deepStrictEqual(x.list.map((l) => [l.id, l.dur, l.live]), [['yt:aaaaaaaaaa1', 552, false], ['yt:aaaaaaaaaa2', 0, true]]);
        assert.strictEqual(r.runs, 0);
        return r.yt.search('something else');
    }).then(() => assert.strictEqual(r.runs, 1));
});

/* ---------- the pictures ---------- */
const wait = (f) => new Promise((ok, no) => { let n = 0; const i = setInterval(() => { if (f()) { clearInterval(i); ok(); } else if (++n > 400) { clearInterval(i); no(new Error('never')); } }, 5); });
const name = (i) => 'thumb' + String(1000000 + i).slice(1);
function pics(o) {
    const r = { asked: [], set: [], now: 0, open: [] };
    r.t = new T.Thumbs(Object.assign({ now: () => r.now, set: (id, w, h) => r.set.push([id, w, h]),
        steps: function* () { yield; yield; return { w: 2, h: 2, data: Buffer.alloc(16, 200) }; },
        fetch: (id) => { r.asked.push(id); return new Promise((ok, no) => r.open.push({ ok: () => ok({ status: 200, body: Buffer.from('jpeg') }), no: () => no(broke('ETIMEDOUT')) })); } }, o));
    return r;
}
test('two at a time, in the page\'s order, held while a video is on its way', () => {
    const r = pics(), list = [1, 2, 3].map((i) => ({ id: name(i), keep: false }));
    r.t.want(list, true);
    assert.strictEqual(r.asked.length, 0, 'held');
    r.t.want(list, false);
    assert.deepStrictEqual(r.asked, [name(1), name(2)]);
    r.open[0].ok();
    return wait(() => { r.t.tick(); return r.t.get(name(1)); }).then(() => {
        assert.deepStrictEqual(r.asked, [name(1), name(2), name(3)]);
        assert.strictEqual(r.t.seq, 1); assert.deepStrictEqual(r.set, [[T.IMAGE_ID + 23, 2, 2]]);
        r.t.want([{ id: '../../etc' }, { id: null }], false);
        assert.strictEqual(r.asked.length, 3, 'only a video\'s id becomes an address or a file');
    });
});
test('one that does not come: again after a minute, three times at most', () => {
    const r = pics(), list = [{ id: name(1), keep: false }];
    const once = (k) => { r.t.want(list, false); assert.strictEqual(r.asked.length, k); r.open[k - 1].no(); return wait(() => r.t.miss[name(1)] && r.t.miss[name(1)].n === k && !r.t.busy[name(1)]); };
    return once(1).then(() => { r.t.want(list, false); assert.strictEqual(r.asked.length, 1, 'not at once'); r.now += T.AGAIN_MS; return once(2); })
        .then(() => { r.now += T.AGAIN_MS; return once(3); }).then(() => { r.now += T.AGAIN_MS * 9; r.t.want(list, false); assert.strictEqual(r.asked.length, 3); });
});
test('no more in memory than the pool: the ones not looked at longest go', () => {
    const r = pics({ fetch: () => Promise.resolve({ status: 200, body: Buffer.from('jpeg') }) });
    let k = 0;
    const next = () => { if (k > T.POOL) return Promise.resolve(); const id = name(k++); r.t.want([{ id: name(0) }, { id: id }], false); return wait(() => { r.t.tick(); return r.t.get(id); }).then(next); };
    return next().then(() => {
        assert.strictEqual(Object.keys(r.t.have).length, T.POOL);
        assert.ok(r.t.get(name(0)) && !r.t.get(name(1)) && r.t.get(name(T.POOL)));
        assert.strictEqual(new Set(Object.keys(r.t.have).map((i) => r.t.have[i].image)).size, T.POOL, 'each its own number');
    });
});
test('a saved link\'s picture is kept in the car and read from there, a search\'s is not; Remove takes it', () => {
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'p96th-')), 'thumbs'), quick = { dir: dir, fetch: () => Promise.resolve({ status: 200, body: Buffer.from('jpeg') }) };
    const a = pics(quick), file = path.join(dir, name(1) + '.jpg');
    a.t.want([{ id: name(1), keep: true }, { id: name(2), keep: false }], false);
    return wait(() => { a.t.tick(); return a.t.get(name(1)) && a.t.get(name(2)) && fs.existsSync(file) && fs.readFileSync(file).length === 4; }).then(() => {
        assert.deepStrictEqual(fs.readdirSync(dir), [name(1) + '.jpg']);
        const b = pics({ dir: dir });
        b.t.want([{ id: name(1), keep: true }], false);
        return wait(() => { b.t.tick(); return b.t.get(name(1)); }).then(() => { assert.strictEqual(b.asked.length, 0, 'no internet for it'); b.t.drop(name(1)); return wait(() => !fs.existsSync(file)); });
    }).then(() => { fs.rmdirSync(dir); fs.rmdirSync(path.dirname(dir)); });
});

(async () => {
    let failed = 0;
    for (const [n, fn] of tests) {
        try { await fn(); console.log('ok   ' + n); } catch (e) { failed++; console.log('FAIL ' + n + '\n     ' + (e && e.stack || e)); }
    }
    console.log(failed ? failed + ' failed' : 'all passed');
    process.exit(failed ? 1 : 0);
})();
