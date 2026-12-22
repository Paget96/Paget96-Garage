/* SPDX-License-Identifier: GPL-3.0-only */
/* Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-renderd. See NOTICE. */
/* The parts of the file for the phone (phonefile.c): the VIN masked, the file's name, the request read. The whole of it
 * runs in test_screen.py. */
#include <stdio.h>
#include <string.h>
#include "../src/phonefile.h"
static int fails;
static void ok(int c, const char *what) { printf("%s %s\n", c ? "ok  " : "FAIL", what); fails += !c; }
static int masked(const char *in, const char *out)
{
    char b[512];
    snprintf(b, sizeof b, "%s", in);
    b[phone_mask(b, strlen(b))] = 0;
    if (strcmp(b, out)) printf("     got: %s\n", b);
    return !strcmp(b, out);
}
int main(void)
{
    /* a made-up VIN */
    ok(masked("vin WBA00000000000000 read", "vin <VIN> read"), "a VIN in a line");
    ok(masked("WBA00000000000000", "<VIN>"), "the VIN alone");
    ok(masked("\"wba00000000000000\",WBA00000000000001", "\"<VIN>\",<VIN>"), "small letters, two of them");
    ok(masked("0123456789abcdef0123 XWBA00000000000000 short", "0123456789abcdef0123 XWBA00000000000000 short"), "longer words stay");
    ok(masked("PARKENBNNIOPARKEN ABCDEFGHJKLMNPRST", "PARKENBNNIOPARKEN ABCDEFGHJKLMNPRST"), "a word of 17 letters stays");
    char n[80];
    phone_name(n, sizeof n, "p96_standby log.txt"); ok(!strcmp(n, "p96_standbylog.txt"), "a name keeps its safe letters");
    phone_name(n, sizeof n, "../../etc/\"x\r\n"); ok(!strcmp(n, "etcx"), "no path, quote or line end in a name");
    phone_name(n, sizeof n, ""); ok(!strcmp(n, "log.txt"), "no name: log.txt");
    const char *t = "00112233445566778899aabbccddeeff";
    int h = 0;
#define REQ(s) phone_request(s, strlen(s), t, &h)
    ok(REQ("GET /00112233") == REQ_MORE, "half a request waits");
    ok(REQ("GET /00112233445566778899aabbccddeeff HTTP/1.1\r\nHost: x\r\n\r\n") == REQ_PAGE && !h, "the address: the page");
    ok(REQ("HEAD /00112233445566778899aabbccddeeff/ HTTP/1.1\r\n\r\n") == REQ_PAGE && h, "HEAD, with a slash");
    ok(REQ("GET /00112233445566778899aabbccddeeff/file HTTP/1.1\r\n\r\n") == REQ_FILE, "the file");
    ok(REQ("GET /00112233445566778899aabbccddeef0/file HTTP/1.1\r\n\r\n") == REQ_BAD, "a wrong address");
    ok(REQ("GET / HTTP/1.1\r\n\r\n") == REQ_BAD, "no address");
    ok(REQ("POST /00112233445566778899aabbccddeeff HTTP/1.1\r\n\r\n") == REQ_BAD, "not a GET");
    ok(REQ("GET /favicon.ico HTTP/1.1\r\n\r\n") == REQ_OTHER, "a browser's own icon question is no wrong address");
    return fails ? 1 : 0;
}
