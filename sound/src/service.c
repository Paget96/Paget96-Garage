// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-sound. See NOTICE.
/*
 * The engine sound's service, started at boot by p96-sound.service. An app may not open the car's audio inputs, so the
 * Active Sound app sends the engine's speed and load over a socket; this program makes the sound (engine.c) and writes it
 * to the input the car plays over the music (ALSA, SmartX, 24 kHz mono). It makes its socket as root, gives root up for
 * good before it touches any audio (an input opened as root leaves a lock only root can take, and CarPlay stays silent),
 * and then only waits: the input is open only while the app wants sound.
 *
 * It sets no volume and joins nothing: that is the car's audio manager, asked by the app. It is silent by itself when
 * the app goes, when no value came for 1.5 s, and when the engine stands. The loudest it can be is set here (LOUDEST)
 * and in engine.c's limiter, whatever the app asks for.
 *
 * The input holds only 21 ms, so the writing thread asks for real-time scheduling (the unit allows it); it does nothing
 * but make the next 5 ms and write them.
 */
#define _GNU_SOURCE
#include "sound.h"
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <grp.h>
#include <math.h>
#include <poll.h>
#include <pthread.h>
#include <pwd.h>
#include <sched.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>
#include <time.h>
#include <unistd.h>

#define PCM_NAME "plug:smartx:Media_Overlay_Converter_Source_CF_24_MONO"
#define PCM_LOCK "/run/smartx/smartx_Media_Overlay_Converter_Source_CF_24_MONO_p.lock"
#define RATE 24000
#define BLOCK 256                    /* the synth's frames a step, at 48 kHz; its leveller is tuned to it */
#define STEP (BLOCK / 2)             /* the same 5.3 ms at 24 kHz */
#define BUFFER_US 21333              /* what the input has: 512 frames */
#define LOUDEST .70f                 /* the app's 100 */
#define OUT_S .20                    /* fading out before the input is closed */
#define TAPS 47

typedef void snd;
static struct {
    int (*open)(snd **, const char *, int, int);
    int (*params)(snd *, int, int, unsigned, unsigned, int, unsigned);
    long (*writei)(snd *, const void *, unsigned long);
    long (*avail)(snd *);
    int (*recover)(snd *, int, int);
    int (*drop)(snd *);
    int (*start)(snd *);
    int (*state)(snd *);
    int (*close)(snd *);
    const char *(*err)(int);
} A;
static int alsa_load(void) {
    void *l = dlopen("libasound.so.2", RTLD_NOW);
    if (!l) { fprintf(stderr, "p96-sound: %s\n", dlerror()); return 0; }
#define F(f, s) if (!(*(void **)&A.f = dlsym(l, s))) { fprintf(stderr, "p96-sound: no %s\n", s); return 0; }
    F(open, "snd_pcm_open") F(params, "snd_pcm_set_params") F(writei, "snd_pcm_writei") F(avail, "snd_pcm_avail_update")
    F(recover, "snd_pcm_recover") F(drop, "snd_pcm_drop") F(start, "snd_pcm_start") F(state, "snd_pcm_state")
    F(close, "snd_pcm_close") F(err, "snd_strerror")
#undef F
    return 1;
}
static double now_s(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec + t.tv_nsec / 1e9; }

static const char *pcm_name = PCM_NAME;
static pthread_mutex_t say_m = PTHREAD_MUTEX_INITIALIZER;
static void say(const char *what, const char *why) {    /* the same line once, not each second */
    static char said[200];
    char t[200];
    snprintf(t, sizeof t, "%s%s%s", what, why ? ": " : "", why ? why : "");
    pthread_mutex_lock(&say_m);
    if (strcmp(t, said)) { memcpy(said, t, sizeof said); fprintf(stderr, "p96-sound: %s\n", t); }
    pthread_mutex_unlock(&say_m);
}

/* What the two threads share. The writing thread never waits for the lock: it takes what is new when it gets it. */
static pthread_mutex_t M = PTHREAD_MUTEX_INITIALIZER;
static struct ask want;              /* the newest settings */
static int news;                     /* bit 0 settings, bit 1 a value from the car */
static snd *playing;                 /* the input the writing thread has; it alone uses it until it puts it in "done" */
static snd *done;
static int stopping, failed;
static struct { uint8_t level, realtime; uint32_t dry, slowest; float rpm; double moved; } G;

/* ---------- the sound: 48 kHz stereo to 24 kHz mono ---------- */

static float taps[TAPS], past[TAPS + BLOCK];
static void taps_make(void) {        /* a windowed sinc, 10.5 kHz; what engine.c makes up there is little anyway */
    float sum = 0;
    for (int i = 0; i < TAPS; i++) {
        float x = (float)(i - TAPS / 2), w = .54f + .46f * cosf(2 * (float)M_PI * x / (TAPS + 1)), c = 2 * 10500.f / 48000;
        taps[i] = w * (x == 0 ? c : sinf((float)M_PI * c * x) / ((float)M_PI * x));
        sum += taps[i];
    }
    for (int i = 0; i < TAPS; i++) taps[i] /= sum;
}
static float gain;                   /* 0..1, the way in and out: 1/8 s from one end to the other */
static float step(int16_t *to, int off) {     /* returns the loudest of it, 0..1 */
    static float rest;
    const float *b = es_buf();
    float top = 0;
    es_render(BLOCK);
    memmove(past, past + BLOCK, TAPS * sizeof *past);
    for (int i = 0; i < BLOCK; i++) past[TAPS + i] = .5f * (b[2 * i] + b[2 * i + 1]);
    for (int i = 0; i < STEP; i++) {
        float v = 0;
        for (int k = 0; k < TAPS; k++) v += taps[k] * past[2 * i + 2 + k];
        gain += (off ? -8.f : 8.f) / RATE;
        gain = gain < 0 ? 0 : gain > 1 ? 1 : gain;
        v *= 32767.f * gain * gain;
        if (fabsf(v) > top) top = fabsf(v);
        v += rest;                   /* what rounding lost goes into the next one: no grain when it is quiet */
        long r = lrintf(v);
        rest = v - (float)r;
        to[i] = (int16_t)(r > 32767 ? 32767 : r < -32768 ? -32768 : r);
    }
    return top / 32767.f;
}

/* ---------- the writing thread ---------- */

static void nap(double s) { struct timespec t = { 0, (long)(s * 1e9) }; clock_nanosleep(CLOCK_MONOTONIC, 0, &t, NULL); }
static void take_news(void) {
    struct ask a; int n;
    if (pthread_mutex_trylock(&M)) return;
    a = want; n = news; news = 0;
    pthread_mutex_unlock(&M);
    if (n) { if (a.on) es_engine(a.engine); es_set(a.volume / 100.f * LOUDEST, a.tone / 100.f, a.crackle / 100.f); }
    if (n & 2) es_feed(a.rpm, a.load, a.dt);
}
/** Writes until it is told to stop (then it fades out first) or the input fails. */
static int run(snd *p) {
    int16_t buf[STEP] = { 0 };
    unsigned have = 0;
    double off_at = 0, moved = now_s(), late;
    int first = 1, bad = 0;
    es_init();
    gain = 0;
    __atomic_store_n(&G.dry, 0, __ATOMIC_RELAXED); __atomic_store_n(&G.slowest, 0, __ATOMIC_RELAXED);
    pthread_mutex_lock(&M); news |= 1; G.moved = moved; pthread_mutex_unlock(&M);
    for (;;) {
        double t = now_s();
        int off = __atomic_load_n(&stopping, __ATOMIC_RELAXED);
        if (!off) off_at = 0; else if (!off_at) off_at = t;
        if (off && t - off_at > OUT_S) return 0;
        long room = A.avail(p);
        if (room < 0) {
            __atomic_add_fetch(&G.dry, 1, __ATOMIC_RELAXED);
            if (++bad > 20 || A.recover(p, (int)room, 1)) { say("the input went", A.err((int)room)); return -1; }
            first = 1; have = 0;
            nap(.001);               /* never a loop without a rest at this priority */
            continue;
        }
        if (!have) {
            take_news();
            float top = first ? 0 : step(buf, off);       /* the input starts on silence */
            late = now_s() - t;
            if (late * 1e6 > G.slowest) __atomic_store_n(&G.slowest, (uint32_t)(late * 1e6), __ATOMIC_RELAXED);
            uint8_t l = (uint8_t)(top > 1 ? 100 : top * 100);
            if (l > __atomic_load_n(&G.level, __ATOMIC_RELAXED)) __atomic_store_n(&G.level, l, __ATOMIC_RELAXED);
            G.rpm = es_rpm();
            have = STEP;
            if (first) memset(buf, 0, sizeof buf);
        }
        if (room > 0) {
            unsigned n = (long)have > room ? (unsigned)room : have;
            long w = A.writei(p, buf + STEP - have, n);
            if (w > 0) { bad = 0; have -= (unsigned)w; moved = t; __atomic_store(&G.moved, &moved, __ATOMIC_RELAXED); if (!have) continue; }
            else if (w < 0 && w != -EAGAIN) {
                __atomic_add_fetch(&G.dry, 1, __ATOMIC_RELAXED);
                if (++bad > 20 || A.recover(p, (int)w, 1)) { say("the input went", A.err((int)w)); return -1; }
                first = 1; have = 0;
                nap(.001);
                continue;
            }
        }
        /* full: it plays now (ALSA starts by itself only when every frame is in) */
        if (first) { if (A.state(p) == 2) A.start(p); first = 0; }
        nap(.002);
    }
}
static pthread_cond_t C = PTHREAD_COND_INITIALIZER;
static void *writer(void *arg) {
    (void)arg;
    struct sched_param sp = { .sched_priority = 2 };
    int e = pthread_setschedparam(pthread_self(), SCHED_RR, &sp);
    G.realtime = !e;
    if (e) say("no real-time scheduling, the sound may crackle on a busy head unit", strerror(e));
    for (;;) {
        pthread_mutex_lock(&M);
        while (!playing) pthread_cond_wait(&C, &M);
        snd *p = playing;
        pthread_mutex_unlock(&M);
        int r = run(p);
        pthread_mutex_lock(&M);
        playing = NULL; done = p; failed = r != 0; __atomic_store_n(&G.level, 0, __ATOMIC_RELAXED);
        pthread_mutex_unlock(&M);
    }
    return NULL;
}

/* ---------- opening: on a thread of its own, the first one after a boot can take most of a minute ---------- */

static struct { int busy; snd *got; int err; double next; } O;
static void *opener(void *arg) {
    (void)arg;
    snd *p = NULL;
    struct stat before, after;
    int had = !stat(PCM_LOCK, &before), e = A.open(&p, pcm_name, 0 /* playback */, 1 /* not blocking */);
    if (!e) {
        e = A.params(p, 2 /* S16_LE */, 3 /* interleaved */, 1, RATE, 1, BUFFER_US);
        if (e) e = A.params(p, 2, 3, 1, RATE, 1, BUFFER_US * 2);
        if (e) { A.close(p); p = NULL; }
    } else p = NULL;
    /* a lock file this open made is for the car's own programs too; one that was there is theirs and stays as it is */
    if (!had && !stat(PCM_LOCK, &after) && after.st_uid == geteuid() && (after.st_mode & 0777) != 0660 && chmod(PCM_LOCK, 0660)) say("lock", strerror(errno));
    if (e) say("the input does not open", A.err(e)); else say("the input is open", NULL);
    pthread_mutex_lock(&M);
    O.got = p; O.err = e; O.busy = 0; O.next = now_s() + 1;
    pthread_mutex_unlock(&M);
    return NULL;
}

/* ---------- root is for the socket only ---------- */

static gid_t groups[8];
static int add_group(const char *name, int n) {
    struct group *g = getgrnam(name);
    if (!g) return n;
    groups[n] = g->gr_gid;
    return n + 1;
}
/** No way back is left: the uid is set last and for all three. */
static int give_up_root(const char *user) {
    if (geteuid()) return 1;
    struct passwd *p = getpwnam(user);
    if (!p || !p->pw_uid) { fprintf(stderr, "p96-sound: no user %s\n", user); return 0; }
    uid_t uid = p->pw_uid; gid_t gid = p->pw_gid;
    int n = add_group("audio", add_group("mgu_alsa", 0));
    if (n) gid = groups[0];
    if (setgroups((size_t)n, groups) || setresgid(gid, gid, gid) || setresuid(uid, uid, uid) || !setuid(0)) { fprintf(stderr, "p96-sound: still root\n"); return 0; }
    return 1;
}
/** Nothing to do, for good: a unit that fails could restart the head unit (F341). The socket goes, so the app knows. */
__attribute__((noreturn)) static void idle(int ls, const char *sock, const char *why) {
    fprintf(stderr, "p96-sound: %s, waiting\n", why);
    if (ls >= 0) close(ls);
    unlink(sock);
    for (;;) pause();
}
static int sane(const struct ask *a) {
    return a->magic == ASK_MAGIC && isfinite(a->rpm) && isfinite(a->load) && isfinite(a->dt) && a->rpm >= 0 && a->rpm <= 12000 &&
        a->load >= -1 && a->load <= 1 && a->volume <= 100 && a->tone <= 100 && a->crackle <= 100 && a->engine < es_count();
}

/** --raw [engine] [volume]: the same sound without a car, for the tests: "rpm load" lines in, one for each 62.5 ms; 24 kHz mono S16 out. */
static int to_stdout(int argc, char **argv) {
    float r, l;
    int16_t b[STEP];
    es_init(); taps_make();
    es_engine(argc > 2 ? atoi(argv[2]) : 0);
    es_set((argc > 3 ? (float)atof(argv[3]) : 50) / 100 * LOUDEST, .5f, .5f);
    double due = 0, at = 0;
    while (scanf("%f %f", &r, &l) == 2) {
        es_feed(r, l, .0625f);
        for (due += .0625; at < due; at += STEP / (double)RATE) { step(b, 0); if (fwrite(b, 2, STEP, stdout) != STEP) return 1; }
    }
    return 0;
}

int main(int argc, char **argv) {
    const char *sock = SOCKET, *user = "nobody", *group = "tm_oap_app";
    if (argc > 1 && !strcmp(argv[1], "--version")) { puts("p96-sound " P96_VERSION); return 0; }
    if (argc > 1 && !strcmp(argv[1], "--raw")) return to_stdout(argc, argv);
    for (int i = 1; i + 1 < argc; i += 2) {
        if (!strcmp(argv[i], "--socket")) sock = argv[i + 1];
        else if (!strcmp(argv[i], "--pcm")) pcm_name = argv[i + 1];
        else if (!strcmp(argv[i], "--group")) group = argv[i + 1];
    }
    signal(SIGPIPE, SIG_IGN);
    struct sockaddr_un a = { .sun_family = AF_UNIX };
    snprintf(a.sun_path, sizeof a.sun_path, "%s", sock);
    int ls = socket(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC | SOCK_NONBLOCK, 0);
    unlink(sock);
    umask(0177);
    if (ls < 0 || bind(ls, (struct sockaddr *)&a, sizeof a) || listen(ls, 4)) idle(ls, sock, strerror(errno));
    struct group *g = getgrnam(group);
    if (g && chown(sock, (uid_t)-1, g->gr_gid)) fprintf(stderr, "p96-sound: chown %s\n", strerror(errno));
    chmod(sock, 0660);               /* the apps' group, nobody else */
    if (!give_up_root(user)) idle(ls, sock, "not safe to go on");
    umask(0007);
    if (!alsa_load()) idle(ls, sock, "no ALSA");
    es_init(); taps_make();
    pthread_t th;
    if (pthread_create(&th, NULL, writer, NULL)) idle(ls, sock, "no thread");
    pthread_detach(th);
    fprintf(stderr, "p96-sound " P96_VERSION ": ready\n");

    int c = -1;
    struct ask in; unsigned got = 0;
    double told = 0;
    for (;;) {
        struct pollfd pf[2] = { { .fd = ls, .events = POLLIN }, { .fd = c, .events = POLLIN } };
        pthread_mutex_lock(&M);
        int resting = c < 0 && !playing && !done && !O.busy && !O.got;
        pthread_mutex_unlock(&M);
        poll(pf, c >= 0 ? 2 : 1, resting ? -1 : 20);
        if (pf[0].revents & POLLIN) {
            int n = accept4(ls, NULL, NULL, SOCK_CLOEXEC | SOCK_NONBLOCK);
            if (n >= 0) {            /* the newest one is the app that runs now */
                if (c >= 0) close(c);
                c = n; got = 0; told = 0;
                pthread_mutex_lock(&M); want.on = 0; pthread_mutex_unlock(&M);
            }
        }
        while (c >= 0) {
            long r = recv(c, (uint8_t *)&in + got, sizeof in - got, 0);
            if (r < 0 && (errno == EAGAIN || errno == EINTR)) break;
            if (r > 0 && (got += (unsigned)r) < sizeof in) continue;
            got = 0;
            if (r <= 0 || !sane(&in)) {          /* it went, or it does not speak this: silence */
                if (r > 0) say("a message that is not ours", NULL);
                close(c); c = -1;
                pthread_mutex_lock(&M); want.on = 0; pthread_mutex_unlock(&M);
                break;
            }
            pthread_mutex_lock(&M);
            if (!in.fresh) { in.rpm = want.rpm; in.load = want.load; in.dt = want.dt; }
            want = in; news |= in.fresh ? 3 : 1;
            pthread_mutex_unlock(&M);
        }
        double t = now_s();
        snd *shut = NULL;
        int start = 0;
        pthread_mutex_lock(&M);
        if (done) { shut = done; done = NULL; if (failed) O.next = t + 1; }
        if (O.got && !playing && !done) {
            if (want.on) { playing = O.got; __atomic_store_n(&stopping, 0, __ATOMIC_RELAXED); pthread_cond_signal(&C); } else if (!shut) shut = O.got;
            if (playing == O.got || shut == O.got) O.got = NULL;
        }
        if (playing) __atomic_store_n(&stopping, !want.on, __ATOMIC_RELAXED);
        else if (want.on && !O.busy && !O.got && !shut && t >= O.next) { O.busy = 1; start = 1; }
        const int on = want.on, runs = playing != NULL, err = O.err;
        double moved = G.moved;
        pthread_mutex_unlock(&M);
        if (shut) { A.drop(shut); A.close(shut); say("the input is closed", NULL); }
        if (start && pthread_create(&th, NULL, opener, NULL)) { pthread_mutex_lock(&M); O.busy = 0; O.next = t + 1; pthread_mutex_unlock(&M); }
        else if (start) pthread_detach(th);
        if (c >= 0 && t - told >= .1) {
            struct say k = { SAY_MAGIC, 0, (uint8_t)es_count(), G.realtime, __atomic_exchange_n(&G.level, 0, __ATOMIC_RELAXED),
                __atomic_load_n(&G.dry, __ATOMIC_RELAXED), runs ? G.rpm : 0, __atomic_load_n(&G.slowest, __ATOMIC_RELAXED) };
            k.state = runs ? (t - moved > .5 ? ST_NOT_TAKEN : ST_RUNNING) : !on ? ST_CLOSED : err ? ST_NO_INPUT : ST_OPENING;
            told = t;
            if (send(c, &k, sizeof k, MSG_NOSIGNAL) < 0 && errno != EAGAIN) { close(c); c = -1; pthread_mutex_lock(&M); want.on = 0; pthread_mutex_unlock(&M); }
        }
    }
}
