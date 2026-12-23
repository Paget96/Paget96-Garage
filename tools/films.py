#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
"""The moving pictures of the READMEs, as animated WebP: full colour, the whole iDrive 7 screen at its real size (1920 x 720, tools/carframe.js).

    python tools/films.py                    every film, drawn again by the apps' own pages
    python tools/films.py lights datalog     only these
    python tools/films.py --front            the still pictures of the front page (FRONT), one frame of each film: the README stays light to load
    python tools/films.py --encode <frames-dir> <out.webp> [fps] [width]

A GIF has 256 colours: red, orange and amber came out the same brown (owner, 2026-12-23: "gifovi su prelosi"). Never a GIF of a page again.
Needs node and Pillow. A film over LIMIT fails: make it shorter or calmer, never smaller or poorer in colour.
"""
import glob
import os
import shutil
import subprocess
import sys
import tempfile

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
LIMIT = 4 * 1024 * 1024
# name: (its shots tool with its arguments, {out} a scratch folder; the frames in it; the film; frames a second; its width when not the screen's: smoke fills more than LIMIT)
FILMS = {
    'lights': (['lights_shots.js', '{out}'], 'frames', 'p96_lights/lights.webp', 25),
    'datalog': (['datalog_preview.js', '--gifs', '{out}'], 'live', 'p96_datalog/datalog.webp', 25),
    'drift': (['datalog_preview.js', '--gifs', '{out}'], 'drift', 'p96_datalog/drift.webp', 25, 1440),
    'laps': (['datalog_preview.js', '--gifs', '{out}'], 'laps', 'p96_datalog/laps.webp', 25),
    'health': (['health_shots.js', '--film', '{out}'], '', 'p96_health/health.webp', 25),
    'exhaust': (['exhaust_shots.js', '--film', '{out}'], '', 'p96_exhaust/exhaust.webp', 25),
    'hud': (['hud_app_shots.js', 'frames', '{out}'], '', 'p96_hud/hud.webp', 25),
    'standby': (['standby_shots.js', '--film', '{out}'], '', 'p96_standby/standby.webp', 25),
    'electric': (['electric_shots.js', '--film', '{out}'], '', 'p96_electric/electric.webp', 25),
    'roadconditions': (['roadconditions_shots.js', '--film', '{out}'], '', 'p96_roadconditions/roadconditions.webp', 25),
    'video': (['video_shots.js', '--film', '{out}'], '', 'p96_video/video.webp', 25),
    'activesound': (['activesound_shots.js', '--film', '{out}'], '', 'p96_activesound/activesound.webp', 25),
}
# app: the frame of its film that stands on the front page as docs/media/p96_<app>/front.webp (Exhaust: its Home cuts the car's roof, so the Filter page)
FRONT = {'health': 0, 'datalog': 0, 'exhaust': 188, 'electric': 0, 'video': 0, 'activesound': 0}


def front():
    for app, at in FRONT.items():
        d = os.path.join(ROOT, 'docs', 'media', 'p96_' + app)
        with Image.open(os.path.join(d, app + '.webp')) as im:
            im.seek(min(at, im.n_frames - 1))
            im.convert('RGB').save(os.path.join(d, 'front.webp'), quality=94, method=6)
        print('docs/media/p96_%s/front.webp' % app)


def encode(frames_dir, out, fps=25, width=None):
    files = sorted(glob.glob(os.path.join(frames_dir, '*.png')))
    if not files:
        sys.exit('no frames in ' + frames_dir)

    def frame(f):
        im = Image.open(f).convert('RGB')
        return im if not width or im.width <= width else im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)

    for quality in (86, 80, 74):
        # a whole picture at least once a second: what moved away leaves no trace
        frame(files[0]).save(out, save_all=True, append_images=(frame(f) for f in files[1:]), duration=round(1000 / fps), loop=0,
                             quality=quality, method=4, kmin=max(2, round(fps / 2)), kmax=round(fps))
        size = os.path.getsize(out)
        print('%s: %d frames, quality %d, %.2f MB' % (os.path.relpath(out, ROOT), len(files), quality, size / 1048576))
        if size <= LIMIT:
            return
    sys.exit('over %d MB: a shorter or calmer film' % (LIMIT >> 20))


def film(name):
    tool, frames, out, fps, width = (FILMS[name] + (None,))[:5]
    tmp = tempfile.mkdtemp(prefix='film')
    try:
        subprocess.run(['node', '-r', os.path.join(ROOT, 'tools', 'carframe.js'), os.path.join(ROOT, 'tools', tool[0])] + [a.replace('{out}', tmp) for a in tool[1:]], check=True, stdout=subprocess.DEVNULL)
        encode(os.path.join(tmp, frames), os.path.join(ROOT, 'docs', 'media', out), fps, width)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main(argv):
    if argv[:1] == ['--encode']:
        return encode(argv[1], argv[2], float(argv[3]) if len(argv) > 3 else 25, int(argv[4]) if len(argv) > 4 else None)
    if argv != ['--front']:
        for name in argv or list(FILMS):
            film(name)
    front()


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
