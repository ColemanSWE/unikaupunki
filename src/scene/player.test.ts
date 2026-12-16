import { BoxGeometry, Group, Matrix4, Mesh, Vector3 } from 'three'
import { Octree } from 'three/addons/math/Octree.js'
import { describe, expect, it } from 'vitest'
import { EYE_HEIGHT, Player } from './player'
import { linkPortals } from './portal'

const box = (x: [number, number], y: [number, number], z: [number, number]) => {
  const m = new Mesh(new BoxGeometry(x[1] - x[0], y[1] - y[0], z[1] - z[0]))
  m.position.set((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2)
  return m
}
const octree = (...meshes: Mesh[]) => new Octree().fromGraphNode(new Group().add(...meshes))

const floor = box([-5, 5], [-1, 0], [-5, 5])
const wall = box([-5, 5], [0, 3], [-4, -3.5])
const stairs = Array.from({ length: 10 }, (_, i) => box([3, 5], [-3, -0.17 * (i + 1)], [-5 - 0.3 * (i + 1), -5 - 0.3 * i]))
const landing = box([3, 5], [-3, -1.7], [-12, -8])
const ahead = { forward: 1, right: 0, hurry: false }
const at = (x: number, y: number, z: number, yaw = 0) => ({ place: 0, feet: new Vector3(x, y, z), yaw })

describe('Player', () => {
  it('walks forward, at the same pace whatever the frame rate', () => {
    const ground = [octree(floor)]
    const [smooth, choppy] = [new Player(ground, [], at(0, 0, 4)), new Player(ground, [], at(0, 0, 4))]
    for (let i = 0; i < 120; i++) smooth.walk(1 / 60, ahead)
    for (let i = 0; i < 20; i++) choppy.walk(0.1, ahead)
    expect(smooth.feet.z).toBeLessThan(-1)
    expect(choppy.feet.z).toBeCloseTo(smooth.feet.z, 2)
  })

  it('stops at a wall and slides along it', () => {
    const p = new Player([octree(floor, wall)], [], at(0, 0, -2))
    p.walk(2, ahead)
    expect(p.feet.z).toBeCloseTo(-3.2, 1)
    p.yaw = Math.PI / 4
    p.walk(1, ahead)
    expect(p.feet.x).toBeLessThan(-1)
    expect(p.feet.z).toBeGreaterThan(-3.3)
  })

  it("won't step off an edge", () => {
    const p = new Player([octree(floor)], [], at(0, 0, 4, Math.PI))
    p.walk(3, ahead)
    expect(p.feet.y).toBeCloseTo(0)
    expect(p.feet.z).toBeGreaterThan(4.5)
    expect(p.feet.z).toBeLessThanOrEqual(5)
  })

  it('goes down stairs and back up', () => {
    const p = new Player([octree(floor, ...stairs, landing)], [], at(4, 0, -4))
    p.walk(2.5, ahead)
    expect(p.feet.y).toBeCloseTo(-1.7)
    p.yaw = Math.PI
    p.walk(3, ahead)
    expect(p.feet.y).toBeCloseTo(0)
  })

  it('passes through a portal in one stride, keeping its heading and pace', () => {
    const portals = linkPortals([
      { pair: 'p', place: 0, width: 2, height: 2.7, matrix: new Matrix4().setPosition(0, 0, 0) },
      { pair: 'p', place: 1, width: 2, height: 2.7, matrix: new Matrix4().makeRotationY(Math.PI / 2).setPosition(0, 7, 0) },
    ])
    const p = new Player([octree(floor), octree(box([-5, 5], [6, 7], [-5, 5]))], portals, at(0, 0, 2))
    const passed = p.walk(1.5, ahead)
    expect(passed.map((x) => x.pair)).toEqual(['p'])
    expect(p.place).toBe(1)
    expect(p.feet.y).toBeCloseTo(7)
    expect(p.eye.y).toBeCloseTo(7 + EYE_HEIGHT)
    expect(p.feet.x).toBeGreaterThan(1.5)
    expect(Math.abs(p.feet.z)).toBeLessThan(1e-6)
  })
})
