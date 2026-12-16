# Impossible connections

## What a connection is

Every place is its own world, with its own sky, sun, mirror and music. Places meet only at doorways. A doorway is two
thresholds of the same size, one in each place, and a fixed move that carries you from one to the other
(`src/scene/portal.ts`). Nothing says the two have to agree about where they are, which is the whole trick.

In the test rooms the stairs go down 3.4 m from the quay and come out on the hall floor. The arch leads from the hall
floor straight back to the quay, on the level.

In Blender, `Place.portal(pair, x, y, z, yaw)` in `blender/rooms.py` makes one side. Give both sides the same pair
name. A doorway opens only from its front; from behind it's an empty frame.

## Rules for building one

- The threshold sits halfway through a frame at least 0.6 m deep. The depth hides the moment the camera crosses.
- The floor runs on at the same level for at least a metre past the threshold on both sides.
- Both sides are upright and only turned about the vertical, so the floor stays level.
- A connection can climb, drop or turn as much as you like. It can't change size yet.

## How it's drawn

Each doorway in sight is cut out of the picture with the stencil buffer, and the far place is drawn inside the cut
from where you would be standing there (`src/scene/view.ts`). Doorways seen through doorways go two deep; past that
they're filled with the far sky's haze. Water and polished floors reflect doorways too, one deep.

`npm run drive` compares the picture just before and just after each threshold. About 0.5% of it changes at most, one stride apart.

## Walking

`src/scene/player.ts`. The collision shape is the visible stone, so there's nothing extra to model. Steps up to half a
metre are climbed; anything deeper is an edge you stop at, so nobody falls.

## Music

Every place's part plays all the time on one clock, and walking only mixes them (`mixFor` in `src/audio/score.ts`).
You hear a place from 7 m off its doorway. At the threshold both are equally loud, whichever side you're on.

## Speed

Pixels are what costs, so measure at the screen's real density. On a MacBook Pro (M4, Chrome, full screen at
3024x1724, 2026-12-16) the walk down the stairs into the hall averages 104 fps with sound on, and looking round 119,
on a 120 Hz screen. Before the work below it was 18 and 21. `npm run drive` prints the speed with the frame limit off,
but at 1600x900 on an ordinary screen: 288 fps on the quay there, 481 in the hall. **Not tried on a real phone yet.**
If one struggles, in this order: lower the 2 in `resize` in `src/App.svelte`, then draw doorways one deep.

What made the difference, and should stay:

- The clouds are drawn once into a texture (`bakeClouds` in `src/look/sky.ts`). Every mirror reads the sky, so working
  them out per pixel was nearly half of a frame.
- The reflection targets aren't multisampled. Three resolves the whole target after every draw into it, and a doorway
  takes several: 30 ms a frame on the Mac, for no visible difference.
- The main reflection has at most one pixel per CSS pixel.
- Granite skips layers of noise finer than a pixel, and ripples take one noise lookup instead of four.
