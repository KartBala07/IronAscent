# Design decisions you can reuse

Start with the behavior you want to keep. Each section pairs a change with a way to catch a regression. See [Inside AEGIS](ENGINE.md) for the module map, calculations and test setup.

## Ship a game that opens offline

The [build](../scripts/build.mjs) puts the game, worker code, textures, fonts and notices into one HTML file. This removes runtime fetches at the cost of a larger initial download. For a smaller game, follow Motion Lab's example in the build script. Give [`embed19`](../scripts/embed19.mjs) just the model keys your scene needs and await `prepare19()` before constructing meshes from compressed data.

Open the result from disk. The [release test](../test/release34.mjs) checks the bytes Chromium actually loaded, records HTTP requests and rejects leaked debug controls. A smaller game can reuse those assertions with its own start screen. Keep the [license](../LICENSE) and [visible credits](../CREDITS.md) in the new distribution.

## Choose an export format by how you draw the model

| Use case | Implementation | What to preserve |
|---|---|---|
| Rigid parts with named joints or materials | [GLB reader](../src/assets19.js) | It flattens node transforms into triangles and caches shared geometry. Clone before editing vertices. Skinning and animation channels need a different loader. |
| Many copies of a moving object | [Fleet exporter](../models/generators/fleet33.py) and [runtime decoder](../src/fleet33-loader.js) | The decoder caches packed arrays by type and detail level. Keep the part IDs, quantization and index width in sync with the exporter. [Fleet tests](../test/fleet33.mjs) check dimensions, channels, normals and draw counts. |

For a new GLB, register its key in the reader and include it in the appropriate build. Check the decoded part names and bounds. A missing key can silently yield an empty array. Update the [manifest](../models/manifest.json) for changed GLB or Blender files after inspecting the export. [Verification](../scripts/verify.mjs) checks the digest but cannot tell if a pivot moved.

## Keep the rig stable across suits

[Titan](../src/titan19.js) batches parts by pivot, reads `joint__track__detail` from node names and uses numeric material names as palette slots. The runtime mirrors positive-X limb parts, including normals and winding. Export one side for those parts. For another colorway, start with [suit finishes](../src/suits.js).

For another action, [bake the motion curves](../models/generators/motion32.py) and sample them by normalized action phase in the [pose mixer](../src/motion32.js). This lets the same gesture follow different action durations. Check contacts and release frames in Motion Lab. The [motion tests](../test/motion32.mjs) measure palm travel and aim through transitions that can look fine in a still pose.

## Size collision steps to the fastest movement

Use meters, seconds and Y up. The pilot faces local −Z. The [game loop](../src/main.js) caps elapsed simulation time after a stall and subdivides pilot motion, with shorter steps near rides. Animation and rendering run outside that inner loop. Applying a full frame's input delta in every substep would multiply it on slow frames.

When adding an obstacle, connect it to `trace` and honor the nearest hit distance and query radius. Pilot movement sweeps several heights, projects out inward speed, then tests the remaining slide against corners. Passive contact can scuff a wall without cutting through it. Test fast approaches from both sides as in [airspace](../test/airspace36.mjs). For an opening, compare visible triangles and collision rays as in the [launch tunnel](../test/tower20.mjs).

## Separate a ride from a walk

The [harbor](../src/harbor.js) checks support afresh each frame, moves the contact point with the deck, and rejects jumps at route boundaries. Pass the resulting displacement to [foot locks](../src/motion.js) and [distance tracking](../src/stats.js). Otherwise an idle rider can slide or earn running distance. Check [launching and losing support](../test/harbor.mjs) and [riding without input](../test/altitude36.mjs).

## Open the hole before adding cracks

During a beam sweep, [buildings](../src/buildings.js) swap the original triangle mask and the cut shell together. [Fracture geometry](../src/fracture.js) keeps the surviving façade's `skinUVW` coordinates, including the texture layer. Bevels and cracks can wait. A second hit can arrive while that detail is still queued.

Probe a surviving window and the hole **on the impact frame**, during refinement and after the camera switches detail levels. [Façade tests](../test/facade32.mjs) check the visible surface and collision opening. [Queue tests](../test/destruction-queue.mjs) replay hits at different intervals, compare settled geometry and verify reset clears pending work.

## Give every pedestrian its own brain

The crowd is thousands of residents and only the awake blocks simulate, so a
per-person network fits in the frame budget if weight generation is cheap,
one forward pass is tiny and thinking is staggered. Keep the network on
normalised senses and use its outputs as impulses into the existing movement,
lane and pose channels; the collision, spacing and evacuation rules already
work and should not be bypassed. Gate every optional act and speed modifier
off while `panic` or `alert` is non-zero so a blast still makes everyone run.
Test that residents differ, that calm acts appear and vanish, that a low pass
draws gawkers and pointers, and that `reset()` reproduces the opening poses —
see [crowd tests](../test/crowd37.mjs) and [crowd](../test/crowd.mjs).

## Measure the cost of a change

At 60 Hz a frame has about 16.7 ms for all work. The building scheduler reduces its work allowance after expensive hits. Refinement checks elapsed time between batches of work, so one expensive operation can still overrun a frame.

Compare runs on the same hardware, browser, resolution, quality and adaptive scaling settings. The [browser suite](../scripts/test.mjs) writes Invasion frame samples to `artifacts/release/report.json` by default. Compare canvas dimensions, p95 and worst frame time alongside FPS. To measure a collapse, also replay the same impacts in the local diagnostics build and inspect `window.pilot.blocks.backlog` until it drains. The launch sample alone cannot measure that workload.

## Let the reticle and the wrist both pick a target

In third person the palm sits a little below and to the side of the camera. A pulse fired straight from the palm can clip the pavement beside a nearby pedestrian while the crosshair is clearly on their chest. `shoot()` therefore tests the wrist trajectory and the camera view ray, keeps only hits up to the first world obstruction, and takes the nearest body. The camera view ray keeps close shots responsive; the wrist ray keeps cover honest. Police officers are picked by the same candidate list, so a visible officer can always be engaged, and blast damage still reaches bodies inside its radius.


## A breach is a structural failure, not a bigger decal

A high-speed flight impact should not leave the building looking like it merely has a hole. The contact solver asks the building system for a breach; the building carves the tunnel through its existing torn-shell pipeline, then forces the support cut on the struck storey so the floors above are handled by the same `assemble` / `moveTower` / `collapse` physics used everywhere else. This keeps mass, tilt, contact dust and rubble consistent instead of adding a second, scripted collapse. The breach run keeps only a fraction of the inward momentum and lasts ~0.6 s so interior walls can be drilled; slower contact keeps the scrape and wall-kick behaviour. Loose glass and sagging steel beams live in the FX layer where they never affect collision or load, and glass settles on the real street height from the terrain module. The old wall-kick test at 30–60 fps speed was written for pre-breach behaviour and no longer describes a high-speed hit; `test/breach38.mjs` now covers the split between harmless scrapes, breaches and the driven pass-through.
