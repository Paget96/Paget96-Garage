# Standby

Standby is a calm screen for waiting in the car and for night drives. A big clock whose digits never
move, the date, and under it the outside temperature, the 12 V battery and the range. After a few
seconds the menu fades out and only the clock stays; a tap brings it back. At night only the time
stays, large and dim on black, in the app's colour (the cabin light's, with Follow ambient lighting). Glance shows the car at a glance, Last drive this drive and today. Standby only
reads, except the steering wheel heating, which is off until you set it.

![Standby working](../../docs/media/p96_standby/standby.webp)

## What is special

**New**: built and tested on a PC, not tried in a car yet.

- **A night clock that does not glare**: the time alone on black, from 100 % down to 15 % bright, following the car's own day and night.
- **Digits that never move**, and a menu that fades out until you tap.
- **Where you parked**: a note on the clock until you drive off.
- **A trip book that writes itself**, and the distance and consumption since you last refuelled.
- **Valet log** (New) behind a PIN: how far, how fast and how long, while someone else had the car.
- **Weather** (New): six days where you are, found by itself, or for a place you pick.
- **Charging** (New) for a plug-in hybrid or an electric car, and **Now playing**.
- **Steering wheel heating from one button** (New), a favourite button or a key you choose.

## Pages and pictures

| Page | Screenshot |
|---|---|
| Clock | ![](../../docs/media/p96_standby/clock.png) |
| Clock, the menu faded out | ![](../../docs/media/p96_standby/clock-quiet.png) |
| Clock at night | ![](../../docs/media/p96_standby/night.png) |
| Clock at night with seconds, speed and 25 % brightness | ![](../../docs/media/p96_standby/night-seconds.png) |
| Glance | ![](../../docs/media/p96_standby/glance.png) |
| Last drive | ![](../../docs/media/p96_standby/drive.png) |
| Trips: every drive, the months, since refuelling | ![](../../docs/media/p96_standby/trips.png) |
| Charging, on a plug-in hybrid | ![](../../docs/media/p96_standby/charging.png) |
| Weather, where you are or for a place you pick | ![](../../docs/media/p96_standby/weather.png) |
| Weather: choosing the place | ![](../../docs/media/p96_standby/weather-place.png) |
| Card info | ![](../../docs/media/p96_standby/popup.png) |
| How to use | ![](../../docs/media/p96_standby/help.png) |
| Settings | ![](../../docs/media/p96_standby/settings.png) |

## Pages

- **Clock:** the time, every digit in a slot as wide as the widest digit, so nothing shifts when a
  minute passes. The date, and the outside temperature (blue when ice is possible), the 12 V battery
  and the range under it. The menu (name, tabs, buttons) fades out after the set delay; tap anywhere
  to bring it back. At night it becomes the quiet night clock: the time alone, larger, on black, down to 15 % bright, with
  the outside temperature, the speed, both or nothing under it. Small seconds or a blinking colon if you want them.
- **Glance:** outside with the ice warning (possible from 3 °C down, likely from 0 °C down), the 12 V
  battery, range and fuel, doors (an open bonnet named first, then the boot, then the doors; the windows, the sunroof and the lock where the car sends them), seat heating (a level per
  seat) and the steering wheel (a small wheel, orange while its heating is on, shown only when the car has
  wheel heating), and the climate (on or off, A/C, fan). Where the car sends the cabin temperature, a Cabin card takes
  the climate's place: the temperature inside, blue while the climate cools to the set temperature, orange while it heats,
  grey with the fan only or the climate off. On a plug-in hybrid or an electric car with
  the Electric app installed, also its battery: the charge, the electric range and, while charging, the
  power and the time to the charge target (Standby reads them from Electric and asks the car nothing).
  With a tank the range and its litres turn yellow under 70 km and red under 50 km, or as soon as the car says the tank is on its reserve; without the litres the range turns
  amber under 60 km, under 50 km on an electric car.
  After a drive, a Parked here card: tap Write and type where you left the car (the level, the spot, the street, up to
  100 characters) on the screen's keyboard. The Clock shows the note above the time until the car drives off.
- **Last drive:** this drive, or the last one: distance, time, average, the trip computer's fuel
  figure (blue up to 9.9 l/100 km, white to 12.9, yellow to 15.9, red from 16) and the outside temperature on the way. Today: every drive of the day on one line.
- **Trips:** a trip book that writes itself. Every drive with its date, time, distance and, from 2 litres on, the fuel; the
  distance of the last six months; and the distance, litres and consumption since you last refuelled. The newest 400 trips are
  kept on the head unit and go nowhere else. For this Standby now starts with the head unit.
- **Valet:** a valet log. Before you hand the car to a valet or a garage, tap Valet on and choose a 4 digit PIN. While it
  is on, Standby notes the top speed, the top engine speed, the distance driven and every time a limit was passed (speed,
  engine speed, distance driven), with its peak and how long it lasted. Back at the car, Valet off and the PIN show the
  log and switch it off; Clear the log empties it. Five wrong PINs, then a minute's wait; restarting the app does not reset the count or the wait.
- **Charging** (a plug-in hybrid or an electric car with the Electric app installed): the battery's charge in large figures, the
  power going in, the time the charge target is reached, and the charge and range added since the charge began. It takes the
  clock's place by itself while the car charges (Settings, Charging page by itself, on by default) and afterwards keeps the last
  charge. The beginning is the first moment the head unit was awake while the car charged. The values are Electric's; Standby asks
  the car nothing for them. Not tried on a car yet.
- **Weather** (Settings, Weather page, off until you turn it on): the weather now and for the next six days where you are,
  with each day's lowest and highest temperature on one scale and how likely rain or snow is. The place is found by itself: our
  Datalog app, which has to be installed, tells Standby where the car is. For another place, or without Datalog, type a town and
  pick it from the list; typing waits while the car moves. It comes from [Open-Meteo.com](https://open-meteo.com/)
  over your phone's internet (the MGU Store's Internet uplink), only while the page is open. Where you are is
  sent to about a kilometre; with a place picked, only its name and coordinates. Without internet the last forecast stays, with its time. Not tried on a car yet.
- **Now playing:** the song the car plays from a phone over Bluetooth, CarPlay, Android Auto or USB: the album cover,
  title, artist, album and how far into the song, over a soft light in the cover's colours that drifts while it plays.
  The cover shows when the player hands one over as a plain JPEG of up to 2 MB; otherwise a sleeve in the album's own
  colours takes its place. It only shows; play, pause and skip stay on the car's buttons.

Every card has an (i) that explains it, and How to use walks through the app.

## What it reads from the car

Only broadcast signals, except one read: the outside temperature, the 12 V charge and the engine speed for the valet log (CDS), range and
fuel in the tank, the odometer and the trip computer's average (KombiIF), speed (Vehicle2), the car's day or night
(Vehicle), the doors, bonnet and boot (DoorsWindowsRoofMirrors: its one door message where the car sends it, else the older
one), seat heating (Climate), steering wheel heating,
the climate control, A/C and the set temperature (ClimateMaster), the blower and the cabin temperature (Climate2) and whether the car is locked and
left or has its ignition off after a drive (VehicleCondition). The 12 V voltage has no broadcast signal, so it is read from the engine
unit's battery sensor (22 5853), or where a car has none (diesels, some M engines, electric cars) from the supply of the
engine, gearbox or high-voltage battery unit (22 F442), through the kit's read-only link, every 10 seconds and only while
Clock or Glance is on the screen, never while the car is locked and left. A reading another Paget96 Garage app took in
the last 3 seconds is used instead of asking again, and only one of these apps asks the car at a time.

A card, a row or a small value appears only once your car has sent its value.

## Limits

- The clock and the live values run in a G20 (iDrive 7); what is marked New above is not tried on a car yet.
- Windows and the central lock are found by the names of the door panel's fields, the sunroof by statusSHD and
  positionSHD; whether your car sends them, and under which names, is not known yet. Without them the card shows the
  doors only. A door switch or a window that says nothing valid (2 or 3 on a door, 150 and up on a window) is left out.
- The distance of a drive comes from the speed signal: close, not exact. On Trips a drive of 50 km or more takes the
  odometer's, when the two agree within 10 %.
- Litres on Trips come from the tank, which the car gives in whole litres and which moves on every slope: they are about right,
  and l/100 km is shown only once 5 litres were used. A refuelling is a rise of 5 litres or more that stays for two minutes.
- Fuel on Last drive is the car's trip computer average (trip 1), and only in l/100 km.
- Range comes from the car in km; with Units on Imperial it is shown in miles.
- The info texts and their drawings still say km and °C.
- The Parked here card comes when the car stands with the ignition off after a drive of 50 m or more, as VehicleCondition
  says; a car that does not send it gets the card once it has stood for 3 minutes, or when Standby stops. The note is
  kept in the app's data folder only, never in the log or a report. The keyboard has digits, letters A to Z and a dash.
- Last drive keeps today's drives, Trips the newest 400 and two years of months, both in the app's data folder.
- Weather needs the MGU Store's Internet uplink and a phone with internet. The forecast is renewed every 15 minutes while the
  page is open; nothing is fetched in the background. Open-Meteo is free for open source and non-commercial use; its data is
  under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- The valet log keeps its PIN only as a salted hash, and the log in the app's data folder, never in the log or a report.
  No position is read: its distance is the one driven, from the speed. Its limits are in km/h, rpm and metres, taken when
  it goes on. It is a log, not a lock: it notes what happened and stops nothing. Not tried on a car yet.
- The head unit sends no word before it switches off, so a drive is saved every minute and the last minute can be missing;
  such a drive goes into Trips at the next start. The head unit's clock can be wrong for a few seconds after a start: a drive
  moves with the clock when it is set, and nothing is dated by a clock before 2025.

## Works with

Every BMW with the MGU Store on an iDrive 7 or iDrive 8 head unit, petrol, diesel, hybrid or electric: Standby shows what the car
broadcasts. On an electric car the range card has no fuel line. Settings, Demo car shows each.

![Glance on an electric car](../../docs/media/cars/standby-electric.png)

## Settings

- **Renderer, Frame rate, Follow ambient lighting, Demo data:** the same in every Paget96 Garage app. Demo data is
  Off or On, Off by default; while it is on the header says DEMO (tap it to turn it off) and Demo car shows here.
- **Send a report** (Settings, About): see [Send a report](../../docs/REPORT.md).
- **Clock:** as the car (12 or 24 h, as iDrive is set), or always 24 h or 12 h (with AM and PM).
- **Night dimming:** Auto (the car's own day and night, else 20:00 to 07:00), On or Off.
- **Clock at night:** Quiet (only the time, on black) or As by day (the date and the small values stay, dimmer).
- **Brightness at night:** 15, 25, 40, 60 or 100 % of the quiet clock's figures. The screen's own backlight stays the car's.
- **Under the night clock:** Outside, Speed, Both or Nothing. The speed is the true one, not the dashboard's.
- **Seconds:** None, Colon (it blinks) or Seconds, small beside the time, day and night.
- **Hide the menu after:** 5, 10 or 30 seconds, or Never.
- **Trip book:** on or off. Off, no new trip is written down; those already there stay.
- **Parking note:** on or off, on by default. Off, Glance has no Parked here card and the Clock no note.
- **Charging page by itself:** on or off, on by default, shown only on a car with a high-voltage battery.
- **Weather page:** on or off, off by default. On, the Weather page is in the menu; off, nothing is fetched and nothing sent.
- **Valet log: speed, engine speed, distance:** the limits, 45 km/h, 3500 rpm and 500 m driven by default.
- **Units:** Metric, Metric with psi, Mph with °C or Imperial, one setting shared with the other Garage apps. The outside
  temperature, range, distances and the average speed follow it; the ice warning still goes by 3 °C and 0 °C.

## More about it

| More pictures | |
|---|---|
| Glance after a drive: Parked here | ![](../../docs/media/p96_standby/glance-parked.png) |
| Clock with a parking note | ![](../../docs/media/p96_standby/clock-parked.png) |
| Valet: what happened while you were away | ![](../../docs/media/p96_standby/valet.png) |

Put Standby on a favourite button and one press switches the steering wheel heating (Settings, When Standby opens; only on a car that has the heating). A wheel key you pick can do the same, or turn the page, while Standby is on the screen and the car stands (Settings, By a held wheel key; off until you turn it on).

- **Clock:** every digit in a slot as wide as the widest digit, so nothing shifts when a minute
  passes. Under it the date, outside (blue when ice is possible), the 12 V battery and the range.
- **Glance:** outside with the ice warning (possible from 3 °C down, likely from 0 °C down), the 12 V battery,
  range and fuel, doors (windows, the sunroof and the lock where the car sends them), seat heating (a level per seat) and
  the steering wheel (a small wheel, orange while its heating is on), the climate. After a drive, a Parked here card: tap
  Write and type where you left the car (up to 100 characters) on the screen's keyboard; the Clock shows the note above the
  time until the car drives off. The note stays on the head unit only.

**What it reads.** Broadcast signals only (outside, 12 V charge, range and fuel, the trip computer's average, speed, day
or night, door switches, seat and wheel heating, climate, A/C, blower, locked and left), plus one
read: the 12 V voltage from the engine unit's battery sensor (22 5853), or from another unit on cars
without it (22 F442), through the kit's read-only link, every 10 seconds and only while Clock or Glance is shown. A card appears only once your car
has sent its value.

- Windows and the central lock are found by field names that are not confirmed yet; without them the
  card shows the doors only.
- A drive's distance comes from the speed signal, not the odometer. Fuel is the trip computer's
  average, in l/100 km only.

**Settings.** The Display block (the same in every Paget96 Garage app), then Clock (24 h or 12 h), Night dimming
(Auto, On, Off; Auto follows the car's day and night, else 20:00 to 07:00) and Hide the menu after
(5, 10 or 30 seconds, or Never), and Parking note (on by default; off, Glance has no Parked here card).

<!-- howto -->
## How to use

The same steps and moving pictures are in the app: tap **?** (How to use).

<table>
<tr>
<td width="400"><img src="../../docs/media/p96_standby/howto/the-clock.webp" width="400" alt="The clock"></td>
<td><b>1. The clock</b><br><br>Standby is a calm screen for waiting in the car and for night drives. The big clock keeps every digit in its own slot, so nothing on the screen moves when a minute passes.<br><br>Under it: the date, and the outside temperature, the 12 V battery and the range, each when your car reports it.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_standby/howto/the-menu-fades.webp" width="400" alt="The menu fades"></td>
<td><b>2. The menu fades</b><br><br>On the Clock page the menu on the left slides away after a few seconds (Settings: Hide the menu after). Tap anywhere and it is back.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_standby/howto/night.webp" width="400" alt="Night"></td>
<td><b>3. Night</b><br><br>At night the clock turns to the app's own colour, dim, so it does not dazzle; with Follow ambient lighting on, that is the colour of the light in your cabin. Auto follows the car's own day and night (when it turns its screens dark); a car that does not say uses 20:00 to 07:00. Night dimming can also be always on or off.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_standby/howto/the-quiet-night-clock.webp" width="400" alt="The quiet night clock"></td>
<td><b>4. The quiet night clock</b><br><br>At night only the time stays, large on black, with the outside temperature, your speed, both or nothing under it. Its brightness goes down to 15 %, so the screen stops lighting up the cabin; the screen's own backlight stays as the car sets it.<br><br>Settings, Clock at night, As by day: the date and the small values stay at night too.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_standby/howto/seconds.webp" width="400" alt="Seconds"></td>
<td><b>5. Seconds</b><br><br>Small seconds beside the time, a colon that blinks, or neither. With the colon only its colour changes; the hours and the minutes keep their places.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_standby/howto/glance.webp" width="400" alt="Glance"></td>
<td><b>6. Glance</b><br><br>The car at a glance: outside with the ice warning (from 3 °C down), the 12 V battery, range, doors and windows, seat and wheel heating, and the climate, or the cabin temperature in the colour of what the climate does where your car sends it. A card shows only when your car reports its value.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_standby/howto/charging.webp" width="400" alt="Charging"></td>
<td><b>7. Charging</b><br><br>On a plug-in hybrid or an electric car with the Paget96 Garage app Electric installed, Standby has a Charging page: the battery's charge in large figures, the power, when the charge target is reached, and the charge and range added since it began.<br><br>While the car charges the page takes the clock's place by itself, and the clock comes back when it is done. Settings, Charging page by itself turns that off. Not tried on a car yet.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_standby/howto/last-drive.webp" width="400" alt="Last drive"></td>
<td><b>8. Last drive</b><br><br>This drive (or the last one): distance, time, average, fuel and the outside temperature on the way. Today: every drive of the day on one line, kept across restarts.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_standby/howto/trips.webp" width="400" alt="Trips"></td>
<td><b>9. Trips</b><br><br>A trip book that writes itself: every drive with its distance, time and fuel, the last six months, and what you drove since you last refuelled. It is kept on this head unit only and can be turned off in Settings.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_standby/howto/where-i-parked.webp" width="400" alt="Where I parked"></td>
<td><b>10. Where I parked</b><br><br>After a drive, Glance shows a Parked here card. Tap Write and type the level or the spot on the screen's keyboard. Back at the car, the Clock shows the note above the time until you drive off.<br><br>Kept on this head unit only, nothing is sent. Settings, Parking note turns the card off.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_standby/howto/valet-log.webp" width="400" alt="Valet log"></td>
<td><b>11. Valet log</b><br><br>Before you hand the car to a valet or a garage, open the Valet tab, tap Valet on and choose a 4 digit PIN. While it is on, Standby notes the top speed, the top engine speed, the distance driven, and every time a limit was passed: with its peak and how long it lasted.<br><br>Back at the car, tap Valet off and type the PIN: the log shows and the valet log is off. Five wrong PINs, then a minute's wait. The limits (45 km/h, 3500 rpm and 500 m by default) are in Settings and are taken when it goes on. The PIN is kept only as a salted hash, the log stays on this head unit and no position is read.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_standby/howto/wheel-heating-button.webp" width="400" alt="Wheel heating button"></td>
<td><b>12. Wheel heating button</b><br><br>On a car that has steering wheel heating, Settings, When Standby opens can switch it: put Standby on one of the car's favourite buttons, and one press opens Standby and switches the heating on and off (or only on). Made for a heated wheel without its own switch.<br><br>It sends one request through the head unit's own climate service, else the wheel's own, and shows for a few seconds what the car says. Nothing is sent while the setting is Nothing, the default.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_standby/howto/a-key-on-the-wheel.webp" width="400" alt="A key on the wheel"></td>
<td><b>13. A key on the wheel</b><br><br>Settings, By a held wheel key: with Standby on the screen, a key you pick turns the page, or switches the steering wheel heating on a car that has it. Off until you turn it on.<br><br>Standing still with the ignition on, hold it for about 2 seconds and let go. It is the cruise control's Cancel until you tap Choose beside The key and hold another one. While you drive it does nothing.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_standby/howto/now-playing.webp" width="400" alt="Now playing"></td>
<td><b>14. Now playing</b><br><br>The Now playing page shows the song the car plays now: from a phone over Bluetooth, CarPlay, Android Auto or USB. The album cover, title, artist, album and how far into the song, over a soft light in the cover's colours.<br><br>It only shows; play, pause and skip stay on the car's buttons. Without a cover a sleeve in the album's own colours takes its place.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_standby/howto/weather.webp" width="400" alt="Weather"></td>
<td><b>15. Weather</b><br><br>Settings, Weather page adds a page with the weather now and for the next six days where you are. Off until you turn it on. Our Datalog app tells it where the car is, so Datalog has to be installed. For another place, or without Datalog, tap Another place or Choose a place and type a town; typing waits while the car moves. Where you are in the same window goes back.<br><br>It comes from Open-Meteo.com through the MGU Store's Internet uplink and your phone, only while the page is open. Where you are is sent to about a kilometre; with a place picked, only that place. Without internet the last forecast stays, with its time.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_standby/howto/read-only.webp" width="400" alt="Read only"></td>
<td><b>16. Read only</b><br><br>Standby only reads, except the wheel heating above, which is off until you set it. The 12 V voltage is read from the engine unit's battery sensor only while the Clock or Glance page is on the screen; everything else is what the car already broadcasts.<br><br>The Valet tab notes the speed, the engine speed and the distance while the car is with a valet, behind a PIN of yours, on this head unit only.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/howto/demo-data.webp" width="400" alt="Demo data"></td>
<td><b>17. Demo data</b><br><br>Demo data shows sample values, so every page can be seen without a car. It is Off unless you turn it on in Settings, Display: Paget96 Garage never turns it on by itself.<br><br>While it is on, the pill top right says DEMO in amber where LIVE sits, and every card says DEMO. Tap the DEMO pill (or press the knob on it) and the car's own values are back at once. Demo car, in Settings while the demo is on, picks the engine the samples show.<br><br><b>Demo Off and no answer from the car yet: the pill says WAIT and the cards stay empty.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/howto/send-a-report.webp" width="400" alt="Send a report"></td>
<td><b>18. Send a report</b><br><br>Something wrong, or a value missing? Settings, Send a report. First a screen shows every line that goes in: the app and its version, iDrive and firmware, the engine as the app found it, your changed settings and the last warnings and errors of the app. No location, nothing about your phone, and the VIN only if you tick it.<br><br>Then a QR code: scan it with your phone camera and our page opens with the report. Tap Open GitHub, sign in (free), write what happened and send it. The car needs no internet and no account, and every report helps us fix things faster.<br><br><b>Nothing is sent until you send it from your phone.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_standby/howto/your-data.webp" width="400" alt="Your data"></td>
<td><b>19. Your data</b><br><br>Everything the app reads or works out stays in its own folder on the head unit: settings, runs, trips, faults and its log. No account, no analytics, no ads, no tracking.<br><br>Datalog reads your position for its lap timer and never sends it; Standby's Weather, off until you turn it on, sends it to about a kilometre, or only the place you pick. The VIN stays in the car and goes into a report only if you tick it. Only Health (Describe faults) and Standby (Weather) use the internet, through your phone and only when you ask or turn it on, and they send nothing else about the car.<br><br><b>The whole page: docs/DATA.md on github.com/Paget96/Paget96-Garage.</b></td>
</tr>
</table>
<!-- /howto -->
