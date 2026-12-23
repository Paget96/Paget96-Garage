# SPDX-License-Identifier: GPL-3.0-only
# Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-sound. See NOTICE.
"""The service with a pretend sound card (fake_asound.c), as the app speaks to it. Run by tests/run.sh."""
import os
import signal
import socket
import struct
import subprocess
import sys
import tempfile
import time

import numpy as np

BIN = '/src/build/p96-sound'
RATE = 24000
CLOSED, OPENING, RUNNING, NO_INPUT, NOT_TAKEN = range(5)
ENGINES = [4, 6, 8, 8, 10, 12, 5, 4]            # cylinders, in engine.c's order


class Car:
    """The service and one app speaking to it."""

    def __init__(self, before=None):
        self.dir = tempfile.mkdtemp()
        os.chmod(self.dir, 0o777)
        if before:
            self.flag(before, True)
        self.sock = self.dir + '/engine.sock'
        env = dict(os.environ, FAKE_DIR=self.dir, LD_LIBRARY_PATH='/opt/fake')
        self.err = open(self.dir + '/err', 'w+')
        self.p = subprocess.Popen([BIN, '--socket', self.sock], env=env, stderr=self.err)
        for _ in range(100):
            if 'ready' in self.said():
                break
            time.sleep(.02)
        self.s = self.join()
        self.state = None

    def join(self):
        s = socket.socket(socket.AF_UNIX)
        s.connect(self.sock)
        s.settimeout(.01)
        self.buf = b''
        return s

    def said(self):
        return open(self.dir + '/err').read()

    def flag(self, n, on):
        p = self.dir + '/' + n
        if on:
            open(p, 'w').close()
        elif os.path.exists(p):
            os.unlink(p)

    def ask(self, rpm=0, load=0, on=1, fresh=1, engine=1, volume=50, tone=50, crackle=50, dt=.0625):
        self.s.sendall(struct.pack('<I3f6B10x', 0x31533950, rpm, load, dt, on, fresh, engine, volume, tone, crackle))
        self.hear()

    def hear(self):
        try:
            while True:
                b = self.s.recv(4096)
                if not b:
                    return
                self.buf += b
        except socket.timeout:
            pass
        while len(self.buf) >= 20:
            m = struct.unpack('<I4BIfI', self.buf[:20])
            self.buf = self.buf[20:]
            assert m[0] == 0x32533950, m
            self.state = dict(zip(('state', 'engines', 'realtime', 'level', 'dry', 'rpm', 'slowest'), m[1:]))

    def drive(self, secs, rpm=2500, load=.5, **k):
        t0 = time.time()
        while time.time() - t0 < secs:
            f = (time.time() - t0) / secs
            self.ask(rpm(f) if callable(rpm) else rpm, load(f) if callable(load) else load, **k)
            time.sleep(.0625)

    def pcm(self):
        p = self.dir + '/pcm.raw'
        return np.fromfile(p, '<i2').astype(float) / 32768 if os.path.exists(p) else np.zeros(0)

    def log(self):
        p = self.dir + '/log'
        return open(p).read() if os.path.exists(p) else ''

    def end(self):
        assert self.p.poll() is None, 'the service went: ' + self.said()
        self.p.send_signal(signal.SIGTERM)
        self.p.wait(3)


def rms(x):
    return float(np.sqrt(np.mean(x * x))) if len(x) else 0.


def waits_and_opens_nothing():
    c = Car()
    c.ask(3000, .5, on=0)
    time.sleep(.5)
    c.hear()
    assert c.log() == '' and c.state['state'] == CLOSED and c.state['engines'] == len(ENGINES), (c.log(), c.state)
    c.s.close()
    a = os.times()
    time.sleep(1)
    cpu = open('/proc/%d/stat' % c.p.pid).read().split()
    time.sleep(1)
    again = open('/proc/%d/stat' % c.p.pid).read().split()
    assert cpu[13:15] == again[13:15], 'it works while nobody is there'
    c.end()


def plays_the_firing_order():
    for i in (0, 1, 3, 5, 6):
        c = Car()
        c.drive(2.6, 3000, .8, engine=i)
        assert c.state['state'] == RUNNING, c.state
        x = c.pcm()[-RATE:]
        assert len(c.pcm()) > 2.2 * RATE, len(c.pcm())
        spec = np.abs(np.fft.rfft(x * np.hanning(len(x))))
        hz = np.argmax(spec[20:]) + 20
        fire = 3000 / 120 * ENGINES[i]
        assert min(abs(hz - fire * k) for k in (1, 2)) < 3, (i, hz, fire)
        assert .01 < rms(x) < .5 and np.abs(x).max() < .92, (rms(x), np.abs(x).max())
        assert 'xrun' not in c.log() and c.state['dry'] == 0, c.log()[-300:]
        assert c.state['level'] > 3
        c.end()


def nobody_opens_the_input():
    c = Car()
    c.drive(.5)
    assert 'uid 65534' in c.log(), c.log()[:80]
    st = open('/proc/%d/status' % c.p.pid).read()
    ids = [ln.split()[1:] for ln in st.splitlines() if ln.startswith('Uid') or ln.startswith('Groups')]
    assert ids[0] == ['65534'] * 4 and '917' in ids[1], ids
    m = os.stat(c.sock)
    assert m.st_mode & 0o777 == 0o660 and m.st_gid == 1200
    if c.state['realtime'] != 1:            # this machine does not allow it: then the service says so and plays on
        assert 'no real-time scheduling' in c.said() and c.state['state'] == RUNNING
        print('     real-time scheduling: not allowed here, not tried')
    c.end()


def off_fades_and_closes():
    c = Car()
    c.drive(1.5, 4000, 1)
    n = len(c.pcm())
    c.ask(4000, 1, on=0)
    time.sleep(.6)
    c.hear()
    x = c.pcm()
    tail = x[n:]
    assert c.state['state'] == CLOSED and 'close' in c.log()
    assert rms(tail[int(.25 * RATE):]) < .03 * rms(x[n - RATE // 2:n]), 'still loud a quarter of a second after off'
    assert abs(tail[-1]) < .01, 'it ends with a click'
    # on again at once, before it is closed: the sound is back
    c.drive(1, 4000, 1)
    c.ask(4000, 1, on=0)
    time.sleep(.1)
    c.drive(1, 4000, 1)
    assert rms(c.pcm()[-RATE // 4:]) > .02 and c.state['state'] == RUNNING
    c.end()


def silent_without_a_new_value():
    c = Car()
    c.drive(1.2, 3000, .8)
    loud = rms(c.pcm()[-RATE // 4:])
    t = time.time()
    while time.time() - t < 2.4:            # the app is there, the car says nothing any more
        c.ask(3000, .8, fresh=0)
        time.sleep(.1)
    assert rms(c.pcm()[-RATE // 4:]) < .02 * loud
    c.drive(.8, 0, 0)                       # the engine stands
    assert rms(c.pcm()[-RATE // 4:]) < .02 * loud
    c.end()


def the_app_goes():
    c = Car()
    c.drive(1)
    c.s.close()
    time.sleep(.6)
    assert 'close' in c.log(), 'the input stays open without the app'
    c.s = c.join()
    c.drive(1)
    assert c.state['state'] == RUNNING
    old, c.s = c.s, c.join()                # a new one takes over from an old one
    c.drive(1)
    assert c.state['state'] == RUNNING
    try:
        old.settimeout(.2)
        while old.recv(4096):
            pass
    except (ConnectionError, socket.timeout) as e:
        assert not isinstance(e, socket.timeout), 'the old one is still served'
    c.end()


def odd_messages():
    c = Car()
    for bad in (b'x' * 32, struct.pack('<I3f6B10x', 0x31533950, float('nan'), 0, .06, 1, 1, 1, 50, 50, 50),
                struct.pack('<I3f6B10x', 0x31533950, 3000, 0, .06, 1, 1, 200, 50, 50, 50),
                struct.pack('<I3f6B10x', 0x31533950, 3000, 0, .06, 1, 1, 1, 255, 50, 50)):
        c.s.sendall(bad)
        c.s.settimeout(1)
        while c.s.recv(100):
            pass
        c.s = c.join()
    assert c.log() == '', 'opened for a message that is not ours'
    c.drive(.8)
    assert c.state['state'] == RUNNING
    c.end()


def busy_then_free():
    c = Car('busy')
    c.drive(1.5)
    assert c.state['state'] == NO_INPUT, c.state
    c.flag('busy', False)
    c.drive(1.8)
    assert c.state['state'] == RUNNING, c.state
    c.end()


def not_joined_yet():
    c = Car('stuck')                        # the input is open, the car does not take from it (no join)
    c.drive(1.5)
    assert c.state['state'] == NOT_TAKEN, c.state
    c.flag('stuck', False)
    c.drive(1)
    assert c.state['state'] == RUNNING and rms(c.pcm()[-RATE // 4:]) > .005, c.state
    c.end()


def never_too_loud_and_smooth():
    c = Car()
    c.drive(6, lambda f: 900 + 5600 * f if f < .8 else 2500, lambda f: 1 if f < .8 else -.2, engine=3, volume=100, tone=100, crackle=100)
    x = c.pcm()
    assert np.abs(x).max() < .92, np.abs(x).max()
    assert abs(np.mean(x)) < .002, 'a constant pushes the speakers'
    low = np.abs(np.fft.rfft(x[:len(x) // 2 * 2]))
    f = np.fft.rfftfreq(len(x) // 2 * 2, 1 / RATE)
    assert np.sum(low[f < 18] ** 2) < .02 * np.sum(low ** 2), 'too much under 18 Hz'
    assert 'xrun' not in c.log()
    c.end()


def louder_with_the_volume():
    out = []
    for v in (0, 20, 50, 100):
        c = Car()
        c.drive(1.6, 3500, .9, volume=v)
        out.append(rms(c.pcm()[-RATE // 2:]))
        c.end()
    assert out[0] < 1e-4 and out[1] < out[2] < out[3], out
    print('     level at 0, 20, 50, 100: ' + ', '.join('%.4f' % v for v in out))


def small():
    c = Car()
    t0 = time.time()
    c.drive(6, lambda f: 1000 + 5000 * f, 1, engine=5)
    s = open('/proc/%d/stat' % c.p.pid).read().split()
    share = (int(s[13]) + int(s[14])) / os.sysconf('SC_CLK_TCK') / (time.time() - t0)
    print('     %.1f %% of one core, the slowest 5 ms made in %d us' % (100 * share, c.state['slowest']))
    assert share < .06
    c.end()


TESTS = [waits_and_opens_nothing, nobody_opens_the_input, plays_the_firing_order, off_fades_and_closes, silent_without_a_new_value,
         the_app_goes, odd_messages, busy_then_free, not_joined_yet, never_too_loud_and_smooth, louder_with_the_volume, small]
bad = 0
for t in TESTS:
    if len(sys.argv) > 1 and t.__name__ not in sys.argv[1:]:
        continue
    try:
        t()
        print('ok   ' + t.__name__.replace('_', ' '), flush=True)
    except Exception as e:                  # noqa: BLE001, a failed check or a fault: both are told
        bad += 1
        print('FAIL %s: %r' % (t.__name__, e), flush=True)
sys.exit(1 if bad else 0)
