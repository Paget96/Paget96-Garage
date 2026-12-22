/* SPDX-License-Identifier: GPL-3.0-only
 * Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-renderd. See NOTICE.
 *
 * Yield surfaces (the reverse camera, video): layer apps step back while one shows a picture. Visible alone is not
 * a picture: the HMI keeps SID_VIDEO_DIGITAL_HU 0x198 visible from boot with no buffer (cameraplayer on a G82,
 * dasvideo on a G05), which would hide every layer app for good, so a picture is visible with a size.
 *
 * That size is not shown to reach a listener already attached on every compositor (mgu-store PR 206: no G05 log has
 * one at a camera start), but a new proxy gets the surface's current properties at once. So a surface that is
 * visible with no size is asked again every YIELD_REPROBE_US: at worst our layer covers a camera picture for that
 * long as it starts.
 *
 * When the camera's client goes, the compositor may keep the surface visible with its last size and only send the
 * content event with YIELD_CONTENT_REMOVED (Vizualyse idrive-apps): that surface is gone too, or every layer app would
 * stay hidden after reversing. Any other content state (a client attached again) counts as content.
 * No GL, no Wayland: host-testable (test/test_logic.c). */
#ifndef P96_YIELDPROBE_H
#define P96_YIELDPROBE_H

#define YIELD_REPROBE_US 1000000ull
#define YIELD_CONTENT_REMOVED 2

/* the surface shows a picture: layer apps yield (removed: its content was taken away, whatever its size) */
static inline int yield_picture(int visible, int w, int h, int removed) { return visible && w > 0 && h > 0 && !removed; }
/* the content event's state: its content is removed */
static inline int yield_content_removed(int state) { return state == YIELD_CONTENT_REMOVED; }
/* its proxy is made again now: watched, visible, and no size seen yet (a removed content with a size is not asked
   again: the next client's content event says when it comes back) */
static inline int yield_reprobe_due(int watched, int visible, int w, int h) {
    return watched && visible && !(w > 0 && h > 0);
}

#endif
