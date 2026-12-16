/**
 * PLACEHOLDER SCORE. Chords, bells and a pulse made in code, only here to test the disc, the clock and the walk
 * between places. The real composition replaces these numbers and the voices in engine.ts.
 *
 * Every place has its own part, in the same key and on the same clock, so any two can sound together.
 */
export type PlaceName = 'shore' | 'hall'

export interface Part {
  /** Held notes, in Hz, through the filter the disc opens. */
  chord: number[]
  /** One note or rest per half beat. */
  bells: (number | null)[]
}

const D4 = 293.66
const E4 = 329.63
const A4 = 440
const D5 = 587.33
const E5 = 659.26
const FS5 = 739.99
const A5 = 880

export const SCORE = {
  bpm: 66,
  /** The layer that always plays, wherever you are and whatever you do. One note every two beats. */
  pulse: { beats: 2, notes: [73.42, 73.42, 55, 73.42] },
  parts: {
    /** D major ninth, spread wide, and nothing else. */
    shore: { chord: [73.42, 110, 164.81, 220, 277.18, 369.99], bells: [] },
    /** G major seventh over the same D, with bells that take five to the pulse's four. */
    hall: {
      chord: [98, 146.83, 246.94, 369.99, 493.88],
      bells: [D5, null, A4, E5, null, FS5, null, A5, D5, null, E4, null, A4, null, null, D4, null, E5, null, null],
    },
  } satisfies Record<PlaceName, Part> as Record<PlaceName, Part>,
}

const CUTOFF_LOW = 190
const CUTOFF_HIGH = 6200

/** The disc's height (0 to 1) to the chord's filter. Even steps of the disc sound like even steps. */
export const cutoffFor = (disc: number) => CUTOFF_LOW * (CUTOFF_HIGH / CUTOFF_LOW) ** disc

/** Opening the filter adds level as well as brightness; this takes some back so the top isn't just louder. */
export const chordLevelFor = (disc: number) => 0.34 - 0.16 * disc

/** How far from a doorway the place beyond it can be heard, in metres. */
const EARSHOT = 7

/**
 * How loud each place is from where you stand. At a threshold both are equal, so stepping through changes
 * nothing; the change is in the walk up to it and away from it.
 */
export function mixFor(here: PlaceName, doorways: { to: PlaceName; distance: number }[]): Record<PlaceName, number> {
  const mix: Record<PlaceName, number> = { shore: 0, hall: 0 }
  let nearest = 1
  for (const { to, distance } of doorways) {
    if (to === here) continue
    const away = Math.min(distance / EARSHOT, 1)
    nearest = Math.min(nearest, away)
    mix[to] = Math.max(mix[to], Math.cos(((1 + away) * Math.PI) / 4))
  }
  mix[here] = Math.sin(((1 + nearest) * Math.PI) / 4)
  return mix
}
