import { describe, expect, it } from 'vitest'
import { BeatClock, StepScheduler } from './clock'
import { chordLevelFor, cutoffFor, flickAt, LAP, mixFor, snapsAt } from './score'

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
    const before = mixFor('sornainen', [{ to: 'hall', distance: 0 }])
    const after = mixFor('hall', [{ to: 'sornainen', distance: 0 }])
    expect(before.sornainen).toBeCloseTo(after.sornainen)
    expect(before.hall).toBeCloseTo(after.hall)
  })

  it('leaves the far place silent out of earshot, at a steady loudness all the way', () => {
    expect(mixFor('sornainen', [{ to: 'hall', distance: 30 }]).hall).toBeCloseTo(0)
    for (const distance of [0, 1, 3, 6, 9]) {
      const { sornainen, hall } = mixFor('sornainen', [{ to: 'hall', distance }, { to: 'hall', distance: 20 }])
      expect(sornainen ** 2 + hall ** 2).toBeCloseTo(1)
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
