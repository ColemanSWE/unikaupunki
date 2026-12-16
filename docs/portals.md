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

On the development machine (RX 7700 XT, Chrome), with the frame limit off: 286 fps on the quay, 554 in the hall, 435
in a phone-sized window. **Not tried on a real phone yet.** If one struggles, in this order: draw doorways one deep,
halve the main reflection, bake the sky to a texture.

Leave `resolveStencilBuffer: false` on the reflection targets. Without it the quay ran at 15 fps on Windows.
