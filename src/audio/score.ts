/**
 * PLACEHOLDER SCORE. A chord and a low pulse made in code, only here to test the disc and the clock. The real
 * composition replaces these numbers and the voices in engine.ts.
 */
export const SCORE = {
  bpm: 66,
  /** D major ninth, spread wide. Hz. */
  chord: [73.42, 110, 164.81, 220, 277.18, 369.99],
  /** The layer that always plays, whatever the visitor does. One note per step, two beats apart. */
  pulse: { beats: 2, notes: [73.42, 73.42, 55, 73.42] },
}

const CUTOFF_LOW = 190
const CUTOFF_HIGH = 6200

/** The disc's height (0 to 1) to the chord's filter. Even steps of the disc sound like even steps. */
export const cutoffFor = (disc: number) => CUTOFF_LOW * (CUTOFF_HIGH / CUTOFF_LOW) ** disc

/** Opening the filter adds level as well as brightness; this takes some back so the top isn't just louder. */
export const chordLevelFor = (disc: number) => 0.34 - 0.16 * disc
