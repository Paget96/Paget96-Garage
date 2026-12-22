// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * drive_answers.js - what one drive answered: reads Datalog's carfacts.txt (Settings, Car facts) and any app logs or
 * reports beside it, and prints for each open question what came and how it decides the question.
 *
 *   node tools/drive_answers.js carfacts.txt [log.txt ...]          the answers
 *   node tools/drive_answers.js --catalog someip-interfaces.json    the same from the head unit's own list, copied by hand
 *   ... --signals                                                   the app.json lines for the names this car has
 *   ... --write                                                     puts them into apps/p96_datalog for a build for THIS
 *                                                                   car only; never commit it: another car may refuse it
 * It decides nothing by itself: a value is printed raw, the rule for reading it stands beside it.
 */
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '..', 'apps', 'p96_datalog');
const CR = require(path.join(APP, 'catalogread'));
const { READS } = require(path.join(APP, 'carfacts'));
const REASON = 'Car facts, a build for one car';

/** rows; q: the question; sig: [interface (last part), field or pattern] pairs; dids; log: a line of an app's log; decide. */
const TABLE = [
    // names from the head unit's own list, then their values on the drive
    { rows: ['T180', 'I121'], q: 'The head unit\'s display language', sig: [[/^HMIContext2?$/, /currentDisplayLanguage/]], decide: 'compare with the language set in the car; a known value lets lib/ui.js follow it when no language was picked' },
    { rows: ['T186'], q: 'The cluster\'s time zone offset', sig: [['KombiIF', /statusTimeZonesOffset|statusTimeDate/]], decide: 'in Serbia in winter the offset is 1 hour: the value that stands for it gives the zero and the step; the summer flag beside it says if summer time is inside' },
    { rows: ['T185'], q: 'Alarm and lock values', sig: [['AntiTheft', /statusDwa/], ['CentralLockingSystemAndPanelStatus2', /lock|panel|status/i]], decide: 'lock and unlock with one door and with all: each value change is one state' },
    { rows: ['T193', 'I133'], q: 'Traffic light seen by the camera', sig: [['TrafficLightRecognitionFrontCameraLegacy', /./]], decide: 'red and green must change with the real light; no value on the whole drive: closed as not sent on this car' },
    { rows: ['T589', 'I471'], q: 'Warning signs seen by the camera', sig: [['TrafficSignRecognition', /./], ['TrafficSignDisplayControl', /./], ['DisplayForesight', /./]], decide: 'a member for stop, give way or works must exist and change; else closed: the car sends limits and no overtaking only' },
    { rows: ['T252', 'T295', 'T339', 'T742', 'I32', 'I227'], q: 'The car in front and the gap to it', sig: [['GapVehicleAhead', /./], ['GapVehicleDrivingAhead', /./], ['DataFrontVehicle', /./], ['StatusDriverAssistanceFunctions', /statusForesight/]], decide: 'a distance or a time that falls while closing in names the source for frontgap.js' },
    { rows: ['T242', 'T397', 'T628', 'T265', 'I350'], q: 'D, S, M and the paddles', sig: [['MDrive', /dataDisplayGearbox|displayProgramGearbox/], ['BasicDataSet', /operationGearSelectorSwitch/], ['FES', /operationPaddleSwitch/], ['VehicleInformation', /DataPowerTrain2|statusGearboxDrive/]], decide: 'the field that changes at D to S and S to M is the source; the paddle field must pulse on each pull' },
    { rows: ['T243', 'I178'], q: 'A faster engine speed', sig: [['BasicDataSet', /statusEngineSpeed/]], rate: true, decide: 'used only if it comes more often than CDS.statusEngineSpeed2 and keeps one fixed ratio to it' },
    { rows: ['T89', 'T109', 'T334', 'T435', 'T567', 'I67'], q: 'Speed and course from the satellites', sig: [['SatellitePositioning', /speed|velocity|course|heading|quality|valid|fix/i], ['GPSData', /speed|velocity|course|heading|quality|valid|fix/i], ['PositioningCAN', /speed|velocity|course|heading/i]], rate: true, decide: 'at 5 a second or more it can check pull times; course at that rate can feed the drift angle; slower: closed as too slow' },
    { rows: ['T316', 'T263', 'I193', 'I240'], q: 'The BC button and the stalk', sig: [['KombiIF', /statusActivationInstrumentPackBC/], ['Light', /IndicatorSteeringColumn/]], decide: 'press BC three times while parked: the field that changes each time is the input' },
    { rows: ['T39', 'T477', 'I417'], q: 'Wheel buttons and roller as a signal', sig: [['SteeringWheelPushButton', /status|operation/i], ['ControllerElements', /status/i], ['FrontCCU', /status/i]], decide: 'a value that changes with the roller or the star key can drive the HUD menu' },
    { rows: ['T790', 'I511'], q: 'The MENU, NAV and MAP buttons', sig: [['ControllerElements', /menu|nav|map|button|key/i], ['FrontCCU', /menu|nav|map|button|key/i]], decide: 'a hold must be seen as pressed for the whole time' },
    { rows: ['T375', 'I299'], q: 'Injection volume, for the consumption coach', sig: [['CDS2', /statusInjectionVolume/]], decide: 'must rise with load and be 0 while coasting in gear; the scale comes from l/h beside it' },
    { rows: ['T381', 'T457', 'T336', 'I318', 'I405'], q: 'The car\'s own speed limit and cruise speed', sig: [['StatusDisplayXADAndSpeed', /statusDisplaySpeed|statusDisplayXAD/], ['StatusDriverAssistanceFunctions', /status/]], log: /car sign:.*/, decide: 'each "car sign" value against the real sign (10 is 50 km/h so far); the set cruise speed must equal the one in the cluster' },
    { rows: ['T390', 'T395', 'T401', 'I343'], q: 'Lanes and road users', sig: [['LaneBoundaries', /./], ['Lanes', /./], ['Road', /./]], decide: 'no name in the list: closed, an app cannot subscribe to them on this head unit' },
    { rows: ['T391', 'I344'], q: 'Scene and the road ahead from the map', sig: [['SichtAbsicht', /./], ['MapData', /./]], decide: 'no name in the list: closed' },
    { rows: ['T427'], q: 'Traffic side at a roundabout', sig: [['CCP', /trafficSide/]], decide: 'one value here (right): seen means it can be used' },
    { rows: ['T454', 'I402'], q: '12 V from the head unit', sig: [['LevelMonitor', /systemVoltage/]], dids: ['5853'], decide: 'the ratio to 5853 at the same moment gives the unit' },
    { rows: ['T498', 'I432'], q: 'The head unit voltage call', sig: [['DiagSysInfraEnv', /./]], catalogOnly: true, decide: 'a method call, never tried here: only its name is read; closed in favour of the row above when that one works' },
    { rows: ['T500', 'I434'], q: 'Oil dipstick and seats', sig: [['Vehicle2', /statusOilDipstick2/], ['BeltContactSeatOccupancy', /./]], decide: 'the oil level against the one in the iDrive menu; belts by buckling the passenger seat once' },
    { rows: ['T238', 'T338'], q: 'Hybrid members', sig: [['Efficiencytainment2', /./]], catalogOnly: true, decide: 'names only here, the values need a plug-in car' },
    { rows: ['T254'], q: 'The board computer\'s averages', sig: [['BcPersonal', /./]], decide: 'the average use and speed against the cluster\'s own' },
    { rows: ['T175', 'T572', 'F393'], q: 'The driver profile', sig: [['SessionManager', /currentUserAccountReference/], ['UserAccount', /./]], decide: 'a text of a fixed length that is there on every start is enough; the content is never kept' },
    { rows: ['T192', 'I132'], q: 'Parking distances', sig: [['ParkDistanceInformationProvision', /./]], decide: 'must fall while backing towards a wall' },
    { rows: ['T782'], q: 'Radio station and its picture', sig: [['RadioStation', /./], ['TunerControl', /./]], catalogOnly: true, topic: /radiost|stationlogo|stationart/i, decide: 'the interface name for Now playing' },
    { rows: ['T549'], q: 'How the map hides the status strip', topic: /infoarea/i, decide: 'no name in the list: it is inside BMW\'s own screen, closed for a signal' },
    { rows: ['T176'], q: 'The phone link\'s Wi-Fi band', topic: /wifiband|frequencyband/i, decide: 'no name in the list: closed, no source without root' },
    { rows: ['T353', 'F457'], q: 'How the list writes enums and types', def: true, decide: 'the def and raw lines show the key' },
    { rows: ['I94'], q: 'Why tyre detection failed', sig: [['TPMSInternalData', /statusWheelTypeChange/]], decide: 'a value while the detection is fine is its rest state' },
    { rows: ['T106'], q: 'Ambient light brightness', sig: [['AmbientLight', /brightnessAmbientLight|currentInteriorLightProfile/]], decide: 'turn the dimmer from least to most: the range for Standby' },
    { rows: ['T629'], q: 'Intake or charge air temperature as a signal', topic: /intaketemp|chargeair|chargetemp/i, decide: 'no name in the list: closed, the engine unit stays the source' },
    // reads of control units
    { rows: ['T100'], q: '12 V battery health', dids: ['59AA', '40AD', '40A9', '5852', '5853', '5854', '402B', '4604'], decide: 'a health or charge percent stays the same parked and driving and lies at 0 to 100 (or 0 to 255)' },
    { rows: ['T101', 'T107', 'T225'], q: 'A finer fuel level', dids: ['5949', '594A', '583B', 'F42F'], decide: 'the one in step with the litres beside it, with smaller steps' },
    { rows: ['T107', 'T225'], q: 'Fuel rate', dids: ['5656', '4521', 'F45E'], decide: 'near 0.5 to 1.5 l/h at idle, 0 while coasting in gear; F45E x 0.05 l/h is the measure for the other two' },
    { rows: ['T412', 'F308'], q: 'Boost and its target', dids: ['580B', '4AB0'], decide: 'FFFF is no value; on this car both must follow the pressure' },
    { rows: ['T441', 'I388'], q: 'Mirror heating', dids: ['D32D', 'D321', '2305', 'E450'], decide: 'switch the rear window heating on once: the byte that changes is the state' },
    { rows: ['T393', 'I84'], q: 'Blind spot lamps', dids: ['D347'], decide: 'two bytes, 0 off, 1 on, 2 to 4 flashing, against the lamp in the mirror' },
    { rows: ['T322'], q: 'The horn read', dids: ['D297'], decide: 'an answer proves the read; its use waits for the owner' },
    { rows: ['wheel keys'], q: 'Which byte is which wheel key', dids: ['E4B4'], log: /^[\d.]+ keys .*/, decide: 'keys are held in the order of the drive steps: the n-th change is the n-th key' },
    { rows: ['T449', 'I93', 'I396'], q: 'Wheel speeds, brakes and front axle torque', dids: ['DBE4', 'DB29', 'DBE5', 'DBF5', 'DBF6', 'DB32'], decide: 'wheel speeds near the speed beside them; pressure and travel 0 at rest and rising with the g along; a refusal says which brake unit this is' },
    { rows: ['T380'], q: 'Tyres from the brake unit', dids: ['DC98', 'DC99', 'DC9A', 'DC9B'], decide: 'the pressure must match TPMS.statusTyrePressure' },
    { rows: ['I517'], q: 'Ride height and dampers', dids: ['DC05', 'DC06', 'DC31', 'D8EC'], decide: 'no answer: this car has no such unit' },
    { rows: ['T788', 'I509'], q: 'Distance until the filter is full of ash', dids: ['48D0'], decide: 'a number of km that falls slowly; compare with the ash Exhaust shows' },
    // what the car sends anyway, and other apps' logs
    { rows: ['T247', 'T257', 'F222', 'F334'], q: 'How often speed and engine speed come', sig: [['Vehicle2', /statusCarSpeed2/], ['CDS', /statusEngineSpeed2/]], rate: true, decide: 'the gap between two values; over 1.5 s while moving would break the stale rule' },
    { rows: ['F208'], q: 'Raw tyre pressure', sig: [['TPMS', /statusTyrePressure/]], decide: '255 with a real pressure in the car means no value' },
    { rows: ['F483'], q: 'What comes when the engine stops', sig: [['CDS', /statusEngineSpeed2/]], rate: true, decide: 'a 0 at engine off, or silence' },
    { rows: ['F317', 'F487'], q: 'The speed of a standing car', sig: [['Vehicle2', /statusCarSpeed2/]], decide: 'exactly 0 or a small number at a stop' },
    { rows: ['T83', 'F126'], q: 'g while standing', log: / car (on|idle): .*g along.*/, decide: 'a steady value over 0.03 g on level ground is an offset to take away' },
    { rows: ['F464'], q: 'The pedal on the bus', sig: [['AcceleratorPedal', /AngleAcceleratorPedal/]], decide: 'it comes: the HUD can use it' },
    { rows: ['T398', 'I351'], q: 'The car\'s shift arrow', sig: [['CDS', /statusGearIndicator/]], decide: 'a value other than 0 at the moment the cluster shows the arrow' },
    { rows: ['T119', 'T268', 'T247', 'I481', 'T87'], q: 'Boost and load at idle and full throttle', log: /to learn: .*|Raw [0-9A-F]{4}: .*/, by: 'Datalog log or report', decide: 'the scale that gives the known pressure beside it at both points' },
    { rows: ['T42', 'T589'], q: 'The car\'s signs against the road', log: /car sign: .*/, by: 'HUD log', decide: 'each value once beside the real sign' },
    { rows: ['T336', 'T381', 'T439', 'F330', 'F408'], q: 'A speed limit from the phone', log: /nav: phone limit .*/, by: 'HUD log', decide: 'a number while Waze or Google Maps guides: a source; "none" and "not sent" for both: closed' },
    { rows: ['T213'], q: 'Turn signals', log: /(turn signal|indicator|body\.Light).*/i, by: 'HUD log', decide: 'which raw value is left and which is right' },
    { rows: ['T438', 'T439', 'T429', 'F314'], q: 'Road numbers, arrival and roundabouts', log: /nav: (?!phone limit).*/, by: 'HUD log', decide: 'exitAngle at a straight on; a number sent only as a picture; whether the destination comes without turns' },
    { rows: ['T183', 'T233', 'F217'], q: 'How long an app takes to start', log: /(start|started|first frame).*\d+ ?ms.*/i, by: 'any app\'s log', decide: 'the slowest step is the one to move' },
    { rows: ['T165', 'F202'], q: 'Values after the head unit slept', log: /start \d{4}-.*/, by: 'two starts in the file', decide: 'values go on after the second start' },
];

function parse(text) {
    const f = { list: false, ifs: {}, mem: {}, hit: {}, def: [], top: [], val: {}, rate: {}, did: {}, text: [] };
    const acc = (s) => { const o = {}; s.split(' ').forEach((p) => { const m = /^(.+):([rsw-]+)$/.exec(p); if (m) o[m[1]] = m[2]; }); return o; };
    String(text).split(/\r?\n/).forEach((l) => {
        let m;
        f.text.push(l);
        if ((m = /^if (\S+) @(\S*)$/.exec(l))) { f.list = true; f.ifs[m[1]] = m[2] ? m[2].split(',') : []; } else if ((m = /^mem (\S+) f (.*) m .* e /.exec(l))) f.mem[m[1]] = acc(m[2]);
        else if ((m = /^hit (\S+) (.*)$/.exec(l))) f.hit[m[1]] = acc(m[2]);
        else if (/^def /.test(l)) f.def.push(l); else if (/^top /.test(l)) f.top.push(l);
        else if ((m = /^[\d.]+ (?:val|chg) ([^:\s]+): (.*)$/.exec(l))) (f.val[m[1]] = f.val[m[1]] || []).push(l);
        else if ((m = /^rate (\S+) (.*)$/.exec(l))) f.rate[m[1]] = m[2];
        else if ((m = /^[\d.]+ did 0x([0-9A-F]{2}) ([0-9A-F]{4}) (.*)$/.exec(l))) (f.did[m[2]] = f.did[m[2]] || []).push('0x' + m[1] + ' ' + m[3]);
    });
    const fits = (rule, x) => (rule instanceof RegExp ? rule.test(x) : rule === x);
    /** Every interface whose last part fits, with its fields that fit. */
    f.has = (iface, field) => {
        const out = [];
        [f.mem, f.hit].forEach((o) => Object.keys(o).forEach((n) => { if (fits(iface, CR.short(n))) Object.keys(o[n]).forEach((k) => { if (fits(field, k)) out.push({ iface: n, field: k, access: o[n][k], instances: f.ifs[n] || [] }); }); }));
        return out;
    };
    f.topic = (re) => { const out = []; [f.mem, f.hit].forEach((o) => Object.keys(o).forEach((n) => Object.keys(o[n]).forEach((k) => { if (re.test(k) || re.test(CR.short(n))) out.push(n + ' ' + k); }))); return out; };
    f.values = (iface, field) => Object.keys(f.val).filter((k) => { const p = k.split('.'); return fits(iface, p[0]) && fits(field, p.slice(1).join('.')); });
    return f;
}

/** [{ rows, q, state, got: [text], decide }]; state: 'answered', 'partly', 'name' (named in the list, no value yet), 'no' (the list has no such name), 'open' (nothing in the file). */
function answers(f) {
    return TABLE.map((t) => {
        const got = [], parts = [];
        (t.sig || []).forEach((s) => {
            const vs = f.values(s[0], s[1]), nm = f.has(s[0], s[1]);
            vs.forEach((k) => { const l = f.val[k]; l.slice(0, 3).concat(l.length > 6 ? ['... ' + (l.length - 6) + ' more'] : [], l.slice(Math.max(3, l.length - 3))).forEach((x) => got.push(x)); if (f.rate[k]) got.push('  ' + k + ': ' + f.rate[k]); });
            if (!vs.length) nm.slice(0, 6).forEach((x) => got.push('named: ' + x.iface + ' ' + x.field + ' (' + x.access + ')'));
            parts.push(vs.length ? 'yes' : nm.length ? (t.catalogOnly ? 'yes' : 'name') : f.list ? 'no' : 'open');
        });
        if (t.topic) { const h = f.topic(t.topic); h.slice(0, 8).forEach((x) => got.push('named: ' + x)); parts.push(h.length ? 'yes' : f.list ? 'no' : 'open'); }
        if (t.def) { f.top.concat(f.def.slice(0, 6)).forEach((x) => got.push(x)); parts.push(f.list ? 'yes' : 'open'); }
        (t.dids || []).forEach((d) => { const v = f.did[d] || []; v.slice(0, 3).concat(v.length > 3 ? v.slice(-Math.min(3, v.length - 3)) : []).forEach((x) => got.push(d + ' ' + x)); parts.push(v.length ? 'yes' : 'open'); });
        if (t.log) { const h = f.text.map((l) => (t.log.exec(l) || [])[0]).filter((x) => x); h.filter((x, i) => h.indexOf(x) === i).slice(0, 14).forEach((x) => got.push(x)); parts.push(h.length ? 'yes' : 'open'); }
        const n = (k) => parts.filter((p) => p === k).length, all = parts.length;
        const state = n('yes') === all ? 'answered' : n('yes') ? (n('open') || n('name') ? 'partly' : 'answered') : n('name') ? 'name' : n('no') === all ? 'no' : n('no') ? 'partly' : 'open';
        return { rows: t.rows, q: t.q, state: state, got: got, decide: t.decide, by: t.by || 'Datalog, carfacts.txt' };
    });
}

/** The app.json entries for the names this car has: only what a question asks, reads and notices only. */
const ONLY_NOTICE = /^StatusDisplayXADAndSpeed$|^StatusDriverAssistanceFunctions$/, NEVER = /Positioning$|^(latitude|longitude)/i;
function signals(f) {
    const out = {};
    TABLE.forEach((t) => { if (!t.catalogOnly) (t.sig || []).forEach((s) => f.has(s[0], s[1]).forEach((x) => {
        const sh = CR.short(x.iface);
        let a = x.access.replace(/[^rs]/g, '');
        if (ONLY_NOTICE.test(sh)) a = a.replace('r', '');
        if (!a || !x.instances.length || NEVER.test(sh) && !/Satellite/.test(sh) || NEVER.test(x.field)) return;
        const e = out[x.iface] = out[x.iface] || { _optional: REASON };
        if (x.instances.indexOf('1') < 0) e._instances = x.instances[0];
        if (Object.keys(e).length < 24) e[x.field] = a;
    })); });
    return out;
}
/** Merges them into an app.json; returns what carfacts_extra.json holds: [interface, instance, field] of what was not there. */
function apply(spec, sig) {
    const extra = [];
    Object.keys(sig).sort().forEach((n) => {
        const have = spec.signals[n];
        if (have && (have._instances || '1') !== (sig[n]._instances || '1')) return;
        const to = have || (spec.signals[n] = { _optional: REASON });
        if (sig[n]._instances) to._instances = sig[n]._instances;
        Object.keys(sig[n]).forEach((k) => { if (k[0] === '_' || to[k]) return; to[k] = sig[n][k]; extra.push([n, sig[n]._instances || '1', k]); });
    });
    return extra;
}

function main(argv) {
    const opt = (o) => argv.indexOf(o) >= 0, ci = argv.indexOf('--catalog');
    const files = argv.filter((a, i) => !/^--/.test(a) && !(ci >= 0 && i === ci + 1));
    if (!files.length && ci < 0) { process.stderr.write('node tools/drive_answers.js carfacts.txt [log ...] [--catalog someip-interfaces.json] [--signals | --write]\n'); return 2; }
    let text = files.map((p) => fs.readFileSync(p, 'utf8')).join('\n');
    if (ci >= 0) {
        const r = CR.extract(fs.readFileSync(argv[ci + 1], 'utf8'));
        if (!r.ok) { process.stderr.write('the list: ' + r.wrong + '\n'); return 1; }
        text = r.lines.join('\n') + '\n' + text;
    }
    const f = parse(text), out = (s) => process.stdout.write(s + '\n');
    if (opt('--signals') || opt('--write')) {
        if (!f.list) { process.stderr.write('no signal list in it: read it in the car first\n'); return 1; }
        const sig = signals(f);
        if (!opt('--write')) { out(JSON.stringify(sig, null, 2)); return 0; }
        const p = path.join(APP, 'app.json'), spec = JSON.parse(fs.readFileSync(p, 'utf8')), extra = apply(spec, sig);
        fs.writeFileSync(p, JSON.stringify(spec, null, 2) + '\n');
        fs.writeFileSync(path.join(APP, 'carfacts_extra.json'), JSON.stringify(extra) + '\n');
        out(extra.length + ' signals added for this one car. Do not commit: git checkout apps/p96_datalog/app.json, and delete apps/p96_datalog/carfacts_extra.json');
        return 0;
    }
    const WORD = { answered: 'ANSWERED', partly: 'PARTLY', name: 'NAMED, no value yet', no: 'NOT ON THIS HEAD UNIT', open: 'nothing yet' }, A = answers(f), count = {};
    A.forEach((a) => { count[a.state] = (count[a.state] || 0) + 1; out('\n' + a.rows.join(', ') + '  ' + a.q + ': ' + WORD[a.state]); a.got.forEach((g) => out('    ' + g)); out('    -> ' + (a.state === 'open' ? 'comes from ' + a.by + '; ' : '') + a.decide); });
    out('\n' + Object.keys(WORD).map((k) => WORD[k] + ' ' + (count[k] || 0)).join(', ') + ', of ' + A.length + ' questions');
    return 0;
}

module.exports = { TABLE, parse, answers, signals, apply, READS };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
