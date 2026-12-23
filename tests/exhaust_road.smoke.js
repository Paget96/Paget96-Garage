// SPDX-License-Identifier: GPL-3.0-only
// Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage. See NOTICE.
'use strict';
// Exhaust whole, on the road (owner, 2026-12-23): the car starts and drives off, the app is never opened, and a held Cancel
// opens and closes the flap; above the engine speed of the settings nothing closes it. The pretend car and the road part
// are in p96_exhaust.smoke.js.
//   node tests/exhaust_road.smoke.js       (about 45 s)
process.env.P96_ROAD = '1';
require('./p96_exhaust.smoke.js');
