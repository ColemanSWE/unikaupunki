# Impossible connections

## What a connection is

Every place is its own world, with its own sky, sun, mirror and music. Places meet only at doorways. A doorway is two
thresholds of the same size, one in each place, and a fixed move that carries you from one to the other
(`src/scene/portal.ts`). Nothing says the two have to agree about where they are, which is the whole trick.

In Sörnäinen the station's stairs go down 3.4 m and come out at the top of a landing above the water at Hakaniemi. Turn
round there and the same stairs go back up to the square. The yellow house's passage comes out of a
gatehouse at the north end of the same square, 33 m away, and the gatehouse leads back into the house (2026-12-18, Codex's
answer to docs/dream-brief.md, 4). The placeholder hall it used to lead to is gone. A tram shelter at the end of
Hakaniemi's walk leads to a shelter on the cathedral terrace at Senaatintori, turned so that you come out looking down
the steps (2026-12-18).

Both sides can be in the same place. Hakaniemi has three such (2026-12-18, from Codex's pass in docs/dream-brief.md, 3):

- **The market hall's bottom drawer** opens on the hall's own roof, nine metres up, and the pavilion there leads back down.
- **The Long Bridge** has a tram shelter at each end of a 26 m stretch. Walk into the far one and you come out of the
  near one, still walking out, so the stretch comes round again; turn round and it does the same the other way. Through
  either shelter you see the bridge go on and on. A gap in its side, passed on every lap, leads back to the market.
- **The shop printed at the back of the book** opens out of a market stall under the awning, and the stall back into it.
  Walk round the stall and there's only canvas.

At **Senaatintori** the steps go on down through the sea to a door at the bottom, 10 m below it, which opens out of
the cathedral's door at the top, 18 m up and 52 m back, facing down the steps again. So the steps never stop going
down, and through the door at the bottom you see them start again. Walk into the cathedral and you come out at the
bottom, facing up.

Down at the market square, **the Old Market Hall** is 14 m long outside. Its door opens into a hall 62 m long, built
40 m under the sea where nothing outside can see it, and the same door leads back out.

The step through a door to the same place doesn't change the music, as there's nothing to mix.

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

A doorway is left out when stone hides all of it: rays from the eye to nine spots on the opening all meet something you
could walk into first (`hidden`). The far side of one is drawn through only the part of the lens that the doorway
covers (`narrowed`), so that whatever is outside it is skipped. Reflections go to the doorways that fill the most of the
picture, and none to one under 3% of it.

`npm run drive` compares the picture just before and just after each threshold. At most 2% of it changes, one stride
apart; most doorways are under 0.5%.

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
3024x1724, 2026-12-16) the walk down the stairs into the hall (a placeholder hall, since removed) averages 104 fps with sound on, and looking round 119,
on a 120 Hz screen. Before the work below it was 18 and 21. Those figures are from the first
test, two small rooms. The square draws more, and hasn't been measured on that Mac. `npm run drive` prints the speed
with the frame limit off, at 1600x900. On the Windows PC it was built on, two runs gave 184 and 218 fps on the square
and 251 and 300 in that hall.
Making Helsinginkatu and Hämeentie walkable then cost about 7%: 114 fps against 123, old and new scene measured in turn on a
slower day. The square is slower because so much of it moves by itself, and each moving thing is drawn
separately. **Not tried on a real phone yet.**
Hakaniemi's six new doorways made its arrival view draw the place 49 times a frame, at 58 fps; leaving out hidden
doorways, drawing through a narrowed lens and fewer, plainer pieces brought it to 146, with the square at 152 and a
phone-sized window at 497 (the Windows PC, 1600x900, 2026-12-18).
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
