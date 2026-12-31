# Lights

Lights plays with the car's own lights. Ambient: any colour on the ambient light, solid, breathing, a
rainbow, a colour wave, a fade through 2 to 5 colours of your choice (Slow, Normal or Fast) or the engine's power, and how bright, on a see-through cabin you turn with a finger. Shows: light
shows over the outside lamps (high beam, cornering, fog, indicators, parking lights, brake, reverse,
rear fog) and the cabin's colour, on a turning 3D car: ready made ones in Flash, Party, Rear and
Strobe, and your own, edited beat by beat, each at the speed you set. Only while the car stands
still, for a show on private ground. On a G05 or G06, Flash also has Fogs side to side: the front
fogs three flashes on the left, then three on the right, only with the ignition on and the engine off
(not yet tried on a car).

The app works at once: it switches the car's lights through the body
controller the way a workshop tester does, and the car takes them back by itself when the app
stops. The ambient colour you choose stays on when you leave the app, until The car's own colour or Stop all.

The ambient light, the sequences and the flashes come from idrive7-apps' Ambient config (MIT; the
sequences from Paget96's Exterior Lights, PR #254). The ambient colours were seen in a G20 (iDrive 7) and a BMW XM (iDrive 8); the
shows are not tried on a car as Lights yet.

![Lights working](../../docs/media/p96_lights/lights.webp)

## What is special

**New**: built and tested on a PC, not tried in a car yet.

- **Any colour, by region or a single strip** (the strip is New), on a see-through 3D cabin you turn and tap.
- **A colour for each drive mode**, fading over 1.5 s, or a whole saved look (New). Up to 8 saved looks.
- **Roof** (New): the lamps by the reading lights follow in the car's own twelve colours, which Lights learns by itself.
- **While driving** (New), each off until you turn it on: a door line that blinks with the turn signal, dimmer at night, a red flash at the shift point.
- **Power** (New): the harder the engine works, the redder the cabin.
- **Night**: the ambient light off with one press, from a favourite button or a key you choose (New).
- **BMW colours only**: the car's own menu does all the lighting, for those who want exactly that.
- **Light shows on your own car**, built beat by beat on a turning 3D car, started and stopped from the high beam stalk, only while it stands.
- **Charge light** (New): the cabin fills up to the battery's charge.
- **Read coding**: every read is kept as a backup, with what changed since the last one.

| Roof | While driving |
|---|---|
| ![](../../docs/media/p96_lights/ambient-roof.png) | ![](../../docs/media/p96_lights/settings-driving.png) |

## Pages and pictures

| Page | Screenshot |
|---|---|
| Ambient | ![](../../docs/media/p96_lights/ambient.png) |
| Ambient, the car turned, door pockets red | ![](../../docs/media/p96_lights/ambient-turned.png) |
| Ambient, BMW colours only: the car's own menu on its colour 4 | ![](../../docs/media/p96_lights/ambient-bmw.png) |
| Ambient, a saved look for the Sport mode | ![](../../docs/media/p96_lights/ambient-modes-look.png) |
| Ambient, the Power effect | ![](../../docs/media/p96_lights/ambient-power.png) |
| Shows | ![](../../docs/media/p96_lights/party.png) |
| Edit a show | ![](../../docs/media/p96_lights/party-edit.png) |
| Outside | ![](../../docs/media/p96_lights/outside.png) |
| Read coding: reads only, every read kept in the app as a backup | ![](../../docs/media/p96_lights/coding.png) |
| The read as QR codes, to photograph and send | ![](../../docs/media/p96_lights/coding-qr.png) |
| PIN lock: the pad a change opens while it is locked | ![](../../docs/media/p96_lights/pin.png) |
| How to use | ![](../../docs/media/p96_lights/help.png) |
| Settings | ![](../../docs/media/p96_lights/settings.png) |

Units (Metric, Metric with psi, Mph with °C, Imperial) are one setting shared with the other Garage apps (`lib/units.js`): the
headlights' temperature in the Strobe notes follows it; the 90 °C limit itself does not change.

**Open door red** (Settings, Car's own by default): the open door's line is left to the car, so a car that warns by itself
shows its own red. Lights looks for that warning on the first doors opened; once seen, the choice is greyed. Ours: Lights blinks
the line red until the door shuts. Only the line, since every
light is a write of its own to the car and more of them make the blink slower. A door line in two parts can blink as a whole
(second strip, off by default).

**A colour for each drive mode** (Ambient, By drive mode, off by default): pick a colour for Comfort, Sport and Eco Pro, and a
change of mode puts it on the whole cabin. Sport Plus (a hybrid's Boost too) and Sport Individual get a row of their own once the
car has been in them; until you pick a colour there they have Sport's. It is the same write as a colour you tap, to the ambient lights only, also while
driving; a region's own colour goes with the change, and Rainbow and Fade become Solid in the mode's colour, and nothing is sent once the car is locked and left. A colour
tapped by hand, or The car's own colour, stays until the next change of mode; the colours set here do not change. Stop all turns it
off. Fade into the new colour (on by default): at a change of mode the cabin goes from its colour into the new one over 1.5 s, written
as it goes like the other effects, instead of at once. Lights starts with the head unit, so the drive mode colours, a colour kept and Open door red work without opening the app,
and every other Garage app takes the colour the cabin has. A car that never says whether it is locked and left counts as left after
15 minutes without driving and without the app on the screen, so its body unit can sleep.

**A saved look for each drive mode** (By drive mode, with at least one look saved): each mode has a Look button. A tap steps through
the saved looks and back to the plain colour; the mode then puts on the whole look, every region with its own colour, instead of one
colour. A look that is deleted leaves its mode the plain colour again. Not tried on a car yet.

**Power** (Ambient, an effect, only on a car that sends the engine's torque and speed): the harder the engine works, the redder the
cabin; off the pedal it goes back to your colour. Both values are broadcast by the car, nothing is asked for. Full red is the most
power seen since the app started, and at least 80 kW. Not tried on a car yet.

**PIN lock** (Settings, off by default): a 4 digit PIN, typed twice when it is switched on. The first change after opening the app
then asks for it, and Lights stays open until it leaves the screen. Looking around, Night, Stop, Stop all and The car's own colour never
ask. Five wrong tries, then a minute's wait, also over a restart. Forgot the PIN switches the lock off after the app ran for 30
minutes, so nobody is locked out in their own car. The PIN is kept only as a salted hash on the head unit, never in the log or a
report. It stops a passenger's fingers, not a thief: it is a lock of this app, not of the car.

**Lines and Backlight** (Ambient, the chips after All): Lines colours the door lines, the dash and the decor (and the light
blades where a car has them) in one tap, Backlight the door pockets and handles; each shows where the car has two or more of its
regions, and each region can still take its own colour after. A light the car lists without a name Lights knows gets a chip of its
own, Other: light 0x and its number, so it can be coloured too.

**A single strip** (Ambient, a tap on the 3D cabin without turning it): the light of the region under the finger gets a chip of
its own, picked, by its name, and the next colour goes to it alone; it keeps that colour when its region takes another. The
cabin picture shows it as a line or dot in its colour. A second tap on it gives it back to its region. Not tried on a car yet.

**Saved looks** (Ambient, Saved looks): up to 8 looks, each the whole cabin as it was saved: the colour and brightness of every
region, the effect and the drive mode colours. Save the cabin puts what the cabin shows now into the place picked, or into the
first empty one; a tap on a look puts it all on again, with the same writes as picking those colours by hand (nothing in BMW
colours only, nothing once the car is locked and left). Rename (a keyboard on the screen, up to 16 characters) and Delete act on
the place picked. The looks are kept in the app's settings on the head unit.

**Night** (Ambient, the Night button): the ambient light off with one press, and the colour you chose back with the next. It is
the same write as a colour, with brightness 0, held and renewed the same way, so the car has its lights back by itself if the
app stops. It ends too when you pick a colour, an effect, a brightness or a look, with Stop all, and once the car is locked and
left; it is not kept over a restart. A change of drive mode while it is on changes only the colour that comes back. An open door
still lights as it does without it. The interior lamps, the ambient light in the roof and the outside lights are not touched.
Settings, When the app opens: Night (off by default) with Lights saved on a favourite button makes that button the switch:
opening Lights turns the ambient light off, opening it again turns it on. In the first 20 seconds after the head unit starts
opening does nothing, since the head unit can put the last app back by itself. Not tried on a car yet.

**Night by a wheel key** (Settings, off by default, with no key until you pick one): turning it on opens a page that asks you to hold
the key you want; it shows the one the car reported, and OK keeps it. From then on that key held for 2 s and let go turns the ambient
light off, and back on the next time. A short press does nothing here, and the key keeps its own job in the car, so
do not pick one that does something when held. The keys are only read (the body unit's own list), only while the car stands with the
ignition on, and not during a show. A key another Garage app answers to is refused, and left to that app if it takes it later; the
row then says so. A car that does not list its wheel keys: the favourite button above. With the PIN lock on, picking a key asks for
the PIN; the held key does not, like the Night button. The light shows stay on the high beam stalk.
Choose also hears the car's other buttons where the head unit announces them (see Another key in the [Exhaust page](../p96_exhaust/README.md)). Not tried on a car yet.

<img src="../../docs/media/p96_lights/key.png" width="800" alt="Choose a key: the wheel key the car reported, with OK to use it">

**The colour the car shows.** With no colour of ours on, Lights reads the front light's own colour (read only, one request) when the
drive mode or the car's own menu changes, when the lights are given back, when the app opens and every 30 s while Ambient shows, and
tells every Garage app. A car whose body controller does not answer that read is not asked again until the next start (or Look again).

**When the lights do not answer** the Ambient page says so and has Look again. Lights also asks again by itself every 2 minutes
while someone is in the car.
A car whose body module takes a colour but never lists its lights (one colour for the whole cabin, nothing read back) gets
"Not confirmed by the car" and Try BMW colours, which opens BMW colours: there the car's own menu moves, a write the car
answers for. Settings, Send a report then carries how Lights looked for the lights on that car (each read, the write test, the
body module's address), the drive mode as the car sends it, on an M car which M setup (M1 or M2) is on, and BMW colours' place.
A value a unit says it does not have on that car (the lamps now readout, the body module's drive mode) is not asked for again
for 30 minutes, and the report lists which. A value the car never sent shows empty, never as 0.

**With the Comfort tool** (behind IterioDev's Ambient Light and Seats apps) colouring the cabin, Lights writes nothing to the
ambient light and says so, instead of both writing over each other. It only looks at that tool's files.

**BMW colours only** (Ambient, BMW colours, off by default): Lights gives every light back to the car and writes no colour of its
own (no colour, effect, drive mode colour, Open door red, Charge light or show colour). The numbers 1 to 12 are the places of the
car's own Ambient light menu; a tap moves the menu there, as the menu itself does, and the car's own light does the rest: its white
entry light, the reading light, going to sleep. Which colour a number is depends on the car and its coding; once Lights has read one,
its dots show it. Some places are two-tone, the dash white with the floor and the roof in a colour: two dots, the dash above, the
floor below. The Garage apps take the colour of the dash. Back to all colours leaves this page and gives Lights its own colours back.

The write: `ComfortFunctionIuK.ambientLightInteriorColour`, the place only (`FARBAUSWAHL_1` to `12`), every other field left
not filled, so the brightness and the light's other modes stay as they are. Before the first change Lights keeps the place the car
was on, and nothing is written until the car has said it; Back to puts it on again. One write at a time, at least 1.5 s apart, only
a place the car does not show already, never in the demo or while the car is locked and left. Lights changes nothing else in the
car, and the car's own menu can change it back at any time.

**Roof** (Ambient, Roof, off by default): the small ambient lights by the reading lights, front and rear, are on neither of the
lines Lights writes to; the car colours them from its own Ambient light menu. On, Lights moves that menu (the same write as BMW
colours only) to the one of its twelve colours nearest to the cabin's, and writes its own colours to every other light again after
the move. It is the nearest of twelve, rarely the exact colour. Switched on for the first time while parked, it learns the car's
colours at once; until one is known the roof cannot follow, and the page says so. Which colour a number is depends on the car: Learn the colours
(parked, about a minute) steps through the twelve and reads each from the lights on the floor, which the roof goes with (BMW colours tapped one after the other teach it too), or tap the number that suits the colour on
now and Lights remembers it for that colour. The place the car was on is kept first and put on again when no colour of ours is on
or Roof is switched off; a colour the driver picks in BMW's own menu stays until the next cabin colour or drive mode.

<img src="../../docs/media/p96_lights/ambient-roof.png" width="800" alt="Roof: the twelve colours of the car's own menu">

None of these is tried on a car yet.

**While driving** (Settings, While driving): three effects, each a switch of its own, all off by default. They use only what the
car already sends and the same colour write as everything else on the Ambient page:

- **Turn signal glow**: the front door line on the side you signal blinks amber at the signal's own pace until it is over (the
  rear one with it where the car takes colours fast enough); hazard lights: both sides, at every other flash on a slow car. In a right hand drive car the driver's door is on the right.
- **Dimmer at night**: your colours at half brightness once the car switches to night, back after it switches to day.
- **Shift flash**: two lights on the dash (the front door lines on a cabin without them) flash red once, about 300 rpm under the
  red line, only while the car moves and the engine pulls, once a gear. Redline: Auto reads the engine once and uses its own red line,
  or set your own.

Both the glow and the flash are soft unless the car says it is day. An open door, Night, a light show and BMW colours only come first.
Not tried on a car yet.

<img src="../../docs/media/p96_lights/settings-driving.png" width="800" alt="Settings, While driving: Turn signal glow, Dimmer at night, Shift flash and Redline">

**Flashes from the stalk** (Settings, off by default): parked, 2 to 5 quick pulls of the high beam stalk (as set) start the Flash show you played last; holding the stalk while it flashes stops it (Hold the stalk to stop: 0.5, 1 or 2 s), also when a flash switches the stalk's signal off for a moment under your hand. It reads the car's own flasher status every 100 ms only while it is on (on a car whose flasher status stays off, its main beam), and starts nothing while the car moves or is locked and left.

**Charge light** (Settings, off by default): while a plug-in hybrid or an electric car charges, the cabin's ambient
light fills front to back up to the charge level for about six seconds, once when charging starts and again at each
10 %, amber when low and green near full, then every light goes back to the car. It reads the charge from the Electric
app, so Electric has to be installed and running; nothing is lit while the car is locked and left. Not tried on a car
yet.

## Reading the coding

Outside, **Read coding** reads the coding of the body controller, both headlight units and the engine unit with UDS
ReadDataByIdentifier only (their SVK, F101, and every record from 3000 to 3FFF that answers): nothing in the car
changes. Every read is kept in the app's folder (`coding/<time>.json`) and never overwritten or deleted: it is the
backup a change to the coding starts from, and an undo goes back to it. What was found once is
remembered (`coding-map.json`): the next read asks only that and goes on where the search stopped, also after Stop, after the
ignition went off or the car was locked. It waits for the ignition and goes on by itself; a unit that did not answer because the car was off is never shown as read. After a read the places that changed since the read before are listed, byte by byte: read, change a setting with a coding app (start-stop and its memory in the engine unit, as BimmerCode names them), read again, and its place is known for this car's software. **Full search** goes over everything from the beginning. **Show as QR codes** puts the newest read on
the screen as codes to photograph; `python tools/coding_decode.py <photos> --out read.txt` joins them again.

## More about it

| More pictures | |
|---|---|
| Ambient, Fade through three colours | ![](../../docs/media/p96_lights/ambient-fade.png) |
| Ambient, Backlight: door pockets and handles in one colour | ![](../../docs/media/p96_lights/ambient-backlight.png) |
| Ambient, Night: the ambient light off with one press | ![](../../docs/media/p96_lights/ambient-night.png) |
| Ambient, Saved looks | ![](../../docs/media/p96_lights/ambient-looks.png) |
| Shows on a car that flashes the high beam only (BCP_SP21) | ![](../../docs/media/p96_lights/shows-high-beam.png) |

**Ambient.** Lines (door lines,
dash and decor) and Backlight (door pockets and handles) take a colour in one tap. Saved looks keeps up to 8 whole-cabin
looks, each back with one tap. A colour per drive mode can fade into the new one over 1.5 s at a change of mode. An open
door can blink red, and with a door open the footwells keep the car's own entry light. **Outside:**
the car's own light settings and the lamp outputs read live. **While driving**, each effect off until you turn it on: a door line blinks amber
with your turn signal, your colours dim at night, and the dash flashes red at the shift point.

**Safety.** Colours and shows go to the car at once (Demo data stays on the drawing). The shows run only while the car stands still,
for a show on private ground: each flash lasts at most 150 ms and the car switches it off itself, a run stops by
itself after 30 s, when the car moves, when you leave the app, and with Stop all on every page.

- The ambient colours were seen in a G20 (iDrive 7) and a BMW XM (iDrive 8). The roof lamps, the effects while driving, the held key, the saved looks
  by drive mode and the shows are not tried on a car yet.
- A show runs slower on the car than in the picture when a beat has many lamps or a new cabin colour: the car takes one request at a time. Smooth fades the picture only; on the car a show steps.
- Which lamps a car has is not read yet: every body controller of these cars has the same twelve light functions.
- On a BCP_SP21 body controller only the high beam flashes (High beams and Police), and only while the car's last speed reading, at most 5 s old, is 0. Shows then lists only those two.
- The Outside settings are kept, not written yet: writing waits for a read of the car's own coding first.

**Works with.** BMWs with the MGU Store on iDrive 7 or 8 and a body controller of the G series (BDC); the ambient
lights the body controller lists decide the regions shown.

**Settings.** The Display block (the same in every Paget96 Garage app), then Lights' own: Open door red (the line on an open door
blinks red), its second strip for a door line in two parts (off by default, both blink about half as fast), and Charge light.
Under Ambient, **BMW colours only** (off by default) gives every light back to the car: Lights writes no colour of its own, and a
tap on 1 to 12 moves the car's own Ambient light menu to that place, as the menu itself does. The apps go with the colour of the dash, and Back to
all colours brings Lights' own colours back.

<!-- howto -->
## How to use

The same steps and moving pictures are in the app: tap **?** (How to use).

<table>
<tr>
<td width="400"><img src="../../docs/media/p96_lights/howto/ambient-light.webp" width="400" alt="Ambient light"></td>
<td><b>1. Ambient light</b><br><br>Ambient: pick a colour, an effect and how bright, for every light at once (All) or one region (Dash, Front doors, ...). It stays on when you leave the app and comes back at the next start. The car's own colour gives the lights back to the car.<br><br>Turn the cabin with a finger to see each region. The colour goes out over the body controller, about five writes a second, so a moving effect is gentle rather than fast.<br><br>Roof: the small lights by the reading lights take their colour from the car itself. Open Roof, switch it on and they follow the cabin in the nearest of the car's twelve colours.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_lights/howto/saved-looks.webp" width="400" alt="Saved looks"></td>
<td><b>2. Saved looks</b><br><br>On the Ambient page, Saved looks keeps up to 8 looks: every region's colour, the effect, how bright and the drive mode colours. Set the cabin as you like it, then Save the cabin. A tap on a look puts it all on again.<br><br>Pick a look to save over it, rename it or delete it. Looks stay on this head unit.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_lights/howto/night.webp" width="400" alt="Night"></td>
<td><b>3. Night</b><br><br>On the Ambient page, Night turns the ambient light off with one press. The colour stays chosen and comes back with the next press, with any colour you pick, or once the car was locked and left.<br><br>With a favourite button: Settings, When the app opens: Night, then save Lights on that button.<br><br>With a wheel key: Settings, Night by a held key, and hold the key you want. Then standing still, hold it for 2 s.<br><br><b>An open door still lights the footwells as the car does. The interior lamps, the ambient light in the roof and the outside lights are not touched.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_lights/howto/while-driving.webp" width="400" alt="While driving"></td>
<td><b>4. While driving</b><br><br>Settings, While driving: three effects, each off until you turn it on.<br><br>Turn signal glow: the door line on that side blinks amber with the signal; hazard lights: both sides.<br><br>Dimmer at night: your colours at half brightness.<br><br>Shift flash: two lights on the dash flash red once, just before the red line.<br><br><b>Not with a door open or during a show. Not tried on a car yet.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_lights/howto/light-shows.webp" width="400" alt="Light shows"></td>
<td><b>5. Light shows</b><br><br>Shows: ready made light shows over the car's own lamps (Flash, Party, Rear, Strobe) and your own (Yours): copy one, then switch each lamp and the cabin's colour on each of 16 beats. - and + set the speed.<br><br>The car on the page plays the show as it runs; turn it with a finger. Only while the car stands still.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_lights/howto/a-show-from-the-stalk.webp" width="400" alt="A show from the stalk"></td>
<td><b>6. A show from the stalk</b><br><br>No screen needed: parked, pull the high beam stalk towards you a few times quickly and the Flash show you played last starts (the first one if you have not played one). Hold the stalk pulled for 2 s and the show stops.<br><br>Settings, Flashes from the stalk: Off, or 2 to 5 pulls; Hold the stalk to stop: 0.5, 1 or 2 s. Light control must be Armed. A pull counts only when it is short and the next comes soon after; a long pull is the high beam itself. Only while the car stands still: it stops as soon as the car moves.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_lights/howto/outside-lights.webp" width="400" alt="Outside lights"></td>
<td><b>7. Outside lights</b><br><br>Outside: the car's own light settings, as a coding tool sets them: rear fog lights, indicator flashes on a tap, lights fully off, rear lights with the DRL, the DRL's brightness.<br><br>Writing needs the car's coding read first; each change then gets a backup and an undo.<br><br>To find where a setting lives (start-stop in the engine unit, for one): Read coding, change it with a coding app, Read coding again. The places that changed show beside the reads.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_lights/howto/pin-lock.webp" width="400" alt="PIN lock"></td>
<td><b>8. PIN lock</b><br><br>Settings, PIN lock (off by default): choose a 4 digit PIN. From then on the first change after opening Lights asks for it, once until you leave the app.<br><br>Looking around, Stop, Stop all, Night and The car's own colour never ask. What you set before goes on by itself.<br><br>Forgot the PIN on the pad turns the lock off after 30 minutes with the app running.<br><br><b>After 5 wrong tries the pad waits a minute. The PIN stays on this head unit and is not in a report.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_lights/howto/it-works-at-once.webp" width="400" alt="It works at once"></td>
<td><b>9. It works at once</b><br><br>A colour, an effect or a show goes to the car as soon as you choose it, the way a workshop tester switches the lights, and the car gets its own lights back when the app stops (The car's own colour, or leaving a show). Light shows and flashes only while the car stands still.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/howto/demo-data.webp" width="400" alt="Demo data"></td>
<td><b>10. Demo data</b><br><br>Demo data shows sample values, so every page can be seen without a car. It is Off unless you turn it on in Settings, Display: Paget96 Garage never turns it on by itself.<br><br>While it is on, the word DEMO stands in amber at the foot of the menu on the left. Tap it (or press the knob on it) and the car's own values are back at once. Demo car, in Settings while the demo is on, picks the engine the samples show.<br><br><b>Demo Off and no answer from the car yet: the values stay empty.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/howto/send-a-report.webp" width="400" alt="Send a report"></td>
<td><b>11. Send a report</b><br><br>Something wrong, or a value missing? Settings, Send a report. First a screen shows every line that goes in: the app and its version, iDrive and firmware, the engine as the app found it, your changed settings and the last warnings and errors of the app. No location, nothing about your phone, and the VIN only if you tick it.<br><br>Then a QR code: scan it with your phone camera and our page opens with the report. Tap Open GitHub, sign in (free), write what happened and send it. The car needs no internet and no account, and every report helps us fix things faster.<br><br><b>Nothing is sent until you send it from your phone.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_lights/howto/your-data.webp" width="400" alt="Your data"></td>
<td><b>12. Your data</b><br><br>Everything the app reads or works out stays in its own folder on the head unit: settings, runs, trips, faults and its log. No account, no analytics, no ads, no tracking.<br><br>Datalog reads your position for its lap timer, and to remember E85 stations if you turn that on, and never sends it; Standby's Weather, off until you turn it on, sends it to about a kilometre, or only the place you pick. The VIN stays in the car and goes into a report only if you tick it. Only Health (Describe faults) and Standby (Weather) use the internet, through your phone and only when you ask or turn it on, and they send nothing else about the car.<br><br><b>The whole page: docs/DATA.md on github.com/Paget96/Paget96-Garage.</b></td>
</tr>
</table>
<!-- /howto -->
