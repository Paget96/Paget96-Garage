/* SPDX-License-Identifier: GPL-3.0-only */
/* Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-renderd. See NOTICE. */
/*
 * One file to the phone (phonefile.h). Three processes, so that nothing a phone sends reaches the renderer:
 *   the renderer   starts the keeper, reads its answers, closes a pipe to end it;
 *   the keeper     root: finds the car's Wi-Fi address, opens the port and the one firewall line for it, and takes both
 *                  away again whatever happens (the download, the time, the app, the renderer's end, a SIGTERM);
 *   the server     nobody, no new privileges, only the open socket and the file in memory: answers HTTP.
 *
 * The address holds 128 random bits; ten wrong ones and it is over. It is bound to the Wi-Fi address alone. The first
 * GET is a page with one button, so a phone that looks at a link before opening it does not use the download up. After a
 * whole download the same phone may ask again for AGAIN_MS (Android's and iOS's download programs ask a second time),
 * nobody else, then it is gone. A VIN is masked here too, whatever the app sent.
 */
#define _GNU_SOURCE
#include "phonefile.h"

#include <arpa/inet.h>
#include <ctype.h>
#include <errno.h>
#include <fcntl.h>
#include <fnmatch.h>
#include <grp.h>
#include <ifaddrs.h>
#include <linux/sockios.h>
#include <net/if.h>
#include <poll.h>
#include <signal.h>
#include <spawn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/prctl.h>
#include <sys/socket.h>
#include <sys/syscall.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

enum { PORTS = 4, CONNS = 8, WRONG_MAX = 10, REQ_MAX = 4096, CONN_MS = 30000, AGAIN_MS = 30000, NFT_MS = 8000, FW_MS = 5000 };

static int64_t ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return (int64_t)t.tv_sec * 1000 + t.tv_nsec / 1000000; }

/* ---------------- the renderer's side ---------------- */
static int ans = -1, life = -1;                 /* the keeper's answers; our end of the pipe whose closing ends it */
static char abuf[512];
static size_t alen;
static pid_t kids[8];                           /* started, not yet collected */

static void kid(pid_t p) { for (size_t i = 0; i < sizeof kids / sizeof *kids; i++) if (!kids[i]) { kids[i] = p; return; } }
static int kid_room(void) { for (size_t i = 0; i < sizeof kids / sizeof *kids; i++) if (!kids[i]) return 1; return 0; }
void phone_tick(void)
{
    for (size_t i = 0; i < sizeof kids / sizeof *kids; i++) if (kids[i] && waitpid(kids[i], NULL, WNOHANG) != 0) kids[i] = 0;
}

void phone_stop(void)
{
    if (ans >= 0) close(ans);
    if (life >= 0) close(life);
    ans = life = -1; alen = 0;
}
int phone_fd(void) { return ans; }

/* the default for the signals we ignore, and its own group */
static int spawn(pid_t *pid, const char *path, char *const argv[], posix_spawn_file_actions_t *fa)
{
    posix_spawnattr_t at;
    sigset_t dfl, none;
    posix_spawnattr_init(&at);
    sigemptyset(&dfl); sigaddset(&dfl, SIGPIPE); sigaddset(&dfl, SIGTERM); sigaddset(&dfl, SIGINT);
    sigemptyset(&none);
    posix_spawnattr_setsigdefault(&at, &dfl);
    posix_spawnattr_setsigmask(&at, &none);
    posix_spawnattr_setpgroup(&at, 0);
    posix_spawnattr_setflags(&at, POSIX_SPAWN_SETSIGDEF | POSIX_SPAWN_SETSIGMASK | POSIX_SPAWN_SETPGROUP);
    int r = posix_spawn(pid, path, fa, &at, argv, environ);
    posix_spawnattr_destroy(&at);
    return r ? -1 : 0;
}

int phone_start(const char *ifaces, int port, const uint8_t *p, uint32_t len)
{
    uint32_t w[2];
    phone_stop();
    phone_tick();
    if (len < 8 || !ifaces || !*ifaces || !kid_room()) return -1;
    memcpy(w, p, 8);
    if (w[0] > PHONE_HEAD_MAX || !w[1] || w[1] > PHONE_MAX || 8 + (uint64_t)w[0] + w[1] > len) return -1;
    int a[2] = { -1, -1 }, l[2] = { -1, -1 }, ok = 0;
    int m = (int)syscall(SYS_memfd_create, "p96-phone-file", 1u /* MFD_CLOEXEC */);
    if (m < 0) return -1;
    size_t all = 8 + (size_t)w[0] + w[1], off = 0;
    while (off < all) { ssize_t r = write(m, p + off, all - off); if (r <= 0) { if (r < 0 && errno == EINTR) continue; break; } off += (size_t)r; }
    if (off == all && lseek(m, 0, SEEK_SET) == 0 && !pipe2(a, O_CLOEXEC) && !pipe2(l, O_CLOEXEC)) {
        char sport[12], slife[12];
        snprintf(sport, sizeof sport, "%d", port); snprintf(slife, sizeof slife, "%d", PHONE_LIFE_S);
        char *argv[] = { "p96-renderd", "--phone-file", (char *)ifaces, sport, slife, NULL };
        /* through high numbers first: one of ours may be 3, 4 or 5 itself */
        posix_spawn_file_actions_t fa;
        posix_spawn_file_actions_init(&fa);
        const int from[3] = { m, a[1], l[0] };
        for (int i = 0; i < 3; i++) posix_spawn_file_actions_adddup2(&fa, from[i], 200 + i);
        for (int i = 0; i < 3; i++) posix_spawn_file_actions_adddup2(&fa, 200 + i, 3 + i);
        pid_t pid;
        if (spawn(&pid, "/proc/self/exe", argv, &fa) == 0) {
            ok = 1; kid(pid);
            ans = a[0]; life = l[1]; a[0] = l[1] = -1;
            fcntl(ans, F_SETFL, O_NONBLOCK);
        }
        posix_spawn_file_actions_destroy(&fa);
    }
    close(m);
    for (int i = 0; i < 2; i++) { if (a[i] >= 0) close(a[i]); if (l[i] >= 0) close(l[i]); }
    return ok ? 0 : -1;
}

/* an answer is one line, "<state> <text>" */
int phone_read(char *text, size_t n)
{
    if (ans < 0) return 0;
    int over = 0;
    if (alen < sizeof abuf - 1) {
        ssize_t r = read(ans, abuf + alen, sizeof abuf - 1 - alen);
        if (r > 0) alen += (size_t)r;
        else if (r == 0 || (errno != EAGAIN && errno != EINTR)) over = 1;
    }
    char *nl = memchr(abuf, '\n', alen);
    if (!nl) {
        if (over || alen == sizeof abuf - 1) { phone_stop(); return -1; }
        return 0;
    }
    *nl = 0;
    int st = atoi(abuf);
    char *sp = strchr(abuf, ' ');
    snprintf(text, n, "%s", sp ? sp + 1 : "");
    size_t used = (size_t)(nl + 1 - abuf);
    memmove(abuf, abuf + used, alen - used); alen -= used;
    return st > 0 ? st : -1;
}

/* takes out our line for this port, or for all four (n4): by the port, whose numbers nothing else here uses */
static void rule_out_cmd(char *cmd, size_t n, int port, int n4)
{
    snprintf(cmd, n, "nft -a list chain ip filter input 2>/dev/null | "
             "sed -n 's/.*tcp dport \\(%d\\|%d\\|%d\\|%d\\) accept.*# handle \\([0-9][0-9]*\\).*/\\2/p' | "
             "while read h; do nft delete rule ip filter input handle $h; done", port, port + n4, port + 2 * n4, port + 3 * n4);
}
void phone_clean(int port)
{
    char cmd[512];
    if (!kid_room()) return;
    rule_out_cmd(cmd, sizeof cmd, port, 1);
    char *argv[] = { "sh", "-c", cmd, NULL };
    pid_t p;
    if (spawn(&p, "/bin/sh", argv, NULL) == 0) kid(p);
}

/* ---------------- parts ---------------- */
static int word(int c) { return isalnum(c) || c == '_'; }
size_t phone_mask(char *s, size_t n)
{
    size_t o = 0;
    for (size_t i = 0; i < n;) {
        if (!word((unsigned char)s[i])) { s[o++] = s[i++]; continue; }
        size_t e = i;
        int vin = 1, digits = 0;
        for (; e < n && word((unsigned char)s[e]); e++) {
            int c = toupper((unsigned char)s[e]);
            if (c == 'I' || c == 'O' || c == 'Q' || c == '_') vin = 0;
            digits += isdigit(c) != 0;
        }
        if (vin && digits && e - i == 17) { memcpy(s + o, "<VIN>", 5); o += 5; }
        else { memmove(s + o, s + i, e - i); o += e - i; }
        i = e;
    }
    return o;
}

void phone_name(char *out, size_t n, const char *in)
{
    size_t k = 0;
    for (; *in && k + 1 < n && k < 64; in++)
        if (isalnum((unsigned char)*in) || *in == '_' || *in == '-' || (*in == '.' && k)) out[k++] = *in;
    out[k] = 0;
    if (!k) snprintf(out, n, "log.txt");
}

/* the same time whatever differs */
static int same(const char *a, const char *b, size_t n)
{
    unsigned char d = 0;
    for (size_t i = 0; i < n; i++) d |= (unsigned char)(a[i] ^ b[i]);
    return !d;
}

int phone_request(const char *buf, size_t n, const char *token, int *head)
{
    if (!memmem(buf, n, "\r\n\r\n", 4)) return n >= REQ_MAX ? REQ_BAD : REQ_MORE;
    *head = !strncmp(buf, "HEAD ", 5);
    if (!*head && strncmp(buf, "GET ", 4)) return REQ_BAD;
    const char *p = buf + (*head ? 5 : 4), *e = p;
    while (e < buf + n && *e != ' ' && *e != '\r' && *e != '?') e++;
    size_t len = (size_t)(e - p), t = strlen(token);
    if (len >= t + 1 && p[0] == '/' && same(p + 1, token, t)) {
        if (len == t + 1 || (len == t + 2 && p[t + 1] == '/')) return REQ_PAGE;
        if (len == t + 6 && !memcmp(p + t + 1, "/file", 5)) return REQ_FILE;
        return REQ_OTHER;
    }
    if ((len == 12 && !memcmp(p, "/favicon.ico", 12)) || (len >= 17 && !memcmp(p, "/apple-touch-icon", 17))) return REQ_OTHER;
    return REQ_BAD;
}

/* ---------------- the server (nobody) ---------------- */
struct conn { int fd, body_done, file; char req[REQ_MAX + 1]; size_t nreq; char *out; size_t nout, at; int64_t t0; uint32_t peer; };

static void put_html(FILE *f, const char *s)
{
    for (; *s; s++) switch (*s) {
        case '<': fputs("&lt;", f); break;
        case '>': fputs("&gt;", f); break;
        case '&': fputs("&amp;", f); break;
        case '"': fputs("&quot;", f); break;
        default: fputc(*s, f);
    }
}

/* the words of the page: the app's, in its language */
struct words { const char *name, *title, *button, *note; };

static char *answer(int kind, int head, const struct words *w, const char *token, const char *file, size_t nfile, size_t *n)
{
    char *body = NULL, *out = NULL;
    size_t nb = 0;
    const char *type = "text/plain; charset=utf-8", *status = "200 OK";
    FILE *f = open_memstream(&body, &nb);
    if (!f) return NULL;
    if (kind == REQ_PAGE) {
        type = "text/html; charset=utf-8";
        fputs("<!doctype html><meta charset=utf-8><meta name=viewport content=\"width=device-width,initial-scale=1\"><title>", f);
        put_html(f, w->title);
        fputs("</title><style>body{margin:0;padding:32px 24px;background:#0b0d11;color:#eef1f5;font:17px/1.5 system-ui,sans-serif}"
              "h1{font-size:24px;font-weight:600;margin:0 0 8px}p{color:#a3abb8;margin:0 0 28px}"
              "a{display:block;text-align:center;padding:18px;border-radius:14px;background:#2f7de1;color:#fff;font-weight:600;"
              "text-decoration:none;overflow-wrap:anywhere}</style><h1>", f);
        put_html(f, w->title);
        fputs("</h1><p>", f); put_html(f, w->note);
        fprintf(f, "</p><a href=\"/%s/file\" download=\"%s\">", token, w->name);
        put_html(f, w->button); fputs("</a>", f);
    } else if (kind != REQ_FILE) { status = "404 Not Found"; fputs("Not here\n", f); }
    fclose(f);
    size_t len = kind == REQ_FILE ? nfile : nb;
    if ((f = open_memstream(&out, n))) {
        fprintf(f, "HTTP/1.1 %s\r\nContent-Type: %s\r\nContent-Length: %zu\r\nConnection: close\r\nCache-Control: no-store\r\n"
                "X-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\n"
                "Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'\r\n", status, type, len);
        if (kind == REQ_FILE) fprintf(f, "Content-Disposition: attachment; filename=\"%s\"\r\n", w->name);
        fputs("\r\n", f);
        if (!head) fwrite(kind == REQ_FILE ? file : body, 1, len, f);
        fclose(f);
    }
    free(body);
    return out;
}

static void conn_end(struct conn *c) { close(c->fd); free(c->out); memset(c, 0, sizeof *c); c->fd = -1; }

/* say: a pipe to the keeper, one letter each: o the page was opened, s the file was taken whole, w too many wrong */
static void server(int lfd, int say, const struct words *w, const char *token, const char *file, size_t nfile)
{
    static struct conn cs[CONNS];
    int wrong = 0, opened = 0;
    int64_t sent = 0;
    uint32_t phone = 0;
    for (int i = 0; i < CONNS; i++) cs[i].fd = -1;
    for (;;) {
        int64_t t = ms();
        struct pollfd pf[CONNS + 2];
        if (sent && t - sent > AGAIN_MS) _exit(0);
        int room = -1, wait = 1000;
        for (int i = 0; i < CONNS; i++) {
            struct conn *c = &cs[i];
            if (c->fd >= 0 && t - c->t0 > CONN_MS && !c->out) conn_end(c);
            if (c->fd >= 0 && c->out && t - c->t0 > 4 * CONN_MS) conn_end(c);
            if (c->fd < 0) room = i;
            else if (c->body_done) wait = 20;
            pf[i].fd = c->fd; pf[i].events = !c->out ? POLLIN : c->body_done ? 0 : POLLOUT; pf[i].revents = 0;
        }
        pf[CONNS].fd = room >= 0 ? lfd : -1; pf[CONNS].events = POLLIN; pf[CONNS].revents = 0;
        pf[CONNS + 1].fd = say; pf[CONNS + 1].events = 0; pf[CONNS + 1].revents = 0;      /* the keeper is gone: so are we */
        if (poll(pf, CONNS + 2, wait) < 0 && errno != EINTR) _exit(1);
        if (pf[CONNS + 1].revents) _exit(0);
        if (pf[CONNS].revents & POLLIN) {
            struct sockaddr_in a; socklen_t al = sizeof a;
            int fd = accept4(lfd, (struct sockaddr *)&a, &al, SOCK_CLOEXEC | SOCK_NONBLOCK);
            if (fd >= 0 && sent && a.sin_addr.s_addr != phone) close(fd);
            else if (fd >= 0) { cs[room].fd = fd; cs[room].t0 = ms(); cs[room].peer = a.sin_addr.s_addr; }
        }
        for (int i = 0; i < CONNS; i++) {
            struct conn *c = &cs[i];
            if (c->fd < 0) continue;
            if (c->body_done) {                              /* the phone has every byte once none waits for its answer */
                int left = 1;
                if (ioctl(c->fd, SIOCOUTQ, &left) < 0 || (pf[i].revents & (POLLERR | POLLNVAL))) { conn_end(c); continue; }
                if (left) continue;
                if (c->file) {
                    if (!sent && write(say, "s", 1) < 0) _exit(0);
                    sent = ms(); phone = c->peer;
                }
                conn_end(c);
                continue;
            }
            if (!pf[i].revents) continue;
            if (!c->out) {
                ssize_t r = recv(c->fd, c->req + c->nreq, REQ_MAX - c->nreq, 0);
                if (r <= 0) { if (r == 0 || (errno != EAGAIN && errno != EINTR)) conn_end(c); continue; }
                c->nreq += (size_t)r; c->req[c->nreq] = 0;
                int head = 0, k = phone_request(c->req, c->nreq, token, &head);
                if (k == REQ_MORE) continue;
                if (k == REQ_BAD && ++wrong >= WRONG_MAX) { if (write(say, "w", 1) < 0) { /* the keeper sees us go */ } _exit(0); }
                if (k == REQ_PAGE && !head && !opened) { opened = 1; if (write(say, "o", 1) < 0) _exit(0); }
                c->file = k == REQ_FILE && !head;
                if (!(c->out = answer(k, head, w, token, file, nfile, &c->nout))) { conn_end(c); continue; }
            }
            ssize_t r = send(c->fd, c->out + c->at, c->nout - c->at, MSG_NOSIGNAL);
            if (r < 0) { if (errno != EAGAIN && errno != EINTR) conn_end(c); continue; }
            c->at += (size_t)r;
            if (c->at == c->nout) { shutdown(c->fd, SHUT_WR); c->body_done = 1; }
        }
    }
}

/* ---------------- the keeper (root) ---------------- */
static volatile sig_atomic_t term;
static void on_term(int s) { (void)s; term = 1; }

static int say_state(int st, const char *text)
{
    char b[256];
    int n = snprintf(b, sizeof b, "%d %s\n", st, text);
    return write(4, b, (size_t)n) == n ? 0 : -1;
}

/* a shell line, at most NFT_MS: its exit code, -1 when it did not end */
static int run(const char *cmd)
{
    char *argv[] = { "sh", "-c", (char *)cmd, NULL };
    pid_t p;
    int st;
    if (spawn(&p, "/bin/sh", argv, NULL) < 0) return -1;
    for (int64_t t = ms(); ms() - t < NFT_MS;) {
        pid_t r = waitpid(p, &st, WNOHANG);
        if (r == p) return WIFEXITED(st) ? WEXITSTATUS(st) : -1;
        if (r < 0 && errno != EINTR) return -1;
        usleep(10000);
    }
    kill(-p, SIGKILL);
    waitpid(p, &st, 0);
    return -1;
}

/* the interface the car reaches the internet through: not its own Wi-Fi */
static int is_uplink(const char *name)
{
    char line[256], ifn[64];
    unsigned dst, mask;
    int up = 0;
    FILE *f = fopen("/proc/net/route", "re");
    if (!f) return 0;
    while (!up && fgets(line, sizeof line, f))
        if (sscanf(line, "%63s %x %*x %*x %*d %*d %*d %x", ifn, &dst, &mask) == 3 && !dst && !mask && !strcmp(ifn, name)) up = 1;
    fclose(f);
    return up;
}
static int is_private(uint32_t a)
{
    return a >> 24 == 10 || a >> 20 == 0xac1 || a >> 16 == 0xc0a8;
}
/* the first pattern of the list an interface with a private address matches; 0 found */
static int find_wifi(const char *ifaces, char name[IFNAMSIZ], struct in_addr *addr)
{
    struct ifaddrs *all, *i;
    char list[256], *save = NULL;
    int found = -1;
    if (getifaddrs(&all)) return -1;
    snprintf(list, sizeof list, "%s", ifaces);
    for (char *p = strtok_r(list, ", \t", &save); p && found; p = strtok_r(NULL, ", \t", &save))
        for (i = all; i && found; i = i->ifa_next) {
            if (!i->ifa_addr || i->ifa_addr->sa_family != AF_INET || !(i->ifa_flags & IFF_UP) || !(i->ifa_flags & IFF_RUNNING)) continue;
            struct in_addr a = ((struct sockaddr_in *)(void *)i->ifa_addr)->sin_addr;
            if (fnmatch(p, i->ifa_name, 0) || strlen(i->ifa_name) >= IFNAMSIZ) continue;
            if (strcmp(p, "lo") && (!is_private(ntohl(a.s_addr)) || is_uplink(i->ifa_name))) continue;
            if (strspn(i->ifa_name, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-") != strlen(i->ifa_name)) continue;
            snprintf(name, IFNAMSIZ, "%s", i->ifa_name); *addr = a; found = 0;
        }
    freeifaddrs(all);
    return found;
}

/* The car's firewall (ip filter input) ends in a drop, so the port needs one accept, for this interface, address and
 * port; put in again when a reload of the firewall took it. No such chain: nothing to open. 0, or -1. */
static int rule_in(const char *ifn, const char *addr, int port)
{
    char cmd[512];
    snprintf(cmd, sizeof cmd, "c=$(nft list chain ip filter input 2>/dev/null) || exit 0; echo \"$c\" | grep -q 'tcp dport %d accept' || "
             "nft insert rule ip filter input iifname %s ip daddr %s tcp dport %d accept 2>/dev/null", port, ifn, addr, port);
    return run(cmd) == 0 ? 0 : -1;
}

static int have_addr(const char *ifaces, const char *ifn, struct in_addr a)
{
    char n[IFNAMSIZ]; struct in_addr b;
    return find_wifi(ifaces, n, &b) == 0 && b.s_addr == a.s_addr && !strcmp(n, ifn);
}

int phone_main(int argc, char **argv)
{
    if (argc < 3) return 2;
    const char *ifaces = argv[0];
    int port = atoi(argv[1]), life_s = atoi(argv[2]);
    for (int fd = 6; fd < 1024; fd++) close(fd);
    prctl(PR_SET_NAME, "p96-phone", 0, 0, 0);
    struct sigaction sa = { .sa_handler = on_term };
    sigaction(SIGTERM, &sa, NULL); sigaction(SIGINT, &sa, NULL);
    signal(SIGPIPE, SIG_IGN);

    /* the message: its words, then the file */
    uint32_t w[2];
    if (read(3, w, sizeof w) != (ssize_t)sizeof w || w[0] > PHONE_HEAD_MAX || w[1] > PHONE_MAX) return 2;
    char *head = calloc(1, w[0] + 1), *file = malloc((size_t)w[1] + 1);
    if (!head || !file || read(3, head, w[0]) != (ssize_t)w[0]) return 2;
    size_t n = 0;
    while (n < w[1]) { ssize_t r = read(3, file + n, w[1] - n); if (r <= 0) return 2; n += (size_t)r; }
    close(3);
    n = phone_mask(file, n);
    const char *part[4] = { "", "", "", "" };
    for (uint32_t i = 0, k = 0; i < w[0] && k < 4; k++) { part[k] = head + i; i += (uint32_t)strlen(head + i) + 1; }
    char name[80];
    phone_name(name, sizeof name, part[0]);
    struct words ws = { name, *part[1] ? part[1] : name, *part[2] ? part[2] : "Download", part[3] };

    unsigned char rnd[16];
    char token[33];
    if (syscall(SYS_getrandom, rnd, sizeof rnd, 0) != (long)sizeof rnd) { say_state(PHONE_FAILED, "no random numbers"); return 1; }
    for (int i = 0; i < 16; i++) snprintf(token + 2 * i, 3, "%02x", rnd[i]);

    char ifn[IFNAMSIZ], ip[INET_ADDRSTRLEN], url[128], cmd[512];
    struct in_addr addr;
    if (find_wifi(ifaces, ifn, &addr)) { say_state(PHONE_NO_WIFI, ""); return 1; }
    inet_ntop(AF_INET, &addr, ip, sizeof ip);
    int lfd = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC | SOCK_NONBLOCK, 0), one = 1, at = -1;
    setsockopt(lfd, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
    for (int i = 0; i < PORTS && at < 0; i++) {
        struct sockaddr_in a = { .sin_family = AF_INET, .sin_port = htons((uint16_t)(port + i)), .sin_addr = addr };
        if (!bind(lfd, (struct sockaddr *)&a, sizeof a) && !listen(lfd, CONNS)) at = port + i;
    }
    if (at < 0) { say_state(PHONE_FAILED, strerror(errno)); return 1; }
    /* packets that come in by another way to this address are not for it (in vain without the right: the bind stays) */
    if (setsockopt(lfd, SOL_SOCKET, SO_BINDTODEVICE, ifn, (socklen_t)strlen(ifn) + 1)) { /* as said */ }

    int sp[2];
    if (socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, sp)) { say_state(PHONE_FAILED, strerror(errno)); return 1; }
    pid_t srv = fork();
    if (srv == 0) {
        close(sp[0]); close(4); close(5);
        signal(SIGTERM, SIG_DFL); signal(SIGINT, SIG_DFL);
        if (chdir("/")) { /* stays */ }
        prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0);
        if (!geteuid() && (setgroups(0, NULL) || setgid(65534) || setuid(65534))) _exit(1);
        server(lfd, sp[1], &ws, token, file, n);
        _exit(0);
    }
    close(sp[1]);
    int end = PHONE_OVER;
    if (srv < 0) end = PHONE_FAILED;
    else if (rule_in(ifn, ip, at)) end = PHONE_FIREWALL;
    else {
        int64_t t0 = ms(), fw = t0;
        int sent = 0;
        snprintf(url, sizeof url, "http://%s:%d/%s", ip, at, token);
        fprintf(stderr, "[p96-phone] a file of %zu bytes offered on %s %s:%d\n", n, ifn, ip, at);
        say_state(PHONE_UP, url);
        while (!term && ms() - t0 < (int64_t)life_s * 1000) {
            struct pollfd pf[2] = { { .fd = 5, .events = POLLIN }, { .fd = sp[0], .events = POLLIN } };
            int r = poll(pf, 2, 500);
            if (r < 0 && errno != EINTR) break;
            if (r > 0 && pf[0].revents) break;               /* the app or the renderer let go */
            if (r > 0 && pf[1].revents) {
                char b;
                if (read(sp[0], &b, 1) != 1) { if (!sent && end == PHONE_OVER) end = PHONE_FAILED; break; }
                if (b == 'o') say_state(PHONE_OPENED, "");
                if (b == 's') { sent = 1; say_state(PHONE_SENT, ""); }
                if (b == 'w') { end = PHONE_REFUSED; break; }
            }
            if (ms() - fw > FW_MS) {
                if (!have_addr(ifaces, ifn, addr)) { end = PHONE_NO_WIFI; break; }
                if (rule_in(ifn, ip, at)) { end = PHONE_FIREWALL; break; }
                fw = ms();
            }
        }
    }
    if (srv > 0) { kill(srv, SIGKILL); waitpid(srv, NULL, 0); }
    rule_out_cmd(cmd, sizeof cmd, at, 0);               /* only ours: a newer offer may have its own already */
    if (run(cmd)) fprintf(stderr, "[p96-phone] taking the firewall line out failed\n");
    close(lfd);                                          /* held till now: a newer offer cannot take this port and lose its line */
    say_state(end, "");
    fprintf(stderr, "[p96-phone] over (%d)\n", end);
    return 0;
}
