// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
/**
 * news.js - Settings, What's new: what each app got lately, newest first, as [version, text].
 *
 * One line for what a driver notices, in plain words; repairs nobody saw stay in the commit. A new function adds its
 * line here in the same change, with the version it comes in, and its Russian in kit/runtime/locales/garage/ru.json
 * (tests/news.test.js). The page of the app in the MGU Store shows the same lines under its description, the newest
 * version first (tools/store_news.js). About eight lines an app are kept: older ones go out at the foot.
 *
 * Plain node, Node 8 compatible.
 */
const SHARED = {
    look: 'A new look for every page, by day and by night, with the light of your cabin. Something looks wrong? Settings, Send a report.',
    salon: 'A new look: one large thing on a page, the pages by name at the top, and a room that is light by day and dark at night. Everything that was there is still there. Something looks wrong? Settings, About, Send a report.',
    units: 'A unit picked in one Garage app shows in the others at once.',
    log: 'Settings, About, Log: To the phone sends the whole log to a phone on the car\'s own Wi-Fi.',
    kgm: 'Torque can be shown in kgm too.',
    back: 'One < at the top of every page: a tap goes back one level, in the main menu it leaves the app. Hold it to leave the app at once.',
};
const KEY = 'Hold any button the car announces, not only a wheel key, and pick it for the function you want.';

const NEWS = {
    health: [
        ['1.5.88', SHARED.back],
        ['1.5.87', 'Diagnose reads the steering angle the right way now and learns the steering afresh.'],
        ['1.5.82', 'Debug, test and logging entries of the control units are shown as notes: they are not counted as faults and take nothing off the score.'],
        ['1.5.81', SHARED.kgm],
        ['1.5.80', 'Engine shows the knock per cylinder, the short and long fuel trim, and the lowest and highest of every value this drive.'],
        ['1.5.78', SHARED.look],
        ['1.5.77', 'A service interval says how much you drive in a year, by the car\'s odometer, once Health has read it over 60 days.'],
        ['1.5.71', SHARED.units],
        ['1.5.70', 'A control unit that was too busy to clear its faults is asked again, and Readiness says since when it counts.'],
        ['1.5.60', 'Signs over other apps: a rule that fired, a busy head unit or little free memory, for 3 s. Off until you turn it on.'],
        ['1.5.53', 'Faults has Read again, a clear is reported unit by unit, and more faults are explained in words.'],
        ['1.5.46', SHARED.log],
        ['1.5.44', 'Diagnose, Freeze: the last 30 s up to your tap as charts, with what moved first.'],
    ],
    datalog: [
        ['1.3.282', SHARED.salon],
        ['1.3.281', SHARED.back],
        ['1.3.280', 'The steering angle is read the right way: a small move of the wheel no longer makes the number jump by hundreds of degrees.'],
        ['1.3.279', 'The needles, bars and numbers are drawn from the newest reading, so revs, speed and g show sooner.'],
        ['1.3.278', 'Boost, its target and the accelerator are shown as soon as they are read, and the needles follow faster.'],
        ['1.3.276', 'The volume level over our pages also shows on cars that give it without a number. It needs Datalog installed.'],
        ['1.3.274', 'During a run you see how far you are ahead of or behind your best saved one.'],
        ['1.3.274', 'Pull check no longer says OK when the car did not send a value, and names what was missing.'],
        ['1.3.274', SHARED.kgm],
        ['1.3.272', SHARED.look],
        ['1.3.267', SHARED.units],
        ['1.3.264', 'A pedal number that jumps while the foot is still is no longer shown as the pedal.'],
        ['1.3.256', 'Brakes, Incline and an opened run are laid out anew, larger and easier to read.'],
        ['1.3.247', 'Engine shows all its values at once and says when the engine is off.'],
        ['1.3.240', SHARED.log],
        ['1.3.233', 'Pull check says OK, WATCH or STOP after each full throttle pull.'],
        ['1.3.233', 'A run in Log is VALID or NOT VALID with the reason, and its result is a QR code.'],
    ],
    exhaust: [
        ['1.2.235', SHARED.salon],
        ['1.2.234', SHARED.back],
        ['1.2.229', 'A picked flap position goes to the car sooner after a start, and again right after the engine starts.'],
        ['1.2.228', 'The volume level over our pages also shows on cars that give it without a number. It needs Datalog installed.'],
        ['1.2.227', 'A picked flap position is sent at every start of the car, also when the app starts before the engine unit answers.'],
        ['1.2.226', 'A picked flap position is kept when the engine unit does not answer for a moment.'],
        ['1.2.223', SHARED.look],
        ['1.2.218', SHARED.units],
        ['1.2.211', 'The flap by a held key also works while driving. Nothing closes the flap at high revs.'],
        ['1.2.201', KEY],
        ['1.2.200', 'A flap command the busy head unit turns away is tried again by itself.'],
        ['1.2.196', SHARED.log],
        ['1.2.192', 'PIN lock before the flap is moved. Off until you turn it on.'],
    ],
    hud: [
        ['0.1.277', SHARED.back],
        ['0.1.270', 'Weekday and date as one of the values you pick.'],
        ['0.1.270', 'The blind spot mark has its own size, up to twice as large.'],
        ['0.1.270', SHARED.kgm],
        ['0.1.269', SHARED.look],
        ['0.1.268', 'Three layouts with the values you pick, Arc, Horizon and Frame, each with the highest of this drive.'],
        ['0.1.267', 'The phone\'s map behind the dials or across the whole cluster of iDrive 7, by day and by night. Off until you turn it on.'],
        ['0.1.267', 'An equalizer with the song between the cluster\'s dials while music plays. Off until you turn it on.'],
        ['0.1.265', 'Pick the values on the cluster yourself, in four sets, with the highest of this drive marked.'],
        ['0.1.264', 'Three sets of dials with needles for the iDrive 7 cluster: Steel, Classic and Modern.'],
        ['0.1.260', SHARED.units],
        ['0.1.254', 'A held key switches the HUD while driving too.'],
        ['0.1.244', 'Three sport layouts, Target, Wings and Tape, bright by day and calm by night.'],
    ],
    lights: [
        ['0.6.250', SHARED.back],
        ['0.6.244', 'Open door red on Car\'s own leaves every light of the open door to the car.'],
        ['0.6.242', SHARED.look],
        ['0.6.237', SHARED.units],
        ['0.6.235', 'The app and the drawn car follow the colour that is really in the cabin.'],
        ['0.6.213', SHARED.log],
        ['0.6.212', 'Night by a wheel key of your choice: hold it to turn the ambient light off and on again.'],
        ['0.6.211', 'While driving: turn signal glow, dimmer at night and a shift flash. Each is off until you turn it on.'],
        ['0.6.207', 'A saved look for each drive mode, the Power effect, and a PIN lock.'],
    ],
    standby: [
        ['1.1.237', SHARED.salon],
        ['1.1.236', SHARED.back],
        ['1.1.228', SHARED.look],
        ['1.1.223', SHARED.units],
        ['1.1.221', 'Weather finds the place where the car is by itself, with Datalog installed.'],
        ['1.1.213', 'Glance is laid out anew, its tiles in one even grid.'],
        ['1.1.200', 'Weather: now and the next six days at a place you pick. Off until you turn it on.'],
        ['1.1.200', 'A held wheel key of your choice turns the page or switches the wheel heating.'],
        ['1.1.200', SHARED.log],
    ],
    electric: [
        ['0.1.196', SHARED.back],
        ['0.1.188', SHARED.look],
        ['0.1.183', SHARED.units],
        ['0.1.162', SHARED.log],
        ['0.1.156', 'Plug-in hybrids: how long the engine ran in each drive, and 100 km on electricity against 100 km on petrol.'],
        ['0.1.144', 'Costs in a currency of your choice.'],
    ],
    video: [
        ['0.0.109', SHARED.back],
        ['0.0.101', SHARED.look],
        ['0.0.96', SHARED.units],
        ['0.0.95', 'Whole video names, and the page says why a YouTube video takes longer to start.'],
        ['0.0.80', 'When a video ends: Stop, Next or Repeat.'],
        ['0.0.77', 'The picture fills the whole screen, or shows whole: your choice.'],
        ['0.0.71', SHARED.log],
        ['0.0.61', 'YouTube is searched and played directly, without the long wait.'],
    ],
    'road conditions': [
        ['1.0.134', SHARED.salon],
        ['1.0.133', SHARED.back],
        ['1.0.132', 'Side wind reads the steering angle the right way now, so it no longer takes small moves of the wheel for gusts.'],
        ['1.0.125', SHARED.look],
        ['1.0.120', SHARED.units],
        ['1.0.110', 'Tidier pages, in English and Russian.'],
        ['1.0.99', SHARED.log],
    ],
    'active sound': [
        ['0.0.14', SHARED.back],
        ['0.0.6', SHARED.look],
        ['0.0.1', 'The first version: the sound of another engine over your music. Not tried in a car yet.'],
    ],
};

/** The lines of an app by the title its Settings page has ('HEALTH'), newest first; [] for one without. */
function newsFor(title) { return NEWS[String(title || '').toLowerCase()] || []; }

module.exports = { NEWS, newsFor };
