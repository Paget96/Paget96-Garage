# Help: Store and head unit problems

Short answers to the problems owners meet most with the MGU Store and the head unit, in plain words. Each one says
where it was reported, so you can read the whole story there. "Store" means the
[MGU Store](https://github.com/robertnisipeanu/mgu-store) that installs Paget96 Garage; "Store #n" is an issue or pull
request there, "apps #n" one in [idrive7-apps](https://github.com/cauliflowermossgrape/idrive7-apps).

Nothing here changes the car's coding. When a step needs SSH or a laptop on the car's Ethernet (ENET), it says so.

## Installed, but nothing shows

**What you see:** the Store says an app is installed, and then there is no tile, a tap does nothing, or nothing new
appears in the car. Go down this list and stop where it starts working:

1. **Restart the head unit once** and wait a few minutes before you judge: the apps start after the car's own.
2. **Is it on in the app?** Some parts are off until you turn them on. HUD draws nothing on the glass while Show on the
   HUD is Off: open HUD and pick Test first, then On.
3. **Did the car just get new software?** Then see [iDrive 8: an app's tile is gone](#idrive-8-an-apps-tile-is-gone-or-a-tap-on-it-does-nothing)
   or [After a software update of the car](#after-a-software-update-of-the-car-i-step-the-apps-do-nothing).
4. **Is the Store itself up to date?** Update the Updater first, then Python, then the app.
5. **Does the app open, but a page stays empty?** An app shows only what your car answers. Settings, **Send a report**
   tells us what yours answered.
6. **Still nothing?** [Send a report](#sending-a-report-when-something-goes-wrong). It has a way for an app that does not
   open at all.

The apps are only for iDrive 7 and 8, and the MGU Store has to be on the head unit first.

## Apps do not install, or fail with "python3 ENOENT"

**What you see:** an app does not install, or the log says `spawn /var/opt/mgu-python/current/bin/python3 ENOENT`.

**Why:** an old Python package for the head unit (mgu-python 1.0.1 and older) looks for a file the head unit does not
have.

**What to do:** in the Store, update the **Updater** first, then **Python**. Updater 0.7.4 and later update Python
first by themselves; mgu-python 1.0.2 fixes the path. With an older Updater or Python, Garage apps cannot be
installed. (Store #18, #19)

## Nothing installs or updates any more, or an app lost its data after an update

**What you see:** every install or update fails, while the Store itself still works; or an app starts with empty
settings and history after an update.

**Why:** iDrive 7 has 248 app slots (uids 12203 to 12450). When the power goes during an app update, the head unit
can reinstall the app in a new slot with an empty folder; the old folder keeps the data and the slot. After enough of
these, no slot is free. (Store #387, #409)

**What to do:** update the Store's installer (mgu-deploy). From 0.8.24 an install that finds no free slot removes the
folders Store apps left behind; from 0.8.36 a boot step moves the data of an interrupted update to the app's new slot.
Its `status` shows how many slots are used (`app_uids`). `remove-all` does not free them. (Store #330, #338, #409)

## iDrive 8: an app's tile is gone, or a tap on it does nothing

**After a firmware update:** at its first start on the new firmware the head unit marks the installed apps as needing
an update and starts none of them, so the tile shows and does nothing. On iDrive 7 the installer (mgu-deploy 0.7.15
and later) reinstalls them with their data; on iDrive 8 it only reports them: install the app again from the Store.
(Store #144)

**After BMW's servers updated the car:** the car can take a new list of allowed apps from BMW that does not name ours,
and the tile goes. mgu-deploy 0.7.16 and later keep our entry so the tile comes back. `mgu-deploy.sh status
--read-only` (over SSH) shows each app's tile as `provisioned`, `fallback` or `hidden`. (Store #127, #170)

## After a software update of the car (I-step), the apps do nothing

**What you see:** after the car's software was updated, every app is still listed but a tap does nothing, and
installing the apps again does not help.

**Why:** a software update overwrites the Store's tools and changes on the head unit; the apps come back from disk
without what they need to run.

**What to do:** run the Store's first install again (the one line install, `mgu-install.js first-install`, over
ENET), which keeps your installed apps. If SSH was closed by the update it has to be opened again first. Owners report
both ways: some say to remove the Store before an I-step, others that their apps survived one. (Store #426, #280, #417)

## The Store tile is missing, or the Store stays on "App is loading..."

Restart the head unit and wait a few minutes. If it stays, run the installer's `status` over ENET and then
`first-install` again: it keeps the apps you have. (Store #325, #351)

## Older head unit software (MainApp 6.4.8, 6.5.5)

- **MainApp 6.4.8** (for example a 2019 G20): supported from app-privacy 1.7.2 and mgu-deploy 0.8.19. Update the Store
  first. (Store #111, #195, #273)
- **MainApp 6.5.5** (a 2019 G20): the Store's check before install failed there, so neither the Store nor our apps
  could be installed. No fix is known yet. (apps #59)

## Lights: the car does not answer, or values from the body are missing

**What you see:** Lights cannot change anything, every read and write times out, and the body module (BDC, unit 0x40)
is missing from the units that answer.

**What helped an owner (G22):** take the negative cable off the 12 V battery for 5 minutes. The BDC answered again and
the app controlled all lights; the car showed faults that cleared by themselves after a few drives. Do this only if you
are comfortable disconnecting the battery. On some G20, G21 and G22 the body module stays silent or answers "busy";
then only BMW's own numbered colours work. (apps #281, #197)

## The small LEDs in the roof console keep their colour

The two small LEDs in the front roof console (by the reading lights and SOS) and the roof console light are not on the
body module's light lines, so no app can write a colour to them. The car colours them itself, from its own Ambient
light menu. In Lights: Ambient, **Roof**, switch **Roof follows the cabin's colour** on. Lights then moves that menu to the
nearest of the car's twelve colours, while every other light keeps the colour you picked. Switched on while parked, it
first learns those colours (about a minute); or tap the number that suits by eye. Seen working on an XM, not yet confirmed on other cars.
(apps #196, #230, #297, #303, #347)

## Music stutters with CarPlay or Android Auto

Turn off the Store's Wi-Fi internet sharing with the phone. For music over USB, turn off USB sharing in the Store's
Settings, Preferred connections. (apps #79, #94; Store #320, #331, #349)

## Sending a report when something goes wrong

- **Take it before you restart the car.** The head unit clears its logs at every start: on iDrive 7 there is no log
  of an earlier start, and the renderer's log is in `/run`, which is emptied at every start. (Store #387)
- **No laptop:** in the app, Settings, **Send a report**. A screen first shows every line that goes in, then a QR code:
  scan it with the phone camera, tap Open GitHub on the page that opens, write what happened and send it. Nothing is
  sent before that.
- **The whole log, when we ask for it:** Settings, **Log**, **To the phone**. Connect the phone to the car's Wi-Fi, scan the
  code and tap Save the log: one text file, with the VIN masked, that you can add to the issue. (On the Paget96 renderer.)
- **The Store's own QR log:** take photos of the codes and send the photos: a phone app that turns a code into text
  can lose part of it. (Store #142, #147)
- **With a computer, when an app does not open or the Store is gone:** `python tools/support_zip.py root@<the head
  unit's address>` makes a ZIP of versions, service states and the newest log lines over SSH, reading only. VINs,
  addresses, e-mails, positions and keys are taken out first, and its SUMMARY.txt lists every piece as taken, cut or
  missing. `--show` prints the commands it would run, without running them. Attach the ZIP to your issue.
- **When the Store cannot install an app** and its message is cut off ("AppManager::installPackage ... nothing is
  installed"): the same ZIP holds the whole message in journal/store-install.txt, if the head unit has not restarted
  since. Run it right after the failed install.
- **When the head unit refuses an app and the reason is still not known** (iDrive 8 mostly): `python
  tools/unit_signals.py root@<the head unit's address>` prints, app by app, which car signals the unit does not have.
  It reads one file and changes nothing. Paste what it prints into your issue.
- **With SSH:** an app's log is in `/var/opt/public/oap/oap_<uid>/data/<app>.log`; the renderer's lines come from
  `journalctl -b | grep mgu-renderd`. (apps #42)
