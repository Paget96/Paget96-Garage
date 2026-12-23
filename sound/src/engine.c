// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-sound. See NOTICE.
/*
 * engine.c - a live engine sound from two numbers, engine speed and load. No samples, no libraries, no libc.
 * The app hears of it over service.c.
 *
 * Every cylinder that fires adds one pressure pulse to its exhaust bank, at its own time (firing order, header length
 * and a little chance, as no two burns are alike). A bank is a pipe with an open end: a delay line whose echo comes
 * back inverted. The banks meet unevenly, so a V keeps the beat of each bank. Flow noise rides on the pulses, the
 * intake and the valve gear add their own, the cabin low-passes it and gives one early echo a side. All of that is
 * made at one loudness and then set by load and speed, so a foot on or off the pedal is heard at once. Lifting off
 * leaves bangs in the pipe, a gear change cuts the sound short. Work per sample does not grow with the cylinders.
 */
#include "sound.h"
#define SR 48000.0f
#define MAXC 12
#define DL 2048
#define RL 512
typedef struct { int n; float at[MAXC]; unsigned char bank[MAXC]; float head[MAXC];  /* firing, 0..1 of two turns; bank; header, ms */
    float pipe, tail, cross, jit, sharp, breath, air, gain;                           /* pipe, tail in metres */
    float lean, lag, soft, mech; } Spec;             /* one bank heard over the other; burn timing, degrees; long headers dull; valve gear */
#define E(n, k) (float)(k) / (n)
static const Spec SP[] = {
    /* 0 four, deep */ { 4, {0, .25f, .5f, .75f}, {0}, {0, .12f, .05f, .16f}, 2.6f, .62f, 0, .05f, .55f, .30f, 330, 1.0f, 0, 1.6f, .3f, .8f },
    /* 1 straight six */ { 6, {0, E(6,1), E(6,2), .5f, E(6,4), E(6,5)}, {0}, {0, .10f, .22f, .06f, .26f, .15f}, 2.0f, .55f, 0, .035f, .8f, .35f, 380, 1.0f, 0, 1.0f, .3f, .7f },
    /* 2 V8, cross plane */ { 8, {0, .125f, .25f, .375f, .5f, .625f, .75f, .875f}, {0, 1, 1, 0, 1, 0, 0, 1}, {0, .35f, .1f, .5f, .25f, .05f, .6f, .2f}, 2.3f, .7f, .38f, .06f, .7f, .28f, 300, 1.0f, .17f, 1.8f, .3f, .8f },
    /* 3 V8, flat plane */ { 8, {0, .125f, .25f, .375f, .5f, .625f, .75f, .875f}, {0, 1, 0, 1, 0, 1, 0, 1}, {0, .02f, .04f, .01f, .03f, .05f, .02f, .0f}, 1.35f, .42f, .22f, .03f, 1.15f, .42f, 430, 1.0f, .09f, .9f, .3f, 1.0f },
    /* 4 V10 */ { 10, {0, .1f, .2f, .3f, .4f, .5f, .6f, .7f, .8f, .9f}, {0, 1, 0, 1, 0, 1, 0, 1, 0, 1}, {0, .03f, .05f, .01f, .04f, .02f, .06f, .0f, .03f, .05f}, 1.25f, .40f, .30f, .03f, 1.2f, .42f, 460, 1.0f, .09f, .7f, .3f, 1.0f },
    /* 5 V12 */ { 12, {0, E(12,1), E(12,2), .25f, E(12,4), E(12,5), .5f, E(12,7), E(12,8), .75f, E(12,10), E(12,11)}, {0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1}, {0, .02f, .04f, .03f, .01f, .05f, .02f, .0f, .04f, .01f, .03f, .02f}, 1.5f, .45f, .25f, .025f, 1.0f, .45f, 480, 1.0f, .06f, .6f, .3f, .9f },
    /* 6 five */ { 5, {0, .2f, .4f, .6f, .8f}, {0}, {0, .42f, .12f, .62f, .25f}, 1.9f, .5f, 0, .055f, 1.05f, .34f, 400, 1.0f, 0, 1.4f, .45f, .8f },
    /* 7 boxer four */ { 4, {0, .25f, .5f, .75f}, {0}, {0, .2f, 2.1f, 2.5f}, 2.2f, .6f, 0, .06f, .7f, .26f, 320, 1.0f, 0, 1.8f, .3f, .8f },
};
#define NSPEC ((int)(sizeof SP / sizeof SP[0]))

static float fabsf_(float x) { return x < 0 ? -x : x; }
static float clampf(float x, float a, float b) { return x > a ? (x < b ? x : b) : a; }                   /* not a number: a */
/* sine of a turn (0..1), about 0.1 %; e^x for x <= 0. Used for coefficients and once a block, not per sample. */
static float sin1(float t) { t -= (float)(int)t; if (t > .5f) t -= 1; float y = 8 * t - 16 * t * fabsf_(t); return .225f * (y * fabsf_(y) - y) + y; }
static float expn(float x) { if (x < -40) return 0; float y = 1 + x / 1024; for (int i = 0; i < 10; i++) y *= y; return y; }
static float decay(float s) { return expn(-1.0f / (SR * s)); }
static float lpk(float hz) { return 1 - expn(-6.2832f * hz / SR); }

typedef struct { float a, b; } Svf;                      /* state variable filter; f = sin(pi fc / SR) * 2 */
static float svf_ap(Svf *s, float x, float f, float q) { s->a += f * s->b; float h = x - s->a - q * s->b; s->b += f * h; return s->a - q * s->b + h; }
static float svf_lp(Svf *s, float x, float f, float q) { s->a += f * s->b; float h = x - s->a - q * s->b; s->b += f * h; return s->a; }
static float svf_bp(Svf *s, float x, float f, float q) { s->a += f * s->b; float h = x - s->a - q * s->b; s->b += f * h; return s->b; }
static float svf_f(float hz) { return 2 * sin1(clampf(hz, 5, 7500) / (2 * SR)); }

typedef struct { float e1, e2, e3, d1, nz, buf[DL], lp, tbuf[256], tlp; Svf m1, m2; int w; } Bank;
static struct {
    int spec, want, next, pb; float ph, rpm, ramp, rpmTo, step, load, loadTo, slow, vol, volTo, tone, crackle, heat, wander, lift, was, fresh;
    float cut, hold, fade, fast, pm, cyl[MAXC];
    struct { float in, amp, soft; int bank, kind; } q[32]; int nq;
    Bank b[2]; Svf in1, in2, mk, ck, ap, c1[2], c2[2]; float ie, me, p1, p2, p3, p4, pn, base, pw, g, G, hp1[2], hx1[2], hp2[2], hx2[2], env, rbuf[RL];
    int rw; unsigned r;
} S;
static float out[2 * 1024];

static float uni(void) { S.r ^= S.r << 13; S.r ^= S.r >> 17; S.r ^= S.r << 5; return (float)(S.r >> 8) * (1.0f / 16777216.0f); }
static float bi(void) { return 2 * uni() - 1; }
static void zero(void *p, unsigned n) { volatile char *c = p; while (n--) *c++ = 0; }
static void swap(int i) {                                /* another engine: its pipes start empty */
    S.spec = S.want = i; S.nq = 0; S.next = 0; while (S.next < SP[i].n && SP[i].at[S.next] < S.ph) S.next++;
    zero(S.b, sizeof S.b); zero(S.cyl, sizeof S.cyl); S.ie = S.me = S.p1 = S.p2 = S.p3 = S.p4 = 0; S.fade = -1; S.fast = .25f;
}

float *es_buf(void) { return out; }
int es_count(void) { return NSPEC; }
void es_init(void) { zero(&S, sizeof S); S.r = 2463534242u; S.tone = .5f; S.volTo = .5f; S.fresh = 0; S.fade = 1; }
void es_engine(int i) { if (i >= 0 && i < NSPEC) { S.want = i; if (S.vol < 1e-4f && i != S.spec) { swap(i); S.fade = 1; } } }
/* vol 0..1; tone 0 = low and dull as from under the floor, 1 = open; crackle 0..1 on lifting off */
void es_set(float vol, float tone, float crackle) { S.volTo = clampf(vol, 0, 1); S.tone = clampf(tone, 0, 1); S.crackle = clampf(crackle, 0, 1); }
/* A new value from the car: rpm, load -1..1, and the seconds since the one before. The sound glides over that time. */
void es_feed(float rpm, float load, float dt) {
    if (!(rpm > 0) || rpm > 12000) rpm = 0;
    if (!(load >= -1 && load <= 1)) load = 0;
    dt = clampf(dt, .01f, .12f);
    /* the speed falls fast right after hard work: a gear change */
    if (S.hold <= 0 && S.was > .5f && S.rpmTo > 2200 && rpm > 900 && S.rpmTo - rpm > 180 && S.rpmTo - rpm > 2600 * dt) { S.cut = 1; S.hold = .45f; }
    if (S.ramp < 300) S.ramp = S.rpm = rpm;
    S.rpmTo = rpm; S.step = (rpm - S.ramp) / (dt * 1.2f * SR);       /* a little longer than told: the next one may be late */
    S.loadTo = load; S.fresh = 1.5f;
}
static void push(float in, float amp, float soft, int bank, int kind) {
    if (S.nq < 32) { S.q[S.nq].in = in; S.q[S.nq].amp = amp; S.q[S.nq].soft = soft; S.q[S.nq].bank = bank; S.q[S.nq].kind = kind; S.nq++; }
}

/* n frames (at most 1024) of stereo into es_buf(). */
void es_render(int n) {
    if (n > 1024) n = 1024;
    /* once a block: everything slow */
    const float T = n / SR;
    S.fresh -= T;
    const int alive = S.rpmTo >= 350 && S.fresh > 0;       /* no fresh value for 1.5 s, or the engine off: silence */
    if (S.want != S.spec) { S.fade -= T / .012f; if (S.fade < -1.5f) swap(S.want); }             /* fade out, change, fade in */
    else if (S.fade < 1) { S.fade += T / .05f; if (S.fade > 1) S.fade = 1; }                      /* the pipes fill first */
    const float quick = S.fast > 0 ? 4 : 1; S.fast -= T; if (S.fast < 0) S.fast = 0;
    const Spec *s = &SP[S.spec];
    S.load += (S.loadTo - S.load) * (1 - expn(-T / (S.loadTo > S.load ? .05f : .09f)));
    if (fabsf_(S.load) < 1e-5f && S.loadTo == 0) S.load = 0;
    const float ld = clampf(S.load, 0, 1), rn = clampf(S.rpm / 6500, .05f, 1.2f), idle = clampf(1.6f - S.rpm / 900, 0, 1);
    const float over = clampf(-8 * S.load, 0, 1) * clampf(S.rpm / 900 - 1.2f, 0, 1);            /* the car pushes the engine */
    S.slow += (ld - S.slow) * (1 - expn(-T / .22f)); if (S.slow < 1e-5f) S.slow = 0;
    const float bite = clampf(2.2f * (ld - S.slow), 0, 1);                                       /* the foot just went down */
    S.heat += (ld * rn - S.heat) * (1 - expn(-T / 4)); if (S.heat < 1e-5f) S.heat = 0;
    S.wander += .25f * T * bi() * 40 - S.wander * T * 6;
    if (S.was > .3f && ld < .06f && S.rpm > 1700) {                                              /* the foot came off */
        const float l = clampf(1.8f * (S.was - .2f), 0, 1) * clampf(S.rpm / 1500 - 1, .2f, 1); if (l > S.lift) S.lift = l; S.was = 0; }
    S.was = ld > S.was ? ld : S.was - T * 1.6f; if (S.was < 0) S.was = 0;
    S.lift *= expn(-T / .8f); if (S.lift < .02f || ld > .15f) S.lift = 0;
    S.hold -= T; if (S.hold < 0) S.hold = 0;
    int blat = 0;
    if (S.cut > 0) { const float c = S.cut; S.cut -= T / .11f; if (c > .6f && S.cut <= .6f) blat = 1; if (S.cut < 0) S.cut = 0; }
    const float base = (.13f + .87f * ld * (.55f + .45f * ld)) * (.62f + .38f * rn) * (1 - .15f * clampf(-50 * S.load - 1, 0, 1)) + .05f * idle;
    const float amp = base * (1 - .7f * sin1(.5f * S.cut)) * (1 + .2f * bite);
    const float c = 470 + 50 * S.heat;                                                           /* sound in hot gas, m/s */
    const float D = clampf(2 * s->pipe / c * SR, 8, DL - 300), TD = clampf(2 * s->tail / c * SR, 4, 250);
    const float sh = s->sharp * (1 + .35f * bite);
    const float k1 = decay((.0021f - .0011f * rn) / (.6f + .4f * s->sharp)), k2 = decay((.00030f - .00020f * ld) / sh), k3 = decay(.0011f - .0005f * ld);
    const float kd = decay(18.0f / (S.rpm > 400 ? S.rpm : 400)), kn = decay(.0019f), ki = decay(.0045f - .002f * rn), km = decay(.0009f);
    const float kl = lpk(450 + 400 * ld), kt = lpk(1200), fb = .38f + .10f * over;
    const float fm = svf_f(330 + 130 * s->sharp + 160 * ld), fm2 = svf_f(700 + 450 * ld * s->sharp + 450 * rn), bright = (.40f + 1.6f * ld + .5f * bite) * s->sharp;
    const float open = S.tone * S.tone, fcab = svf_f(170 + 330 * ld * (.4f + .6f * rn) + open * (900 + 5200 * (.35f + .65f * ld)));
    const float fa = svf_f(s->air * (.8f + .5f * rn)), fa2 = svf_f(s->air * 2.7f), ag = s->breath * ld * (.35f + .65f * rn) * (1 + .6f * bite) / base;
    const float fk = svf_f(1250), mg = .012f * s->mech * (.3f + .7f * rn) / base, nzl = s->sharp * (.09f + .18f * ld * ld + .2f * bite);
    const float j = s->jit * (1.6f - ld) + .2f * over, lagN = s->lag * (1.5f - .7f * ld + over) * SR / (6 * (S.rpm > 400 ? S.rpm : 400));
    const float fhz = (S.rpm > 400 ? S.rpm : 400) * s->n / 120, popP = S.crackle > 0 ? (.3f + .7f * S.crackle) * (16 * S.lift * S.lift + 3 * S.lift) / fhz : 0;
    const float popA = .5f * __builtin_sqrtf(S.crackle) / base;
    const float kap = svf_f(420), fck = svf_f(1300 + 1400 * S.tone), ckl = 2.2f * (.35f + .65f * S.tone);
    const int one = s->bank[1] == 0 && s->bank[2] == 0, nb = one ? 1 : 2;
    const float wide = .35f * (1 - s->cross) * S.tone * .5f;
    /* The pipes ring at some speeds: a slow leveller takes most of that out, so every engine is as loud as the next. */
    const float rat = clampf(.30f / __builtin_sqrtf(S.pw + 1e-9f), .05f, 20);
    S.g += (__builtin_sqrtf(rat) * __builtin_sqrtf(__builtin_sqrtf(rat)) * __builtin_sqrtf(__builtin_sqrtf(__builtin_sqrtf(__builtin_sqrtf(rat)))) - S.g) * (S.g ? 1 - expn(-T * quick / .09f) : 1);
    const float kpw = 1 - expn(-quick / (SR * .12f)), Gt = S.g * amp * clampf(S.fade, 0, 1), kG = 1 - expn(-1 / (SR * .004f));
    const float khp = expn(-6.2832f * 30 / SR), lev = alive ? S.volTo * S.volTo * 4 * s->gain : 0;
    const float kv = 1 - expn(-1 / (SR * (lev > S.vol ? .35f : .08f))), kr = 1 - expn(-1 / (SR * .015f));
    S.pm -= T / .05f; if (S.pm < 0) S.pm = 0;
    S.base = base;
    if (blat && S.crackle > 0) push(40 + 200 * uni(), .45f * popA, 0, (int)(uni() * nb) % nb, 1);

    for (int i = 0; i < n; i++) {
        S.ramp += S.step;
        if ((S.step > 0 && S.ramp > S.rpmTo) || (S.step < 0 && S.ramp < S.rpmTo)) { S.ramp = S.rpmTo; S.step = 0; }
        S.rpm += kr * (S.ramp - S.rpm) + 1e-9f;
        const float dp = S.rpm * (1 + (.004f + .008f * idle) * S.wander) / (120 * SR);
        S.ph += dp;
        while (S.next < s->n && S.ph >= s->at[S.next]) {
            const int k = S.next++;
            const float frac = dp > 0 ? (S.ph - s->at[k]) / dp : 0;
            S.cyl[k] += .05f * bi() - .07f * S.cyl[k];                      /* each cylinder drifts a little by itself */
            push(s->head[k] * .001f * SR + 1 - clampf(frac, 0, 1) + lagN * uni(), (1 + j * bi() + .05f * ((k * 7 % 5) - 2) * s->jit * 8 + 6 * s->jit * S.cyl[k]) * (1 - .08f * s->head[k]),
                clampf(s->soft * s->head[k] + .25f * over, 0, .85f), s->bank[k], 0);
            S.ie += ag * (1 + .1f * bi()); S.me += mg * (.5f + uni());
            if (popP > 0 && uni() < popP) {                                 /* fuel that burns in the pipe: one bang, at times a few */
                const float u = uni(), a = popA * (.16f + .84f * u * u) * (.5f + .5f * S.lift), t = 20 + SR / fhz * uni();
                push(t, a, 0, s->bank[k], 1);
                if (uni() < .4f) push(t + SR * (.02f + .05f * uni()), a * (.3f + .4f * uni()), 0, s->bank[k], 1);
            }
        }
        if (S.ph >= 1) { S.ph -= 1; S.next = 0; }
        for (int k = 0; k < S.nq;) {
            if ((S.q[k].in -= 1) > 0) { k++; continue; }
            Bank *b = &S.b[S.q[k].bank];
            const float a = S.q[k].amp, f = -S.q[k].in, so = S.q[k].soft;  /* it began between two samples */
            if (S.q[k].kind) { S.p1 += a; S.p2 += a; S.p3 += a * (.5f + uni()); S.p4 += a * S.base * (.3f + uni()); S.pb = S.q[k].bank; S.pm = 1; }
            else { b->e1 += a * (1 - f * (1 - k1)); b->e2 += a * (1 - so) * (1 - f * (1 - k2)); b->e3 += a * so * (1 - f * (1 - k3)); b->d1 += a * .42f; b->nz += a; }
            S.q[k] = S.q[--S.nq];
        }
        float y[2] = { 0, 0 };
        const float white = bi();
        S.p1 = S.p1 * .972f + 1e-20f; S.p2 = S.p2 * .9f + 1e-20f; S.p3 = S.p3 * .9917f + 1e-20f;
        for (int m = 0; m < nb; m++) {
            Bank *b = &S.b[m];
            b->e1 = b->e1 * k1 + 1e-20f; b->e2 = b->e2 * k2 + 1e-20f; b->e3 = b->e3 * k3 + 1e-20f; b->d1 = b->d1 * kd + 1e-20f; b->nz = b->nz * kn + 1e-20f;
            float x = b->e1 - b->e2 - b->e3 + b->d1 * .35f + b->nz * (m ? bi() : white) * nzl;
            if (m == S.pb) x += (S.p1 - S.p2) * 1.6f + S.p3 * white * .9f;
            float at = (float)b->w - D * (1 + .06f * m); if (at < 0) at += DL;
            const int i0 = (int)at & (DL - 1); const float fr = at - (int)at;
            const float back = b->buf[i0] + fr * (b->buf[(i0 + 1) & (DL - 1)] - b->buf[i0]);
            float a2 = (float)b->w - .5f * D * (1 + .06f * m); if (a2 < 0) a2 += DL;                  /* half way: the silencer */
            const int i2 = (int)a2 & (DL - 1); const float half = b->buf[i2] + (a2 - (int)a2) * (b->buf[(i2 + 1) & (DL - 1)] - b->buf[i2]);
            b->lp += kl * (back + .9f * half - b->lp);
            const float v = x - fb * b->lp;                                 /* the open end turns the wave over */
            b->buf[b->w] = v;
            float ta = (float)(b->w & 255) - TD; if (ta < 0) ta += 256;
            const float tb = b->tbuf[(int)ta & 255];
            b->tlp += kt * (tb - b->tlp);
            const float low = svf_lp(&b->m1, v, fm, 1.1f), mid = svf_bp(&b->m2, v, fm2, .9f);
            const float t = low + bright * mid - .24f * b->tlp;
            b->tbuf[b->w & 255] = t;
            b->w = (b->w + 1) & (DL - 1);
            y[m] = t + 1e-18f;
        }
        S.ie = S.ie * ki + 1e-16f; S.me = S.me * km + 1e-16f;
        float u[2];                                                         /* middle and side */
        u[0] = (one ? y[0] : .675f * (y[0] + y[1]) + s->lean * (y[0] - y[1])) + svf_bp(&S.in1, S.ie * (1 + .25f * white), fa, .35f) * .9f + svf_bp(&S.in2, S.ie * (1 + .1f * white), fa2, .6f) * .35f
            + svf_bp(&S.mk, S.me * white, fk, .5f);
        u[0] = svf_ap(&S.ap, u[0] + 1e-15f * white, kap, .7f);   /* phase spread: same spectrum, lower peaks */ u[1] = one ? 0 : wide * (y[0] - y[1]) + 1e-15f * white;
        for (int m = 0; m < nb; m++) {
            float v = svf_lp(&S.c2[m], svf_lp(&S.c1[m], u[m], fcab, 1.1f), fcab, .9f);
            /* 30 Hz high-pass twice: nothing the speakers cannot play */
            float h = khp * (S.hp1[m] + v - S.hx1[m]) + 1e-18f; S.hx1[m] = v; S.hp1[m] = h;
            float g = khp * (S.hp2[m] + h - S.hx2[m]) + 1e-18f; S.hx2[m] = h; S.hp2[m] = g;
            u[m] = g;
        }
        if (S.pm <= 0) S.pw += kpw * (u[0] * u[0] + u[1] * u[1] - S.pw) + 1e-18f;
        S.vol += kv * (lev - S.vol) + 1e-13f; S.G += kG * (Gt - S.G) + 1e-15f;
        const float G = S.G * S.vol, side = u[1] * G;
        float mid = u[0] * G;
        if (S.p4 > 1e-5f) { S.p4 *= .9955f; S.pn += .3f * (white - S.pn); mid += svf_bp(&S.ck, S.p4 * S.pn, fck, .3f) * ckl * S.vol; }     /* the crack of a bang gets past the cabin */
        S.rbuf[S.rw] = mid;                                                 /* the cabin: one early echo a side */
        float l = mid + side + .16f * S.rbuf[(S.rw - 331) & (RL - 1)], r = mid - side + .16f * S.rbuf[(S.rw - 467) & (RL - 1)];
        S.rw = (S.rw + 1) & (RL - 1);
        const float e = fabsf_(l) > fabsf_(r) ? fabsf_(l) : fabsf_(r); S.env = e > S.env ? S.env + .02f * (e - S.env) : S.env * .99992f + 1e-12f;   /* slow limiter, then a soft top */
        if (S.env > .55f) { l *= .55f / S.env; r *= .55f / S.env; }
        out[2 * i] = l > .5f ? .5f + .4f * (1 - 1 / (1 + (l - .5f) * 2.5f)) : l < -.5f ? -.5f - .4f * (1 - 1 / (1 - (l + .5f) * 2.5f)) : l;
        out[2 * i + 1] = r > .5f ? .5f + .4f * (1 - 1 / (1 + (r - .5f) * 2.5f)) : r < -.5f ? -.5f - .4f * (1 - 1 / (1 - (r + .5f) * 2.5f)) : r;
    }
}
float es_rpm(void) { return S.rpm; }
