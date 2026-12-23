# What every app shares

The button you choose, day and night, one look, and the rules every Garage app follows.

**New**: built and tested on a PC, not tried in a car yet.

## Your buttons, your functions

**Hold the button you want, and the app shows which one the car reported. Tap OK and it is yours.** No list to search
and no special wheel needed: any wheel key your car lists, and any other button in the car the head unit tells apps about.

| The app names the button you hold | The function and its key, in Settings |
|---|---|
| ![Choose a key: the app shows the button it saw, with OK to use it](media/p96_exhaust/key-any.png) | ![Settings, Flap by a held key](media/p96_exhaust/settings-key.png) |

| Hold it for | And |
|---|---|
| **Exhaust**, about 2 s | the flap opens, closes or goes back to auto while you still hold it, also while you drive, and a sign says what it did, on the HUD or the iDrive 7 cluster, with a tone if you want one |
| **HUD**, 1 to 3 s | the head-up picture goes on or off, or to its next layout, also while you drive |
| **Lights**, 2 s | Night: the whole ambient light off, and back with the next hold |
| **Standby**, on its screen | the next page, or the steering wheel heating |
| **Datalog**, 4 s | xDrive off and on again, on the stability units where it is confirmed; for a closed road or a track |
| **Health**, 1 to 3 s | the last 10 minutes of the car are kept, for the fault that is gone before you can look |
| **Video**, 1 to 3 s | play or pause |
| **Active Sound**, 2 s (New) | the engine sound on or off, also while you drive |
| **The high beam stalk**, 2 to 5 quick pulls | your light show starts; holding the stalk stops it |

- **Off until you turn it on**, works with the app closed (Standby and Video: while they are on the screen), and only while the
  car stands with the ignition on; the exhaust flap, the HUD and Active Sound also on the road (New). A short press stays the button's own job.
- **Safe by design.** The buttons are only read. Resume and anything named after the brakes, gears, stability, the engine,
  hazard lights or cruise control is refused, and so is a key another Garage app already uses. Tap the key's name to try it.
- **No keys listed by your car?** The app says so, and the same functions work from a favourite button (Settings, When the app opens).
- **Honest limits (New).** Cancel is the one key whose place is proven. Buttons outside the wheel's own list work only in an app
  the Store built in your car from a branch of this repository; the ready made packages hear the wheel's list. Which
  buttons a car announces differs from car to car.

## Day and night

| By day | By night |
|---|---|
| ![Health in the Light theme](media/theme-day.png) | ![Health in the Dark theme](media/theme-night.png) |

- **Every app has a day and a night look.** Theme on Sunrise / sunset follows the car's own day and night signal; Light and
  Dark hold one. One switch for all the apps.
- **A night clock that does not glare.** Standby becomes the time alone, large and dim on black, from 100 % down to 15 % bright,
  with the outside temperature, the speed, both or nothing under it.
- **The cabin at night.** Night turns the ambient light off with one press. **New:** Dimmer at night puts your
  colours at half brightness when the car switches to night, and the effects while driving turn soft.

| The night clock | Night in Lights |
|---|---|
| ![Standby at night](media/p96_standby/night.png) | ![Lights: Night](media/p96_lights/ambient-night.png) |

## The look and the feel

- **BMW's newest look on iDrive 7 and 8**: a deep page with a drifting aurora, thin lines instead of boxes, a side menu, light
  that glows where you are ([more about it](#bmw-operating-system-x-on-your-idrive-7)).
- **It takes the colour of your cabin, live.** The page, titles and accents follow the ambient light, also when a drive mode changes
  it. Green, amber and red never change, because they mean something. No ambient light? Nine colours to pick from.
- **A real 3D car you turn with a finger**, in your own car's paint code. **New:** it keeps every angle it has drawn, so turning it
  took 1.2 s of processor time instead of 7 in our PC test, and the car stays under your finger.
- **Up to 60 fps, and nothing at all while nothing moves.** Values glide, colours fade, pages come in; nothing jumps.
- **Drawn by [our own GPU renderer](BUILDING.md#our-renderer)**, made to step back for BMW's own popups and warnings.
- **Read from the driver's seat**: one scale of large text in every app, big touch areas, the iDrive controller everywhere.
- **Every card explains itself**: an (i) with what it shows, what is normal and a moving drawing, and How to use with an
  animation for every topic.
- **Laid out for each screen**: 1920 x 720 on iDrive 7 and 2880 x 960 on iDrive 8, edge to edge.
- **English and Russian**, changed once for all the apps.

## In every app

- **Only what your car has.** A page, a value or a button appears once your car has sent it. Three cylinders to a V8, diesel, plug-in
  hybrid or electric: found from the car's own answers.
- **Set once, for all**: theme, colour, units, pressure, torque, language and the side of the steering wheel.
- **Real data unless you choose demo**, and demo always says DEMO.
- **Careful with your car.** The apps mostly read. Each thing they can change is [listed](SAFE_USE.md), and it starts only from
  your own tap, or from a rule or a switch you turned on.
- **Private**: no account, no ads, no tracking, nothing sent by itself ([Your data](DATA.md)).
- **PIN lock** in Exhaust, Lights and Health for a passenger's fingers.
- **A report that helps**: a QR code opens it on your phone, you see every line first. **New:** the whole log as one file, over the car's own Wi-Fi.
- **Free and open source**, GPL-3.0: every line is here to read.

| What you see live | |
|---|---|
| **Boost** against its target, intake and charge air, oil, coolant and gearbox temperatures | Datalog |
| **0 to 100, 402 m, trap speed**, weather corrected times, a dyno sheet and what holds the car back under load (what to upgrade first) | Datalog |
| **Exhaust after the catalyst, particulate filter load and soot**, the flap's state and your own flap rules | Exhaust |
| **Every control unit's faults** with freeze frames, misfires per cylinder, lambda, VANOS, battery, service, tyres | Health |
| A calm **clock** with outside temperature, battery and range for waiting and night drives | Standby |
| **Ice risk** from the outside temperature and its trend, and an estimate of the **side wind** from your steering | Road Conditions |
| **Ambient light** by region, and **light shows** over the outside lamps, ready made or your own | Lights |

> **Which iDrive.** Every app is offered on every head unit the MGU Store runs on: iDrive 7 and iDrive 8 (the
> Store knows only these two and tells them apart by the HMI that runs, so a version in between, such as 8.5, shows up
> as one of them wherever the Store installs). iDrive 6 (NBT EVO) and iDrive 9 are not head units the Store installs on,
> so nothing from here can be installed there. Video and Active Sound are the exceptions: iDrive 7 only for now, and not a download
> yet. On a head unit no one has tried
> yet, send a report from the app's Settings: that is how support for it gets fixed.

## BMW Operating System X on your iDrive 7

**Our idea: bring the feel of BMW's newest system to the cars we already drive.** BMW Operating System X (BMW OS X,
the Neue Klasse interface of the new iX3 and its Panoramic iDrive) only comes in the newest cars. Paget96 Garage
brings its look to iDrive 7 (MGU) cars, G20, G22, G30, G05 and the rest: the deep blue page with its slowly
drifting aurora light and fine specks, the cyan selection fading out to the right, the side menu with its back
arrow at the top, flat tiles, thin lines instead of frames, Light, Dark and Sunrise / sunset themes, the accent
following your ambient light, and a real 3D G20 you turn with a finger, painted in your car's paint code (Settings,
Display) or the theme's colour, its lamps lit one by one as the app needs them. The apps work on every car with
iDrive 7 or 8; the 3D car is a G20, and models of other cars are welcome as a pull request. Every page of every app, drawn by our own GPU renderer at 60 fps. A design
of our own after BMW's, not BMW software: see the [Disclaimer](../README.md#disclaimer).

## How every app works

Every Paget96 Garage app follows the same rules, so once you know one, you know them all.

- **One look, the car's own.** Every app looks like BMW's newest system (Operating System X, as on the iX3;
  bringing it to iDrive 7 was our idea, see [BMW Operating System X on your iDrive 7](#bmw-operating-system-x-on-your-idrive-7)):
  a deep blue page lit softly from above with a drifting aurora, values sitting straight on it with thin lines between them instead
  of framed cards, a menu on the left with an icon and a name for each page (the one you are on in light blue),
  choices as a dark field with the chosen one underlined and glowing, sliders with ticks and a square plus,
  lists as slightly lighter tiles, a large faint word behind a page, thin type and small corners. The menu
  also holds How to use and Settings.
- **One app per topic.** No thirty small apps: each app holds everything about its topic.
- **Every card explains itself.** Tap a card with an (i) for what it shows, where the value comes from
  and what is normal, with a picture or an animation.
- **Every chart has its values.** Axes with numbers and units; rings show their scale.
- **Smooth, and light on the head unit.** 60 fps while you touch or the page moves, 30 for live values, nothing
  drawn while nothing changes; values glide, nothing jumps. Frame rate (Auto, 15, 30 or 60) and renderer can be
  changed in Settings.
- **Only what your car has.** A card, page or button appears only when your car reports that value or
  has that function.
- **Every engine.** Three to eight cylinders, one or two turbos, a V8 with two engine units, diesels, plug-in
  hybrids and electric cars: each app finds the engine from the car's own answers (cylinder count, engine units,
  fuel) and lays its pages out for it, never for one car. Each app's "Works with" says what differs.
- **Real data unless you choose demo.** Demo data in Settings is Off or On, and Off by default: the app shows
  only what your car sends, or WAIT and empty cards until it answers. Nothing turns the demo on by itself. While
  it is on, an amber DEMO pill sits where LIVE does and every card says DEMO; tap the pill (or press the knob on
  it) and the car's own values are back at once. Demo car picks which engine the samples show.
- **Colours mean something.** Green is fine, amber look at it soon, red now. The accent follows your
  front ambient light, but data colours never change.
- **Read first.** The apps mostly read what the car already reports. What they can change, only by your own tap or a rule or switch
  you turned on: the fault and info memory and a service item (Health), the exhaust flap (Exhaust), the car's lights (Lights),
  xDrive and the DSC buttons (Datalog), a plug-in hybrid's driving mode (Electric) and the steering wheel heating (Standby). The list,
  app by app: [docs/SAFE_USE.md](SAFE_USE.md).
- **On the button you choose.** Where a function makes sense on a button, hold the one you want and the app takes it
  ([how](#your-buttons-your-functions)).
- **Day and night.** Sunrise / sunset follows the car's own day and night; Light and Dark hold one ([how it looks](#day-and-night)).
- **Edge to edge.** Every app takes the whole screen: the side menu and its < start at the screen's left edge,
  with the same margin the pages use. There is no setting for it.
- **Settings like the car's.** A list of sections on the left (the app's own, All apps, Display, Demo, Time, What's new, About) and
  the chosen section's settings on the right, so every control has room.
- **Set once, for all apps.** Settings, All apps: Theme (Sunrise / sunset, Dark or Light), Follow ambient lighting (on by
  default), Colour (nine to pick from, used when the car has no ambient light or following is off), Steering wheel (left or right, for the pictures of the car), Language (English or Russian) and Units, with Pressure and Torque of their own. A change in one
  Garage app reaches all the others at once (within a second), and the page says so.
- **The volume is seen.** Where a Garage app's picture lies over the car's own page, the car's volume bar is under it, so the app
  shows the level itself for 2 seconds when you turn the volume. It needs Datalog or Video installed, and only listens. Not tried in a car yet.

  ![Settings, All apps](media/settings-all-apps.png)

- **What's new (New).** Every app's Settings has a list of what its versions brought, the newest first, so an update never
  leaves you guessing what changed.

  ![Settings, What's new in Health](media/settings-whats-new.png)

- **Codes instead of typing (New).** Settings, About: tap Suggest an idea or any of our names and its QR code takes the donate
  code's place. Scan it with your phone; a second tap brings the donate code back.
- **Send a report.** Every app has it in Settings, About: see [Send a report](REPORT.md).
- **Your popups stay on top.** An app must never cover the car's own popups (work in progress).
