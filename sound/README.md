# p96-sound

**Paget96 Garage by Danijel Markov (Paget96).** The engine sound behind the app [Active Sound](../apps/p96_activesound/README.md):
a small service that works out the sound of an engine sample by sample from the engine speed and the load the app sends,
and writes it to the head unit's overlay sound input. A Store tool of its own (`prebuilt/component.json`), installed
with Active Sound. No recording is in it and it copies no car: an engine is its cylinders, their firing order and its pipes.

| Part | What it does |
|---|---|
| `src/engine.c` | the sound: eight engines, volume with an upper limit, tone, crackle. No library, one buffer in and out |
| `src/service.c` | the service: one app at a time over a local socket, the sound input opened only while something plays |
| `systemd/p96-sound.service` | how the head unit runs it: as nobody, with limits on processor and memory |

It runs in a service because an app may not open the sound device. It sets no volume and joins no speaker by itself: that
is the app's part ([route.js](../apps/p96_activesound/route.js)). Without a sound input it waits quietly: a unit that fails could
restart the head unit. When the app goes away, the sound fades out and the input is closed.

## How the app speaks to it

`/run/p96-sound/engine.sock`, little endian. The app sends the whole ask each time; the service answers ten times a second.

| Ask, 32 bytes | |
|---|---|
| 0 | `P9S1` |
| 4, 8, 12 | floats: engine speed in rpm, load from -1 to 1, seconds since the value before |
| 16 to 21 | bytes: sound on, a new value from the car, which engine (0 to 7), volume, tone, crackle (0 to 100) |
| 22 to 31 | 0 |

| Say, 20 bytes | |
|---|---|
| 0 | `P9S2` |
| 4 to 7 | bytes: state (0 closed, 1 opening, 2 running, 3 no sound input, 4 the car does not take the sound), how many engines, real time or not, level |
| 8 | how often the input ran dry |
| 12 | float: the engine speed it plays now |
| 16 | the slowest 5 ms of sound, in microseconds |

## Build

Docker is all it needs.

```sh
sh sound/build.sh                       # sound/build/p96-sound, checked against the head unit (glibc 2.27, x86-64)
sh sound/tests/run.sh [name ...]        # runs the service with a sound device that writes down what it hears
python3 sound/tools/prebuilt.py make    # into prebuilt/, what the Store installs
node tests/sound_tool.test.js
```

A change raises the version in `component.json`, `src/sound.h` and Active Sound's `requires`.

Measured on a PC: about 1 % of one core. Not tried on a car yet, and real time priority was not tested outside one.

## Licence

GPL-3.0-only with the terms in the repository's [NOTICE](../NOTICE). The code is our own.
