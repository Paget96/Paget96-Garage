#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# Copyright (c) 2027 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
"""Bake the line icons of the Salon look as letters, so that they are drawn as quickly and as sharply as text.

    pip install pillow fonttools
    python tools/salon_icons.py

Each icon is a path in a field of 24 x 24, drawn with a round pen of 2.1. salon/icons.js gets the letter of each name.
"""
import base64
import hashlib
import json
import os
import zlib

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.svgLib.path import parse_path
from PIL import Image, ImageChops, ImageDraw

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'salon')
LINES = {
    'find': 'M10.500 4a6.500 6.500 0 100 13 6.500 6.500 0 000-13zM15.500 15.500L20 20',
    'down': 'M12 4v11m-5-5l5 5 5-5M5 20h14', 'back': 'M15 5l-7 7 7 7', 'right': 'M9 5l7 7-7 7',
    'pen': 'M4 20l1-4L16 5l3 3L8 19z',
    'eye': 'M2.500 12S6 6 12 6s9.500 6 9.500 6-3.500 6-9.500 6-9.500-6-9.500-6zM12 9.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5z',
    'park': 'M12 3a9 9 0 100 18 9 9 0 000-18zM10 16.500V8h3a2.600 2.600 0 010 5.200h-3',
    'car': 'M5 16H3v-3.200l3.200-1L8.800 8H15l3.400 3.700 2.600 1V16h-2M9.200 16h5.600M7.100 14a2 2 0 100 4 2 2 0 000-4zM16.900 14a2 2 0 100 4 2 2 0 000-4z',
    'undo': 'M8 5L4 9l4 4M4 9h10a5.500 5.500 0 010 11H8',
    'star': 'M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1.100 5.900-5.300-2.900-5.300 2.900 1.100-5.900L3.500 9.700l5.900-.8z',
    'check': 'M5 12.500l4.500 4.500L19 7.500', 'warn': 'M12 4l9 16H3zM12 10v4.500M12 17v.5', 'x': 'M6 6l12 12M18 6L6 18',
    'shield': 'M12 3l7.500 2.500V11c0 5-3.200 8.300-7.500 10-4.300-1.700-7.500-5-7.500-10V5.500zM8.500 11.800l2.600 2.600 4.400-4.800',
    'sort': 'M7 5v14m-3-3l3 3 3-3M14 7h7M14 12h5M14 17h3',
    'cog': 'M12 8.800a3.200 3.200 0 100 6.400 3.200 3.200 0 000-6.400zM12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M18.400 5.600l-2.200 2.200M7.800 16.200l-2.200 2.200',
    'cloud': 'M7 18a4 4 0 01-.5-8A6 6 0 0118 9.500a4.300 4.300 0 01-.5 8.500z',
    'grid': 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    'branch': 'M7 4v16M7 14c0-5 10-3 10-9M17 5a2 2 0 100-.1M7 20a2 2 0 100-.1M7 4a2 2 0 100-.1',
    'bin': 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', 'wifi': 'M4 9.500a12 12 0 0116 0M7 13a7.500 7.500 0 0110 0M10 16.500a3 3 0 014 0M12 19.500v.1',
    'help': 'M12 3a9 9 0 100 18 9 9 0 000-18zM9.300 9.600a2.700 2.700 0 115 1.300c-.7 1-2.300 1.400-2.300 2.900M12 16.700v.1',
    'info': 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 11.200v5.300M12 7.600v.1', 'plus': 'M12 5v14M5 12h14', 'minus': 'M5 12h14',
    'lock': 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 017 0v3', 'left': 'M15 5l-7 7 7 7', 'up': 'M5 15l7-7 7 7', 'low': 'M5 9l7 7 7-7',
    'sun': 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400',
    'moon': 'M20 14.500A8.500 8.500 0 119.500 4a6.800 6.800 0 0010.500 10.500z',
    'some': 'M8.500 4.200a3.800 3.800 0 00-2.800 6.400M8.500 1.500v.6M2.800 4.400l.6.5M14.200 4.400l-.6.5M1 9.200h.8M8 20a3.600 3.600 0 01-.4-7.200A5.400 5.400 0 0118 11.700a4.200 4.200 0 01-.4 8.300z',
    'rain': 'M7 14.500a3.800 3.800 0 01-.5-7.500A5.800 5.800 0 0118 6.500a4.100 4.100 0 01-.5 8M8 18l-1 2.500M12.500 17l-1.500 4M17 18l-1 2.500',
    'snow': 'M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500',
    'storm': 'M7 14.500a3.800 3.800 0 01-.5-7.500A5.800 5.800 0 0118 6.500a4.100 4.100 0 01-.5 8M13 11l-3.500 5.500h4.500L11 21.500',
    'fog': 'M7 12a3.600 3.600 0 01-.3-7A5.600 5.600 0 0117.500 5.200a3.700 3.700 0 01-.4 6.800M4 15.500h16M7 19h10',
    'wind': 'M3 9h10.500a2.500 2.500 0 10-2.400-3.200M3 13h15a2.700 2.700 0 11-2.600 3.400M3 17h7.500a2 2 0 11-1.900 2.600',
    'turn': 'M19 12a7 7 0 11-2-4.900M17 3v4.500h-4.500', 'list': 'M8 6h12M8 12h12M8 18h12M4 6h.1M4 12h.1M4 18h.1',
    'bolt': 'M13 3L5 13.500h6.200L10.800 21 19 10.500h-6.200z',
}
MARK = 'M4 0h10.500C23.600 0 30 6.800 30 16s-6.400 16-15.500 16H4a4 4 0 01-4-4V4a4 4 0 014-4zM8.200 20.800L6.300 27h4.200l1.400-6.200zm2.100-7.400l-1.500 5h3.700l1.100-5zM12 7l-1.200 4.200h3.300L15 7z'
SIZES, FIRST, MANY = (34, 51, 128), 0xE000, 8


def outlines(path):
    """The path as lists of points."""
    pen, all_, now = DecomposingRecordingPen({}), [], []
    parse_path(path, pen)
    for op, args in pen.value:
        if op == 'moveTo':
            now = [args[0]]
            all_.append(now)
        elif op == 'lineTo':
            now.append(args[0])
        elif op in ('curveTo', 'qCurveTo'):
            p = [now[-1]] + list(args)
            for i in range(1, 25):
                t, q = i / 24, p
                while len(q) > 1:
                    q = [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for a, b in zip(q, q[1:])]
                now.append(q[0])
        elif op == 'closePath':
            now.append(now[0])
    return all_


def drawn(name, size):
    if name == 'mark':
        k = size / 32 * MANY
        im = Image.new('1', (round(30 * k), size * MANY), 0)
        for line in outlines(MARK):
            part = Image.new('1', im.size, 0)
            ImageDraw.Draw(part).polygon([(x * k, y * k) for x, y in line], fill=1)
            im = ImageChops.logical_xor(im, part)
        im = im.convert('L')
        return im.resize((round(30 * size / 32), size), Image.BOX)
    k = size / 24 * MANY
    im = Image.new('L', (size * MANY, size * MANY), 0)
    d, r = ImageDraw.Draw(im), 2.1 * k / 2
    for line in outlines(LINES[name]):
        pts = [(x * k, y * k) for x, y in line]
        for a, b in zip(pts, pts[1:]):
            d.line([a, b], fill=255, width=round(2 * r))
        for x, y in pts:
            d.ellipse([x - r, y - r, x + r, y + r], fill=255)
    return im.resize((size, size), Image.BOX)


def main():
    names, sizes = sorted(LINES) + ['mark'], []
    for size in SIZES:
        glyphs, rows, x, y = {}, [], 2, 2
        for i, n in enumerate(names):
            if size > 51 and n != 'mark':
                continue
            im = drawn(n, size)
            if x + im.width + 2 > 512:
                x, y = 2, y + size + 2
            glyphs[FIRST + i] = [x, y, im.width, im.height, 0, -im.height, im.width]
            rows.append((im, x, y))
            x += im.width + 2
        atlas = Image.new('L', (512, y + size + 2), 0)
        for im, gx, gy in rows:
            atlas.paste(im, (gx, gy))
        sizes.append({'size': size, 'ascent': size, 'descent': 0, 'atlasW': 512, 'atlasH': atlas.height, 'glyphs': glyphs,
                      'alpha': base64.b64encode(zlib.compress(atlas.tobytes(), 9)).decode('ascii')})
    key = hashlib.sha256(json.dumps(sizes).encode()).hexdigest()[:12]
    with open(os.path.join(OUT, 'fonts', 'icons.json'), 'w', encoding='ascii', newline='\n') as f:
        json.dump({'source': 'tools/salon_icons.py', 'cacheKey': key, 'sizes': sizes}, f, separators=(',', ':'))
        f.write('\n')
    with open(os.path.join(OUT, 'icons.json'), 'w', encoding='ascii', newline='\n') as f:
        json.dump({n: FIRST + i for i, n in enumerate(names)}, f, indent=1)
        f.write('\n')
    print('%d icons' % len(names))


if __name__ == '__main__':
    main()
