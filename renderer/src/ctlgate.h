/* SPDX-License-Identifier: GPL-3.0-only */
/* Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-renderd. See NOTICE.
 * The idea and the file format are mgu-store PR 307's (mgu-render, GPL-3.0-or-later, Copyright (C) 2026 Robert
 * Nisipeanu and IterioDev; holding parts contributed by JuMalIO), written again for this renderer. */
/*
 * The controller gate's file (inputgate/mgu-inputgate.cpp reads it): fresh while an app holds the controller. Its
 * words name the parts held (HOLD_* in proto.h: "knob press"); empty holds all three, which is all any renderer
 * wrote before, and all a gate without the marker "mgu-inputgate-hold:" reads.
 */
#ifndef P96_CTLGATE_H
#define P96_CTLGATE_H
#include <stddef.h>
#include <stdint.h>

/* the file naming hold (all three: empty), fresh: 0, or -1 when the file cannot be written */
int ctlgate_write(const char *path, uint32_t hold);
/* words left in the file emptied, its age kept: 1 when there were some */
int ctlgate_clear(const char *path);
/* the gate library's bytes carry the marker of a gate that reads the words */
int ctlgate_has_marker(const char *buf, size_t n);
/* who has the abstract socket @name bound: "NAME (pid N)" into who and 1, or 0 when none is found. proc: "/proc" */
int ctlgate_holder(const char *proc, const char *name, char *who, size_t n);

#endif
