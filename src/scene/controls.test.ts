import { describe, expect, test, vi } from 'vitest'
import { Controls, MOUSE_TURN } from './controls'

vi.stubGlobal('HTMLInputElement', class {}) // the tests run outside a browser

const key = (code: string) => ({ code, preventDefault() {} }) as unknown as KeyboardEvent

test('the newest direction wins, and the older one comes back when it is let go', () => {
  const c = new Controls()
  c.keydown(key('KeyA'))
  c.keydown(key('KeyD'))
  expect(c.read(0.1).right).toBe(1)
  c.keydown(key('KeyA')) // the keyboard repeating a held key isn't a new press
  expect(c.read(0.1).right).toBe(1)
  c.keyup(key('KeyD'))
  expect(c.read(0.1).right).toBe(-1)
  c.keyup(key('KeyA'))
  expect(c.read(0.1).right).toBe(0)
})

test('directions on different axes combine', () => {
  const c = new Controls()
  c.keydown(key('KeyW'))
  c.keydown(key('KeyD'))
  c.keydown(key('ArrowLeft'))
  const { forward, right, turn } = c.read(0.1)
  expect([forward, right]).toEqual([1, 1])
  expect(turn).toBeGreaterThan(0)
})

test('a captured mouse turns your head the way it moves, with no button down', () => {
  const c = new Controls()
  const move = { pointerType: 'mouse', pointerId: 1, movementX: 100, movementY: -50 } as PointerEvent
  c.pointermove(move)
  expect(c.read(0.1)).toMatchObject({ turn: 0, tilt: 0 })
  c.capture(true)
  c.pointermove(move)
  const { turn, tilt } = c.read(0.1)
  expect(turn).toBeLessThan(0) // to the right
  expect(tilt).toBeGreaterThan(0) // up
})

describe('a leap the mouse never made', () => {
  const after = (...moves: number[]) => {
    const c = new Controls()
    c.capture(true)
    for (const movementX of moves) c.pointermove({ pointerType: 'mouse', pointerId: 1, movementX, movementY: 0 } as PointerEvent)
    return -c.read(0.1).turn / MOUSE_TURN
  }

  test('is ignored, in either direction, and what comes round it is not', () => {
    expect(after(4, 6, 900, 5, 3)).toBeCloseTo(18)
    expect(after(4, -700, 5)).toBeCloseTo(9)
    expect(after(640, 2)).toBeCloseTo(2) // as the mouse is captured
  })

  test("isn't mistaken for a quick flick, which speeds up", () => {
    expect(after(10, 60, 220, 400, 380, 90)).toBeCloseTo(1160)
  })
})
