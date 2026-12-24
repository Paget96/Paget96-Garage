# Send a report

Something wrong, or a value your car has that an app does not show? Every app can send a report to this
repository's [issues](https://github.com/Paget96/Paget96-Garage/issues), from Settings, **Send a report**.
Reports from real cars are what speed up development the most: each one tells us at once what car and setup it is.

**Every issue needs the app's report.** An issue without it cannot be looked at, because it says nothing about the
car, the iDrive or what the app did. The issue form asks for it. Four steps, in the car:

1. In the app that has the problem: **Settings** (the gear), **Send a report**, **Make QR code**.
2. Scan the code with your phone camera. Our page opens with the report: tap **Open GitHub**, and the issue opens with
   the report in it. If the GitHub app shows an empty text, paste: the report is copied already.
3. Back in the car: the log, best as one file ([the whole log to your phone](#the-whole-log-to-your-phone)). Where that button
   is not there: **Settings**, **About**, **Log** in the same app, **Warnings and errors**. Take a photo of each page
   (**Older** shows the next one) and add the photos to the issue.
4. Write what happened and press **Create**.

**How it works.** The car needs no internet and no account. The app packs the report into a QR code that
opens our own small page ([r/](../r/index.html), on GitHub Pages). The report is in the part of the address after the `#`,
which a phone keeps to itself and never sends to a server: the page unpacks it on your phone, shows it, and keeps
nothing. **Open GitHub** there copies the report and opens a new issue with it, in the browser or in the GitHub app. Sign
in if it asks (a free account: an email, a password and a user name at [github.com/signup](https://github.com/signup)),
write what happened, and send it. The report goes from your own GitHub account; nothing is sent before that, and nothing
at all is sent from the car.

**First you see exactly what goes in,** line by line, before the code is made:

| Line | What it is |
|---|---|
| App | the app's name and version |
| iDrive, firmware | iDrive 7 or 8 from the screen the renderer reports, and the head unit's firmware train (e.g. P18_23w44.2-1-3) |
| Engine | what the app found on your car (fuel, cylinders, engine units, turbos, filter), or "not found yet" |
| Settings | only the settings you changed from their defaults |
| Start | how long the app took to start, step by step, and to open after a tap, in milliseconds |
| Perf | how the app ran since it started: frames a second, the worst frame, how late the app's work ran, its memory |
| Reads | each car unit's answers: how many came, were refused or never came, and how long they took (the slowest named) |
| Log | how many warnings and errors the app recorded, each kind once with how many times it came (e.g. `41x`). The head unit's own usage events that time out are left out |
| VIN | only if you tick "Add the VIN" (Health, which reads it from the car) |

**Never sent:** your location, anything about your phone or contacts, names, the full log, or the VIN unless you
tick it (a VIN in a log line is replaced by `<VIN>`).

**Size.** The code stays at QR version 12 or smaller (65 x 65 modules), or 15 (77 x 77) when an app has lines of its own to
add, which a phone camera reads easily from the car's screen. Packed, that holds more than the bigger codes did before. When the log does not fit, the oldest log lines are left out and the text says it was shortened; the
car facts are never cut. The code is made on the head unit by our own encoder (`lib/qr.js`), checked module by
module against another encoder and read back with a QR decoder in the tests.

| Settings, Send a report | What will be sent | The code |
|---|---|---|
| ![](media/report/settings.png) | ![](media/report/explain.png) | ![](media/report/qr.png) |

<a id="the-whole-log-to-your-phone"></a>
**The whole log to your phone.** Settings, **Log**, **To the phone** gives the app's whole log as one text file, over the
car's own Wi-Fi:

1. Connect your phone to the car's Wi-Fi: its hotspot, or the network wireless CarPlay already uses.
2. Scan the code on the screen and open the page.
3. Tap **Save the log**, then add the file to your issue.

Nothing goes to the internet and the VIN is masked. The address is random each time and goes with the first full download,
when you leave the page, or after 10 minutes. The Paget96 renderer serves the file (`renderer/src/phonefile.c`); on another
renderer the button is not there. Not tried on a car yet: which of the car's Wi-Fi networks let a phone in is to be seen.

| The log | To the phone | The phone has it |
|---|---|---|
| ![](media/report/log.png) | ![](media/report/phone.png) | ![](media/report/phone-sent.png) |

**For testers who can reach the head unit.** Three more things help when an app is slow or a unit answers oddly:

- **The perf line.** Every app writes one line a minute to its log: the share of one CPU core it used that minute and
  its memory, e.g. `perf: cpu 4.2% (user 2100 ms, system 420 ms in 60 s), rss 88 MB, heap 21/34 MB, outside JS 6 MB`.
- **A CPU profile on request.** `kill -USR2 <pid>` on the app's process records 60 seconds, then writes
  `perf-<time>.cpuprofile` and a memory report `perf-<time>.json` into the app's `data` folder (the last three of each
  are kept). Open the `.cpuprofile` in Chrome DevTools (Performance). Nothing records until the signal asks; a second
  signal while one records is ignored.
- **The hidden support sheet.** Tap the menu entry that is already open five times within 3 seconds: a page with the car's
  last raw replies and their age, the renderer's state and the app's info, made to be photographed. A VIN on it is
  masked. It only reads; nothing is sent to the car.

You can also open an issue by hand with the [report form](https://github.com/Paget96/Paget96-Garage/issues/new?template=report.yml).
