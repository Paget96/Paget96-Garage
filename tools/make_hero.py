#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
"""The opening picture of the README: docs/brand/hero.webp (it moves) and docs/brand/hero.png (its first frame).

    python tools/make_hero.py                 the film and the still
    python tools/make_hero.py --social        only docs/brand/social-preview.png (GitHub takes it by hand: Settings, Social preview)
    python tools/make_hero.py --draft [png]   one quick still, to look at a change (HERO_SS=2 for full care)
    HERO_FRAMES=<dir with NNNN.png> ...       use frames already drawn instead of drawing them again

What it shows: the wide iDrive screen as an object in a dark cabin at night, in a slim dark foot on the dashboard, the
cabin's light line under it, and in the screen Datalog's own Drift page while a slide is on: the frames the app draws
(node -r tools/carframe.js tools/datalog_preview.js --gifs, the whole 1920 x 720 screen, nothing cropped or drawn over).

How it is made: a small ray tracer in numpy, no 3D program and no picture from anyone else. Every ray from the camera
meets the screen's glass, its foot, the top of the dashboard (satin, it mirrors the screen), or the leather front of the
dashboard with its seams and the light line. The cabin is traced once. What the screen adds (its own picture, its mirror
image, its light on the dashboard) is linear in the screen's picture, so it is kept as a table of where each ray looks,
and every frame of the film is only looked up. Bloom is a blur of the light, then a soft shoulder and sRGB.
No BMW logo or artwork anywhere. Type: Inter (SIL Open Font License).

Needs node, numpy and Pillow, and the Inter fonts (apt: fonts-inter; or INTER_DIR=<folder with Inter*.otf/.ttf>).
"""
import glob
import math
import os
import subprocess
import sys
import tempfile
import shutil
from multiprocessing import Pool

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(ROOT, 'docs', 'brand')
W, H = 1600, 900
LIMIT = 4 * 1024 * 1024
# the film: from the Drift frames (25 a second) every STEP-th, N of them, the last FADE through a dark screen into the ones before the first
FIRST, STEP, N, FADE, FRAME_MS = 76, 1.25, 96, 12, 50
LED = (30, 80, 255)                  # the cabin's light line: Lights' Blue
TITLE, LINE = 'Paget96 Garage', 'Free apps for the BMW iDrive 7 and 8 screen'

f32 = np.float32


def lin(c):
    c = np.asarray(c, f32) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(f32)


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055)


def norm(v):
    v = np.asarray(v, np.float64)
    return v / np.linalg.norm(v)


# ---------------------------------------------------------------- small tools

def binom(a):
    """A 1 4 6 4 1 blur, both ways, edges held."""
    for ax in (0, 1):
        p = np.concatenate([np.take(a, [0, 0], ax), a, np.take(a, [-1, -1], ax)], ax)
        n = a.shape[ax]
        s = lambda k: np.take(p, range(k, k + n), ax)
        a = (s(0) + 4 * s(1) + 6 * s(2) + 4 * s(3) + s(4)) / 16
    return a.astype(f32)


def pyramid(img):
    lv = [img.astype(f32)]
    while min(lv[-1].shape[:2]) > 6:
        lv.append(binom(lv[-1])[::2, ::2])
    return lv


def bilinear(img, x, y):
    h, w = img.shape[:2]
    x = np.clip(x, 0, w - 1.001)
    y = np.clip(y, 0, h - 1.001)
    x0 = x.astype(np.int32)
    y0 = y.astype(np.int32)
    fx = (x - x0)[:, None].astype(f32)
    fy = (y - y0)[:, None].astype(f32)
    flat = img.reshape(-1, img.shape[2])
    i = y0 * w + x0
    return (flat[i] * (1 - fx) + flat[i + 1] * fx) * (1 - fy) + (flat[i + w] * (1 - fx) + flat[i + w + 1] * fx) * fy


def pyr_sample(lv, x, y, level):
    level = np.clip(level, 0, len(lv) - 1.001)
    out = np.zeros((x.size, 3), f32)
    l0 = level.astype(np.int32)
    fr = (level - l0)[:, None].astype(f32)
    for k in np.unique(l0):
        m = l0 == k
        s = 2.0 ** k
        a = bilinear(lv[k], x[m] / s, y[m] / s)
        b = bilinear(lv[k + 1], x[m] / (2 * s), y[m] / (2 * s))
        out[m] = a * (1 - fr[m]) + b * fr[m]
    return out


_rng = np.random.RandomState(96)
NOISE = _rng.rand(256, 256).astype(f32)


def vnoise(x, y):
    """Smooth value noise, 0..1."""
    x0 = np.floor(x)
    y0 = np.floor(y)
    fx = x - x0
    fy = y - y0
    fx = fx * fx * (3 - 2 * fx)
    fy = fy * fy * (3 - 2 * fy)
    xi = x0.astype(np.int64) & 255
    yi = y0.astype(np.int64) & 255
    x1 = (xi + 1) & 255
    y1 = (yi + 1) & 255
    return (NOISE[yi, xi] * (1 - fx) + NOISE[yi, x1] * fx) * (1 - fy) + (NOISE[y1, xi] * (1 - fx) + NOISE[y1, x1] * fx) * fy


def grain(x, s):
    """Leather: its height, 0..1 (cells of about 1.5 mm with finer ones on them)."""
    return 0.6 * vnoise(x * 6.5 + 11, s * 6.5 + 3) + 0.4 * vnoise(x * 15 + 40, s * 15 + 70)


def fft_blur(img, sigma):
    """A Gaussian blur of an H x W x 3 picture, edges mirrored."""
    sy, sx = (sigma, sigma) if np.isscalar(sigma) else sigma
    pad = int(min(max(sy, sx) * 3 + 2, min(img.shape[:2]) - 1))
    p = np.pad(img, ((pad, pad), (pad, pad), (0, 0)), mode='reflect')
    fy = np.fft.fftfreq(p.shape[0])[:, None]
    fx = np.fft.rfftfreq(p.shape[1])[None, :]
    k = np.exp(-2 * math.pi ** 2 * ((sy * fy) ** 2 + (sx * fx) ** 2))
    out = np.empty_like(p)
    for c in range(3):
        out[:, :, c] = np.fft.irfft2(np.fft.rfft2(p[:, :, c]) * k, s=p.shape[:2])
    return out[pad:-pad, pad:-pad]


# ---------------------------------------------------------------- the scene, in cm (x right, y up, z to the viewer)

EYE = np.array([11.0, 9.5, 58.0])
LOOK = np.array([-0.4, 5.0, 0.0])
FOCAL = 2620.0                       # px at 1600 wide
CENTRE = (0.5, 0.300)                # where LOOK lands in the picture
FWD = norm(LOOK - EYE)
RIGHT = norm(np.cross(FWD, [0, 1, 0]))
UPV = np.cross(RIGHT, FWD)

# the screen: 8 : 3 glass, a thin black border, 1 cm deep, leaning back a little
DW, DH = 12.25, 12.25 * 720 / 1920   # half the lit area
BZ_X, BZ_Y, SLAB_T, SLAB_R = 0.80, 0.70, 0.95, 0.9
HW, HH = DW + BZ_X, DH + BZ_Y
TILT = math.radians(7.0)
UX = np.array([1.0, 0, 0])
UY = np.array([0, math.cos(TILT), -math.sin(TILT)])
NS = np.array([0, math.sin(TILT), math.cos(TILT)])
CS = np.array([0.0, HH * math.cos(TILT) + 0.25, 0.0])
TEXEL = 1920 / (2 * DW)              # screen px per cm
PADT = 160                           # black around the screen's picture, for its mirror image
# its foot: a slim dark bar the glass stands in, a little wider and proud of it
FOOT_Z, FOOT_HW, FOOT_HH, FOOT_R = 0.50, HW + 0.50, 0.62, 0.22
FOOT_V = -HH - FOOT_HH + 0.42        # its middle, in the screen's own up direction: it holds the lower 4 mm of the border
GX, GY = 6, 2                        # the screen as a lamp: patches of its own light

# the dashboard: its top to z = ZF, then the leather front rolls down; the light line; the leather below
ZF, ZFAR, ROLL = 3.6, -46.0, 1.15
Y_PAD, STRIP_H, BEAD_H = -1.85, 0.24, 0.22


def profile():
    """The front of the dashboard as pieces of a line in (z, y), top down: [name, points, normals, s0]."""
    pieces = []
    arc = [(ZF + ROLL * math.cos(a), -ROLL + ROLL * math.sin(a)) for a in np.linspace(math.pi / 2, 0, 10)]
    zp = ZF + ROLL + 0.16
    pieces.append(['pad', arc + [(zp, Y_PAD)]])
    pieces.append(['strip', [(zp, Y_PAD), (zp, Y_PAD - STRIP_H)]])
    pieces.append(['bead', [(zp, Y_PAD - STRIP_H), (zp - 0.04, Y_PAD - STRIP_H - BEAD_H)]])
    y0 = Y_PAD - STRIP_H - BEAD_H
    pieces.append(['lower', [(zp - 0.04 - 0.02 * (y0 - y) ** 1.9, y) for y in np.linspace(y0, -24, 18)]])
    out, s = [], 0.0
    for name, pts in pieces:
        p = np.array(pts, np.float64)
        tan = np.gradient(p, axis=0)
        tan /= np.linalg.norm(tan, axis=1)[:, None]
        nrm = np.stack([-tan[:, 1], tan[:, 0]], 1)        # (nz, ny): faces the viewer
        seg = np.linalg.norm(np.diff(p, axis=0), axis=1)
        out.append([name, p, nrm, s + np.concatenate([[0], np.cumsum(seg)])])
        s += seg.sum()
    return out


PROFILE = profile()
PAD_LEN = PROFILE[0][3][-1]
SEAMS = [PAD_LEN - 0.80, PAD_LEN - 0.46]                  # two rows of stitches on the pad, cm along the profile
LIGHT = np.array([PROFILE[1][1][0][0] + 0.30, Y_PAD - STRIP_H / 2])   # the light line, (z, y), a little proud


def sd_round(u, v, hw, hh, r):
    qx = np.abs(u) - (hw - r)
    qy = np.abs(v) - (hh - r)
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r


def backdrop(ss):
    """Night through the windscreen, far and out of focus: twice the picture's height, so mirrored rays find something above it."""
    w, h = W, 2 * H
    rng = np.random.RandomState(11)
    yy, xx = np.mgrid[0:h, 0:w].astype(f32)
    img = np.zeros((h, w, 3), f32)
    img += (np.array([0.0010, 0.0014, 0.0030], f32) * np.clip(1.15 - (yy / h), 0, 1)[..., None] ** 2)
    pal = [(1.0, 0.58, 0.26), (1.0, 0.68, 0.40), (0.90, 0.94, 1.0), (1.0, 0.74, 0.50), (0.80, 0.88, 1.0), (1.0, 0.25, 0.16)]
    for i in range(30):
        cx = rng.uniform(-40, w + 40)
        cy = H + rng.normal(10, 60)
        r = rng.uniform(13, 18)
        col = np.array(pal[rng.randint(len(pal))], f32) * rng.uniform(0.003, 0.016)
        x0, x1, y0, y1 = int(max(0, cx - r - 3)), int(min(w, cx + r + 3)), int(max(0, cy - r - 3)), int(min(h, cy + r + 3))
        if x1 <= x0 or y1 <= y0:
            continue
        dd = np.hypot(xx[y0:y1, x0:x1] - cx, yy[y0:y1, x0:x1] - cy)
        img[y0:y1, x0:x1] += np.clip((r - dd) / 6.0, 0, 1)[..., None] * col
    img = fft_blur(img, 3.0)
    soft = fft_blur(img, (26, 7))
    if ss > 1:
        up = lambda a: np.repeat(np.repeat(a, ss, 0), ss, 1)
        return up(img), up(soft)
    return img, soft


class Rig:
    """The cabin traced once: the light that never changes, and where every ray looks into the screen's picture."""

    def __init__(self, ss):
        self.ss = ss
        self.w, self.h = W * ss, H * ss
        self.f = FOCAL * ss
        self.cx, self.cy = self.w * CENTRE[0], self.h * CENTRE[1]
        led = lin(LED)
        self.led = led / max(led.max(), 1e-6)
        self.bg, self.bg_soft = backdrop(ss)
        self.lamps = []
        for gy in range(GY):
            for gx in range(GX):
                u = -DW + (gx + 0.5) * (2 * DW / GX)
                v = DH - (gy + 0.5) * (2 * DH / GY)
                self.lamps.append((CS + u * UX + v * UY, (2 * DW / GX) * (2 * DH / GY)))
        self.G = np.zeros((W * H, GX * GY), f32)          # the screen's light on matt things, per lamp, at the picture's size
        self.direct, self.mirror = [], []                # [index, x, y, weight] and [index, x, y, level, weight] into the screen's picture
        step = 80 * ss
        img = np.concatenate([self.band(y, min(self.h, y + step)) for y in range(0, self.h, step)], 0)
        if ss > 1:
            img = img.reshape(H, ss, W, ss, 3).mean((1, 3))
        self.still = bloom(img, ((2.0, 0.055), (6, 0.045), (20, 0.04), (60, 0.034), (170, 0.028)))
        self.direct = [np.concatenate([b[k] for b in self.direct]) for k in range(4)]
        self.mirror = [np.concatenate([b[k] for b in self.mirror]) for k in range(5)]
        self.G = self.G.reshape(H, W, GX * GY)

    # ---- what the screen adds, kept for later
    def spill(self, idx, P, N, wgt):
        """The screen's light on a matt point: for each of its patches how much arrives, times wgt."""
        fin = (idx // self.w // self.ss) * W + (idx % self.w) // self.ss
        for k, (S, area) in enumerate(self.lamps):
            L = S - P
            r2 = (L * L).sum(1)
            Ln = L / np.sqrt(r2)[:, None]
            g = np.maximum((Ln * N).sum(1), 0) * np.maximum(-(Ln @ NS), 0) * area / (math.pi * r2 + 4)
            self.G[:, k] += np.bincount(fin, weights=g * wgt / self.ss ** 2, minlength=W * H).astype(f32)

    def mirrored(self, idx, P, R, rough, wgt):
        """A mirrored ray into the screen's glass: kept, and how much of the slab it met comes back."""
        dn = R @ NS
        t = ((CS - P) @ NS) / np.where(np.abs(dn) < 1e-6, 1e-6, dn)
        ok = (t > 0) & (dn < 0)
        Q = P + R * t[:, None] - CS
        u = Q @ UX
        v = Q @ UY
        blur = 0.015 + rough * np.maximum(t, 0)
        level = np.log2(np.maximum(blur * TEXEL, 1))
        x = (u + DW) * TEXEL - 0.5 + PADT
        y = (DH - v) * TEXEL - 0.5 + PADT
        reach = (2.0 ** level) * 2 + PADT
        keep = ok & (wgt > 1e-5) & (x > -reach) & (x < 1920 + PADT + reach) & (y > -reach) & (y < 720 + PADT + reach)
        self.mirror.append((idx[keep], x[keep].astype(f32), y[keep].astype(f32), level[keep].astype(f32), (wgt * np.ones(len(P)))[keep].astype(f32)))
        return (np.clip(0.5 - sd_round(u, v, HW, HH, SLAB_R) / np.maximum(blur * 2, 0.05), 0, 1) * ok).astype(f32)

    def env(self, R):
        """The night outside, for a mirrored ray."""
        z = R @ FWD
        ok = z > 0.05
        z = np.where(ok, z, 1)
        x = self.cx + self.f * (R @ RIGHT) / z
        y = self.cy - self.f * (R @ UPV) / z + self.h          # the backdrop starts one picture above
        return bilinear(self.bg_soft, x, y) * ok[:, None]

    def from_line(self, z, y, nz, ny):
        """The light line on a point of the dashboard's front: a long thin lamp, so 1 / distance."""
        lz, ly = LIGHT[0] - z, LIGHT[1] - y
        d = np.hypot(lz, ly)
        c = (lz * nz + ly * ny) / np.maximum(d, 1e-4)
        return (np.clip((c + 0.55) / 1.55, 0, 1) / (d + 0.25) ** 1.05).astype(f32)

    # ---- one band of rays
    def band(self, y0, y1):
        ss, w = self.ss, self.w
        px = np.arange(w, dtype=np.float64) + 0.5
        py = np.arange(y0, y1, dtype=np.float64) + 0.5
        gx, gy = np.meshgrid(px, py)
        gx = gx.ravel()
        gy = gy.ravel()
        D = FWD[None, :] * self.f + RIGHT[None, :] * (gx - self.cx)[:, None] + UPV[None, :] * (self.cy - gy)[:, None]
        D /= np.linalg.norm(D, axis=1)[:, None]
        n = D.shape[0]
        pix = np.arange(n, dtype=np.int64) + y0 * w
        col = np.zeros((n, 3), f32)

        # --- what each ray meets, the screen and its foot left out
        tbest = np.full(n, 1e9)
        kind = np.zeros(n, np.int8)                 # 0 night, 1 top, 2.. the front's pieces
        seg_a = np.zeros(n)
        seg_i = np.zeros(n, np.int32)
        down = D[:, 1] < -1e-6
        t = np.where(down, -EYE[1] / np.where(down, D[:, 1], -1), 1e9)
        z = EYE[2] + t * D[:, 2]
        ok = down & (z <= ZF) & (z >= ZFAR)
        tbest[ok] = t[ok]
        kind[ok] = 1
        for pi, (name, pts, nrm, sacc) in enumerate(PROFILE):
            for i in range(len(pts) - 1):
                z0, yy0 = pts[i]
                ez, ey = pts[i + 1] - pts[i]
                L2 = ez * ez + ey * ey
                nz, ny = -ey, ez
                dn = D[:, 1] * ny + D[:, 2] * nz
                tt = ((yy0 - EYE[1]) * ny + (z0 - EYE[2]) * nz) / np.where(np.abs(dn) < 1e-9, 1e-9, dn)
                a = ((EYE[2] + tt * D[:, 2] - z0) * ez + (EYE[1] + tt * D[:, 1] - yy0) * ey) / L2
                ok = (dn < 0) & (tt > 0) & (a >= 0) & (a <= 1) & (tt < tbest)
                tbest[ok] = tt[ok]
                kind[ok] = 2 + pi
                seg_a[ok] = a[ok]
                seg_i[ok] = i

        # --- a plate standing parallel to the glass: the slab, and the foot before it
        def plate(front_at, back_at, vmid, hw, hh, r):
            dn = D @ NS
            tf = ((CS + front_at * NS - EYE) @ NS) / dn
            Pf = EYE + D * tf[:, None] - CS
            u, v = Pf @ UX, Pf @ UY
            sdf = sd_round(u, v - vmid, hw, hh, r)
            tb = ((CS + back_at * NS - EYE) @ NS) / dn
            Pb = EYE + D * tb[:, None] - CS
            sdb = sd_round(Pb @ UX, Pb @ UY - vmid, hw, hh, r)
            fr = np.clip(sdf / np.maximum(sdf - sdb, 1e-6), 0, 1)       # how deep along the side wall
            tt = np.where(sdf < 0, tf, tf + fr * (tb - tf))
            cover = np.clip(0.5 - np.minimum(sdf, sdb) / (tf / self.f), 0, 1)
            cover[tt > tbest] = 0
            return u, v, sdf, fr, tf, cover

        uf, vf, sdf, fr, tf, cover = plate(0, -SLAB_T, 0, HW, HH, SLAB_R)
        fu, fv, fsd, ffr, ftf, fcover = plate(FOOT_Z, -SLAB_T - 0.5, FOOT_V, FOOT_HW, FOOT_HH, FOOT_R)
        cover = cover.astype(f32)
        fcover = fcover.astype(f32)
        pxw = tf / self.f
        front = sdf < 0
        open_ = (1 - cover) * (1 - fcover)           # how much of the cabin behind shows in this pixel
        rest = open_ > 0

        # --- the night
        m = rest & (kind == 0)
        if m.any():
            col[m] = self.bg[(gy[m] + self.h).astype(np.int32), gx[m].astype(np.int32)]

        # --- the dashboard's top: satin black, it mirrors the screen and the night
        m = rest & (kind == 1)
        if m.any():
            d = D[m]
            P = EYE + d * tbest[m][:, None]
            g1 = vnoise(P[:, 0] * 9, P[:, 2] * 9)
            g2 = vnoise(P[:, 0] * 23 + 5, P[:, 2] * 23 + 9)
            N = np.stack([(g1 - 0.5) * 0.030, np.ones(len(P)), (g2 - 0.5) * 0.030], 1)
            N /= np.linalg.norm(N, axis=1)[:, None]
            R = d - 2 * (d * N).sum(1)[:, None] * N
            cosv = np.clip(-(d * N).sum(1), 0, 1)
            F = 0.045 + 0.955 * (1 - cosv) ** 5
            # far back it fades into the night
            far = np.clip((P[:, 2] - ZFAR) / 14, 0, 1)
            hit = self.mirrored(pix[m], P, R, 0.024, F * 1.25 * far * open_[m])
            sky = self.env(R) * (1 - hit[:, None])
            matt = 0.052 * (0.8 + 0.4 * g2)
            up = np.tile(np.array([0.0, 1.0, 0.0]), (len(P), 1))
            self.spill(pix[m], P, up, matt * 55 * far * open_[m])
            col[m] = ((F * 1.25)[:, None].astype(f32) * sky * 2.0 + (matt * 0.0015)[:, None].astype(f32)) * far[:, None].astype(f32)

        # --- the dashboard's front
        for pi, (name, pts, nrm, sacc) in enumerate(PROFILE):
            m = rest & (kind == 2 + pi)
            if not m.any():
                continue
            d = D[m]
            a = seg_a[m]
            i = seg_i[m]
            P = EYE + d * tbest[m][:, None]
            n2 = nrm[i] * (1 - a)[:, None] + nrm[i + 1] * a[:, None]
            n2 /= np.linalg.norm(n2, axis=1)[:, None]
            s = sacc[i] * (1 - a) + sacc[i + 1] * a
            x = P[:, 0]
            N = np.stack([np.zeros(len(P)), n2[:, 1], n2[:, 0]], 1)
            T = np.stack([np.zeros(len(P)), -n2[:, 0], n2[:, 1]], 1)     # down the profile
            if name == 'strip':
                k = (s - sacc[0]) / STRIP_H
                col[m] = self.led * (11.0 * (0.55 + 0.45 * np.sin(math.pi * np.clip(k, 0, 1)))[:, None]).astype(f32)
                continue
            line = self.from_line(P[:, 2], P[:, 1], n2[:, 0], n2[:, 1])
            if name == 'bead':
                k = np.clip((s - sacc[0]) / BEAD_H, 0, 1)
                glint = np.exp(-k / 0.22) * 0.9 + np.exp(-((k - 0.78) / 0.10) ** 2) * 0.10
                col[m] = self.led * glint[:, None].astype(f32) * 0.55 + np.array([0.004, 0.004, 0.005], f32) + (np.exp(-((k - 0.78) / 0.10) ** 2) * 0.012)[:, None].astype(f32)
                continue
            # leather: its grain as a bump, lit along the surface by the line, so the grain shows
            e = 0.012
            h0 = grain(x, s)
            bx = (grain(x + e, s) - h0) / e
            bs = (grain(x, s + e) - h0) / e
            Nb = N - 0.045 * (bx[:, None] * UX[None, :] + bs[:, None] * T)
            Nb /= np.linalg.norm(Nb, axis=1)[:, None]
            lz, ly = LIGHT[0] - P[:, 2], LIGHT[1] - P[:, 1]
            dl = np.hypot(lz, ly)
            tiltl = ((lz * (Nb[:, 2] - n2[:, 0]) + ly * (Nb[:, 1] - n2[:, 1])) / np.maximum(dl, 1e-4))
            lit = line * np.clip(1 + 5.5 * tiltl, 0.25, 2.2).astype(f32)
            tone = 0.86 + 0.28 * h0
            alb = np.array([0.060, 0.058, 0.062], f32) * tone[:, None].astype(f32)
            base = alb * (self.led * (lit * 2.0)[:, None] + 0.0012)
            gain = np.ones(len(P))                       # what the seams and the fall into the dark do to the screen's light too
            R = d - 2 * (d * Nb).sum(1)[:, None] * Nb
            cosv = np.clip(-(d * Nb).sum(1), 0, 1)
            F = 0.04 + 0.96 * (1 - cosv) ** 5
            if name == 'pad':
                foot = (tbest[m] / self.f)
                for seam in SEAMS:
                    ds = s - seam
                    per = 0.62
                    q = x / per - np.floor(x / per) - 0.5
                    # the leather pulled in along the seam
                    pull = 1 - 0.42 * np.exp(-(ds / 0.085) ** 2)
                    base *= pull[:, None].astype(f32)
                    gain *= pull
                    half, thick = 0.33 * per, 0.050
                    cap = np.hypot(np.maximum(np.abs(q * per) - half, 0), ds - 0.035 * q * 2) - thick
                    th = np.clip(0.5 - cap / np.maximum(foot, 1e-4), 0, 1)
                    round_ = np.clip(1 - ((ds - 0.07 * q) / thick) ** 2, 0, 1) ** 0.5
                    thread = np.array([0.46, 0.46, 0.47], f32) * (self.led * (line * 0.85 * (0.45 + 0.75 * round_))[:, None] + 0.004)
                    base = base * (1 - th[:, None]).astype(f32) + thread.astype(f32) * th[:, None].astype(f32)
            if name == 'lower':
                fall = np.clip(1 - (s - sacc[0]) / 15, 0, 1) ** 1.6
                base *= fall[:, None].astype(f32)
                gain *= fall
            self.spill(pix[m], P, Nb, 0.060 * tone * 50 * gain * open_[m])
            self.mirrored(pix[m], P, R, 0.42, F * 0.55 * gain * open_[m])   # a soft sheen of the screen on the roll
            col[m] = base

        # --- the slab: glass over the lit area and its black border, dark metal sides
        m = cover > 0
        if m.any():
            sc = np.zeros((m.sum(), 3), f32)
            u, v, d = uf[m], vf[m], D[m]
            isf = front[m]
            lit = np.clip(0.5 - sd_round(u, v, DW, DH, 0.10) / pxw[m], 0, 1) * isf
            on = lit > 0
            self.direct.append((pix[m][on], ((u + DW) * TEXEL - 0.5)[on].astype(f32), ((DH - v) * TEXEL - 0.5)[on].astype(f32), (lit * cover[m] * (1 - fcover[m]))[on].astype(f32)))
            sc += np.array([0.0016, 0.0017, 0.0019], f32) * isf[:, None]
            # the glass: the night in it, hardly there, and a hairline along the rim
            Rg = d - 2 * (d @ NS)[:, None] * NS[None, :]
            cosv = np.clip(-(d @ NS), 0, 1)
            Fg = (0.04 + 0.96 * (1 - cosv) ** 5)[:, None].astype(f32)
            sc += Fg * self.env(Rg) * 1.2 * isf[:, None]
            rim = np.exp(-((sdf[m] + 0.03) / 0.02) ** 2) * (0.35 + 0.65 * np.clip((v + HH) / (2 * HH), 0, 1))
            sc += (rim * isf)[:, None].astype(f32) * np.array([0.030, 0.036, 0.050], f32)
            side = ~isf
            k = fr[m]
            wall = 0.006 + 0.050 * np.exp(-(k / 0.16) ** 2) + 0.010 * np.exp(-((k - 0.55) / 0.3) ** 2)
            sc += (wall * side)[:, None].astype(f32) * np.array([0.50, 0.60, 0.85], f32)
            c = cover[m][:, None]
            col[m] = col[m] * (1 - c) + sc * c

        # --- the foot: dark brushed metal, its top edge lit by the screen above it
        m = fcover > 0
        if m.any():
            d = D[m]
            u, v = fu[m], fv[m] - FOOT_V
            isf = fsd[m] < 0
            brush = vnoise(u * 2.0, v * 60.0) * 0.5 + vnoise(u * 7.0 + 3, v * 140.0) * 0.5
            face = (0.0045 + 0.004 * brush) * (0.55 + 0.45 * np.clip((v + FOOT_HH) / (2 * FOOT_HH), 0, 1))
            edge = np.exp(-((fsd[m] + 0.035) / 0.025) ** 2) * np.clip(v / FOOT_HH, 0, 1)
            sc = (face * isf)[:, None].astype(f32) * np.array([0.9, 0.95, 1.1], f32) + (edge * isf)[:, None].astype(f32) * np.array([0.020, 0.024, 0.034], f32)
            top = (~isf) & (fv[m] - FOOT_V > 0)
            sc += (top * 0.004)[:, None].astype(f32)
            P = EYE + d * ftf[m][:, None]
            Nt = np.tile(norm(UY * 0.94 + NS * 0.34), (len(P), 1))
            R = d - 2 * (d * Nt).sum(1)[:, None] * Nt
            self.mirrored(pix[m], P, R, 0.16, (top * 0.60 + edge * isf * 0.45) * fcover[m])
            self.spill(pix[m], P, np.tile(NS, (len(P), 1)), 0.0 * fcover[m])
            c = fcover[m][:, None]
            col[m] = col[m] * (1 - c) + sc * c
        return col.reshape(y1 - y0, w, 3)

    # ---- one frame of the film
    def frame(self, png):
        """The light the screen adds with this picture in it (the picture's size, linear), bloom and all."""
        tex = lin(np.asarray(Image.open(png).convert('RGB')))
        if tex.shape[:2] != (720, 1920):
            sys.exit('not the whole 1920 x 720 screen: ' + png)
        buf = np.zeros((self.w * self.h, 3), f32)
        idx, x, y, wgt = self.direct
        buf[idx] += bilinear(tex, x, y) * wgt[:, None]
        padded = np.zeros((720 + 2 * PADT, 1920 + 2 * PADT, 3), f32)
        padded[PADT:-PADT, PADT:-PADT] = tex
        idx, x, y, level, wgt = self.mirror
        np.add.at(buf, idx, pyr_sample(pyramid(padded), x, y, level) * wgt[:, None])
        img = buf.reshape(H, self.ss, W, self.ss, 3).mean((1, 3)) if self.ss > 1 else buf.reshape(H, W, 3)
        lamps = np.stack([tex[gy * 720 // GY:(gy + 1) * 720 // GY, gx * 1920 // GX:(gx + 1) * 1920 // GX].reshape(-1, 3).mean(0) for gy in range(GY) for gx in range(GX)])
        img += self.G @ lamps
        # the screen is a clean picture: a little glow round the bright things, no veil over the dark ones
        return self.still + bloom(img, ((1.6, 0.030), (5, 0.022), (18, 0.016), (60, 0.012)))


def bloom(img, scales):
    """Light that spreads in the lens and the cabin's air: the picture plus wider and wider blurs of itself."""
    out = img.copy()
    for sigma, wgt in scales:
        out += fft_blur(img, sigma) * wgt
    return out


def font(names, size):
    dirs = [os.environ.get('INTER_DIR', ''), '/usr/share/fonts/opentype/inter', '/usr/share/fonts/truetype/inter', os.path.expanduser('~/.fonts'), 'C:/Windows/Fonts', '/Library/Fonts']
    for d in dirs:
        for n in names:
            for ext in ('.otf', '.ttf'):
                p = os.path.join(d, n + ext)
                if d and os.path.exists(p):
                    return ImageFont.truetype(p, size)
    sys.exit('Inter is missing (apt install fonts-inter, or INTER_DIR=<folder>): ' + ', '.join(names))


def overlay(k=1, up=0):
    """The name and the line under it, as coverage 0..1, at the picture's size; `k` smaller, `up` pixels higher for the social preview."""
    S = 3
    im = Image.new('L', (W * S, H * S), 0)
    d = ImageDraw.Draw(im)
    f1 = font(['InterDisplay-SemiBold', 'Inter-SemiBold'], int(100 * k * S))
    f2 = font(['Inter-Regular'], int(35 * k * S))
    base = H - 60 - up
    x, y = 96 * S, (base - 62 * k) * S
    # tight tracking for the big name, as Inter Display wants at this size
    for ch in TITLE:
        d.text((x, y), ch, font=f1, fill=255, anchor='ls')
        x += f1.getlength(ch) - 1.6 * k * S
    d.text((99 * S, base * S), LINE, font=f2, fill=190, anchor='ls')
    return np.asarray(im.resize((W, H), Image.LANCZOS), f32) / 255


def corners(radius=34):
    yy, xx = np.mgrid[0:H, 0:W].astype(f32) + 0.5
    return np.clip(0.5 - sd_round(xx - W / 2, yy - H / 2, W / 2, H / 2, radius), 0, 1)


class Finish:
    def __init__(self, k=1, up=0):
        yy, xx = np.mgrid[0:H, 0:W].astype(f32)
        r2 = ((xx - W * 0.5) / (W * 0.66)) ** 2 + ((yy - H * 0.45) / (H * 0.86)) ** 2
        self.vig = (1 - 0.30 * np.clip(r2 - 0.25, 0, 1.6) ** 1.3)[..., None]
        self.text = overlay(k, up)
        self.shadow = fft_blur(np.repeat(self.text[..., None], 3, 2), 9)[..., 0]
        self.alpha = (corners() * 255 + 0.5).astype(np.uint8)
        rng = np.random.RandomState(5)
        self.dither = (rng.rand(H, W, 1) + rng.rand(H, W, 1) - 1).astype(f32) / 255 * 0.9

    def __call__(self, hdr):
        x = hdr * self.vig
        x = x * (1 - 0.55 * np.clip(self.shadow * 1.6, 0, 1))[..., None]
        x = np.where(x <= 0.92, x, 0.92 + 0.08 * (1 - np.exp(-(x - 0.92) / 0.08)))
        t = self.text[..., None]
        x = x * (1 - t) + np.array([0.93, 0.95, 0.98], f32) * t
        rgb = np.clip(srgb(x) + self.dither, 0, 1)
        return Image.fromarray(np.dstack([(rgb * 255 + 0.5).astype(np.uint8), self.alpha]), 'RGBA')


def drift_frames(tmp):
    """The Drift page's own frames, 25 a second: drawn now, or the folder HERO_FRAMES names."""
    have = os.environ.get('HERO_FRAMES')
    if not have:
        subprocess.run(['node', '-r', os.path.join(ROOT, 'tools', 'carframe.js'), os.path.join(ROOT, 'tools', 'datalog_preview.js'), '--gifs', tmp], check=True, stdout=subprocess.DEVNULL)
        have = os.path.join(tmp, 'drift')
    files = sorted(glob.glob(os.path.join(have, '*.png')))
    need = FIRST + int(N * STEP) + 1
    if len(files) < need or FIRST - FADE * STEP < 0:
        sys.exit('%d frames in %s, the film needs %d' % (len(files), have, need))
    return files


RIG = FIN = None


def one(job):
    """A frame of the film: the picture at `a`, its light at k of the full (the loop's seam goes through a dark screen `b`)."""
    a, b, k = job
    hdr = RIG.frame(a)
    if k < 1:
        hdr = hdr * k + RIG.frame(b) * (1 - k)
    return np.asarray(FIN(hdr)).tobytes()


def social(frame):
    """docs/brand/social-preview.png, 1280 x 640, GitHub's size: the same picture less its lowest strip, the name set smaller above it."""
    im = Finish(0.72, 68)(RIG.frame(frame)).convert('RGB').crop((0, 0, W, 800)).resize((1280, 640), Image.LANCZOS)
    im.save(os.path.join(OUT, 'social-preview.png'), optimize=True)


def main(argv):
    global RIG, FIN
    draft = '--draft' in argv
    tmp = tempfile.mkdtemp(prefix='hero')
    try:
        files = drift_frames(tmp)
        src = lambda i: files[FIRST + int(round(i * STEP))]
        FIN = Finish()
        if draft:
            rest = argv[argv.index('--draft') + 1:]
            out = rest[0] if rest else os.path.join(tempfile.gettempdir(), 'hero-draft.png')
            RIG = Rig(int(os.environ.get('HERO_SS', '1')))
            FIN(RIG.frame(src(int(os.environ.get('HERO_AT', '0'))))).save(out)
            print(out)
            return
        RIG = Rig(2)
        social(src(12))
        if '--social' in argv:
            return
        jobs = []
        dark = os.path.join(tmp, 'dark.png')
        Image.new('RGB', (1920, 720)).save(dark)
        for i in range(N):
            j = i - (N - FADE)                   # the last FADE frames: the screen goes dark, and comes back on the ones just before the first
            p = 1 if j < 0 else abs((j + 0.5) / (FADE / 2) - 1)
            jobs.append((src(i if j < FADE / 2 else j - FADE), dark, p * p * (3 - 2 * p)))
        with Pool(4) as pool:                    # forked: every worker reads the one rig
            frames = [Image.frombytes('RGBA', (W, H), b) for b in pool.imap(one, jobs, chunksize=2)]
        os.makedirs(OUT, exist_ok=True)
        frames[0].save(os.path.join(OUT, 'hero.png'), optimize=True)
        film = os.path.join(OUT, 'hero.webp')
        for quality in (88, 84, 80, 76, 72):
            frames[0].save(film, save_all=True, append_images=frames[1:], duration=FRAME_MS, loop=0, quality=quality, method=4)
            size = os.path.getsize(film)
            print('docs/brand/hero.webp: %d frames, quality %d, %.2f MB' % (len(frames), quality, size / 1048576))
            if size <= LIMIT:
                break
        else:
            sys.exit('over 4 MB: a shorter or calmer film')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main(sys.argv[1:])
