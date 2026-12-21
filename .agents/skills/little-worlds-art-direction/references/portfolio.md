# Portfolio source map

Paths below start at the portfolio repository root. Recheck live constants before editing. The ski environment and SF demo share visual language while using different terrain profiles.

## Island and play camera

- `little-worlds/island.js` supplies `earth()` and the floating rock base. `little-worlds/batch.js` bakes rigid groups. Keep independently animated joints separate.
- `ski/env.mjs` and `race-themes/grid.mjs` share an 8 × 8 grid with cell size `22.5 / 7`. Tile centers are spaced by that value with zero at the board center. Elevation is Y. Check each camera before assigning screen directions to X and Z.
- `ski/view.js` and `race-themes/view.js` show the orthographic framing, orbit controls, and lighting. Ski starts near `[10, 29, 39]`. SF starts near `[-17, 51, -65]`. Both use a pale background, a hemisphere light, and one warm sun.
- `race-themes/` is the neighborhood demo. `race/` is the separate base environment. Confirm the requested target before making changes.

## Snow, grass, and water

| Reference | What to inspect |
| --- | --- |
| `ski/env.mjs` | `terrain()` interpolates shared corners on two planes with a northeast–southwest diagonal. The simulation also defines the wet boundary and corner cuts. |
| `ski/snow.mjs` | `snowHeight()` uses the closest bank. The bevel covers a quarter of a cell and drops 0.36 world units. `runner()` samples along each ski. |
| `ski/view.js` | `snowBank()`, the bank profiles, diagonal channel joins, and the mitred outer ice rim. Extra triangles along cut edges retain the original ramp's lighting. |
| `ski/water.js` | Reuse `waveHeight`, `waterColor`, and `addShelf()`. The surface is at Y = −0.88, with a blue shelf another 0.58 below. Surface transparency reveals the shelf. |
| `race-themes/banks.mjs` | Trace the actual road and bank cuts, sharing boundary samples. The land group sits at Y = 0.55 and flat turf is locally −0.035, about 1.40 above the water in world space. |
| `race-themes/coast.mjs` | `coast()` joins the perimeter to tapered rock. `bayCliffs()` uses a turf lip, stone faces, and a submerged toe. Match both at the outlet. |
| `race-themes/waterfall.js` | `bayWater()` extends the wave mesh, folds the side rows, and bends vertices through a quarter turn. `updateWater()` uses a shared slow clock for the bay and falls. |
| `race-themes/landscape.mjs` and `race-themes/grass.js` | Broad hill triangles, shaped building sites, and one world-space lawn texture. Use the same height sampler for props and ground. |

## Composition and detail

- `ski/view.js` shows how repeated tree shapes vary through crown size, tier count, rotation, and snow coverage.
- `race-themes/districts.mjs`, `city.js`, `scenery.js`, and `landmarks.js` show how to fit clusters and preserve identifying shapes. Examples include Salesforce Tower's narrowing crown, 181 Fremont's diagonal braces, and Mission Bay's taller MB1 and longer MB2.
- `race-themes/bridges/models.js` uses extruded openings and a small number of solid suspension members. Compare `tiles.mjs` and `limits.mjs` when changing deck clearance.
- In the SF composition, keep the Painted Ladies as a distinct inward-facing landmark. Use the full Palace of Fine Arts where it fits. The Ferry Building needs a clear, camera-facing strip on the bottom edge. Give the skyline space around Salesforce Park and keep the bay open. These choices are specific to SF.

## Checks

From the repository root, run the relevant suite with `node --test ski/*.test.mjs` or `node --test race-themes/*.test.mjs`. For visual work, inspect a freshly built preview from `ski/serve.sh` or `race-themes/serve.sh`. The scripts bundle into temporary directories, so reloading a stale bundle can hide recent changes.

For a terrain triangle with normal `n`, compute rise over run as `hypot(n.x, n.z) / abs(n.y)`. Check this on the intended ground faces. Exclude intentional cliffs and convert foundation and water heights to the same coordinate space before comparing them.
