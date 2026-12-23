// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-sound. See NOTICE.
#ifndef P96_SOUND_H
#define P96_SOUND_H
#include <stdint.h>
#define P96_VERSION "0.1.1"
#define SOCKET "/run/p96-sound/engine.sock"

/* The app to the service, 32 bytes, all of it each time (little endian; apps/p96_activesound/synth.js writes the same). */
#define ASK_MAGIC 0x31533950u           /* "P9S1" */
struct ask {
    uint32_t magic;
    float rpm, load, dt;                /* the engine's speed; -1..1; seconds since the value before (used with "fresh") */
    uint8_t on, fresh, engine, volume;  /* sound wanted; a new value from the car; which engine; 0..100 */
    uint8_t tone, crackle, spare[10];   /* 0..100 */
};
/* The service to the app, 20 bytes, ten times a second. */
#define SAY_MAGIC 0x32533950u           /* "P9S2" */
enum { ST_CLOSED, ST_OPENING, ST_RUNNING, ST_NO_INPUT, ST_NOT_TAKEN };
struct say { uint32_t magic; uint8_t state, engines, realtime, level; uint32_t dry; float rpm; uint32_t slowest_us; };

/* engine.c */
float *es_buf(void);
int es_count(void);
void es_init(void);
void es_engine(int i);
void es_set(float vol, float tone, float crackle);
void es_feed(float rpm, float load, float dt);
void es_render(int n);
float es_rpm(void);
#endif
