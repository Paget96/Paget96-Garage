/* Touch PDU routing (src/touch.c, compiled in here), with PDUs as the car's display and vminput send them: the
 * diverted socket is a loopback pair, the HMI side a socket on another port, main.c's hooks are stubs. nft is a
 * stand-in that logs every script, to check the divert beside IterioDev's renderer: our own table and ports only,
 * in while claimed, out when not, out when the renderer dies. */
#include "../src/touch.c"
#include <sys/stat.h>
#include <sys/wait.h>

static int fails, checks;
#define CHECK(cond, ...) do { checks++; if (!(cond)) { fails++; printf("FAIL %s:%d ", __FILE__, __LINE__); printf(__VA_ARGS__); printf("\n"); } } while (0)

static int sent[16][4], nsent, outside;
int touch_owner_at(int x, int y) { return x >= 1000 ? 0 : -1; }     /* slot 0 claims x >= 1000 */
void touch_send(int slot, int phase, int x, int y) { if (nsent < 16) { int *s = sent[nsent++]; s[0] = slot; s[1] = phase; s[2] = x; s[3] = y; } }
void touch_outside(void) { outside++; }
static int fsent[16][5], nfsent;                                     /* X_FINGER: slot, phase, id, x, y */
void touch_finger(int slot, int phase, int id, int x, int y) { if (nfsent < 16) { int *s = fsent[nfsent++]; s[0] = slot; s[1] = phase; s[2] = id; s[3] = x; s[4] = y; } }
void touch_unmap(int *x, int *y) { (void)x, (void)y; }             /* the HMI at its design size */

/* one touchscreen PDU: word type, finger count, first finger x/y, event (bits 4-5) with touch type (bits 6-7) */
static size_t pdu(unsigned char *b, int word, int fingers, int x, int y, int ev, int ttype)
{
    memset(b, 0, 16 + 48);
    b[0] = 0xB0; b[1] = 0x04; b[2] = 0x80; b[3] = 0x02; b[7] = 48;
    unsigned char *p = b + 16;
    p[12] = (unsigned char)(word << 4);
    p[37] = (unsigned char)fingers;
    p[38] = (unsigned char)(x >> 8); p[39] = (unsigned char)x;
    p[44] = (unsigned char)(y >> 8); p[45] = (unsigned char)y;
    p[47] = (unsigned char)(ttype << 6 | ev << 4);
    return 16 + 48;
}

/* two fingers in one PDU (mgu-store PR 287's layout): the first where one finger always was, the second at payload
 * [52] x, [54] y, [61] event and id; each finger's state byte is ev << 4 | id */
static size_t pdu2(unsigned char *b, int x0, int y0, int ev0, int id0, int x1, int y1, int ev1, int id1)
{
    memset(b, 0, 16 + 64);
    b[0] = 0xB0; b[1] = 0x04; b[2] = 0x80; b[3] = 0x02; b[7] = 64;
    unsigned char *p = b + 16;
    p[37] = 2;
    p[38] = (unsigned char)(x0 >> 8); p[39] = (unsigned char)x0; p[44] = (unsigned char)(y0 >> 8); p[45] = (unsigned char)y0;
    p[47] = (unsigned char)(ev0 << 4 | id0);
    p[52] = (unsigned char)(x1 >> 8); p[53] = (unsigned char)x1; p[54] = (unsigned char)(y1 >> 8); p[55] = (unsigned char)y1;
    p[61] = (unsigned char)(ev1 << 4 | id1);
    return 16 + 64;
}

static int tx, hmi;
static struct sockaddr_in to_in;
/* sends a datagram to the diverted port, routes it, returns the bytes forwarded to the HMI */
static ssize_t route(const unsigned char *b, size_t n)
{
    sendto(tx, b, n, 0, (struct sockaddr *)&to_in, sizeof to_in);
    usleep(2000);
    touch_read();
    unsigned char r[2048];
    struct pollfd pf = { .fd = hmi, .events = POLLIN };
    return poll(&pf, 1, 20) > 0 ? recv(hmi, r, sizeof r, 0) : 0;
}

static char nft_log[256];
static char *slurp(void)
{
    static char buf[16384];
    FILE *f = fopen(nft_log, "r");
    size_t n = f ? fread(buf, 1, sizeof buf - 1, f) : 0;
    if (f) fclose(f);
    buf[n] = 0;
    return buf;
}
/* nft runs beside the loop: tick until its job is done (and no next one started) */
static void tick(int claimed)
{
    do { touch_tick(claimed); usleep(2000); } while (touch_busy());
}
static double ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }
static int count(const char *hay, const char *needle) { int n = 0; for (const char *p = hay; (p = strstr(p, needle)); p++) n++; return n; }
/* rules loaded, and taken out (a load also deletes the table first, to replace it) */
static int loads(void) { return count(slurp(), "table ip idrive7_render {"); }
static int outs(void) { return count(slurp(), "delete table ip idrive7_render") - loads(); }

int main(void)
{
    /* nft: a script that logs its arguments and what it reads */
    char dir[] = "/tmp/mgu-touch-XXXXXX", nft_path[300], path[1200];
    if (!mkdtemp(dir)) { perror("mkdtemp"); return 1; }
    snprintf(nft_log, sizeof nft_log, "%s/nft.log", dir);
    snprintf(nft_path, sizeof nft_path, "%s/nft", dir);
    FILE *f = fopen(nft_path, "w");
    /* NFT_SLOW: a load takes that many seconds; NFT_NOTABLE: the table is not there after a load */
    fprintf(f, "#!/bin/sh\n{ echo \"nft $*\"; [ \"$1\" = -f ] && cat \"$2\"; } >> %s\n"
               "[ -n \"$NFT_SLOW\" ] && [ \"$1\" = -f ] && sleep \"$NFT_SLOW\"\n"
               "[ -n \"$NFT_NOTABLE\" ] && [ \"$1\" = list ] && exit 1\n"
               /* NFT_GONE: a delete fails, the table is not there; NFT_DEAD: a delete fails and it still is */
               "[ -n \"$NFT_GONE$NFT_DEAD\" ] && [ \"$1\" = delete ] && exit 1\n"
               "[ -n \"$NFT_DEAD\" ] && [ \"$*\" = \"list tables\" ] && echo 'table ip idrive7_render'\n"
               "true\n", nft_log);
    fclose(f); chmod(nft_path, 0755);
    snprintf(path, sizeof path, "%s:%s", dir, getenv("PATH") ? getenv("PATH") : "/usr/bin:/bin");
    setenv("PATH", path, 1);

    /* the car's rule and firewall line: our ports, the display's address; and what the other renderers hand on to
     * the HMI over lo (the Store's keeps its rule in for an overlay: issue #152), not our own (no loop) */
    CHECK(touch_rules("vlan73", "160.48.199.115") == 0 &&
          !strcmp(rule, "iifname \"vlan73\" ip saddr 160.48.199.115 udp dport 30567 notrack udp dport set 30572\n"
                  "iifname \"lo\" udp sport { 30569, 30571 } udp dport 30567 notrack udp dport set 30572") &&
          strstr(open_fw, "nft insert rule ip filter input iifname vlan73 ip saddr 160.48.199.115 udp dport 30572 accept"),
          "car rule: %s / %s", rule, open_fw);

    /* lo: our rule lets both renderers' re-injections through */
    const int area[4] = { 0, 0, 0, 0 };
    if (touch_init("lo", "", area) != 0) { printf("touch_init failed\n"); return 1; }
    tick(0);                                                  /* the leftover clean-up, beside the loop */
    CHECK(strstr(rule, "iifname \"lo\" udp sport { 30569, 30571, 30573 } accept\n") &&
          strstr(rule, "iifname \"lo\" udp dport 30567 notrack udp dport set 30572") && !open_fw[0], "lo rule: %s", rule);
    CHECK(outs() == 1 && loads() == 0, "start: a leftover of ours is not removed");
    tick(1);
    CHECK(loads() == 1 && strstr(slurp(), "udp dport set 30572"), "claimed: rule not in");
    /* after the other renderers' -300: their overlays (drawn over our apps) see a touch first (issue #152) */
    CHECK(strstr(slurp(), "priority -299;") != NULL, "rule not after the other renderers': %s", slurp());
    tick(1);
    CHECK(loads() == 1, "claimed twice: loaded twice");
    tick(0);
    CHECK(outs() == 2, "nothing claimed: rule not out");
    /* out without a script file: it must work with /tmp full */
    CHECK(strstr(slurp(), "nft delete table ip idrive7_render\n") != NULL, "rule out goes through a file: %s", slurp());

    /* a slow nft (3 s a load) never holds the loop: each tick returns at once, the beat goes on, so the guard (1.5 s
     * without a beat while the rule may be in) does not kill us; the divert is in once nft is done */
    setenv("NFT_SLOW", "3", 1);
    double t0 = ms(), worst = 0;
    int was = loads();
    touch_tick(1);
    while (touch_busy()) {
        double a = ms(); touch_tick(1); double b = ms();
        if (b - a > worst) worst = b - a;
        usleep(5000);
    }
    touch_tick(1);
    unsetenv("NFT_SLOW");
    CHECK(ms() - t0 >= 2900 && worst < 100, "slow nft: %.0f ms in all, the longest tick %.0f ms", ms() - t0, worst);
    CHECK(loads() == was + 1 && loaded, "slow nft: the rule is in once it answered");
    tick(0);

    /* nft says the load worked but the table is not there: not diverted, tried again only after 5 s, and with
     * nothing claimed any more the rule is still taken out (it may be in all the same) */
    setenv("NFT_NOTABLE", "1", 1);
    was = loads();
    int out_was = outs();
    tick(1);
    CHECK(!loaded && loads() == was + 1, "table missing after the load: counted as diverted");
    tick(1);
    CHECK(loads() == was + 1, "a failed load was tried again at once");
    unsetenv("NFT_NOTABLE");
    tick(0);
    CHECK(outs() == out_was + 1, "a failed load left the rule's table to chance: %d outs", outs() - out_was);

    /* taking it out: a table somebody else already deleted is out, asked once; an nft that refuses is asked again only
     * after 5 s, not at every loop turn (F387) */
    failed = -1e9;
    tick(1);
    CHECK(loaded, "in again");
    setenv("NFT_GONE", "1", 1);
    out_was = outs();
    tick(0); tick(0);
    unsetenv("NFT_GONE");
    CHECK(!loaded && outs() == out_was + 1, "the table was gone already: out, asked %d times", outs() - out_was);
    tick(1);
    setenv("NFT_DEAD", "1", 1);
    out_was = outs();
    for (int i = 0; i < 20; i++) tick(0);
    CHECK(loaded && outs() == out_was + 1, "nft refuses: asked %d times in 20 turns", outs() - out_was);
    unsetenv("NFT_DEAD");
    out_failed = -1e9;
    tick(0);
    CHECK(!loaded, "and out once it answers");

    struct sockaddr_in a = { .sin_family = AF_INET, .sin_port = htons(PORT_IN), .sin_addr.s_addr = htonl(INADDR_LOOPBACK) };
    struct sockaddr_in h = { .sin_family = AF_INET, .sin_port = htons(PORT_HMI), .sin_addr.s_addr = htonl(INADDR_LOOPBACK) };
    hmi = socket(AF_INET, SOCK_DGRAM, 0); tx = socket(AF_INET, SOCK_DGRAM, 0);
    if (bind(hmi, (struct sockaddr *)&h, sizeof h)) { perror("bind 30567"); return 1; }
    to_in = a;
    unsigned char b[512];
    size_t n;

    /* the car: word type 0, one finger, touch type bits set - inside the claim: the app's, nothing to the HMI */
    n = pdu(b, 0, 1, 1500, 300, DOWN, 2);
    CHECK(route(b, n) == 0, "car DOWN in the claim reached the HMI");
    n = pdu(b, 0, 1, 1510, 310, MOVE, 2); route(b, n);
    n = pdu(b, 0, 1, 1510, 310, UP, 2); route(b, n);
    CHECK(nsent == 3 && sent[0][0] == 0 && sent[0][1] == DOWN && sent[0][2] == 1500 && sent[0][3] == 300 &&
          sent[1][1] == MOVE && sent[2][1] == UP, "car gesture: %d events to the app", nsent);
    CHECK(outside == 0, "car gesture in the claim closed the apps");

    /* vminput: word type 8 - the same routing */
    nsent = 0;
    n = pdu(b, 8, 1, 1200, 200, DOWN, 0);
    CHECK(route(b, n) == 0 && nsent == 1 && sent[0][1] == DOWN, "vminput DOWN in the claim");
    n = pdu(b, 8, 1, 1200, 200, UP, 0); route(b, n);

    /* outside the claim: forwarded unchanged, the apps hear the HMI was touched */
    nsent = 0;
    n = pdu(b, 4, 1, 500, 200, DOWN, 1);
    CHECK(route(b, n) == (ssize_t)n && nsent == 0 && outside == 1, "DOWN outside the claim: forwarded %d, outside %d", (int)n, outside);
    n = pdu(b, 4, 1, 500, 200, UP, 1);
    CHECK(route(b, n) == (ssize_t)n, "UP outside the claim forwarded");

    /* no finger (count 0, e.g. the display's status words): the HMI's, even inside the claim */
    nsent = 0;
    n = pdu(b, 0, 0, 1500, 300, DOWN, 0);
    CHECK(route(b, n) == (ssize_t)n && nsent == 0, "a PDU without fingers is the HMI's");

    /* two PDUs in one datagram: the app's finger is kept, the other forwarded */
    unsigned char two[512];
    size_t n1 = pdu(two, 0, 1, 1500, 300, DOWN, 0), n2 = pdu(two + n1, 0, 0, 0, 0, 0, 0);
    CHECK(route(two, n1 + n2) == (ssize_t)n2 && nsent == 1, "mixed datagram: forwarded part");
    n = pdu(b, 0, 1, 1500, 300, UP, 0); route(b, n);

    /* every finger of a gesture in a claim stays the app's (mgu-store PR 287): a second finger outside the claims
     * does not reach the HMI under the app, and the first lifting does not hand the second over */
    nsent = nfsent = 0; int out0 = outside;
    n = pdu(b, 0, 1, 1500, 300, DOWN, 0);
    CHECK(route(b, n) == 0 && nsent == 1 && sent[0][1] == DOWN, "two fingers: the first DOWN in the claim");
    n = pdu2(b, 1505, 300, MOVE, 0, 500, 200, DOWN, 1);
    CHECK(route(b, n) == 0 && outside == out0, "two fingers: the second, outside the claims, is the app's too");
    CHECK(nsent == 2 && sent[1][1] == MOVE && sent[1][2] == 1505, "two fingers: TOUCH stays the first finger's");
    CHECK(nfsent == 3 && fsent[1][2] == 0 && fsent[1][1] == MOVE && fsent[2][2] == 1 && fsent[2][1] == DOWN && fsent[2][3] == 500,
          "two fingers: X_FINGER for each, with its id (%d)", nfsent);
    n = pdu2(b, 1505, 300, UP, 0, 510, 205, MOVE, 1);
    CHECK(route(b, n) == 0 && nsent == 3 && sent[2][1] == UP, "two fingers: the first lifts, TOUCH UP");
    n = pdu(b, 0, 1, 520, 210, MOVE, 0);           /* the report now lists only the second finger, id 1 (below) */
    b[16 + 47] |= 1;
    CHECK(route(b, n) == 0 && nsent == 3, "two fingers: the second alone, outside the claims, is still the app's");
    CHECK(fsent[nfsent - 1][1] == MOVE && fsent[nfsent - 1][2] == 1 && fsent[nfsent - 1][3] == 520, "two fingers: its X_FINGER MOVE");
    n = pdu(b, 0, 1, 520, 210, UP, 0); b[16 + 47] |= 1;
    CHECK(route(b, n) == 0 && fsent[nfsent - 1][1] == UP && outside == out0, "two fingers: the gesture ends with the second's UP");
    n = pdu(b, 0, 1, 500, 200, DOWN, 0);
    CHECK(route(b, n) == (ssize_t)n && outside == out0 + 1, "after the gesture, a DOWN outside the claims is the HMI's again");
    n = pdu(b, 0, 1, 500, 200, UP, 0); route(b, n);

    /* a lost UP: the finger is let go with no TOUCH (an UP there would tap), X_FINGER cancel to the app */
    nsent = nfsent = 0;
    n = pdu(b, 0, 1, 1500, 300, DOWN, 0); route(b, n);
    n = pdu(b, 0, 1, 1600, 300, DOWN, 0);
    CHECK(route(b, n) == 0 && nsent == 2 && sent[0][1] == DOWN && sent[1][1] == DOWN, "lost UP: no TOUCH UP, the next gesture begins");
    CHECK(nfsent == 3 && fsent[1][1] == CANCEL && fsent[1][3] == 1500, "lost UP: X_FINGER cancel where it was");
    n = pdu(b, 0, 1, 1600, 300, UP, 0); route(b, n);

    /* the renderer dies with the rule in: its guard takes it out */
    failed = -1e9;                                            /* past the retry pause of the failed load above */
    tick(1);
    int lo = loads(), oo = outs();
    close(beat);
    int out_after = 0;
    for (int i = 0; i < 100 && !out_after; i++) { usleep(20000); out_after = loads() == lo && outs() == oo + 1; }
    CHECK(out_after, "renderer gone: the guard left the rule in");
    CHECK(!strstr(slurp(), "touchroute"), "a script names IterioDev's table");
    while (wait(NULL) > 0) {}

    char cmd[64]; snprintf(cmd, sizeof cmd, "rm -rf %s", dir);
    if (system(cmd) != 0) { /* the scratch folder stays */ }
    printf("test_touch: %d checks, %d failed\n", checks, fails);
    return fails ? 1 : 0;
}
