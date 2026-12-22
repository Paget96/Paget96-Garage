// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * catalogread.js - a short extract of this head unit's own list of signals (the file every app is checked against at
 * install). Nobody can name a signal for an app before it was read in a car's own list, so the names our open questions
 * need are taken out of it once, as plain text. Structure only: the file holds names, no value and nothing of the owner.
 *
 *   extract(catalog JSON or text) -> { ok, count, lines, wrong }
 *
 *   top <key> <kind and size>              the file's own sections
 *   if <interface> @<instances>            every interface
 *   mem <interface> f <field:access ...> m <methods> e <events>     the wanted ones, members through "extends" too;
 *                                          access r = can be read, s = sent on change, w = can be written
 *   raw <interface> <JSON>                 the wanted one as the file has it, cut at RAW_MAX
 *   hit <interface> <field ...>            any other interface with a field whose name fits a topic
 *   def <section> <name> <JSON>            a few entries of the other sections, to learn how enums are written
 *
 * Used by carfacts.js on the head unit and by tools/drive_answers.js on a PC. Node 8.
 */
const CATALOG_FILE = '/etc/oap/someip/someip-interfaces.json';
const MAX_TEXT = 190 * 1024, RAW_MAX = 5000, RAW_ALL = 90 * 1024, HIT_MAX = 40, DEPTH = 20;
/** Interfaces wanted whole, by the last part of the name (the full names of many are not known). */
const WANT = ['AntiTheft', 'SessionManager', 'UserAccount', 'HMIContext', 'HMIContext2', 'SteeringWheelPushButton', 'ControllerElements', 'FrontCCU',
    'SatellitePositioning', 'GPSData', 'PositioningCAN', 'Efficiencytainment2', 'FES', 'MDrive', 'BasicDataSet', 'KombiIF', 'Vehicle2', 'CDS2',
    'BeltContactSeatOccupancy', 'DisplayForesight', 'GapVehicleAhead', 'GapVehicleDrivingAhead', 'DataFrontVehicle', 'TrafficSignRecognition',
    'TrafficSignDisplayControl', 'TrafficLightRecognitionFrontCameraLegacy', 'StatusDisplayXADAndSpeed', 'StatusDriverAssistanceFunctions', 'CCP',
    'TPMSInternalData', 'LevelMonitor', 'DiagSysInfraEnv', 'ParkDistanceInformationProvision', 'BcPersonal', 'MapData', 'SichtAbsicht', 'LaneBoundaries', 'Lanes', 'Road',
    'AmbientLight', 'SteeringWheelClimate', 'CentralLockingSystemAndPanelStatus2', 'Light', 'RadioStation', 'TunerControl'];
/** Field or interface names worth a line wherever they are. */
const TOPIC = /language|theft|alarm|lockstate|centrallock|dipstick|occupan|foresight|roadsign|trafficsign|trafficlight|speedlimit|laneb|lanemark|gapto|distancetovehicle|vehicleahead|frontvehicle|gearselector|paddle|displayprogram|trafficside|timezone|voltage|wheeltype|radiost|stationlogo|stationart|menubutton|hardkey|pushbutton|rotary|infoarea|parkdistance|cornerheight|blindspot|intaketemp|chargeair|chargetemp|injection|softwaremode|connectedphone|wifiband|frequencyband|profile/i;

const short = (n) => n.split('.').pop();
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const text = (o, max) => { let s; try { s = JSON.stringify(o); } catch (e) { s = '?'; } s = String(s); return s.length > max ? s.slice(0, max) + ' (cut, ' + s.length + ')' : s; };

/** An interface's members with those of the interfaces it extends: { fields: { name: 'rs' }, methods, events, wrong }. */
function members(ifs, name) {
    const out = { fields: {}, methods: {}, events: {}, wrong: null };
    let at = name;
    for (let i = 0; at; i++) {
        const d = ifs[at];
        if (!isObj(d) || i >= DEPTH) { out.wrong = String(at); break; }
        Object.keys(isObj(d.fields) ? d.fields : {}).forEach((f) => {
            const e = d.fields[f];
            if (!isObj(e) || out.fields[f] !== undefined) return;
            out.fields[f] = (e.getter ? 'r' : '') + (e.notifier ? 's' : '') + (e.setter ? 'w' : '');
        });
        ['methods', 'events'].forEach((k) => Object.keys(isObj(d[k]) ? d[k] : {}).forEach((f) => { if (d[k][f]) out[k][f] = true; }));
        at = typeof d.extends === 'string' ? d.extends : null;
    }
    return out;
}

function extract(cat) {
    try { if (typeof cat === 'string') cat = JSON.parse(cat); } catch (e) { return { ok: false, count: 0, lines: [], wrong: 'not JSON' }; }
    const ifs = cat && cat.interfaces, ids = (cat && cat.instanceIDs) || {};
    if (!isObj(ifs)) return { ok: false, count: 0, lines: [], wrong: 'no interfaces in it' };
    const L = [], names = Object.keys(ifs).sort();
    let size = 0, left = 0, raw = 0;
    const put = (s) => { if (size + s.length + 1 > MAX_TEXT) { left++; return; } L.push(s); size += s.length + 1; };
    Object.keys(cat).forEach((k) => put('top ' + k + ' ' + (Array.isArray(cat[k]) ? 'list of ' + cat[k].length : isObj(cat[k]) ? Object.keys(cat[k]).length + ' names' : typeof cat[k])));
    const want = names.filter((n) => WANT.indexOf(short(n)) >= 0);
    const list = (o) => Object.keys(o).sort().join(' ') || '-';
    want.forEach((n) => {
        const m = members(ifs, n);
        put('mem ' + n + ' f ' + (Object.keys(m.fields).sort().map((f) => f + ':' + (m.fields[f] || '-')).join(' ') || '-') + ' m ' + list(m.methods) + ' e ' + list(m.events) + (m.wrong ? ' (base ' + m.wrong + ' missing)' : ''));
    });
    names.forEach((n) => put('if ' + n + ' @' + (isObj(ids[n]) ? Object.keys(ids[n]).filter((i) => ids[n][i]).slice(0, 8).join(',') : '')));
    names.forEach((n) => {
        if (want.indexOf(n) >= 0) return;
        const m = members(ifs, n), all = Object.keys(m.fields).sort(), hit = TOPIC.test(short(n)) ? all : all.filter((f) => TOPIC.test(f));
        if (hit.length) put('hit ' + n + ' ' + hit.slice(0, HIT_MAX).map((f) => f + ':' + (m.fields[f] || '-')).join(' ') + (hit.length > HIT_MAX ? ' (+' + (hit.length - HIT_MAX) + ')' : ''));
    });
    Object.keys(cat).filter((k) => k !== 'interfaces' && k !== 'instanceIDs' && isObj(cat[k])).slice(0, 8).forEach((k) => Object.keys(cat[k]).slice(0, 3).forEach((e) => put('def ' + k + ' ' + e + ' ' + text(cat[k][e], 600))));
    want.forEach((n) => { const s = 'raw ' + n + ' ' + text(ifs[n], RAW_MAX); if (raw + s.length <= RAW_ALL) { raw += s.length; put(s); } else left++; });
    if (left) L.push('left out for size: ' + left + ' lines');
    return { ok: true, count: names.length, lines: L, wrong: null };
}

module.exports = { extract, members, short, CATALOG_FILE, WANT, TOPIC, MAX_TEXT };
