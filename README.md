<!-- Drive Store: this block is the only place here that speaks of it. Once it can be installed: "Try out OUR store with N apps", N from its index.json -->
<h2 align="center"><a href="https://github.com/Paget96/drive-store">Drive Store is coming: OUR store for BMW iDrive 7 and 8</a></h2>

<p align="center">
  <b>The goal: 100+ apps in one place.</b> Search, pick, install, right on the car's screen, with no repository to hunt down first.<br>
  We are building it now. It cannot be installed yet, but you can watch it grow: <a href="https://github.com/Paget96/drive-store"><b>follow it here</b></a>.<br>
  You make apps yourself? Please start from <a href="https://github.com/Paget96/drive-store-template"><b>our template</b></a>, so that every app is installed, updated and described the same way.
</p>

<p align="center">
  <img src="docs/brand/hero.webp" width="100%" alt="Paget96 Garage. Datalog's Drift page in the wide iDrive screen of a dark cabin: the car slides, with smoke and its tracks.">
</p>

<h1 align="center">Free apps for the BMW iDrive 7 and 8 screen</h1>

<p align="center">
  The next turn from your phone's navigation on a head-up display of your own, live engine data, a health check of the
  whole car, the exhaust flap, the car's lights and a calm clock. Installed and updated from the MGU Store.
</p>

<p align="center">
  <img alt="BMW iDrive 7 and 8" src="https://img.shields.io/badge/iDrive-7%20and%208-2b3a55?style=flat-square">
  <img alt="8 apps to download, 2 being built" src="https://img.shields.io/badge/apps-8%20to%20download%2C%202%20being%20built-2b3a55?style=flat-square">
  <img alt="License: GPL 3.0" src="https://img.shields.io/badge/license-GPL%203.0-2b3a55?style=flat-square">
  <img alt="Last commit" src="https://img.shields.io/github/last-commit/Paget96/Paget96-Garage/develop?style=flat-square&label=last%20commit&color=2b3a55">
</p>

<p align="center">
  <a href="#install"><b>Install</b></a> &nbsp;·&nbsp;
  <a href="#what-sets-it-apart"><b>What sets it apart</b></a> &nbsp;·&nbsp;
  <a href="#the-apps"><b>The apps</b></a> &nbsp;·&nbsp;
  <a href="#tried-in-a-car"><b>Tried in a car</b></a> &nbsp;·&nbsp;
  <a href="docs/HELP.md"><b>Help</b></a>
</p>

<p align="center">
  <a href="apps/p96_health/README.md"><img src="apps/p96_health/icon.png" width="52" alt="Health"></a>
  <a href="apps/p96_datalog/README.md"><img src="apps/p96_datalog/icon.png" width="52" alt="Datalog"></a>
  <a href="apps/p96_lights/README.md"><img src="apps/p96_lights/icon.png" width="52" alt="Lights"></a>
  <a href="apps/p96_exhaust/README.md"><img src="apps/p96_exhaust/icon.png" width="52" alt="Exhaust"></a>
  <a href="apps/p96_hud/README.md"><img src="apps/p96_hud/icon.png" width="52" alt="HUD"></a>
  <a href="apps/p96_standby/README.md"><img src="apps/p96_standby/icon.png" width="52" alt="Standby"></a>
  <a href="apps/p96_roadconditions/README.md"><img src="apps/p96_roadconditions/icon.png" width="52" alt="Road Conditions"></a>
  <a href="apps/p96_electric/README.md"><img src="apps/p96_electric/icon.png" width="52" alt="Electric"></a>
  <a href="apps/p96_video/README.md"><img src="apps/p96_video/icon.png" width="52" alt="Video"></a>
  <a href="apps/p96_activesound/README.md"><img src="apps/p96_activesound/icon.png" width="52" alt="Active Sound"></a>
</p>

## Install

1. Open the **MGU Store** on the head unit.
2. Settings, **Add source**, then type `Paget96/Paget96-Garage` and pick **Releases**.
3. Pick an app from the list and install it.

Updates arrive in the Store like any other source's, and each app's page there says what is new in its version (New).
Installed, but nothing shows? [What to check, in order](docs/HELP.md#installed-but-nothing-shows). Something does not
install, or a tile is gone after a software update? [Help](docs/HELP.md) has the common problems with what to do.

<br>

<a id="what-sets-it-apart"></a>
## What sets it apart

### Your buttons, your functions

Hold the button you want, and the app names the one the car reported. Tap OK and it is yours: the exhaust flap, the
head-up display, the lights, the recorder of a fault. A short press stays the button's own job.

![Exhaust, Choose a key: the app shows the button it saw, with OK to use it](docs/media/p96_exhaust/key-any.png)

### Day and night

Every page has a light version and a dark one, and changes over with the car's own day and night. After dark the clock
dims, the head-up display goes calm and the cabin's light can too.

| By day | By night |
|---|---|
| ![Health in the Light theme](docs/media/theme-day.png) | ![Health in the Dark theme](docs/media/theme-night.png) |

### One look, in the colour of your cabin

- **A look of our own**: your car large and lit in the middle, the values open beside it, no boxes, up to 60 fps. By day it is light.
- **It takes the colour of your ambient light**, live. Green, amber and red never change, because they mean something.
- **Only what your car has.** Three cylinders to a V8, diesel, plug-in hybrid or electric, found from the car's own answers.
- **Set once, for all apps**: theme, colour, units and language, English or Russian.
- **Private and free.** No account, no ads, no tracking, and every line is here to read.

**[Everything all the apps share](docs/EVERY_APP.md)**

<br>

<a id="the-apps"></a>
## The apps

**New** means built and tested on a PC, and not tried in a car yet.

<a id="p96_health"></a>
### <img src="apps/p96_health/icon.png" width="34" align="top" alt=""> Health

<a href="apps/p96_health/README.md"><img src="docs/media/p96_health/front.webp" width="100%" alt="Health, Status: the car with its tyres, what to do next and the values under it"></a>

**The whole car in one score.** Faults, the 12 V battery, service, tyres, oil and messages, and a report your mechanic
opens from a QR code.

- **Every fault with its story.** When it came and went, its freeze frame, the values each time.
- **Recorder.** The last 10 minutes are kept with one tap or a held button, for the fault that is gone before you can look. New.
- **Diagnose.** It learns how your car usually runs and shows the moment a value left its line. New.
- **Clear with care.** It reads again first, saves the report, and says unit by unit what was cleared.

Tried in a car: iDrive 7, a G20 330i.

**[Everything in Health](apps/p96_health/README.md)**

<br>

<a id="p96_datalog"></a>
### <img src="apps/p96_datalog/icon.png" width="34" align="top" alt=""> Datalog

<a href="apps/p96_datalog/README.md"><img src="docs/media/p96_datalog/front.webp" width="100%" alt="Datalog, Now: boost against its target, air and temperatures live"></a>

**A strip, a track and a dyno in the car.** 201 m to 1000 m with 0 to 100, trap speed and reaction, corrected for the
weather so two days compare fairly.

- **Live values.** Boost against its target, air, oil, coolant and gearbox temperatures, on a cockpit you arrange.
- **Dyno and Bottleneck.** One full throttle pull gives a power sheet, and what holds the car back under load.
- **Drift.** Your car in 3D at its real angle, points, and every slide played again. New.
- **Laps.** Drive one lap and the track is known, green where you gain. New.

Tried in a car: iDrive 7, a G20 330i. On some iDrive 8 units the Store could not install it yet.

**[Everything in Datalog](apps/p96_datalog/README.md)**

<br>

<a id="p96_lights"></a>
### <img src="apps/p96_lights/icon.png" width="34" align="top" alt=""> Lights

<a href="apps/p96_lights/README.md"><img src="docs/media/p96_lights/lights.webp" width="100%" alt="Lights in the iDrive screen: colours picked on the ambient light, Rainbow, then the Flow show on the outside lamps"></a>

**The cabin in any colour.** Pick a colour and the ambient light takes it, for the whole cabin or one region at a time, on a see-through
cabin you turn with a finger. It can breathe, run as a rainbow or a wave, or fade through your own colours.
Light shows play over the outside lamps while the car stands still.

- **By region.** Dash, doors, door pockets, console, seat backs, roof: each its own colour if you like.
- **Saved looks.** Up to 8 whole-cabin looks, and a colour or a look for each drive mode.
- **Night.** One press turns the ambient light off, and one more brings it back.
- **Light shows.** Ready made ones, or your own built beat by beat. New.

![Lights: a saved look for each drive mode](docs/media/p96_lights/ambient-modes-look.png)

![Lights: the Shows page, a show running over the outside lamps](docs/media/p96_lights/party.png)

Tried in a car: the ambient colours, in a G20 (iDrive 7) and a BMW XM (iDrive 8). The light shows are not tried in a car yet.

**[Everything in Lights](apps/p96_lights/README.md)**

<br>

<a id="p96_exhaust"></a>
### <img src="apps/p96_exhaust/icon.png" width="34" align="top" alt=""> Exhaust

<a href="apps/p96_exhaust/README.md"><img src="docs/media/p96_exhaust/front.webp" width="100%" alt="Exhaust, Home: the flap open, the car from behind, the rules that move it"></a>

**The flap your way, and the filter explained.** AUTO, OPEN or CLOSE, by your own rules or from a button you hold, also while you drive.

- **Your rules.** By revs, speed, load, gear, drive mode, coolant or time of day.
- **Only what the car confirmed.** What you asked and what was read back are shown apart.
- **The particulate filter.** Load, soot, each regeneration, and drives too short to clean it.
- **Never closed at high revs.** Above the engine speed you set the flap may open, and nothing closes it. New.

Tried in a car: iDrive 7, a G20 330i, the flap opened and closed.

**[Everything in Exhaust](apps/p96_exhaust/README.md)**

<br>

<a id="p96_hud"></a>
### <img src="apps/p96_hud/icon.png" width="34" align="top" alt=""> HUD

<a href="apps/p96_hud/README.md"><img src="docs/media/p96_hud/hud.webp" width="100%" alt="HUD: its layouts on the head-up display, one after the other"></a>

**Your own head-up display.** Gear, revs with a shift point that comes from your engine, the next turn, and the values
you pick.

- **Ten layouts**, one for each drive mode if you like, by day and by night. The newest six are New.
- **Around BMW's own speed.** Ours leaves it and the speed limit sign free. New.
- **The road ahead.** The next turn from CarPlay, Android Auto or BMW, with lanes and roundabout exits. New.
- **The cluster too, on iDrive 7.** Steel, Classic or Modern dials, the phone's map, or values you pick. New.

![HUD on the instrument cluster: steel dials](docs/media/p96_hud/panel-steel.png)

Tried in a car: its picture on the glass, in a G20 with iDrive 7 and one with iDrive 8. On some iDrive 8 units the Store
could not install it yet.

**[Everything in HUD](apps/p96_hud/README.md)**

<br>

<a id="p96_standby"></a>
### <img src="apps/p96_standby/icon.png" width="34" align="top" alt=""> Standby

<a href="apps/p96_standby/README.md"><img src="docs/media/p96_standby/standby.webp" width="100%" alt="Standby: the calm clock, the menu fading out, and the night clock"></a>

**A calm clock.** For waiting and for night drives, with digits that never move. At night only the time stays, dim on black.

- **The car at a glance**, where you parked, and a trip book that writes itself.
- **Valet log** behind a PIN: how far, how fast and how long. New.
- **Weather**, six days where you are. New.
- **Steering wheel heating** from one button. New.

Tried in a car: iDrive 7, a G20 330i.

**[Everything in Standby](apps/p96_standby/README.md)**

<br>

<a id="p96_roadconditions"></a>
### <img src="apps/p96_roadconditions/icon.png" width="34" align="top" alt=""> Road Conditions

<a href="apps/p96_roadconditions/README.md"><img src="docs/media/p96_roadconditions/roadconditions.webp" width="100%" alt="Road Conditions: ice risk and side wind"></a>

**Ice and wind, in one word.** The ice risk from the outside temperature and its last 30 minutes, and the side wind
estimated from your steering on straight roads.

- **Ice.** The risk now, with its trend.
- **Wind.** How hard it pushes, and from which side.

New: not tried in a car yet.

**[Everything in Road Conditions](apps/p96_roadconditions/README.md)**

<br>

<a id="p96_electric"></a>
### <img src="apps/p96_electric/icon.png" width="34" align="top" alt=""> Electric

<a href="apps/p96_electric/README.md"><img src="docs/media/p96_electric/front.webp" width="100%" alt="Electric, Range: the electric range learned from your driving"></a>

**The high-voltage battery.** For plug-in hybrids, electric cars and 48 V: the real range, learned from your own driving.

- **Every cell** with its voltage and temperature, and the health by the month.
- **Every charge** with its cost.
- **Every drive** with its electric and engine km.

New: not tried in a car yet.

**[Everything in Electric](apps/p96_electric/README.md)**

<br>

<a id="p96_video"></a>
### <img src="apps/p96_video/icon.png" width="34" align="top" alt=""> Video

<a href="apps/p96_video/README.md"><img src="docs/media/p96_video/front.webp" width="100%" alt="Video, My links: each link goes on where you stopped"></a>

**Your videos in the car.** Files, live streams, lists, a USB stick and YouTube. A link comes from your phone by a QR code.

- **It goes on where you stopped**, and the picture fills the screen.
- **While driving** only for passengers: off by default, behind a warning. The driver must not watch.

Being built, iDrive 7 only, no download yet. Its player runs in a G20 330i.

**[Everything in Video](apps/p96_video/README.md)**

<br>

<a id="p96_activesound"></a>
### <img src="apps/p96_activesound/icon.png" width="34" align="top" alt=""> Active Sound

<a href="apps/p96_activesound/README.md"><img src="docs/media/p96_activesound/front.webp" width="100%" alt="Active Sound: another engine at work over your music"></a>

**Another engine in your speakers.** Made live from your engine's own speed and torque, over your music.

- **Eight engines**, from a deep four to a V12, with your volume, tone and crackle.
- **Quiet at once** for a call, in reverse and for the voice of the head unit. Off after every start.

Being built, iDrive 7 only, no download yet. Not tried in a car yet.

**[Everything in Active Sound](apps/p96_activesound/README.md)**

<br>

## Tried in a car

- **iDrive 7**, the developer's own G20 330i: Health, Datalog, Exhaust, Standby, the colours of Lights, the HUD's picture, Video.
- **iDrive 8**, other drivers' cars: the colours of Lights in a BMW XM, the HUD's picture in a G20.
- **No car yet:** Road Conditions, Electric, Active Sound, the light shows and everything marked New.

[The full status](docs/STATUS.md). What the apps read and may change: [Safe use](docs/SAFE_USE.md) and [Your data](docs/DATA.md).

<a id="send-a-report"></a>
## Something wrong, or an idea?

In the app: **Settings**, **Send a report**, scan the code with your phone, and the issue opens with everything we need in it.
[How it works, step by step](docs/REPORT.md). Every issue is picked up within 24 hours.

To build or change something: [Building](docs/BUILDING.md), [our own GPU renderer](renderer/README.md) and
[Contributing](CONTRIBUTING.md).

## Coding your BMW

What each coding option is, how it works and why you would change it, with the module and the exact parameter: rear lights with DRL, remote engine start, automatic heating, a new battery, E-Sys and its errors. Done on the same G20 330i these apps are tried in, with pages for other series.

**[BMW coding cheat sheet](https://github.com/Paget96/bmw-coding-cheat-sheet)**

## Support the work

Every app here is free and open source, built and tested on a real car in the evenings. If they are worth something to you, a donation keeps them going:

| | |
|---|---|
| GitHub Sponsors, monthly or once | [github.com/sponsors/Paget96](https://github.com/sponsors/Paget96) |
| PayPal | [paypal.me/Paget96](https://paypal.me/Paget96) |
| Buy me a coffee | [buymeacoffee.com/Paget96](https://www.buymeacoffee.com/Paget96) |
| Both, on one page | [paget96projects.com/donate](https://paget96projects.com/donate) |

In the car: every app's Settings, About has a QR code to the same page; scan it with your phone.

## Follow

New apps, videos from the car and early builds show up here first:

| | |
|---|---|
| Instagram | [@thedakiness](https://www.instagram.com/thedakiness/) |
| TikTok | [@paget96](https://www.tiktok.com/@paget96) |
| X | [@Paget96](https://x.com/Paget96) |
| Telegram channel | [paget96_projects_channel](https://t.me/paget96_projects_channel) |
| Telegram group, for questions | [Paget96_Projects](https://t.me/Paget96_Projects) |
| Web | [paget96projects.com](https://paget96projects.com) |
| GitHub | [Paget96](https://github.com/Paget96) |

The same names are in every app's Settings, About: tap one and scan its code with your phone (New).

## Credits

- The app kit in `kit/` started from
  [idrive7-apps](https://github.com/cauliflowermossgrape/idrive7-apps) by cauliflowermossgrape and
  contributors (MIT licensed, see [NOTICE](NOTICE)) and is developed further here.
- Installation and updates: [MGU Store](https://github.com/robertnisipeanu/mgu-store) by
  robertnisipeanu.
- The 3D car: [BMW G20 330i](https://sketchfab.com/3d-models/bmw-g20-330i-87c972d41e9e4717b2d2db206bf315ae) by
  Gerda on Sketchfab (Sketchfab Free Standard license), rendered by us in Blender with the roundels made plain
  circles and the model badge removed; only the rendered pictures ship, never the model.

## Disclaimer

These apps run on a rooted head unit. Rooting and installing third-party software is at your own
risk and may affect your warranty. The apps only read data the car already reports, except where
an app's own section names a write. Do not use them in a way that distracts you while driving.
Paget96 Garage is not affiliated with, endorsed by or connected to BMW AG. BMW, iDrive and BMW Operating
System X are trademarks of BMW AG; our look is a design of our own.

## License

Copyright (c) 2026 Danijel Markov (Paget96).

The code is free software under the [GNU GPL v3](LICENSE) (GPL-3.0-only) with additional terms in
[NOTICE](NOTICE): every copy or changed version must keep our credit and show it in the app,

> Based on Paget96 Garage by Danijel Markov (Paget96) - github.com/Paget96/Paget96-Garage

a changed version must be marked as changed and use its own name and icons, and the names and brand
are not licensed ([TRADEMARKS.md](TRADEMARKS.md)). The parts of `kit/` taken from idrive7-apps keep
their MIT license ([kit/LICENSE](kit/LICENSE)).

<sub>Keywords: BMW iDrive 7 apps, BMW MGU apps, MGU Store, iDrive 7 custom apps, BMW Operating System X, BMW OS X look
on iDrive 7, BMW OS X theme, Neue Klasse interface, Panoramic iDrive style, BMW iX3 interface on older BMWs, BMW
G20 3 Series, G21, G22, G26, G30 5 Series, G05 X5, G01 X3, BMW live data, BMW datalog, boost gauge, 0 to 100 timer,
BMW health check, fault codes, BMW exhaust flap control, OPF and GPF load, BMW ambient light colours, light show,
BMW coding, OBD, B48, B58, S58, open source BMW apps.</sub>

