#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
"""
Adds missing Cyrillic letters to the baked Cyrillic atlas (kit/runtime/fonts/cyrillic.json and its copy
kit/localization/fonts/cyrillic-ru.json), so Serbian, Macedonian, Ukrainian, Belarusian and Bulgarian text
draws as letters, not as question marks (T565).

  python3 kit/tools/bake_cyrillic.py --font "UbuntuSans[wdth,wght].ttf" [--check]

The atlas is Ubuntu Sans (Ubuntu Font Licence 1.0), the variable font at width 85 and weight 500, 48 px: with
these the advances of the letters already in the atlas come out the same to 0.01 px, which this tool checks on the Cyrillic
letters
before it adds anything. The font file is not in the repo; it is at
github.com/google/fonts, ufl/ubuntusans/UbuntuSans[wdth,wght].ttf.

What is in the atlas stays byte for byte where it is; new letters go in new rows under it. A glyph is
[x, y, w, h, bearingX, top, advance]: top is the first row over the baseline (negative up). Run again it adds
nothing. --check only says what is missing. Needs Pillow built with FreeType variable font support.
"""
import argparse
import base64
import hashlib
import json
import os
import sys
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FILES = [os.path.join(ROOT, 'kit', 'runtime', 'fonts', 'cyrillic.json'),
         os.path.join(ROOT, 'kit', 'localization', 'fonts', 'cyrillic-ru.json')]
WIDTH, WEIGHT = 85, 500
# U+0400 to U+045F whole (Russian, Serbian, Macedonian, Ukrainian, Belarusian, Bulgarian) and the Ukrainian Ґ ґ
WANT = list(range(0x0400, 0x0460)) + [0x0490, 0x0491]
ROW, GAP = 48, 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--font')
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    d = json.load(open(FILES[0], encoding='utf-8'))
    s = d['sizes'][0]
    glyphs = s['glyphs']
    missing = [cp for cp in WANT if str(cp) not in glyphs]
    print('missing: ' + (' '.join('U+%04X' % cp for cp in missing) or 'none'))
    if a.check or not missing:
        return 1 if (a.check and missing) else 0
    if not a.font:
        sys.exit('--font: the Ubuntu Sans variable font file')
    from PIL import Image, ImageDraw, ImageFont
    f = ImageFont.truetype(a.font, s['size'])
    axes = [x['name'] for x in f.get_variation_axes()]
    f.set_variation_by_axes([WIDTH if n in (b'Width', 'Width') else WEIGHT for n in axes])
    # the same font as the atlas: the advances of what is there must come out the same
    for k, g in glyphs.items():
        if not 0x0400 <= int(k) <= 0x045F:
            continue
        if abs(f.getlength(chr(int(k))) - g[6]) > 0.011:
            sys.exit('not the atlas font: U+%04X advances %.2f, the atlas has %.2f' % (int(k), f.getlength(chr(int(k))), g[6]))
    W, H = s['atlasW'], s['atlasH']
    alpha = bytearray(zlib.decompress(base64.b64decode(s['alpha'])))
    assert len(alpha) == W * H
    x, y = 0, ((H + ROW - 1) // ROW) * ROW
    placed = []
    for cp in missing:
        ch = chr(cp)
        if f.getmask(ch).getbbox() is None:
            sys.exit('the font has no U+%04X' % cp)
        bb = f.getbbox(ch, anchor='ls')
        w, h = bb[2] - bb[0], bb[3] - bb[1]
        assert 0 < h <= ROW, (hex(cp), h)
        if x + w > W:
            x, y = 0, y + ROW
        im = Image.new('L', (w, h), 0)
        ImageDraw.Draw(im).text((-bb[0], -bb[1]), ch, font=f, fill=255, anchor='ls')
        placed.append((cp, x, y, w, h, im.tobytes()))
        glyphs[str(cp)] = [x, y, w, h, bb[0], bb[1], round(f.getlength(ch), 2)]
        x += w + GAP
    newH = max(py + ph for _, _, py, _, ph, _ in placed)
    alpha.extend(bytes(W * (newH - H)))
    for cp, px, py, w, h, bits in placed:
        for r in range(h):
            alpha[(py + r) * W + px:(py + r) * W + px + w] = bits[r * w:(r + 1) * w]
    s['atlasH'] = newH
    s['alpha'] = base64.b64encode(zlib.compress(bytes(alpha), 9)).decode('ascii')
    s['glyphs'] = dict(sorted(glyphs.items(), key=lambda kv: int(kv[0])))
    # its own key: the renderer never takes this atlas for the smaller one of an app not yet updated
    d['cacheKey'] = hashlib.sha256(bytes(alpha)).hexdigest()[:16]
    d['source'] = 'Ubuntu Sans (Ubuntu Font Licence 1.0)'
    out = json.dumps(d, ensure_ascii=False, separators=(',', ':'))
    for p in FILES:
        with open(p, 'w', encoding='utf-8', newline='\n') as fh:
            fh.write(out + '\n')
    print('added %d, atlas %d x %d, cacheKey %s' % (len(placed), W, newH, d['cacheKey']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
