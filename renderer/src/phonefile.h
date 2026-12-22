/* SPDX-License-Identifier: GPL-3.0-only */
/* Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-renderd. See NOTICE. */
#ifndef P96_PHONEFILE_H
#define P96_PHONEFILE_H
#include <stddef.h>
#include <stdint.h>
/*
 * One file to the phone (proto.h, P9_PHONE_FILE): an app hands over a text file, a program of its own (this binary again,
 * --phone-file) serves it over HTTP on the car's own Wi-Fi to whoever has the address the app shows as a QR code, and
 * everything is gone after the download, after PHONE_LIFE_S, when the app goes or when the renderer stops or dies.
 * Nothing listens and no firewall line exists while no file is offered. The draw loop only starts it and reads its
 * short answers.
 */
enum { PHONE_LIFE_S = 600, PHONE_MAX = 4 << 20, PHONE_HEAD_MAX = 2048 };
/* what the app is told (P9_PHONE_STATE) */
enum { PHONE_UP = 1, PHONE_OPENED = 2, PHONE_SENT = 3, PHONE_OVER = 4, PHONE_REFUSED = 5, PHONE_NO_WIFI = 6, PHONE_FIREWALL = 7, PHONE_FAILED = 8 };

/* p: the message's payload (u32 head bytes, u32 file bytes, head, file). 0 started (one offered before ends), -1 not. */
int phone_start(const char *ifaces, int port, const uint8_t *p, uint32_t len);
void phone_stop(void);               /* takes it away; its program cleans up beside us */
int phone_fd(void);                  /* its answers (poll it), -1 when none is offered */
/* the next answer: its state (PHONE_*) and text (the address with PHONE_UP); 0 none, -1 it ended (phone_fd is -1 then) */
int phone_read(char *text, size_t n);
void phone_tick(void);               /* every loop turn: ended programs are collected */
void phone_clean(int port);          /* at start: firewall lines a killed one left */

/* the program itself: IFACES PORT SECONDS, the message on fd 3, answers to fd 4, fd 5 closes when the renderer is gone */
int phone_main(int argc, char **argv);

/* parts, tested on their own (test/test_phonefile.c) */
size_t phone_mask(char *s, size_t n);          /* every VIN in it as <VIN>, in place; the new length */
void phone_name(char *out, size_t n, const char *in);   /* a safe file name */
enum { REQ_MORE, REQ_BAD, REQ_OTHER, REQ_PAGE, REQ_FILE };
/* a request's first line against the token; *head: HEAD. REQ_OTHER: something else asked by a browser on its own */
int phone_request(const char *buf, size_t n, const char *token, int *head);
#endif
