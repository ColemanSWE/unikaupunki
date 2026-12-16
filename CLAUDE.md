# Helsinki After Midnight

`HELSINKI_AFTER_MIDNIGHT.md` is the concept and plan. `README.md` has the commands and layout,
`docs/bryce-look.md` the look and its measured match with Cycles, `docs/portals.md` how places are joined.
`docs/scene-studies.md` holds Codex's location studies, written as single frames: read each as an arrival view.

It's a walkable city of small places joined by impossible connections (owner, 2026-12-16), not fixed frames.

- **Assets:** made by our own scripts, or free ones used under their licence and retextured in Blender. The
  project is non-commercial. Follow `CREDITS.md` and add the row in the same commit as the asset.
- The two rooms and `src/audio/score.ts` are placeholders. Sörnäinen is the first real location; no music has been
  chosen.
- Look values live in `look/bryce.json`. The formulas exist twice (`blender/bryce_look.py`, `src/look/`): change
  both, then `npm run compare`.
- Scenes are built by re-runnable Blender scripts, in background mode. `npm run rooms` rewrites
  `public/scenes/rooms/`, which is committed; `blender/out/` isn't.
- Before committing: `npm run check`, `npm test`, and after changes to the scene, UI or sound,
  `npm run build` then `npm run drive`.
- Has to stay true: one AudioContext, built on the first gesture; the picture reads the
  audio clock; Reset restores the authored values; every playable object works by keyboard; a step through a doorway shows no cut and
  doesn't change the mix; nobody can fall or get stuck.
