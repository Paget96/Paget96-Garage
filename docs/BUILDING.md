# Building

How the apps reach the car, our renderer, and building them on a PC.

## From the MGU Store

On Releases the Store reads the [`catalog` release](https://github.com/Paget96/Paget96-Garage/releases/tag/catalog):
ready packages, each checked against the size and sha256 its `catalog.json` lists, so nothing is built in the car.
A branch of this repository works too; then the Store builds each app on the head unit from source.
Every push to `main` rebuilds and publishes the catalog when an app's version or texts changed (the release workflow runs
`python tools/publish_catalog.py --mgu-store <checkout of mgu-store> --publish --if-changed`).
Apps still being built are listed there as offers: the Store shows them as Pending, with no download until they are ready.
An app's title and description in other languages come from `tools/catalog_texts/<language>.json` (Russian today); a
Store that knows them shows them in the car's language, others show the English.
Under each description the catalog puts What's new: the version and the app's lines of `lib/news.js` (`tools/store_news.js`).

`drive-store.json` tells [Drive Store](https://github.com/Paget96/drive-store) what each app reads, changes, keeps and sends, as
[DATA.md](DATA.md) and [SAFE_USE.md](SAFE_USE.md) say it: a change there is a change in all three. Its screenshots are cut from
the pictures of the pages with `python tools/store_shots.py`. The MGU Store does not read this file.

Something does not install, a tile is gone after a software update, or the car does not answer?
[docs/HELP.md](HELP.md) has the common Store and head unit problems with what to do.

**Usage statistics.** Every app's Settings has Statistics, Share usage statistics, Off by default. Its note says what
would be counted (which Garage apps are installed, their versions, iDrive 7 or 8; never the VIN, location, driving data
or faults). Nothing is sent today, On or Off: there is no place to send counts yet, so the switch only keeps your choice.

Updates arrive in the Store like any other source's. The Store installs the Garage renderer
([Our renderer](#our-renderer)) with the first app.

## Manual

For development only: build a package on a PC (see [Building](#building)) and install the
`dist/<id>@<version>.tgz` with the MGU Store's stick or deploy tool, as its
[publishing guide](https://github.com/robertnisipeanu/mgu-store/blob/main/docs/PUBLISHING.md)
describes.

When you copy an app's `app.js` by hand, also delete its `data/app.js.bytecode`: the head unit's Node reuses the cached
code of any bundle of the same length, so the old app would keep running (the Store does this for you).

## If an app does not install or start

- **No app starts and installs are refused.** A head unit whose coding is missing or set back to the default never
  starts the app manager. This happens most often after enabling SSH or after a flash; code the head unit again.
- **A tile is missing.** The MGU Store's `install.sh status` prints the state of every tile and changes nothing. Its
  output is the most useful thing to add to a [report](REPORT.md) or an issue.
- **After a factory reset.** A reset wipes the installed apps and their data (`/var/opt/public` and
  `/var/opt/personal`), so install them again from the Store; tools installed with root under `/var/opt/<tool>` stay.

## Our renderer

An iDrive 7 app does not draw pixels itself: it sends a list of shapes and text over a socket, and a renderer
draws them on the head unit's GPU. Paget96 Garage has its own renderer, **p96-renderd**, in
[renderer/](../renderer/README.md). It starts from mgu-render (Robert Nisipeanu and IterioDev, GPL-3.0-or-later) and speaks the same protocol, so any app written for that renderer
runs on ours unchanged.

**Status: every Garage app uses it, and the MGU Store installs it with the first one.** It runs in the developer's G20 (iDrive 7). An app can
go back to the Store's own renderer in Settings, Display, Renderer.

What it does differently, each point checked on a PC (the full list, with how each was checked, is in
[renderer/COMPARISON.md](../renderer/COMPARISON.md)):

- **Its own place.** Its own socket, compositor ids and touch divert. It never takes the shared socket of the other
  renderers, so it runs beside the MGU Store's renderer and the kit's without taking their apps.
- **Car popups on top.** When the car shows something that takes the input over an app (a check control message,
  the menu, the voice assistant), the app's picture steps back and touch and the controller go to the car. The
  popup watch also notices other popups that come up over the app area and can make the picture step back for
  them.
- **Fixes for what people reported** about mgu-store's renderer that are still open there: after an iDrive start,
  a screen the car was still starting is watched again, so an app does not get stuck inside the car's page with
  the car's button bar (their pull request #156).
- **Fixes from their history** that the renderer we started from did not have yet: a slow firewall tool no longer
  stops the drawing or gets the renderer restarted, and the touch rule comes out even when `/tmp` is full.

No comparison with the other renderers was measured on a head unit, so nothing here says it is faster.

## Building

You need Python 3 and Node.js (the head unit runs Node 8.16.2 and Python 3.12; code stays Node 8
compatible). BMW's oap-sdk is not in this repository and never will be: the MGU Store takes it
from the head unit. For a local build, put your own copy in `oap-sdk/` (ignored by git).

```
python tools/build.py <app id>      # dist/<id>@<version>.tgz
python tools/check_docs.py          # every app documented, icons in spec, no em dashes
python tools/build_check.py --twice <app id>   # two builds the same, file by file (or two .mgu files)
node tools/ui_demo.js               # the Paget96 Garage UI reference pages drawn and checked
node tools/ui_demo.js <folder>      # the same, written into a folder
python tools/make_icon.py clock apps/<id>/icon.png
node tests/p96_datalog.test.js      # an app's tests (tests/<id>.test.js), plain Node
node tools/datalog_preview.js       # Datalog drawn on demo data, software path, PNGs in .stage/
node tools/datalog_preview.js --popups  # only the check that every info text fits its popup, in seconds
```

How the pieces fit:

- `kit/` is our app kit: runtime, GPU renderer client, build tools ([Credits](../README.md#credits)).
- `tools/build.py` stages the apps with the kit and runs the kit's build.
- `lib/ui.js` is the Paget96 Garage look on top of the kit ([docs/DESIGN.md](DESIGN.md)).
- `salon/` is the newer look, shared with Drive Store (MIT, [salon/README.md](../salon/README.md)), and `lib/salonapp.js` what the
  apps drawn in it have in common ([docs/DESIGN.md](DESIGN.md)).
- `mgu-repo.json` tells the MGU Store how to build each app.
- Icons follow one template ([docs/ICONS.md](ICONS.md)).
