#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
"""The screenshots drive-store.json names: the page of an app without the car's bar at the top, 1920 x 636.

    python tools/store_shots.py        screenshots/<app>/<page>.jpg from docs/media/<app>/<page>.png

Run it again when the pictures of the pages are drawn anew. Which pages: the "screenshots" of each app in drive-store.json.
No picture there shows the front of a car: the store takes no BMW badge and no kidney grille in a picture.
"""
import json
import os

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    with open(os.path.join(ROOT, 'drive-store.json'), encoding='utf-8') as f:
        apps = json.load(f)['apps']
    for a in apps:
        for s in a['screenshots']:
            _, app, page = s['file'].rsplit('.', 1)[0].split('/')
            im = Image.open(os.path.join(ROOT, 'docs', 'media', app, page + '.png')).convert('RGB')
            if im.size != (1920, 720):
                raise SystemExit('%s/%s is not the whole 1920 x 720 screen' % (app, page))
            to = os.path.join(ROOT, s['file'])
            os.makedirs(os.path.dirname(to), exist_ok=True)
            im.crop((0, 84, 1920, 720)).save(to, quality=90, optimize=True, subsampling=0)
            print('%-46s %4d KiB' % (s['file'], os.path.getsize(to) // 1024))


if __name__ == '__main__':
    main()
