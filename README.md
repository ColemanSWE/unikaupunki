# Helsinki After Midnight

An interactive ambient album set in a Helsinki that never existed. The concept and build plan are in
[HELSINKI_AFTER_MIDNIGHT.md](HELSINKI_AFTER_MIDNIGHT.md).

**Now:** the technical setup, shown on a placeholder bench scene (granite pylons, still water, a chrome disc).
No location has been chosen, and the sound is a stand-in for the real composition.

## Run it

    npm install
    npm run dev

| Command | What it does |
| --- | --- |
| `npm run build` | Static site in `dist/`, with relative paths, so it runs from any folder |
| `npm run check`, `npm test` | Types, unit tests |
| `npm run bench` | Rebuilds the bench in headless Blender: glTF, plate, poster, reference frames. Needs `blender` on the PATH |
| `npm run compare` | After a build: measures the browser against the Cycles frames |
| `npm run drive` | After a build: plays the site in Chrome with mouse and keyboard and checks picture and sound |

On Windows, if `blender` isn't on the PATH:

    & "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" -b --python blender/bench.py --

Address options: `?mode=hybrid` puts the Cycles plate behind the live objects, `?disc=0.5` sets the start,
`?still` stops motion and hides the controls.

## Layout

- `look/bryce.json` - the Bryce settings. Cycles and the browser both read this one file.
- `blender/` - `bryce_look.py` builds the look in Cycles; `bench.py` builds, renders and exports the scene.
- `src/look/` - the same sky and materials in GLSL. `src/scene/` - framing, reflections, picking.
- `src/audio/` - the beat clock, scheduler and voices. `score.ts` is the placeholder music.
- `docs/bryce-look.md` - where the settings came from and how closely the two match.

Built with Svelte 5, Three.js, TypeScript and Vite. Assets and licences are in [CREDITS.md](CREDITS.md).
