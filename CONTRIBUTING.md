# Contributing

**We work on these apps every day.** Every issue and pull request is picked up and resolved within a few hours,
24 hours at most. When many come in at once, they are taken in the order they were opened.

Issues and pull requests are welcome here, for the apps and for the kit alike. App ids start with
`p96_`. Text never uses an em dash or an en dash.

**Every pull request must:**

1. **Be tested before it is opened.** Run the tests (`node tests/<name>.test.js`) and the shots, and try the change
   on a car or in the emulator. Say in the pull request how it was tested and on which car (iDrive version, model).
2. **Keep the shared settings.** Every app, a new one too, has Theme, Follow ambient lighting, Colour and Units in Settings, All
   apps, from `lib/ui.js`, and adds only the settings its own pages need (`tests/ambient.test.js` fails without them).
   See [docs/DESIGN.md](docs/DESIGN.md#settings-every-app-shares).
3. **Follow the concept.** Everything looks like BMW's newest system, Operating System X, as the rest of Paget96
   Garage does (see [BMW Operating System X on your iDrive 7](docs/EVERY_APP.md#bmw-operating-system-x-on-your-idrive-7) and
   [How every app works](docs/EVERY_APP.md#how-every-app-works)): the same menu, tiles, colours, glow and motion, the shared parts of
   `lib/` reused, never a look of its own.
4. **Show what changed, as a picture, a GIF or a video.** Every change you can see comes with it, whichever shows the
   change best: a screenshot for a still screen (each changed screen, before and after, in the dark and the light
   theme), a GIF or a short video for anything that moves, animates or reacts to touch.

A pull request without these is not merged.
