/**
 * PLACEHOLDER SCORE. Chords, bells and a pulse made in code, only here to test the disc, the clock and the walk
 * between places. The real composition replaces these numbers and the voices in engine.ts.
 *
 * Every place has its own part, in the same key and on the same clock, so any two can sound together.
 */
export type PlaceName = 'sornainen' | 'hakaniemi' | 'hall'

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
const F5 = 698.46
const G5 = 783.99
const A5 = 880

/** The train is back where it started after this many beats: eight bars. The same as LAP in blender/place.py. */
export const LAP = 32

/**
 * The glass panes that open, in the train's direction, from Codex's study of the square (docs/scene-studies.md).
 * beat is when in its lap the front window crosses. blender/sornainen.py times the train to match.
 */
export const PANES = [
  { note: 'D', hz: D4, beat: 4 },
  { note: 'A', hz: A4, beat: 5.5 },
  { note: 'E', hz: E5, beat: 7 },
  { note: 'F', hz: F5, beat: 8 },
]
/** The pane that lifts by itself the first time a train comes, to show that they do. */
export const INVITED = 1
/** The first three carriages ring the panes, this many beats apart and each fainter than the last. */
export const CARRIAGES = { beats: 3, loudness: [1, 0.5, 0.28] }

export const SCORE = {
  bpm: 66,
  /** The layer that always plays, wherever you are and whatever you do. One note every two beats. */
  pulse: { beats: 2, notes: [73.42, 73.42, 55, 73.42] },
  parts: {
    /** D, A and E, spread wide. Neither major nor minor, so that the fourth pane's F can decide. */
    sornainen: { chord: [73.42, 110, 164.81, 220, D4, E4], bells: [] },
    /** The lantern's hum: D and A, low down, and nothing that would settle the square's chord for it. */
    hakaniemi: { chord: [73.42, 110, 146.83, 220], bells: [] },
    /** G major over the same D, with bells that take five to the pulse's four. No F sharp, because of that F. */
    hall: {
      chord: [98, 146.83, 246.94, 392, 493.88],
      bells: [D5, null, A4, E5, null, G5, null, A5, D5, null, E4, null, A4, null, null, D4, null, E5, null, null],
    },
  } satisfies Record<PlaceName, Part> as Record<PlaceName, Part>,
}

const CUTOFF_LOW = 190
const CUTOFF_HIGH = 6200

/** The disc's height (0 to 1) to the chord's filter. Even steps of the disc sound like even steps. */
export const cutoffFor = (disc: number) => CUTOFF_LOW * (CUTOFF_HIGH / CUTOFF_LOW) ** disc

/** Opening the filter adds level as well as brightness; this takes some back so the top isn't just louder. */
export const chordLevelFor = (disc: number) => 0.34 - 0.16 * disc

const inLap = (beat: number) => ((beat % LAP) + LAP) % LAP

/** Which panes a carriage's front window is crossing at this beat, if any, and how loudly they'd ring. */
export function crossingsAt(beat: number): { pane: number; carriage: number; loudness: number }[] {
  return CARRIAGES.loudness.flatMap((loudness, carriage) =>
    PANES.flatMap((p, pane) =>
      Math.abs(inLap(beat) - inLap(p.beat + carriage * CARRIAGES.beats)) < 1e-3 ? [{ pane, carriage, loudness }] : [],
    ),
  )
}

/** The puff of air that lifts an open pane a little further as a carriage goes under it, 0 to 1. */
export function breathUnder(pane: number, beat: number): number {
  return Math.max(
    ...CARRIAGES.loudness.map((l, k) => l * Math.exp(-3 * inLap(beat - PANES[pane].beat - k * CARRIAGES.beats))),
  )
}

/** The awning at Hakaniemi snaps once a lap, as the market takes a breath, and every bar while its cord holds it open. */
const SNAPS = { alone: LAP, pulled: 4 }
const snapEvery = (pulled: boolean) => (pulled ? SNAPS.pulled : SNAPS.alone)

export const snapsAt = (beat: number, pulled: boolean) => inLap(beat) % snapEvery(pulled) < 1e-3

/** How far the snap still has the awning pushed out, 0 to 1. */
export const flickAt = (beat: number, pulled: boolean) => Math.exp(-2.5 * (inLap(beat) % snapEvery(pulled)))

/** Whether a beat that comes round once a lap went by between two moments. */
export const passed = (beat: number, from: number, to: number) =>
  Math.floor((to - beat) / LAP) > Math.floor((from - beat) / LAP)

/** How far from a doorway the place beyond it can be heard, in metres. */
const EARSHOT = 7

/**
 * How loud each place is from where you stand. At a threshold both are equal, so stepping through changes
 * nothing; the change is in the walk up to it and away from it.
 */
export function mixFor(here: PlaceName, doorways: { to: PlaceName; distance: number }[]): Record<PlaceName, number> {
  const mix: Record<PlaceName, number> = { sornainen: 0, hakaniemi: 0, hall: 0 }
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
