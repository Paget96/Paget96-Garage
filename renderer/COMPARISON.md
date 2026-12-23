<!-- SPDX-License-Identifier: GPL-3.0-only -->
<!-- Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE. -->

# p96-renderd and mgu-store's renderer: reported problems, side by side

What people reported about the renderer of the MGU Store (`native/mgu-render` in robertnisipeanu/mgu-store), and
whether p96-renderd has the same problem. "Theirs" is mgu-store's `main` at commit `37702a8` (mgu-render 0.6.26),
read on 2026-11-26. The open pull requests were read from their branches. The issue tracker there is empty, so the
reports are the pull requests and the fixes in their history.

How each line was checked:

- **tested**: a test in `test/` shows it, and `make test` passes (Ubuntu 24.04 in Docker, Mesa's software GPU).
- **read**: the code was read; no test runs it.
- **unsure**: a guess, or only a car can tell.

Nothing here has run on a car. Every "fixed" below means fixed and tested on a PC.

## The open pull requests

| # | Problem reported | Theirs (main) | Ours before | Ours now | Checked |
|---|---|---|---|---|---|
| 156 | The foreground gate never watches an HMI instance again once its proxy failed (as while the HMI still starts after an iDrive start), and does not read an instance's stack when it becomes available. An app shown there is never "in front", so it is drawn in the HMI's page with the HMI's button bar instead of full screen. | Has it (the PR is open) | Had it | Fixed: a failed instance is tried again every 5 s (logged once, and once more when it works), and an instance that becomes available has its stack read at once. `js/foreground_gate.js` | tested: `test/test_gate_watch.js` on a mock SOME/IP; it fails on the old gate |
| 139 | In embed mode (the app drawn inside the HMI's page), the HMI shows a black box for 100 to 200 ms on every page change. | Has the bridge: the app says when the HMI changes its page, and the renderer shows its frames on a layer of its own for 400 ms | Does not apply | Not needed: that gap comes only when an app has several HMI pages, one for each of its screens. Every Garage app has one HMI page, and its tabs, settings and popups are drawn inside it, so the HMI changes nothing under them. Opening and leaving an app is the HMI's own page change; upstream does not cover it either, and a layer over it could hide a popup, HOME or the camera. | read; `tests/renderer_tool.test.js` fails when an app gets a second page in the renderer's box |
| 134 | On some firmware (MainApp 6.5.5) the gate does not find the HMI's `RemoteHmiApplication` description, so no app is ever in front. | Main finds it another way (the copy MainApp's installer writes into each app's folder); the search under `/usr/lib` is still an open PR | Had the fix already (the search in `src-gen` folders under `/usr/lib`, two levels deep, from idrive7-apps) | No change | tested: `test/test_gate_iface.js` (new) |
| 133 | An earlier install's folder still claims the same app uuid, so the gate picks the wrong uid (or none) and the app never shows. | Fixed in 0.6.12 | Had the fix already (the uid the app manager registered wins; none when it is not exactly one) | No change | tested: `test/test_gate_apps.js` |
| 132 | The nft of some units cannot read a script from `-`, so the touch divert never went in while the log said "diverted". | Fixed in 0.6.13 | Had the fix already (script in a file, and the table must exist after the load) | No change | tested: `test/test_touch.c` (the stand-in nft reads the script from the file) |

## Bug classes from their closed history

The fixes in mgu-render's history that are about the same kinds of problem, and whether ours had them.

| Problem | Theirs | Ours before | Ours now | Checked |
|---|---|---|---|---|
| nft ran inside the render loop. An nft slower than 1.5 s while the touch rule was in stopped the heartbeat, so the touch guard killed the renderer each time an app gave up its touch area; repeated kills hit the service's start limit. | Fixed in 0.6.16 | Had it | Fixed: nft runs as a child process the loop checks each turn, stopped after 10 s. The loop keeps drawing and beating meanwhile; a failed load is tried again every 5 s, and a load that failed or was stopped is still taken out when nothing claims. `src/touch.c` | tested: `test/test_touch.c` with a 3 s nft (no tick over 100 ms, the guard does not kill), and with an nft whose table is missing after the load |
| Taking the touch rule out needed a script file in `/tmp`; with `/tmp` full the rule stayed in. | Fixed in 0.6.14 | Had it | Fixed: `nft delete table` with no file | tested: the command is checked in `test/test_touch.c`; a full `/tmp` was not simulated |
| An HMI popup, the header menu, the voice assistant or a screen opened from there covers an app, but touch and the controller stay with the app: the popup cannot be closed by touch and the menu answers nothing. | Fixed in 0.6.20 | Had it | Fixed: the gate follows the HMI's focus on each app's states and reports `covered [uid ...]` once none of an app's states had the focus for 150 ms (a page change inside the app moves it in one burst and does not count). A covered app's layer is taken off, so touch and the controller go back to the HMI with it, and the popup is on top. `js/foreground_gate.js`, `src/gate.c`, `src/main.c` | tested: the gate's report (`test/test_gate_watch.js`) and its parsing (`test/test_gate.c`); the renderer taking the layer off: read. Whether every popup takes the focus: unsure, car only |
| A visible camera or video surface with no picture (iDrive 8, G82) hid every layer app for good. | Fixed in 0.6.10 | Had the fix already (a yield surface counts only when visible and with a size) | No change | read |
| Upstream's later "an app that does not react to 4 inputs loses touch and the controller for 10 s". | In 0.6.20 | Not there | Our own rule, stricter: 4 DIFFERENT inputs within 10 s (fingers at least 200 px apart, the knob each way, a press, a tilt) and no change of the picture up to 1.5 s after the last; the same button tapped again counts once, so a page that shows the same value after a tap keeps its input. Then the layer is off and touch and the controller are the HMI's for 10 s; any change of the picture ends it at once. Not for an app with a video or a display-bridge app. `src/deadapp.h`, `src/main.c` | tested: the decision (`test/test_logic.c`), the whole renderer with a stand-in compositor (`test/test_screen.py`); not in a car |
| The shared glyph texture is never given back: after many apps or large fonts it fills up and text stops drawing. | Fixed in 0.6.23 | Had it | Fixed as theirs: glyphs live in texture pages made when needed, an atlas is freed with the last app that used it and a page with its last atlas (64 MiB at most). `src/gfx.c` | tested: `test/test_p9.c`, 40 apps with six 1024 x 4000 atlases each come and go, text still draws, no page left after |
| Another program sets the screen's layers without ours while an app is shown: our layer is off the screen until the app is shown again. | Fixed in 0.6.7 (the layer's `screen` event puts it back) | Had it (unsure how often it happens: ours puts the layer back at every show) | Fixed: the layer's `screen` event; shown, the layer goes back at once through a fresh connection, at most 10 times in 10 s, then at its next show. `src/main.c`, `src/layerback.h` | tested: the decision (`test/test_logic.c`); the compositor's event itself: read, car only |
| A frame that repeats the one on screen is drawn again. Costs GPU time, not a bug. | Skipped since 0.6.26 | Drew it again | Skipped: the same words with nothing it draws changed since (no layer, atlas, ramp, image, place or show message) and no video stay on screen; the app gets its TICK one display frame (or its cap) later. `src/main.c`, `src/framesame.h` | tested: the decision (`test/test_logic.c`); the GPU time saved: car only |

## Ideas ported from mgu-store pull requests (2026-12-03)

Chosen in Paget96/Company `reports/2026-12-03-mgu-store-pr-review.md`. Upstream diffs do not apply to our fork, so
each idea was written again into our code.

| PR | What | Ours now | Checked |
|---|---|---|---|
| 125 | A value changed on the car was lost at the next update, which replaces the conf. | `local_conf` (`/var/opt/p96-renderd/p96-renderd.local.conf`, outside `current/`) is read last; absent is fine, a bad line is logged and skipped. `src/config.c` | tested: `test/test_popup.c` |
| 215 | The journal said only "controller: held for an app". | It names the app (`controller: held for <app> (@mgu-renderd-ccu bound)`, again when another app takes it over), says `back to the HMI, @mgu-renderd-ccu released (was held for <app>)`, and logs the release when the renderer exits holding it. `src/main.c` | read (compiles; the log lines need a car or a gate to see) |
| 206 | A camera surface is visible from boot with no picture; if the compositor does not tell a listener already attached the size it gets when the camera starts, our layer would stay over the camera picture. | While a yield surface is visible with no size, its proxy is made again every 1 s (a new proxy gets the current size at once), so the layer apps step back within 1 s of a picture. `src/yieldprobe.h`, `src/main.c` | tested: the decision (`test/test_logic.c`); the compositor's answer to a new proxy: car only (unsure) |
| idrive-apps (Vizualyse) | When the camera's client goes, the compositor may send the surface's content event as removed (2) and leave it visible with its last size: every layer app would stay hidden after reversing. | A yield surface whose content is removed shows no picture, whatever its visibility and size; any other content state brings it back. A removed one with a size is not asked again every second. `src/yieldprobe.h`, `src/main.c` | tested: the decision (`test/test_logic.c`), the layer coming back with a stand-in compositor (`test/test_screen.py`); whether the car sends it this way: car only (unsure) |
| 307 | An app could hold only the whole controller: a tilt never left it to the HMI. | X_GRAB's second word (1 knob, 2 press, 4 tilt) goes into the gate's file as words where the loaded gate reads them (X_READY caps 128, the library's `mgu-inputgate-hold:` marker); elsewhere all three, as before. Words a killed renderer left are emptied at start only when nobody holds the event socket (the Store's renderer may run beside us). `js/mgu_render_client.js` `grab(on, parts)`. `src/ctlgate.c`, `src/main.c` | tested: the file and marker (`test/test_ctlgate.c`), the client's message (`test/test_client_input.js`); the gate holding only those parts: car only (unsure) |
| 287 | Ours started a new gesture on every DOWN of the first finger: a second finger outside the claims could reach the HMI under the app (which closes it), and the first finger lifting first could hand the second to the HMI. | A gesture that began in a claim keeps every finger until the last is up; TOUCH stays the first finger's, so apps see no change. A native app that sends X_FINGERS 1 gets each finger with its id as X_FINGER (caps 64), and a finger whose UP was lost gets cancel, never a TOUCH UP that would tap. One finger is read from the same bytes as before. `src/touch.c`, `src/main.c`, `js/mgu_render_client.js` | tested: `test/test_touch.c` (two fingers, the first lifting first, a lost UP), `test/test_client_input.js`; the second finger's bytes on our cars' displays: measured upstream on an MGU18 (F93), ours unsure |

## What only p96-renderd does

These are in `README.md` of this folder:

- **Its own socket, ids and touch divert** (`/run/p96-renderd/render.sock`, layers `0x50390000`, table
  `p96_render` on port 30574). It never takes the community socket or display-bridge's, so it runs beside the
  MGU Store's renderer and the kit's and does not take their apps.
- **The popup watch**: every other program's surface that comes up over the app area is noticed and logged, and with
  `popup_watch = yield` our layers step back while it is up (`test/test_popup.c`). This is for popups that do not
  take the focus (volume, a notification), which the covered report above cannot see.
- **Pictures make room for the app on the screen**: all apps' pictures share 96 MiB. Full, the apps that are not on the
  screen give theirs (the largest holder first, its oldest first) instead of the shown app being refused; each is told
  which went and sends it again when it draws it (`test/test_pictures.c`, `test/test_screen.py`).
- **Hidden apps give their window buffers back** after 10 s, except the four shown last; the last frame is drawn again
  at the next show (`src/hiddenapp.h`, `test/test_screen.py`).
- **Who holds the controller's socket is named in the journal**, once per holder (`test/test_ctlgate.c`).
- **The touch rule taken out by another program counts as out**, and an nft that refuses to take it out is asked again
  every 5 s, not every turn of the loop (`test/test_touch.c`).

## Not measured

CPU, memory and frame time on the head unit (the foreground gate's memory was measured on a PC only, see
`p96-renderd.conf`). Nothing in this file claims ours is faster or lighter.
