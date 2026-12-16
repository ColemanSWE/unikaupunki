# The Bryce look

## Where it comes from

The settings come from `scripts/bryce_look.py` in the absolution-engine repo, which was calibrated on 2026-12-09
against frames from the real Bryce 3D 3.0. `bigSky`, `aero` and the water are its values. The granites follow the
stone recipes in its `era_materials.py`, recoloured. `whiteNight` (peach horizon into deep blue, for this
project's first lighting test), `coldNight`, the granites, the floor, the orange and the chrome are first guesses, and meant to be tuned by eye.

What makes it Bryce and not modern Blender:

- **Light:** one hard sun and a flat ambient colour. No bounce light, no sky light, no ambient occlusion.
- **Surfaces:** diffuse + ambient + highlight + a perfectly sharp mirror.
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

1600x900, each room from where you arrive, with the disc low and high and the doorways filled with flat colour
(2026-12-16):

| | Mean difference, of 255 | Pixels more than 24 out |
| --- | --- | --- |
| Quay | 2.1 | 0.8% |
| Hall | 2.5 to 2.6 | 1.6 to 1.7% |

An earlier test put live objects over a Cycles plate. It matched only slightly better than drawing everything live,
the light band couldn't fall on the painted stone, and nobody can walk around a plate, so it was dropped. It's in
git history at d2e31bd.

## Known limits

- Each place has one level mirror, its water or its floor, and one disc that mirrors its surroundings. Other
  surfaces mirror only sky and water, not their neighbours, so keep them matt or nearly so. A second chrome object
  needs its own cube map.
- No glass or refraction yet.
- Granite and ripples are still worked out per pixel, and granite is now the biggest cost of a frame. Not measured on
  a real phone yet.
