# Datalog

Part of [Paget96 Garage](../../README.md), by Danijel Markov (Paget96).

Your car's strip day in one app. Datalog times 201 m, 402 m, 1/2 mile and 1000 m runs from a standstill, with 0 to 100 km/h,
60 to 100 km/h, 201 m, the trap speed and your reaction, and corrects every time to standard air (SAE J1349) so runs
on different days compare fairly. Next to that: a dyno sheet from a full throttle pull, Bottleneck (what holds the car
back under hard load and what to upgrade first), the boost and the wastegate, the three air
temperatures from the mirror to the throttle, the tyres from cold to hot, the fluids, a log of every run and two runs
side by side. After a cold start, Warm-up shows how far you may rev while the oil warms, the shift point for now with its reason in a word (the HUD's shift cue uses the same), which fluid holds the
limit, when full revs are allowed and what to do meanwhile. The coolant and the gearbox oil also count as warm once they
stop rising within 15 °C of their mark, as the car holds them lower under load; the engine oil must reach its mark. After
hard use the page asks to let the engine idle for some seconds (30 s plus 3 s for each hard second, at most 180 s) so the
turbo cools; these numbers are ours, not BMW figures. Watched while it warms, the page goes back to Now 5 s after
everything is warm; a tap on the ring stays.

**Home-screen widget.** Datalog's widget shows the Warm-up page's safe rev limit now, what holds it and when full revs
come (a guess from how fast the oils warmed in the last two minutes), with a bar up to the redline; once everything is
warm it shows the redline in green until the next cold start. With no car or no engine temperature yet it shows no
number, and on a car without an engine it says so. A tap opens Datalog on its Warm-up page (not tried on a car yet).

Datalog shows only what your car reports: a page, value, chart line or setting appears once your car has sent that
value (remembered for this car). Demo data shows everything a car of the chosen Demo car has.

![Datalog working](../../docs/media/p96_datalog/datalog.webp)

## What is special

**New**: built and tested on a PC, not tried in a car yet.

- **Every distance**: 201 m, 402 m, 1/2 mile and 1000 m, corrected for the weather, with start lights that tell you apart from the car.
- **Laps with no list of tracks** (New): drive one lap and the track is known.
- **Drift** (New): your car in 3D at its real angle, points and a replay of every slide.
- **Dyno** from one pull, and **Bottleneck**: what holds the car back and what to upgrade first, with the evidence.
- **Warm-up**: how far you may rev right now, what holds it and when full revs come, also as a home-screen widget (New).
- **Engine page**: all 13 values at once, whether the engine is off, and why a value is missing.
- **A cockpit you arrange yourself**, two runs side by side, clips of the last minute.
- **Race your best run** (New): while a run goes on, the time you are ahead of or behind your best saved one.
- **xDrive** (New): where the torque goes and each wheel's speed; xDrive off by a held button you choose, for a closed road or a track, only on
  the stability units where it is confirmed.
- **Fuel**: the ethanol share or a blend calculator, and the speed your car burns least at (New).

**Drift: your car sliding, the points as they come in.**

![Drift: a slide to one side and over to the other, the points and the multiplier climbing](../../docs/media/p96_datalog/drift.webp)

- The car is a 3D G20 in the paint you chose in Settings, else the app's colour. Its front wheels turn as you turn the
  steering wheel, so you see your counter-steer. All four wheels roll with the speed, each axle at its own when the car reports it, so wheelspin shows. It leaves tyre marks and smoke, and its brake lamps light up.
- The angle lies on the ground: the arrow is the way the car goes, the coloured fan goes from there to its nose. The same
  number is on the dial at the left, where the two white marks are your best slide.
- Points are the angle times the metres slid. Every 60 m and every second change of side raise the multiplier, up to x5. On top
  come bonuses: a change of side, a deep angle, a long slide, one held steady, a fast entry, full counter-steer. A change of
  side counts once the side left was slid for half a second, so a waggle of the nose pays nothing. A spin gets none, and a
  turn faster than the car's yaw signal can tell (163.84° a second) is a spin. A slide whose numbers cannot be trusted (the
  yaw signal stopped for 0.35 s or more in it or in the 3 s before, or came less than 8 times a second and less often than the car usually sends it) keeps its points,
  says why, and is never your best.
- After the slide you see what it was worth, one to five stars. Slides has all of them.
- Play shows a slide again: at full, half or quarter speed, from behind, the side, the front or going round it. Tap the time line
  to jump. The last 8 and your best 4 can be played.
- The film shows demo data. Nothing leaves the car.

**Laps: a lap timer that needs no list of tracks.**

![Laps: a lap against the best one, then every lap with its sectors, ten times as fast as it is driven](../../docs/media/p96_datalog/laps.webp)

- Start a session and drive one lap. The line is drawn from the car's own position, and once you are back where you were, the
  track is known. No internet, and the position never leaves the car.
- On the track: green where you are faster than in your best lap, amber where you are slower. The blue dot is you, the grey one is
  where you were in your best lap at this moment, the white line is the start.
- Lap times shows every lap with its three sectors, and where your best lap was fast or slow.
- The film runs ten times as fast as the lap is driven. Both films show demo data.

| Page | Screenshot |
|---|---|
| Now: boost, the air, the run, oil and gearbox | ![](../../docs/media/p96_datalog/now.png) |
| Warm-up: the safe rpm while the oils warm, how long until full revs, what to do meanwhile | ![](../../docs/media/p96_datalog/warm-up.png) |
| Cockpit: sets of values you arrange yourself (tyres, altitude, pedal, steering, g, boost) | ![](../../docs/media/p96_datalog/cockpit.png) |
| Cockpit: the values for each wheel's speed, the slip angle and the power at the engine | ![](../../docs/media/p96_datalog/cockpit-drift.png) |
| Runs: the last run and every run today | ![](../../docs/media/p96_datalog/runs.png) |
| Runs: the start lights, waiting for green | ![](../../docs/media/p96_datalog/start-lights.png) |
| Runs: off the lights, you and the car apart | ![](../../docs/media/p96_datalog/start-lights-done.png) |
| Laps: the track learned on your first lap, this lap against your best | ![](../../docs/media/p96_datalog/laps.png) |
| Lap times: every lap with its three sectors, where the best one was fast | ![](../../docs/media/p96_datalog/lap-times.png) |
| Drift: your car at its angle with its marks and smoke, the angle on the ground, the points and the multiplier | ![](../../docs/media/p96_datalog/drift.png) |
| Dyno: power and torque over the rev range | ![](../../docs/media/p96_datalog/dyno.png) |
| Bottleneck: what holds the car back under hard load, what to upgrade first | ![](../../docs/media/p96_datalog/bottleneck.png) |
| Correction: three air temperatures, pressure, the SAE factor | ![](../../docs/media/p96_datalog/correction.png) |
| Tyres: pressure and temperature, cold to hot | ![](../../docs/media/p96_datalog/tyres.png) |
| xDrive: the drivetrain, xDrive normal or off as the DSC says, the mode (4WD, 4WD Sport, 2WD, Sand) and a derated xDrive where the car sends them, each wheel and both axles, the car's own torque split where it sends one, else the transfer case's torque to the front axle; only on a car whose transfer case answers | ![](../../docs/media/p96_datalog/xdrive.png) |
| Boost: manifold minus outside, target and peak, the wastegate | ![](../../docs/media/p96_datalog/boost.png) |
| Temps: oil, coolant, gearbox (marked not confirmed where only the gearbox unit's second reading answers, whose scale no car has shown yet), air, exhaust, 10 minutes; on a petrol engine the coolant target, thermostat and fan | ![](../../docs/media/p96_datalog/temps.png) |
| Efficiency: the speed the car burns least at, what each steady speed burned, and what slopes, temperatures and driving modes change; only when the engine unit gives a fuel rate | ![](../../docs/media/p96_datalog/efficiency.png) |
| Fuel mix: the ethanol share when the engine reports it, else the E85 blend calculator | ![](../../docs/media/p96_datalog/fuel-mix.png) |
| Log: sessions and their runs | ![](../../docs/media/p96_datalog/log.png) |
| Log: a run opened; Splits reads the saved run again from every speed the car sent during it (the newest 20 runs; older ones from their speed every 0.2 s): the time to every 10 km/h or 10 mph it reached, and 100 to 200 and 200 to 300 km/h or 60 to 130 mph when it got there; GPS sets the run against your own GPS meter, QR shows its result as a code for your phone | ![](../../docs/media/p96_datalog/log-run.png) |
| Compare: two runs, every split, boost, charge air, the air | ![](../../docs/media/p96_datalog/compare.png) |
| Clips: the last minute saved on a hard event, and its replay (Clip recording on) | ![](../../docs/media/p96_datalog/clips.png) |
| Info popup: boost, animated | ![](../../docs/media/p96_datalog/popup-boost.png) |
| Info popup: charge air, the air path | ![](../../docs/media/p96_datalog/popup-charge.png) |
| Info popup: the dyno sheet | ![](../../docs/media/p96_datalog/popup-dyno.png) |
| Info popup: the wastegate, gas through the turbine or past it | ![](../../docs/media/p96_datalog/popup-wastegate.png) |
| How to use | ![](../../docs/media/p96_datalog/help.png) |
| Settings | ![](../../docs/media/p96_datalog/settings.png) |

**My warnings.** In Settings, My warnings, set a limit on engine oil, coolant, gearbox oil, charge air or boost (over)
or the lowest tyre (under); each is Off until set. A value past its limit for a second puts it first on the Now page
and WARNING in the header on every page. A tap on it mutes it until the value is back inside the limit; it ends
once the value is back by 3 degrees or 0.05 bar. Never on a value the car stopped sending.

**Brakes.** Any stop from 100 or 200 km/h (60 or 100 mph in miles) to a standstill within 15 s is timed by itself from
the car's speed: the time, the distance and the hardest braking in g, with the best of each kept; the Brakes button on
the Runs page shows them in place of Runs today.
A stop where the speed rises again on the way down is not counted. From three hard stops (0.7 g on, no more than 20
minutes apart) the page shows each one's distance as a bar: 4 % longer than the shortest before means the brakes are hot,
8 % that they fade. QR code shows the last stop and the bests as a code for your phone; the text is in the code itself,
nothing is sent and it holds no place. Only on closed roads or a strip.

**Rolling times.** Any pull through 100 to 200 or 200 to 250 km/h (60 to 130 or 100 to 150 mph in miles) within 30 s is
timed by itself from the car's speed, no standing start needed: the time, the road's grade and the same pull on a flat
road, with the best of each kept. A lift or a brake ends the try; where the accelerator is read it must stay at full
throttle, a gear change aside. The button on the Runs page goes from Runs today to Brakes to Rolling.
Only on closed roads or a strip.

**Shifts: shift times.** The Shifts page after Dyno, from what the car sends anyway (revs, speed, gear, torque, pedal, forward g); nothing is
asked of the gearbox. Each upshift under load is timed from where the revs stop climbing in the old gear to where they
match the new gear (within 3 %), with each gear's ratio learned only under load: the count, the average, the quickest
tenth from ten shifts on and the last, per change. Kickdown: the time from the pedal to full throttle to the torque at
85 % of the most seen at those revs, per driving mode, with the times the gearbox held the gear; only with the oil
warm and never within a second of a gear change. The same upshifts by gearbox oil temperature, and the forward g at
full throttle per gear and 250 rpm. Only a gear the car names counts: a gear only estimated from revs and speed is
never used, so a drop in revs is never taken for a shift. Kept in `datalog_shifts.json`.

**Shift arrow.** Where the car sends its own shift recommendation (CDS statusGearIndicator), the Cockpit's Gear tile
says shift up or shift down and the Engine speed tile SHIFT UP or SHIFT DOWN, only while the value is fresh and in a
forward gear, never in P, N or R. Not yet seen working in a car.

**Turbo cool-down.** After hard driving (boost over 1 bar or the engine over 5000 rpm for a few seconds), the Now page
puts a Turbo cool-down first while the car stands with the engine running: the seconds left of a 90 s count from
the last hard moment, then "fine to switch off" for 10 s. A gentle drive home counts too. It is only a hint: Datalog
never switches the engine off.

The screenshots and GIFs come from the upstream emulator (the car's own draw engine) on demo data.

**What it reads from the car.** It reads; the only requests that are not reads are the switches below, each off until you turn it on. From the car's own broadcasts: speed, engine speed, engine
torque, the gear, oil and coolant temperature, the gearbox oil temperature, the outside temperature (mirror sensor),
the tyre pressures and temperatures (TPMS), the steering, the sideways and lengthwise g, how fast the car turns (yaw
rate), the speed of each wheel and, for the lap timer, the navigation's position. The position is used only while a
lap session runs and, with Remember E85 stations turned on (Settings, Fuel mix, off by default), to know at which
station you filled. The track, its start line and the laps stay in a file on the head unit until you end the session or
start one on a new track, the stations until Forget all; a position is never in a log or a report. While
Standby's Weather page is open and finds the place by itself, Datalog tells it where the car is, to about a kilometre. Four more broadcasts are only written to Datalog's
own log as they come, to see whether a car sends them, and are not shown or used yet: the front wheels' own steering
angle, the handbrake, and the car's own last and best drift result (M Drive). A car without them leaves them out. While the Steering page is shown, the electric power steering (EPS, unit 0x30) is asked its pinion angle (22 DB 57) with a read request only; it shows under the steering wheel marked not confirmed, as it has not been seen on a car of ours, and an EPS that gives none three times is not asked again that start. From the engine unit, with read requests only (UDS 22, through the kit's
read only diagnostic link) and only while Datalog's screen is shown: the intake air after the filter, the charge air
before the throttle, the intake manifold pressure, the outside air pressure, the boost target, the engine's own torque
figure, the accelerator pedal, the exhaust gas temperature model, knock control, lambda, the fuel rail pressure and,
on engines with an electric wastegate, its position and the duty cycle at its actuator; on a petrol engine also the
coolant temperature the engine unit aims for, its map thermostat and the electric fan, every 2 s, the superknock counter
once a minute (22 40 7F, only from a unit whose reply has the known length) and, only while Pull check is shown, each
cylinder's knock sensor and the level it is judged by (22 58 83 to 58 95 and 22 4A 37 to 4A 3C); neither is checked on a car of ours yet. An engine unit that
lacks one of these is asked for the standard OBD value where there is one (intake air, manifold and outside pressure,
the fuel rail pressure, and the boost target from PID 70 only when the unit says it fills it). A value whose own identifier answered in the last 35 s is never taken from its standard read: one miss shows no value instead of a figure with another step or clip. Six
more identifiers (22 F40B, F433, F470, F487, 5813, 480C) are asked a few times only, twice at idle and twice at full throttle:
what their numbers mean is not known yet, so they are shown nowhere, only written raw to the app's log and to Send a report,
so one drive can settle it. The Engine page, once the engine unit gave a value, lists every one of these values with its identifier, the value it makes and the bytes that came back, or why none came (still reading, no answer, busy, refused with the unit's code, left out, out of range or a no value code, not on this car), names the OBD PID when the value came from there, and shows the link as LIVE, NO ANSWER, WAITING, NO LINK (the read only link could not be opened, or took over 10 s) or DEMO; it is kept on screen only, never saved or sent. Its Capture button lists, for 30 seconds on a standing car, every value the car sent to Datalog, raw as it came (the first, the least, the most, how many times it came, enum names as the car names them); it asks the car for nothing new, starts only when the car's speed is known (sent in the last 1.5 s), stops when the car moves, and is kept on screen only. With Car facts on (Settings, off by default) a button beside Capture opens Car facts: one text file in the app's own folder, `carfacts.txt`, at most 512 KB, that keeps raw what is not understood yet: the names of the signals this head unit knows, what the car sends and how often, and 39 read only identifiers of its control units asked with the ignition on, at idle, driving and braking, one at a time and only while Datalog is on the screen. Wheel keys, on a standing car, also keeps the steering wheel keys you hold. No position, no names, a VIN is masked, and nothing is sent; `tools/drive_answers.js` prints what a file answers. The ethanol share in the tank (Fuel mix page, petrol engines) is read with the standard OBD read (service 01, PID 52) when the engine unit lists that PID as supported, else from the unit's own value (22 55 0D), which some flex fuel kits fill in and where 0 % counts as no reading; most engines have neither, and then the page says so and offers the E85 blend calculator, for a full tank or a level you set (tank size in Settings, the rest on the page). A share is never guessed. On a petrol engine Fuel mix also shows, once a minute, the fuel quality the engine unit has adapted to (22 57 76) and its history (22 40 35: five entries and three counters), as the raw numbers the unit sends, because what they mean and which entry is newest is not confirmed yet; a unit that refuses them is not asked again. The engine's fuel rate is read once a second with the standard OBD read (service 01, PID 5E) when the engine unit lists that PID; the Cockpit's Fuel use tile then shows litres per 100 km (mpg in Imperial) above 5 km/h with litres per hour beside it, and litres per hour while standing. A car whose engine unit does not list it gets no fuel use, never a guess; which BMW engine units list it is not confirmed yet. The same way, once a second and only when the engine unit lists them (service 01, PID 00), the fuel pressure on the low side, before the high pressure pump (PID 0A), and the ignition timing advance (PID 0E) go to the Cockpit's Low fuel pressure and Ignition timing tiles; a unit that lists neither, or refuses the question, is not asked again. With the engine running, three Cockpit tiles mark their value: Low fuel pressure red under 3 bar and amber from 3 to 4, Fuel pressure (the rail) red under 20 bar, Intake air amber from 50 °C or 25 °C over the outside air and red over 65 °C or 40 °C over it. When Datalog is not on the screen nothing goes on
the bus; runs are still timed from the broadcasts. While the engine unit is not read, the pedal tile shows the
car's own accelerator pedal broadcast, scaled as raw x 0.025 %; that scaling is not confirmed on a car (one car
showed 60 to 96 % at a light touch), so the tile is a guide only, and it shows no value until the number has moved like a
pedal for 3 s, nor while it jumps (seen on a car with the foot held still; Send a report carries the raw numbers); Dyno and Bottleneck use the engine unit's pedal
alone.

**xDrive off by a held key (Settings, xDrive).** Off by default. While it is Off the key is not read, the DSC is not
asked and nothing is sent. Turning it on first shows a warning that must be confirmed: with xDrive off the car is
rear-wheel drive, DSC and traction control behave differently, and it is for a closed road or a track only. While it
is on, Datalog reads the wheel's keys from the body unit (UDS 22 E4 B4) four times a second, only while
the car stands with the ignition on or ready to drive (reads while driving do nothing, and with the ignition off they
could keep the car awake), and asks the DSC which variant it is (22 F1 50) and how xDrive stands (22 DB E1). A hold
counts only when the car's own speed signal says 0 and the key stays pressed for a full 4 s; a release, a missed read
or any speed starts it again. The key is the cruise control's Cancel, or another one picked in Settings, The key: hold
it, the app shows which one the car reported, OK keeps it. A key another Garage app already answers to is not taken, and
neither is Resume. With Datalog closed a sign says what the hold did, on the head-up display or the cluster (with our HUD
app; Sign after the hold), with a tone if you want one. A car that does not list its wheel keys says so, and xDrive
cannot be switched from here.

The write: DSC LMV_FUNKTION, `2E DB E1 00` (xDrive off for this ignition cycle) and `2E DB E1 01` (back to normal),
to the DSC (0x29) and nothing else, adapted from idrive7-apps' Engine Config research. It is offered only on
**DSC_G30N (SGBD index 0F2850)**, where other drivers measured that `01` brings xDrive straight back, and on
**DSC_G20 (0F2510)** until the next ignition: other drivers confirmed `00` there on a G22 M440i and a 230i xDrive, the
transfer case then sends no torque to the front, and xDrive comes back when the car is switched off and on. On DSC_G20
`01` is never sent, a 4 s hold while it is off says to cycle the ignition, the engine must be off with the ignition on
(the car's own state: READY, as a plug-in hybrid shows with the engine still, and the ignition off are refused with what
to do), and the DSC keeps a fault (480724) while xDrive is off. DSC_G20 reads `22 DB E1` as 00 whenever the engine is
off, so there the transfer case (0x19, `22 DB 32`, its qualifier byte) tells whether xDrive is off, also for the read
back; when it does not answer, a write the DSC took is shown as taken and not read back. A write the DSC answers as
busy (NRC 21) is sent once more after 0.3 s, one refused as not in this session (NRC 7E or 7F) once more after its
extended session (`10 03`), each with the conditions checked again first. NRC 33 is shown as the DSC perhaps wanting
the diagnostic mode (Start pressed 3 times without the brake). The other researched DSCs (DSC_G11, DSC_I1, IB_G2X) show "not supported yet, the way back is not verified on
this DSC", any other DSC "not supported yet", and neither ever gets a write. A write needs the car standing still
(speed exactly 0) and the selector in P, from the car's own fresh signals; a missing or old signal sends nothing. Switching
off asks once more, naming the DSC found and saying that Paget96 Garage has not tested it on that car. Every write is
read back; if the read back does not match, the screen says so and nothing more is sent until the next start.

While xDrive is off a red "xDrive OFF" mark stays in the header. Datalog keeps a small record (xdrive.json) that it
switched xDrive off; on every start with that record it reads the DSC: normal clears it, off is switched back on by
itself as soon as the car stands still in P (and the same 4 s hold switches it back on too). Turning the switch Off
while xDrive is off also switches it back on. Not tested by us: the owner's car has no xDrive, so other drivers test
it (D44).

**Ethanol from an MHD map (Settings, Fuel mix).** Off by default; while it is Off nothing is sent. An engine unit
flashed with an MHD map keeps the share the flex fuel sensor reports and the share the map uses in its memory, in no
identifier it answers. With the switch on and Datalog on the screen, Datalog first reads which map family the engine
unit runs (`22 F1 01`, a read); only for the one family whose addresses are known (5D55, B58 gen 2) it asks whether MHD
is there (`2F 04 4D 48 44`) and sets up a temporary read block in the unit's RAM: `2C 02 F3 03` defined by memory
address, one byte each, read with `22 F3 03` every 2 s. Nothing is cleared and nothing is sent when Datalog is hidden or
the switch goes off: the unit forgets the block at ignition off. At most 18 requests that are not reads go to the unit
in an hour; a unit of that family without MHD is asked again only every 10 minutes. Nothing is written to the unit's
memory. Only F303, then F301, and only one nobody else uses (MHD's phone app uses the same): one that already answers
is never redefined. Fuel mix then
shows the sensor's share, the map's, and says when the map has no flex fuel or is still blending. Any other map family
says "not supported yet" and gets no probe and no block. An engine unit that stops answering for a while is asked again after 2 s,
then less often up to every 16 s, never left out for the rest of the drive. Not tested by us: the owner's car has no MHD map.

**DSC and DTC on the Drift page (Settings, Drift).** Off by default; turning it on shows a warning that must be
confirmed. Then the Drift page has three buttons: DSC on, DTC and DSC off. DTC and DSC off are sent only while the car
stands still, by its own speed signal not older than 1.5 s, and only when the car says how its DSC stands; DSC off needs
a second press within 5 s. DSC on is always sent, also while driving. Nothing is ever sent by itself, and one press is
one request: if the car does not follow within 4 s the page says so and nothing is sent again.

The write: the car's own message for its chassis menus (`de.bmw.infotainment.vehicle.TPMS`, `chassisControl`), member
`operationModeTractionDSC` with `DSC_EINSCHALTEN`, `TRAKTIONSMODUS_EINSCHALTEN` or `DSC_AUSSCHALTEN`. It is not a
diagnostic write and changes no coding. The same message carries tyre requests; every one of them always says "no
request", checked right before it is sent. The button that is filled is the state the car reports (`FES`,
`statusDSCSwitchHMI`). Not tried on a car yet: whether a car takes this request from an app is not known. The car's own
DSC button always works, and every new start begins with DSC on.

**How it works out the numbers.**

- Start lights: five red lights, then green after a wait that is different every time. Off the lights is shown in two
  parts: you (green to the throttle) and the car (the throttle to moving). Moving before green is a false start.
  Settings, Start lights, swaps the reds for a drag strip tree: Sportsman (three ambers 0.5 s apart, green 0.5 s after
  the last) or Pro (all three at once, green 0.4 s later). With no start the lights go out 30 s after the green. They start only
  with the engine running and the selector in D; the button says which is missing.
- Lap timer (Laps, Lap times): start a session and drive. When the car drives where it already was, the same way, the
  lap is closed, the start line is there and the track is known; Start line here puts the line where the car is instead.
  A lap counts from the line to the line on the track: one through the pits, or with the position gone for 5 s, does not.
  The moment at the line is worked out between two positions, so a lap time is good to a few hundredths of a second. The
  three sectors are equally long. Ahead or behind is against the best lap at the same place of the track. Not tried on a
  car yet, and only for a closed track.
- Slip angle (Drift, Cockpit): the angle between where the car points and where it goes. No sensor in the car measures
  it, so it is an estimate from the yaw rate, the sideways g, the speed and the steering. It first needs a few ordinary
  corners to learn which way each of these counts, and it uses the wheelbase of a mid size BMW, so on a much smaller or
  bigger car it is less exact. The steering ratio is a mid size BMW's too until the car's own is learned: from gentle
  corners at 12 to 60 km/h where the car grips, 14 seconds of them that agree, at least 4 each way, never from a slide.
  The yaw sensor's zero is read at every stop and trimmed on the move as well: on straights from 30 km/h, a little at
  a time, never by more than 1 degree a second. A gentle bend can still move it a little until the next straight.
  Not tried on a car yet, and only for a closed road or a track.
- Speed of each wheel: the car does not say in which unit it sends it, so the scale is learned on a straight against the
  car's own speed. Until then, and on a car that does not send it, the tile shows nothing.
- Power at the engine: the engine's torque times its speed, shown in the Power choice with the other unit beside it. It is not the power at the wheels.
- Times start when the car moves (0.5 km/h), so the reaction (throttle to moving) is shown on its own. Crossing
  moments are worked out between speed samples, so they do not depend on how often the car sends speed.
- Weather correction: SAE J1349 from the intake air temperature and the outside pressure at the launch, as dry air.
  Distances are corrected by the cube root of the factor, speed windows by the factor, the trap speed the other way.
  The raw time is always shown next to the corrected one.
- Road slope: the car's longitudinal acceleration sensor feels gravity's share along the road, the speed does not;
  their difference over the run is the grade. The run shows the grade (Road) and each time on a flat road beside
  the time as driven; Compare has a flat road row. A speed window (0 to 100, a rolling pull) follows the grade as it
  changes along the run: each 0.5 km/h step is corrected with the grade of the 0.8 s around it, so a hill half way
  counts only where it was. No acceleration from the car for most of the run, or a grade over
  12 %, gives "slope unknown" and the time as driven only. Distances use an even acceleration, close enough for a
  few percent of grade.
- VALID or NOT VALID on a run: with a limit under Downhill runs in Settings (2 % by default), a run counts as valid when its slope was known, no
  steeper than the limit either way, and it was not timed with rollout; the reason stands beside NOT VALID.
- As your GPS meter (a run in Log, GPS): give the time your own meter showed for a run. From three runs of the same length
  on, the middle of the newest nine differences is added to every run and shown in a row of its own. A difference over 2 s
  is taken for a slip and not kept. The run's own time never changes.
- Efficiency: the fuel rate of the engine unit (OBD 5E) over the distance, only while driving steadily from 30 km/h on: one
  gear, the engine warm (70 degrees C), the speed within 4 km/h for 5 s. Each 10 km/h step, gear, slope (1.5 % or more is
  uphill or downhill), outside temperature and driving mode has its own sums; a step shows after 1 km, the best speed from
  three steps on. Nothing is estimated: no fuel rate, no page. Not tried on a car yet.
- Boost = intake manifold pressure minus the outside pressure, so it is below zero (vacuum) at idle.
- Wastegate: its position, 0 % shut to 100 % open, on the Boost page and as its own line on the right axis of the
  pressure chart. The page says in words when it opened and closed in the last run (shut while the boost builds,
  the boost at which it opened to hold the target, how it sits at idle), and warns when the boost went 0.15 bar or
  more past the target or stayed that much short of it (a wastegate stuck or slow shut, or open). Shown only when
  the engine reports it.
- Dyno: a pull is full throttle in one gear (2nd or higher) with the rpm climbing over at least 1 500 rpm. Torque is
  the engine unit's own figure; power = torque x rpm / 7 121 (hp). Both corrected to standard air. On a plug-in
  hybrid the engine stopping ends a pull and none starts in the 2 s after it comes on again (the electric motor's
  share is not in the sheet: it shows the engine alone).
- Bottleneck: every stretch of full throttle (pedal 85 % or more) held 3 s or longer is kept, over drives. Each is
  judged on turbo and boost (short of target with the wastegate shut: the turbo, or short all along: a leak), the
  charge air over outside (the intercooler), the intake air, knock, misfires, the fuel rail falling or lean at full
  load, exhaust gas heat and the particulate filter's pressure, coolant, oil and gearbox heat, and torque lost pull to
  pull in one drive (with what changed with it, such as heat soak). A check is red only when it showed in two pulls
  or in one of 8 s or more; worst first, so the top red row is what to upgrade first, with the evidence, what to do
  (the cheap check before the part) and its values live.
- Pull check (Bottleneck, Pull check): each of those pulls gets one word once you lift, also in the header for 20 s. OK:
  nothing over its limit. WATCH: something was. STOP: something that can harm the engine or the gearbox (knock, misfires,
  the rail falling, a lean mixture, 0.25 bar or more over the boost target, heat). One odd reading never makes a verdict
  for knock, lambda or boost. Before a pull it says READY or WAIT, with the reason: oil, coolant and gearbox oil warm and
  not too hot, the charge air less than 25 degrees C over outside, the lowest tyre at 90 % or more of the car's target,
  the engine running and no STOP in the last 24 hours. The limits are our own starting points, not checked on a car yet.
- E85 stations (Fuel mix, Stations; off by default): the tank level before and after a fill and the ethanol share before
  and after give what the pump gave: (share after x litres after - share before x litres before) / litres added. The share
  after is taken only once the new fuel reached the sensor (4 minutes of driving and steady reads). A fill under 15 litres,
  under 50 % ethanol, or with no share read before it is not counted. Fills within 200 m of each other are one station; its
  average leans on the fills with the smaller error. The places stay in one file on the head unit until Forget all. Not
  tried on a car yet.
- xDrive's estimated split (from the front axle's torque and the engine's) shows only from 10 km/h: when pulling away the
  converter raises the torque at the wheels, so the figure would be wrong.

**Limits.**

- The dyno sheet is an estimate at the engine from the engine unit's own torque figure: not a real dyno, and not at
  the wheels (where 10 to 15 % less arrives). With the car's weight set (Settings, Dyno: weight with driver, body,
  drivetrain loss; Off by default), a second curve comes from how the car moved in the same pull: the change of the
  wheel speed times the weight with the spinning parts of that gear, plus the road's grade from the cruise before the
  pull (the pull's own when it came straight after a shift), rolling and the air drag at the outside air's density.
  That is the power at the wheels; the loss added back gives the engine figure. A tap on Peak power or Peak torque
  switches the sheet; the page says how far the two part. Only samples over 0.12 g, 15 km/h and 1 200 rpm whose revs
  stay within 4 % of the speed (no slip) count; no weight, no speed or no grade gives no second curve, never a guess.
- Baseline: Pin as baseline on the dyno sheet keeps that pull apart from the last 20 (it survives newer pulls and a
  restart). Every other pull is then drawn over it, the baseline thin and faint behind, worked out the same way as the
  sheet shown (engine unit or motion), and the peak marks carry the gain against it in brackets: (+12) hp, (-4) Nm.
  Both pulls are corrected to standard air, so the gain is not the weather; it is still the engine unit's estimate.
  Unpin baseline on the pinned pull itself clears it.
- Bottleneck judges from the engine unit's own values against plain thresholds: a pointer to what to check or
  upgrade first, not a workshop diagnosis. Knock, lambda and the rail are read with Health's scales, still to be
  checked on a car (unsure); misfires are not read by Datalog yet.
- The car reports no humidity, so the correction treats the air as dry. A turbo engine makes up some of the thin air
  itself, so the correction overstates its loss up high.
- Datalog starts with the head unit, so it opens at once. Behind another screen it only listens to what the car sends by
  itself; with xDrive by a held key switched on it also asks for the car's speed and revs.
- The engine unit values are read only while the screen is shown, so a run timed with Datalog in the background has
  no boost or air trace.
- A value the engine unit has not sent again for 4 s is shown dim and marked OLD, and after 15 s it is a dash
  (`lib/live.js`). An engine unit that sleeps when Datalog opens (ignition on, engine off) is asked again until it
  wakes; nothing is given up as "not on this car" while it says nothing.
- Units (Metric, Metric with psi, Mph with °C, Imperial) are one setting shared with the other Garage apps (`lib/units.js`); a
  change in Health reaches Datalog within a second, and the other way round.
- Power (Match speed, hp or kW), Pressure (Match units, bar, psi or kPa), Torque (Match units, Nm, lb-ft or kgm) and Mixture
  (Lambda or AFR) sit beside Units and are shared the same way. Match speed shows kW with km/h and hp with mph. AFR uses the
  fuel's own ratio: 14.7 for petrol, toward 9.0 with the ethanol share the engine reports, 14.5 for a diesel. Saved runs keep
  Nm, bar and lambda; only the screen converts.
- The exhaust gas temperature is the engine unit's model, not a sensor, and not every engine has it.
- The wastegate position is the engine unit's own reading of its electric actuator; engines with a vacuum wastegate
  do not report one, and the engine unit gives no wastegate target to compare with.
- The identifiers are BMW's DME8FF_R ones (B38, B48, B58, the V8s' engine units in the same family); a diesel's
  engine unit answers some of them. The Engine page's values were seen in a G20 330i (B48, iDrive 7) with the engine off; other
  engines wait for a car, and iDrive 8 is not tried yet.

**Works with.** Every BMW with the MGU Store on an iDrive 7 or iDrive 8 head unit, whatever its engine. Four and six cylinders
with one turbo: boost, the electric wastegate, the dyno. Two turbos (S58): both drawn in the air path and the
wastegate picture. A V8 with two engine units (N63, S63, S68): boost and wastegate of bank 1 and bank 2 side by side,
bank 2 from its own engine unit. Diesels (B47, B57): boost and the dyno, no wastegate part (their turbo has variable
vanes). A plug-in hybrid: the engine values while the engine runs. An electric car: the speed ring, runs, tyres and
temperatures; no Boost or Dyno page. The engine is found from the car's own answers, never assumed; Settings,
Demo car shows each layout.

| Car | Screenshot |
|---|---|
| V8, two engine units: boost of both banks, both wastegates | ![](../../docs/media/cars/datalog-boost-s63-v8.png) |
| S58, two turbos: the wastegate explained for both | ![](../../docs/media/cars/datalog-wastegate-s58.png) |
| Electric: the speed ring in place of the boost | ![](../../docs/media/cars/datalog-electric.png) |

**Gauges.** Every frame is drawn from the newest reading. The car sends rpm, speed and g only 10 to 20 times a second, so a needle follows each new reading evenly, about a tenth of a second behind it, instead of stepping; a value that comes more slowly, as the engine unit's boost, moves there over half the time between two readings (at most 150 ms). It never goes past what the car sent, and runs, logs and peaks use the readings themselves. While Datalog is on screen it also asks the head unit for the engine speed when the car has sent none for 40 ms, as the HUD does. The engine speed digits (the Engine speed tile, the replay) change at most every 120 ms so the number does not flicker; the bar under the tile follows every reading. The tyres, the car's shift arrow and xDrive's mode are asked again only while Datalog or its widget shows; hidden, only what the car sends by itself comes. A timer or handler of Datalog that fails is written to the log and never ends the app. Capture on the Engine page counts every value as it comes, however many fields the car sends. Datalog writes its runs, pulls, laps, stops and learned values to the head unit only while no measurement runs or may begin: not while a run is timed or waits at a standstill, a pull, a lap, a braking or a rolling pull goes on, or the pedal is at 60 % or more. They are written when the car is calm again (learned values at most every 20 s) and all of them when Datalog stops; a power cut in the middle of a lap session loses the laps not yet written.

**Settings.** The Display block (the same in every Paget96 Garage app): Renderer, Frame rate (Auto by default: 60 fps while you touch or the page moves, 30 otherwise; 15, 30 or 60 always),
Theme, Follow ambient lighting, Colour and Units (shared by every Garage app), Demo data (Off or On, Off by default; while it is on the header says DEMO, tap it to turn it off), and while the demo runs Demo car (B48, B58, S58, S63 V8, B57 diesel, PHEV or EV). Then Datalog's own: Run length (201 m, 402 m, 1/2 mile or 1000 m; a 1/2 mile or 1000 m run also times 100 to 200 km/h), Own window from and to (Off by default: set To above From, in km/h, and every run also times that speed window, for example 200 to 250; it shows under the other splits and in Compare when both runs timed the same window; a run that never reaches its To speed shows -- for it), Downhill runs (a run on a road that falls more than 2 % is marked and never the best time; 1 % or Count all), Rollout (off by default: the time starts after the first 30 cm, as on a US drag strip), Boost target (the
mark on the boost ring, 1.45 bar by default), Tyre target (hot, 2.40 bar by default, the Tyres page compares with it)
and Units (metric or imperial).

**G meter** (Settings, Speeding up on top by default): on the Cockpit's G tile the dot goes up when the car speeds up; Braking on top turns it round, so the dot goes up on a brake, the way the weight moves to the front wheels. The tile also holds the most g along, across and in total since the last tap on it; a tap clears them.

**Yellow band** (Settings, At the shift point by default): the Cockpit's Engine speed tile has a bar from 0 to the end of the rev scale, white, then yellow from the shift point (or 500, 1000 or 1500 rpm before it) to the redline, then red. While the oil is cold there is no yellow and the red starts at the safe limit of the Warm-up page. The Engine speed and Boost bars mark their highest value of the last 3 seconds, with the number in the tile's top right corner (PEAK). After an upshift the Engine speed tile says for 3 seconds how it was timed against the shift point of the moment (the red line less 300 rpm, lower while the oil is cold): SPOT ON, EARLY, LATE, COLD REV or LIMITER; a gentle shift far under the shift point gets no word. The same choices as the HUD's Yellow band.

**Chime over the safe revs** (Settings, off by default): while the oils warm, one chime from the car's speakers when the revs pass the safe limit Warm-up shows, over the music and without stopping it; again only after they came back under it. The app never sets a volume: the chime's loudness is in its sound, and the volume knob moves it while it plays.

**The exhaust flap's tone** (Exhaust: Settings, Sign after the hold, Shown + tone): Datalog plays it, since it is the app with a way to the speakers. One high note: the flap opened; two the same: auto; two falling: closed; three low: not switched. The same rules as the chime: no volume is set and nothing plays during a call. Not tried on a car yet.

**Send a report** sits in Settings, About, and How to use explains it: a QR code that opens our page on your phone
with the report, ready for a GitHub issue, after a screen that shows every line it carries ([Send a report](../../docs/REPORT.md)).
Datalog adds a short self-test to it: how many requests the engine unit got and how it answered (answered, refused,
busy, silent), whether it takes many values a request, the values it never gave, and how long ago each car signal last
came. Counts and times only: no value, no VIN and never a position.

Datalog tries two read requests at once, each to a different unit, never two to one unit. Not measured on a car yet:
the first busy answer or unit that goes silent with two out ends the trial, and it reads one request at a time until
it starts again. The self-test says whether the trial runs, works or ended, and why. Every read Datalog makes (the
engine unit, xDrive, the xDrive page, brake pressure, Incline and MHD) waits in that one queue, so the pause between
requests and the trial cover all of them.

<!-- howto -->
## How to use

The same steps and moving pictures are in the app: tap **?** (How to use).

<table>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/warm-up.webp" width="400" alt="Warm-up"></td>
<td><b>1. Warm-up</b><br><br>After a cold start Warm-up shows the revs that are safe now, what holds them (the engine oil or the gearbox oil), how warm each part is and about how many minutes are left.<br><br>Stay under the limit until both oils are warm. The same limit shows in every Paget96 Garage app.<br><br><b>Drive off gently; do not idle to warm it.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/start-a-run.webp" width="400" alt="Start a run"></td>
<td><b>2. Start a run</b><br><br>Stop the car on a closed road or strip. Datalog shows READY when the car has stood still for a second.<br><br>Go full throttle. The time starts the moment the car moves, so your reaction is shown on its own and not counted.<br><br>At the run length (Settings: 201 m, 402 m, 1/2 mile or 1000 m) the run is saved with the air, boost and temperatures.<br><br><b>Only on closed roads or a strip. Never in traffic.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/read-the-result.webp" width="400" alt="Read the result"></td>
<td><b>3. Read the result</b><br><br>Runs shows the last run big, with 0 to 100 km/h, 60 to 100 km/h, 201 m, the trap speed and your reaction (and 0 to 60 mph first when Units shows mph).<br><br>The list on the right has every run of today, the best one marked.<br><br><b>Lifting off before the line ends the run early.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/start-lights.webp" width="400" alt="Start lights"></td>
<td><b>4. Start lights</b><br><br>On Runs, with the car READY, tap Start lights: five red lights, a wait of unknown length, then green.<br><br>Datalog shows how long after green the car moved, and how much of it was you and how much the car.<br><br><b>Only on closed roads or a strip. Never in traffic.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/lap-timer.webp" width="400" alt="Lap timer"></td>
<td><b>5. Lap timer</b><br><br>On Laps tap Start a session and drive one lap. Datalog learns the track and times every lap from then on, with how far ahead or behind your best you are.<br><br>Lap times lists the laps with their sectors and shows where your best lap was fast. The track stays for your next session there.<br><br><b>Only on a closed track, never on the road.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/drift.webp" width="400" alt="Drift"></td>
<td><b>6. Drift</b><br><br>Drift shows your car as it slides, the angle on the ground, the points as they come in and what each slide was worth. Under Slides, Play shows one again, slowly and from any side.<br><br>Drive a few normal corners first: Datalog learns which way your car counts its sensors. The angle is an estimate.<br><br><b>Only on a closed course, never on the road.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/dsc-and-dtc.webp" width="400" alt="DSC and DTC"></td>
<td><b>7. DSC and DTC</b><br><br>On Drift, press DSC and DTC once and confirm: the page gets buttons for DSC on, DTC and DSC off. DTC and DSC off work only while the car stands still, and DSC off needs a second press. DSC on always works.<br><br>The filled button is what the car itself says. If the car does not follow, use its own DSC button. Every new start begins with DSC on.<br><br><b>Only on a closed course, never on the road.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/dyno-sheet.webp" width="400" alt="Dyno sheet"></td>
<td><b>8. Dyno sheet</b><br><br>In 2nd or 3rd gear, from about 2 000 rpm, go full throttle to the shift point. Datalog keeps the pull and draws power and torque over the rpm, corrected to standard air.<br><br>The Dyno page shows the widest pull of the session, its peaks marked.<br><br><b>Estimated at the engine, not a real dyno.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/shift-times.webp" width="400" alt="Shift times"></td>
<td><b>9. Shift times</b><br><br>The Shifts page times every upshift under load and every kickdown, from what the car sends anyway: nothing is asked of the gearbox.<br><br>Drive as you always do. Each change fills its row; Best 10 % shows from ten shifts on. Kickdown is timed per driving mode, and "Held" counts the times the gearbox answered without changing down.<br><br>By gearbox oil shows the same shifts by how warm the oil was. Pull per gear fills in as you drive at full throttle.<br><br><b>Only on closed roads for full throttle. Never in traffic.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/weather-correction.webp" width="400" alt="Weather correction"></td>
<td><b>10. Weather correction</b><br><br>Warm or thin air costs power. Datalog corrects every time to standard air (SAE J1349) from the intake air temperature and the outside pressure, so runs on different days can be compared.<br><br>Correction shows the three air temperatures, the pressure and the factor.<br><br><b>The raw time is always next to the corrected one.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/boost.webp" width="400" alt="Boost"></td>
<td><b>11. Boost</b><br><br>Boost is how much the turbo pushes the air in. Datalog reads the manifold pressure and the outside pressure from the engine unit and shows both, and the boost between them.<br><br>Set your boost target in Settings; Boost shows when the run reached it, and the wastegate when your engine has one.<br><br><b>Boost = manifold pressure minus outside pressure.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/bottleneck.webp" width="400" alt="Bottleneck"></td>
<td><b>12. Bottleneck</b><br><br>Do a few full throttle pulls (3 s or more each, 2nd or 3rd gear from about 2 500 rpm). Bottleneck judges each pull: turbo and boost, the intercooler, the intake air, knock, spark, fuel, exhaust, engine and gearbox heat, and whether later pulls lose power.<br><br>The top red row is what holds the car back; tap any row for the evidence, what to do and its values live.<br><br>Pull check says whether the car is ready for a pull, and whether the last one was healthy: OK, WATCH or STOP.<br><br><b>Only on closed roads or a strip. Never in traffic.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/tyres-and-temps.webp" width="400" alt="Tyres and temps"></td>
<td><b>13. Tyres and temps</b><br><br>Tyres shows each tyre's pressure and temperature from the car's tyre sensors, and how much each grew from cold to hot this session.<br><br>Temps shows oil, coolant, gearbox and the air, green when ready, red when too hot.<br><br>Changed a part, a map or the oil? On Temps tap Before and after, then Mark a change twice within 5 s, before you drive off. After a drive the table shows each peak before and after the mark and whether it changed by more than the drives before differed among themselves. It needs 3 drives of 3 minutes or more before the mark.<br><br><b>Set pressures cold, check them hot.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/xdrive.webp" width="400" alt="xDrive"></td>
<td><b>14. xDrive</b><br><br>xDrive shows the drivetrain from above: the rear axle always driven, the front axle through the transfer case while xDrive is normal, each wheel's speed, and whether the DSC says xDrive is normal or off. Where the car sends its own torque split (BasicDataSet, marked valid by its qualifier), the share at each axle shows in %; where it does not, the transfer case's torque to the front axle shows in Nm while the page is open; neither is checked on a car yet.<br><br>A car that sends no wheel speeds gets them from its brake unit (DSC_G30N and IB_G05 only); on IB_G05 a wheel the car brakes by itself turns red. Not checked on a car yet either.<br><br>The page is there only when the car's transfer case answers, so a rear-wheel drive car never shows it.<br><br><b>Reads only: this page never changes the car.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/incline.webp" width="400" alt="Incline"></td>
<td><b>15. Incline</b><br><br>Incline shows how steeply the car stands: pitch from the side (nose up or down, and the grade in %) and roll from behind (which side is down), in degrees, from the airbag unit's sensor while the page is open.<br><br>Stand on flat ground and tap Zero here once; Clear zero takes it back. Nothing is shown over 40 km/h.<br><br>The page is there only when the car's airbag unit is the one this read is known on.<br><br><b>Reads only: this page never changes the car.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/cockpit-sets.webp" width="400" alt="Cockpit sets"></td>
<td><b>16. Cockpit sets</b><br><br>Cockpit has sets of tiles, named above them: tap a name to show that set, + makes a new one.<br><br>Hold a name (or tap Arrange) to put the sets in the order you like, rename them, delete one or open its tiles. There, drag any of the tiles onto the cockpit, or tap it; drag a tile to move it, x takes it away.<br><br><b>Your sets are kept on the head unit.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/clips.webp" width="400" alt="Clips"></td>
<td><b>17. Clips</b><br><br>Clip recording keeps the last minute of driving in memory and saves it when you brake hard or the g forces pass 1 g. The Clips page lists the saved minutes with their highest speed, g and boost, and plays one back. Settings, Clip channels picks what a clip keeps besides speed, revs, pedal and gear, which are always in it: 16 values at most, and a change starts with the next clip.<br><br><b>Clip recording is off until you turn it on in Settings.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/efficiency.webp" width="400" alt="Efficiency"></td>
<td><b>18. Efficiency</b><br><br>Efficiency learns the speed your car burns least at, from the fuel rate its engine unit reports.<br><br>Drive as you do, with Datalog on the screen: hold a steady speed for a while at different speeds, the engine warm. The bars fill in speed by speed, and What changes it sets slopes, temperatures and driving modes against each other.<br><br>The page is there only when the engine unit gives a fuel rate. Start over forgets everything.<br><br><b>Not tried on a car yet. Always within the speed limit.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/fuel-mix.webp" width="400" alt="Fuel mix"></td>
<td><b>19. Fuel mix</b><br><br>Fuel mix shows the ethanol share in the tank when your engine reports it. Most do not; then it says so. With an MHD map, Ethanol from an MHD map in Settings reads it from the map (off until you turn it on).<br><br>The E85 blend calculator tells you how many litres of E85 and of petrol to add to reach the share you want when you fill up. Set the tank size with the first row; it is kept.<br><br>Stations, once turned on, remembers where you filled E85 and works out what each pump really gave you.<br><br><b>Only run a blend your engine and its tune are made for.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/log-and-compare.webp" width="400" alt="Log and compare"></td>
<td><b>20. Log and compare</b><br><br>Log keeps every run, by session. Tap a run to open it, then pick it as A or B. VALID means the road was known and flat enough.<br><br>In an open run, GPS sets it against your own GPS meter and QR shows the result as a code for your phone.<br><br>Compare puts the two runs side by side: every split, their boost and charge air, and the air difference.<br><br><b>Demo runs are never saved.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/what-the-car-must-report.webp" width="400" alt="What the car must report"></td>
<td><b>21. What the car must report</b><br><br>Speed, rpm, oil, coolant, gearbox, outside temperature and the tyres come from the car's own signals.<br><br>Intake air, charge air, manifold pressure and the outside pressure are read from the engine unit, and only while Datalog is on the screen. A value your car does not report shows as --.<br><br><b>Datalog only reads, except the switches in Settings that stay off until you turn them on.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/howto/send-a-report.webp" width="400" alt="Send a report"></td>
<td><b>22. Send a report</b><br><br>Something wrong, or a value missing? Settings, Send a report. First a screen shows every line that goes in: the app and its version, iDrive and firmware, the engine as the app found it, your changed settings and the last warnings and errors of the app. No location, nothing about your phone, and the VIN only if you tick it.<br><br>Then a QR code: scan it with your phone camera and our page opens with the report. Tap Open GitHub, sign in (free), write what happened and send it. The car needs no internet and no account, and every report helps us fix things faster.<br><br><b>Nothing is sent until you send it from your phone.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_datalog/howto/your-data.webp" width="400" alt="Your data"></td>
<td><b>23. Your data</b><br><br>Everything the app reads or works out stays in its own folder on the head unit: settings, runs, trips, faults and its log. No account, no analytics, no ads, no tracking.<br><br>Datalog reads your position for its lap timer, and to remember E85 stations if you turn that on, and never sends it; Standby's Weather, off until you turn it on, sends it to about a kilometre, or only the place you pick. The VIN stays in the car and goes into a report only if you tick it. Only Health (Describe faults) and Standby (Weather) use the internet, through your phone and only when you ask or turn it on, and they send nothing else about the car.<br><br><b>The whole page: docs/DATA.md on github.com/Paget96/Paget96-Garage.</b></td>
</tr>
</table>
<!-- /howto -->
