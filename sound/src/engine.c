// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-sound. See NOTICE.
/*
 * engine.c - a live engine sound from two numbers, engine speed and load. No samples, no libraries, no libc.
 * The app hears of it over service.c.
 *
 * Every cylinder that fires adds one pressure pulse to its exhaust bank, at its own time (firing order and header
 * length). A bank is a pipe with an open end: a delay line whose echo comes back inverted. Two banks may share a cross
 * pipe. A silencer, the intake's breath, the cabin's low-pass and a limiter follow. Work per sample does not grow with
 * the number of cylinders: pulses are only added when a cylinder fires.
 */
#include "sound.h"
#define SR 48000.0f
#define MAXC 12
#define DL 2048
typedef struct { int n; float at[MAXC]; unsigned char bank[MAXC]; float head[MAXC];  /* firing, 0..1 of two turns; bank; header, ms */
    float pipe, tail, cross, jit, sharp, breath, air, gain; } Spec;                  /* pipe, tail in metres */
#define E(n, k) (float)(k) / (n)
static const Spec SP[] = {
    /* 0 four, deep */ { 4, {0, .25f, .5f, .75f}, {0}, {0, .12f, .05f, .16f}, 2.6f, .62f, 0, .05f, .55f, .30f, 330, 1.0f },
    /* 1 straight six */ { 6, {0, E(6,1), E(6,2), .5f, E(6,4), E(6,5)}, {0}, {0, .10f, .22f, .06f, .26f, .15f}, 2.0f, .55f, 0, .035f, .8f, .35f, 380, 1.0f },
    /* 2 V8, cross plane */ { 8, {0, .125f, .25f, .375f, .5f, .625f, .75f, .875f}, {0, 1, 1, 0, 1, 0, 0, 1}, {0, .35f, .1f, .5f, .25f, .05f, .6f, .2f}, 2.3f, .7f, .38f, .06f, .7f, .28f, 300, 1.0f },
    /* 3 V8, flat plane */ { 8, {0, .125f, .25f, .375f, .5f, .625f, .75f, .875f}, {0, 1, 0, 1, 0, 1, 0, 1}, {0, .02f, .04f, .01f, .03f, .05f, .02f, .0f}, 1.35f, .42f, .22f, .03f, 1.15f, .42f, 430, 1.0f },
    /* 4 V10 */ { 10, {0, .1f, .2f, .3f, .4f, .5f, .6f, .7f, .8f, .9f}, {0, 1, 0, 1, 0, 1, 0, 1, 0, 1}, {0, .03f, .05f, .01f, .04f, .02f, .06f, .0f, .03f, .05f}, 1.25f, .40f, .30f, .03f, 1.2f, .42f, 460, 1.0f },
    /* 5 V12 */ { 12, {0, E(12,1), E(12,2), .25f, E(12,4), E(12,5), .5f, E(12,7), E(12,8), .75f, E(12,10), E(12,11)}, {0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1}, {0, .02f, .04f, .03f, .01f, .05f, .02f, .0f, .04f, .01f, .03f, .02f}, 1.5f, .45f, .25f, .025f, 1.0f, .45f, 480, 1.0f },
    /* 6 five */ { 5, {0, .2f, .4f, .6f, .8f}, {0}, {0, .42f, .12f, .62f, .25f}, 1.9f, .5f, 0, .055f, 1.05f, .34f, 400, 1.0f },
    /* 7 boxer four */ { 4, {0, .25f, .5f, .75f}, {0}, {0, .2f, 2.1f, 2.5f}, 2.2f, .6f, 0, .06f, .7f, .26f, 320, 1.0f },
};
#define NSPEC ((int)(sizeof SP / sizeof SP[0]))

static float fabsf_(float x) { return x < 0 ? -x : x; }
static float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
/* sine of a turn (0..1), about 0.1 %; e^x for x <= 0. Used for coefficients and once a block, not per sample. */
static float sin1(float t) { t -= (float)(int)t; if (t > .5f) t -= 1; float y = 8 * t - 16 * t * fabsf_(t); return .225f * (y * fabsf_(y) - y) + y; }
static float expn(float x) { if (x < -40) return 0; float y = 1 + x / 1024; for (int i = 0; i < 10; i++) y *= y; return y; }
static float decay(float s) { return expn(-1.0f / (SR * s)); }
static float lpk(float hz) { return 1 - expn(-6.2832f * hz / SR); }

typedef struct { float a, b; } Svf;                      /* state variable filter; f = sin(pi fc / SR) * 2 */
static float svf_lp(Svf *s, float x, float f, float q) { s->a += f * s->b; float h = x - s->a - q * s->b; s->b += f * h; return s->a; }
static float svf_bp(Svf *s, float x, float f, float q) { s->a += f * s->b; float h = x - s->a - q * s->b; s->b += f * h; return s->b; }
static float svf_f(float hz) { return 2 * sin1(clampf(hz, 5, 7500) / (2 * SR)); }

typedef struct { float e1, e2, d1, nz, buf[DL], lp, tbuf[256], tlp; Svf m1, m2; int w; } Bank;
static struct {
    int spec, next; float ph, rpm, rpmTo, step, load, loadTo, vol, volTo, tone, crackle, heat, wander, lift, was, fresh;
    struct { float in; float amp; int bank, kind; } q[24]; int nq;
    Bank b[2]; Svf in1, in2, c1[2], c2[2]; float ie, pw, g, hp1[2], hx1[2], hp2[2], hx2[2], env, pop[2];
    unsigned r;
} S;
static float out[2 * 1024];

static float uni(void) { S.r ^= S.r << 13; S.r ^= S.r >> 17; S.r ^= S.r << 5; return (float)(S.r >> 8) * (1.0f / 16777216.0f); }
static float bi(void) { return 2 * uni() - 1; }
static void zero(void *p, unsigned n) { volatile char *c = p; while (n--) *c++ = 0; }

float *es_buf(void) { return out; }
int es_count(void) { return NSPEC; }
void es_init(void) { zero(&S, sizeof S); S.r = 2463534242u; S.tone = .5f; S.volTo = .5f; S.fresh = 0; }
void es_engine(int i) { if (i >= 0 && i < NSPEC && i != S.spec) { S.spec = i; S.nq = 0; S.next = 0; while (S.next < SP[i].n && SP[i].at[S.next] < S.ph) S.next++; } }
/* vol 0..1; tone 0 = low and dull as from under the floor, 1 = open; crackle 0..1 on lifting off */
void es_set(float vol, float tone, float crackle) { S.volTo = clampf(vol, 0, 1); S.tone = clampf(tone, 0, 1); S.crackle = clampf(crackle, 0, 1); }
/* A new value from the car: rpm, load -1..1, and the seconds since the one before. The sound glides over that time. */
void es_feed(float rpm, float load, float dt) {
    if (!(rpm > 0) || rpm > 12000) rpm = 0;
    if (!(load >= -1 && load <= 1)) load = 0;
    dt = clampf(dt, .01f, .12f);
    if (S.rpm < 300) S.rpm = rpm;
    S.rpmTo = rpm; S.step = (rpm - S.rpm) / (dt * SR);
    S.loadTo = load; S.fresh = 1.5f;
}
static void push(float in, float amp, int bank, int kind) { if (S.nq < 24) { S.q[S.nq].in = in; S.q[S.nq].amp = amp; S.q[S.nq].bank = bank; S.q[S.nq].kind = kind; S.nq++; } }

/* n frames (at most 1024) of stereo into es_buf(). */
void es_render(int n) {
    const Spec *s = &SP[S.spec];
    if (n > 1024) n = 1024;
    /* once a block: everything slow */
    const float T = n / SR;
    S.fresh -= T;
    const int alive = S.rpmTo >= 350 && S.fresh > 0;       /* no fresh value for 1.5 s, or the engine off: silence */
    S.load += (S.loadTo - S.load) * (1 - expn(-T / (S.loadTo > S.load ? .05f : .09f)));
    const float ld = clampf(S.load, 0, 1), rn = clampf(S.rpm / 6500, .05f, 1.2f), idle = clampf(1.6f - S.rpm / 900, 0, 1);
    S.heat += (ld * rn - S.heat) * (1 - expn(-T / 2.5f));
    S.wander += .25f * T * bi() * 40 - S.wander * T * 6;
    if (S.was > .45f && ld < .06f && S.rpm > 2000) { S.lift = 1; S.was = 0; }                   /* the foot came off */
    S.was = ld > S.was ? ld : S.was - T * 1.6f; if (S.was < 0) S.was = 0;
    S.lift -= T / 1.1f; if (S.lift < 0 || ld > .15f) S.lift = 0;
    const float amp = (.13f + .87f * ld * (.55f + .45f * ld)) * (.62f + .38f * rn) * (S.load < -.02f ? .85f : 1) + .05f * idle;
    const float c = 430 + 170 * S.heat;                                                          /* sound in hot gas, m/s */
    const float D = clampf(2 * s->pipe / c * SR, 8, DL - 4), TD = clampf(2 * s->tail / c * SR, 4, 250);
    const float k1 = decay((.0021f - .0011f * rn) / (.6f + .4f * s->sharp)), k2 = decay((.00030f - .00020f * ld) / s->sharp);
    const float kd = decay(18.0f / (S.rpm > 400 ? S.rpm : 400)), kn = decay(.0016f), kp = decay(.0011f), ki = decay(.0045f - .002f * rn);
    const float kl = lpk(1500 + 1500 * ld), kt = lpk(3200);
    const float fm = svf_f(330 + 130 * s->sharp + 160 * ld), fm2 = svf_f(850 + 900 * ld * s->sharp + 600 * rn), bright = (.45f + 1.0f * ld) * s->sharp;
    const float open = S.tone * S.tone, fcab = svf_f(170 + 330 * ld * (.4f + .6f * rn) + open * (900 + 5200 * (.35f + .65f * ld)));
    const float fa = svf_f(s->air * (.8f + .5f * rn)), fa2 = svf_f(s->air * 2.7f), ag = s->breath * ld * (.35f + .65f * rn);
    /* The pipes ring at some speeds: a slow leveller takes most of that out, so every engine is as loud as the next. */
    const float want = .30f * amp, have = __builtin_sqrtf(S.pw + 1e-9f), rat = clampf(want / have, .02f, 40);
    S.g += (__builtin_sqrtf(rat) * __builtin_sqrtf(__builtin_sqrtf(rat)) * __builtin_sqrtf(__builtin_sqrtf(__builtin_sqrtf(__builtin_sqrtf(rat)))) - S.g) * (S.g ? .06f : 1);
    const float kpw = 1 - expn(-1 / (SR * .18f));
    const float khp = expn(-6.2832f * 30 / SR), lev = alive ? S.volTo * S.volTo * 4 * s->gain : 0;
    const float kv = 1 - expn(-1 / (SR * (lev > S.vol ? .35f : .08f)));

    for (int i = 0; i < n; i++) {
        S.rpm += S.step;
        if ((S.step > 0 && S.rpm > S.rpmTo) || (S.step < 0 && S.rpm < S.rpmTo)) { S.rpm = S.rpmTo; S.step = 0; }
        const float dp = S.rpm * (1 + .006f * S.wander) / (120 * SR);
        S.ph += dp;
        while (S.next < s->n && S.ph >= s->at[S.next]) {
            const int k = S.next++;
            const float frac = dp > 0 ? (S.ph - s->at[k]) / dp : 0, j = s->jit * (1.6f - ld);
            push(s->head[k] * .001f * SR + 1 - clampf(frac, 0, 1), amp * (1 + j * bi() + .05f * ((k * 7 % 5) - 2) * s->jit * 8), s->bank[k], 0);
            S.ie += ag * (1 + .1f * bi());
            if (S.lift > 0 && uni() < S.crackle * S.lift * .42f) push(s->head[k] * 48 + 60 + 300 * uni(), (.35f + .9f * uni()) * S.crackle, s->bank[k], 1);
        }
        if (S.ph >= 1) { S.ph -= 1; S.next = 0; }
        for (int k = 0; k < S.nq;) {
            if ((S.q[k].in -= 1) > 0) { k++; continue; }
            Bank *b = &S.b[S.q[k].bank];
            const float a = S.q[k].amp, f = -S.q[k].in;                    /* it began between two samples */
            if (S.q[k].kind) S.pop[S.q[k].bank] += a;
            else { b->e1 += a * (1 - f * (1 - k1)); b->e2 += a * (1 - f * (1 - k2)); b->d1 += a * .42f; b->nz += a; }
            S.q[k] = S.q[--S.nq];
        }
        float y[2];
        const float white = bi();
        for (int m = 0; m < 2; m++) {
            Bank *b = &S.b[m];
            b->e1 *= k1; b->e2 *= k2; b->d1 *= kd; b->nz *= kn; S.pop[m] *= kp;
            const float x = b->e1 - b->e2 + b->d1 * .35f + b->nz * white * .10f * s->sharp + S.pop[m] * (white * .9f + .5f);
            float at = (float)b->w - D; if (at < 0) at += DL;
            int i0 = (int)at; const float fr = at - i0;
            const float back = b->buf[i0] + fr * (b->buf[(i0 + 1) & (DL - 1)] - b->buf[i0]);
            b->lp += kl * (back - b->lp);
            const float v = x - .46f * b->lp;                               /* the open end turns the wave over */
            b->buf[b->w] = v;
            float ta = (float)(b->w & 255) - TD; if (ta < 0) ta += 256;
            const float tb = b->tbuf[(int)ta & 255];
            b->tlp += kt * (tb - b->tlp);
            const float low = svf_lp(&b->m1, v, fm, 1.1f), mid = svf_bp(&b->m2, v, fm2, .9f);
            const float t = low + bright * mid - .34f * b->tlp;
            b->tbuf[b->w & 255] = t;
            b->w = (b->w + 1) & (DL - 1);
            y[m] = t + 1e-18f;
        }
        const float mid = .5f * (y[0] + y[1]), one = s->cross >= 0 && s->bank[1] == 0 && s->bank[2] == 0;
        S.ie *= ki;
        const float air = svf_bp(&S.in1, S.ie * (1 + .25f * white), fa, .35f) * .9f + svf_bp(&S.in2, S.ie, fa2, .6f) * .35f;
        S.vol += kv * (lev - S.vol);
        const float wide = one ? 0 : .35f * (1 - s->cross) * S.tone;
        for (int m = 0; m < 2; m++) {
            float v = (one ? y[0] : mid * 1.35f + wide * (y[m] - mid)) + air;
            v = svf_lp(&S.c2[m], svf_lp(&S.c1[m], v, fcab, 1.1f), fcab, .9f);
            /* 30 Hz high-pass twice: nothing the speakers cannot play */
            float h = khp * (S.hp1[m] + v - S.hx1[m]); S.hx1[m] = v; S.hp1[m] = h;
            float g = khp * (S.hp2[m] + h - S.hx2[m]); S.hx2[m] = h; S.hp2[m] = g;
            S.pw += kpw * (g * g - S.pw);
            v = g * S.vol * S.g;
            const float e = fabsf_(v); S.env = e > S.env ? S.env + .02f * (e - S.env) : S.env * .99992f;   /* slow limiter, then a soft top */
            if (S.env > .55f) v *= .55f / S.env;
            v = v > .5f ? .5f + .4f * (1 - 1 / (1 + (v - .5f) * 2.5f)) : v < -.5f ? -.5f - .4f * (1 - 1 / (1 - (v + .5f) * 2.5f)) : v;
            out[2 * i + m] = v;
        }
    }
}
float es_rpm(void) { return S.rpm; }
