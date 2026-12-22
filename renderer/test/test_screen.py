#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-renderd. See NOTICE.
"""The whole renderer against a stand-in compositor (mock_screen.c), with apps on layers of their own:
a camera whose client went gives the screen back, an app that answers no input gives the controller back, hidden apps
give their window buffers back and get them again, the picture pool goes to the app on the screen, and the log says who
has the controller's socket; a file for the phone (phonefile.c) offered, taken once and gone.   python3 test/test_screen.py BUILD_DIR"""
import http.client, os, re, socket, struct, subprocess, sys, tempfile, threading, time

BUILD = os.path.abspath(sys.argv[1])
HELLO, PLACE, SHOW, FRAME = 1, 2, 3, 7
X_GRAB, X_PIXMAP = 0x4d520002, 0x4d520003
P9_PHONE_FILE, P9_PHONE_STATE = 0x50390020, 0x50390102
E_TICK, E_ERROR, X_STATE, X_CCU = 102, 103, 0x4d520102, 0x4d520103
LAYER, SURF = 0x4d520000, 0x4d520100
fails = 0


def check(ok, what, *more):
    global fails
    print(("ok   " if ok else "FAIL ") + what, *(() if ok else more))
    fails += not ok


class Lines:
    """a program's output, line by line, kept"""
    def __init__(self, f):
        self.got = []
        threading.Thread(target=self._run, args=(f,), daemon=True).start()

    def _run(self, f):
        for line in f:
            self.got.append(line.rstrip("\n"))

    def wait(self, text, since=0, s=5.0):
        end = time.time() + s
        while time.time() < end:
            if any(text in l for l in self.got[since:]):
                return True
            time.sleep(0.02)
        return False


class App:
    def __init__(self, path, name):
        self.s = socket.socket(socket.AF_UNIX)
        self.s.connect(path)
        self.buf, self.msgs = b"", []
        self.words = [1, 0x102030ff]
        self.send(HELLO, name.encode() + b"\0proto=mgu-render/1\0p96=1")

    def send(self, t, payload=b""):
        payload += b"\0" * (-len(payload) % 4)
        self.s.setblocking(True)
        self.s.sendall(struct.pack("<II", t, len(payload)) + payload)

    def u32(self, t, *w):
        self.send(t, struct.pack("<%dI" % len(w), *w))

    def place(self):
        self.send(PLACE, struct.pack("<4i3f", 0, 0, 480, 180, 1.0, 0.0, 0.0))

    def frame(self, colour=None):
        if colour is not None:
            self.words = [1, colour]
        self.u32(FRAME, *self.words)

    def poll(self):
        self.s.setblocking(False)
        try:
            while True:
                d = self.s.recv(65536)
                if not d:
                    break
                self.buf += d
        except BlockingIOError:
            pass
        while len(self.buf) >= 8:
            t, n = struct.unpack_from("<II", self.buf)
            if len(self.buf) < 8 + n:
                break
            self.msgs.append((t, self.buf[8:8 + n]))
            self.buf = self.buf[8 + n:]

    def of(self, t, since=0):
        self.poll()
        return [p for k, p in self.msgs[since:] if k == t]

    def state(self):
        s = self.of(X_STATE)
        return struct.unpack("<3I", s[-1])[1] if s else None


def until(f, s=5.0):
    end = time.time() + s
    while time.time() < end:
        if f():
            return True
        time.sleep(0.02)
    return False


tmp = tempfile.mkdtemp(prefix="p96-screen-")
# a stand-in nft: the car's input chain as a file of "handle rule" lines, one left over from a renderer that was killed
os.mkdir(tmp + "/bin")
with open(tmp + "/bin/nft", "w") as f:
    f.write('''#!/bin/sh
F=%s/chain
case "$*" in
"list chain ip filter input") echo "chain input {"; cut -d" " -f2- $F ;;
"-a list chain ip filter input") sed "s/^\\([0-9]*\\) \\(.*\\)/\\2 # handle \\1/" $F ;;
"insert rule ip filter input "*) shift 5; n=$(cat $F.n); echo $((n + 1)) > $F.n; echo "$n $*" >> $F ;;
"delete rule ip filter input handle "*) grep -v "^$7 " $F > $F.t; mv $F.t $F ;;
*) exit 1 ;;
esac
''' % tmp)
os.chmod(tmp + "/bin/nft", 0o755)
OTHERS = "7 iifname vlan73 udp dport 30574 accept\n"
open(tmp + "/chain", "w").write(OTHERS + "8 iifname wlan_bridge ip daddr 172.16.222.97 tcp dport 30591 accept\n")
open(tmp + "/chain.n", "w").write("20\n")
chain = lambda: open(tmp + "/chain").read()
env = dict(os.environ, PATH=tmp + "/bin:" + os.environ["PATH"], XDG_RUNTIME_DIR=tmp, LIBGL_ALWAYS_SOFTWARE="1", EGL_PLATFORM="wayland")
mock = subprocess.Popen([BUILD + "/mock_screen", "wayland-0"], env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
screen = Lines(mock.stdout)
assert screen.wait("listening")
sock = tmp + "/r.sock"
opts = ["socket_path=" + sock, "shared_path=", "bridge_path=", "embed=0", "touch=0", "foreground_gate=", "local_conf=",
        "controller_gate=" + tmp + "/inputgate", "phone_ifaces=lo"]
rend = subprocess.Popen([BUILD + "/mgu-render"] + [a for o in opts for a in ("-s", o)], env=env, stdin=subprocess.DEVNULL,
                        stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
log = Lines(rend.stderr)
try:
    if not log.wait("listening on", s=20):
        print("\n".join(log.got))
        raise SystemExit("FAIL the renderer did not start")
    apps = []

    def app(name):
        a = App(sock, name)
        a.slot = len(apps)
        apps.append(a)
        a.place()
        a.u32(SHOW, 1)
        a.frame()
        assert until(lambda: a.state() == 1), name + " never showed"
        return a

    def layer(a, on, since, s=5.0):
        return screen.wait("layer %#x %s" % (LAYER + a.slot, "on" if on else "off"), since, s)

    # ---- six apps shown one after another, all but the last hidden again ----
    old = [app("app%d" % i) for i in range(5)]
    for a in old:
        a.u32(SHOW, 0)
        time.sleep(0.05)
    t_hidden = time.time()
    m = app("front")
    mark = len(screen.got)

    # ---- the camera: its client goes (content removed) while its surface stays visible with its size ----
    mock.stdin.write("camera 0x197 1280 720\n"); mock.stdin.flush()
    check(layer(m, False, mark), "a camera with a picture: the app leaves the screen")
    mark = len(screen.got)
    m.frame()
    mock.stdin.write("content 0x197 2\n"); mock.stdin.flush()
    check(layer(m, True, mark), "the camera's client went, its surface still visible: the app is back")

    # ---- the picture pool: the hidden app's go for the one on the screen ----
    a = old[4]
    n = len(a.msgs)
    for i in range(9):                                    # 9 x 16 MiB of the 160
        a.u32(X_PIXMAP, 100 + i, 2048, 2048, 1, 0)
    mm = len(m.msgs)
    m.u32(X_PIXMAP, 1, 2048, 2048, 1, 0)
    m.u32(X_PIXMAP, 2, 2048, 2048, 1, 0)
    m.u32(X_PIXMAP, 3, 2048, 2048, 1, 0)
    until(lambda: len(a.of(E_ERROR, n)) >= 2)
    err = [e.rstrip(b"\0").decode() for e in a.of(E_ERROR, n)]
    check([e.split(":")[0] for e in err] == ["image 100", "image 101"], "a full pool: the hidden app's two oldest go, and it is told which", err)
    check(not m.of(E_ERROR, mm), "the app on the screen is not refused", m.of(E_ERROR, mm))
    n = len(a.msgs)
    a.u32(X_PIXMAP, 100, 2048, 2048, 1, 0)
    until(lambda: a.of(E_ERROR, n))
    check(any(b"image 100: " in e for e in a.of(E_ERROR, n)) and not m.of(E_ERROR, mm), "the hidden app gets none back while the pool is full")

    # ---- the controller's socket held by another program (this test), then free ----
    ccu = b"\0mgu-renderd-ccu"
    other = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)
    other.bind(ccu)
    m.u32(X_GRAB, 1)
    check(log.wait("held by") and any("held by" in l and "(pid %d)" % os.getpid() in l for l in log.got), "the log names who has the controller's socket",
          [l for l in log.got if "controller" in l])
    other.close()

    # ---- the app keeps sending the same frame whatever is done with the controller ----
    knob = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)
    stop = threading.Event()
    beat = {"colour": None}

    def talk():                                           # a frame and the grab, four times a second
        while not stop.is_set():
            m.u32(X_GRAB, 1)
            if beat["colour"] is not None:
                m.frame(beat["colour"]); beat["colour"] = None
            else:
                m.frame()
            time.sleep(0.2)

    th = threading.Thread(target=talk, daemon=True)
    th.start()
    assert log.wait("held for front", s=10), "controller never held"
    seq = [0]

    def turn(knobpos, press=0, tilt=0):
        seq[0] = (seq[0] + 1) & 255
        knob.sendto(struct.pack(">BHBB", seq[0], knobpos & 0xffff, press, tilt), ccu)
        time.sleep(0.1)

    mark = len(screen.got)
    turn(100)
    for i in range(10):                                   # the same input ten times: the end of a list, a disabled button
        turn(101 + i)
    time.sleep(2)
    check(not any("off" in l for l in screen.got[mark:]), "the same input ten times without a change: nothing taken from the app")
    turn(111); turn(110); turn(110, 1); turn(110, 0, 2)   # right, left, press, tilt
    check(layer(m, False, mark, 4), "four different inputs without a change: its layer goes")
    check(until(lambda: not os.path.exists(tmp + "/inputgate"), 2), "and the controller goes to the HMI")
    mark = len(screen.got)
    time.sleep(1)
    check(not any("on" in l for l in screen.got[mark:]), "it stays off while its picture stays the same")
    beat["colour"] = 0x405060ff
    check(layer(m, True, mark, 3), "its picture changes: back at once")

    # ---- a live app: each input changes the picture ----
    mark = len(screen.got)
    for k, (p, pr, ti) in enumerate([(120, 0, 0), (110, 0, 0), (110, 1, 0), (110, 0, 4)] * 2):
        turn(p, pr, ti)
        beat["colour"] = 0x01010100 * (k + 1) + 0xff
        time.sleep(0.25)
    time.sleep(2)
    check(not any("off" in l for l in screen.got[mark:]), "an app whose picture follows the input is left alone")

    # ---- hidden for 10 s: the four hidden last keep their surface, the one before gives it back ----
    gone = "surface - %#x" % (SURF + old[0].slot)
    check(screen.wait(gone, 0, 14 - min(13, time.time() - t_hidden)), "hidden for 10 s: the app hidden first gives its surface back")
    check(not any(("surface - %#x" % (SURF + x.slot)) in screen.got for x in old[1:]), "the four hidden after it keep theirs")
    mark, ticks = len(screen.got), len(old[0].of(E_TICK))
    old[0].send(PLACE, struct.pack("<4i3f", 40, 0, 480, 180, 1.0, 0.0, 0.0))     # a new place while it has no surface
    old[0].u32(SHOW, 1)
    check(screen.wait("surface + %#x" % (SURF + old[0].slot), mark) and layer(old[0], True, mark),
          "shown again: a surface, and its last frame without the app sending one")
    check(until(lambda: len(old[0].of(E_TICK)) > ticks), "and it is asked for the next frame")
    # ---- a file for the phone ----
    check(chain() == OTHERS, "a firewall line a killed renderer left is taken out at start, the others stay", chain())

    def phone(a, text, words=(b"front.log.txt", b"The log", b"Save it", b"Once only <b>")):
        head, body = b"".join(w + b"\0" for w in words), text.encode()
        a.send(P9_PHONE_FILE, struct.pack("<II", len(head), len(body)) + head + body)

    said = lambda a: [(struct.unpack_from("<I", p)[0], p[4:].decode()) for p in a.of(P9_PHONE_STATE)]

    def offered(a, n=1):
        until(lambda: sum(s == 1 for s, _ in said(a)) >= n)
        return re.match(r"http://([0-9.]+):(\d+)(/[0-9a-f]{32})$", [t for s, t in said(a) if s == 1][n - 1]).groups()

    def get(at, path, how="GET"):
        c = http.client.HTTPConnection(at[0], int(at[1]), timeout=5)
        c.request(how, path)
        r = c.getresponse()
        return r, r.read()

    text = "line 1, vin WBA00000000000000\n" + "x" * 3000000 + "\nlast"
    phone(old[1], text)
    at = offered(old[1])
    check(at[0] == "127.0.0.1" and " tcp dport %s accept" % at[1] in chain(), "offered: an address, and one firewall line for its port", chain())
    r, page = get(at, at[2])
    check(r.status == 200 and b"Save it" in page and b"Once only &lt;b&gt;" in page and (at[2] + "/file").encode() in page, "the page: its button, the words escaped")
    check(until(lambda: said(old[1])[-1][0] == 2), "the app hears the phone opened it")
    check(get(at, "/favicon.ico")[0].status == 404, "a browser's icon question: not here")
    idle = [socket.create_connection((at[0], int(at[1]))) for _ in range(3)]     # a browser's spare connections
    r, body = get(at, at[2] + "/file")
    check(body.decode() == text.replace("WBA00000000000000", "<VIN>") and "front.log.txt" in r.getheader("Content-Disposition"),
          "the whole file, the VIN masked")
    check(until(lambda: said(old[1])[-1][0] == 3), "the app hears the phone has it")
    check(get(at, at[2] + "/file")[1] == body, "its download program may ask again at once")
    old[1].send(P9_PHONE_FILE)                            # the app takes it back
    check(until(lambda: chain() == OTHERS), "taken back: the firewall line goes", chain())

    def closed(at):
        try:
            socket.create_connection((at[0], int(at[1])), 1).close()
            return False
        except OSError:
            return True

    def gone(at):
        # the new offer may have the port by now: the old address is unknown there; or the port closes under our call
        try:
            return closed(at) or get(at, at[2])[0].status == 404
        except OSError:
            return True
    check(until(lambda: closed(at)), "and nothing listens")
    for s in idle:
        s.close()

    phone(old[1], "two")
    at = offered(old[1], 2)
    for i in range(9):
        get(at, "/%032x" % i)
    check(get(at, at[2])[0].status == 200, "nine wrong addresses: still there")
    try:
        get(at, "/x")
    except (OSError, http.client.HTTPException):
        pass
    check(until(lambda: said(old[1])[-1][0] == 5) and until(lambda: closed(at) and chain() == OTHERS), "the tenth ends it")

    phone(old[1], "three")
    at = offered(old[1], 3)
    phone(old[2], "four")
    at2 = offered(old[2])
    # (the new one may have the port the first one gave up: then its address is the wrong one there)
    check(until(lambda: said(old[1])[-1][0] == 4) and until(lambda: gone(at)), "another app's file ends the one before")
    time.sleep(0.5)
    check(("dport %s accept" % at2[1]) in chain() and get(at2, at2[2] + "/file")[1] == b"four", "whose end leaves the new one alone", chain())
    old[2].s.close()
    check(until(lambda: closed(at2) and chain() == OTHERS), "the app goes: its file goes")
    old[3].send(P9_PHONE_FILE, struct.pack("<II", 5000, 1) + b"x" * 100)
    check(until(lambda: said(old[3]) == [(8, "")]), "a message with wrong sizes is refused")
    phone(old[3], "five")
    offered(old[3])

    stop.set(); th.join()
    check(rend.poll() is None, "the renderer runs")
finally:
    if fails or rend.poll() is not None:
        print("--- renderer\n" + "\n".join(log.got) + "\n--- screen\n" + "\n".join(screen.got))
    rend.terminate(); rend.wait(10)
    check(until(lambda: chain() == OTHERS), "the renderer ends with a file offered: the firewall line goes", chain())
    mock.stdin.close(); mock.wait(10)
    subprocess.run(["rm", "-rf", tmp])
print("test_screen: " + ("%d FAILED" % fails if fails else "all passed"))
sys.exit(fails != 0)
