# Impossible connections

## What a connection is

Every place is its own world, with its own sky, sun, mirror and music. Places meet only at doorways. A doorway is two
thresholds of the same size, one in each place, and a fixed move that carries you from one to the other
(`src/scene/portal.ts`). Nothing says the two have to agree about where they are, which is the whole trick.

In Sörnäinen the station's stairs go down 3.4 m and come out at the top of a landing above the water at Hakaniemi. Turn
round there and the same stairs go back up to the square. The yellow house's passage leads to the hall, on the level, and
the hall's arch leads back.

In Blender, `Place.portal(pair, x, y, z, yaw)` in `blender/place.py` makes one side. Give both sides the same pair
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

`npm run drive` compares the picture just before and just after each threshold. At most 0.4% of it changes, one stride apart.

## Walking

`src/scene/player.ts`. The collision shape is the visible stone, so there's nothing extra to model. Things with the
`decor` role (signs, lamps, rails, the cup) are drawn but can be walked through. Steps up to half a
metre are climbed; anything deeper is an edge you stop at, so nobody falls. `npm run drive` sends
24 people wandering at random, and fails if one falls or has no way on.

## Music

Every place's part plays all the time on one clock, and walking only mixes them (`mixFor` in `src/audio/score.ts`).
You hear a place from 7 m off its doorway. At the threshold both are equally loud, whichever side you're on.

## Speed

Pixels are what costs, so measure at the screen's real density. On a MacBook Pro (M4, Chrome, full screen at
3024x1724, 2026-12-16) the walk down the stairs into the hall averages 104 fps with sound on, and looking round 119,
on a 120 Hz screen. Before the work below it was 18 and 21. Those figures are from the first
test, two small rooms. The square draws more, and hasn't been measured on that Mac. `npm run drive` prints the speed
with the frame limit off, at 1600x900. On the Windows PC it was built on, two runs gave 184 and 218 fps on the square
and 251 and 300 in the hall.
Making Helsinginkatu and Hämeentie walkable then cost about 7%: 114 fps against 123, old and new scene measured in turn on a
slower day. The square is slower because so much of it moves by itself, and each moving thing is drawn
separately. **Not tried on a real phone yet.**
If one struggles, in this order: lower the 2 in `resize` in `src/App.svelte`, then draw doorways one deep.

What made the difference, and should stay:

- The clouds are drawn once into a texture (`bakeClouds` in `src/look/sky.ts`). Every mirror reads the sky, so working
  them out per pixel was nearly half of a frame.
- The reflection targets aren't multisampled. Three resolves the whole target after every draw into it, and a doorway
  takes several: 30 ms a frame on the Mac, for no visible difference.
- The main reflection has at most one pixel per CSS pixel.
- While the disc moves, its shadows and its reflections are redrawn in turn, a frame each. Holding it went from about
  52 to 75 fps at 2560x1440 (the Windows PC, with another game open).
- Granite skips layers of noise finer than a pixel, and ripples take one noise lookup instead of four.
