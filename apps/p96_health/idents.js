// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * What each control unit calls itself (I46), so a report of a car we do not know says which units it has: the index of
 * the unit's description (22 F150, three bytes) and its software version (22 F189, text or raw bytes). Read only, only
 * units that answered the fault scan, one after the other, once per car and again after AGAIN_MS (an update changes the
 * version). Pure: main.js asks. The car's VIN is not in either; a text that looks like one is cut to its first three
 * characters all the same.
 *
 *   plan(kept, units, now)       the addresses still to ask
 *   parse(got, prev, now)       { v, sw, at, was } from { F150: reply, F189: reply }; what did not come stays as it was;
 *                               was: the last KEEP versions before this one, newest first, with the day each was last seen
 *   changed(prev, u)            another software version or variant than the one kept (I474)
 *   news(addrs, name, u)        the one line for What changed after a workshop visit or an update, or ''
 *   lines(kept)                  for Send a report: "Units: 12 0F3A10, 18 0A1B2C", at most 88 characters a line
 *   missing(caps)                "Engine unit has no: ..." from what it refused, or ''
 * Node 8.
 */
const VARIANT_DID = 0xF150, SOFTWARE_DID = 0xF189;
const AGAIN_MS = 7 * 86400000, LINE = 88, KEEP = 3;
const hex2 = (n) => ('0' + n.toString(16).toUpperCase()).slice(-2);

function data(r, did) { return r && r[0] === 0x62 && ((r[1] << 8) | r[2]) === did && r.length > 3 ? r.slice(3) : null; }
/** Three bytes as six hex digits; none, or all 00 or FF (not filled in): null. */
function variant(r) {
    const d = data(r, VARIANT_DID);
    if (!d || d.length < 3) return null;
    const h = hex2(d[0]) + hex2(d[1]) + hex2(d[2]);
    return h === '000000' || h === 'FFFFFF' ? null : h;
}
/** A readable text as it is, else at most eight bytes in hex. */
function software(r) {
    const d = data(r, SOFTWARE_DID);
    if (!d || d.every((b) => b === 0 || b === 0xFF)) return null;
    const s = String.fromCharCode.apply(null, d.slice(0, 32)).replace(/[\0\xFF ]+$/, '');
    if (/^[\x21-\x7E][\x20-\x7E]*$/.test(s)) return s.replace(/[A-HJ-NPR-Z0-9]{17}/g, (v) => v.slice(0, 3) + '...').slice(0, 24);
    return d.slice(0, 8).map(hex2).join('');
}

function plan(kept, units, now) {
    const k = kept || {};
    // a clock set back (at in the future) counts as old, or it would never be asked again
    return (units || []).map((u) => u.addr).filter((a, i, l) => l.indexOf(a) === i && !(k[a] && now - k[a].at < AGAIN_MS && now >= k[a].at));
}
function parse(got, prev, now) {
    const g = got || {}, p = prev || {}, v = variant(g[VARIANT_DID]), sw = software(g[SOFTWARE_DID]);
    if (!g[VARIANT_DID] && !g[SOFTWARE_DID]) return null;          // silent: asked again at the next start
    const u = { v: v || p.v || null, sw: sw || p.sw || null, at: now };
    const was = changed(p, u) ? [{ v: p.v, sw: p.sw, at: p.at }].concat(p.was || []).slice(0, KEEP) : p.was;
    if (was && was.length) u.was = was;
    return u;
}
/** A first value is not a change: the unit only had not given it before. */
function changed(prev, u) { return !!(prev && u && ((prev.sw && u.sw !== prev.sw) || (prev.v && u.v !== prev.v))); }
function news(addrs, name, u) {
    if (!addrs.length) return '';
    return addrs.length > 1 ? 'New software in ' + addrs.length + ' units' : name(addrs[0]) + ': new software' + (u.sw ? ' ' + u.sw : '');
}

function lines(kept) {
    const out = [], parts = Object.keys(kept || {}).map(Number).sort((a, b) => a - b).filter((a) => kept[a].v).map((a) => hex2(a) + ' ' + kept[a].v);
    let l = '';
    parts.forEach((p) => { const next = l ? l + ', ' + p : 'Units: ' + p; if (next.length > LINE) { out.push(l); l = p; } else l = next; });
    if (l) out.push(l);
    // what another version replaced, newest first: "Software 12: 021_040 to 021_050, seen 2026-12-22"
    Object.keys(kept || {}).map(Number).filter((a) => (kept[a].was || []).length).sort((a, b) => kept[b].was[0].at - kept[a].was[0].at).slice(0, 8).forEach((a) => {
        const u = kept[a], w = u.was[0], sw = w.sw !== u.sw;
        out.push(((sw ? 'Software ' : 'Variant ') + hex2(a) + ': ' + (sw ? w.sw + ' to ' + u.sw : w.v + ' to ' + u.v) + ', old one last seen ' + new Date(w.at).toISOString().slice(0, 10)).slice(0, LINE));
    });
    return out;
}
/** One line per unit for the log, with the software version. */
function logLine(addr, u) { return 'unit ' + hex2(addr) + ': variant ' + (u.v || 'not given') + ', software ' + (u.sw || 'not given'); }
function missing(caps) {
    const no = Object.keys(caps || {}).filter((k) => caps[k] === false);
    const s = no.length ? 'This car has no: ' + no.join(', ') : '';
    return s.length > LINE ? s.slice(0, LINE - 3) + '...' : s;
}

module.exports = { VARIANT_DID, SOFTWARE_DID, DIDS: [VARIANT_DID, SOFTWARE_DID], AGAIN_MS, KEEP, plan, parse, changed, news, lines, logLine, missing, variant, software };
