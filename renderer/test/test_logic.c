/* SPDX-License-Identifier: GPL-3.0-only
 * Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-renderd. See NOTICE.
 *
 * T24's two decisions, without GL or Wayland:
 *   framesame.h  a frame that repeats the one on screen is not drawn again
 *   layerback.h  a shown app's layer taken off the screen goes back, at most 10 times in 10 s
 *   yieldprobe.h a camera surface yields only with a picture (not with its content removed), and is asked again while
 *                visible without a size
 *   deadapp.h    an app that sends frames but answers no input, told from one whose picture rightly stays the same
 *   hiddenapp.h  which hidden apps give their window surface back, and when a receive buffer is cut
 *   build/host/test_logic
 */
#include <stdio.h>
#include <string.h>
#include "deadapp.h"
#include "framesame.h"
#include "hiddenapp.h"
#include "layerback.h"
#include "yieldprobe.h"

static int fails, checks;
#define CHECK(cond, what) do { checks++; if (cond) printf("ok   %s\n", what); else { printf("FAIL %s\n", what); fails++; } } while (0)

int main(void) {
    uint32_t on[4] = { 2, 1, 2, 3 }, same[4] = { 2, 1, 2, 3 }, other[4] = { 2, 1, 2, 4 };
    CHECK(frame_repeats(on, 4, same, 4, 0, 1, 0, 5, 5), "the same words, nothing changed, shown: a repeat");
    CHECK(!frame_repeats(on, 4, other, 4, 0, 1, 0, 5, 5), "one word differs: drawn");
    CHECK(!frame_repeats(on, 4, same, 3, 0, 1, 0, 5, 5), "shorter: drawn");
    CHECK(!frame_repeats(on, 4, same, 4, 1, 1, 0, 5, 5), "a frame still waits to be drawn: drawn");
    CHECK(!frame_repeats(on, 4, same, 4, 0, 0, 0, 5, 5), "not shown (it will be drawn when it shows): drawn");
    CHECK(!frame_repeats(on, 4, same, 4, 0, 1, 1, 5, 5), "the app has a video (its picture changes by itself): drawn");
    CHECK(!frame_repeats(on, 4, same, 4, 0, 1, 0, 6, 5), "a layer, atlas or place changed since: drawn");
    CHECK(!frame_repeats(NULL, 0, same, 4, 0, 1, 0, 5, 5), "no frame on screen yet: drawn");
    CHECK(!frame_repeats(on, 0, same, 0, 0, 1, 0, 5, 5), "an empty frame: drawn");

    uint64_t wt = 0; int n = 0;
    CHECK(layerback_decide(1000000, 0, &wt, &n) == LAYERBACK_WAIT && n == 0, "hidden: back at its next show, nothing counted");
    int put = 0, gave = 0, ign = 0;
    for (int i = 0; i < 15; i++) {
        int k = layerback_decide(2000000 + (uint64_t)i * 100000, 1, &wt, &n);
        put += k == LAYERBACK_PUT; gave += k == LAYERBACK_GIVE_UP; ign += k == LAYERBACK_IGNORE;
    }
    CHECK(put == 10 && gave == 1 && ign == 4, "shown: put back 10 times in 10 s, then it waits (said once)");
    CHECK(layerback_decide(2000000 + 10500000, 1, &wt, &n) == LAYERBACK_PUT, "a new 10 s window: put back again");

    CHECK(!yield_picture(1, 0, 0, 0), "visible with no size (0x198 from boot): no picture, apps stay");
    CHECK(yield_picture(1, 1280, 720, 0), "visible with a size: a picture, apps yield");
    CHECK(!yield_picture(0, 1280, 720, 0), "hidden: no picture");
    CHECK(!yield_picture(1, 1280, 720, 1), "the camera's client went (content removed), still visible with its size: gone");
    CHECK(yield_content_removed(2), "content state 2: removed");
    CHECK(!yield_content_removed(1) && !yield_content_removed(0), "any other content state: content");
    CHECK(!yield_reprobe_due(1, 1, 1280, 720), "content removed with a size: not asked again every second");
    CHECK(yield_reprobe_due(1, 1, 0, 0), "visible with no picture: asked again");
    CHECK(!yield_reprobe_due(1, 1, 1280, 720), "a picture seen: not asked again");
    CHECK(!yield_reprobe_due(1, 0, 0, 0), "hidden: the visibility event still comes, not asked again");
    CHECK(!yield_reprobe_due(0, 1, 0, 0), "not watched (destroyed): nothing to ask");

    /* deadapp.h; times in us */
#define S 1000000ull
    struct deadapp d; memset(&d, 0, sizeof d);
    for (int i = 0; i < 10; i++) deadapp_input(&d, S + (uint64_t)i * 500000, DEADAPP_TOUCH, 800 + i % 3, 300);
    CHECK(d.n == 1 && deadapp_check(&d, 20 * S) == DEADAPP_SAME, "a disabled button tapped ten times: one input");
    memset(&d, 0, sizeof d);
    for (int i = 0; i < 20; i++) deadapp_input(&d, S + (uint64_t)i * 100000, DEADAPP_RIGHT, 0, 0);
    deadapp_input(&d, 3 * S, DEADAPP_PRESS, 0, 0);
    CHECK(d.n == 2 && deadapp_check(&d, 9 * S) == DEADAPP_SAME, "the end of a list turned on and pressed: two");
    memset(&d, 0, sizeof d);
    for (int i = 0; i < 4; i++) deadapp_input(&d, S + (uint64_t)i * 500000, DEADAPP_TOUCH, 300 + i * 300, 300);
    CHECK(deadapp_check(&d, 3 * S) == DEADAPP_SAME, "four places: it still has a moment to answer");
    CHECK(deadapp_check(&d, 4 * S) == DEADAPP_DEAD && d.until, "no answer: held off");
    deadapp_input(&d, 5 * S, DEADAPP_LEFT, 0, 0);
    CHECK(deadapp_check(&d, 13 * S) == DEADAPP_SAME && deadapp_check(&d, 14 * S) == DEADAPP_AGAIN && !d.until && !d.n, "10 s later it gets input again, nothing counted from before");
    memset(&d, 0, sizeof d);
    for (int i = 0; i < 4; i++) deadapp_input(&d, S + (uint64_t)i * 4 * S, DEADAPP_TOUCH, 300 + i * 300, 300);
    CHECK(d.n == 3 && deadapp_check(&d, 60 * S) == DEADAPP_SAME, "four over 12 s: the first is too long ago");
    memset(&d, 0, sizeof d);
    for (int i = 0; i < 4; i++) { deadapp_input(&d, S, DEADAPP_TOUCH, 300 + i * 300, 300); if (i == 2) CHECK(!deadapp_alive(&d) && !d.n, "a changed picture clears the count"); }
    CHECK(deadapp_check(&d, 9 * S) == DEADAPP_SAME, "answered in between: alive");
    d.until = 5 * S;
    CHECK(deadapp_alive(&d) == 1 && !d.until, "a changed picture ends the hold");
    int kinds[3];
    uint8_t e0[5] = { 1, 0xff, 0xff, 0, 0 }, e1[5] = { 2, 0, 1, 0, 0 }, e2[5] = { 3, 0, 0, 1, 4 }, e3[5] = { 4, 0, 0, 0, 0 };
    CHECK(deadapp_ccu(e0, e1, kinds) == 1 && kinds[0] == DEADAPP_RIGHT, "the knob past its wrap: right");
    CHECK(deadapp_ccu(e1, e2, kinds) == 3 && kinds[0] == DEADAPP_LEFT && kinds[1] == DEADAPP_PRESS && kinds[2] == DEADAPP_TILT + 4, "left, pressed, tilted");
    CHECK(deadapp_ccu(e2, e3, kinds) == 0, "let go: no input");

    /* hiddenapp.h */
    uint64_t hid[8] = { 0, 1 * S, 2 * S, 3 * S, 4 * S, 5 * S, 0, 0 };
    CHECK(park_due(hid, 8, 1, 60 * S) && !park_due(hid, 8, 2, 60 * S), "five hidden: the one hidden first gives its surface back, four keep theirs");
    CHECK(!park_due(hid, 8, 0, 60 * S), "shown: never");
    CHECK(!park_due(hid, 8, 1, 10 * S), "not before 10 s");
    for (int i = 0; i < 8; i++) hid[i] = S;
    int gone = 0;
    for (int i = 0; i < 8; i++) gone += park_due(hid, 8, i, 60 * S);
    CHECK(gone == 4, "eight hidden at the same moment: four give theirs back");
    CHECK(in_shrink_due(5 << 20, 0, S, 60 * S) && !in_shrink_due(5 << 20, 8, S, 60 * S) && !in_shrink_due(5 << 20, 0, 55 * S, 60 * S) &&
          !in_shrink_due(IN_KEEP, 0, S, 60 * S), "a receive buffer is cut only when large, empty and quiet for 10 s");

    printf("%s: %d checks, %d failed\n", fails ? "FAIL" : "ok  ", checks, fails);
    return fails != 0;
}
