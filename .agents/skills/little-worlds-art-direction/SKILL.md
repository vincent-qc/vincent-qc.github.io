---
name: little-worlds-art-direction
description: Design, implement, or critique a low-poly Little Worlds floating island in the style of Ski Mountain and Bay Circuit. Use for new biomes, procedural maps, terrain, water and waterfalls, shores, cliffs, roads, landmarks, foliage, characters, camera framing, or requests to match the ski or SF island's level of detail.
---

# Little Worlds art direction

Build a miniature place that reads at the size of the whole island. The player should see where to go, what can stop them, and what makes this place distinctive in one glance.

## Start with the play view

1. Identify the playable surface, hazards, moving subjects, and the one or two strongest visual cues for the setting. Sketch their footprints in the default camera view before modeling.
2. Use an oblique orthographic camera, a pale cool background, a warm directional light, and cool ambient fill. Frame the whole island with room for tall silhouettes, the tapered underside, and controls. Check top view and orbit views too.
3. Set scale from the character or vehicle and its clearance. Preserve the shared cell scale when expanding a map. Enlarge the island, water, and camera framing together.
4. Lay out the playable route and protected clearances before spending detail on scenery. If landmarks shape the route, reserve their footprints first. Keep scenery randomness separate from course generation so a tree edit cannot reroll a race.

For the portfolio implementation, consult [the source map and measurements](references/portfolio.md). Treat its numbers as local examples. Carry these visual principles into other sizes and themes.

## Build one continuous island

- Use the grid for placement and gameplay. Hide it in the finished surface. Share corner heights, agree on triangle diagonals, and join neighboring cutouts before drawing their edges. Remove internal rims, repeated tile outlines, and seams across diagonal connections.
- Use large planar triangles for open land. Add vertices locally at shorelines, creases, and contact points. Preserve each broad face's lighting through any extra subdivisions.
- Give grass one continuous world-space texture with soft color variation and sparse tiny flecks. Keep snow quieter, with cool shadow planes and bright sunlit faces. Let geometry provide most of the variation.
- Keep paths, roads, and flat play areas level through the outer lip. Where elevation is playable, make the renderer and movement sample the same surface. Fit skis, tires, tree trunks, and foundations to the ground under their full footprint.
- Continue the top into a thin biome-specific edge and then into irregular downward-facing facets. Fold these back into the tapered rock underneath. Vary the lower silhouette, keeping the playable outline stable. Check from below for exposed support slabs, horizontal seams, and gaps.

## Dig water into the land

**A body of water needs a visible drop.** Cut an opening in the top mesh, lower the water plane, and build the bank down past the waterline. At a shallow camera angle the viewer should see the bank, the recessed surface, and a submerged edge.

1. Trace the boundary of the connected wet area. Clip corners with a few straight cuts. Pin shared endpoints and preserve narrow channels. Use distance to the nearest bank so neighboring cuts never double the erosion.
2. Choose the bank profile for the material. In snow, use a short bevel, a crisp lip, and a steeper drop. On a grassy headland, keep the top level to the edge, turn down a thin turf layer, then use broad rock facets. Use the same cliff language inside the bay and around the island. Avoid a long uniform ramp, a square trench, or an exposed brown substrate.
3. Run a continuous sheet of water through connected openings. Stagger and lightly jitter interior vertices. Keep shared edges welded. Use one normal per displaced triangle, blue-to-cyan reflection tones, sparse pale glints, and a darker submerged shelf for depth. Keep the facet size readable from the play camera.
4. Use slow, coherent motion. If water spills over the rim, extend the same surface over a short bend and drop it vertically. Carry the wave motion and shading over the lip. Wrap the sides and close the back so the fall has volume. Vary the lower tips subtly. Inspect the join while it moves and from the side.
5. Leave enough open water to read as a lake or bay. Check that the water stays below the dry ground at the highest wave, and that no hidden shelf pokes through a spillway or bridge opening.

## Let the available land determine elevation

- Make a few broad slopes and distinct crests. Increase variation with height and silhouette before increasing mesh density.
- Reserve the building or street footprint and a small shoulder. Measure available horizontal run to roads, shores, and neighboring pads in each direction. Bound the rise by the permitted slope times that run. A thin strip gets a low rise. A wide headland can support a mountain.
- Place hilltop landmarks on the crest. Shape the surrounding grass away from their foundations. For a stepped street, allow a gentle climb toward the open end. Keep each house upright on a shallow footing. Avoid excavating a pocket into a taller hill or displaying a tall concrete plinth.
- Check the steepest triangle, including diagonal slopes. Preserve intentional steep water cuts and cliff faces separately from the limit on walkable or grassy terrain.

## Spend detail where it changes recognition

At normal zoom, start with the silhouette, then the largest color or material divisions, then a few identifying features. Remove anything that becomes shimmer, noise, or a hairline. If a landmark looks generic, restore its most distinctive proportion or opening before adding small decoration.

| Subject | Keep visible at island scale | Usually omit |
| --- | --- | --- |
| Tree | A trunk, a few faceted crown masses or stacked tapered tiers, snow caps in winter | Individual branches and leaves |
| Tower | A distinctive taper or crown, broad glazing bands, one structural motif | Every window, mullion, rooftop appliance |
| Suspension bridge | Paired towers, real openings, bold angular cable profiles, a few hangers, bracing beneath the deck | Dense wires, rail pickets, tiny hardware |
| Painted Ladies | One joined stepped row, varied pastel walls, pitched roofs, projecting front bays and simpler trimmed rear windows | Detached repeated miniatures and blank backs |
| Character or vehicle | A readable pose, contact with equipment, a few moving parts tied to controls | Floating heads, disconnected paws, decorative motion unrelated to the action |

Use actual geometry for openings and thick polygonal members for lines that must survive zooming out. Separate touching surfaces enough to prevent flicker. Keep scenery opaque. Resolve occlusion through placement, scale, and framing.

## Compose procedural scenery

- Establish a focal landmark and secondary shapes. Keep a clear gap between skyline silhouettes in the initial camera. Use trees, a small plaza, or open ground to separate them.
- Try complete clusters from largest to smallest. Preserve the relative placement of related buildings and turn façades toward the intended view or island center. Make all sides plausible when the camera orbits.
- When a plot is cramped, omit a secondary building, substitute a naturally thinner landmark, or plant trees. Avoid shrinking a whole complex into a token. Prefer a few larger props over a scattering of tiny fillers.
- Use straight polygon edges for roads, including turns. Keep narrow grass shoulders and quiet gray curbs. Taper changes in width on both approaches. Derive visible pavement, drivable clearance, and collision geometry from the same dimensions. Preserve openings through the terrain below bridges.

## Verify before handing off

- Inspect a sparse seed, a crowded seed, and a constrained shoreline or diagonal. Compare the default camera, top view, rear orbit, and a low side view. Include a narrow viewport.
- At play size, check that the route and moving subjects read first. At close range, look for floating props, buried walls, flicker, repeating squares, open seams, and water leaking through terrain.
- Watch a full motion cycle. Check contacts and shared water motion. If route width, slopes, or collision boundaries changed, exercise them with actual players or agents.
- Report what was visually inspected and what was tested programmatically. Flag any unverified view or remaining clipping. Keep the original environment intact when working on a requested demo clone.
