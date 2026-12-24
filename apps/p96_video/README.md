# Video

**Paget96 Garage by Danijel Markov (Paget96).** Still being built: not in the Store as a download yet. The Store lists
it as "In development. Free when it is ready." with no download, on iDrive 7 only: its player is built and tried for
iDrive 7 so far, so on an iDrive 8 it shows as not available.

Your video links, kept in the car. Add a link from your phone, give it a name, and it stays in the app with its
folder, a star for your favourites and the place where you stopped.

![Video working](../../docs/media/p96_video/video.webp)

## What is special

**New**: built and tested on a PC, not tried in a car yet.

- **One place for every kind of link**: files, live streams, whole lists, a USB stick, and YouTube with its own search.
- **Add a link from your phone** by a QR code, and go on where you stopped.
- **The whole screen** (New): the picture fills everything under BMW's top strip, or shows whole; the choice is kept.
- **Video while driving** (New), for the front passenger and the people in the back only: off by default, behind a warning you must accept, with a
  reminder each drive. The driver must not watch, and in many countries a screen the driver can see is against the law.
- **Play and pause by a button you choose** (New), while the car stands.

| My links | Add a link |
|---|---|
| ![](../../docs/media/p96_video/links.png) | ![](../../docs/media/p96_video/add.png) |
| **YouTube** | **A link** |
| ![](../../docs/media/p96_video/youtube.png) | ![](../../docs/media/p96_video/video.png) |

## What a link can be

- A video file from a link: MP4, MKV, WebM.
- A live stream: m3u8.
- A whole list: m3u, each entry its own video.
- YouTube: a video, a playlist or a channel (a playlist or a channel starts with its first video). Videos that need
  a sign in do not play.

Netflix, HBO, Disney+, Prime and other protected services do not play: their video is encrypted and needs a licensed
player, and a link does not change that.

## Pages

- **My links**: your links with their pictures, and filters for Live streams, your folders and Favourites once there are some.
  Tap one to open it: Favourite, Remove (tap twice) and the player's row: previous, 10 s back, play or pause, 10 s
  on, next (in the list the filter shows). At the end of a video Settings, **When a video ends** says what comes: Stop
  (from the start), Next (on through the list you opened it from, to its last one, each from the place it stopped) or
  Repeat. The picture goes over the whole screen, from edge to edge, with the same row over it. When the
  connection goes, the video starts again where it stopped, five times before it gives up.
- **Add a link**: a QR code. Scan it with your phone, paste the link on the page that opens, give it a name and a
  folder if you like. The phone and the car must be on the same network (the car on your Wi-Fi or your phone's
  hotspot). The page on the local network runs only while Add a link is on the car's screen, its address carries a new
  code every time, and it closes after 10 wrong codes. Without a phone, **Type the link** opens a keyboard on the
  screen for a finger or the iDrive controller, with keys for the pieces every address has (https://, www., .com) and
  a line that says what the address is before it is saved.
- **YouTube**: search YouTube without signing in. Tap Search, type what to look for on the screen's keyboard, and the
  videos found show with their pictures, channel and length, six on a page; More shows the next ones. The names come
  first and the pictures after them, so a slow connection never holds up the page. Tap one to play it; **Save to my
  links** keeps it with your links, its picture too. A search is not kept.
- **USB stick**: with a stick in, My links gets the filter USB stick with the video files on it (MP4, MKV, WebM, MOV,
  TS, AVI), up to 300, a few folders deep. They are read from the stick and never
  written to; they are not kept as links and go when the stick is taken out, but each one continues where it stopped
  when the same stick comes back. No internet needed.

## The size of the picture

The screen is much wider than most videos. **Fill** (from the start) uses all of it and cuts the top and the bottom of a
16:9 picture, **Whole** shows all of the picture and leaves black beside it. The button over the picture changes between the
two, and so does Settings, Picture size; the choice is kept. The proportions of the picture never change. The strip at the
top with the clock is the car's own, drawn over every app: no app can cover it.

## While driving

The picture shows only while the car stands, by its own speed, for 5 seconds. As soon as the car moves the picture goes
and the sound goes on. When the car sends no speed, or its code for no value, the app stays on the safe side: sound only.

Settings, **Video while driving** keeps the picture on while the car moves, for the front passenger and the people in the
back. It is off from the start and turns on only after its warning is accepted: a video the driver can see takes the eyes
off the road, can cause a crash and is against the law in many countries. **The driver must not watch.** Each drive then
starts with a short reminder, closed with one press; ten minutes standing still end a drive. Off again, the picture goes
at once if the car moves.

![The warning before it turns on](../../docs/media/p96_video/settings-driving.png)

The car draws its own warnings and its camera over the app, and the app does nothing to change that. How it looks on a
moving car is not seen yet.

## What it reads from the car

Only the speed (for the picture), day or night and the cluster's clock, and the ambient light's colour for the shared
look. It writes nothing to the car, and asks no control unit anything unless Settings, Play and pause by a held key is on
(off by default): then, while a video plays or is paused and the car stands with the ignition on, it reads the body
unit's list of the wheel's keys (`22 E4 B4`), and a key held for 1 to 3 seconds pauses the video or lets it go on. The
key is the cruise control's Cancel, or another one picked in Settings; not tried on a car yet. Choose also hears the car's other buttons where the head unit announces them (see Another key in the [Exhaust page](../p96_exhaust/README.md)). The links are kept in the app's own folder in the
car and are sent nowhere. From a USB stick it only reads the list of video files; where the head unit mounts a stick
is not known yet, so the app looks in a few usual places and its log says which ones it found. A YouTube search goes
to YouTube and nowhere else; its words are not kept in the car or written to the log.

## The player

Video plays through **p96-player** ([player/](../../player/README.md)), a tool of its own that the MGU Store installs with
the app. It decodes in the head unit's processor, up to the height of the screen (720), and hands the picture to the Garage renderer. The sound goes to
the car's speakers through the car's own audio manager, only while something plays: choose the radio or another source,
or take a call, and the video pauses. Play takes the speakers back. The volume is the car's own; the app never sets it. The
controls over the whole screen picture go after 5 seconds; a tap brings them back.

Play is never silent. While a video is on its way the page says what it waits for and for how many seconds, and when it
cannot play it says why, with Try again under it. YouTube is asked for a video directly, in one short request; when it
does not answer that way (a live video, a playlist, or after YouTube changed something), Video finds it with yt-dlp,
which takes longer, and says so. How long the last video took to start is in the app's log.

## Settings

Continue where I stopped (on by default), Picture size (Fill or Whole), When a video ends (Stop, Next or Repeat), Video while driving (off by default), and the settings every Paget96 Garage app shares.

## More about it

| More pictures | |
|---|---|
| Type the link | ![](../../docs/media/p96_video/type.png) |
| Info popup | ![](../../docs/media/p96_video/popup.png) |
| Only while parked | ![](../../docs/media/p96_video/popup-park.png) |
| How to use | ![](../../docs/media/p96_video/help.png) |
| Settings | ![](../../docs/media/p96_video/settings.png) |

A link is a video file, a live stream (m3u8), a whole list (m3u) or YouTube. Add a link from
your phone by a QR code or type it on the screen, give it a name and a folder, and it stays in the app with a star for
your favourites and the place where you stopped. At the end of a video the next one in the list can start by itself, or
the same one again. The picture goes over the whole screen while the car
stands; while driving only the sound goes on, unless you turn on Video while driving, for passengers only, and accept its
warning. Video is still being built and is not
in the Store yet (the Store lists it as in development, with no download); its player (video files, live streams and
YouTube) runs on the developer's iDrive 7 car. A faster start for YouTube, the picture over the whole screen and video while driving came after
that and wait for their try there. It is made for iDrive 7 only for now, so on an iDrive 8 the Store
shows it as not available.


## Not there yet

- A drive with it: the player, its sound and YouTube are tried on a PC, not yet in a car. The sound service starts with
  the head unit, so restart the head unit once after the first install; until then the page says there is no sound yet.
- When YouTube changes something, YouTube can stop working for a while, until Video is updated.
- A USB stick on a car: the places the app looks for one are a guess until a drive with a stick in shows in the log
  where the head unit mounts it.
