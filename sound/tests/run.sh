#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-sound. See NOTICE.
# Runs the built service (build.sh) in the test image. sh sound/tests/run.sh [name ...]
set -e
cd "$(dirname "$0")"
docker build -q -t p96-sound-test . >/dev/null
MSYS_NO_PATHCONV=1 docker run --rm --init -v "$( (cd .. && (pwd -W 2>/dev/null || pwd)) ):/src:ro" p96-sound-test python3 /src/tests/test_sound.py "$@"
