import { Matrix4, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { crosses, distanceTo, linkPortals, turnOf } from './portal'

const side = (place: number, x: number, y: number, z: number, yaw: number, pair = 'p') => ({
  pair,
  place,
  width: 2,
  height: 3,
  matrix: new Matrix4().makeRotationY(yaw).setPosition(x, y, z),
})
const near = (v: Vector3, x: number, y: number, z: number) =>
  expect(v.distanceTo(new Vector3(x, y, z)), v.toArray().join()).toBeLessThan(1e-9)

// One side faces +Z down a stairwell at y -3; the other faces +X on a roof at y 10.
const [low, high] = linkPortals([side(0, 5, -3, 0, 0), side(1, 0, 10, 0, Math.PI / 2)])

describe('portals', () => {
  it('puts someone who walks in on the far side, walking out', () => {
    near(new Vector3(5, -3, 0).applyMatrix4(low.through), 0, 10, 0)
    near(new Vector3(5, -3, -1).applyMatrix4(low.through), 1, 10, 0)
    near(new Vector3(0, 0, -1).transformDirection(low.through), 1, 0, 0)
  })

  it('brings you back unchanged if you turn round', () => {
    const p = new Vector3(5.4, -1.4, -0.3)
    near(p.clone().applyMatrix4(low.through).applyMatrix4(high.through), p.x, p.y, p.z)
    expect(Math.cos(turnOf(low) + turnOf(high))).toBeCloseTo(1)
  })

  it('turns you by the angle between the sides', () => {
    const facing = new Vector3(0, 0, -1).applyAxisAngle(new Vector3(0, 1, 0), turnOf(low))
    near(facing, 1, 0, 0)
  })

  it('opens only from the front and only inside the frame', () => {
    const go = (x: number, y: number, z0: number, z1: number) => crosses(low, new Vector3(x, y, z0), new Vector3(x, y, z1))
    expect(go(5, -1.4, 0.1, -0.1)).toBe(true)
    expect(go(5, -1.4, -0.1, 0.1)).toBe(false)
    expect(go(6.1, -1.4, 0.1, -0.1)).toBe(false)
    expect(go(5, 0.1, 0.1, -0.1)).toBe(false)
    expect(go(5, -1.4, 0.3, 0.1)).toBe(false)
  })

  it('leaves you out of reach of the door you came in by', () => {
    const at = new Vector3(5, -1.4, -0.01).applyMatrix4(low.through)
    const on = new Vector3(5, -1.4, -0.2).applyMatrix4(low.through)
    expect(crosses(high, at, on)).toBe(false)
  })

  it('measures the same distance to the doorway on both sides of it', () => {
    const p = new Vector3(5.2, -1.4, -0.4)
    expect(distanceTo(low, p)).toBeCloseTo(distanceTo(high, p.clone().applyMatrix4(low.through)))
    expect(distanceTo(low, new Vector3(9, -1, 4))).toBeCloseTo(5)
  })

  it('refuses a pair that cannot match up', () => {
    expect(() => linkPortals([side(0, 0, 0, 0, 0)])).toThrow()
    expect(() => linkPortals([side(0, 0, 0, 0, 0), { ...side(1, 0, 0, 0, 0), width: 3 }])).toThrow()
  })
})
