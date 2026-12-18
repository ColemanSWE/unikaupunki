/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { Matrix4, Quaternion, Vector3 } from 'three'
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

/** The doorways in a built place that lead back into the same place, linked. */
function doorwaysInto(name: string) {
  const file = readFileSync(`public/scenes/rooms/${name}.glb`)
  const { nodes } = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as {
    nodes: { translation?: [number, number, number]; rotation?: [number, number, number, number]; extras?: Record<string, unknown> }[]
  }
  const sides = nodes.filter((n) => n.extras?.role === 'portal')
  const portals = linkPortals(
    sides
      .filter((n) => sides.filter((m) => m.extras!.pair === n.extras!.pair).length === 2)
      .map((n) => ({
        pair: n.extras!.pair as string,
        place: 0,
        width: n.extras!.width as number,
        height: n.extras!.height as number,
        matrix: new Matrix4().compose(new Vector3(...n.translation!), new Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new Vector3(1, 1, 1)),
      })),
  )
  /** The side of a pair you walk into, found by where it stands, as x and y in Blender. */
  const into = (pair: string, x: number, y: number) =>
    portals.find((p) => p.pair === pair && Math.hypot(p.matrix.elements[12] - x, -p.matrix.elements[14] - y) < 0.6)!
  const carried = (portal: ReturnType<typeof into>) => {
    const at = new Vector3().setFromMatrixPosition(portal.matrix)
    return new Vector3().setFromMatrixPosition(portal.exit.matrix).sub(at)
  }
  return { portals, into, carried }
}

describe("Hakaniemi's doorways into itself", () => {
  const { portals, into, carried } = doorwaysInto('hakaniemi')

  it('none turns you round', () => {
    for (const p of portals) expect(Math.abs(Math.sin(turnOf(p)))).toBeLessThan(1e-6)
  })

  it("take you up from the hall's bottom drawer onto its roof, nine metres up", () => {
    const up = carried(into('hall', -12, 16.4))
    expect(up.y).toBeCloseTo(9)
  })

  it('bring you back 26 m along the bridge from its far shelter, on the level', () => {
    const back = carried(into('bridge', 0, 88))
    expect([back.x, back.y, -back.z]).toEqual([0, 0, -26].map((v) => expect.closeTo(v, 5)))
  })

  it('take you out of the book across the water to the stall, on the level', () => {
    expect(carried(into('book', -13.8, 54)).y).toBeCloseTo(0)
  })
})

describe("Senaatintori's steps", () => {
  const { portals, into, carried } = doorwaysInto('senaatintori')

  it('go down through the sea to a door that opens out of the cathedral, facing down them again', () => {
    for (const p of portals) expect(Math.abs(Math.sin(turnOf(p)))).toBeLessThan(1e-6)
    const up = carried(into('steps', 0, -25.5))
    expect(up.y).toBeCloseTo(7.48 + 10.2)
    expect(-up.z).toBeGreaterThan(40)
  })

  it("and the Old Market Hall's door opens into a hall five times as long, out of sight under the sea", () => {
    expect(portals).toHaveLength(4)
    expect(carried(into('oldhall', 9, -81.48)).y).toBeCloseTo(-40 - 0.12)
  })
})
