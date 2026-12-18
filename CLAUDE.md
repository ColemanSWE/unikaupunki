# Unikaupunki

`CONCEPT.md` is the concept and plan. `README.md` has the commands and layout,
`docs/bryce-look.md` the look and its measured match with Cycles, `docs/portals.md` how places are joined.
`docs/scene-studies.md` holds Codex's location studies, written as single frames: read each as an arrival view.
`docs/dream-brief.md` has the rules for making a place surreal and the open questions. `docs/codex-brief.md` is an
earlier, more realistic round that Codex answered, plus its UI study; a table at its top says what still holds.

It's a walkable city of small places joined by impossible connections (owner, 2026-12-16), not fixed frames.

- **Assets:** made by our own scripts, or free ones used under their licence and retextured in Blender. The
  project is non-commercial. Follow `CREDITS.md` and add the row in the same commit as the asset.
- **Places are absurd, surreal versions of themselves, not true to life** (owner, 2026-12-16; the "Silicon Dreams" look).
  Take the city away, keep a few things people would remember, and let each do one impossible thing.
- **On a PC, ordinary first-person controls** (owner, 2026-12-17): the mouse is captured, and things are used through an
  E prompt up close. Nothing there should need click and drag. Phones keep their thumbs.
- `src/audio/score.ts` is a placeholder; no music has been chosen.
- Look values live in `look/bryce.json`. The formulas exist twice (`blender/bryce_look.py`, `src/look/`): change
  both, then `npm run compare`.
- Scenes are built by re-runnable Blender scripts, in background mode. `npm run sornainen`, `npm run hakaniemi` and
  `npm run senaatintori` rewrite `public/scenes/rooms/`, which is committed; `blender/out/` and `blender/data/` aren't.
- The panes' notes and beats (`PANES` in `src/audio/score.ts`) and the train's pace (`blender/sornainen.py`) have to
  agree; `npm test` checks them against the built glTF.
- Real shops get an invented name.
- HSL's live arrivals (`server/`, README "Live arrivals") are optional: without the server nothing else changes, and they
  wait for the beat like everything else. `npm run drive` keeps the server off the feed.
- Before committing: `npm run check`, `npm test`, and after changes to the scene, UI or sound,
  `npm run build` then `npm run drive`.
- Has to stay true: one AudioContext, built on the first gesture; the picture reads the
  audio clock; Reset restores the authored values; every playable object works by keyboard; a step through a doorway shows no cut and
  doesn't change the mix; nobody can fall or get stuck.
