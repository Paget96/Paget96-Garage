/* SPDX-License-Identifier: GPL-3.0-only
 * Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-renderd. See NOTICE.
 *
 * What an app holds here while it is not on the screen. Every layer app keeps its own window surface: two or three
 * buffers as large as its page (1920 x 720 is 5.3 MiB each), for as long as it is connected, shown or not. An app that
 * has not asked to show for PARK_US gives them back, except the PARK_KEEP that were shown last (going back to one of
 * those stays immediate); its fonts, pictures, layers and last frame stay, so at its next show the surface is made
 * again and that frame drawn into it. An app's receive buffer grows to its largest message and goes back to IN_KEEP once
 * it is empty and the app has been quiet for PARK_US. No GL, no Wayland: host-testable (test/test_logic.c). */
#ifndef P96_HIDDENAPP_H
#define P96_HIDDENAPP_H
#include <stddef.h>
#include <stdint.h>

#define PARK_US 10000000ull
#define PARK_KEEP 4
#define IN_KEEP 262144u

/* hid[i]: when app i last asked to be hidden (or connected), 0 = it has no surface or asks to show. 1: app k's surface
   goes now: long enough hidden, and PARK_KEEP others were hidden later */
static inline int park_due(const uint64_t *hid, int n, int k, uint64_t t) {
    if (!hid[k] || t - hid[k] < PARK_US) return 0;
    int later = 0;
    for (int i = 0; i < n; i++) later += i != k && hid[i] && (hid[i] > hid[k] || (hid[i] == hid[k] && i > k));
    return later >= PARK_KEEP;
}

/* the receive buffer (cap bytes, len of them waiting) is cut to IN_KEEP */
static inline int in_shrink_due(size_t cap, size_t len, uint64_t last_msg, uint64_t t) {
    return cap > IN_KEEP && len == 0 && t - last_msg >= PARK_US;
}

#endif
