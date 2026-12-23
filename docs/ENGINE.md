# Inside Iron Man: Ultron Protocol

Iron Man: Ultron Protocol is a modified build of AEGIS by Mnilax; the attribution, license and third-party notices live in [CREDITS.md](../CREDITS.md) and [LICENSE](../LICENSE). The architecture below is the original AEGIS engine plus the per-pedestrian neural controller introduced here.

The game uses native ES modules and Three.js. The version suffix in a file name usually records the release that introduced the system. Modules with different suffixes run together.

| Start here | Responsibility |
|---|---|
| [main.js](../src/main.js) · [pilot-actions.js](../src/pilot-actions.js) | Game loop, mode transitions and input |
| [suits.js](../src/suits.js) · [hero.js](../src/hero.js) · [motion.js](../src/motion.js) | Suit profiles, character assembly and animation |
| [city.js](../src/city.js) · [buildings.js](../src/buildings.js) · [fracture.js](../src/fracture.js) | City generation and building damage |
| [invasion33.js](../src/invasion33.js) · [defense35.js](../src/defense35.js) | Invasion progression, reinforcements and relay defenses |
| [carrier33.js](../src/carrier33.js) · [altitude36.js](../src/altitude36.js) | Meridian, altitude and collision rules |
| [touch33.js](../src/touch33.js) · [gamepad32.js](../src/gamepad32.js) | Touch and controller input |
| [pedestrians.js](../src/pedestrians.js) · [mind37.js](../src/mind37.js) | Street crowd, per-person recurrent neural controller and acts |
| [crime37.js](../src/crime37.js) | Wanted heat, open-world gangs, police units and pursuit |
| [breach38.js](../src/breach38.js) | High-speed flight breach FX: glass shards, bent beams, dust cascade |
| [build.mjs](../scripts/build.mjs) · [embed19.mjs](../scripts/embed19.mjs) | Bundle JavaScript, embed [models](../models/README.md), fonts, textures and notices |

For the reasoning behind these systems and ways to reuse them, see [Design decisions](DECISIONS.md).

## Worked examples

### The same drift response at different frame rates

In [the maneuver controller](../src/aero.js), drift blends toward a target using elapsed simulation time. For a fixed target, the gap left after a step is the old gap multiplied by `exp(−k × dt)`. Here `dt` is in seconds and `k` is the response rate per second.

Suppose the pilot starts with zero drift and holds a target of one. After 100 ms at a response rate of 11 per second, drift reaches `1 − exp(−1.1) ≈ 0.667`. Six equal steps at 60 Hz and twelve at 120 Hz leave the same gap because the exponents add. This comparison assumes the target stays fixed throughout the interval.

### Why the pilot slides along the portal

[Portal contact](../src/altitude36.js) starts in the tilted ring’s local frame. The solver compares penetration through a flat face with penetration through the curved rim and pushes the pilot out along the shorter route. It then projects velocity onto the outward normal.

For an example in local coordinates, let the outward normal be `(0, 1, 0)` and the incoming velocity be `(12, −5, 0)` m/s. The dot product is −5. Removing that component leaves `(12, 0, 0)` m/s. If the pilot is already moving away from the surface, the solver leaves the velocity unchanged. [Airspace tests](../test/airspace36.mjs) approach the portal from both sides.

### How to spot drift on a moving boat

A world-space screenshot can make a good landing look like sliding because the boat moves between frames. Transform the pilot’s foot position back into deck coordinates and compare it with the landing point. [The browser test](../test/altitude36.mjs) measures this distance while the boat travels and checks that the ride does not count as running. [The harbor test](../test/harbor.mjs) also checks that the boat stops carrying the player after separation.

### One small network per pedestrian

Each street resident is seeded with its own tiny recurrent network ([mind37.js](../src/mind37.js)): 12 senses → 8 leaky tanh hidden units → 8 drives (glance, talk with hands, sociability, lane drift, tempo, curiosity, pause, phone). Weights are generated from `mindSeed(serial, start)` at population time and never shared, so the same resident behaves the same way after `crowd.reset()`. The network thinks at about 10 Hz on a per-person staggered clock; drives are smoothed every frame with `1 − exp(−k·dt)` so behaviour is frame-rate independent. While a person is calm the drives add pauses, phone checks, window browsing, chats with neighbours, tempo changes, gawking, pointing and a slower, glance-back recovery after panic. Panic, alarms and spectators keep their original rules and gate the brain's speed modifiers off. Inspect it via `crowd.minds(point, radius)` (hidden state, outputs, seed, weights fingerprint) and `crowd.stats().minds`.

## Local verification

From the repository root, install with `npm ci --ignore-scripts`. No deploy account or API key is needed.

| Command | What it exercises |
|---|---|
| `npm run setup` | Clean dependency install, production build and verification |
| `npm run test:kit` | Generate an isolated game, validate the skill copy, build with the locked dependencies and test overwrite protection |
| `npm run test:kit -- --browser` | Also fly the starter offline, finish the route, restart and test drag steering |
| `npm run build` | Production game and Motion Lab |
| `npm run check` | Model hashes, bundled credits, dependency sources and basic tracked-file checks |
| `npm test` | Simulation and asset checks, including destruction, targeting, suit animation and altitude |
| `npm run test:browser` | Build the release and diagnostics, test the offline game, controls, relay locations, altitude and Credits, then play the generated starter |

Browser tests use Playwright Core. Set `STEEL_BROWSER` to an absolute Chrome or Chromium executable path if Chrome or Edge is outside the default Windows locations. The shared page helper disables pointer lock in tests. Use the regular release to test pointer capture manually.

The supported suite is listed in [scripts/test.mjs](../scripts/test.mjs). Other scripts in `test/` include historical, version-specific benchmarks and capture tools. Some expect earlier builds or extra local fixtures. Outputs go to `artifacts/` for the supported browser suite.

## Hosting

For a static host, copy just `dist/IronManUltronProtocol.html` to `index.html`. The game runs without the optional trailer. Keep `test/diagnostics.html` local. It exposes testing controls.

The [font helper](../scripts/fonts.mjs) reads the installed WOFF2 files. The game, Motion Lab and the [trailer player](../cloudflare/player.mjs) embed those fonts and their licenses during assembly. Keep the HTML templates free of font binaries. Edit [lab.css](../src/lab.css) and [trailer.css](../cloudflare/trailer.css) for their respective styles.

### Open world and crime layer

`#openworld` on the home screen enters the free-roam city with the existing street gangs active as villains. `crowd.strike()` / `crowd.down()` in `pedestrians.js` apply damage to residents (each carrying `hp`, `maxhp`, a topple pose and a frozen dead state), break their chats and leave the rest of the crowd simulation running. `main.js` reports hits to the `crime37.js` heat model: hurting or killing residents raises assault/homicide heat, and destroyed buildings report through the same `report('building', …)` pathway. Heat maps to wanted stars through `STAR=[.7,1.9,3.4,5.0,7.0]`; at higher stars `crime.update()` spawns out-of-sight cruisers, drones and a gunship that chase, steer around obstacles, fire with spread/lead and take damage from the same blast and pulse paths (`crime.ray`, `crime.damage`). Losing line of sight cools heat and drives units to withdraw. `test/world37.mjs` checks the damage/heat model, and `test/openworld37.mjs` checks open-world launch, live pulse fire, wanted HUD, police pursuit/shots, destroyable officers, building-raze heat and escape/menu reset in Chromium.

### High-speed flight breaches

Flying into a facade at 24 m/s or faster calls `blocks.breach()` from the contact solver in `main.js` instead of a friction scrape. The buildings system carves a ragged spherical tunnel along the flight line and forces the struck storey's support cut (`checkSupport(t, forceFloor)`), so the upper floors enter the normal `assemble`/`moveTower`/`collapse` pipeline and drop under gravity with rigid-body tilt, floor pressure, dust jets and rubble. `src/breach38.js` supplies the loose material: instanced glass shards that shatter outward, fall ballistically, bounce and settle on the street, and orange-brown steel beam ends that sag around a damped plastic hinge; `aftermath.js` adds outward-blown concrete dust plumes, splinters and a sustained shed cascade. The pilot keeps part of the inward momentum for a short breach drive (~0.6 s) so interior walls can also be drilled through. Slower contacts still scrape and allow wall kicks. `test/breach38.mjs` verifies the collapse, pass-through, shard/beam counts and that a low-speed bump stays harmless.

The release folder `dist/` also contains the PWA shell (`manifest.webmanifest`, `sw.js`, `icons/`) copied from [site](../site/), so any static host — including the `gh-pages` branch used for GitHub Pages — can serve the game as an installable, offline-capable app. The service worker precaches the single HTML document plus the shell and serves navigations network-first with a cached fallback. `test/pwa37.mjs` verifies installability, the cached shell, touch controls at phone size and an offline relaunch.

The optional [Cloudflare adapter](../cloudflare/) can serve a trailer using byte ranges. To use it, place your own fast-start MP4 files named `aegis-ignition.mp4` and `aegis-ignition-av1.mp4` plus `poster-ignition.jpg` under `cloudflare/web-media/`. Update the player metadata and canonical URLs for your host. Run `node cloudflare/prepare.mjs` after building. It generates `cloudflare/public/` and `media.json`. Copy the example configuration locally to supply your own Worker settings. This repository does not deploy automatically.
