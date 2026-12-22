/* SPDX-License-Identifier: GPL-3.0-only */
/* Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-renderd. See NOTICE.
 * The idea and the file format are mgu-store PR 307's (mgu-render, GPL-3.0-or-later, Copyright (C) 2026 Robert
 * Nisipeanu and IterioDev; holding parts contributed by JuMalIO), written again for this renderer. */
#define _GNU_SOURCE
#include "ctlgate.h"

#include <dirent.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

#include "proto.h"

/* A new file renamed over the old one, so the gate (which reads the words every 50 ms) never sees half of them;
 * written in place where the folder takes no new file. */
int ctlgate_write(const char *path, uint32_t hold)
{
    char words[32] = "", tmp[512];
    hold &= HOLD_ALL;
    if (hold && hold != HOLD_ALL)
        snprintf(words, sizeof words, "%s%s%s\n", hold & HOLD_KNOB ? "knob " : "", hold & HOLD_PRESS ? "press " : "",
                 hold & HOLD_TILT ? "tilt " : "");
    size_t n = strlen(words);
    if (snprintf(tmp, sizeof tmp, "%s.p96", path) >= (int)sizeof tmp) tmp[0] = 0;
    for (int in_place = !tmp[0]; in_place < 2; in_place++) {
        const char *to = in_place ? path : tmp;
        int fd = open(to, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0644);
        if (fd < 0) continue;
        int ok = write(fd, words, n) == (ssize_t)n;
        if (ok) futimens(fd, NULL);
        close(fd);
        if (in_place) return ok ? 0 : -1;
        if (ok && rename(tmp, path) == 0) return 0;
        unlink(tmp);
    }
    return -1;
}

/* Only the words go: the file's age is kept, so a gate that was holding for nobody does not start holding now. */
int ctlgate_clear(const char *path)
{
    int fd = open(path, O_WRONLY | O_CLOEXEC | O_NOFOLLOW);
    if (fd < 0) return 0;
    struct stat st;
    int cleared = fstat(fd, &st) == 0 && st.st_size > 0 && ftruncate(fd, 0) == 0;
    if (cleared) {
        struct timespec ts[2] = { st.st_atim, st.st_mtim };
        futimens(fd, ts);
    }
    close(fd);
    return cleared;
}

int ctlgate_has_marker(const char *buf, size_t n)
{
    static const char marker[] = "mgu-inputgate-hold:";
    return memmem(buf, n, marker, sizeof marker - 1) != NULL;
}

/* the socket's inode from net/unix ("Num RefCount Protocol Flags Type St Inode Path"), then the process with a
 * descriptor of it */
int ctlgate_holder(const char *proc, const char *name, char *who, size_t n)
{
    char path[512], line[512], want[64] = "";
    snprintf(path, sizeof path, "%s/net/unix", proc);
    FILE *f = fopen(path, "r");
    while (f && !want[0] && fgets(line, sizeof line, f)) {
        unsigned long inode;
        char sock[256];
        if (sscanf(line, "%*s %*s %*s %*s %*s %*s %lu %255s", &inode, sock) == 2 && sock[0] == '@' && !strcmp(sock + 1, name))
            snprintf(want, sizeof want, "socket:[%lu]", inode);
    }
    if (f) fclose(f);
    DIR *d = want[0] ? opendir(proc) : NULL;
    struct dirent *e;
    int found = 0;
    while (d && !found && (e = readdir(d))) {
        char *end;
        long pid = strtol(e->d_name, &end, 10);
        if (*end || pid <= 0) continue;
        snprintf(path, sizeof path, "%s/%ld/fd", proc, pid);
        DIR *fds = opendir(path);
        struct dirent *l;
        while (fds && !found && (l = readdir(fds))) {
            char at[64];
            ssize_t k = readlinkat(dirfd(fds), l->d_name, at, sizeof at - 1);
            if (k <= 0) continue;
            at[k] = 0;
            found = !strcmp(at, want);
        }
        if (fds) closedir(fds);
        if (!found) continue;
        char comm[64] = "";
        snprintf(path, sizeof path, "%s/%ld/comm", proc, pid);
        if ((f = fopen(path, "r"))) { if (fgets(comm, sizeof comm, f)) comm[strcspn(comm, "\n")] = 0; fclose(f); }
        snprintf(who, n, "%s (pid %ld)", comm[0] ? comm : "a program", pid);
    }
    if (d) closedir(d);
    return found;
}
