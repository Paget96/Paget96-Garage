// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * A watch on the car's signals that is there only while it is wanted, so a value nobody asked for costs nothing.
 *   const step = watchWhile(() => ctx.signals.watch(...), log, 'its name');   step(true | false) as often as you like
 * One start or stop at a time. A failed one is tried again after RETRY_MS, not at every step.
 * Node 8: no optional chaining, no object spread, no class fields.
 */
const RETRY_MS = 60000;
const mono = () => { const h = process.hrtime(); return h[0] * 1e3 + h[1] / 1e6; };

function watchWhile(start, log, name, clock) {
    const now = clock || mono;
    let res = null, busy = false, retryAt = -Infinity;
    const failed = (e) => { busy = false; retryAt = now() + RETRY_MS; if (log) log.warn(name + ': ' + (e && e.message || e)); };
    return function step(wanted) {
        if (busy) return;
        if (wanted && !res && now() >= retryAt) {
            busy = true;
            Promise.resolve().then(start).then((r) => {
                if (r && r.error) { failed(r.error); return; }
                res = r; busy = false;
            }).catch(failed);
        } else if (!wanted && res) {
            const r = res;
            res = null; busy = true;
            Promise.resolve().then(() => r.shutdown()).then(() => { busy = false; }, () => { busy = false; });
        }
    };
}

module.exports = { watchWhile, RETRY_MS };
