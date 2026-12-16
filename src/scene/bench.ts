import type { SceneSpec } from './view'

/** The placeholder scene from blender/bench.py. A chosen location gets its own spec beside this one. */
export const BENCH: SceneSpec & { authored: { disc: number } } = {
  url: 'scenes/bench',
  sky: 'whiteNight',
  frame: { aspect: 16 / 9, keep: { w: 0.5, h: 0.6 } },
  /** Where the piece starts, and what Reset goes back to. */
  authored: { disc: 0.3 },
}
