#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
"""The How to use section of every apps/<id>/README.md, from the app's own How to use page (tools/howto.js): the same
topics and words, each with its animation.

    python tools/howto_docs.py [--films [id]]     write the sections; --films also makes the animations again
    python tools/howto_docs.py --check           fail when a section is not what the app says now or an animation is missing

The section stands between <!-- howto --> and <!-- /howto -->; nothing in it is written by hand.
"""
import glob
import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
HOWTO = os.path.join(ROOT, 'tools', 'howto.js')
SHARED = ('Demo data', 'Send a report')
START, END = '<!-- howto -->', '<!-- /howto -->'
WIDTH = 400


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')


def film_path(app, title):
    return 'docs/media/%s/%s.webp' % ('howto' if title in SHARED else app + '/howto', slug(title))


def make_film(src, out):
    """Full colour, twice the width it is shown at (tools/films.py: never a GIF of a page)."""
    from PIL import Image
    box = json.load(open(os.path.join(src, 'box.json')))
    frames = [Image.open(f).convert('RGB').crop(box) for f in sorted(glob.glob(os.path.join(src, '*.png')))]
    w = min(2 * WIDTH, frames[0].width)
    h = round(frames[0].height * w / frames[0].width)
    frames = [f.resize((w, h), Image.LANCZOS) for f in frames]
    os.makedirs(os.path.dirname(out), exist_ok=True)
    frames[0].save(out, save_all=True, append_images=frames[1:], duration=100, loop=0, quality=84, method=4, kmin=5, kmax=10)


def make_films(only):
    tmp = tempfile.mkdtemp(prefix='howto')
    try:
        subprocess.run(['node', HOWTO, 'art', tmp] + ([only] if only else []), check=True)
        for d in sorted(glob.glob(os.path.join(tmp, '*', '*'))):
            app, name = os.path.basename(os.path.dirname(d)), os.path.basename(d)
            out = os.path.join(ROOT, 'docs', 'media', 'howto' if app == 'shared' else app + '/howto', name + '.webp')
            make_film(d, out)
            print('%s %d KB' % (os.path.relpath(out, ROOT), os.path.getsize(out) // 1024))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def section(app, topics):
    rows = []
    for i, t in enumerate(topics):
        text = html.escape(t['text'], quote=False).replace('\n\n', '<br><br>')
        note = '<br><br><b>%s</b>' % html.escape(t['note'], quote=False) if t['note'] else ''
        rows.append('<tr>\n<td width="%d"><img src="../../%s" width="%d" alt="%s"></td>\n<td><b>%d. %s</b><br><br>%s%s</td>\n</tr>' % (
            WIDTH, film_path(app, t['title']), WIDTH, html.escape(t['title']), i + 1, html.escape(t['title'], quote=False), text, note))
    return '%s\n## How to use\n\nThe same steps and moving pictures are in the app: tap **?** (How to use).\n\n<table>\n%s\n</table>\n%s' % (START, '\n'.join(rows), END)


def main(argv):
    if '--films' in argv:
        i = argv.index('--films')
        make_films(argv[i + 1] if len(argv) > i + 1 else None)
    r = subprocess.run(['node', HOWTO, 'topics'], capture_output=True)
    if r.returncode:
        print('node %s topics exited %d: %s' % (os.path.relpath(HOWTO, ROOT), r.returncode, (r.stderr or r.stdout).decode('utf-8', 'replace').strip()[-2000:] or 'no output'))
        return 1
    bad = []
    for app, topics in json.loads(r.stdout.decode('utf-8')).items():
        path = os.path.join(ROOT, 'apps', app, 'README.md')
        s = open(path, encoding='utf-8').read()
        new = section(app, topics)
        for t in topics:
            if not os.path.isfile(os.path.join(ROOT, film_path(app, t['title']))):
                bad.append('%s: no %s (python tools/howto_docs.py --films %s)' % (app, film_path(app, t['title']), app))
            if t['moves'] < 2:
                bad.append('%s: "%s" has no animation' % (app, t['title']))
        done = re.sub(re.escape(START) + '.*?' + re.escape(END), lambda m: new, s, flags=re.S) if START in s else s.rstrip('\n') + '\n\n' + new + '\n'
        if done != s:
            if '--check' in argv:
                bad.append('%s: README.md How to use is not what the app says (python tools/howto_docs.py)' % app)
            else:
                open(path, 'w', encoding='utf-8', newline='\n').write(done)
                print('wrote apps/%s/README.md' % app)
    for b in bad:
        print(b)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
