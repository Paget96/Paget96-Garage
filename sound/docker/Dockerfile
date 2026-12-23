# SPDX-License-Identifier: GPL-3.0-only
# Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-sound. See NOTICE.
# Build image for p96-sound: Ubuntu 18.04 has glibc 2.27, the same as the head unit. Nothing of others is built in.
FROM ubuntu:18.04
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends gcc-8 make libc6-dev binutils \
    && ln -sf gcc-8 /usr/bin/gcc && ln -sf gcc-8 /usr/bin/cc && rm -rf /var/lib/apt/lists/*
WORKDIR /src
