/* SPDX-License-Identifier: GPL-3.0-only
 * Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-renderd. See NOTICE.
 *
 * A stand-in for the head unit's compositor (winston, wayland-0), for test/test_screen.py: wl_compositor, wl_shm, one
 * 1920 x 720 wl_output, ivi_application and ivi_controller, enough for apps on layers of their own.
 *   mock_screen SOCKET
 * Prints a line for each thing the test looks at: "surface + ID" and "surface - ID" (an app's window made and given
 * back), "layer ID on|off" (visibility, when it changes). Reads commands: "camera ID W H" (that surface is there,
 * visible, with this size) and "content ID STATE" (its ivi content event; 2: removed).
 */
#define _GNU_SOURCE
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <wayland-server.h>
#include "ivi-application-server-protocol.h"
#include "ivi-controller-server-protocol.h"

struct surf { struct wl_resource *pending; int attached; struct wl_list frames; };
static struct wl_display *disp;
static struct wl_resource *ctls[8];                       /* bound controllers */
static struct { uint32_t id; struct wl_resource *r; } watched[32];     /* controller surface objects */
static int layer_on[65536];
static void say(const char *f, uint32_t id, const char *what) { printf(f, id, what); fflush(stdout); }

static void destroy_res(struct wl_client *c, struct wl_resource *r) { (void)c; wl_resource_destroy(r); }

/* ---- wl_surface, wl_region, wl_compositor ---- */
static void s_attach(struct wl_client *c, struct wl_resource *r, struct wl_resource *b, int32_t x, int32_t y)
{ (void)c, (void)x, (void)y; struct surf *s = wl_resource_get_user_data(r); s->pending = b; s->attached = 1; }
static void s_rect(struct wl_client *c, struct wl_resource *r, int32_t x, int32_t y, int32_t w, int32_t h) { (void)c, (void)r, (void)x, (void)y, (void)w, (void)h; }
static void cb_free(struct wl_resource *r) { wl_list_remove(wl_resource_get_link(r)); }
static void s_frame(struct wl_client *c, struct wl_resource *r, uint32_t id)
{
    struct surf *s = wl_resource_get_user_data(r);
    struct wl_resource *cb = wl_resource_create(c, &wl_callback_interface, 1, id);
    wl_resource_set_implementation(cb, NULL, NULL, cb_free);
    wl_list_insert(s->frames.prev, wl_resource_get_link(cb));
}
static void s_region(struct wl_client *c, struct wl_resource *r, struct wl_resource *g) { (void)c, (void)r, (void)g; }
static void s_commit(struct wl_client *c, struct wl_resource *r)
{
    (void)c;
    struct surf *s = wl_resource_get_user_data(r);
    if (s->attached && s->pending) wl_buffer_send_release(s->pending);     /* taken over at once */
    s->attached = 0; s->pending = NULL;
    struct wl_resource *cb, *tmp;
    wl_resource_for_each_safe(cb, tmp, &s->frames) { wl_callback_send_done(cb, 0); wl_resource_destroy(cb); }
}
static void s_int(struct wl_client *c, struct wl_resource *r, int32_t v) { (void)c, (void)r, (void)v; }
static const struct wl_surface_interface surf_impl = {
    .destroy = destroy_res, .attach = s_attach, .damage = s_rect, .frame = s_frame, .set_opaque_region = s_region,
    .set_input_region = s_region, .commit = s_commit, .set_buffer_transform = s_int, .set_buffer_scale = s_int, .damage_buffer = s_rect,
};
static void surf_free(struct wl_resource *r)
{
    struct surf *s = wl_resource_get_user_data(r);
    struct wl_resource *cb, *tmp;
    wl_resource_for_each_safe(cb, tmp, &s->frames) wl_resource_destroy(cb);
    free(s);
}
static const struct wl_region_interface region_impl = { destroy_res, s_rect, s_rect };
static void c_surface(struct wl_client *c, struct wl_resource *r, uint32_t id)
{
    struct surf *s = calloc(1, sizeof *s);
    wl_list_init(&s->frames);
    wl_resource_set_implementation(wl_resource_create(c, &wl_surface_interface, wl_resource_get_version(r), id), &surf_impl, s, surf_free);
}
static void c_region(struct wl_client *c, struct wl_resource *r, uint32_t id)
{ (void)r; wl_resource_set_implementation(wl_resource_create(c, &wl_region_interface, 1, id), &region_impl, NULL, NULL); }
static const struct wl_compositor_interface comp_impl = { c_surface, c_region };
static void bind_comp(struct wl_client *c, void *d, uint32_t ver, uint32_t id)
{ (void)d; wl_resource_set_implementation(wl_resource_create(c, &wl_compositor_interface, (int)ver, id), &comp_impl, NULL, NULL); }

/* ---- wl_output ---- */
static void bind_out(struct wl_client *c, void *d, uint32_t ver, uint32_t id)
{
    (void)d;
    struct wl_resource *r = wl_resource_create(c, &wl_output_interface, (int)ver, id);
    wl_resource_set_implementation(r, NULL, NULL, NULL);
    wl_output_send_geometry(r, 0, 0, 0, 0, 0, "mock", "centre", 0);
    wl_output_send_mode(r, WL_OUTPUT_MODE_CURRENT, 1920, 720, 60000);
    if (ver >= 2) wl_output_send_done(r);
}

/* ---- ivi_application ---- */
static const struct ivi_surface_interface isurf_impl = { destroy_res };
static void isurf_free(struct wl_resource *r) { say("surface - %#x%s\n", (uint32_t)(uintptr_t)wl_resource_get_user_data(r), ""); }
static void ia_create(struct wl_client *c, struct wl_resource *r, uint32_t ivi, struct wl_resource *s, uint32_t id)
{
    (void)r, (void)s;
    wl_resource_set_implementation(wl_resource_create(c, &ivi_surface_interface, 1, id), &isurf_impl, (void *)(uintptr_t)ivi, isurf_free);
    say("surface + %#x%s\n", ivi, "");
}
static const struct ivi_application_interface iapp_impl = { ia_create };
static void bind_iapp(struct wl_client *c, void *d, uint32_t ver, uint32_t id)
{ (void)d, (void)ver; wl_resource_set_implementation(wl_resource_create(c, &ivi_application_interface, 1, id), &iapp_impl, NULL, NULL); }

/* ---- ivi_controller ---- */
static void u_vis(struct wl_client *c, struct wl_resource *r, uint32_t v) { (void)c, (void)r, (void)v; }
static void u_fixed(struct wl_client *c, struct wl_resource *r, wl_fixed_t v) { (void)c, (void)r, (void)v; }
static void u_size(struct wl_client *c, struct wl_resource *r, int32_t w, int32_t h) { (void)c, (void)r, (void)w, (void)h; }
static void u_str(struct wl_client *c, struct wl_resource *r, const char *s) { (void)c, (void)r, (void)s; }
static void u_none(struct wl_client *c, struct wl_resource *r) { (void)c, (void)r; }
static void u_res(struct wl_client *c, struct wl_resource *r, struct wl_resource *o) { (void)c, (void)r, (void)o; }
static void u_arr(struct wl_client *c, struct wl_resource *r, struct wl_array *a) { (void)c, (void)r, (void)a; }
static void u_destroy(struct wl_client *c, struct wl_resource *r, int32_t scene) { (void)c, (void)scene; wl_resource_destroy(r); }

static const struct ivi_controller_surface_interface cs_impl = { u_vis, u_fixed, s_rect, s_rect, u_size, s_int, u_str, u_none, u_destroy };
static void cs_free(struct wl_resource *r) { for (int i = 0; i < 32; i++) if (watched[i].r == r) watched[i].r = NULL; }
static void ctl_surface(struct wl_client *c, struct wl_resource *r, uint32_t ivi, uint32_t id)
{
    (void)r;
    struct wl_resource *s = wl_resource_create(c, &ivi_controller_surface_interface, 1, id);
    wl_resource_set_implementation(s, &cs_impl, NULL, cs_free);
    for (int i = 0; i < 32; i++) if (!watched[i].r) { watched[i].r = s; watched[i].id = ivi; break; }
}
static void l_vis(struct wl_client *c, struct wl_resource *r, uint32_t v)
{
    (void)c;
    uint32_t id = (uint32_t)(uintptr_t)wl_resource_get_user_data(r);
    if (layer_on[id & 0xffff] == (int)v) return;
    layer_on[id & 0xffff] = (int)v;
    say("layer %#x %s\n", id, v ? "on" : "off");
}
static const struct ivi_controller_layer_interface cl_impl = { l_vis, u_fixed, s_rect, s_rect, u_size, s_int, u_str, u_none, u_res, u_res, u_arr, u_destroy };
static void ctl_layer(struct wl_client *c, struct wl_resource *r, uint32_t ivi, int32_t w, int32_t h, uint32_t id)
{
    (void)r, (void)w, (void)h;
    wl_resource_set_implementation(wl_resource_create(c, &ivi_controller_layer_interface, 1, id), &cl_impl, (void *)(uintptr_t)ivi, NULL);
}
static const struct ivi_controller_screen_interface scr_impl = { destroy_res, u_none, u_res, u_str, u_arr };
static const struct ivi_controller_interface ctl_impl = { u_none, ctl_layer, ctl_surface };
static void ctl_free(struct wl_resource *r) { for (int i = 0; i < 8; i++) if (ctls[i] == r) ctls[i] = NULL; }
static void bind_ctl(struct wl_client *c, void *d, uint32_t ver, uint32_t id)
{
    (void)d, (void)ver;
    struct wl_resource *r = wl_resource_create(c, &ivi_controller_interface, 1, id);
    wl_resource_set_implementation(r, &ctl_impl, NULL, ctl_free);
    for (int i = 0; i < 8; i++) if (!ctls[i]) { ctls[i] = r; break; }
    struct wl_resource *s = wl_resource_create(c, &ivi_controller_screen_interface, 1, 0);
    wl_resource_set_implementation(s, &scr_impl, NULL, NULL);
    ivi_controller_send_screen(r, 1, s);
}

/* ---- commands ---- */
static int on_stdin(int fd, uint32_t mask, void *d)
{
    (void)mask, (void)d;
    static char buf[1024];
    static size_t len;
    ssize_t n = read(fd, buf + len, sizeof buf - 1 - len);
    if (n <= 0) { wl_display_terminate(disp); return 0; }
    len += (size_t)n;
    buf[len] = 0;
    for (char *nl; (nl = strchr(buf, '\n')); ) {
        *nl = 0;
        unsigned id; int a, b;
        if (sscanf(buf, "camera %i %d %d", (int *)&id, &a, &b) == 3) {
            for (int i = 0; i < 8; i++) if (ctls[i]) ivi_controller_send_surface(ctls[i], id);
            wl_display_flush_clients(disp);
            for (int k = 0; k < 50; k++) wl_event_loop_dispatch(wl_display_get_event_loop(disp), 2);   /* it asks for it */
            for (int i = 0; i < 32; i++) if (watched[i].r && watched[i].id == id) {
                ivi_controller_surface_send_visibility(watched[i].r, 1);
                ivi_controller_surface_send_configuration(watched[i].r, a, b);
            }
        } else if (sscanf(buf, "content %i %d", (int *)&id, &a) == 2) {
            for (int i = 0; i < 32; i++) if (watched[i].r && watched[i].id == id) ivi_controller_surface_send_content(watched[i].r, a);
        }
        len -= (size_t)(nl + 1 - buf);
        memmove(buf, nl + 1, len + 1);
    }
    return 0;
}

int main(int argc, char **argv)
{
    if (argc < 2) return 2;
    signal(SIGPIPE, SIG_IGN);
    disp = wl_display_create();
    if (wl_display_add_socket(disp, argv[1]) < 0) { perror("socket"); return 1; }
    wl_display_init_shm(disp);
    wl_global_create(disp, &wl_output_interface, 2, NULL, bind_out);
    wl_global_create(disp, &wl_compositor_interface, 4, NULL, bind_comp);
    wl_global_create(disp, &ivi_application_interface, 1, NULL, bind_iapp);
    wl_global_create(disp, &ivi_controller_interface, 1, NULL, bind_ctl);
    wl_event_loop_add_fd(wl_display_get_event_loop(disp), 0, WL_EVENT_READABLE, on_stdin, NULL);
    printf("listening\n");
    fflush(stdout);
    wl_display_run(disp);
    wl_display_destroy(disp);
    return 0;
}
