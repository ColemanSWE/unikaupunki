# The Bryce look

## Where it comes from

The settings come from `scripts/bryce_look.py` in the absolution-engine repo, which was calibrated on 2026-12-09
against frames from the real Bryce 3D 3.0. `bigSky`, `aero` and the water are its values. The granites follow the
stone recipes in its `era_materials.py`, recoloured. `whiteNight` (peach horizon into deep blue, for this
project's first lighting test), `marketMorning` (Hakaniemi's blue into peach), `coldNight`, `brick`, `copper`, `butterPlaster`, `paper`, `rule`, the granites, the floor, the orange and the chrome are first guesses, and meant to be tuned by eye.

What makes it Bryce and not modern Blender:

- **Light:** one hard sun and a flat ambient colour. No bounce light, no sky light, no ambient occlusion.
- **Surfaces:** diffuse + ambient + highlight + a perfectly sharp mirror. A surface with no highlight has none at all in
  the browser either: Three's Phong adds one at grazing angles even with a black specular colour, which under
  Senaatintori's low sun made the steps flash (2026-12-18).
- **Sky:** a function of direction only. A gradient, a flat cloud plane seen in perspective, a bright band at the
  horizon, a hard sun disc. Distance haze is unlit and fades to the band's colour.
- **Output:** Standard view transform (no AgX), no denoising, a narrow 0.75 px filter, no bloom or depth of field.

Left behind on purpose: absolution-engine's 16-bit dither, JPEG, Cinepak and lens flare passes. Our brief asks for
smooth gradients and no artificial damage.

## One file, two renderers

`look/bryce.json` feeds `blender/bryce_look.py` (Cycles nodes) and `src/look/` (GLSL on Three's Phong material,
which is already Bryce's model). The GLSL includes Blender's own noise and hash, so clouds and granite speckles
land in the same places in both. The browser saves work in three ways that don't move anything: the clouds' noise is
drawn once into a texture as a place loads (`bakeClouds`), granite leaves out layers finer than a pixel, and ripples
get their slope directly instead of by sampling to each side. Change numbers in the JSON; change a formula in both places, then run
`npm run compare`.

A material's preset name travels in the glTF's extras, so `BL.material("redGranite", sky)` in Blender is
`createBryceMaterial(MATERIALS.redGranite)` in the browser with nothing to wire up. Downloaded models get these
materials in Blender too. Image textures aren't carried across yet: add that with the first asset that needs one.

## How close it is

1600x900, each place from where you arrive, with the disc low and high and the doorways filled with flat colour:
the haze of the place each leads to, in both. The gatehouse put Sörnäinen's figures up by 0.3, most of it, as far as the
difference picture shows, in its windows' reflections.

| | Mean difference, of 255 | Pixels more than 24 out |
| --- | --- | --- |
| Sörnäinen (2026-12-18) | 7.4 to 7.5 | 11.0 to 11.9% |
| Hakaniemi (2026-12-18) | 7.2 to 10.2 | 13.1 to 23.5% |
| Senaatintori (2026-12-18, with the market) | 8.7 to 9.9 | 11.6 to 15.5% |

Walls, floor, sky and shadows on the square match as closely as they did in a plain test hall, since removed (2.6 to 2.8). The rest of the difference is in two
kinds of place, both known and neither obvious without the reference beside it:

- **Windows, pipes, balls and other shiny things.** Cycles mirrors the square exactly. The browser looks the reflection
  up in the disc's picture of its surroundings, as if everything stood on a sphere 45 m away, and softens it beyond
  that. It's the right colours and not the right houses. This is
  most of what's left, and it grew from 5.3 as the square got more for the windows and pipes to mirror.
- **Hakaniemi's water.** With the disc up, the open lantern and the hall's trays are mirrored across most of the
  picture's lower half, which is why its figure is the highest.
- **What's seen through glass.** The browser mixes glass with what's behind it after the picture is encoded for the
  screen, and Cycles before. The train looks a little paler and pinker through the paving.

An earlier test put live objects over a Cycles plate. It matched only slightly better than drawing everything live,
the light band couldn't fall on the painted stone, and nobody can walk around a plate, so it was dropped. It's in
git history at d2e31bd.

## Known limits

- Each place has one exact reflection. Its water, floor and glass can share it if they're all at one level, as in
  Sörnäinen. It also has one disc with a picture of its
  surroundings. Everything else that's shiny borrows the disc's picture (`near` in `src/look/material.ts`), so nothing
  should depend on reading a reflection in it.
- Glass is clear and thin: `opacity` in a preset is how much of it is glass. It doesn't bend what's behind it, and the
  sun goes straight through it.
- Granite and ripples are still worked out per pixel, and granite is now the biggest cost of a frame. Not measured on
  a real phone yet.

## Things that move

Set in Blender (`mover` and `train` in `blender/place.py`), moved in the browser by the music's clock
(`src/scene/place.ts`, `src/scene/line.ts`):

- **Movers** rise with the disc, bob, turn, roll, or sway. What does any of those on the beat leaves a resting shadow, because shadows are only
  redrawn when the disc moves.
- **At Hakaniemi**, some movers swing round their pole as the awning opens (`fan`), stretch up with the disc (`fold`),
  turn with it (`hinge`, the book's covers) or move level with it (`slide`, the hall's trays and the rule). The
  awning opens with the disc, or stays open once its cord is pulled. The Cycles frames leave the cord alone.
- **Panes** open on a hinge when they're played, in the browser only: the Cycles frames keep them shut. A passing
  carriage pushes them a little further.
- **The train** follows a closed line, one lap in 32 beats, fast in the air and at one steady speed under the
  glass, where its front window crosses the panes exactly on their beats. It has no shadow.

The sums exist twice, like the look: change both. Stills and reduced motion stop at `STILL_BEAT`, also in both.
