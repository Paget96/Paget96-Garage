/* SPDX-License-Identifier: GPL-3.0-only */
/* Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-renderd. See NOTICE. */
/* The controller gate's file (ctlgate.h): the words for the parts held, an empty file for all three, the words a
 * previous run left emptied with the file's age kept, and the gate library's marker (mgu-store PR 307). */
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>
#include <stddef.h>
#include <unistd.h>

#include "../src/ctlgate.h"
#include "../src/proto.h"

static int checks, fails;
#define CHECK(c, ...) do { checks++; if (!(c)) { fails++; printf("FAIL "); printf(__VA_ARGS__); printf("\n"); } } while (0)

static const char *slurp(const char *path)
{
    static char buf[128];
    FILE *f = fopen(path, "r");
    if (!f) return NULL;
    size_t n = fread(buf, 1, sizeof buf - 1, f);
    fclose(f);
    buf[n] = 0;
    return buf;
}

int main(void)
{
    char dir[] = "/tmp/p96-ctlgate-XXXXXX";
    if (!mkdtemp(dir)) return 1;
    char path[256], tmp[300];
    snprintf(path, sizeof path, "%s/inputgate", dir);
    snprintf(tmp, sizeof tmp, "%s.p96", path);

    CHECK(ctlgate_write(path, HOLD_ALL) == 0 && slurp(path) && !slurp(path)[0], "all three: an empty file");
    CHECK(ctlgate_write(path, 0) == 0 && !slurp(path)[0], "none named: all three, empty");
    CHECK(ctlgate_write(path, HOLD_KNOB | HOLD_PRESS) == 0 && !strcmp(slurp(path), "knob press \n"), "knob and press as words");
    CHECK(ctlgate_write(path, HOLD_TILT) == 0 && !strcmp(slurp(path), "tilt \n"), "tilt alone");
    CHECK(access(tmp, F_OK) != 0, "no temporary file left beside it");
    CHECK(ctlgate_write(path, HOLD_ALL | 8) == 0 && !slurp(path)[0], "bits past the three parts are ignored");

    /* a previous run's words: emptied, the age kept */
    ctlgate_write(path, HOLD_KNOB);
    struct stat a, b;
    struct timespec old[2] = { { 1000, 0 }, { 1000, 0 } };
    utimensat(AT_FDCWD, path, old, 0);
    stat(path, &a);
    CHECK(ctlgate_clear(path) == 1, "words left: cleared");
    stat(path, &b);
    CHECK(b.st_size == 0 && b.st_mtime == a.st_mtime, "emptied, age kept (%ld %ld)", (long)a.st_mtime, (long)b.st_mtime);
    CHECK(ctlgate_clear(path) == 0, "an empty file: nothing to clear");
    unlink(path);
    CHECK(ctlgate_clear(path) == 0 && access(path, F_OK) != 0, "no file: none made");

    /* the gate library's marker */
    static const char gate[] = "\x7f" "ELF....const char mgu_inputgate_hold[] mgu-inputgate-hold: knob press tilt\0..";
    CHECK(ctlgate_has_marker(gate, sizeof gate), "the marker found in the library's bytes");
    CHECK(!ctlgate_has_marker("\x7f" "ELF mgu-inputgate 1.1", 22), "an older gate has none");

    /* who has an abstract socket: this process, by /proc; nobody once it is closed; another name is not it */
    char who[96] = "", me[32];
    int fd = socket(AF_UNIX, SOCK_DGRAM, 0);
    struct sockaddr_un a1 = { .sun_family = AF_UNIX };
    memcpy(a1.sun_path, "\0p96-test-ccu", 13);
    snprintf(me, sizeof me, "(pid %d)", (int)getpid());
    CHECK(!ctlgate_holder("/proc", "p96-test-ccu", who, sizeof who), "nobody has it yet");
    CHECK(bind(fd, (struct sockaddr *)&a1, (socklen_t)(offsetof(struct sockaddr_un, sun_path) + 13)) == 0, "bind");
    CHECK(ctlgate_holder("/proc", "p96-test-ccu", who, sizeof who) && strstr(who, "test_ctlgate") && strstr(who, me), "this process has it: %s", who);
    CHECK(!ctlgate_holder("/proc", "p96-test-cc", who, sizeof who), "a name it begins with is not it");
    close(fd);
    CHECK(!ctlgate_holder("/proc", "p96-test-ccu", who, sizeof who), "closed: nobody");

    rmdir(dir);
    printf("test_ctlgate: %d checks, %s\n", checks, fails ? "FAILED" : "all passed");
    return fails != 0;
}
