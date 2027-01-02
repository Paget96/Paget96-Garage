#!/bin/bash
# SPDX-License-Identifier: GPL-3.0-only
# Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
# The pictures of tools/salon_shots.js as PNG files, drawn by our own renderer built for this computer
# (renderer/build/host/mgu-render, see renderer/README.md). Usage: tools/salon_png.sh <folder of .bin files>
R="$(cd "$(dirname "$0")/.." && pwd)/renderer/build/host/mgu-render"
cd "$1" || exit 1
export R LIBGL_ALWAYS_SOFTWARE=1 EGL_PLATFORM=surfaceless
ls ./*.bin | xargs -P "$(nproc)" -I{} sh -c '"$R" --replay {} --out {}.pam >/dev/null 2>{}.err || { echo {}; tail -2 {}.err; }; rm -f {}.err'
python3 -I - <<'P'
import glob, os
from PIL import Image
for f in glob.glob('*.pam'):
    head, body = open(f, 'rb').read().split(b'ENDHDR\n', 1)
    kv = dict(l.split(b' ', 1) for l in head.split(b'\n') if b' ' in l)
    Image.frombytes('RGBA' if int(kv[b'DEPTH']) == 4 else 'RGB', (int(kv[b'WIDTH']), int(kv[b'HEIGHT'])), body).convert('RGB').save(f[:-8] + '.png')
    os.remove(f)
P
rm -f ./*.bin
