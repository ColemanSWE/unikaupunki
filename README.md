# Unikaupunki

An interactive ambient album set in a Helsinki that never existed. The concept and build plan are in
[CONCEPT.md](CONCEPT.md).

**Now:** a first Sörnäinen, as a dream of itself. The square over the metro station floats level with an endless sea.
The yellow house comes apart as you raise the disc, the metro flies a curve round it all, the supermarket is asleep,
and Vaasankatu sways. Helsinginkatu and Hämeentie can be walked to their ends. Four panes in the glass paving open, and the train under them rings the ones you leave open. The station's stairs come out
at Hakaniemi, where raising the disc opens the market: a striped awning that dries the cobbles under it, the Circle House
as a paper lantern, the market hall as a fishing-tackle box, a street corner like a book, and a carpenter's rule that
unfolds to the horizon. There the space itself is wrong: the hall's bottom drawer opens on its own roof, the Long
Bridge keeps bringing you round to the same stretch, and the shop printed inside the book opens out of a market stall. The yellow house's passage comes out of a gatehouse at the other end of the same square,
past a table with the square on it at a fifty-sixth of the size. A tram shelter at the end of Hakaniemi's walk leads to
Senaatintori, where the cathedral stands over a flooded square and its steps go on down through the sea, between walls
of water, to a door that opens out of the cathedral at the top: they never stop going down. A jetty from the foot of
the steps goes out to the market square, whose stalls drift out to sea as you raise the disc, while Havis Amanda swims
round the harbour and the Old Market Hall turns out five times longer inside than out. The sound is a placeholder. What comes next is in [docs/dream-brief.md](docs/dream-brief.md).

Click the picture to look round with the mouse (Esc frees it), and walk with W A S D (Shift to hurry). Up close, a prompt
says what E or a click will do: grab the chrome disc, which then follows your gaze until you let go, or open the
white-edged panes of glass, or pull the awning's cord. 1 to 4 work the panes from anywhere, and so does the ticket in the corner. M is the sound.
Without a mouse, the arrow keys walk and turn, and move the disc while you hold it. On a phone, the left thumb walks and
the right one looks; drag the disc and tap the glass.

## Run it

    npm install
    npm run dev

| Command | What it does |
| --- | --- |
| `npm run build` | Static site in `dist/`, with relative paths, so it runs from any folder |
| `npm run check`, `npm test` | Types, unit tests |
| `npm run city` | Downloads the city's building outlines round Sörnäinen to `blender/data/`. Needed once, before `npm run sornainen` |
| `npm run sornainen` | Rebuilds the square in headless Blender: glTF and reference frames. Needs `blender` on the PATH |
| `npm run hakaniemi`, `npm run senaatintori` | The same for Hakaniemi and Senaatintori |
| `npm run compare` | After a build: measures the browser against the Cycles frames |
| `npm run drive` | After a build: loads, walks to Hakaniemi and Senaatintori and back and through the house's passage in Chrome, walks the streets to their ends, plays the disc, the glass panes, the awning and the volume, sends people wandering to see that nobody gets stuck, and checks picture and sound. Add `-- --poster` to save the arrival view as the poster, then build again |

On Windows, if `blender` isn't on the PATH:

    & "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python blender/sornainen.py --

Address options: `?place=hakaniemi` or `?place=senaatintori` starts there, `?disc=0.5` sets the disc, `?panes=0110` the glass, `?pulled` the awning, `?flat` fills doorways with plain colour,
`?still` stops motion and hides the controls, and `&beat=20` picks the moment (the train's lap is 32 beats).

## Layout

- `look/bryce.json` - the Bryce settings. Cycles and the browser both read this one file.
- `blender/` - `bryce_look.py` builds the look in Cycles; `place.py` is what every place is
  built with, and `parts.py` the shapes; `sornainen.py`, `hakaniemi.py` and `senaatintori.py` build, render and export the places.
- `src/look/` - the same sky and materials in GLSL. `src/scene/` - places, doorways, walking, controls
  and drawing it all.
- `src/audio/` - the beat clock, scheduler, voices and the mix between places. `score.ts` is the placeholder music.
- `docs/bryce-look.md` - where the settings came from and how closely the two match. `docs/portals.md` - how the
  impossible connections work. `docs/scene-studies.md` - the location studies.

Built with Svelte 5, Three.js, TypeScript and Vite. Assets and licences are in [CREDITS.md](CREDITS.md).
