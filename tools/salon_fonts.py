#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
"""Bake the letters of the Salon look (salon/fonts) into the atlases the kit draws text with (kit/runtime/fonts.js reads them).

    pip install pillow fonttools brotli
    python tools/salon_fonts.py <Red Hat Display, the variable font> <Onest, the variable font>

One file for each weight: the letters at a few sizes, and the pairs that stand closer together than their widths say. Red
Hat Display has no Cyrillic, so those letters are Onest's, whose capitals are as high, a little lighter than it calls them so
that both look equally dark. rhnum.json has the numbers of the one big value on a page, at 300 (a big word is drawn from
the letters at 140 by salon/word.js). Accented letters and Cyrillic come last in an atlas: the kit sends an atlas
in pieces, so a car without them never loads those pieces.
"""
import base64
import hashlib
import io
import json
import os
import sys
import zlib

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'salon', 'fonts')
PLAIN = [chr(c) for c in range(0x20, 0x7f)]
MARKS = list('\u00a0\u00b0\u00b2\u00b7\u00d7\u2018\u2019\u201c\u201d\u201e\u2022\u2026\u20ac\u2116')
LATIN = [chr(c) for c in range(0xa1, 0x180)] + list('\u0218\u0219\u021a\u021b')
CYRILLIC = [chr(c) for c in list(range(0x410, 0x450)) + [0x401, 0x451, 0x404, 0x454, 0x406, 0x456, 0x407, 0x457, 0x490, 0x491,
                                                       0x402, 0x452, 0x408, 0x458, 0x409, 0x459, 0x40a, 0x45a, 0x40b, 0x45b, 0x40f, 0x45f]]
NUMBERS = list(' 0123456789:.,-+%/\u00b0')
WIDTH, GAP = 1024, 2
# weight: {size: letters}. 34 and 51 are text on iDrive 7 and iDrive 8 (1.5 times as many pixels), 140 a page's name and its
# second values, 300 the big value
SIZES = {600: {34: None, 51: None}, 800: {34: None, 51: None}, 900: {34: None, 140: None}, 'num': {300: NUMBERS}}
ONEST = {600: 580, 800: 745, 900: 830}


def opened(name):
    f = TTFont(name)
    f.flavor = None
    b = io.BytesIO()
    f.save(b)
    return b.getvalue()


def bake(latin, cyrillic, name):
    weight = 900 if name == 'num' else name

    def font(c, size):
        f = ImageFont.truetype(io.BytesIO(cyrillic if c in cyr else latin), size, layout_engine=ImageFont.Layout.RAQM)
        f.set_variation_by_axes([ONEST[weight] if c in cyr else weight])
        return f
    cmap, second = TTFont(io.BytesIO(latin)).getBestCmap(), TTFont(io.BytesIO(cyrillic)).getBestCmap()
    cyr = set(c for c in CYRILLIC + MARKS if ord(c) not in cmap and ord(c) in second)
    chars = [c for c in dict.fromkeys(PLAIN + [m for m in MARKS if m not in cyr] + LATIN) if ord(c) in cmap] + [c for c in MARKS + CYRILLIC if c in cyr]
    em = {True: font(CYRILLIC[0], 1000), False: font('A', 1000)}
    wide = {c: em[c in cyr].getlength(c) for c in chars}
    kern = {}
    for group in (PLAIN[1:], [c for c in CYRILLIC if c in cyr]):
        f = em[group[0] in cyr]
        for a in group:
            for b in group:
                k = round(f.getlength(a + b, features=['-liga', '-calt']) - wide[a] - wide[b])
                if abs(k) >= 8:
                    kern[a + b] = k
    sizes = []
    for size, only in SIZES[name].items():
        fonts, glyphs, rows, x, y, high = {True: font(CYRILLIC[0], size), False: font('A', size)}, {}, [], GAP, GAP, 0
        for c in chars:
            if only and c not in only:
                continue
            f = fonts[c in cyr]
            l, t, r, b = f.getbbox(c, anchor='ls')
            w, h = max(0, r - l), max(0, b - t)
            if w and h and c.strip():
                if x + w + GAP > WIDTH:
                    x, y, high = GAP, y + high + GAP, 0
                im = Image.new('L', (w + 2, h + 2), 0)
                ImageDraw.Draw(im).text((1 - l, 1 - t), c, font=f, fill=255, anchor='ls')
                rows.append((im, x, y))
                glyphs[ord(c)] = [x, y, w + 2, h + 2, l - 1, t - 1, round(wide[c] * size / 1000, 3)]
                x, high = x + w + 2 + GAP, max(high, h + 2)
            else:
                glyphs[ord(c)] = [0, 0, 0, 0, 0, 0, round(wide[c] * size / 1000, 3)]
        tall = y + high + GAP
        atlas = Image.new('L', (WIDTH, tall), 0)
        for im, gx, gy in rows:
            atlas.paste(im, (gx, gy))
        up, down = fonts[False].getmetrics()
        sizes.append({'size': size, 'ascent': up, 'descent': down, 'atlasW': WIDTH, 'atlasH': tall, 'glyphs': glyphs,
                      'alpha': base64.b64encode(zlib.compress(atlas.tobytes(), 9)).decode('ascii')})
        print('%s at %d: %d letters, %d rows, %d pairs' % (name, size, len(glyphs), tall, len(kern)))
    key = hashlib.sha256(json.dumps(sizes).encode()).hexdigest()[:12]
    return {'source': 'Red Hat Display and, for Cyrillic, Onest, SIL Open Font License 1.1, weight %d' % weight, 'cacheKey': key, 'kern': kern, 'sizes': sizes}


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    latin, cyrillic = opened(sys.argv[1]), opened(sys.argv[2])
    os.makedirs(OUT, exist_ok=True)
    for weight in SIZES:
        with open(os.path.join(OUT, 'rh%s.json' % weight), 'w', encoding='ascii', newline='\n') as o:
            json.dump(bake(latin, cyrillic, weight), o, separators=(',', ':'))
            o.write('\n')


if __name__ == '__main__':
    main()
