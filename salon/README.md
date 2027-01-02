# Salon

The look of Drive Store: rooms with one thing in the light, big letters, few words, by day and by night.

**It is free for every app**, also one that has nothing to do with the store: [MIT](LICENSE). The easiest way to use it is the
[template](https://github.com/Paget96/drive-store-template), which has it inside and an example app drawn with it.

Not part of that licence:

| What | Why |
|---|---|
| `mark` in `icons.json` and `fonts/icons.json` | the mark of Drive Store. An app of another name has its own |
| `objects/` `datalog`, `electric`, `exhaust`, `health`, `hud`, `lights`, `road`, `standby` | each stands for an app of Paget96 Garage, so it would say the wrong name on another app |
| the letters in `fonts/rh*.json` | Red Hat Display, free as well, under the [SIL Open Font License 1.1](fonts/OFL-RedHatDisplay.txt) |

The copy in the template is made by `tools/salon_out.py` and leaves the first two out.

`index.js` says how a page begins and ends, `page.js` what can be written on it, `stage.js` which rooms and things there are.
`units.js` draws the same page with a kit that only knows its own measure, as the one in the template, and `p.sides` says how far the
room goes on left and right of the page on a wider screen. Numbers larger than 140 pixels on the screen use `fonts/rhnum.json`: only
digits and the signs around them, in weight 900, so that they stay sharp.
