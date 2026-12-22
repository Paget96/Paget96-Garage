/* SPDX-License-Identifier: GPL-3.0-only
 * Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-renderd. See NOTICE.
 *
 * An app that still sends frames but no longer answers: its picture stays byte for byte the same whatever is touched or
 * turned, and it keeps touch and the controller from the HMI. The 3 s watchdog does not see it (it talks). Such an app
 * gets no input for DEADAPP_HOLD_US and its layer is off meanwhile, so the car's own screen can be used.
 *
 * A picture that does not change after an input proves nothing by itself: a disabled button, the end of a list, a value
 * that is the same after a tap. So the same input again counts once: a finger counts by where it goes down (another
 * place is DEADAPP_FAR px away), the controller by what is done (turned left, turned right, pressed, tilted that way).
 * DEADAPP_INPUTS different ones within DEADAPP_WINDOW_US, and no change of the picture up to DEADAPP_WAIT_US after the
 * last: dead. Any change of the picture clears it, also while it is held off. No GL, no Wayland: host-testable
 * (test/test_logic.c). */
#ifndef P96_DEADAPP_H
#define P96_DEADAPP_H
#include <stdint.h>
#include <string.h>

#define DEADAPP_INPUTS 4
#define DEADAPP_WINDOW_US 10000000ull
#define DEADAPP_WAIT_US 1500000ull
#define DEADAPP_HOLD_US 10000000ull
#define DEADAPP_FAR 200

/* what was done: a finger down (x, y in design px), or one of the controller's */
enum { DEADAPP_TOUCH = 1, DEADAPP_LEFT, DEADAPP_RIGHT, DEADAPP_PRESS, DEADAPP_TILT /* + the tilt's number */ };

struct deadapp {
    struct { uint64_t t; int kind, x, y; } in[DEADAPP_INPUTS];
    int n;
    uint64_t until;      /* held off until then; 0: not */
};

static inline void deadapp_input(struct deadapp *d, uint64_t t, int kind, int x, int y) {
    if (d->until) return;
    int k = 0;
    while (k < d->n && t - d->in[k].t > DEADAPP_WINDOW_US) k++;               /* too long ago */
    if (k) { d->n -= k; memmove(d->in, d->in + k, (size_t)d->n * sizeof d->in[0]); }
    for (int i = 0; i < d->n; i++) {
        int dx = x - d->in[i].x, dy = y - d->in[i].y;
        if (d->in[i].kind == kind && (kind != DEADAPP_TOUCH || dx * dx + dy * dy < DEADAPP_FAR * DEADAPP_FAR)) return;
    }
    if (d->n == DEADAPP_INPUTS) return;
    d->in[d->n].t = t; d->in[d->n].kind = kind; d->in[d->n].x = x; d->in[d->n].y = y;
    d->n++;
}

/* its picture changed: alive. 1 when it was held off (it may show again now) */
static inline int deadapp_alive(struct deadapp *d) {
    int was = d->until != 0;
    d->n = 0; d->until = 0;
    return was;
}

enum { DEADAPP_SAME = 0, DEADAPP_DEAD = 1, DEADAPP_AGAIN = 2 };
/* each loop turn: DEADAPP_DEAD when it is held off from now, DEADAPP_AGAIN when that time is over */
static inline int deadapp_check(struct deadapp *d, uint64_t t) {
    if (d->until) {
        if (t < d->until) return DEADAPP_SAME;
        d->until = 0; d->n = 0;
        return DEADAPP_AGAIN;
    }
    if (d->n < DEADAPP_INPUTS || t - d->in[d->n - 1].t < DEADAPP_WAIT_US) return DEADAPP_SAME;
    d->until = t + DEADAPP_HOLD_US;
    return DEADAPP_DEAD;
}

/* the controller's event (FrontCCU: sequence, u16 BE knob, press, tilt) against the one before: the kinds done, in
   kinds (at most 3); returns how many. The knob counts up to the right and wraps. */
static inline int deadapp_ccu(const uint8_t *was, const uint8_t *now, int kinds[3]) {
    int n = 0;
    int16_t turn = (int16_t)(uint16_t)((now[1] << 8 | now[2]) - (was[1] << 8 | was[2]));
    if (turn) kinds[n++] = turn > 0 ? DEADAPP_RIGHT : DEADAPP_LEFT;
    if (now[3] && now[3] != was[3]) kinds[n++] = DEADAPP_PRESS;
    if (now[4] && now[4] != was[4]) kinds[n++] = DEADAPP_TILT + now[4];
    return n;
}

#endif
