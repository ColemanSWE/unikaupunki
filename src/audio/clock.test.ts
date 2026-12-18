import { describe, expect, it } from 'vitest'
import { BeatClock, StepScheduler } from './clock'
import { arrivalBeat, chordLevelFor, cutoffFor, flickAt, LAP, marketAt, mixFor, PANES, snapsAt, TRANSIT } from './score'

describe('BeatClock', () => {
  it('converts both ways from a late start', () => {
    const clock = new BeatClock(120, 3)
    expect(clock.beatAt(3)).toBe(0)
    expect(clock.beatAt(4)).toBe(2)
    expect(clock.timeOf(clock.beatAt(7.25))).toBeCloseTo(7.25)
  })
})

describe('StepScheduler', () => {
  const at = (bpm = 60) => new StepScheduler(new BeatClock(bpm, 0), 1)

  it('plays every step exactly once over two minutes of uneven timer calls', () => {
    const s = at(66)
    const steps: number[] = []
    for (let now = 0, i = 0; now < 120; now += 0.02 + (i++ % 5) * 0.01) steps.push(...s.due(now, 0.15).map((d) => d.step))
    expect(steps).toEqual(steps.map((_, i) => i))
    expect(steps.length).toBe(Math.ceil((120.15 * 66) / 60))
  })

  it('drops the steps it slept through', () => {
    const s = at()
    s.due(0, 0.1)
    expect(s.due(10.5, 0.6)).toEqual([{ step: 11, time: 11 }])
  })

  it('never asks for a note in the past', () => {
    const s = at()
    for (const now of [0, 0.4, 5.01, 5.02, 9.99]) for (const { time } of s.due(now, 1.5)) expect(time).toBeGreaterThanOrEqual(now - 1e-5)
  })
})

describe('the disc', () => {
  it('opens the filter evenly by ear', () => {
    expect(cutoffFor(0.5) / cutoffFor(0)).toBeCloseTo(cutoffFor(1) / cutoffFor(0.5))
  })

  it('stays at a level the mix can hold', () => {
    for (const d of [0, 0.5, 1]) expect(chordLevelFor(d)).toBeGreaterThan(0.1)
  })
})

describe('walking between places', () => {
  it('sounds the same on both sides of a threshold', () => {
    const before = mixFor('sornainen', [{ to: 'hakaniemi', distance: 0 }])
    const after = mixFor('hakaniemi', [{ to: 'sornainen', distance: 0 }])
    expect(before.sornainen).toBeCloseTo(after.sornainen)
    expect(before.hakaniemi).toBeCloseTo(after.hakaniemi)
  })

  it('leaves the far place silent out of earshot, at a steady loudness all the way', () => {
    expect(mixFor('sornainen', [{ to: 'hakaniemi', distance: 30 }]).hakaniemi).toBeCloseTo(0)
    for (const distance of [0, 1, 3, 6, 9]) {
      const { sornainen, hakaniemi } = mixFor('sornainen', [{ to: 'hakaniemi', distance }, { to: 'hakaniemi', distance: 20 }])
      expect(sornainen ** 2 + hakaniemi ** 2).toBeCloseTo(1)
    }
  })
})

describe('the awning', () => {
  const snaps = (pulled: boolean) => Array.from({ length: 2 * LAP }, (_, step) => step / 2).filter((beat) => snapsAt(beat, pulled))

  it('snaps once a lap by itself, and every bar while its cord is pulled', () => {
    expect(snaps(false)).toEqual([0])
    expect(snaps(true)).toEqual([0, 4, 8, 12, 16, 20, 24, 28])
  })

  it('shows the snap just as it sounds', () => {
    expect(flickAt(3 * LAP, false)).toBeCloseTo(1)
    expect(flickAt(8, true)).toBeCloseTo(1)
    expect(flickAt(8, false)).toBeLessThan(0.01)
    expect(flickAt(7.9, true)).toBeLessThan(0.01)
  })
})

describe('the market at Hakaniemi', () => {
  const lap = (disc: number) => Array.from({ length: 2 * LAP }, (_, step) => ({ beat: step / 2, ...marketAt(step / 2, disc) }))

  it('is quiet while it is shut', () => {
    expect(lap(0).filter((m) => m.trays.length || m.page || m.click)).toEqual([])
  })

  it('knocks its trays upwards, turns a page, then clicks the rule open', () => {
    const open = lap(1)
    expect(open.filter((m) => m.trays.length).map((m) => [m.beat, m.trays[0]])).toEqual([[9, 293.66], [10, 440], [11, 659.26]])
    expect(open.filter((m) => m.page).map((m) => m.beat)).toEqual([17])
    expect(open.filter((m) => m.click).map((m) => m.beat)).toEqual([25, 25.5, 26, 26.5, 27, 27.5, 28, 28.5])
  })

  it('opens as many joints of the rule as the disc has, and is as loud as the disc is high', () => {
    expect(lap(0.3).filter((m) => m.click)).toHaveLength(3)
    expect(lap(0.3)[18].loudness).toBe(0.3)
  })

  it('leaves F to the fourth pane', () => {
    const f = PANES[3].hz
    for (const disc of [0.2, 0.6, 1]) for (const m of lap(disc)) for (const hz of m.trays) expect(Math.abs(Math.log2(hz / f) % 1)).toBeGreaterThan(0.05)
  })
})

describe('the city\'s vehicles, heard arriving', () => {
  it('come in on the next whole beat', () => {
    expect(arrivalBeat(12.2, undefined)).toBe(13)
    expect(arrivalBeat(13, undefined)).toBe(13)
  })

  it('are heard at most once a bar, of each kind in each place', () => {
    expect(arrivalBeat(14.5, 13)).toBeUndefined()
    expect(arrivalBeat(16.1, 13)).toBe(17)
  })

  it('leave F to the fourth pane', () => {
    const f = PANES[3].hz
    const notes = [TRANSIT.tram.hz, TRANSIT.metro.from, TRANSIT.metro.to, ...TRANSIT.ferry.hz]
    for (const hz of notes) expect(Math.abs(Math.log2(hz / f) % 1)).toBeGreaterThan(0.05)
  })
})
