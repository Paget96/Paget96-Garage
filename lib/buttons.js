// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * lib/buttons.js - the car's buttons as its head unit announces them (SOME/IP), any button, not only the wheel's list of
 * lib/wheelkey.js, which uses this for its picker and its hold. Only listened to: no getter, no write, no request.
 *
 * Which ones a car announces is not known ahead: the names differ per firmware, and iDrive 8 refuses a whole app that
 * names one it lacks. So none is written in app.json. app.json says "buttons": true (the interfaces of buttons.json) or
 * "all" (every interface of the unit with a field named like a button too); tools/build.py turns that into "_find" rules,
 * and only a build made ON the unit, with its own list of signals at hand, takes the fields that are really there
 * (kit/found-signals.json). A package built elsewhere has none, and the picker then has the wheel's list alone.
 *
 * Read in a car by others: SteeringWheelPushButton skip, roller press, favourite, voice (upstream notes). Every other
 * button is a guess until a driver held it; the picker writes down what changed (wheelkey.js Pick, "Pick:" in a report).
 *
 *   const B = new Buttons({ signals: ctx.signals, log, now });
 *   B.any()  B.want('all' | key | null)   which are listened to now (null: none, after LINGER_MS)
 *   B.pressed(key) -> true | false | null (the car does not announce it now)
 *   B.listen(fn(id, from, to) | null)     every change of a value, from undefined at the first one
 *
 * A key from here: { sig: interface, field, leaf: 'a.b' or '', down: [values], rest }. Node 8.
 */
const LINGER_MS = 10000, DEPTH = 4, KEYS = 64;
const isObj = (o) => !!o && typeof o === 'object';
const short = (n) => n.split('.').pop();
/** The parts of a name: 'statusPushButtonMSA2' -> status push button msa 2. */
const words = (s) => (String(s).match(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+/g) || []).map((w) => w.toLowerCase());

/** Never an app's button, by a word of its name: brakes, gears, stability, the engine, cruise control, safety. */
const NEVER = ['epb', 'emf', 'parkbrake', 'handbrake', 'gear', 'gearbox', 'selector', 'paddle', 'shift', 'dsc', 'dtc', 'asc', 'acc', 'hdc', 'hazard', 'warnblink',
    'resume', 'cruise', 'ignition', 'engine', 'sos', 'ecall', 'emergency', 'airbag', 'horn', 'steering', 'limiter', 'lim'];
const NEVER_IN = /parking_?brake|hand_?brake|park_?bremse|gear_?sel|stability|hazard|warnblink|start_?engine|motor_?start|speed_?limit|emergency|notruf/i;
const named = (k) => k.field + '.' + k.leaf;
const never = (k) => NEVER_IN.test(named(k)) || words(named(k).replace(/SteerWheel|SteeringWheel/g, '')).some((w) => NEVER.indexOf(w) >= 0);

/** The ones known by name: what to call them, what else they do in the car, and their values that are no press. */
const KNOWN = [
    { as: 'prev', re: /^statusSearchSwitch1/, down: (v) => v === 1 || /ABWAERTS|LINKS/.test(v), none: [3], name: 'Skip back key', job: 'It also goes to the previous track or station.' },
    { as: 'next', re: /^statusSearchSwitch1/, down: (v) => v === 2 || /AUFWAERTS|RECHTS/.test(v), none: [3], name: 'Skip forward key', job: 'It also goes to the next track or station.' },
    { as: 'roller', re: /^statusRotaryPress/, name: 'Wheel roller, pressed', job: 'It also picks in the list in front of the driver.' },
    { as: 'fav', re: /^operationSteerWheelFAV/, name: 'Wheel favourite key', job: 'It also does the job the car has for it.' },
    { as: 'voice', re: /^statusPTTButton/, none: [2, 3, 15], name: 'Voice key', job: 'It also starts the voice assistant.' },
    { as: 'volume', re: /volume/i, name: 'Volume key', job: 'It also changes the volume.' },
    { as: 'phone', re: /phone/i, name: 'Phone key', job: 'It also takes or ends a call.' },
    { as: 'msa', re: /PushButtonMSA/, name: 'Auto start stop key', job: 'It also switches the automatic start stop.' },
    { as: 'lock', re: /PushButtonCentralLock/, name: 'Central lock key', job: 'It also locks or unlocks the doors.' },
    { as: 'beam', re: /PushButtonMainBeam/, name: 'High beam assistant key', job: 'It also switches the high beam assistant.' },
];
const knownAs = (as) => KNOWN.filter((n) => n.as === as)[0] || null;
const known = (k) => KNOWN.filter((n) => n.re.test(named(k)) && (!n.down || k.down.some((v) => n.down(v))))[0] || null;
/** The car's own word for a button nobody named yet: 'statusPushButtonParkDistance' -> 'Button: park distance'. */
function plain(k) {
    const skip = ['status', 'operation', 'push', 'button', 'buttons', 'hmi', 'state', 'switch', 'key'], pick = (s) => words(s).filter((w) => skip.indexOf(w) < 0);
    const f = pick(k.field), l = pick(k.leaf), list = f.concat(l.filter((w) => f.indexOf(w) < 0)).slice(0, 5);
    return 'Button: ' + ((list.join(' ') || short(k.sig)) + (k.down[0] > 1 ? ' ' + k.down[0] : '')).slice(0, 40);
}

const okName = (s, empty) => typeof s === 'string' && s.length <= 160 && (empty && s === '' || /^[\w.${}-]+$/.test(s));
const okVal = (v) => typeof v === 'number' && isFinite(v) || typeof v === 'string' && v.length > 0 && v.length <= 80;
/** A saved key of this kind, checked; null for anything else. */
function sigKey(k) {
    if (!k || !okName(k.sig) || !okName(k.field) || !okName(k.leaf, true) || !Array.isArray(k.down) || !k.down.length || k.down.length > 4 || !okVal(k.rest) ||
        k.down.some((v) => !okVal(v) || v === k.rest)) return null;
    return { sig: k.sig, field: k.field, leaf: k.leaf, down: k.down.slice(), rest: k.rest };
}
const idOf = (k) => k.sig + '|' + k.field + '|' + k.leaf;

/** A value as it counts: a number or an enum's word; null when it says nothing (not filled, invalid, FC and over). */
function norm(v) {
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'number') return isFinite(v) && !(v >= 0xFC) ? v : null;
    return typeof v === 'string' && v && v.length <= 80 && !/UNBEFUELLT|INVALID|UNGUELTIG|NOT_AVAILABLE/i.test(v) ? v : null;
}
/** Nothing pressed, for certain enough: 0, or a word that says so. */
const isRest = (v) => v === 0 || typeof v === 'string' && /NICHT|NOT_|UNBETAETIGT|KEINE|RELEASED|IDLE|^NO_|_OFF$/i.test(v);
/** A field's values one by one: { 'a.b': value }; counters, checksums and qualifiers are no button. */
function leaves(v, at, out, depth) {
    out = out || {}; at = at || ''; depth = depth || 0;
    if (isObj(v)) { if (depth < DEPTH) Object.keys(v).forEach((n) => { if (Object.keys(out).length < KEYS) leaves(v[n], at ? at + '.' + n : n, out, depth + 1); }); return out; }
    if (!/crc|alive|counter|qualifier|timestamp/i.test(short(at))) out[at] = v;
    return out;
}

class Buttons {
    constructor(o) {
        this.o = o; this.now = o.now;
        this.src = null;              // { interface: [fields] } the build found on this unit
        this.asked = null; this.idleAt = null; this.gen = 0;
        this.on = {};                 // interface -> the watch
        this.vals = {};               // id -> value
        this.fn = null;
    }
    sources() {
        if (this.src) return this.src;
        let all = {};
        try { all = this.o.signals && this.o.signals.foundAll ? this.o.signals.foundAll() : {}; } catch (e) { all = {}; }
        const out = {};
        Object.keys(all).forEach((i) => { const f = all[i].filter((n) => /button|switch|press|key|taster|fav|phone|volume/i.test(n)); if (f.length) out[i] = f; });
        return (this.src = out);
    }
    any() { return Object.keys(this.sources()).length > 0; }
    has(k) { const s = this.sources()[k.sig]; return !!s && s.indexOf(k.field) >= 0; }
    listen(fn) { this.fn = fn; }
    want(w) {
        const asked = !w || !this.any() ? null : w === 'all' ? 'all' : this.has(w) ? w.sig + '|' + w.field : null;
        if (asked === this.asked) { this.idleAt = null; return; }
        if (asked === null) {         // a moment without need (the link blinks) ends nothing
            if (this.idleAt === null) this.idleAt = this.now();
            if (this.now() - this.idleAt < LINGER_MS) return;
        }
        this.idleAt = null; this.stop(); this.asked = asked;
        if (asked === null) return;
        const src = this.sources(), gen = this.gen;
        (asked === 'all' ? Object.keys(src) : [w.sig]).forEach((i) => {
            const h = {};
            (asked === 'all' ? src[i] : [w.field]).forEach((f) => { h[f] = (v) => { if (gen === this.gen) this.feed(i, f, v); }; });
            Promise.resolve().then(() => this.o.signals.watch(i, '1', h, this.o.log)).then((r) => {
                if (gen !== this.gen) { if (r && r.shutdown) r.shutdown(); return; }
                this.on[i] = r;
            }).catch((e) => this.o.log.warn('buttons ' + short(i) + ': ' + (e && e.message || e)));
        });
    }
    stop() {
        this.gen++;
        Object.keys(this.on).forEach((i) => { const r = this.on[i]; if (r && r.shutdown) Promise.resolve(r.shutdown()).catch(() => {}); });
        this.on = {}; this.vals = {};
    }
    feed(iface, field, v) {
        const l = leaves(v);
        Object.keys(l).forEach((leaf) => {
            const to = norm(l[leaf]), id = iface + '|' + field + '|' + leaf;
            if (to === null || KNOWN.some((n) => n.none && n.re.test(field) && n.none.indexOf(to) >= 0)) return;
            const from = this.vals[id];
            if (from === to) return;
            this.vals[id] = to;
            if (this.fn) this.fn(id, from, to);
        });
    }
    pressed(k) {
        const r = this.on[k.sig];
        if (!r || !r.available) return null;
        const v = this.vals[idOf(k)];
        return v !== undefined && k.down.indexOf(v) >= 0;
    }
}

module.exports = { Buttons, KNOWN, known, knownAs, never, plain, sigKey, idOf, short, isRest, norm, leaves, words, LINGER_MS };
