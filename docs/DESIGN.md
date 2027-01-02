# Design: the Paget96 Garage look

Two looks stand here: Salon, which the apps move to one by one, and the one every app has had since 24 December 2026 (the owner
chose it from two trial looks that day and said yes to the finished pages). Where a rule further down names a card, a tile or a
tab bar, the part higher up wins.

## Salon, the look every app moves to (owner, 2027-01-02)

The owner's final look for Drive Store and for every Garage app, moved one app at a time. **Standby, Road Conditions, Exhaust Now and Datalog
Live have it**; the others keep the look below until their turn. Where an app is in Salon, this part wins over everything further down, also over
the menu at the left.

- **One large thing on a page**, 190 to 330 high in the heaviest letters at the left, one sentence under it, at most three smaller
  values 72 high under that, and the app's own thing on the turntable at the right (`salon/objects/`). No page full of cards.
- **The pages are words in the head row**, five at most, short and without capitals; a sixth goes under More. Beside the < stands the
  app's name, at the right ? and Settings. The one < works as written under The menu.
- **The round panel behind the thing has the app's colour**: Standby `#4B35C4`, Road Conditions `#5FB4F5`, Exhaust `#FF5A1F`, Datalog
  `#E5007D`, Health `#FF8F66`, HUD `#B9A4FF`, Electric `#12C46B`, Lights the cabin's own. Settings, Colour of the room, takes the
  cabin light instead. By day the room is light, at night dark; it follows the same Theme setting as the other apps.
- **Green, amber and red only with a meaning and a word beside them.** Every value has its unit. What the car does not send is not
  shown; a graph is drawn only from what was really recorded.
- **Settings are wide rows** at least 96 high: two to four choices in one round bar, more of them on a page of their own.
- **While the car drives** nothing moves by itself, and what is tapped is at least 80 high.
- **The left edge belongs to the car's own <** on the whole-screen page of iDrive 7 (104 of 1920 px): no word and no button of ours
  lies there, the picture behind goes on to the edge. `lib/salonapp.js` keeps it free for every app; `tools/salon_shots.js --full` checks it.
- **The look is the library's.** Background, light, things, the colours of rows and buttons come from `salon/` and `lib/salonapp.js`
  (`p.c`, `S.plate`), never from an app's own file, so that the look can change in one place.
- **Nothing is lost.** Everything the app showed or could do has its place, if need be one tap further down.

How it is made:

- `salon/` is the library (MIT, the same files as in Paget96/drive-store, which is where it is made; `salon/README.md`): pages,
  letters, rooms, things. Something it lacks is added so that the store can take it over.
- `lib/salonapp.js` is what the Garage apps share on top of it: the head row, Settings, How to use, What's new, About, Send a report,
  the explanations, lists, dialogs and the keyboard. An app adds only `apps/<id>/face.js`, its pages; its `pages.js` stays as it is.
  A large app splits it: Datalog has `facekit.js` (what its pages share) and one file for each word in the head row.
- Ready in it for a page: `list()` with `line()` and `row()`, `recent()` (an explanation with the real last readings), `sheet()` (a panel for
  seconds over any page), `pin()` (the driver's PIN), `art()` (a drawing of the other look in this one's letters), `head()` with its own name
  and words for pages a level down. `say()`, `said()`, `cap()` and `sense()` put turned texts together.
- `app.json` names the rooms and things it needs: `"salon": {"objects": ["standby"], "rooms": "tg"}`; `tools/build.py` takes only those along.
- **The other look stays in the app** for a screen that is not wholly ours (the Standard layout, software drawing, a renderer that
  hands on no touch). `Face.render()` decides it for every picture.
- Every state of every page is drawn by `node tools/salon_shots.js <app>` (`--id8`, `--full`, `--lang ru`): it says what lies on something
  else or reaches out of its place. The states are in `tools/salon/<app>.js`; a new page or state gets its line there.
  `tools/salon_png.sh` makes pictures of them, `node tools/salon_live.js <app> ...` runs the built app and taps it.

## The look since 24 December 2026

| By day | By night |
|---|---|
| ![Health by day](media/theme-day.png) | ![Health by night](media/theme-night.png) |

- **One lit room.** `setBlack(true, true)` turns it on in an app (`UI.setBlack` in its pages file). One soft light behind the page,
  never plain black by night and really light by day (`sceneTones()`).
- **The app's subject is the page.** The car, large on its lit floor (`floorPool()`), with the places that have something to say
  lit on it (`spotRing()`), each one opening its part. An app without a car shows its own subject at that size.
- **One continuous band** (`sceneBand()`) carries the data. Parts stand apart by room, a heading (`sectionHead()`) and a hairline
  (`fineDivider()`), never by a box. No page full of cards, and no page where the parts run into each other.
- **Much data at once.** The start page shows the values, not one sentence and a car. Every number has its name and its unit.
- **Day and night.** Both versions of every page. The Theme setting picks: Light, Dark, or Sunrise / sunset (the car's own day
  and night, else the sun). `GARAGE_THEME=light` and `GARAGE_THEME=dark` draw a preview tool in one of them.
- **The light is the ambient light.** The floor, the chosen menu entry, sliders and lines take `amb()`, the car's ambient colour,
  and follow it. States keep green, amber and red (`stateInk()`), and always have a sign too (`stateSign()`), never colour alone.
- **No function gets lost.** A redesign shows everything the page showed before it.

## The menu (owner, 2026-12-23 22:42)

The menu stands at the left, and every entry shows its name; icons alone do not say what is what. The < stands at the screen's
left edge. Never a menu, tab bar for the app's pages or dock at the top or the bottom: the car's own system bar already takes
height from the content. A page's own views are a choice in its heading (`chooseField()` or a short row of words).

**One <, and only one** (owner, 2027-01-02: "Treba samo jedna da bude gore"). The < at the top left is the only back arrow a page
draws: a tap goes back one level (a detail, Settings or How to use, then a group's list, then the main menu), in the main menu it
leaves the app; held 800 ms it leaves the app from anywhere. The controller pushed left at the edge does the same. An open
group's name is a heading without an arrow. `lib/ui.js` does all of it (`levelUp`, `goBack`, `leaveApp`): an app calls `setUp(fn)`
on a page a level down and never draws an arrow of its own. The larger < halfway down the left edge is the car's own, drawn
over our page; we cannot take it away, and a tap on it does nothing.

## Sliders, not arrows (owner, 2026-12-23 22:51: "bez onih strelica gore-dole, tu idu slajderi")

No up and down arrow buttons. A list or page that does not fit scrolls under the finger, with a slim bar at its side that can be
dragged, and with the knob (`scroller()`). A value in a range is set on a slider (`slide()`), by finger or knob. A slider that
writes to the car sends only the proven command, within the app's limits, once on release, never for the steps in between.

## The parts

The shared parts live in `lib/ui.js`; an app brings its own subject and data, never its own version of a part.

| Call | Draws |
|---|---|
| `sectionHead(cv, x, y, w, label, info)` | a part's name in small capitals with its (i) |
| `statement(cv, x, y, w, o)` | the page's one statement: the state's sign, the words large, a quiet line under them |
| `openRow(cv, x, y, w, h, o)` | an open list row on a hairline: icon or sign, name, line, value, word or level; the whole row is the place to tap |
| `sayList(cv, x, y, w, h, items)` | what the app has to say, each with its sign |
| `bigValue(cv, g, x, y, w, h, onTap, key)`, `figure()` | a living value to read at a glance; a number with its unit |
| `fineGauge()`, `fineLevel()`, `fineSpark()` | a fine arc with a target mark, a small level, a small curve |
| `fineChart()`, `fineLines()`, `fineBars()`, `fineRuns()` | charts on fine lines, with their numbers and units |
| `slide(cv, x, cy, w, value, o)` | the slider |
| `chooseField()`, `choose()` | one calm chooser and the list it opens over the page |
| `quietAction(cv, right, y, label, onPress, key, loud)` | an action as words in a fine capsule |
| `bigType(cv, min)` | the same canvas with no type under `min` (22), for a part drawn before this look |

## Rules that outlived the look before

The apps followed BMW Operating System X from 2026-12-01 to 2026-12-24; its mood stayed, its tiles, tabs, aurora and boxed
controls did not. The old drawing code is still in `lib/ui.js` for parts that have not needed a change. What still binds:

- **Icons in two colours.** `drawIcon()` draws the shape in the text colour and the part that says what it is about in `C.icon`.
  Where the colour is a verdict, pass it twice. Never three dots for a missing icon: a new page gets its own drawing and its
  name in `ICON_OF` (`tests/icons.test.js` fails without it; `node tools/icon_sheet.js` draws them all).
- **3D models.** Real shaded models, never line drawings, and every one turns with a finger.
- **Nothing is made inside a frame.** A picture of the car is unpacked and put together in short pieces between frames
  (`bake` in `lib/car3d.js`) and sent ahead (`upload` in `lib/render.js`); until it is there the nearest one is drawn. An app
  keeps at most 60 pictures at the renderer. A part that only fades is one picture drawn with `UI.faded`, never one picture a
  step. Measure with `node tools/bench_car3d.js` and `node tools/bench_drift.js` before and after a change.
- **Settings** is a list of sections in the menu's place: the app's own rows (one section, or one per `row.group`), All apps
  (the shared settings), Display, Demo, Time, What's new, Statistics and About. `settingsShow(name)` opens a section.
- **Popups and dialogs** fit what the screen shows (a zoomed app is narrower): a quiet panel with a hairline and a soft shadow.
- **No climate bar.** The bottom of the screen is the app's. The car's status strip at the top stays as it is for now (T41).

## lib/ui.js

Built on upstream's kit only (`canvas.js`, `record.js`, `gauges.js`), so it draws through the same
frame surface as every kit widget: the GPU renderer at 60 fps, or the software canvas.

| Call | Draws |
|---|---|
| `background(cv)` | the gradient |
| `title(cv, name)` | the app name with its glow, the clock under it (`{ clock: false }` leaves it out) |
| `tabs(cv, items, sel, { onSelect })` | the tab bar, scrolling when needed; returns the tab rects and adds a touch and knob target per tab. Draw it right after `background()` |
| `nextTab(sel, n, step)` | the next or previous tab, round the end (for an app that turns the knob itself) |
| `header(cv, { status, statusColor, onHelp, onSettings })` | status pill and the How to use and Settings buttons |
| `status(cv, label, note, color)` | LIVE / demo as plain text (a page without the header) |
| `demoBadge(cv, x, cy, on, onOff)` | the DEMO pill on a page without our header (a faded menu, the car's standard layout); tapping it turns the demo off |
| `demoOn(v)`, `demoValue(v)` | the Demo data setting read as on or off: only 'on' is on, never by itself |
| `bar(cv, x, y, w, h, frac, color, key)` | a progress bar with round ends; with a key the fill glides |
| `curve(cv, pts, width, color)` | a smoothed line with round caps and joins |
| `card(cv, x, y, w, h, label, { info, infoIcon })` | a glass card; with `info` a small (i) top right and the whole card opens the info popup (`infoIcon: true`: only the (i), for a card with rows or buttons of its own) |
| `stat(cv, x, y, w, h, { label, value, decimals, unit, sub, color, history, info, minSpan, seq, slots, every })` | a stat card: the number glides, the small chart is a strip under it with its range and time span |
| `ring(cv, cx, cy, r, { value, min, max, text, unit, label, color, scale, target, info })` | the hero ring: the arc and number glide; optional scale and target mark |
| `pill(cv, x, y, text, color, filled)` | a status pill |
| `chart(cv, x, y, w, h, series, { label, info, min, max, yTicks, yUnit, xLabels, legend, note, seq, slots, every, minSpan })` | a chart card with axes: round y numbers with the unit on the top one, x labels, a legend |
| `dualChart(cv, x, y, w, h, xs, left, right, { label, info, xTicks, xUnit, marks })` | a chart card with two y axes (a dyno sheet: power left, torque right), each axis in its series' colour, peak marks with labels |
| `button(cv, x, y, label, onPress, { filled })` | a pill button (glass, or filled for the main action); returns its width |
| `segmented(cv, right, cy, options, value, onChange)` | a segmented choice; the selected pill slides |
| `toggle(cv, right, cy, on, onChange)` | a switch; the knob slides |
| `stepper(cv, right, cy, value, { decimals, unit, onMinus, onPlus })` | minus, the value, plus |
| `infoPopup(cv, info, t)`, `openInfo(info)`, `closeInfo()`, `overlay(cv, t)` | the info popup (below) |
| `dialog(cv, d, t, { a })`, `dialogButton(cv, right, y, label, kind)` | a dialog over the page (confirm, pick, a result): a coloured label, heading, text, note, chips and buttons (`kind` `bad` red for what cannot be undone, `primary` accent); while it is open only its own buttons can be pressed. It fades and scales like the info popup |
| `keyboard({ text, max, hint, id, onKey })`, `keyPress(text, key, max)`, `KEYS` | a keyboard on the screen for a short text, as a dialog's `body`: the field with the text, its cursor and the count (the text smaller as it grows, 24 down to 13), then digits, A to Z, a dash, space and delete, each key a target `id\|key`. `keyPress` is the text after one key: never a space first or two in a row, nothing past `max` |
| `howToUse(cv, topics, sel, t, opts)` | the whole How to use page (below) |
| `settingsPage(cv, appRows, values, onChange, opts)` | the whole Settings page (below); `DISPLAY_SETTINGS`, `DISPLAY_DEFAULTS` |
| `niceRange(lo, hi, n)`, `fmtTick(v, step)`, `wrap(cv, text, size, width)`, `anim(key, target, ms)`, `glide(key, v)` | helpers for new widgets |
| `spark`, `glass`, `glowRoundRect`, `glowArc`, `glowText` | the parts, for new widgets |

## One way for the parts every page has (2026-12-23)

- **Card order.** Name, number with its unit, the line that explains it right under the number, then the chart with its
  time labels at the foot. `stat()` does this; a card drawn by hand keeps the same order, never the line or the
  number at the card's foot. The line is a plain fact in `C.sub`; green, amber and red only when it is a state.
- **A wrap ends on a full line.** `wrap()` evens its lines, so the last one is never one short word. Text that is
  too long wraps at its size; it is not drawn smaller to stay on one line.
- **Bars and marks.** A bar of a bar chart is `chartBar()`, a numbered or ticked point in a list is `mark()`. A
  share of a whole is one thin bar in parts with a legend under it, not fat pills.
- **One action row.** `actionRow(cv, x0, x1, y, items)`: what goes back or gives up at the left, every other action
  at the right, the one main action filled. A view switch is no action: it stays a tab or a choice in the head.
- **Table heads.** `tableHead()`: 14 px, regular, dim, written as a sentence; never capitals or bold.
- **Notices.** A flat field with the state's 4 px bar at its left edge; no tinted banner, no frame round a card.
- **Dialog height.** `dialogHeight()` gives a dialog the height its rows need; dialogs, popups and `hh()` count the
  room the screen really shows (a page one level down on iDrive 8 is lower), so nothing ends under the screen. A
  popup too long for that room moves its head up and its note beside Got it before any letter gets smaller.
- **Settings hints.** A row shows at most two lines of its hint; the pane beside the list shows the whole of it.
- **How to use.** The words always stay in the card: the picture above them gives way first, then the line pitch.
- **One word for one thing.** A state has one name on every page ("heat soak", never also "soak"), and a
  translation uses the page's own name for it.
- **A card title of two lines.** `stat()` moves its number, line and chart down by the second line; a title that
  has a short form (`SHORT_LABEL` in lib/ui.js: "Fuel rail", "Battery temp.", "NOx out") takes it before it wraps.
  A line under the number that would leave the card is written beside the number instead.
- **Name and value lists.** Rows at a pitch of 34 px or more with the hairline in the middle of the gap
  (`listRule` in Datalog's pages.js), never close under or over the letters; the same on every page that shows the list.
- **Steppers.** 180 px wide (`STEP_W`), so a value with its unit ("0.10 bar") stays on one line.
- **Chart legends** sit 20 px above the card's foot; a wide first time label starts at the axis, not under the lowest number.

## One text size scale, read from the seat

Owner, 2026-12-09 03:16 and 03:28: the same sizes in every app, nothing too small to read from the driver's seat, and the
place to tap grows with the text. A hard rule for every app, every new one too.

- A page asks for any size; `zoom()` draws it at the step of `TYPE` it falls on (`typeSize()`), never smaller. `fitText()` may
  make a line smaller only down to `MIN_TEXT`. A text that does not fit is written shorter or gets a second line.
- A settings row is at least `SET_ROW` high, its name 24, its hint 17. Buttons, switches, the menu's rows and the (i) come from
  `lib/ui.js` with their tap areas; an app's own control is no smaller.
- `node -r ./tools/carframe.js -r ./tools/fits.js tools/<app>_shots.js <folder>` lists every text that is too small, runs out
  of its card, off the screen or over another one. Run it after a change to a page; it must say 0.

## Nothing appears or changes at once

Owner, 2026-12-09 03:20: a page, the 3D car, a light and a change of colour come in with a fade. The colour of the whole app goes
over in about 600 ms (`recolour`), the 3D car is drawn as soon as its first picture is there and fades in. A new part does
the same; no empty place waits for a picture.

## Smooth motion at 60 fps

Owner, 2026-11-26 17:48: every chart, progress bar, ring, number change, popup, tab change and animation
is smooth at 60 fps. Nothing jumps.

- Numbers, rings and bars glide to a new value (the kit's spring, `gauges.smooth`), about 0.08 s behind the car
  (`LIVE_W` in `lib/ui.js`: quicker steps between the car's values, slower feels late). Pass `smooth: false`
  for a value that must show the exact sample.
- Live charts hold still while they fill (owner, 2026-11-26 20:16): give `seq`, the number of the newest
  sample, and `slots`, how many samples the width holds (a stat strip with `seq` holds 60). The time axis is
  fixed from the first frame: now at the right, 5 s of data sit at the right end, never stretched over the
  width. The line moves left continuously with the clock (`every`: ms per sample, measured when not given).
  The value axis starts round around the first values, never narrower than `minSpan` (per unit: about 6 C,
  10 hPa, 0.5 bar), only widens within the minute, and glides over 300 ms when it changes; its numbers are the
  range it goes to, so they change once, not every frame. A chart without `seq` glides its range the same way.
- Moving parts whose speed follows a value (gas dots, a turbo wheel) run on `UI.phase(key, rate)`: speed x time
  is added each frame and a new speed eases in over 300 ms, so a new value never makes them jump. Never draw a
  position as time x speed. `UI.flowRate(rpm)` and `UI.turboRate(rpm, boost)` give the speeds for engine speed
  (owner, 2026-11-26 20:17).
- The selected tab pill slides to the new tab; a segmented choice slides its pill; a switch slides its knob
  and fades its track.
- The info popup fades and scales in and out over about 200 ms.
- Motion is time based, so it looks the same at 15, 30 or 60 fps.

To keep 60 fps on the head unit, everything static is a cached layer, a frame records only what moves,
and the line drawing reuses its point buffers instead of making new arrays every frame. A new widget
follows the same rules.

## Every chart shows its values

Owner, 2026-11-26 17:33: axes with numbers and units on every chart.

- `chart()`: the y axis is rounded out to whole steps of 1, 2, 2.5 or 5 (`yTicks` is about how many), the
  numbers sit left of the grid and the top one carries the unit (`yUnit`, "3 bar"). `xLabels` are spread
  under the plot ("0 s" .. "12 s", "-10 min" .. "now"). Named series get a legend at the bottom or, with
  `legend: 'right'`, in a column on the right with an optional `note` under it.
- `stat()`: the small chart is a strip across the card under the value, with its top and bottom value on
  the left and "-60 s" and "now" under it (`spanLabel`, `nowLabel`). It never zooms in past `minSpan`
  (default 2) or 1 % of the value, so a tiny wobble does not look like a big swing.
- `ring()`: `scale: { step, decimals }` (or a list of values) draws ticks and numbers outside the arc;
  `target` marks a value across the track with a round-ended line.

## The (i) and the info popup

Owner, 2026-11-26 17:35: every card has a small (i) top right. Give a card, stat, chart or ring an `info`:

```js
const info = {
    label: 'Charge air', title: 'The air that goes into the engine',
    text: 'Where it is measured and how it works.\n\nWhy it matters.',   // paragraphs split by a blank line
    note: 'Normal: 10 to 25 °C above the outside air under load.',
    draw: (cv, x, y, w, h, t) => { /* the illustration; t in seconds, so it can animate */ },
};
UI.stat(cv, x, y, w, h, { label: 'Charge air', value: 38, unit: '°C', info: info });
// ... the rest of the page, then, last in the frame:
UI.overlay(cv, t);
```

The whole card is then a touch and knob target. Tapping it opens the popup: the page dimmed, a panel with
the illustration on the left and the label, heading, text and note on the right, a round X and a "Got it"
button, both of which close it. While it is open only those two can be pressed. `infoPopup(cv, info, t)`
draws it directly (fully open), for a preview or an app that keeps its own state. An app that keeps the
popup in its own state passes `onInfo` (a function) instead of `info`; `info.sections` (`[{ head, text }]`)
works in place of `text` and `info.art` in place of `draw`.

Every card in every app gets an `info`: the rule is an (i) on every card, and an (i) that opens nothing
would be a dead control, so the (i) is drawn exactly when there is something to open.

## How to use

`howToUse(cv, topics, sel, t, { title, onSelect, onBack, onSettings })` draws the whole page: the topics in the
menu's place (numbered, the chosen one in the light), the topic's picture free on the left half (`topic.draw(cv, x, y, w, h, t)`,
animated; over the words when it is a strip, `wide`) and its words on the right in a list a finger scrolls, the note after them in
bold. `topics = [{ title, text, note, draw, black: { text, note, draw } }]`; `black` holds what differs from the older drawing.

## Settings

`settingsPage(cv, appRows, values, onChange, { title, appLabel, appIcon, sections, onBack, onHelp, onReport, onLog })`
draws the whole page as a list of sections and the chosen section's rows. With `onReport` a
"Send a report" button sits in About; it opens
`reportPage(cv, flow, t, opts)` (a `lib/report.js` Flow): what will be sent, line by line, then the QR code
(`lib/qr.js`, dark on white, whole pixels, quiet zone of 4 modules). Every app adds `UI.REPORT_TOPIC` to its
How to use topics.

**What's new** lists the app's lines in `lib/news.js`, under the title its Settings page has: a version and one plain sentence,
newest first. A change the driver can see adds its line there and its Russian in `kit/runtime/locales/garage/ru.json` in the
same change (`tests/news.test.js`). The app's page in the MGU Store shows the same lines under the description, the version of the
package first (`tools/store_news.js`, put into the catalog by `tools/publish_catalog.py`); a version without a line says "Small
repairs." there, so give every version its line. In About a tap on a row of `LINKS` puts that link's QR code in the donate code's place.

**Every app is edge to edge** (owner 2026-12-04 21:53): there is no layout setting, and a value an older version
saved under `layout` is ignored. On mgu-render's whole-screen page the side menu starts at the screen's left edge and
its < stands `FULL_PAD` (16) screen px in, the list's icons `FULL_GAP` (68) px right of it, on the fallback page too, so it reads as its own button. iDrive 8 draws no back column either, so there the < stands
in the same place, 1.5 times the px for its finer screen (owner 2026-12-23). **Standard layout** is only what the kit falls back
to on a screen it has no whole-screen geometry for: the car's own title strip shows the app name and the car's clock
above our picture, so `title()` draws nothing and the tabs and back pill start at the page margin. Every app calls
`UI.attach(ctx)` in `start()`: it hands the kit each target of a Standard frame as a tab so
taps reach our buttons there, lets a finger swipe the tab bar where the kit runs the screen, and orders the
targets so a button on a card is pressed before the card (the kit presses the first target under a finger).

## Settings every app shares

**Hard rule for every app, every new one included** (owner, 2026-12-08). Most of an app's Settings are the same as in every other
Garage app; only what its own pages need is its own.

- The section **All apps** holds Theme (`theme`: Sunrise / sunset, Dark, Light), Follow ambient lighting (`followAmbient`, on by
  default), Colour (`appColour`, ten colours, the theme's blue by default), Steering wheel (`wheelSide`: Left, Right) and Units (`units`).
- The whole app takes the front ambient light's colour. A car that sends none, or Follow switched off: the colour picked. It is
  the same in Dark, Light and Sunrise / sunset, and titles hold 4.5 : 1 on the page in every one of them. Data colours (green,
  amber, red) never change.
- Every picture that shows the driver's side (a door, a seat, a cabin light) asks `UI.rhd()` and mirrors itself when it is true: the car
  does not tell on which side the wheel is.
- They are one choice for all apps, through the notes of `lib/units.js` (`shared()`): a change in one app is taken by the
  others within a second (every 30 s at the latest) and by an app installed later at its first start.
- The note under them says so (`UI.SHARED_NOTE`). It is never left out.
- An app gets all of it by calling `UI.attach(ctx)` and drawing its Settings with `UI.settingsPage()`, with `U.ROW` among its rows.
  Its `app.json` lists `followAmbient` and `units`, `ComfortFunctionIuK.statusAmbientLightInteriorColour` and
  `Vehicle.statusDayNightChangeOver`. An app never draws its own version of these settings.
- Display, Demo, Time, Statistics and About come from the library too.

`tests/ambient.test.js` fails for an app that misses any of this.

The Display card is the same in every app (owner, 2026-11-26 17:39), from `UI.DISPLAY_SETTINGS`. Demo data is Off or On, Off by
default, and nothing turns it on by itself (owner, 2026-11-26 20:20): while it is on, `UI.header({ demo: true, onDemo })` draws the
amber DEMO pill where LIVE sits and every card drawn after it carries a small amber DEMO top right; every app ends its How to use
with `UI.DEMO_TOPIC`.

Values read from the car's units follow one rule in every app (`lib/live.js`, T51). A value read again within 4 s is
shown as it is, so a missed read or two never blanks a card. From 4 s to 15 s it stays on its card, dim, with a small
grey OLD where DEMO would sit (`UI.stat({ old: true })`, never in the demo). After 15 s it is dropped and the card shows
a dash. A unit that answered before and then says nothing for 4 s while it is asked is quiet: it is asked again with
one probe every 5 s instead of with every read, and the app names it in plain words ("The engine unit (DME) stopped
answering"). A value is taken as "this car does not have it" only from a unit that answers; a sleeping or quiet unit
never hides a page or a card for good.

Values the car pushes on its own (`lib/bus.js`) are taken from there. Everything else is read through one batched
reader (`lib/reads.js`): an identifier is read on its own once to learn the length of its reply, then up to eight of
one unit go out in one request, units take turns, a unit that stops answering is held back, and nothing is asked
that no page shows.

Units are one setting for every app (`lib/units.js`, T52): Metric, Metric with psi, Mph with °C, or Imperial. Values are kept in
metric and converted only on the screen. A change made in one app is written as a small note in that app's own data
folder and in /tmp; every app reads the others' notes on start, within a second of a change (a bell in /tmp) and every 30 s, and takes the newest change, so no app
ever writes another app's files. Every app has the Units row (Datalog, Health, Exhaust, Standby, Electric, HUD, Lights, Road Conditions).
A setting that holds a pressure, a volume or a price per volume says so with `measure: 'press'`, `'vol'` or `'perVol'` on
its row: the Settings page then shows it, its options and its steps in the driver's units (psi, US gallons, a price per
gallon) and still stores it metric (`lib/units.js` `rowIn()`); `shown: { step, decimals }` sets the step in the other
unit. The UK keeps litres. Rows that do this: Boost scale and Fuel rail scale (`lib/engine.js` `LIMIT_ROWS`),
Datalog's Boost target, Tyre target and Fuel tank, Health's Tyre warning at and Electric's Fuel price.

Power, Pressure, Torque and Mixture are choices of their own beside Units (`lib/units.js`, T221, T245), shared between
the apps through their own notes the same way, and shown in the All apps section of Settings next to Units
(`lib/ui.js` `settingsSections()`). Values stay stored metric (power in kW); `of(units, power, { press, torque, mix })`
converts them for the screen only.

| Key | Setting | Choices | Default |
|---|---|---|---|
| `powerUnit` | Power | Match speed (hp with mph, kW with km/h) / hp / kW | hp |
| `pressUnit` | Pressure | Match units / bar / psi / kPa | Match units |
| `torqueUnit` | Torque | Match units (lb-ft with miles) / Nm / lb-ft / kgm | Match units |
| `mixUnit` | Mixture | Lambda / AFR (14.7 at lambda 1 for petrol) | Lambda |

| Key | Setting | Choices | Default |
|---|---|---|---|
| `renderer` | Renderer | GPU (`auto`) / Software | GPU |
| `fps` | Frame rate | Auto (60 touched or moving, else 30) / 15 / 30 / 60 fps | Auto |
| `followAmbient` | Follow ambient lighting | switch | on |
| `appColour` | Colour | Blue, White, Ice, Teal, Green, Yellow, Orange, Red, Pink, Purple | Blue |
| `wheelSide` | Steering wheel | Left, Right | Left |
| `theme` | Theme | Sunrise / sunset, Dark, Light | Sunrise / sunset |
| `demo` | Demo data | Off / On (an old saved Auto reads as Off) | Off |
| `timeZone` | Time zone | Auto, a zone, or a UTC offset (a stepper through the list) | Auto |

**Times shown to the user go through `lib/cartime.js`** (`UI.T`, shipped as `garage_time.js`), never a raw
`new Date()`: the head unit keeps its system time in UTC, so a raw Date is an hour or more off the car's clock
(seen on the owner's car, 2026-11-26 20:12). `T.carTime(ms)` is a Date whose getters give the car's wall clock,
`T.fromCar()` turns such a value back into UTC ms, `T.hhmm(ms)` gives "20:12". Auto is the head unit's own zone
when it keeps one, else Central Europe with summer time; the EU and UK and the US summer time rules are worked
out in code. Each app calls `T.source(() => settings.get('timeZone'))` once. Stored timestamps stay UTC ms.

The entries have the shape upstream apps use for `"settings"` in `app.json` (`key`, `label`, `type`,
`default`, `options`), so an app copies them there, first, and adds its own after them. `hint` is the
line under the name on this page. App rows use the same shape: `type` `choice` (a segmented choice),
`bool` (a switch) or `number` (a stepper through `steps`, or `min`, `max`, `step`, with `unit` and
`decimals`). A missing value shows the default; every control calls `onChange(key, value)`.
`UI.DISPLAY_DEFAULTS` holds the defaults by key.

## Round ends everywhere

Owner, 2026-11-26: every progress bar, arc or ring end and every chart line has fully round ends.
Arcs use the kit's `{ round: true }`, bars are pills (radius h / 2), lines go through `curve()`:
Catmull-Rom smoothing, then `stroke()`, whose segments have round caps, so joins are round too. No
square ends anywhere.

`color` takes a status name (`ok`, `warm`, `accent`, `dim`, `bad`, `info`) or a `#hex`.

**Speed.** The renderer has no blur, so a glow is a halo of 8 stacked shapes with falling alpha.
Everything static (background, title, tab bar per selection, card glass and label, ring track and
label, chart grid) is a cached layer (`gauges.layer`), drawn into a texture once; a frame records only
numbers, sparklines and the ring's arc. `tools/ui_demo.js` reports the recording time of a frame
(about 0.3 ms on a PC for the reference page).

**In an app** the file ships as `garage_ui.js` beside `main.js` (`tools/build.py` copies it):
`const UI = require('./garage_ui');`. Node 8 only syntax.

A widget an app needs goes into `lib/ui.js` and this table, never into one app.

## Follow the ambient light (owner, D11)

The whole page follows the colour of the car's FRONT ambient light (the area around the dashboard), so the screen matches the
cabin: the background, the menu, the cards and the titles are turned from the theme's blue to the light's hue, their brightness
kept (`look.tintDeg`, `tint()`). The dark page itself is then about half as bright (`TINT_DEEP`) and its second lines nearly white:
a red page as bright as the blue one glares in the car and pink text drowns on it. What a car stands in is the light's own colour
(`floorLight()`), not the pale blue turned. `GARAGE_TINT=<degrees>` draws any preview tool in that colour; run `tools/contrast.js`
in 0, 120 and 280 after a change to the palette. **The icons on the home screen keep their own colours** (docs/ICONS.md).

The colour is the car's own, `ComfortFunctionIuK.statusAmbientLightInteriorColour` (`lib/ambient.js`): a hue from 0 to 4094 round
the colour wheel, 4095 for none. Most cars leave the hue empty and name only a place in their own colour menu. Which colour a
place is differs by car and may change with the drive mode, so it is learned once for that place and mode, in one app for all:
from a tap on a colour in Settings, from the front light itself, and while Lights colours the cabin from Lights. Only Lights reads
the light (`readFront()`), one request when something changed, never again in a car where it got no answer: the read holds the
gateway for seconds and hangs some body modules (upstream #197). No other app reads the light modules over LIN.

**Data never changes colour (owner, D14).** Red means the limit or bad, amber warm, green ok; a chart, ring, gauge or status text
keeps its own colours whatever the cabin light is.

Titles are deepened on the light page and lightened on the dark one until they read (4.5 : 1). On by default; without a light, or
with following off, the app's own Colour is used: see [Settings every app shares](#settings-every-app-shares).
