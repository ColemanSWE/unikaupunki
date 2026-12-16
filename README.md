# Helsinki After Midnight

An interactive ambient album set in a Helsinki that never existed. The concept and build plan are in
[HELSINKI_AFTER_MIDNIGHT.md](HELSINKI_AFTER_MIDNIGHT.md).

**Now:** a walkable test of the idea. A granite quay and a pillared hall are joined by a staircase and an arch that
can't both be true. Both rooms are placeholders, and the sound is a stand-in for the real composition. Sörnäinen is
the first real location.

Walk with W A S D or the arrow keys (Shift to hurry), and drag to look. On a phone, the left thumb walks and the right
one looks. Drag the chrome disc up and down.

## Run it

    npm install
    npm run dev

| Command | What it does |
| --- | --- |
| `npm run build` | Static site in `dist/`, with relative paths, so it runs from any folder |
| `npm run check`, `npm test` | Types, unit tests |
| `npm run rooms` | Rebuilds the rooms in headless Blender: glTF and reference frames. Needs `blender` on the PATH |
| `npm run compare` | After a build: measures the browser against the Cycles frames |
| `npm run drive` | After a build: walks the whole loop in Chrome, plays the disc, and checks picture and sound. Add `-- --poster` to save the arrival view as the poster |

On Windows, if `blender` isn't on the PATH:

    & "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python blender/rooms.py --

Address options: `?place=hall` starts in the hall, `?disc=0.5` sets the disc, `?flat` fills doorways with plain colour,
`?still` stops motion and hides the controls.

## Layout

- `look/bryce.json` - the Bryce settings. Cycles and the browser both read this one file.
- `blender/` - `bryce_look.py` builds the look in Cycles; `rooms.py` builds, renders and exports the two rooms.
- `src/look/` - the same sky and materials in GLSL. `src/scene/` - places, doorways, walking, controls
  and drawing it all.
- `src/audio/` - the beat clock, scheduler, voices and the mix between places. `score.ts` is the placeholder music.
- `docs/bryce-look.md` - where the settings came from and how closely the two match. `docs/portals.md` - how the
  impossible connections work. `docs/scene-studies.md` - the location studies.

Built with Svelte 5, Three.js, TypeScript and Vite. Assets and licences are in [CREDITS.md](CREDITS.md).
