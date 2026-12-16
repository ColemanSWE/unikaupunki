# Helsinki After Midnight

`HELSINKI_AFTER_MIDNIGHT.md` is the concept and plan. `README.md` has the commands and layout,
`docs/bryce-look.md` the look and its measured match with Cycles.

- **Assets:** made by our own scripts, or free ones used under their licence and retextured in Blender. The
  project is non-commercial. Follow `CREDITS.md` and add the row in the same commit as the asset.
- The bench scene and `src/audio/score.ts` are placeholders. No location or music has been chosen; don't treat
  them as decided.
- Look values live in `look/bryce.json`. The formulas exist twice (`blender/bryce_look.py`, `src/look/`): change
  both, then `npm run compare`.
- Scenes are built by re-runnable Blender scripts, in background mode. `npm run bench` rewrites
  `public/scenes/bench/`, which is committed; `blender/out/` isn't.
- Before committing: `npm run check`, `npm test`, and after changes to the scene, UI or sound,
  `npm run build` then `npm run drive`.
- Has to stay true: one AudioContext, built on the first gesture; the picture reads the
  audio clock; Reset restores the authored values; every playable object works by keyboard.
