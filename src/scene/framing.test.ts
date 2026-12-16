import { describe, expect, it } from 'vitest'
import { frame } from './framing'

const spec = { aspect: 16 / 9, keep: { w: 0.5, h: 0.6 } }

/** Pixels per frame-unit across and down must agree, or the picture is stretched. */
const isUndistorted = (f: ReturnType<typeof frame>) =>
  expect(f.width / f.crop.w / (f.height / f.crop.h)).toBeCloseTo(spec.aspect, 6)

describe('frame', () => {
  it('shows the whole frame in a window of its own shape', () => {
    const f = frame(1600, 900, spec)
    expect(f).toMatchObject({ left: 0, top: 0, width: 1600, height: 900 })
    expect(f.crop).toEqual({ x: 0, y: 0, w: 1, h: 1 })
  })

  it('fills a squarer window by cropping the sides evenly', () => {
    const f = frame(1200, 900, spec)
    expect(f.width).toBe(1200)
    expect(f.height).toBeCloseTo(900)
    expect(f.crop.h).toBe(1)
    expect(f.crop.x * 2 + f.crop.w).toBeCloseTo(1)
    isUndistorted(f)
  })

  it('fills a wider window by cropping top and bottom', () => {
    const f = frame(2400, 1000, spec)
    expect(f.width).toBeCloseTo(2400)
    expect(f.crop.w).toBe(1)
    expect(f.crop.h).toBeLessThan(1)
    isUndistorted(f)
  })

  it('letterboxes a phone rather than losing the sides', () => {
    const f = frame(390, 844, spec)
    expect(f.crop.w).toBe(0.5)
    expect(f.width).toBe(390)
    expect(f.height).toBeLessThan(844)
    expect(f.top).toBeCloseTo((844 - f.height) / 2)
    isUndistorted(f)
  })
})
