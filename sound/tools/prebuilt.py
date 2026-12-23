#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-sound. See NOTICE.
"""The Store tool p96-sound in sound/prebuilt/: the committed head unit binary and the files beside it.

    python3 sound/tools/prebuilt.py make    # after `sh sound/build.sh`
    python3 sound/tools/prebuilt.py check   # the copies match their sources, the binary matches the sources

prebuilt/SOURCE_SHA256 is a fingerprint of everything the binary is built from (src/, docker/, Makefile; line endings
ignored). Nothing of others is in it.
"""
import hashlib
import os
import shutil
import sys

R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
PRE = os.path.join(R, 'prebuilt')
SUM = os.path.join(PRE, 'SOURCE_SHA256')
COPIES = {
    'p96-sound.service': 'systemd/p96-sound.service',
    'LICENSE': '../LICENSE',
    'NOTICE': '../NOTICE',
}


def read(p):
    with open(p, 'rb') as f:
        return f.read()


def source_hash():
    h = hashlib.sha256()
    for rel in ['src/' + n for n in sorted(os.listdir(os.path.join(R, 'src')))] + ['docker/Dockerfile', 'Makefile']:
        h.update(rel.encode() + b'\0' + read(os.path.join(R, rel)).replace(b'\r\n', b'\n') + b'\0')
    return h.hexdigest()


def make():
    b = os.path.join(R, 'build', 'p96-sound')
    if not os.path.isfile(b):
        sys.exit('no build/p96-sound: build it first (sh sound/build.sh)')
    os.makedirs(PRE, exist_ok=True)
    shutil.copy(b, os.path.join(PRE, 'p96-sound'))
    for dst, src in COPIES.items():
        shutil.copy(os.path.join(R, src), os.path.join(PRE, dst))
    os.chmod(os.path.join(PRE, 'p96-sound'), 0o755)
    with open(SUM, 'w', newline='\n') as f:
        f.write(source_hash() + '\n# sha256 of sound/ src/, docker/, Makefile (tools/prebuilt.py) this binary was built from\n')
    return check()


def check():
    bad = []
    try:
        have = read(SUM).split()[0].decode()
    except (OSError, IndexError):
        have = None
    if have != source_hash():
        bad.append('prebuilt/p96-sound was built from other sources: build again, then prebuilt.py make')
    if not os.path.isfile(os.path.join(PRE, 'p96-sound')):
        bad.append('prebuilt/p96-sound missing')
    for dst, src in COPIES.items():
        a, b = os.path.join(PRE, dst), os.path.join(R, src)
        if not os.path.isfile(a) or read(a).replace(b'\r\n', b'\n') != read(b).replace(b'\r\n', b'\n'):
            bad.append('prebuilt/%s differs from %s: prebuilt.py make' % (dst, src))
    for b in bad:
        print('FAIL', b)
    if not bad:
        print('ok   prebuilt/ matches its sources')
    return 1 if bad else 0


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'make':
        sys.exit(make())
    sys.exit(check())
