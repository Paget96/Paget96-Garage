# SPDX-License-Identifier: GPL-3.0-only
# Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
"""Which car signals this head unit does not have, app by app: the reason it refuses to install an app (issues 3 and 12).

    python tools/unit_signals.py root@192.168.x.x [--port 22] [--fresh-host-key] [app id ...]
    python tools/unit_signals.py --catalog someip-interfaces.json [app id ...]

BMW's installer refuses a whole app when its list names one interface, field or access the unit lacks, and the Store's
screen cuts the reason off. This reads the unit's own list of interfaces (one file, over SSH, nothing is written or
restarted there), compares every Garage app's list with it as the build does (kit/tools/build.py fit_to_unit) and
prints only the names that are missing. The copy of the unit's list is deleted at the end.
"""
import argparse
import json
import os
import shlex
import subprocess
import sys
import tempfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, os.path.join(ROOT, 'kit', 'tools'))
import build as kit  # noqa: E402

UNIT_FILE = '/etc/oap/someip/someip-interfaces.json'
READ = 'cat ' + UNIT_FILE   # the only command sent


def missing_for(spec, catalog):
    """{what the unit lacks: what the app loses} for one app.json, against the unit's list in the file catalog."""
    asked = kit.manifest_for(json.loads(json.dumps(spec)))   # manifest_for takes "_instances" out of what it is given
    missing = kit.fit_to_unit(asked, spec, catalog=catalog)
    with open(catalog, encoding='utf-8') as f:
        have = json.load(f)['interfaces']
    for iface in asked['proxies']:   # the build leaves an interface that is not optional to the installer, which refuses
        if iface in spec.get('signals', {}) and iface not in have:
            missing[iface] = 'the whole app (not marked optional)'
    return missing


def report(catalog, only=()):
    """The lines to print: every app with what it asks for and this unit lacks."""
    lines, apps = [], os.path.join(ROOT, 'apps')
    for app in sorted(os.listdir(apps)):
        path = os.path.join(apps, app, 'app.json')
        if not os.path.isfile(path) or (only and app not in only):
            continue
        with open(path, encoding='utf-8') as f:
            spec = json.load(f)
        missing = missing_for(spec, catalog)
        lines.append('%s %s: %s' % (app, spec.get('version'), '%d not on this unit' % len(missing) if missing else 'everything is there'))
        lines += ['    ' + name for name in sorted(missing)]
    return lines


def read_unit(target, port, ssh, fresh_key):
    """The unit's list, as bytes."""
    cmd = list(ssh) + ['-p', str(port), '-o', 'ConnectTimeout=10']
    known = None
    if fresh_key:
        fd, known = tempfile.mkstemp(prefix='garage-known-hosts-')
        os.close(fd)
        cmd += ['-o', 'UserKnownHostsFile=' + known, '-o', 'StrictHostKeyChecking=no']
    try:
        return subprocess.run(cmd + [target, READ], stdout=subprocess.PIPE, timeout=120).stdout
    finally:
        if known:
            os.unlink(known)


def main(argv=None):
    ap = argparse.ArgumentParser(description='The car signals a head unit lacks, app by app. Reads one file, writes nothing.')
    ap.add_argument('target', nargs='?', help='user@address of the head unit')
    ap.add_argument('apps', nargs='*', help='only these app ids (default: all)')
    ap.add_argument('--catalog', help='a copy of ' + UNIT_FILE + ' instead of a head unit')
    ap.add_argument('--port', type=int, default=22)
    ap.add_argument('--ssh', default='ssh', help='the ssh command (default ssh)')
    ap.add_argument('--fresh-host-key', action='store_true', help='trust the host key offered in this run only')
    a = ap.parse_args(argv)
    if a.catalog:
        print('\n'.join(report(a.catalog, ([a.target] if a.target else []) + a.apps)))
        return 0
    if not a.target:
        ap.error('the head unit is needed, as user@address')
    data = read_unit(a.target, a.port, shlex.split(a.ssh, posix=os.name != 'nt'), a.fresh_host_key)
    try:
        if not json.loads(data.decode('utf-8')).get('interfaces'):
            raise ValueError
    except (ValueError, AttributeError):
        raise SystemExit('the head unit did not give its list: check the address, the SSH login and that the unit is on')
    fd, path = tempfile.mkstemp(prefix='garage-unit-', suffix='.json')
    try:
        with os.fdopen(fd, 'wb') as f:
            f.write(data)
        print('\n'.join(report(path, a.apps)))
    finally:
        os.unlink(path)
    return 0


if __name__ == '__main__':
    sys.exit(main())
