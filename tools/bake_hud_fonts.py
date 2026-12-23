#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
"""python3 tools/bake_hud_fonts.py FOLDER : bakes the letters of the HUD's Arc, Horizon and Frame layouts into
apps/p96_hud/valuefonts.bin (read by valuefonts.js; the build copies a .bin along with the app).

FOLDER holds the TTF files named in FAM, from github.com/google/fonts (ofl/barlow, ofl/barlowsemicondensed, ofl/exo2 and
ofl/saira, the variable ones as their Bold Italic instances, ofl/firasanscondensed). All are under the SIL Open Font License
1.1; the text and the copyright lines are in apps/p96_hud/NOTICE. Needs Pillow with libraqm.

Sizes are the drawing's sizes times 0.7 (hud-draw.js K), so a letter is copied close to 1 to 1 and stays sharp. The digits are
the face's own tabular ones: a changing number does not jump. Cyrillic, which Barlow and Saira lack, comes from Fira Sans
Condensed, leaned by hand under an italic face (its own italic draws a small t like an m). The number faces hold only what a
number needs, the label faces all of Latin and Cyrillic; anything else falls back to the kit's letters."""
import base64
import json
import os
import sys
import zlib

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'apps', 'p96_hud', 'valuefonts.bin')
K = 0.7
DIGITS = '0123456789'
NUMBER = DIGITS + ' .,:+-%'
LETTERS = ''.join(chr(c) for c in range(32, 127)) + '\u00b0\u00b5\u00b7\u00d7' + ''.join(chr(c) for c in range(0xc0, 0x180)) \
    + '\u0218\u0219\u021a\u021b' + ''.join(chr(c) for c in range(0x401, 0x460)) + '\u0490\u0491'
NUM = [24, 26, 30, 36, 44, 52, 60, 72, 88, 104, 124]
LAB = [22, 24, 26, 30, 36]
# name: face, Cyrillic from, characters, sizes, lean of the Cyrillic
FAM = {
    'arcNum': ('BarlowBoldItalic.ttf', None, NUMBER, NUM, 0),
    'arcLab': ('BarlowSemiCondSemiBold.ttf', 'FiraSansCondBold.ttf', LETTERS, LAB, 0),
    'horNum': ('Exo2BoldItalic.ttf', None, NUMBER, NUM, 0),
    'horLab': ('BarlowSemiCondSemiBoldItalic.ttf', 'FiraSansCondBold.ttf', LETTERS, LAB, 0.16),
    'frmNum': ('SairaWideBoldItalic.ttf', None, NUMBER, NUM, 0),
    'frmLab': ('BarlowSemiCondBold.ttf', 'FiraSansCondBold.ttf', LETTERS, LAB, 0),
}


def has(font, ch):
    if ch == ' ':
        return True
    a, b = font.getmask(ch), font.getmask('\uffff')
    return not (a.size == b.size and bytes(a) == bytes(b))


def bake(folder, main, second, chars, sizes, lean):
    out = []
    for size in sizes:
        px = round(size * K, 2)

        def load(name):
            return ImageFont.truetype(os.path.join(folder, name), px, layout_engine=ImageFont.Layout.RAQM)
        fm, fs = load(main), load(second) if second else None
        asc, desc = fm.getmetrics()
        width, x, y, row, cells, glyphs = 1024, 0, 0, 0, [], {}
        cell = max(fm.getlength(d, features=['tnum']) for d in DIGITS)
        pad, base = 4 + int(px), int(px * 1.2)
        for ch in chars:
            f = fm if has(fm, ch) else fs
            if f is None or not has(f, ch):
                continue
            feat = ['tnum'] if ch in DIGITS else None
            adv = f.getlength(ch, features=feat)
            im = Image.new('L', (int(adv) + 2 * pad, int(px * 2) + 2 * pad), 0)
            ImageDraw.Draw(im).text((pad, pad + base), ch, font=f, fill=255, anchor='ls', features=feat)
            if lean and f is fs:
                im = im.transform(im.size, Image.AFFINE, (1, lean, -lean * (pad + base), 0, 1, 0), Image.BICUBIC)
            box = im.getbbox()
            gx = gy = gw = gh = ox = oy = 0
            if box:
                g = im.crop(box)
                gw, gh = g.size
                ox, oy = box[0] - pad, box[1] - (pad + base)
                if x + gw + 1 > width:
                    x, y, row = 0, y + row + 1, 0
                gx, gy = x, y
                cells.append((g, gx, gy))
                x, row = x + gw + 1, max(row, gh)
            if ch in DIGITS:
                ox, adv = ox + (cell - adv) / 2, cell
            glyphs[str(ord(ch))] = [gx, gy, gw, gh, round(ox, 2), oy, round(adv, 2)]
        height = y + row + 1
        atlas = Image.new('L', (width, height), 0)
        for g, gx, gy in cells:
            atlas.paste(g, (gx, gy))
        out.append({'size': px, 'ascent': asc, 'descent': desc, 'atlasW': width, 'atlasH': height,
                    'alpha': base64.b64encode(zlib.compress(atlas.tobytes(), 9)).decode(), 'glyphs': glyphs})
    return out


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    fams = {name: bake(sys.argv[1], *q) for name, q in FAM.items()}
    body = zlib.compress(json.dumps(fams, separators=(',', ':')).encode('utf-8'), 9)
    with open(OUT, 'wb') as file:
        file.write(body)
    print('%s: %d KB' % (os.path.relpath(OUT, ROOT), len(body) // 1024),
          ', '.join('%s %d glyphs' % (n, len(q[0]['glyphs'])) for n, q in fams.items()))


if __name__ == '__main__':
    main()
