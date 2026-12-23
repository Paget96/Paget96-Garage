// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * Active Sound's decisions, no car wiring and no drawing: the engines that can be chosen, the load from the engine's
 * torque, when the sound may play and why not, the test run, and the demo's numbers.
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const E = (n, k) => k / n;
const alt = (n) => Array.from({ length: n }, (_, i) => i % 2);
const even = (n) => Array.from({ length: n }, (_, i) => E(n, i));
/*
 * The engines, in the order of sound/src/engine.c (tests/p96_activesound.test.js compares them): the firing moments in
 * two turns of the crank and each cylinder's bank; place: where in its bank the drawing has the cylinder that fires. Ours, made up from the firing order alone: no
 * recording and nobody's car.
 */
const ENGINES = [
    { id: 'four', name: 'Four', line: 'Deep and even', shape: 'line', at: even(4), bank: [0, 0, 0, 0], place: [0, 2, 3, 1] },
    { id: 'six', name: 'Straight six', line: 'Smooth, sings when it climbs', shape: 'line', at: even(6), bank: [0, 0, 0, 0, 0, 0], place: [0, 4, 2, 5, 1, 3] },
    { id: 'v8', name: 'V8', line: 'A slow, uneven rumble', shape: 'v', at: even(8), bank: [0, 1, 1, 0, 1, 0, 0, 1], place: [0, 3, 1, 1, 2, 2, 3, 0] },
    { id: 'v8sport', name: 'V8 sport', line: 'Hard and high, no rumble', shape: 'v', at: even(8), bank: alt(8), place: [0, 3, 2, 1, 3, 0, 1, 2] },
    { id: 'v10', name: 'V10', line: 'Bright, climbs to a howl', shape: 'v', at: even(10), bank: alt(10), place: [0, 0, 4, 4, 1, 1, 2, 2, 3, 3] },
    { id: 'v12', name: 'V12', line: 'The smoothest and the highest', shape: 'v', at: even(12), bank: alt(12), place: [0, 5, 4, 1, 2, 3, 5, 0, 1, 4, 3, 2] },
    { id: 'five', name: 'Five', line: 'Uneven, with a growl', shape: 'line', at: even(5), bank: [0, 0, 0, 0, 0], place: [0, 1, 3, 4, 2] },
    { id: 'flat', name: 'Flat four', line: 'A loose, burbling beat', shape: 'flat', at: even(4), bank: [0, 0, 1, 1], place: [0, 1, 0, 1] },
];
const indexOf = (id) => { const i = ENGINES.findIndex((e) => e.id === id); return i < 0 ? 1 : i; };

const isNum = (v) => typeof v === 'number' && isFinite(v);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** km/h from Vehicle2.statusCarSpeed2, or null (65535: no value, F230). */
function speedOf(v) {
    const r = v && typeof v === 'object' ? v.speedVehicleCentreOfGravity : undefined;
    if (!isNum(r) || r >= 65535 || r < 0) return null;
    const k = r * 0.015625;
    return k <= 400 ? k : null;
}
const GEARS = { G1: 1, G2: 2, G3: 3, G4: 4, G5: 5, G6: 6, G7: 7, G8: 8, G9: 9, G10: 10, R: -1, N_OR_P: 0 };
/** VehicleInformation.statusGearboxDrive: 1 to 10, -1 reverse, 0 N or P, undefined not known. */
const gearOf = (x) => (typeof x === 'number' ? (x >= 3 && x <= 12 ? x - 2 : x === 1 ? -1 : x === 2 ? 0 : undefined) : GEARS[x]);

/**
 * How hard the engine works, -1 (pushed by the car) to 1 (its full torque). From the torque the car sends; a car that
 * sends none: from how fast the engine speed climbs or falls. The accelerator pedal is not used: its number jumps.
 */
class Load {
    constructor() { this.v = 0; this.rpm = null; this.at = 0; this.by = null; }
    feed(rpm, torque, full, t) {
        const dt = this.rpm === null ? 0 : (t - this.at) / 1000;
        if (isNum(torque)) { this.v = clamp(torque / (full > 0 ? full : 400), -1, 1); this.by = 'torque'; }
        else if (dt > 0.02 && dt < 1) {
            const to = clamp(0.25 + (rpm - this.rpm) / dt / 1500, -0.6, 1);
            this.v += (to - this.v) * Math.min(1, dt * 4);
            this.by = 'rpm';
        }
        this.rpm = rpm; this.at = t;
        return this.v;
    }
}

const PARK_KMH = 15;            // after reverse, quiet until the car is out of the parking space
const HOLD_MS = 900;            // a reason to be quiet is over for this long before the sound comes back
const IDLE_MS = 5000;           // the engine off this long (start stop, a hybrid): the music gets its loudness back
/**
 * Whether the sound may play now. look(s, t) with s = { on, listen, call, gear, speed, rpm, prompt } gives
 * { play, why }: why is 'off', 'call', 'reverse', 'parking', 'prompt', 'wait' (no engine speed from the car),
 * 'engine' (it stands), 'soon' (a reason just ended) or 'plays'.
 */
class Gate {
    constructor() { this.parking = false; this.clearAt = -Infinity; this.ranAt = -Infinity; }
    look(s, t) {
        if (s.gear === -1) this.parking = true;
        else if (this.parking && isNum(s.speed) && s.speed > PARK_KMH) this.parking = false;
        // the test run (listen) plays only while the car stands: a car just parked in reverse may play it
        const no = s.call ? 'call' : s.gear === -1 ? 'reverse' : this.parking && !s.listen ? 'parking' : s.prompt ? 'prompt' : null;
        if (no) this.clearAt = t + HOLD_MS;
        if (!s.on && !s.listen) return { play: false, why: 'off' };
        if (no) return { play: false, why: no };
        if (t < this.clearAt) return { play: false, why: 'soon' };
        if (s.listen) return { play: true, why: 'plays' };
        if (s.rpm > 0) this.ranAt = t;
        if (!isNum(s.rpm)) return { play: false, why: 'wait' };
        return s.rpm > 0 || t - this.ranAt < IDLE_MS ? { play: true, why: 'plays' } : { play: false, why: 'engine' };
    }
}

/** The test run: idle, three presses of the pedal, and off it. Seconds in, { rpm, load } out, null when over. */
const RUN = [[0, 850, 0.05], [0.7, 850, 0.05], [1.3, 3600, 0.9], [1.6, 3400, -0.4], [2.3, 1500, -0.4], [3.1, 5200, 1], [3.4, 5000, -0.5], [4.3, 1700, -0.4], [5.3, 6300, 1], [5.6, 6100, -0.5], [7.2, 950, -0.2], [7.8, 850, 0.05]];
const RUN_S = RUN[RUN.length - 1][0];
function runAt(s) {
    if (s < 0 || s >= RUN_S) return null;
    let i = 1;
    while (RUN[i][0] <= s) i++;
    const a = RUN[i - 1], b = RUN[i], f = (s - a[0]) / (b[0] - a[0]);
    return { rpm: a[1] + (b[1] - a[1]) * f, load: b[2] };
}

/*
 * What else plays through the front speakers. The names are the audio manager's own; which ones a car has is not known
 * for every car, so they are sorted by the words in them. A source that speaks or warns: our sound goes quiet for it.
 */
const ALWAYS = /pdc|park|warn|gong|chime|alarm|emerg|ecall/i;
const PROMPT = /nav|guid|speech|voice|sds|tts|dialog|phone|call|ringt|traffic|announc|notif|message|sms|interrupt/i;
const SPEAKS_MS = 90000;
/** ms: how long it plays already. Speech ends within a minute; what goes on longer is a music source with such a name. */
function isPrompt(name, ms) {
    const n = String(name || '');
    return ALWAYS.test(n) || (PROMPT.test(n) && !/media|entertain/i.test(n) && !(ms > SPEAKS_MS));
}

/** The demo's drive: pulling through three gears, a lift, and again; nothing of it is played. */
const Demo = {
    values(t) {
        const s = (t / 1000) % 16, g = s < 4 ? 0 : s < 8 ? 1 : s < 12 ? 2 : 3, f = (s % 4) / 4;
        if (g === 3) return { rpm: 5200 - 3300 * f, load: -0.35, speed: 118 - 26 * f, gear: 5, torque: -60 };
        const rpm = 2300 + 3300 * f;
        return { rpm: rpm, load: 0.82 - 0.15 * f, speed: [42, 66, 94][g] + 24 * f, gear: 3 + g, torque: 330 - 60 * f };
    },
};

module.exports = { ENGINES, indexOf, isNum, clamp, speedOf, gearOf, Load, Gate, runAt, RUN_S, isPrompt, SPEAKS_MS, Demo, PARK_KMH, HOLD_MS, IDLE_MS };
