// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * The HUD app's own screen: pure drawing from the state, so the head unit and the screenshots draw the same.
 *
 *   draw(cv, f, st, t, act)
 *     f:   the HUD frame now (hud-draw.js), the demo's or the car's
 *     st:  { page: 'main' | 'help' | 'settings', tab, topic, settings, status, statusColor, demo, report }
 *     act: { tab(i), help(), settings(), back(), topic(i), set(key, v), nudge(key, d), demoOff(), snapshot(), example() }
 *
 * HUD: the glass as the driver sees it (left), the layouts as picture tiles and what goes on the glass (right).
 * Position: the same glass with the picture's frame, and its size and place.
 */
function ui() { try { return require('./garage_ui'); } catch (e) { return require('../../lib/ui'); } }
const UI = ui();
const REC = (function () { try { return require('./kit/record'); } catch (e) { return require('../../kit/runtime/record'); } })();
const { Canvas } = (function () { try { return require('./kit/canvas'); } catch (e) { return require('../../kit/runtime/canvas'); } })();
const H = require('./hud-draw');
const PV = require('./preview');
const VS = require('./valuesets');
const I18n = (function () { try { return require('./kit/i18n'); } catch (e) { return require('../../kit/runtime/i18n'); } })();
const ART = require('./art');
const CLUSTER_LOOKS = require('./panel-draw').LOOKS;
const UNITS = (function () { try { return require('./garage_units'); } catch (e) { return require('../../lib/units'); } })();
const C = UI.C, T = UI.CONTENT_TOP, L = UI.MARGIN, R = UI.W - UI.MARGIN;
// the shared control face of the OS X pass (lib/ui.js: buttons, pickers, inset fields)
const ctlFace = UI.ctlFace;
const lit = { literal: true };
const TITLE = 'HUD';
const TABS = ['HUD', 'Position', 'Readings', 'Setup'];

// two rows: what the revs do and the next turn, then the driver's values (valuelooks.js) and the bare one
const LAYOUTS = [['target', 'Target', 'Next gear ahead'], ['wings', 'Wings', 'Revs close in'], ['tape', 'Tape', 'Revs slide by'], ['track', 'Track', 'Shift lights'], ['turn', 'Turn', 'Next turn'],
    ['arc', 'Arc', 'Values, a dial'], ['horizon', 'Horizon', 'Values, a sweep'], ['frame', 'Frame', 'Values, a line'], ['drive', 'Drive', 'Gear, values'], ['minimal', 'Minimal', 'Gear, speed']];
const ROW = 5;
const MODE_CHOICES = [['same', 'As set'], ['target', 'Target'], ['wings', 'Wings'], ['tape', 'Tape'], ['arc', 'Arc'], ['horizon', 'Horizon'], ['frame', 'Frame'], ['drive', 'Drive'], ['track', 'Track'], ['minimal', 'Minimal'], ['hidden', 'Hidden']];
/** The choices from a to b in steps, as [v, '+20 px']. */
function ARROW_STEPS(r, step) { const out = []; for (let v = r[0]; v <= r[1]; v += step) out.push([v, (v > 0 ? '+' : '') + v + ' px']); return out; }
// no rev settings (owner 2026-12-02 01:54): the redline, the scale and the shift point come from the engine found
const APP_ROWS = [
    // the one Units choice of every Garage app (lib/units.js, T52)
    UNITS.ROW,
    // Pressure and Torque beside Units, shared with the other Garage apps; the frame stays in bar and Nm (T245, T720)
    ...(UNITS.PRESS_ROW ? [UNITS.PRESS_ROW, UNITS.TORQUE_ROW] : []),
    { key: 'speedAs', label: 'Speed', hint: 'The dashboard reads a little above the true speed', type: 'choice', default: 'true', options: [['true', 'True speed'], ['dash', 'As the dashboard']] },
    // the limit from the car's own camera (carlimit.js): off until a drive has shown it is BMW's sign
    { key: 'carLimit', label: 'Speed limit sign', hint: 'The limit your car\'s camera reads, red when you drive over it. Not tried in a car yet, the road signs count', type: 'bool', default: false },
    // our picture around BMW's own HUD content (around.js), iDrive 7
    { key: 'aroundBmw', label: 'Around BMW\'s speed', hint: 'BMW\'s speed and sign stay free, ours above them. A call\'s time and the cruise speed show beside them', type: 'bool', default: false },
    { key: 'clusterLook', label: 'Instrument cluster', hint: 'Our own dials in four looks, or six values between BMW\'s. BMW\'s gear, lamps and messages stay', type: 'choice', default: 'off', options: [['off', 'BMW\'s own'], ['theme', 'Our dials'], ['steel', 'Steel dials'], ['classic', 'Classic dials'], ['modern', 'Modern dials'], ['tiles', 'Six values']] },
    { key: 'clusterWhen', label: 'Cluster picture in', hint: 'Comfort and Eco Pro give BMW\'s cluster back', type: 'choice', default: 'sport', options: [['sport', 'Sport only'], ['always', 'Every mode']] },
    // T456 (I404): the light of our dials; By drive mode is red in Sport, silver in Comfort, teal in Eco Pro
    { key: 'clusterColour', label: 'Dial colour', hint: 'The light of Our dials and Six values on the cluster; the other dials have their own. Warnings stay amber and red', type: 'choice', default: 'ice', options: [['ice', 'Ice blue'], ['mode', 'By drive mode'], ['amber', 'Amber'], ['green', 'Green'], ['white', 'White']] },
    // T784: Maps on cluster's map of the phone, drawn by it in the place our picture gives it (panel.js, phonemap.js)
    { key: 'clusterMap', label: 'Phone map on cluster', hint: 'The map of CarPlay or Android Auto between our dials, in place of the values there. Needs Instrument cluster on and Maps on cluster from the Store', type: 'bool', default: false },
    { key: 'clusterMapSize', label: 'Size of the map', hint: 'With Phone map on cluster on. Behind the dials: our dials whole, the map between and behind them. Whole cluster: the map everywhere, speed and revs as two scales at the edges. The phone sends the new size when it connects again', type: 'choice', default: 'middle', options: [['middle', 'Between the dials'], ['behind', 'Behind the dials'], ['edge', 'Whole cluster']] },
    // the equalizer (music.js): an animation while music plays, said so
    { key: 'clusterMusic', label: 'Equalizer on cluster', hint: 'With Steel, Classic or Modern dials: the song\'s name, its time and columns that move while music plays from Bluetooth, CarPlay, Android Auto or USB. An animation, the car does not give apps its sound', type: 'bool', default: false },
    { key: 'clusterLimit', label: 'Speed limit on cluster', hint: 'The limit sign in our speed dial, and its mark on the scale', type: 'bool', default: true },
    { key: 'clusterMode', label: 'Drive mode on cluster', hint: 'Sport, Comfort or Eco Pro named in our picture', type: 'bool', default: true },
    // T215: a small blue thermometer on BMW's own cluster while the oil is cold; the HUD comes first (F214)
    { key: 'clusterCold', label: 'Cold engine mark', hint: 'A blue thermometer and the oil temperature on BMW\'s cluster while the engine runs and the oil is under 90 °C. Shown while the HUD is off or on the glass', type: 'bool', default: false },
    // T437: the next turn on a card low in BMW's cluster, over the map; the HUD comes first (F214)
    { key: 'clusterTurn', label: 'Turn on cluster', hint: 'The next turn, its distance and the road on a card low in the middle of BMW\'s cluster while a route runs. Shown while the HUD is off or on the glass', type: 'bool', default: false },
    // T400: the diesel filter's regeneration on a card low in BMW's cluster, from what Exhaust reads; the HUD comes first
    { key: 'clusterRegen', label: 'Filter cleaning on cluster', hint: 'A diesel\'s particulate filter: while it cleans itself, when the car asks for it, and when the next one is near, on a card low in the middle of BMW\'s cluster. Needs Exhaust running. Shown while the HUD is off or on the glass', type: 'bool', default: false },
    // T458: the picture on the glass removes itself when this app hangs; not tried in a car, so off by default
    { key: 'hudFailSafe', label: 'Remove a frozen HUD', hint: 'If this app ever hangs, its last picture leaves the glass by itself after 3 seconds, so old numbers never stay there. Not tried in a car yet: if the HUD flickers or goes away with this on, switch it off and send a report', type: 'bool', default: false },
    // T280: temperatures with their last two minutes in the middle of BMW's cluster; the HUD comes first (F214)
    { key: 'clusterCentre', label: 'Cluster Centre', hint: 'Oil, coolant, gearbox oil and outside temperature with a line of their last two minutes, in the middle of BMW\'s cluster (set it to Map view). Shown while the HUD is off or on the glass', type: 'choice', default: 0, options: [[0, 'Off'], [2, 'Two values'], [4, 'Four values']] },
    // the M cars' yellow band on the revs once the engine is warm (I451): from the shift point, or this far before it
    { key: 'shiftBand', label: 'Yellow band', hint: 'Warm engine: the revs from here to the red zone in yellow', type: 'choice', default: 0, options: [['off', 'Off'], [0, 'At the shift point'], [500, '500 rpm before'], [1000, '1000 rpm before'], [1500, '1500 rpm before']] },
    // the sport layouts' two pictures (daynight.js)
    { key: 'hudNight', label: 'Day and night look', hint: 'Every layout and the cluster: calmer and darker at night, as your car switches iDrive', type: 'choice', default: 'auto', options: [['auto', 'As the car'], ['day', 'Always day'], ['night', 'Always night']] },
    // T433: the Track layout's lights as today's segments, or ten lamps in stages (blue building, green to shift, red at the limit)
    { key: 'shiftLights', label: 'Shift lights', hint: 'Track layout: segments, or ten lamps in stages: blue builds, green to shift, red at the limit', type: 'choice', default: 'segments', options: [['segments', 'Segments'], ['stages', 'Stages']] },
    // T199: the layout per drive mode, as set by default; a new mode counts after 6 s, one change in 20 s at most
    { key: 'modeComfort', label: 'HUD in Comfort', hint: 'The layout in this drive mode. A new mode counts after 6 s', type: 'choice', default: 'same', options: MODE_CHOICES },
    { key: 'modeEco', label: 'HUD in Eco Pro', hint: 'Eco Pro, and the hybrids\' and electric cars\' saving modes', type: 'choice', default: 'same', options: MODE_CHOICES },
    { key: 'modeSport', label: 'HUD in Sport', type: 'choice', default: 'same', options: MODE_CHOICES },
    { key: 'modeSportPlus', label: 'HUD in Sport plus', type: 'choice', default: 'same', options: MODE_CHOICES },
    // T786: an M car's M MODE SPORT and TRACK, where BMW draws its own revs on the HUD; shown once the car has said it has it
    { key: 'modeM', label: 'HUD in M MODE', hint: 'In SPORT and TRACK BMW draws its own revs on the HUD: ours over them, or hidden', type: 'choice', default: 'same', options: [['same', 'As set'], ['hidden', 'Hidden']] },
    // T199: each drive mode keeps its own size and position, set on the Position tab while in that mode
    { key: 'placePerMode', label: 'Place per drive mode', hint: 'Each drive mode keeps its own size and position: set them on Position while in that mode', type: 'bool', default: false },
    // T118: the time from a standstill to 100 km/h (60 mph), for 5 s over the picture, against the drive's best
    { key: 'launchTime', label: 'Launch time', hint: '0 to 100 km/h (0 to 60 mph) on the HUD for 5 s after a start from standing', type: 'bool', default: true },
    // T87: a large warning while the coolant or the engine oil is too hot (warn.js), over every layout
    { key: 'engineWarn', label: 'Engine warnings', hint: 'Large on the HUD while the coolant or the oil is too hot', type: 'bool', default: true },
    // T588: a full pull with clearly less torque than an earlier one this drive, same gear and revs (power.js)
    { key: 'powerMark', label: 'Less power mark', hint: 'On a full pull with clearly less torque than earlier this drive, same gear and revs', type: 'bool', default: true },
    // T196, T367: oil and water only while cold, warming or hot; the outside air at 3 °C and under
    { key: 'hudTemps', label: 'Temperatures', hint: 'Oil and water on the HUD: always, or only while cold, warming or hot', type: 'choice', default: 'always', options: [['always', 'Always'], ['matter', 'When they matter'], ['warm', 'Until warm']] },
    // T197: a small tyre picture only when one is off the car's own target pressure
    { key: 'hudTyre', label: 'Low tyre', hint: 'A small tyre picture when one is off its pressure', type: 'bool', default: true },
    // T799: a plug-in hybrid's or an electric car's charge, mode and electric power (hybrid.js); on recorded values so far
    { key: 'hybridHud', label: 'Hybrid values', hint: 'Plug-in hybrids and electric cars: the battery\'s charge and the driving mode on the HUD, and the electric power in place of the revs while the engine is off', type: 'bool', default: false },
    // the lanes and the turn right after the next one, on the HUD's turn card and on the cluster's
    { key: 'navLanes', label: 'Lanes and next turn', hint: 'Under the next turn: the lanes to take and the turn right after it, when your phone or BMW\'s navigation sends them. Waze and some phones send neither', type: 'bool', default: false },
    // T397: D before the gear (D3)
    { key: 'gearLetter', label: 'Drive letter', hint: 'D before the gear, as D3', type: 'bool', default: false },
    // T213, T440: the turn signal as arrows on the HUD; a change lights both for 15 s while the car stands
    { key: 'turnArrows', label: 'Turn arrows', hint: 'Arrows on the HUD while the indicator flashes. A change shows them 15 s while you stand', type: 'bool', default: true },
    // T797: shown once the car has sent its lane model (lanemodel.js); no car of ours has yet
    { key: 'oncomingArrow', label: 'Yellow towards oncoming', hint: 'The turn arrow in yellow when the lane on that side has oncoming traffic, as your car sees it. Not a warning system: always look yourself', type: 'bool', default: false },
    { key: 'arrowColor', label: 'Arrow colour', hint: 'The flashing arrow', type: 'choice', default: 'green', options: [['green', 'Green'], ['white', 'White'], ['yellow', 'Yellow'], ['orange', 'Orange'], ['blue', 'Light blue']] },
    { key: 'arrowOther', label: 'Other arrow', hint: 'The arrow that does not flash, and the flashing one between flashes', type: 'choice', default: 'gray', options: [['gray', 'Gray'], ['white', 'White'], ['off', 'Off']] },
    { key: 'arrowY', label: 'Arrows up or down', hint: 'From the middle of the picture', type: 'choice', default: 0, options: ARROW_STEPS([-80, 80], 20) },
    { key: 'arrowGap', label: 'Arrows wider', hint: 'Further apart, or closer together with a minus', type: 'choice', default: 0, options: ARROW_STEPS([-80, 20], 20) },
    { key: 'arrowSize', label: 'Arrow size', type: 'choice', default: 100, options: [70, 80, 90, 100, 110, 120, 130, 140, 150, 160].map((v) => [v, v + ' %']) },
    // the HUD from the steering wheel (hudkey.js): off until turned on, and no key is assumed
    { key: 'hudKey', group: 'Wheel key', label: 'By a held key', hint: 'Hold the key for about 2 s, parked or driving. A short press does nothing here', type: 'choice', default: 'off', options: [['off', 'Off'], ['onoff', 'HUD on / off'], ['layout', 'Next layout'], ['values', 'Next values']] },
    { key: 'hudKeyPick', group: 'Wheel key', label: 'The key', hint: 'Tap its name to try it, Choose to hold another one', button: true, type: 'choice', default: 'try', options: [['try', 'None yet'], ['pick', 'Choose']] },
    { key: 'openAction', group: 'Wheel key', label: 'When the app opens', hint: 'Put HUD on a favourite button: one press does this', type: 'choice', default: 'none', options: [['none', 'Nothing'], ['onoff', 'HUD on / off'], ['layout', 'Next layout'], ['values', 'Next values']] },
    { key: 'arrowBright', label: 'Arrow brightness', hint: 'Full green can dazzle at night', type: 'choice', default: 70, options: [30, 40, 50, 60, 70, 80, 90, 100].map((v) => [v, v + ' %']) },
    // T785: Auto Hold and the blind spot warning
    { key: 'blindMark', label: 'Blind spot', hint: 'A bar beside each turn arrow while a car is next to you, red when you indicate towards it', type: 'bool', default: true },
    { key: 'blindSize', label: 'Blind spot size', hint: 'Of the bar itself. Its place follows Arrows up or down and Arrows wider', type: 'choice', default: 100, options: [100, 125, 150, 200].map((v) => [v, v + ' %']) },
    { key: 'holdMark', label: 'Auto Hold', hint: 'AUTO H on the HUD while Auto Hold keeps the car standing', type: 'bool', default: true },
    // T783: signs and warnings the car already knows of
    { key: 'hazardMark', label: 'Road ahead', hint: 'One line on the HUD for a speed bump, a level crossing or a traffic warning ahead, when your car sends it', type: 'bool', default: true },
];
const DEFAULTS = { hudOn: 'off', hudLayout: 'drive', navTurn: true, hudSize: 100, hudX: 0, hudY: 0 };
UI.DISPLAY_SETTINGS.concat(APP_ROWS).forEach((r) => { DEFAULTS[r.key] = r.default; });

const INFO = {
    glass: { label: 'On the glass', title: 'What the HUD shows', draw: ART.glassArt,
        text: 'The HUD as you see it through the windscreen: everything is light and black is clear glass.\n\n' +
            'Calls, messages and the lists you open with the steering wheel come first: the app steps aside and comes back a moment after.\n\n' +
            'After a start it comes about half a minute after the car\'s display. How to use says more.' },
    layout: { label: 'Layout', title: 'Ten ways to use the glass', draw: ART.layoutArt,
        text: 'Target, Wings and Tape are the sport layouts: the gear, the revs up to your shift point and four values. At night every layout is darker and calmer.\n\nDrive: the gear, up to four values and the revs with your shift point.\n\n' +
            'Track: twelve shift lights, the gear, the lap time and the delta to your best.\n\n' +
            'Turn: the next turn with its distance and street, while a route runs. With no route your values stand in its place.\n\nArc, Horizon and Frame: four or six values you pick on the page Readings, each with the highest of this drive.\n\nMinimal: the gear and the speed.' },
    position: { label: 'Position', title: 'Where it sits on the glass', draw: ART.positionArt,
        text: 'Every HUD shows a slightly different part of its picture, and every driver sits a little differently. Move the picture and change its size until all of it is in view and it does not cover BMW\'s own speed and limit sign.' },
    values: { label: 'Readings', title: 'Your values', draw: ART.valuesArt,
        text: 'Four sets of four or six values, for the HUD and for the cluster: pick above whose set you change. On the HUD Arc, Horizon and Frame show them, the first one large; on the cluster Six values.\n\n' +
            'Tap a set to show it, tap a value to take it in or out. The HUD and the cluster share the sets, and each remembers its own.\n\n' +
            'A small arrow marks the highest of this drive. It is kept over a short stop and starts again with the next drive.\n\n' +
            'A value your car does not send is left out.' },
    setup: { label: 'Setup', title: 'The Garage apps\' switches in one place',
        text: 'Each Garage app can offer some of its on and off settings here. A switch changes that app\'s own setting, as its Settings would, within about two seconds.\n\n' +
            'An app shows here once it has been opened since the car started. Nothing is sent to the car and no button of the car is used.' },
};
const TOPICS = [
    { title: 'Put it on the glass', draw: ART.showArt, wide: true, note: 'New, seen on one car so far: start with Test.',
        text: 'On the HUD page, Show on the HUD: Off shows the picture in the app only. Test puts a frame on the glass, so you can set its place. On puts your picture there. Test ends by itself once the car drives or after 90 s, and the HUD goes to On.\n\nShow an example, under the picture on the HUD page, puts a sample turn card and values on the glass for 10 s, so you can set the place against a real looking picture. It is a sample, never your car\'s values: it ends at once when the car moves, and a second tap ends it.\n\nWhile Test is on, the page shows the frame the HUD gets and seven lines on how it went: a photo of them helps a report, and Save these lines keeps them as a file in the app\'s data folder (diag, the newest 10; no position, no VIN).\n\nEverything is light: black is clear glass, and the picture fades out towards the edge of the HUD\'s window.' },
    { title: 'Target, Wings, Tape', draw: ART.sportArt, note: 'New, not tried on a car yet.',
        text: 'Three sport layouts. Each shows the gear, the revs up to your shift point and four values: torque, pedal, side force and oil. A value your car does not send leaves its place to the next one. The pedal shows once the car\'s number has run steadily for a few seconds; on some cars it jumps, and then it is left out.\n\nTarget: the revs run to the number of the next gear. Wings: two blades close in on the gear. Tape: the scale slides under a fixed mark.\n\nAmber means shift soon, all amber shift now, red the limit.\n\nAt night the same picture is darker and calmer: warm greys, thinner lines, and the shift mark swells slowly. Day and night look, in Settings, follows your car or stays on one.' },
    { title: 'Arc, Horizon, Frame', draw: ART.valuesArt, note: 'New, not tried on a car yet.',
        text: 'Your own four or six values from the page Readings, the first one large, each with its highest of this drive. The gear and the speed are not on them.\n\nAt your shift point the whole dial, sweep or line turns amber, at the limit red. Hot oil, coolant or gearbox is amber, past the limit red.\n\nA held wheel key can step through your four sets: Next values.' },
    { title: 'Drive', draw: ART.driveArt,
        text: 'The gear big in the middle, up to four values beside it and the revs as a bar: a yellow mark at your shift point, the red zone always shown.\n\nWhile the oil is cold the red zone starts lower and climbs as it warms.\n\nThe gear is the car\'s own. A manual that does not send it gets it from the revs and the speed, in blue.' },
    { title: 'Track', draw: ART.trackArt, note: 'Only on a closed track, never on the road.',
        text: 'Twelve shift lights count you into the shift and all flash at it. Beside them the gear, the lap time and how far you are ahead of or behind your best.\n\nShift lights in Settings, Stages: ten lamps, faint blue at rest, brighter blue building over the last 2000 rpm, all green just before the shift point and all red, flashing, at the limit.' },
    { title: 'Turn', draw: ART.turnArt,
        text: 'While a route runs (BMW\'s navigation, Android Auto or CarPlay): the next turn, its distance and its street, with road numbers (A4, E19) as plates. A phone that sends no turns (Waze): the distance left, where it sends that, with the arrival time beside it once the car passes one on. The arrival time shows on the turn card when the phone\'s time and the car\'s clock agree.\n\nThe switch The next turn while a route runs, on the HUD page, turns it on and off.' },
    { title: 'Lanes and exits', draw: ART.lanesArt, note: 'Off until you turn it on. Not tried on a car yet.',
        text: 'Lanes and next turn, in Settings, adds a line under the next turn: the lanes with the ones to take lit, and the turn right after this one with the way between the two.\n\nIt shows only what your phone or BMW\'s navigation sends.\n\nA roundabout shows the number of its exit beside the distance (exit 2), with or without this setting.' },
    { title: 'Minimal', draw: ART.minimalArt, text: 'The gear and the speed, with the revs as a fine scale under them. For when less is more.' },
    { title: 'Plug-in hybrids', draw: ART.hybridArt, note: 'Off until you turn it on. Not tried on a car yet.',
        text: 'Hybrid values in Settings, for plug-in hybrids and electric cars: the battery\'s charge and the driving mode under the revs.\n\nWhile the engine is off the revs make place for the electric power: blue to the right as the motor drives, green to the left as it charges, and EV in place of the revs. With the Paget96 Garage app Electric running the power shows in kW too.\n\nA car without a plug-in battery shows nothing new.' },
    { title: 'From the steering wheel', draw: ART.keyArt, note: 'Off until you turn it on. Not tried on a car yet.',
        text: 'By a held key, in Settings: HUD on / off, Next layout, or Next values for your values on the HUD or the cluster. Choose shows which key the car saw; OK keeps it. Hold it for about 2 seconds, parked or driving, with the app closed too.\n\nPick the key while standing. One that another Garage app uses is refused.\n\nNo such key on your wheel: put HUD on one of the car\'s favourite buttons and set When the app opens.' },
    { title: 'Calls come first', draw: ART.glassArt,
        text: 'Calls, messages and the lists you open with the steering wheel (the media source, playlists, recent calls) come first: our picture steps aside and comes back a moment after. While a phone rings it stays off; once the call is answered it is back and stays for the whole call.\n\nWhile The next turn is on, our picture stays during a route; off, the car\'s or the phone\'s own turn card has the HUD.\n\niDrive 8 picks by itself what it shows. If it does not bring our picture back, the app offers it again after 8 seconds, then less and less often.' },
    { title: 'Where it sits', draw: ART.positionArt,
        text: 'Every HUD shows a slightly different part of its picture, and every driver sits a little differently.\n\nSet Show on the HUD to Test, open Position, and move the picture and change its size until all of it is in view and BMW\'s own speed and limit sign stay free. Back to the middle starts again.\n\nAround BMW\'s speed, in Settings (iDrive 7, not tried on a car yet), keeps ours above BMW\'s row, with a call\'s time and the cruise speed beside it.\n\niDrive 8 gives apps only one part of the HUD, over its own speed, not the whole width. The picture fills that part.' },
    { title: 'After the car starts', draw: ART.startArt,
        text: 'The picture comes about half a minute after the car\'s display is up. It goes as soon as the car switches off, and none comes while the car is starting or switching off.\n\nIf that display drops out twice just after something was put on the HUD, Cluster renderer turns the HUD off to protect the car, until it is updated in the Store. The line under the picture then says so.' },
    { title: 'Instrument cluster', draw: ART.clusterArt, note: 'Off until you turn it on. Not tried on a car yet.',
        text: 'Instrument cluster in Settings puts our own picture on the cluster: our dials in four looks, or four or six values you pick on the page Readings, between BMW\'s dials with the tyre pressures under them (Six values).\n\nOur dials has a sweep of light. Steel dials, Classic dials and Modern dials have needles, each with a day and a night face, and oil and coolant between them.\n\n' +
            'Cluster picture in says when: in Sport only, or in every mode. Dial colour picks the light of Our dials and Six values: ice blue, amber, green, white, or by drive mode (red in Sport, silver in Comfort, teal in Eco Pro); warnings stay amber and red.\n\n' +
            'While the oil is cold, the revs above the safe limit glow amber and the limit moves up as the oil warms, as on the HUD.' },
    { title: 'BMW\'s part of the cluster', draw: ART.clusterKeepArt, note: 'Not tried on a car yet.',
        text: 'BMW\'s warning lamps, its gear and its Check Control messages always stay in sight: they are left free, and a renderer that cannot leave them free gets no picture from us. Nothing is drawn small.\n\n' +
            'The picture comes two minutes after the car\'s display is up, to protect the cluster. It needs Cluster renderer from the Store. With its usual settings the cluster and the HUD share one place, so the HUD picture may wait while ours is on the cluster.' },
    { title: 'Phone map on cluster', draw: ART.clusterMapArt, note: 'Off until you turn it on. Not tried on a car yet.',
        text: 'Phone map on cluster puts the map of CarPlay or Android Auto between our dials, with up to three values under it: a low tyre and whatever is past its limit come first. Maps on cluster from the Store draws the map; without one the middle stays as it is.\n\n' +
            'Size of the map picks where: between the dials, behind them, or across the whole cluster, with speed and revs as two scales at the edges and the speed in a small window. Our dials and Six values take the face of Modern dials there. The big sizes need a newer Cluster renderer and Maps on cluster, and the phone connected once more after this app was installed. Android Auto sends them over 5 GHz Wi-Fi only. Until the map is there, and when it goes, our usual dials stay up.' },
    { title: 'Equalizer on cluster', draw: ART.clusterMusicArt, note: 'Off until you turn it on. Not tried on a car yet.',
        text: 'Equalizer on cluster shows the song between Steel, Classic and Modern dials: its name, the artist, how far it is and columns of light. With the map behind the dials or across the cluster it stands small above it.\n\nThe columns are an animation: they move while the car says that music plays and rest when it stops. The car does not let apps hear the sound. It works with Bluetooth, CarPlay, Android Auto and USB; the radio sends no song.' },
    UI.DEMO_TOPIC,
];
const HELP_TOPICS = TOPICS.concat([UI.REPORT_TOPIC, UI.DATA_TOPIC]);

/** A layout's picture on a dark tile: the HUD picture as it is, black being the glass. */
const TILE_ID = { drive: 0x6b0d0011, track: 0x6b0d0012, turn: 0x6b0d0013, minimal: 0x6b0d0014, target: 0x6b0d0016, wings: 0x6b0d0017, tape: 0x6b0d0018, arc: 0x6b0d0019, horizon: 0x6b0d001a, frame: 0x6b0d001b };
const tileKey = {};
/** A layout's picture for the frame f, made again only when the frame changed; returns the picture's id. */
function tileImg(id, f) {
    const key = JSON.stringify(f);
    if (tileKey[id] !== key) {
        const c = new Canvas(H.IW, H.IH);
        H.draw(c, Object.assign({}, f, { layout: id }));
        REC.setImage(TILE_ID[id], H.IW, H.IH, c.d);
        tileKey[id] = key;
    }
    return TILE_ID[id];
}
function layoutTile(cv, x, y, w, h, id, name, sub, on, f, onPress) {
    tileImg(id, f);
    // the tile a control face (it is a choice), the picture on its own dark glass (black is the glass)
    // in the OS X look the same glass tile as every other tile of the app (UI.osxFace), else a control face
    if (!(UI.osxFace && UI.osxFace(cv, x, y, w, h, on))) ctlFace(cv, x, y, w, h, 'ctl');
    const ih = Math.round((w - 16) * H.IH / H.IW);
    cv.roundRect(x + 8, y + 8, w - 16, ih, 6, [3, 10, 24, 235]);
    if (cv.image) cv.image(TILE_ID[id], x + 8, y + 8, w - 16, ih);
    if (on) cv.strokeRoundRect(x, y, w, h, 8, 2, C.accent);
    // the name in the regular letters of every tile title, a size over its line, so the two read as name and note
    UI.fitText(cv, name, x + 14, y + ih + 34, 20, on ? C.accent : C.text, { font: 'label', literal: true }, w - 28);
    if (sub) UI.fitText(cv, sub, x + 14, y + ih + 58, 14, C.sub || C.dim, lit, w - 28);
    if (cv.target) cv.target(x, y, w, h, onPress, 'hudlay|' + id, 10);
}

/** Where the picture sits in the preview (0..1), from the size and position settings. */
function placeOf(s) {
    return { cx: 0.5 + (Number(s.hudX) || 0) / 600, cy: 0.62 + (Number(s.hudY) || 0) / 500, s: 0.62 * (Number(s.hudSize) || 100) / 100 };
}

/** The line under the glass: what the HUD says now (glass.js says(): cluster-render's target state), as [text, colour]. */
function glassLine(glass, s) {
    const g = String(glass || 'off');
    // F214: something other than BMW's own content holds the HUD (another app's picture, or its panel on the shared
    // scene): named as the renderer names it, so the driver knows which one to turn off
    const holder = (/ behind (\S+)/.exec(g) || [])[1];
    const other = holder && holder !== 'stock' && holder !== 'p96_hud' && !/^shown/.test(g);
    return s.hudOn === 'off' ? ['Off: shown here only', C.dim]
        : g === 'blocked' ? ['The renderer turned the HUD off. Update Cluster renderer in the Store', C.red]
        : g === 'wait' ? ['Waiting for the car\'s display to be ready', C.amber]
        : g === 'held: switching off' ? ['Off while the car switches off', C.dim]
        : g === 'held: starting' ? ['Waiting for the car to be ready to drive', C.amber]
        : g === 'held: call' ? ['Giving way to a ringing call', C.amber]
        : g === 'held: mode' ? ['Hidden in this drive mode (Settings, HUD in each mode)', C.dim]
        : g === 'held: mmode' ? ['Hidden in M MODE: BMW\'s own revs are on the HUD', C.dim]
        : g === 'held: kill file' ? ['Off: the file DISABLE is in the app\'s folder', C.amber]
        : g === 'held: errors' ? ['Stopped after repeated errors: turn Show on the HUD off and on', C.red]
        // F381: the cluster's display service gone; only a sleeping car brings it back (F369: no HUD place for apps)
        : g === 'dcsm' ? ['The cluster\'s display service stopped. It comes back after the car is off and locked a few minutes', C.amber]
        : g === 'noslot' ? ['This car\'s cluster gives apps no place on the HUD (seen on a Z4 and on F-series cars)', C.amber]
        // F409: the renderer never answered; on 2019 head unit software it cannot run (vsomeip 2, it needs 3)
        : g === 'silent' ? ['Cluster renderer does not answer. If it is installed, this car\'s software is likely too old for it (2019 software lacks a library it needs): a car software update brings it', C.amber]
        : /^refused: /.test(g) ? ['Cluster renderer will not draw: ' + g.slice(9), C.red]
        // T424: the Test pattern is called shown only once the renderer confirms this test's own frame
        : g === 'test: sent' ? ['Test pattern sent, waiting for the HUD to confirm it', C.amber]
        : g === 'test: no answer' ? ['Test pattern not shown: Cluster renderer has not answered in 10 s (Store: Cluster renderer)', C.red]
        : /^test: not shown: /.test(g) ? ['Test pattern not shown in 10 s. The HUD says: ' + g.slice(17), C.red]
        : /^shown/.test(g) ? [s.hudOn === 'test' ? 'Test pattern on the HUD' : 'On the HUD now', C.green]
        : other ? ['The HUD is held by ' + holder + ': ours comes back when it lets go', C.amber]
        : /yield|^parked/.test(g) ? ['Giving way to the car\'s own HUD content', C.amber]
        : g === 'off' ? ['Waiting for cluster-render (Store: Cluster renderer)', C.amber]
        : ['HUD: ' + g, C.amber];
}

/*
 * The Test pattern on the app's screen (T424, I370): the very picture the HUD gets (glass.js testPattern, the whole HUD
 * scene with the frame where the picture sits), drawn once per place, and beside it the seven lines of glass.diag(), one
 * photo for a report. No position, no VIN.
 */
const TEST_ID = 0x6b0d0015;
let testKey = '';
/** The Test pattern's picture for this place, made again only when the place changed; returns { id, w, h } (the HUD scene's size). */
function testImg(st) {
    const G = require('./glass'), sc = st.scene || G.SCENE, s = st.settings;
    const r = G.rectOf({ size: s.hudSize, x: s.hudX, y: s.hudY }, sc), key = [sc.w, sc.h, r.x, r.y, r.w, r.h].join(',');
    if (key !== testKey) { REC.setImage(TEST_ID, sc.w, sc.h, G.testPattern(r, sc).d); testKey = key; }
    return { id: TEST_ID, w: sc.w, h: sc.h };
}
function testSample(cv, x, y, w, h, st) {
    const sc = testImg(st);
    // the picture on top, the seven lines under it at the card's full width (a longer language stays on one line each)
    const lines = st.diag || [], step = 19, ph = Math.max(60, Math.min(Math.round(w * sc.h / sc.w), h - 7 * step - 10)), pw = Math.round(ph * sc.w / sc.h);
    cv.roundRect(x, y, pw, ph, 6, [0, 0, 0, 255]);
    if (cv.image) cv.image(TEST_ID, x, y, pw, ph);
    lines.forEach((ln, i) => UI.fitText(cv, ln, x, y + ph + 22 + i * step, 13, i === 4 && /confirmed/.test(ln) ? C.green : C.text, lit, w));
}

/** A card's action: a button with its right edge at right; a label longer than room goes left of it no further. Returns its width. */
function footButton(cv, right, y, label, fn, key, room) {
    const bw = Math.min(room, Math.ceil(cv.textWidth(label, 17, { font: 'label' })) + 48);
    UI.button(cv, right - bw, y, label, fn || null, { key: key });
    return bw;
}
/** What the cluster (while something of ours is set for it) and the glass say now, the glass last: [[text, colour]]. */
function saysOf(st) {
    const s = st.settings, says = [];
    const on = glassLine(st.glass, s);
    // what the cluster says now (panel.js), while Instrument cluster is on
    if (CLUSTER_LOOKS.indexOf(s.clusterLook) >= 0) {
        const p = String(st.panel || 'off');
        const cl = p === 'nocut' ? ['Cluster: this renderer cannot keep BMW\'s gear and messages free, so nothing is shown. Update Cluster renderer', C.amber]
            : p === 'blocked' ? ['Cluster: the renderer turned pictures off. Update Cluster renderer in the Store', C.red]
            : p === 'flashing' ? ['Cluster: the car kept taking our picture away, so it rests for 5 minutes, then until the drive mode changes', C.amber]
            : p === 'full' ? ['Cluster: BMW\'s cluster had no room for our picture, so it rests until the drive mode changes', C.amber]
            : p === 'restarted' ? ['Cluster: the display restarted while our picture was on, so it stays off. Parked, pick BMW\'s own, then your dials again', C.red]
            : p === 'wait' ? ['Cluster: waiting for the car\'s display (two minutes after it is up)', C.amber]
            : /^shown/.test(p) ? (s.clusterMap === true && st.phoneMap === 'on' ? ['Cluster: our picture is on, with the phone\'s map', C.green]
                : s.clusterMap === true && st.phoneMap === 'old' ? ['Cluster: our picture is on. For the phone\'s map update Cluster renderer in the Store', C.amber]
                : s.clusterMap === true && st.phoneMap === 'small' ? ['Cluster: the phone\'s map is between the dials. For the big sizes update Cluster renderer in the Store', C.amber]
                : s.clusterMap === true && st.phoneMap === 'none' ? ['Cluster: our picture is on. No phone\'s map: check Maps on cluster and the phone\'s route app', C.green]
                : s.clusterMap === true && st.phoneMap === 'wait' ? ['Cluster: our picture is on, the phone\'s map is coming. Not after a minute? Restart the head unit, then connect the phone again', C.green]
                : ['Cluster: our picture is on', C.green])
            : p === 'off' ? ['Cluster: ' + (s.clusterWhen === 'always' ? 'waiting for the car' : 'shown in Sport'), C.dim]
            : ['Cluster: ' + p, C.amber];
        says.push(cl);
    } else if (s.clusterRegen === true && (st.regenMark === 'shown' || (s.clusterTurn !== true && s.clusterCold !== true && !(Number(s.clusterCentre) > 0)))) {
        // the filter cleaning card on BMW's cluster (regenmark.js, T400)
        const m = String(st.regenMark || 'off');
        const cl = m === 'held: HUD' ? ['Filter cleaning on cluster: off for this drive, the HUD comes first', C.dim]
            : m === 'blocked' ? ['Filter cleaning on cluster: the renderer turned pictures off. Update Cluster renderer in the Store', C.red]
            : m === 'wait' ? ['Filter cleaning on cluster: waiting for the car\'s display (two minutes after it is up)', C.amber]
            : m === 'shown' ? ['Filter cleaning on cluster: on the cluster', C.green]
            : ['Filter cleaning on cluster: shown while Exhaust sees a cleaning run, asked or near', C.dim];
        says.push(cl);
    } else if (s.clusterTurn === true && (s.clusterCold !== true || st.turnMark === 'shown')) {
        // the turn card on BMW's cluster (turnmark.js, T437); the cold mark's line while no turn is up
        const m = String(st.turnMark || 'off');
        const cl = m === 'held: HUD' ? ['Turn on cluster: off for this drive, the HUD comes first', C.dim]
            : m === 'blocked' ? ['Turn on cluster: the renderer turned pictures off. Update Cluster renderer in the Store', C.red]
            : m === 'wait' ? ['Turn on cluster: waiting for the car\'s display (two minutes after it is up)', C.amber]
            : m === 'shown' ? ['Turn on cluster: the next turn is on the cluster', C.green]
            : st.turnTheirs ? ['Turn on cluster: Maps on cluster shows the turn on its map', C.dim]
            : ['Turn on cluster: shown while a route runs', C.dim];
        says.push(cl);
    } else if (Number(s.clusterCentre) > 0 && s.clusterCold !== true) {
        // Cluster Centre on BMW's cluster (centre.js, T280)
        const m = String(st.centre || 'off');
        const cl = m === 'held: HUD' ? ['Cluster Centre: off for this drive, the HUD comes first', C.dim]
            : m === 'blocked' ? ['Cluster Centre: the renderer turned pictures off. Update Cluster renderer in the Store', C.red]
            : m === 'wait' ? ['Cluster Centre: waiting for the car\'s display (two minutes after it is up)', C.amber]
            : m === 'shown' ? ['Cluster Centre: on the cluster. Set the cluster\'s middle to Map view to see it whole', C.green]
            : ['Cluster Centre: shown once the car sends a temperature', C.dim];
        says.push(cl);
    } else if (s.clusterCold === true) {
        // the cold engine mark on BMW's cluster (coldmark.js, T215)
        const m = String(st.coldMark || 'off');
        const cl = m === 'held: HUD' ? ['Cold mark: off for this drive, the HUD comes first', C.dim]
            : m === 'blocked' ? ['Cold mark: the renderer turned pictures off. Update Cluster renderer in the Store', C.red]
            : m === 'wait' ? ['Cold mark: waiting for the car\'s display (two minutes after it is up)', C.amber]
            : m === 'shown' ? ['Cold mark: on the cluster while the oil warms up', C.green]
            : ['Cold mark: shown while the engine runs and the oil is under 90 °C', C.dim];
        says.push(cl);
    }
    says.push(on);
    return says;
}
function pageHud(cv, f, st, act) {
    const s = st.settings, lw = UI.pw(760), hh = UI.hh();
    UI.card(cv, L, T, lw, hh, 'On the glass', { info: INFO.glass });
    // the card's one action is a button in its bottom right corner, as on every page (a line of blue words before
    // 2026-12-23); what the glass and the cluster say now stands left of it, from the card's foot up
    let bw;
    if (s.hudOn === 'test') {
        testSample(cv, L + 20, T + 56, lw - 40, hh - 150, st);
        // the seven lines kept as a file (T387, I342); after a press, where they went
        bw = footButton(cv, L + lw - 20, T + hh - 66, st.snapSaid || 'Save these lines', act.snapshot, 'hudsnap', lw - 40);
    }
    else {
        PV.draw(cv, L + 20, T + 56, lw - 40, hh - 140, Object.assign({}, f, { layout: s.hudLayout }), placeOf(s));
        // Show an example (T177, I118): a sample turn card and values on the glass for 10 s, to set its place by
        bw = footButton(cv, L + lw - 20, T + hh - 66, st.exampleLeft ? 'Example on the HUD: ' + st.exampleLeft + ' s, tap to end' : 'Show an example', act.example, 'hudexample', lw - 40);
    }
    const says = saysOf(st), fw = lw - 40 - bw - 20;
    // from the foot up, each on as many lines as it needs: a long one never runs out of the card or under the button
    let fy = T + hh - 20;
    says.reverse().forEach((q) => {
        const FL = UI.fitLines(cv, q[0], 14, lit, fw);
        fy -= (FL.lines.length - 1) * FL.pitch;
        UI.fitText(cv, q[0], L + 20, fy, 14, q[1], lit, fw);
        fy -= FL.pitch + 2;
    });
    const x = L + lw + 14, w = R - x;
    UI.card(cv, x, T, w, hh, 'Layout', { info: INFO.layout });
    // the tiles a line taller when a sub needs two lines (a longer language), so it stays inside them
    // all tiles the same size
    const rowsOf = [LAYOUTS.slice(0, ROW), LAYOUTS.slice(ROW)], n = Math.max(rowsOf[0].length, rowsOf[1].length), tw = (w - 40 - 12 * (n - 1)) / n, two = LAYOUTS.some((l) => UI.wrap(cv, l[2], 14, tw - 28).length > 1);
    const ih = Math.round((tw - 16) * H.IH / H.IW), full = ih + 74 + (two ? 19 : 0);
    // a lower screen (iDrive 8) or a long note under the switches: the names alone, so the switches stay in the card
    const tight = 52 + 2 * full + 12 + 36 + 56 + (st.navMute ? 106 : 26) > hh, th = tight ? ih + 46 : full;
    // the tiles show one still example (st.tileFrame) where the app gives one: drawn once, not every frame (D36)
    rowsOf.forEach((row, k) => row.forEach((l, i) => layoutTile(cv, x + 20 + i * (tw + 12), T + 52 + k * (th + 12), tw, th, l[0], l[1], tight ? '' : l[2], s.hudLayout === l[0], st.tileFrame || f, () => act.set('hudLayout', l[0]))));
    let ry = T + 52 + 2 * th + 12 + 36;
    cv.text('Show on the HUD', x + 20, ry + 6, 16, C.dim, lit);
    UI.segmented(cv, x + w - 20, ry, [['off', 'Off'], ['on', 'On'], ['test', 'Test']], s.hudOn, (v) => act.set('hudOn', v), 'hudon');
    ry += 56;
    cv.text('The next turn while a route runs', x + 20, ry + 6, 16, C.dim, lit);
    UI.toggle(cv, x + w - 20, ry, s.navTurn !== false, (v) => act.set('navTurn', v), 'hudnav');
    // I392: the two car settings that leave the turn empty; no app named, as Waze's beta now gives CarPlay its turns
    if (st.navMute) UI.wrap(cv, 'No arrow: the phone guides but the car gets no turns. In iDrive, keep BMW\'s turn instructions on and the cluster\'s centre area on something other than Off or Assisted Driving View.', 14, w - 40).forEach((ln, i) => cv.text(ln, x + 20, ry + 44 + i * 19, 14, C.amber, lit));
}

function pagePosition(cv, f, st, act) {
    const s = st.settings, lw = UI.pw(760), hh = UI.hh();
    UI.card(cv, L, T, lw, hh, 'On the glass', { info: INFO.position });
    const bx = L + 20, by = T + 56, bw = lw - 40, bh = hh - 106, p = placeOf(s);
    PV.draw(cv, bx, by, bw, bh, Object.assign({}, f, { layout: s.hudLayout }), p);
    // the picture's frame, so its edge shows while it is moved
    const fw = bw * p.s, fh = fw * H.IH / H.IW;
    cv.strokeRoundRect(bx + bw * p.cx - fw / 2, by + bh * p.cy - fh / 2, fw, fh, 8, 1.5, UI.withAlpha(C.accent, 0.7));
    const x = L + lw + 14, w = R - x;
    UI.card(cv, x, T, w, hh, 'Position', { info: INFO.position });
    // OS X sliders (UI rework 2026-12-11): the explanation under the title, a slider per value, the reset as a text action
    const small = st.scene && st.scene.w < 480, ix = x + 24, iw = w - 48;
    UI.explain(cv, ix, T + 66, iw, st.placeMode ? 'The place in ' + st.placeMode + ': each drive mode keeps its own.' : small ? 'iDrive 8 gives apps one part of the HUD, over its speed: the picture moves inside it.' : 'Set Show on the HUD to Test to see the frame on the glass while you move it.');
    const LIM = { hudSize: [60, 140], hudX: [-200, 200], hudY: [-160, 160] };
    const rows = [['hudSize', 'Size', '%', 10], ['hudX', 'Left and right', 'px', 10], ['hudY', 'Up and down', 'px', 10]];
    rows.forEach((r, i) => {
        const v = Number(s[r[0]]) || 0, l = LIM[r[0]];
        UI.sliderRow(cv, ix, T + 112 + i * Math.min(60, Math.floor((hh - 112 - 76) / 3)), iw, { name: r[1], text: (r[0] !== 'hudSize' && v > 0 ? '+' : '') + v + ' ' + r[2], part: (v - l[0]) / (l[1] - l[0]),
            from: r[0] === 'hudSize' ? 0 : 0.5, key: 'hud' + r[0], onMinus: () => act.nudge(r[0], -r[3]), onPlus: () => act.nudge(r[0], r[3]) });
    });
    footButton(cv, x + w - 20, T + hh - 66, 'Back to the middle', act.recentre, 'hudcentre', iw);
}

/**
 * Readings: the sets of 4 or 6 values the cluster's Six values shows (valuesets.js). Left the sets, a tap shows one; right its
 * values, a tap takes one in or out. st.sets, st.setAt, st.setWhere ('hud' | 'cluster'), st.draft: the values picked while they are not yet 4 or 6.
 */
function pageValues(cv, f, st, act) {
    const s = st.settings, lw = UI.pw(640), hh = UI.hh(), sets = st.sets || VS.FIRST, at = st.setAt || 0, name = (id) => (VS.byId(id) || {}).label || '';
    const hud = st.setWhere === 'hud', used = hud ? hudOwn((k) => s[k]) : s.clusterLook === 'tiles';
    UI.card(cv, L, T, lw, hh, 'Sets', { info: INFO.values });
    // whose set this page shows and changes
    cv.text('Show the set for', L + 20, T + 72, 16, C.dim, lit);
    UI.segmented(cv, L + lw - 20, T + 66, [['hud', 'HUD'], ['cluster', 'Cluster']], hud ? 'hud' : 'cluster', act.pickWhere, 'hudsetwhere');
    const ih = Math.min(66, Math.floor((hh - 96 - 76) / sets.length) - 8);
    sets.forEach((q, i) => {
        const x = L + 20, y = T + 96 + i * (ih + 8), w = lw - 40, on = i === at, two = ih >= 46;
        if (!(UI.osxFace && UI.osxFace(cv, x, y, w, ih, on))) ctlFace(cv, x, y, w, ih, 'ctl');
        if (on) cv.strokeRoundRect(x, y, w, ih, 8, 2, C.accent);
        const nw = two ? w - 32 : 110;
        UI.fitText(cv, q.name, x + 16, two ? y + ih / 2 - 4 : y + ih / 2 + 7, 19, on ? C.accent : C.text, { font: 'label', literal: true }, nw);
        UI.fitText(cv, q.ids.map((id) => I18n.lit(name(id))).join(', '), two ? x + 16 : x + 136, y + ih / 2 + (two ? 19 : 5), 14, C.sub || C.dim, lit, two ? nw : w - 152);
        if (cv.target) cv.target(x, y, w, ih, () => act.pickSet(i), 'hudset|' + i, 10);
    });
    const bw = used ? 0 : footButton(cv, L + lw - 20, T + hh - 66, hud ? 'Show on the HUD' : 'Show on the cluster', () => (hud ? act.set('hudLayout', 'arc') : act.set('clusterLook', 'tiles')), 'hudsetshow', lw - 40);
    UI.wrap(cv, !used ? (hud ? 'Shown on the HUD by Arc, Horizon and Frame.' : 'Shown on the cluster with Six values.') : hud ? 'On the HUD with your layout. A wheel key can step through the sets: By a held key, in Settings.' : 'On the cluster now. A wheel key can step through the sets: By a held key, in Settings.', 14, lw - 60 - bw).slice(0, 2)
        .forEach((ln, i) => cv.text(ln, L + 20, T + hh - 46 + i * 19, 14, C.dim, lit));
    const x = L + lw + 14, w = R - x, ids = st.draft || sets[at].ids, cols = 3, n = Math.ceil(VS.VALUES.length / cols), cw = (w - 40 - 12 * (cols - 1)) / cols, ch = Math.min(60, Math.floor((hh - 150) / n) - 10);
    UI.card(cv, x, T, w, hh, sets[at].name, {});
    VS.VALUES.forEach((v, i) => {
        const cx = x + 20 + (i % cols) * (cw + 12), cy = T + 56 + Math.floor(i / cols) * (ch + 10), k = ids.indexOf(v.id), on = k >= 0, full = !on && ids.length >= 6;
        if (!(UI.osxFace && UI.osxFace(cv, cx, cy, cw, ch, on))) ctlFace(cv, cx, cy, cw, ch, 'ctl');
        if (on) cv.strokeRoundRect(cx, cy, cw, ch, 8, 2, C.accent);
        UI.fitText(cv, v.label, cx + 16, cy + ch / 2 + 6, 17, on ? C.text : full ? C.dim : C.sub || C.dim, { font: 'label', literal: true }, cw - 56);
        // its place in the picture
        if (on) cv.text(String(k + 1), cx + cw - 16, cy + ch / 2 + 6, 17, C.accent, { font: 'label', literal: true, align: 'right' });
        if (cv.target && !full) cv.target(cx, cy, cw, ch, () => act.flipValue(v.id), 'hudval|' + v.id, 10);
    });
    const bw2 = footButton(cv, x + w - 20, T + hh - 66, 'As at the start', act.firstSet, 'hudsetfirst', w - 40);
    const say = !st.draft ? 'Four or six values, in the order you tap them.' : ids.length > 4 ? 'Five picked: one more, or one less.' : 'Pick at least four. The last full set stays on show.';
    UI.wrap(cv, say, 14, w - 60 - bw2).slice(0, 2).forEach((ln, i) => cv.text(ln, x + 20, T + hh - 46 + i * 19, 14, st.draft ? C.amber : C.dim, lit));
}

function head(cv, st, act) {
    UI.background(cv);
    UI.tabs(cv, TABS, st.tab, { onSelect: act.tab });
    UI.title(cv, TITLE, null, null, { clock: false });
    UI.header(cv, { status: st.status, statusColor: st.statusColor, demo: !!st.demo, onDemo: act.demoOff, onHelp: act.help, onSettings: act.settings });
}

/**
 * The frame in the shared Units choice (lib/units.js, T52): the speed and the readouts in °C, bar and km/h converted
 * for the screen and the glass; the frame itself stays metric. u: of() or the setting's value. The turn's distance is
 * the car's own text in the car's own unit and stays as it is.
 */
function shown(f, u) {
    if (!f) return f;
    const U = u && u.temp ? u : UNITS.of(u);
    // the driver's own values (valuesets.js) from the car's numbers, in the driver's units whatever they are
    if (f.vals && f.set) f = Object.assign({}, f, { tiles: VS.tilesOf(f.set, f.vals, f.peaks, U) });
    if (U.value === 'metric' && U.pressU === 'bar' && U.torqueU === 'Nm') return f;
    const num = (x) => (x === null || x === undefined || x === '' ? null : Number(x));
    const conv = (r) => {
        const v = num(r.value);
        if (v === null || !isFinite(v)) return r;
        if (r.unit === '°C') return Object.assign({}, r, { value: String(Math.round(U.temp(v))), unit: U.tempU });
        if (r.unit === 'bar') return Object.assign({}, r, { value: U.press(v).toFixed(U.pressD), unit: U.pressU });
        if (r.unit === 'Nm') return Object.assign({}, r, { value: U.torqueText(v), unit: U.torqueU });
        if (r.unit === 'km/h') return Object.assign({}, r, { value: String(Math.round(U.speed(v))), unit: U.speedU });
        return r;
    };
    const out = Object.assign({}, f, { readouts: (f.readouts || []).map(conv) });
    if (f.sport) out.sport = f.sport.map(conv);
    // the sign in the driver's unit, to the nearest 5 (a limit of 50 km/h reads 30 mph); 255 is no limit and stays
    if (f.limit && f.limit.limit !== 255) out.limit = Object.assign({}, f.limit, { limit: Math.round(U.speed(f.limit.limit) / 5) * 5 });
    if (f.warn && f.warn.unit === '°C' && typeof f.warn.value === 'number') out.warn = Object.assign({}, f.warn, { value: U.temp(f.warn.value), unit: U.tempU });
    if (typeof f.speed === 'number' && isFinite(f.speed) && !f.speedUnit) { out.speed = U.speed(f.speed); out.speedUnit = U.speedU; }
    return out;
}

/**
 * Setup (T477, I417): the on and off switches the other Garage apps offer (lib/ui.js T627: each app publishes the ones
 * marked "menu" in its app.json). A tap asks that app to change its own setting; the app takes it within 2 s and its
 * new value shows here. Settings only: nothing is sent to the car. st.switches: [{ app, label, items: [{ key, label,
 * value }] }]; st.asked: { 'app/key': value } while an ask is under way.
 */
function switchRows(list) {
    const rows = [];
    (list || []).forEach((a) => {
        const items = (a.items || []).filter((it) => it && typeof it.key === 'string');
        if (!items.length) return;
        rows.push({ head: String(a.label || a.app) });
        // a value the app did not publish is not known: shown as --, never as off (F268, T725)
        items.forEach((it) => rows.push({ app: a.app, key: it.key, label: String(it.label || it.key), value: typeof it.value === 'boolean' ? it.value : null }));
    });
    return rows;
}
function pageSetup(cv, f, st, act) {
    const hh = UI.hh(), w = R - L;
    UI.card(cv, L, T, w, hh, 'Switches of the Garage apps', { info: INFO.setup });
    const rows = switchRows(st.switches), ix = L + 24, iw = w - 48;
    if (!rows.length) {
        UI.explain(cv, ix, T + 66, iw, 'No Garage app offers a switch here yet. An app that does shows its on and off settings here once it has been opened since the car started.');
        return;
    }
    UI.explain(cv, ix, T + 66, iw, 'A switch changes that app\'s own setting, as its Settings would. Nothing is sent to the car.');
    // two columns, each row 46 high; what does not fit says how many more
    const top = T + 112, step = 46, per = Math.max(1, Math.floor((hh - (top - T) - 20) / step)), cw = (iw - 40) / 2;
    const fit = rows.slice(0, per * 2), more = rows.filter((r) => !r.head).length - fit.filter((r) => !r.head).length;
    fit.forEach((r, i) => {
        const cx = ix + (i >= per ? cw + 40 : 0), cy = top + (i % per) * step + step / 2;
        if (r.head) { UI.fitText(cv, r.head, cx, cy + 6, 15, C.dim, lit, cw); return; }
        const id = r.app + '/' + r.key, asked = st.asked && Object.prototype.hasOwnProperty.call(st.asked, id), on = asked ? st.asked[id] : r.value;
        UI.fitText(cv, r.label, cx + 12, cy + 6, 16, asked ? C.dim : C.text, lit, cw - 90);
        if (on === null) { UI.fitText(cv, '--', cx + cw - 60, cy + 6, 16, C.dim, lit, 60); return; }
        UI.toggle(cv, cx + cw, cy, on, (v) => act.flip(r.app, r.key, v), 'hudsw|' + id);
    });
    if (more > 0) UI.fitText(cv, 'and ' + more + ' more in the apps\' own Settings', ix, T + hh - 18, 13, C.dim, lit, iw);
}

/**
 * Units with the Pressure and Torque choices beside it (lib/units.js fromSettings, T720), from a getter of the
 * settings; an older units.js: Units alone.
 */
function unitsOf(get) {
    return UNITS.fromSettings ? UNITS.fromSettings({ get: get }) : UNITS.of(get('units'));
}

const PAGES = [pageHud, pagePosition, pageValues, pageSetup];
// the black look (lib/ui.js setBlack): its pages are in black.js, by day on the light page
UI.setBlack(true, true);
const BLACK = require('./black')({ UI, H, PV, VS, I18n, INFO, LAYOUTS, tileImg, testImg, saysOf, placeOf, switchRows, hudOwn: (get) => hudOwn(get) });
/** Some layout of the driver's own values is picked, for all or for a drive mode. get: a setting's value. */
const hudOwn = (get) => ['hudLayout', 'modeComfort', 'modeEco', 'modeSport', 'modeSportPlus'].some((k) => H.OWN.indexOf(get(k)) >= 0);
/** The settings for this car: a row for something only some cars send stays away until this one has sent it. */
const hides = (sv, st) => ({ modeM: !st.mCar && sv.modeM !== 'hidden', aroundBmw: st.narrow === true, oncomingArrow: !st.laneCar && sv.oncomingArrow !== true });
let rowsKey = '', rowsNow = APP_ROWS;
/** The wheel key's rows as this car has them: the key's name, plain words where another app has it or the car lists none. */
function keyRow(r, st) {
    if (r.key === 'hudKeyPick') return Object.assign({}, r, { options: [['try', st.keyName || 'None yet'], ['pick', 'Choose']] });
    if (r.key !== 'hudKey') return r;
    return st.keyList === false ? Object.assign({}, r, { hint: 'This car does not list its wheel keys. Put HUD on a favourite button instead: When the app opens' })
        : st.keyClash ? Object.assign({}, r, { hint: 'Another Garage app uses this key now, so it does nothing here. Choose another key' }) : r;
}
function rowsFor(sv, st) {
    const h = hides(sv, st), key = Object.keys(h).filter((k) => h[k]).concat([st.keyName, st.keyClash, st.keyList]).join();
    if (key !== rowsKey) { rowsKey = key; rowsNow = APP_ROWS.filter((r) => !h[r.key]).map((r) => keyRow(r, st)); }
    return rowsNow;
}
function draw(cv0, f, st, t, act) {
    const bk = UI.look.black;
    // the shared Settings and How to use pages in the black look: no type under 22
    const cv = bk && (st.page === 'help' || st.page === 'settings') ? UI.bigType(cv0) : cv0;
    const sv = st.settings || {}, u = unitsOf((k) => sv[k]);
    f = shown(f, u);
    if (st.tileFrame) st = Object.assign({}, st, { tileFrame: shown(st.tileFrame, u) });
    if (st.page === 'help') {
        UI.howToUse(cv, HELP_TOPICS, st.topic || 0, t, { title: TITLE, onSelect: act.topic, onBack: act.back, onSettings: act.settings });
    } else if (st.page === 'settings' && st.report && st.report.active()) {
        UI.reportPage(cv, st.report, t, { title: TITLE, onHelp: () => { st.report.close(); act.help(); } });
    } else if (st.page === 'settings') {
        UI.settingsPage(cv, rowsFor(sv, st), st.settings, act.set, { title: TITLE, appLabel: 'HUD', onBack: act.back, onHelp: act.help,
            onReport: st.report ? () => st.report.open() : null, onLog: st.report ? () => st.report.openLog() : null });
    } else {
        head(cv, st, act);
        (bk ? BLACK : PAGES)[st.tab || 0](cv, f, st, act);
    }
    UI.dialogHold(cv, 'hudkey', st.keys ? st.keys.dialog(UI) : null, t);
    UI.overlay(cv, t);
}

module.exports = { draw, shown, hudOwn, unitsOf, glassLine, switchRows, TABS, TOPICS, APP_ROWS, INFO, DEFAULTS, LAYOUTS, TITLE, placeOf };
