/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { Object3D, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { levelFor } from '../audio/engine'
import { breathUnder, CARRIAGES, crossingsAt, LAP, PANES, passed } from '../audio/score'
import { Line, STILL_BEAT, type LineSpec } from './line'

describe('the train', () => {
  // A circle 300 m round, in Blender's axes, taken at two speeds.
  const r = 300 / (2 * Math.PI)
  const points = Array.from({ length: 300 }, (_, i) => [r * Math.cos(i / r), r * Math.sin(i / r), 5]).flat()
  const line = new Line({ points, pace: [0, 0.2, 1], length: 13, gap: 1 })
  const car = (n: number, beat: number) => {
    const o = new Object3D()
    line.place(o, n, beat)
    return o
  }

  it('comes back to where it was after a lap, with no jump', () => {
    expect(line.around).toBeCloseTo(300, 0)
    expect(car(0, LAP - 1e-6).position.distanceTo(car(0, 0).position)).toBeLessThan(0.01)
    expect(car(3, STILL_BEAT + LAP).position.distanceTo(car(3, STILL_BEAT).position)).toBeLessThan(0.01)
  })

  it('keeps its cars the same distance apart, however fast it goes', () => {
    for (const beat of [0, 5, 16, 20, 31.9]) {
      const apart = car(0, beat).position.distanceTo(car(1, beat).position)
      expect(Math.abs(apart - 13.9)).toBeLessThan(0.1) // a little under 14, because the line bends
    }
  })

  it('stays upright and faces the way it goes', () => {
    const now = car(0, 10)
    const way = car(0, 10.1).position.sub(now.position).normalize()
    expect(new Vector3(1, 0, 0).applyQuaternion(now.quaternion).dot(way)).toBeGreaterThan(0.99)
    expect(new Vector3(0, 1, 0).applyQuaternion(now.quaternion).y).toBeCloseTo(1)
  })
})

describe('the panes on the square', () => {
  // The model's own numbers, so that the picture and the music can't drift apart.
  const file = readFileSync('public/scenes/rooms/sornainen.glb')
  const { nodes } = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as {
    nodes: { translation: [number, number, number]; extras?: Record<string, unknown> }[]
  }
  const spec = nodes.find((n) => n.extras?.role === 'line')!.extras as unknown as LineSpec
  const line = new Line(spec)
  const pane = (i: number) => new Vector3(...nodes.find((n) => n.extras?.role === 'pane' && n.extras.pane === i)!.translation)
  const nose = (carriage: number, beat: number) => {
    const o = new Object3D()
    line.place(o, carriage, beat)
    return { at: o.position, ahead: new Vector3(1, 0, 0).applyQuaternion(o.quaternion) }
  }

  it('ring just as the front window of a carriage is under them', () => {
    for (const carriage of CARRIAGES.loudness.keys()) {
      for (const [i, { beat }] of PANES.entries()) {
        const { at, ahead } = nose(carriage, beat + carriage * CARRIAGES.beats)
        const past = at.addScaledVector(ahead, spec.length / 2).sub(pane(i)).dot(ahead)
        expect(Math.abs(past), `carriage ${carriage}, pane ${i}`).toBeLessThan(0.15)
      }
    }
  })

  it('each ring once per carriage per lap, on a half beat', () => {
    const rings = Array.from({ length: 2 * LAP }, (_, step) => crossingsAt(step / 2)).flat()
    expect(rings.length).toBe(PANES.length * CARRIAGES.loudness.length)
    expect(crossingsAt(PANES[2].beat + 5 * LAP)).toEqual(crossingsAt(PANES[2].beat))
  })

  it('are pushed hardest as the train arrives, and are still long before the next', () => {
    expect(breathUnder(1, PANES[1].beat)).toBeCloseTo(1)
    expect(breathUnder(1, PANES[1].beat - 0.1)).toBeLessThan(0.01)
  })

  it('notice a beat going by once', () => {
    expect(passed(5.5, 5.4, 5.5)).toBe(true)
    expect(passed(5.5, 5.5, 5.6)).toBe(false)
    expect(passed(5.5, 5.4 + LAP, 5.6 + LAP)).toBe(true)
  })
})

describe('the volume', () => {
  it('is silent at the bottom, never louder than the mix at the top, and rises all the way', () => {
    expect(levelFor(0)).toBe(0)
    expect(levelFor(1)).toBeLessThanOrEqual(1)
    const steps = Array.from({ length: 21 }, (_, i) => levelFor(i / 20))
    expect(steps).toEqual([...steps].sort((a, b) => a - b))
  })
})
