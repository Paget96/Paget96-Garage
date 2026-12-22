/*
 * How many pictures an app may hold (gfx.c image_room) on Mesa's surfaceless EGL: a whole turn of a car in many angles
 * fits (GFX_IMG_MAX), the next one is refused and says why, one dropped makes room, and all apps together stay under
 * GFX_IMG_ALL.
 *   EGL_PLATFORM=surfaceless build/host/test_pictures
 */
#include <EGL/egl.h>
#include <GLES2/gl2.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "gfx.h"
#include "proto.h"

static int fails;
#define CHECK(cond, what) do { if (cond) printf("ok   %s\n", what); else { printf("FAIL %s\n", what); fails++; } } while (0)

int main(void) {
    EGLDisplay d = eglGetDisplay(EGL_DEFAULT_DISPLAY);
    EGLint ca[] = { EGL_SURFACE_TYPE, EGL_PBUFFER_BIT, EGL_RENDERABLE_TYPE, EGL_OPENGL_ES2_BIT, EGL_NONE }, n;
    EGLint xa[] = { EGL_CONTEXT_CLIENT_VERSION, 2, EGL_NONE }, pa[] = { EGL_WIDTH, 16, EGL_HEIGHT, 16, EGL_NONE };
    EGLConfig cfg;
    if (!eglInitialize(d, NULL, NULL) || !eglChooseConfig(d, ca, &cfg, 1, &n) || n < 1) { puts("FAIL no EGL"); return 1; }
    eglBindAPI(EGL_OPENGL_ES_API);
    EGLContext ctx = eglCreateContext(d, cfg, EGL_NO_CONTEXT, xa);
    EGLSurface pb = eglCreatePbufferSurface(d, cfg, pa);
    if (!eglMakeCurrent(d, pb, pb, ctx) || gfx_init() < 0) { puts("FAIL no GL context"); return 1; }

    uint8_t *px = calloc(1, 1024 * 1024 * 4);
    gfx_client a, b; memset(&a, 0, sizeof a); memset(&b, 0, sizeof b); a.name = "a"; b.name = "b";
    uint32_t id = 1;
    while (id <= GFX_IMG_MAX && gfx_image_def(&a, id, 8, 8, px) == 0) id++;
    CHECK(id == GFX_IMG_MAX + 1 && a.nimage == GFX_IMG_MAX && GFX_IMG_MAX >= 300, "an app holds GFX_IMG_MAX pictures");
    CHECK(gfx_image_def(&a, id, 8, 8, px) < 0 && strstr(gfx_error(), "at most"), "the next one is refused, with the reason");
    gfx_image_drop(&a, 1);
    CHECK(gfx_image_def(&a, id, 8, 8, px) == 0, "one dropped makes room");
    gfx_client_free(&a); memset(&a, 0, sizeof a); a.name = "a";

    /* by bytes: 4 MB a picture; one app stops at GFX_IMG_BYTES, two at GFX_IMG_ALL */
    int na = 0, nb = 0;
    while (na < 100 && gfx_image_def(&a, 1 + na, 1024, 1024, px) == 0) na++;
    while (nb < 100 && gfx_image_def(&b, 1 + nb, 1024, 1024, px) == 0) nb++;
    CHECK(na == (int)(GFX_IMG_BYTES >> 22), "an app's pictures stop at GFX_IMG_BYTES");
    CHECK(na + nb == (int)(GFX_IMG_ALL >> 22), "all apps' pictures stop at GFX_IMG_ALL");
    gfx_client_free(&a);
    CHECK(gfx_image_def(&b, 200, 1024, 1024, px) == 0, "an app that leaves gives its room back");
    gfx_client_free(&b); memset(&b, 0, sizeof b); b.name = "b";

    /* the shared pool: when another app's images would make room, and which goes first */
    uint32_t gone = 0;
    CHECK(a.image_all == 0 && !gfx_image_evict(&a, &gone), "an app without images has none to give");
    CHECK(gfx_pixmap_def(&a, 1, 2048, 2048, PIX_INDEX8, 0) == 0 && gfx_pixmap_def(&a, 2, 2048, 2048, PIX_RGBA_PREMUL, 0) == 0 &&
          gfx_image_def(&a, 3, 1024, 1024, px) == 0, "a pixmap with a palette, one with pixels, a picture");
    CHECK(a.image_all == (36u << 20) && a.image_bytes == (4u << 20), "all of them count in image_all, pictures alone in image_bytes");
    for (int i = 0; i < 7; i++) if (gfx_pixmap_def(&b, 10 + i, 2048, 2048, PIX_RGBA_PREMUL, 0) < 0) CHECK(0, gfx_error());
    CHECK(!gfx_image_crowded(&b, 50, 12u << 20, 0), "exactly full: it fits");
    CHECK(gfx_image_crowded(&b, 50, 16u << 20, 0), "past the pool: crowded");
    CHECK(!gfx_image_crowded(&b, 10, 16u << 20, 0), "in the place of its own: it fits");
    CHECK(!gfx_image_crowded(&b, 50, 100u << 20, 1), "past the app's own limit: freeing others would not help");
    CHECK(gfx_image_evict(&a, &gone) && gone == 2 && a.image_all == (20u << 20), "the oldest with pixels goes, the palette one stays");
    CHECK(!gfx_image_crowded(&b, 50, 16u << 20, 0) && gfx_pixmap_def(&b, 50, 2048, 2048, PIX_RGBA_PREMUL, 0) == 0, "and the other app's fits now");
    CHECK(gfx_image_evict(&a, &gone) && gone == 3 && a.image_bytes == 0 && !gfx_image_evict(&a, &gone), "then the picture, then no more");
    gfx_client_free(&a); gfx_client_free(&b); free(px);
    puts(fails ? "test_pictures: FAILED" : "test_pictures: all passed");
    return fails != 0;
}
