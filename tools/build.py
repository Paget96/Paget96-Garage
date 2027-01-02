#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
"""Build Paget96 Garage apps with the vendored upstream kit.

    python tools/build.py <app id> [...] [--language xx] [--preview-only]

Upstream's kit/tools/build.py finds kit/, apps/, dist/ and oap-sdk/ next to itself, so this
stages a tree it understands in .stage/ and runs it there:

    .stage/kit       -> kit                     (symlink, or a copy where links are refused)
    .stage/apps/<id>    copy of apps/<id> plus lib/*.js as garage_*.js (LIB)
    .stage/oap-sdk   -> oap-sdk                     (the MGU Store places the SDK there)
    .stage/dist      -> dist                        (the .tgz lands in dist/<id>@<version>.tgz)

The MGU Store runs this on the head unit (Python 3.12, mgu-repo.json); it works the same on a PC.
"""
import json
import os
import shutil
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
STAGE = os.path.join(ROOT, '.stage')
# Files the PC's own system leaves in folders, never part of an app (mgu-store PR 123's idea): Windows' thumbnail
# cache and folder settings (builds run on Windows), macOS's Finder data and the ._ AppleDouble files it writes on
# shared or FAT drives. They went into the package with everything else beside main.js; kit/tools/build.py drops
# the same names from the archives, for its own runtime folders.
OS_JUNK = ('thumbs.db', 'ehthumbs.db', 'desktop.ini', '.ds_store')


def os_junk(name):
    n = name.lower()
    return n in OS_JUNK or name.startswith('._')


def stage_ignore(folder, names):
    """copytree's ignore for an app folder: README.md (docs, never shipped) and OS junk, at any depth."""
    return set(n for n in names if os_junk(n) or n == 'README.md')


LIB = {'ui.js': 'garage_ui.js', 'engine.js': 'garage_engine.js', 'render.js': 'garage_render.js', 'qr.js': 'garage_qr.js', 'report.js': 'garage_report.js', 'cartime.js': 'garage_time.js', 'car3d.js': 'garage_car3d.js', 'warmup.js': 'garage_warmup.js', 'tile_art_data.js': 'garage_tile_art.js', 'paints.js': 'garage_paints.js', 'live.js': 'garage_live.js', 'units.js': 'garage_units.js', 'clip.js': 'garage_clip.js', 'bus.js': 'garage_bus.js', 'reads.js': 'garage_reads.js', 'volts.js': 'garage_volts.js', 'gearoil.js': 'garage_gearoil.js', 'ice.js': 'garage_ice.js', 'drivemode.js': 'garage_drivemode.js', 'ambient.js': 'garage_ambient.js', 'uplink.js': 'garage_uplink.js', 'sound.js': 'garage_sound.js', 'shiftband.js': 'garage_shiftband.js', 'lastminute.js': 'garage_lastminute.js', 'jpeg.js': 'garage_jpeg.js', 'guard.js': 'garage_guard.js', 'regenshare.js': 'garage_regenshare.js', 'battshare.js': 'garage_battshare.js', 'placeshare.js': 'garage_placeshare.js', 'turnside.js': 'garage_turnside.js', 'pin.js': 'garage_pin.js', 'wheelkey.js': 'garage_wheelkey.js', 'keypage.js': 'garage_keypage.js', 'buttons.js': 'garage_buttons.js', 'flapshare.js': 'garage_flapshare.js', 'logshare.js': 'garage_logshare.js', 'news.js': 'garage_news.js', 'salonapp.js': 'garage_salon.js'}


def with_buttons(spec):
    """app.json "buttons" (lib/buttons.js) as the kit's own "_find" rules, from lib/buttons.json: true the interfaces
    named there, "all" every interface of the unit with a field named like a button as well."""
    want = spec.pop('buttons', None)
    if not want:
        return spec
    with open(os.path.join(ROOT, 'lib', 'buttons.json'), encoding='utf-8') as f:
        b = json.load(f)
    signals = spec.setdefault('signals', {})
    for iface, names in b['find'].items():
        signals.setdefault(iface, {'_optional': b['why']})['_find'] = {'names': names, 'mode': 's'}
    if want == 'all':
        spec['findAny'] = b['any']
    return spec


def with_salon(spec, dst):
    """app.json "salon": {"objects": [...], "rooms": "tg"}: the look library (salon/) goes along with the app, with only the
    objects and rooms it draws."""
    want = spec.pop('salon', None)
    if not want:
        return spec
    src = os.path.join(ROOT, 'salon')
    keep = {'objects': tuple(o + '_' for o in want['objects']), 'rooms': tuple(want['rooms'])}
    for part, names in keep.items():
        for n in names:
            if not any(f.startswith(n) for f in os.listdir(os.path.join(src, part))):
                sys.exit('salon/%s has no %s' % (part, n.rstrip('_')))

    def leave(folder, names):
        k = keep.get(os.path.relpath(folder, src))
        # the licences stay with what they are for (fonts/OFL-*.txt, LICENSE)
        return set(n for n in names if os_junk(n) or n == 'README.md' or (k and not n.startswith(k)))
    shutil.copytree(src, os.path.join(dst, 'salon'), ignore=leave)
    return spec


def link(src, dst):
    if os.path.lexists(dst):
        if os.path.islink(dst) or os.path.isfile(dst):
            os.remove(dst)
        else:
            shutil.rmtree(dst)
    try:
        os.symlink(src, dst, target_is_directory=os.path.isdir(src))
    except OSError:
        if os.path.isdir(src):
            shutil.copytree(src, dst)
        else:
            shutil.copy(src, dst)


def stage(ids):
    os.makedirs(os.path.join(STAGE, 'apps'), exist_ok=True)
    os.makedirs(os.path.join(ROOT, 'dist'), exist_ok=True)
    os.makedirs(os.path.join(ROOT, 'oap-sdk'), exist_ok=True)
    link(os.path.join(ROOT, 'kit'), os.path.join(STAGE, 'kit'))
    link(os.path.join(ROOT, 'oap-sdk'), os.path.join(STAGE, 'oap-sdk'))
    link(os.path.join(ROOT, 'dist'), os.path.join(STAGE, 'dist'))
    for i in ids:
        src = os.path.join(ROOT, 'apps', i)
        if not os.path.isfile(os.path.join(src, 'app.json')):
            sys.exit('no app %s (apps/%s/app.json)' % (i, i))
        dst = os.path.join(STAGE, 'apps', i)
        if os.path.exists(dst):
            shutil.rmtree(dst)
        shutil.copytree(src, dst, ignore=stage_ignore)
        manifest = os.path.join(dst, 'app.json')
        with open(manifest, encoding='utf-8') as f:
            text = f.read()
        for name, as_name in LIB.items():
            shutil.copy(os.path.join(ROOT, 'lib', name), os.path.join(dst, as_name))
        if '"salon"' not in text:
            os.remove(os.path.join(dst, LIB['salonapp.js']))      # an app in the other look alone does not carry it
        if '"buttons"' in text or '"salon"' in text:
            spec = with_salon(with_buttons(json.loads(text)), dst)
            with open(manifest, 'w', encoding='utf-8', newline='\n') as f:
                json.dump(spec, f, ensure_ascii=False, indent=2)
        # the rendered car is not in the app: p96-renderd installs one copy for every app (owner 2026-12-03 10:52;
        # the 57 MB file in each app package never reached the car, ENOENT). lib/car3d.js reads it from there.


def main(argv):
    ids, flags, i = [], [], 0
    while i < len(argv):
        a = argv[i]
        if a == '--language' and i + 1 < len(argv):
            flags += argv[i:i + 2]; i += 2; continue
        (flags if a.startswith('-') else ids).append(a); i += 1
    if not ids:
        apps = os.path.join(ROOT, 'apps')
        ids = sorted(d for d in os.listdir(apps) if os.path.isfile(os.path.join(apps, d, 'app.json'))) if os.path.isdir(apps) else []
        if not ids:
            sys.exit('no apps to build')
    stage(ids)
    return subprocess.call([sys.executable, os.path.join(STAGE, 'kit', 'tools', 'build.py')] + flags + ids, cwd=ROOT)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
