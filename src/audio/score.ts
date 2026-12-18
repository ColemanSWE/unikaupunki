/**
 * PLACEHOLDER SCORE. Chords, bells and a pulse made in code, only here to test the disc, the clock and the walk
 * between places. The real composition replaces these numbers and the voices in engine.ts.
 *
 * Every place has its own part, in the same key and on the same clock, so any two can sound together.
 */
export type PlaceName = 'sornainen' | 'hakaniemi' | 'senaatintori'

export interface Part {
  /** Held notes, in Hz, through the filter the disc opens. */
  chord: number[]
  /** One note or rest per half beat. */
  bells: (number | null)[]
}

const D4 = 293.66
const E4 = 329.63
const A4 = 440
const E5 = 659.26
const F5 = 698.46

const rest = (n: number): null[] => Array<null>(n).fill(null)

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
    /** Open fifths, high and thin, and the cathedral's bells: A, D and E a bar apart. Still no F. */
    senaatintori: {
      chord: [110, 164.81, 220, 329.63, 440],
      bells: [A4, ...rest(7), D4, ...rest(7), E4, ...rest(7), D4, ...rest(15), A4, ...rest(7), E5, ...rest(15)],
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

/**
 * Hakaniemi's market, as the disc opens it (docs/dream-brief.md, 3). Each sounds once a lap, as loud as the disc is high,
 * so a shut market is quiet. None of them is an F: the fourth pane in Sörnäinen decides the chord, and is heard from here.
 */
export const MARKET = {
  /** The tackle box's trays knock into place one after another, lowest first. */
  trays: [
    { hz: D4, beat: 9 },
    { hz: A4, beat: 10 },
    { hz: E5, beat: 11 },
  ],
  /** The book turns a page. */
  page: 17,
  /** The rule's eight joints click open, one a half beat, from here. As many as the disc has opened. */
  rule: { beat: 25, joints: 8 },
}

/** Below this the market is shut and makes no sound. */
const SHUT = 0.04

/** What the market sounds at this beat, with the disc here: notes for the trays, and how loud each sound is. */
export function marketAt(beat: number, disc: number): { trays: number[]; page: boolean; click: boolean; loudness: number } {
  const at = inLap(beat)
  const on = (b: number) => Math.abs(at - b) < 1e-3
  if (disc < SHUT) return { trays: [], page: false, click: false, loudness: 0 }
  const joint = (at - MARKET.rule.beat) * 2
  return {
    trays: MARKET.trays.filter((t) => on(t.beat)).map((t) => t.hz),
    page: on(MARKET.page),
    click: Math.abs(joint - Math.round(joint)) < 1e-3 && joint >= 0 && joint < Math.ceil(disc * MARKET.rule.joints),
    loudness: disc,
  }
}

/** The kinds of HSL vehicle that can be heard arriving. */
export type Mode = 'tram' | 'bus' | 'metro' | 'ferry'

/** A real vehicle at a real stop in one of the places, as the server tells it (server/hfp.ts). */
export interface Arrival {
  place: PlaceName
  mode: Mode
  /** The line, as on its sign: 9, 55, M2. */
  route: string
  /** When it got there, in milliseconds since 1970. */
  at: number
}

/**
 * The trams and the people went with the rest of the city (docs/dream-brief.md, 5), but you can still hear the city's
 * real vehicles come and go, when they really do, at the stops each place was taken from. None of them is an F.
 */
export const TRANSIT = {
  /** A tram's foot gong, struck twice, half a beat apart. */
  tram: { hz: 587.33, strikes: 2 },
  /** A metro pulling out of the station: its motor climbs from A to E over two beats. */
  metro: { from: 110, to: 164.81, beats: 2 },
  /** The Suomenlinna ferry's horn, D and A together, held for three beats. */
  ferry: { hz: [146.83, 220], beats: 3 },
  /** A bus kneeling at the kerb has no note, only a sigh of air. */
  bus: { beats: 1 },
  /** The same kind of vehicle in the same place is heard at most once a bar, so a busy stop doesn't chatter. */
  gap: 4,
}

/** The beat an arrival is heard on: the next whole one from here. None if the last of its kind was too recent. */
export function arrivalBeat(beat: number, last: number | undefined): number | undefined {
  const on = Math.ceil(beat - 1e-6)
  return last !== undefined && on - last < TRANSIT.gap ? undefined : on
}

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
  const mix: Record<PlaceName, number> = { sornainen: 0, hakaniemi: 0, senaatintori: 0 }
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
