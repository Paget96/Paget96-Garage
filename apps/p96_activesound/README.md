# Active Sound

**Paget96 Garage by Danijel Markov (Paget96).** Still being built: not in the Store as a download yet. It is made for
iDrive 7 only for now. **Nobody has tried it on a car yet.**

The sound of another engine through your car's own speakers, over your music. It is made live from your engine's real
speed and torque, so it climbs when you accelerate and drops when you lift off. Off until you switch it on.

![Active Sound working](../../docs/media/p96_activesound/activesound.webp)

## What is special

**New**: built and tested on a PC, not tried in a car yet.

- **Eight engines to choose from**: a four, a straight six, a V8, a sport V8, a V10, a V12, a five and a flat four.
- **Made live, not a recording**: each cylinder makes its own beat, in the engine's firing order. It copies no car.
- **Your music plays on**, a little lower.
- **What matters comes first**: quiet at once for a call, in reverse and for the head unit's voice and warnings.
- **Off after every start of the car**, one tap or a wheel key you choose switches it.
- **Nothing is written to the car's control units** and no coding is changed.

## Pages and pictures

| Page | Screenshot |
|---|---|
| Sound | ![](../../docs/media/p96_activesound/sound.png) |
| Quiet by itself | ![](../../docs/media/p96_activesound/quiet.png) |
| Engine | ![](../../docs/media/p96_activesound/engine.png) |
| Setup | ![](../../docs/media/p96_activesound/setup.png) |
| Card info | ![](../../docs/media/p96_activesound/popup.png) |
| How to use | ![](../../docs/media/p96_activesound/help.png) |
| Settings | ![](../../docs/media/p96_activesound/settings.png) |

## Pages

- **Sound:** the round button, what it does now and why, the chosen engine at work, and your engine speed, load and speed.
- **Engine:** the eight engines. Tap one and it changes at once. **Listen** plays 8 seconds of it while the car stands,
  also with your engine off.
- **Setup:** volume (with an upper limit), tone from dull to open, and the crackle when you lift off; 0 is none. Beside
  it, what the sound goes quiet for.

## When it goes quiet

- **A phone call**, from the first ring to the end.
- **Reverse**, and after it until you drive faster than 15 km/h, so that the parking beeps stay clear.
- **A voice or a warning the head unit plays** through the front speakers: directions, messages, alarms.

It comes back by itself. If the car takes the speakers back again and again, it switches itself off and says so.

## What it reads from the car

Broadcast signals only: the engine speed and torque, the speed, the gear, the call state, the ignition, day or night, the
cluster's clock and the ambient light's colour. It asks the head unit's audio manager to play its sound and what else
plays. With the wheel key on, also the wheel's keys, read only. It uses no internet.

When you open Send a report, it also looks through the head unit's own list of signals for the names of BMW's engine
sound setting. Names only, nothing is asked of the car or changed.

## Limits

- **Beeps the car makes by itself while you drive forward are not announced to apps.** The sound does not lower them, but
  it plays beside them. Keep it moderate, and try it standing first: let the navigation speak and put the car in reverse.
  If you do not hear everything as before, leave it off and send a report.
- **While it plays, the volume knob moves this sound**, not the music.
- With CarPlay or Android Auto playing, the car may not let the sound through. The page says so.
- The first start after the car wakes can take up to a minute.
- Your engine's full torque is not read from the car: set it once in Settings (400 Nm unless you change it).
- Only the people in the car hear it.

## Settings

The Display block (the same in every Paget96 Garage app), then Your engine's full torque, On and off by a held key (off
unless you turn it on; hold it 2 seconds and let go, also while driving) and Units (shared with the other Garage apps).
Send a report is in Settings, About: see [Send a report](../../README.md#send-a-report).

The sound itself is made by a small service, [p96-sound](../../sound/README.md), which installs with the app.

<!-- howto -->
## How to use

The same steps and moving pictures are in the app: tap **?** (How to use).

<table>
<tr>
<td width="400"><img src="../../docs/media/p96_activesound/howto/what-it-does.webp" width="400" alt="What it does"></td>
<td><b>1. What it does</b><br><br>Active Sound gives your car the sound of another engine through its own speakers. It follows your engine's real speed and torque, so it climbs when you accelerate and drops when you lift off.<br><br>The sound is made live in the car. It is not a recording and it copies no car.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_activesound/howto/on-and-off.webp" width="400" alt="On and off"></td>
<td><b>2. On and off</b><br><br>Tap the round button on Sound. It is off after every start of the car. To do it from the wheel, turn on Settings, On and off by a held key, and pick your key there.<br><br>When it is off, nothing plays and your music is not touched.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_activesound/howto/over-your-music.webp" width="400" alt="Over your music"></td>
<td><b>3. Over your music</b><br><br>The music plays on and the car lowers it a little while the engine sound is on. The volume knob moves the engine sound then, not the music.<br><br>With CarPlay or Android Auto playing, the car may not let the sound through. The page says so.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_activesound/howto/choose-an-engine.webp" width="400" alt="Choose an engine"></td>
<td><b>4. Choose an engine</b><br><br>Eight engines on Engine, from a deep four to a V12. Tap one: it changes at once, also while it plays. Listen plays a short test run of the chosen one while the car stands, also with your engine off.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_activesound/howto/volume-tone-crackle.webp" width="400" alt="Volume, tone, crackle"></td>
<td><b>5. Volume, tone, crackle</b><br><br>On Setup. Start low and find the level at which you still hear everything around you. Tone makes it duller or more open. Crackle is the popping when you lift off; set 0 for none.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_activesound/howto/when-it-goes-quiet.webp" width="400" alt="When it goes quiet"></td>
<td><b>6. When it goes quiet</b><br><br>At once for a phone call, in reverse and until you drive on, and for the head unit's voice and warnings. It comes back by itself.<br><br>It cannot go quiet for beeps the car makes by itself while you drive forward: they are not announced to apps. Keep it low enough to hear them.<br><br>New: nobody has tried it in a car yet. The first time, try it standing: play it, let the navigation speak and put the car in reverse. If you do not hear everything as before, leave it off and send a report from Settings.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_activesound/howto/nothing-is-changed.webp" width="400" alt="Nothing is changed"></td>
<td><b>7. Nothing is changed</b><br><br>The app writes nothing to the car's control units and changes no coding. It asks the head unit to play a sound and gives the speakers back when it is off. It never sets the car's volume.<br><br>Pedestrians and other drivers do not hear it: it plays only inside.</td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/howto/demo-data.webp" width="400" alt="Demo data"></td>
<td><b>8. Demo data</b><br><br>Demo data shows sample values, so every page can be seen without a car. It is Off unless you turn it on in Settings, Display: Paget96 Garage never turns it on by itself.<br><br>While it is on, the pill top right says DEMO in amber where LIVE sits, and every card says DEMO. Tap the DEMO pill (or press the knob on it) and the car's own values are back at once.<br><br><b>Demo Off and no answer from the car yet: the pill says WAIT and the cards stay empty.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/howto/send-a-report.webp" width="400" alt="Send a report"></td>
<td><b>9. Send a report</b><br><br>Something wrong, or a value missing? Settings, Send a report. First a screen shows every line that goes in: the app and its version, iDrive and firmware, the engine as the app found it, your changed settings and the last warnings and errors of the app. No location, nothing about your phone, and the VIN only if you tick it.<br><br>Then a QR code: scan it with your phone camera and our page opens with the report. Tap Open GitHub, sign in (free), write what happened and send it. The car needs no internet and no account, and every report helps us fix things faster.<br><br><b>Nothing is sent until you send it from your phone.</b></td>
</tr>
<tr>
<td width="400"><img src="../../docs/media/p96_activesound/howto/your-data.webp" width="400" alt="Your data"></td>
<td><b>10. Your data</b><br><br>Everything the app reads or works out stays in its own folder on the head unit: settings, runs, trips, faults and its log. No account, no analytics, no ads, no tracking.<br><br>Datalog reads your position for its lap timer and never sends it; Standby's Weather, off until you turn it on, sends it to about a kilometre, or only the place you pick. The VIN stays in the car and goes into a report only if you tick it. Only Health (Describe faults) and Standby (Weather) use the internet, through your phone and only when you ask or turn it on, and they send nothing else about the car.<br><br><b>The whole page: docs/DATA.md on github.com/Paget96/Paget96-Garage.</b></td>
</tr>
</table>
<!-- /howto -->
