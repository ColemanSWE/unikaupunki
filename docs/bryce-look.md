# The Bryce look

## Where it comes from

The settings come from `scripts/bryce_look.py` in the absolution-engine repo, which was calibrated on 2026-12-09
against frames from the real Bryce 3D 3.0. `bigSky`, `aero` and the water are its values. The granites follow the
stone recipes in its `era_materials.py`, recoloured. `whiteNight` (peach horizon into deep blue, for this
project's first lighting test), both granites and the chrome are first guesses, and meant to be tuned by eye.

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
land in the same places in both. Change numbers in the JSON; change a formula in both places, then run
`npm run compare`.

A material's preset name travels in the glTF's extras, so `BL.material("redGranite", sky)` in Blender is
`createBryceMaterial(MATERIALS.redGranite)` in the browser with nothing to wire up. Downloaded models get these
materials in Blender too. Image textures aren't carried across yet: add that with the first asset that needs one.

## The hardest shot

A chrome disc moving over water between still pylons, 1600x900, against a full Cycles frame at the bottom, middle
and top of its travel (2026-12-16):

| | Mean difference, of 255 | Pixels more than 24 out |
| --- | --- | --- |
| Live: everything drawn in the browser | 3.4 to 3.5 | 1.7% |
| Hybrid: Cycles plate, live disc and water | 2.9 | 1.5% |

What's left is mostly fine ripples in the reflections. Nothing slips, detaches or goes missing.

**Recommendation: go live, and keep the plate for posters and checking.** The match is nearly the same, and live
light can touch everything. In hybrid the light band doesn't appear on the pylons, only in their reflection,
because the plate is already painted. Hybrid earns its place if a location has more geometry than a phone can draw.

## Known limits

- Reflections: the water mirrors the scene and the disc mirrors its surroundings. Other surfaces mirror only sky
  and water, not their neighbours. A second chrome object needs its own cube map.
- One water level per scene. No glass or refraction yet.
- The disc's shadow isn't in the plate, so in hybrid it wouldn't fall on still objects.
- The sky and noise are worked out per pixel. Measured only on a desktop GPU; on a real phone, baking the sky to a
  texture is the first thing to try.
