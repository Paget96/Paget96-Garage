# HUD

A head-up display in the OS X look. It draws only our own picture on the HUD: the gear, your values, the revs with the shift point, shift lights for the track and the next turn while a route runs. The redline and the shift point come from your engine, never from a setting. While the oil is cold, the red zone, the shift cue and the limiter flash start at the safe rev limit for now (the same number as Datalog's Warm-up page) and climb to the redline as the oil warms; the redline keeps a dim mark. The shift point is lowered with it, and the reason shows under the revs in a word (COLD OIL, COLD ENGINE when no oil value is read, NO TEMP before the first reading); Datalog's Warm-up page shows the same shift point and word. Calls, notifications and the lists you open on the steering wheel come first: the HUD gives way to them and comes back after. With The next turn on, it also stays on the glass while a phone or BMW's navigation shows a turn card. The app shows the same picture on the central screen, as the driver sees it. With Show on the HUD on, it starts with the head unit and puts its picture back by itself after a restart or a long sleep; off, nothing is drawn. The picture fits the car's own HUD, the smaller ones (480 x 240) too. HUD is new: so far its picture was seen on the glass of one car, a G20 with iDrive 8. Start with Show on the HUD Off or Test.

![HUD working](../../docs/media/p96_hud/hud.webp)

## What is special

**New**: built and tested on a PC, not tried in a car yet. The picture itself was seen on the glass of an iDrive 7 and an iDrive 8 car.

- **A sport HUD in three layouts (New):** Target, Wings and Tape.
- **Your own values on the glass (New):** Arc, Horizon and Frame show four or six you pick, each with the highest of the drive, in four sets.
- **By day and by night (New):** every layout, the warnings and the pictures on the cluster, bright by day, calm and dark by night.
- **Ten layouts, and one for each drive mode** if you like (New), each mode with its own place and size on the glass.
- **The shift point comes from your engine**, is held lower while the oil is cold and says why. It learns a point for each gear and your
  own reaction (New).
- **Around BMW's own speed and sign** (New, iDrive 7, 800 x 480 HUD): ours leaves them free and puts other values beside them.
- **Stays during a call** once you answer (New, iDrive 7).
- **The dashboard's speed or the true one, and the speed limit sign** your car's own camera reads (New).
- **Lanes, the turn after this one and roundabout exits** (New) from CarPlay, Android Auto or BMW's navigation.
- **Turn arrows, blind spot, Auto Hold, low tyre, the road ahead** (New), each with its own switch.
- **For the track** (New): shift lights in two styles, gears to shift down to, launch time, LESS POWER with HOT AIR.
- **Weekday and date** (New) as one of the values you pick, once the car has told its clock.
- **Hybrid values** (New) in place of the revs while the engine is off.
- **The instrument cluster** (New, iDrive 7): our dials, steel, classic or modern dials with needles, six values you pick with the highest of the drive, the phone's map between the dials or across the whole cluster, an equalizer with the song, the next turn, with BMW's lamps, gear and messages always
  in sight.
- **From the button you choose** (New): HUD on or off, the next layout, or the next set of values.
- **Remove a frozen HUD** (New): no old numbers left on the glass if an app ever hangs.

| Page | Screenshot |
|---|---|
| HUD, the Drive layout | ![](../../docs/media/p96_hud/hud.png) |
| HUD, the Track layout | ![](../../docs/media/p96_hud/hud-track.png) |
| The sport layouts Target, Wings and Tape, by day and by night (New) | ![](../../docs/media/p96_hud/sport.png) |
| Arc, Horizon and Frame with your own values, by day and by night (New) | ![](../../docs/media/p96_hud/values.png) |
| Drive, Track, Turn and Minimal in their new look, by day and by night (New) | ![](../../docs/media/p96_hud/layouts.png) |
| Position | ![](../../docs/media/p96_hud/position.png) |
| Readings: the values for the HUD and the cluster (New) | ![](../../docs/media/p96_hud/readings.png) |
| Instrument cluster, our dials | ![](../../docs/media/p96_hud/panel-theme.png) |
| Instrument cluster, our dials by night (New) | ![](../../docs/media/p96_hud/panel-night.png) |
| Instrument cluster, steel dials (New) | ![](../../docs/media/p96_hud/panel-steel.png) |
| Instrument cluster, steel dials by night (New) | ![](../../docs/media/p96_hud/panel-steel-night.png) |
| Instrument cluster, classic dials (New) | ![](../../docs/media/p96_hud/panel-classic.png) |
| Instrument cluster, classic dials by night (New) | ![](../../docs/media/p96_hud/panel-classic-night.png) |
| Instrument cluster, modern dials (New) | ![](../../docs/media/p96_hud/panel-modern.png) |
| Instrument cluster, modern dials by night (New) | ![](../../docs/media/p96_hud/panel-modern-night.png) |
| Instrument cluster, six values | ![](../../docs/media/p96_hud/panel-tiles.png) |
| Instrument cluster, the gearbox and the tyre temperatures | ![](../../docs/media/p96_hud/panel-tiles-temps.png) |
| Instrument cluster, the phone's map between our dials (an example map) | ![](../../docs/media/p96_hud/panel-map.png) |
| Instrument cluster, the phone's map behind steel dials (an example map) (New) | ![](../../docs/media/p96_hud/panel-map-behind.png) |
| Instrument cluster, the phone's map across the whole cluster, steel (an example map) (New) | ![](../../docs/media/p96_hud/panel-map-edge.png) |
| Instrument cluster, the same by night (New) | ![](../../docs/media/p96_hud/panel-map-edge-night.png) |
| Instrument cluster, the equalizer between steel dials (New) | ![](../../docs/media/p96_hud/panel-eq-steel.png) |
| Instrument cluster, the equalizer between modern dials by night (New) | ![](../../docs/media/p96_hud/panel-eq-modern-night.png) |
| How to use | ![](../../docs/media/p96_hud/help.png) |

## Pages

- **HUD:** the picture on the glass, and ten layouts: the sport ones Target, Wings and Tape (New), Arc, Horizon and Frame with the values you pick (New), Drive (gear, your values, revs), Track (shift lights, lap), Turn (the next turn; your values while there is none) and Minimal (gear and speed). Show on the HUD: Off (only shown in the app), On, or Test (a test pattern on the glass, with a grid and a centre cross over the picture: lines that are not straight show a tilted picture). Show an example puts a sample turn card and values on the glass for 10 s while the car stands.
- **Position:** where the picture sits on the glass and how big it is; set Show on the HUD to Test to see the frame while you move it.
- **Setup:** the on and off settings the other Garage apps offer here, in one list. A switch changes that app's own setting, as its Settings would, within about two seconds; an app shows once it has been opened since the car started. Nothing is sent to the car.

After the car starts, the picture comes about half a minute after the car's display is up, because the Cluster renderer
turns the HUD off when that display drops out twice just after something was put there. Once it has counted one drop, HUD
waits two minutes. If the renderer has turned the HUD off, the line under the picture says so and nothing is sent: it
stays off until Cluster renderer is updated in the Store. Not tried on a car yet.

For testers: a file named `DISABLE` in the app's data folder keeps everything off the HUD and the cluster for as long as
it is there, whatever the settings say; the first line the app logs names that path. The HUD page then says so. An error
inside any of the app's timers, or in what it does with an answer from the cluster renderer, is written to the log and
the app keeps running; it never ends the app. The HUD keeps its own states of the last minute in memory (the renderer's answers, the
display, the frames sent; no value of the car) and writes them to the log when the display is lost, the renderer refuses
or turns the HUD off, or a new picture has not gone out for 3 s, so Send a report carries what came before.

On iDrive 8 the car gives apps one part of the HUD, 353 x 203 pixels over the right end of its own speed bar, so the picture
is not in the middle of the whole HUD and cannot be moved there. It fills that part. The car also picks by itself what it shows
in it: when it does not bring the picture back after a call or a turn card, HUD offers it again after 8 seconds, then after 15,
30 and every 60. Not tried on a car yet.

Units (Metric, Metric with psi, Mph with °C, Imperial) are one setting shared with the other Garage apps (`lib/units.js`): the speed,
the temperatures and the boost on the screen and on the glass follow it. The next turn's distance is the car's own.
Pressure (bar, psi, kPa or Match units) and Torque (Nm, lb-ft, kgm or Match units) sit beside it, shared the same way: the boost
and the tyres follow Pressure, the cluster's torque tile follows Torque. What the HUD keeps stays in bar and Nm.

Demo data ends by itself once the car drives (over 5 km/h for 2 seconds), so the glass never shows the demo drive's
numbers while you drive; the car's own values come back at once.

Speed (settings): the true speed, or as the dashboard shows it, which is a little higher. A car that does not send the
dashboard's figure keeps the true speed. Not tried on a car yet.

When the warm-up limit lifts in a drive, READY shows for 4 s where its word was.

The rpm number on the glass changes at most five times a second so it can be read; the rev bar and the shift lights
follow every value.

The gearbox oil holds the revs down too where the car sends its temperature (COLD GEARBOX). A coolant or gearbox oil
that stopped rising within 15 °C of its mark counts as warm, as the car's heat management keeps it there. After hard
use (over 3800 rpm or 90 kW for 8 s or more) the Drive layout shows Cool down with the time of gentle running still
advised, only under 10 km/h, so the turbo can cool before you switch off; 30 s to 3 minutes, our own figure, not BMW's.

Engine warnings (settings, on by default): COOLANT HOT from 118 °C or OIL HOT from 140 °C, large over every layout
with the value and what to do, the title flashing slowly; our own limits, not BMW's. Judged only after the engine ran
steadily 5 s, gone after 2 s under the limit less 3 °C (5 °C for the oil); two take turns every 2 s; a value the car
stopped sending for 3 s warns of nothing. Knock, fuel pressure, mixture and boost are not read yet, so they never show.

Less power mark (settings, on by default): on a full pull (the pedal at 95 % or more, the engine warm, 2000 rpm or
more) the HUD says LESS POWER with the percent when the engine gives over 15 % less torque for a second than an earlier
pull of this drive gave in the same gear at the same revs; shown under the revs during the pull and 3 s after. Only the
car's own pedal, gear, revs and torque. It adds HOT AIR when the intake air is the reason: the HUD asks the engine unit
for the intake air temperature once as each full pull starts (a read), and names it when the air is 15 °C or more hotter
than at the earlier pull it compares with; without both readings no reason is said. Fuel and faults are not told
apart. Not tried on a car yet.

Place per drive mode (settings, off by default): each drive mode keeps its own size and position on the glass. Set
them on the Position tab while the car is in that mode (the tab says which); a mode never set takes the place as set.

Temperatures (settings): oil and water on the Drive layout always (the default), only while they need attention (cold in
blue, warming in yellow, hot in red, and the outside air in blue at 3 °C and under), or until warm (once warm a value stays
away for the rest of the drive unless it gets hot). A hybrid driving with its engine off shows OFF in place of the revs,
and after 20 s oil and water leave too, unless hot. Low tyre (settings, on by default): a small picture of the car with the
tyre that is off the car's own target pressure, red under 85 %, orange under 93 % or over 115 %, and its pressure, in Drive
and Minimal; none when all are fine or the car sends no target. Drive letter (settings, off by default): D before the gear
(D3), the letter alone when no gear is in; a gear lost for under 0.6 s in a shift is held. The car's selector says only
P, R, N and D, so S and M get no letter yet. Not tried on a car yet.

Launch time (settings, on by default): after a start from standing, the time to 100 km/h (60 mph with miles) over the
picture for 5 s, with the difference to the best of this drive (kept in memory only); timed from the car's own speed, the
end between the two samples around the target. The car sends its speed only when it changes, so the start is taken one
sample spacing before the first moving one; a single 0 or a single jump no car makes is left out, and a jump that stays
ends the run without a time. A rolling start or a run that slows on the way does not count. The shift
flash stays on through a wobble and ends at the shift (the revs 12 % under their peak, 18 % on an 8-speed) or after the
revs fell 0.3 s; it comes again only after the revs went under the shift point.

A shift point per gear: on full pedal pulls with a warm engine the HUD keeps the torque the car reports at each revs
and each gear's revs per km/h. Where the next gear would pull harder than this one before your shift point (a torque
that falls off near the top), the cue, the yellow band and the lights for that gear come at those revs instead, at
most 1000 rpm earlier, never later. Until a drive has pulled through both gears and the revs the comparison needs,
your shift point stands. Kept in memory for the drive only.

Shifting by hand (M held, or the paddles; from the car's gearbox programme and paddle signals, so on a car that sends
neither nothing here happens): the HUD learns your own reaction to the shift flash, the time from the flash to the
shift, and from your third hand shift on the flash comes that much earlier on a fast pull (the median of your last
seven, at most 0.6 s; a shift more than 1 s after the flash is not counted). While you brake 6 km/h a second or harder,
green arrows beside the gear show the gears you can shift down to and stay 300 rpm under their shift point, the next one
down at the top, at most three; a gear the drive has not been in yet shows none. On the Drive and Track layouts the
drive letter steps aside while the arrows show; the Turn layout's small gear has none. Never in D or S, never in the
demo, kept in memory for the drive only. Not tried on a car yet.

Target, Wings and Tape (layouts, New, not tried on a car yet): the sport layouts. Each shows the gear with the gearbox's
own programme beside it (S or M, where the car sends it), the revs up to your shift point and four values: torque, pedal,
side force and oil temperature; coolant and gearbox oil take the places of values the car does not send, and a hot one always
gets a place. The pedal is the car's own broadcast (raw x 0.025 %, not confirmed on every car): on some cars the number jumps
with the foot held still, so it shows, and counts for the less power mark and the learned shift points, only once it has moved
like a pedal for 3 s, and not at all while it jumps. Send a report then carries the raw numbers. A low tyre, a hybrid's charge and the speed limit sign come into the row when there is one. Target runs the revs to the
next gear's number, Wings closes two blades on the gear, Tape slides the scale under a fixed mark. Amber is shift soon or now,
red the limit. Drive stays the layout the app starts with.

Arc, Horizon and Frame (layouts, New, not tried on a car yet): the driver's own values. The page Readings, with Show the set for on
HUD, picks four or six of them in four sets, the same sets the cluster's Six values use. The first value is the large one, the
others stand around it, each with the highest of the drive beside it. A value the car does not send shows a dash, never a guess. Next
values, by a wheel key (off by default), goes to the next set, and its name stands on the glass for a moment. When it is time to shift the
whole look turns amber, at the limit red; by night it is calmer and darker. Arc puts the first value inside a dial, Horizon under a wide
sweep, Frame in one leaning line. The letters are cut from Barlow, Exo 2, Saira and Fira Sans Condensed (SIL Open Font License, see NOTICE).

Day and night look (settings, for every layout, the warnings and every picture on the cluster): as the car (the default: the word iDrive changes its own colours by,
held 5 s so a short tunnel changes nothing; the sun until the car has said it), always day or always night. At night the
places stay, the picture gives less than half the light, most units go and the shift mark swells instead of flashing.
The words under the values are as bold as by day and a little lighter than the values, so they can be read on the glass.

iDrive 8's HUD place is small, so every layout has a version for it: the same values in larger letters, without scale
numbers and units. Not tried on a car yet.

Shift lights (settings): the Track layout's twelve segments (the default), or Stages: ten lamps always faint blue,
brighter blue building left to right over the last 2000 rpm before the shift point, all green from 100 rpm before it, all
red at the limit (the cold oil's limit while it warms), flashing four times a second.

HUD in M MODE (settings, only on an M car that says it has the M MODE button; as set by default): Hidden takes our
picture away in SPORT and TRACK, where BMW draws its own revs over the top of the HUD, and brings it back in ROAD. Our
marks on the cluster wait with it. From the car's MDrive displays, checked against the cluster's own slots (mmode.js).
Not tried on a car yet.

HUD in each drive mode (settings: HUD in Comfort, Eco Pro, Sport, Sport plus): as set (the default), Target, Wings, Tape, Arc, Horizon, Frame, Drive,
Track, Minimal or hidden, from the car's own drive mode (lib/drivemode.js). A new mode counts after 6 s and the layout changes at
most once in 20 s; a mode the car stops sending at switch-off keeps the last. A route's turn card still comes in any
layout but hidden. Not tried on a car yet.

Turn arrows (settings, on by default): two arrows at the sides of the picture while the indicator flashes, the other one
steady and dim; hazards light both. Not on Track. They start with the car's first message (`de.bmw.body.Light`,
StatusFunctionsIndicators and 2) and flash by themselves until the car says off, so a car that says it only once keeps them
flashing. Where the car speaks at every flash they follow it, the car's own pace is learned and kept, a failed bulb's quick
pace is followed, and a lost off ends them after three flashes. Both BMW's long names and iDrive 8's short ones are
understood, and the numbers. Colour (green, white, yellow, orange, light blue), the other arrow (gray, white, off), up or
down, wider, size and brightness; after a change both light for 15 s while the car stands, so their place is seen. Not
tried on a car yet.

Yellow towards oncoming (setting, off by default, shown only once the car has sent its lane model): the turn arrow turns
yellow when the lane on the side you indicate to has oncoming traffic, from the car's own lane detection
(`de.bmw.environmentalmodel.Lanes`, listened to only, read five times a second at most). Only when the car is at least half
sure of both the lane and its kind, and for a second at most after its last word; hazards keep their colour. Not a warning
system: always look yourself. Not tried on a car yet.

Speed: with Speed on "As the dashboard" the number is the one the car sends its own speedometer, so it matches BMW's
beside it; the default is the true speed, which reads a little lower. If the car stops sending its speed for 5 seconds
while it drives, a line is shown instead of an old number. Speed limit sign (setting, off by default): the limit the
car's own camera reads, as a sign in our picture. Not tried in a car yet.

Around BMW's speed (setting, off by default; iDrive 7 with the 800 x 480 HUD): BMW's own speed and limit sign stay free
under our picture. Our speed is not shown a second time, the gearbox oil and the outside temperature take its place. Right of
BMW's speed: a green phone with the call's time while a call runs, and the cruise control's set speed (green while it
holds, grey while it waits), as BMW hides its own cruise readout while an app's picture is up. Something on BMW's part of
the HUD the app has never seen there leaves only the gear and the revs at the top; what stays 20 s belongs there and is
remembered. The cruise values are read as two other projects saw them on their cars, not yet confirmed on ours.

During a call: the picture gives way while the phone rings and asks to stay from the moment the call is answered. Not
tried in a car yet. Whenever the picture leaves the glass while it should be there, the app notes for how long and why
(BMW's pop-up, a list, a warning); Send a report carries the last ten, without numbers, names or places.

Lanes and next turn (setting, off by default): a line under the next turn, on the HUD's Turn layout and on the cluster's
turn card: up to six lanes with the ones to take lit, a closed lane as a cross, and the turn right after this one with the
way between the two. Only what the phone or BMW's navigation sends. A roundabout's exit shows beside the distance always.
Not tried on a car yet.

Hybrid values (setting, off by default): for a plug-in hybrid or an electric car the battery's charge and the driving mode
on the HUD, and while the engine is off the electric power in place of the revs (blue drives, green charges) with EV beside
it. The charge and the kW come from Electric while it runs, else the charge and the car's own power needle
(`Efficiencytainment2`). The HUD takes the car for one only when Electric says so or the car is in a plug-in's driving mode,
so a mild hybrid shows nothing. Tested on recorded values, not tried on a car yet.

Blind spot (settings, on by default): an orange bar beside the arrow while a car is next to you, red and wider when you
indicate towards it, from the car's own lane change warning. Auto Hold (settings, on by default): AUTO H in green at the
top while Auto Hold keeps the car standing. Both only on a car that has them and sends them; not tried on a car yet.

Road ahead (settings, on by default): one line at the top while driving for what the car already knows of: a speed bump, a
level crossing, a zebra crossing, a stop or give way sign, a toll station, and the traffic warnings of the car's own
navigation nearer than 1 km, in the car's words with its distance. Listened to only; not tried on a car yet.

Instrument cluster (settings, off by default; D71): our own picture on the cluster through Cluster renderer's 'panel' target, iDrive 7 only: our dials (a sweep of light for the speed, the revs as lamps round BMW's own gear, the cold-oil limit glowing amber as on the HUD, oil, coolant and outside temperature between them, the drive mode named in its colour: Sport red, Comfort silver, Eco Pro teal; at 98 % of the red line a red ring in the rev counter and SHIFT under BMW's gear, gone only under 93 % so it never flickers; the rev counter's ring flashes once for 230 ms on a change between two numbered gears, never through P, R or N) or six values between BMW's dials (oil, coolant, the gearbox oil where the car sends it and gone a minute after it stops, torque, side and forward g, outside, the first six the car has; then the tyre pressures, and every 4 s the tyre temperatures in their place where the car sends them; a tile amber past its limit), or one of three sets of dials with needles (cluster-dials.js): steel, classic and modern, each with a day and a night picture of its own, the speed and the revs large, oil and coolant between them with the red where Garage's own limits are (oil 135 °C, coolant 118 °C, not read from the car), the drive mode, outside and every sign our dials have; their still part is made once, in turns of 10 ms, and only the needles, numbers and trails move. In Sport only, or in every mode. BMW's lamps, gear and Check Control messages stay in sight: the gear, the message window and a G20's gear window low on the panel are cut out of every layer, each layer checked against what the car keeps for itself at load (T228), and a renderer that cannot cut out gets no picture. Text at least 24 px, lines at least 3 px, and pure black from y 636 down, so the cluster's own boxes and warning strip low on the panel are never drawn under (F243). Image layers only, no shader, only the changed boxes, under 2.5 MB/s, and nothing until the car's display has been up two minutes (F245). A cluster that takes our picture away 5 times in 5 s gets none for 5 minutes, then one more try, and after that none until the drive mode changes (F295). With Cluster renderer's usual settings the panel and the HUD share one scene, so the HUD picture may wait while ours is on the cluster (F214). Not tried on a car yet.

Phone map on cluster (setting, off by default; needs Instrument cluster on, and Maps on cluster from the Store): the map of CarPlay or Android Auto between our dials, its edges fading into the picture, with up to three values under it, a low tyre and whatever is past its limit first. Maps on cluster draws the map and, where the driver has it on, its own turn card; we only give it the place. The middle opens only once the map is really drawn there, and shows its usual values again when the phone, the route app or the map goes. Not tried on a car yet.

Size of the map (setting, with Phone map on cluster): between the dials (the default), behind the dials (our two dials whole, the map between and behind them) or the whole cluster (the map everywhere, speed and revs as two scales at the edges, the speed large in a small window and BMW's gear in the other). Our dials and Six values take the face of Modern dials there. The phone draws the map at that size itself, from the layouts this app brings along (cluster-map-layouts.json), taken when the phone connects the next time; it needs Cluster renderer 0.10 and Maps on cluster 0.18 or newer, and with Android Auto 5 GHz Wi-Fi. With an older renderer the map stays between the dials and the page says so. Our usual dials stay up until the map is really there and all of the new picture has been sent, then the two change places at once; the map gone for 3 seconds, the usual dials are back the same way. BMW's lamps, gear and messages are cut out in every size. Not tried on a car yet.

Equalizer on cluster (setting, off by default; Steel, Classic and Modern dials): between the dials the song's name, the artist, the time and sixteen columns of light; over the big map a small strip with the same. An animation: the car gives apps no sound to measure, so the columns only move while the car says that music plays (Bluetooth, CarPlay, Android Auto, USB) and rest when it stops; four seconds later the usual middle is back. About six small pictures a second, only the middle. Not tried on a car yet.

Speed limit on cluster and Drive mode on cluster (settings, on by default): the limit sign and the mode's name in our picture, each can go.

Cold engine mark (setting, off by default): with BMW's own cluster, a small blue thermometer and the oil temperature at the lower right of the cluster's middle while the engine runs and the oil is under 90 °C (once warm, back only under 80 °C), gone when the engine stops or no oil value came for 5 s. One small picture layer, nothing cut out of BMW's, nothing until the car's display has been up two minutes. The HUD comes first: the mark is drawn only while the HUD is off or on the glass, and once the HUD is kept waiting while the mark is up, the mark stays off for the rest of the drive. Not shown with our own cluster picture, which shows the cold limit itself. Not tried on a car yet.

Turn on cluster (setting, off by default): with BMW's own cluster, the next turn on a dark card low in the cluster's middle, over the map, while a route runs: the arrow, the distance, the road with its number plates and the arrival time, from the same guidance as the HUD's Turn card (BMW navigation, CarPlay, Android Auto); a phone that hands no turns gives the flag and the distance left. BMW's own turn box near a turn takes the top of the map, so the card stays at the bottom, clear of the gear, the Check Control messages, the lamps and the cold mark. One small picture layer, sent again only when the turn changes, nothing until the car's display has been up two minutes, and the HUD comes first as for the cold mark. Not shown with our own cluster picture, nor while Maps on cluster draws its own turn card on its map: one turn, one card. Not tried on a car yet.

Remove a frozen HUD (setting, off by default, not tried in a car yet): the picture on the glass runs a small renderer animation that holds its size for 3 s and then shrinks to nothing, and the app starts it again every 0.6 s. If the app ever hangs, nothing starts it again, so the last picture leaves the glass by itself instead of standing there with old numbers. The log says when it is on, when the renderer refuses it (it is then off for that run) and when the app stood long enough for the picture to go.

Filter cleaning on cluster (setting, off by default): on a diesel with a particulate filter and Exhaust running, a dark card at the lower left of BMW's cluster middle, over the map: amber "Filter cleaning" with the minutes left and a bar of its progress while the filter cleans itself, amber "Filter cleaning due" while the engine unit asks for one, and "next in about N km" (or mi) when Exhaust's estimate puts the next one 150 km or nearer. The HUD only shows what Exhaust shares (it reads the filter, this app never asks the car about it); a share older than 15 s shows nothing, and Exhaust's demo shares nothing. One small picture layer, sent again only when the card changes, nothing until the car's display has been up two minutes, and the HUD comes first as for the cold mark. Not shown with our own cluster picture. Not tried on a car yet.

The flap's sign (Exhaust: Settings, Sign after the hold): when you switch the exhaust flap with a held wheel key, the HUD shows for 3 seconds what the flap did, over any layout: "Flap: open", "closed" or "auto" with how sure that is, or "Flap not switched" and why. With the HUD off, or in a car without one, the same words come on a dark card at the lower left of BMW's cluster middle (the filter card's place), and in the middle of our own cluster picture when that is on. iDrive 7 for the cluster; iDrive 8 gives apps no place there. This app only shows what Exhaust shares and never asks the car about the flap. While Exhaust's key is on, the card's connection to Cluster renderer is kept ready, with nothing drawn. On a car without a HUD set Show on the HUD to Off. Not tried on a car yet.

From the steering wheel (settings By a held key and The key, off by default): HUD on / off, the next layout, or the next set of values, by a wheel key held 1 to 3 seconds, parked or driving with the ignition on, with the app closed too. The key itself is picked while standing. No key is assumed: Choose, hold the one you want, the app shows which one the car reported, OK keeps it (lib/keypage.js). Choose also hears the car's other buttons where the head unit announces them (see Another key in the [Exhaust page](../p96_exhaust/README.md)). A key another Garage app answers to is refused, and if one takes it later ours does nothing until another is picked. What it did shows for 4 seconds, on the glass, or on BMW's cluster (iDrive 7) when the HUD is off. When the app opens (off by default) does the same from one of the car's favourite buttons, for a wheel whose keys the car does not list; the HUD page then shows the new state. The keys are only read (22 E4 B4 on the body unit), and only while the setting is on or a key is being picked. Not tried on a car yet.

Cluster Centre (setting: off, two or four values): with BMW's own cluster, the oil, coolant, gearbox oil and outside temperature, the ones the car sends and in that order, as large numbers in the cluster's middle, each with a line of its last two minutes under it and red when too hot; set the cluster's middle to Map view to see it whole. An unknown value is left out. One small picture layer above the turn card, sent again only when a number or a line changes, nothing until the car's display has been up two minutes, and the HUD comes first as for the cold mark. Not shown with our own cluster picture. Not tried on a car yet.

## More about it

- **HUD:** the picture on the glass, and ten layouts: the sport ones Target, Wings and Tape (New), Arc, Horizon and Frame with the values you pick (New), Drive (gear, your values, revs), Track (shift lights, lap), Turn (the next turn; your values while there is none) and Minimal (gear and speed). Show on the HUD: Off (only shown in the app), On, or Test (a test pattern on the glass). Test ends by itself once the car drives, and the HUD goes to On. The arrival time shows on the turn card when the phone's time and the car's clock agree.

Each of these has its own setting. Not tried on a car yet, unless [Status](../../docs/STATUS.md) says so.

| | |
|---|---|
| **Target, Wings, Tape** | Three sport layouts: the gear, the revs up to your shift point and four values the car sends |
| **Arc, Horizon, Frame** (New) | Four or six values you pick, the first one large, each with the highest of the drive; four sets a wheel key can step through |
| **Day and night look** | Every layout, the warnings and the pictures on the cluster: bright by day, dark and calm by night, as the car switches iDrive or as you set it |
| **Around BMW's speed** (iDrive 7, 800 x 480 HUD) | BMW's own speed and limit sign stay free under our picture; the gearbox oil and the outside temperature take our speed's place; beside them the call's time and the cruise control's set speed |
| **During a call** (iDrive 7) | The picture gives way while the phone rings and asks to stay once you answer; the report says for how long and why it was gone |
| **Speed, Speed limit sign** | The true speed or the dashboard's; the limit the car's own camera reads |
| **By drive mode** | A layout of its own, or hidden, in Comfort, Eco Pro, Sport and Sport plus; its own place on the glass too |
| **The engine** | Red line and shift point from your engine, lower while the oil or the gearbox is cold; a shift point learned per gear; your own reaction learned for shifts by hand |
| **Track** | Twelve shift lights or stages, the gears you may shift down to under braking, the launch time, LESS POWER with HOT AIR, Cool down |
| **Warnings** | COOLANT HOT and OIL HOT over every layout, the low tyre with its pressure |
| **The road** | The next turn with its arrival time, lanes and the turn after it, a roundabout's exit, and what the car knows of ahead |
| **Around you** | Turn arrows in your colour and size, the blind spot, Auto Hold |
| **Hybrid values** | The battery, the driving mode and the electric power in place of the revs |
| **From a button** | HUD on or off, or the next layout, by a button you choose |
| **Instrument cluster** (iDrive 7) | Our dials, steel, classic or modern dials with needles (New), or four or six values you pick, in four sets a wheel key can step through (New); the phone's map between the dials, behind them or across the whole cluster (New); an equalizer with the song while music plays (New); the next turn; the cold engine mark; large values in the middle; the filter cleaning itself |
| **Setup** | The switches of the other Garage apps in one list |
| **Remove a frozen HUD** | The last picture leaves the glass by itself if the app ever hangs |

<!-- howto -->
## How to use

The same steps and moving pictures are in the app: tap **?** (How to use).

<table>
<tr>
<td width="400"><img src="../../docs/media/p96_hud/howto/put-it-on-the-glass.webp" width="400" alt="Put it on the glass"></td>
<td><b>1. Put it on the glass</b><br><br>On the HUD page, Show on the HUD: Off shows the picture in the app only. Test puts a frame on the glass, so you can set its place. On puts your picture there. Test ends by itself once the car drives or after 90 s, and the HUD goes to On.<br><br>Show an example, under the picture on the HUD page, puts a sample turn card and values on the glass for 10 s, so you can set the place against a real looking picture. It is a sample, never your car's values: it ends at once when the car moves, and a second tap ends it.<br><br>While Test is on, the page shows the frame the HUD gets and seven lines on how it went: a photo of them helps a report, and Save these lines keeps them as a file in the app's data folder (diag, the newest 10; no position, no VIN).<br><br>Everything is light: black is clear glass, and the picture fades out towards the edge of the HUD's window.<br><br><b>New, seen on one car so far: start with Test.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_hud/howto/target-wings-tape.webp" width="400" alt="Target, Wings, Tape"></td>
<td><b>2. Target, Wings, Tape</b><br><br>Three sport layouts. Each shows the gear, the revs up to your shift point and four values: torque, pedal, side force and oil. A value your car does not send leaves its place to the next one. The pedal shows once the car's number has run steadily for a few seconds; on some cars it jumps, and then it is left out.<br><br>Target: the revs run to the number of the next gear. Wings: two blades close in on the gear. Tape: the scale slides under a fixed mark.<br><br>Amber means shift soon, all amber shift now, red the limit.<br><br>At night the same picture is darker and calmer: warm greys, thinner lines, and the shift mark swells slowly. Day and night look, in Settings, follows your car or stays on one.<br><br><b>New, not tried on a car yet.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_hud/howto/arc-horizon-frame.webp" width="400" alt="Arc, Horizon, Frame"></td>
<td><b>3. Arc, Horizon, Frame</b><br><br>Your own four or six values from the page Readings, the first one large, each with its highest of this drive. The gear and the speed are not on them.<br><br>At your shift point the whole dial, sweep or line turns amber, at the limit red. Hot oil, coolant or gearbox is amber, past the limit red.<br><br>A held wheel key can step through your four sets: Next values.<br><br><b>New, not tried on a car yet.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_hud/howto/drive.webp" width="400" alt="Drive"></td>
<td><b>4. Drive</b><br><br>The gear big in the middle, up to four values beside it and the revs as a bar: a yellow mark at your shift point, the red zone always shown.<br><br>While the oil is cold the red zone starts lower and climbs as it warms.<br><br>The gear is the car's own. A manual that does not send it gets it from the revs and the speed, in blue.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_hud/howto/track.webp" width="400" alt="Track"></td>
<td><b>5. Track</b><br><br>Twelve shift lights count you into the shift and all flash at it. Beside them the gear, the lap time and how far you are ahead of or behind your best.<br><br>Shift lights in Settings, Stages: ten lamps, faint blue at rest, brighter blue building over the last 2000 rpm, all green just before the shift point and all red, flashing, at the limit.<br><br><b>Only on a closed track, never on the road.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_hud/howto/turn.webp" width="400" alt="Turn"></td>
<td><b>6. Turn</b><br><br>While a route runs (BMW's navigation, Android Auto or CarPlay): the next turn, its distance and its street, with road numbers (A4, E19) as plates. A phone that sends no turns (Waze): the distance left, where it sends that, with the arrival time beside it once the car passes one on. The arrival time shows on the turn card when the phone's time and the car's clock agree.<br><br>The switch The next turn while a route runs, on the HUD page, turns it on and off.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_hud/howto/lanes-and-exits.webp" width="400" alt="Lanes and exits"></td>
<td><b>7. Lanes and exits</b><br><br>Lanes and next turn, in Settings, adds a line under the next turn: the lanes with the ones to take lit, and the turn right after this one with the way between the two.<br><br>It shows only what your phone or BMW's navigation sends.<br><br>A roundabout shows the number of its exit beside the distance (exit 2), with or without this setting.<br><br><b>Off until you turn it on. Not tried on a car yet.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_hud/howto/minimal.webp" width="400" alt="Minimal"></td>
<td><b>8. Minimal</b><br><br>The gear and the speed, with the revs as a fine scale under them. For when less is more.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_hud/howto/plug-in-hybrids.webp" width="400" alt="Plug-in hybrids"></td>
<td><b>9. Plug-in hybrids</b><br><br>Hybrid values in Settings, for plug-in hybrids and electric cars: the battery's charge and the driving mode under the revs.<br><br>While the engine is off the revs make place for the electric power: blue to the right as the motor drives, green to the left as it charges, and EV in place of the revs. With the Paget96 Garage app Electric running the power shows in kW too.<br><br>A car without a plug-in battery shows nothing new.<br><br><b>Off until you turn it on. Not tried on a car yet.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_hud/howto/from-the-steering-wheel.webp" width="400" alt="From the steering wheel"></td>
<td><b>10. From the steering wheel</b><br><br>By a held key, in Settings: HUD on / off, Next layout, or Next values for your values on the HUD or the cluster. Choose shows which key the car saw; OK keeps it. Hold it for about 2 seconds, parked or driving, with the app closed too.<br><br>Pick the key while standing. One that another Garage app uses is refused.<br><br>No such key on your wheel: put HUD on one of the car's favourite buttons and set When the app opens.<br><br><b>Off until you turn it on. Not tried on a car yet.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_hud/howto/calls-come-first.webp" width="400" alt="Calls come first"></td>
<td><b>11. Calls come first</b><br><br>Calls, messages and the lists you open with the steering wheel (the media source, playlists, recent calls) come first: our picture steps aside and comes back a moment after. While a phone rings it stays off; once the call is answered it is back and stays for the whole call.<br><br>While The next turn is on, our picture stays during a route; off, the car's or the phone's own turn card has the HUD.<br><br>iDrive 8 picks by itself what it shows. If it does not bring our picture back, the app offers it again after 8 seconds, then less and less often.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_hud/howto/where-it-sits.webp" width="400" alt="Where it sits"></td>
<td><b>12. Where it sits</b><br><br>Every HUD shows a slightly different part of its picture, and every driver sits a little differently.<br><br>Set Show on the HUD to Test, open Position, and move the picture and change its size until all of it is in view and BMW's own speed and limit sign stay free. Back to the middle starts again.<br><br>Around BMW's speed, in Settings (iDrive 7, not tried on a car yet), keeps ours above BMW's row, with a call's time and the cruise speed beside it.<br><br>iDrive 8 gives apps only one part of the HUD, over its own speed, not the whole width. The picture fills that part.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_hud/howto/after-the-car-starts.webp" width="400" alt="After the car starts"></td>
<td><b>13. After the car starts</b><br><br>The picture comes about half a minute after the car's display is up. It goes as soon as the car switches off, and none comes while the car is starting or switching off.<br><br>If that display drops out twice just after something was put on the HUD, Cluster renderer turns the HUD off to protect the car, until it is updated in the Store. The line under the picture then says so.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_hud/howto/instrument-cluster.webp" width="400" alt="Instrument cluster"></td>
<td><b>14. Instrument cluster</b><br><br>Instrument cluster in Settings puts our own picture on the cluster: our dials in four looks, or four or six values you pick on the page Readings, between BMW's dials with the tyre pressures under them (Six values).<br><br>Our dials has a sweep of light. Steel dials, Classic dials and Modern dials have needles, each with a day and a night face, and oil and coolant between them.<br><br>Cluster picture in says when: in Sport only, or in every mode. Dial colour picks the light of Our dials and Six values: ice blue, amber, green, white, or by drive mode (red in Sport, silver in Comfort, teal in Eco Pro); warnings stay amber and red.<br><br>While the oil is cold, the revs above the safe limit glow amber and the limit moves up as the oil warms, as on the HUD.<br><br><b>Off until you turn it on. Not tried on a car yet.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_hud/howto/bmw-s-part-of-the-cluster.webp" width="400" alt="BMW&#x27;s part of the cluster"></td>
<td><b>15. BMW's part of the cluster</b><br><br>BMW's warning lamps, its gear and its Check Control messages always stay in sight: they are left free, and a renderer that cannot leave them free gets no picture from us. Nothing is drawn small.<br><br>The picture comes two minutes after the car's display is up, to protect the cluster. It needs Cluster renderer from the Store. With its usual settings the cluster and the HUD share one place, so the HUD picture may wait while ours is on the cluster.<br><br><b>Not tried on a car yet.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_hud/howto/phone-map-on-cluster.webp" width="400" alt="Phone map on cluster"></td>
<td><b>16. Phone map on cluster</b><br><br>Phone map on cluster puts the map of CarPlay or Android Auto between our dials, with up to three values under it: a low tyre and whatever is past its limit come first. Maps on cluster from the Store draws the map; without one the middle stays as it is.<br><br>Size of the map picks where: between the dials, behind them, or across the whole cluster, with speed and revs as two scales at the edges and the speed in a small window. Our dials and Six values take the face of Modern dials there. The big sizes need a newer Cluster renderer and Maps on cluster, and the phone connected once more after this app was installed. Android Auto sends them over 5 GHz Wi-Fi only. Until the map is there, and when it goes, our usual dials stay up.<br><br><b>Off until you turn it on. Not tried on a car yet.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_hud/howto/equalizer-on-cluster.webp" width="400" alt="Equalizer on cluster"></td>
<td><b>17. Equalizer on cluster</b><br><br>Equalizer on cluster shows the song between Steel, Classic and Modern dials: its name, the artist, how far it is and columns of light. With the map behind the dials or across the cluster it stands small above it.<br><br>The columns are an animation: they move while the car says that music plays and rest when it stops. The car does not let apps hear the sound. It works with Bluetooth, CarPlay, Android Auto and USB; the radio sends no song.<br><br><b>Off until you turn it on. Not tried on a car yet.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/howto/demo-data.webp" width="400" alt="Demo data"></td>
<td><b>18. Demo data</b><br><br>Demo data shows sample values, so every page can be seen without a car. It is Off unless you turn it on in Settings, Display: Paget96 Garage never turns it on by itself.<br><br>While it is on, the word DEMO stands in amber at the foot of the menu on the left. Tap it (or press the knob on it) and the car's own values are back at once. Demo car, in Settings while the demo is on, picks the engine the samples show.<br><br><b>Demo Off and no answer from the car yet: the values stay empty.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/howto/send-a-report.webp" width="400" alt="Send a report"></td>
<td><b>19. Send a report</b><br><br>Something wrong, or a value missing? Settings, Send a report. First a screen shows every line that goes in: the app and its version, iDrive and firmware, the engine as the app found it, your changed settings and the last warnings and errors of the app. No location, nothing about your phone, and the VIN only if you tick it.<br><br>Then a QR code: scan it with your phone camera and our page opens with the report. Tap Open GitHub, sign in (free), write what happened and send it. The car needs no internet and no account, and every report helps us fix things faster.<br><br><b>Nothing is sent until you send it from your phone.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_hud/howto/your-data.webp" width="400" alt="Your data"></td>
<td><b>20. Your data</b><br><br>Everything the app reads or works out stays in its own folder on the head unit: settings, runs, trips, faults and its log. No account, no analytics, no ads, no tracking.<br><br>Datalog reads your position for its lap timer, and to remember E85 stations if you turn that on, and never sends it; Standby's Weather, off until you turn it on, sends it to about a kilometre, or only the place you pick. The VIN stays in the car and goes into a report only if you tick it. Only Health (Describe faults) and Standby (Weather) use the internet, through your phone and only when you ask or turn it on, and they send nothing else about the car.<br><br><b>The whole page: docs/DATA.md on github.com/Paget96/Paget96-Garage.</b></td>
</tr>
</table>
<!-- /howto -->
