import { expect, test } from 'vitest'
import { Controls } from './controls'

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
  c.keydown(key('KeyQ'))
  const { forward, right, turn } = c.read(0.1)
  expect([forward, right]).toEqual([1, 1])
  expect(turn).toBeGreaterThan(0)
})
