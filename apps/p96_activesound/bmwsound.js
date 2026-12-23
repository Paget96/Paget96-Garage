// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * What this head unit's own list of signals says about BMW's engine sound, as names only. Some cars have a page
 * "Engine sound" in iDrive (Reduced, Balanced, Sporty, by driving mode), so the head unit has a live way to say it to the
 * car. Its name is not known to us: nothing is asked of the car or written here, the names go into the log and a report.
 *
 *   find(catalog JSON or text) -> { ok, lines, wrong }    a line: 'FES.nameOfField:rsw' (r read, s sent, w written) or
 *                                                         'FES.nameOfMethod()'; the engine's own first
 *   read(fs) -> the same, from the head unit's file; never throws
 *
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const FILE = '/etc/oap/someip/someip-interfaces.json';
const FILE_MOST = 64 * 1024 * 1024, LINES = 80;
const ENGINE = /(engine|motor|active|driving|exhaust|synth|artificial|vehicle).{0,14}(sound|acoustic)|(sound|acoustic).{0,14}(engine|motor|exhaust|design|generator)|exhaustflap|auspuff/i, ASD = /(^|[a-z_])(ASD|Asd)([A-Z_]|$)|^asd([A-Z_]|$)/;
const isEngine = (n) => ENGINE.test(n) || ASD.test(n);
const WIDE = /sound|acoustic|klang/i;
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const short = (n) => n.split('.').pop();

function find(cat) {
    try { if (typeof cat === 'string') cat = JSON.parse(cat); } catch (e) { return { ok: false, lines: [], wrong: 'not JSON' }; }
    const ifs = cat && cat.interfaces;
    if (!isObj(ifs)) return { ok: false, lines: [], wrong: 'no interfaces in it' };
    const first = [], rest = [];
    Object.keys(ifs).sort().forEach((n) => {
        const d = isObj(ifs[n]) ? ifs[n] : {}, own = WIDE.test(short(n));
        const put = (name, say) => {
            const line = short(n) + '.' + say;
            if (isEngine(name) || isEngine(short(n))) first.push(line); else if (own || WIDE.test(name)) rest.push(line);
        };
        const f = isObj(d.fields) ? d.fields : {}, m = isObj(d.methods) ? d.methods : {};
        Object.keys(f).sort().forEach((k) => { const e = isObj(f[k]) ? f[k] : {}; put(k, k + ':' + ((e.getter ? 'r' : '') + (e.notifier ? 's' : '') + (e.setter ? 'w' : '') || '-')); });
        Object.keys(m).sort().forEach((k) => { if (m[k]) put(k, k + '()'); });
    });
    return { ok: true, engine: first.length, lines: first.concat(rest).slice(0, LINES), wrong: null };
}

function read(fs) {
    try {
        if (fs.statSync(FILE).size > FILE_MOST) return { ok: false, lines: [], wrong: 'too big' };
        return find(fs.readFileSync(FILE, 'utf8'));
    } catch (e) { return { ok: false, lines: [], wrong: e && e.code ? String(e.code) : 'not read' }; }
}
/** At most n short lines for Send a report. */
function said(r, n) {
    if (!r.ok) return ['BMW sound names: ' + r.wrong];
    if (!r.lines.length) return ['BMW sound names: none in the list'];
    const out = ['BMW sound names: ' + r.engine + ' of the engine, ' + (r.lines.length - r.engine) + ' other'];
    return out.concat(r.lines.slice(0, n));
}
module.exports = { find, read, said, FILE };
