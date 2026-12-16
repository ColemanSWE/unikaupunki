import { Matrix4, Quaternion, Vector3 } from 'three'

/**
 * One side of a doorway between places. In its own axes the threshold's middle is the origin, Y is up and +Z
 * points at whoever is about to walk in. It only works from that side: from behind it's an empty frame.
 */
export interface Portal {
  pair: string
  /** Index of the place it stands in, and of the one it opens on. */
  place: number
  to: number
  width: number
  height: number
  matrix: Matrix4
  inverse: Matrix4
  /** Its front, in the world. */
  normal: Vector3
  /** The other side, and the move that takes this side's world there. */
  exit: Portal
  through: Matrix4
}

const HALF_TURN = new Matrix4().makeRotationY(Math.PI)

export type PortalSpec = Pick<Portal, 'pair' | 'place' | 'width' | 'height' | 'matrix'>

/** Joins the two sides of each pair. Both must be the same size, or the step through would show. */
export function linkPortals(specs: PortalSpec[]): Portal[] {
  const portals = specs.map((s) => ({
    ...s,
    inverse: s.matrix.clone().invert(),
    normal: new Vector3(0, 0, 1).transformDirection(s.matrix),
  })) as Portal[]
  for (const a of portals) {
    const others = portals.filter((b) => b !== a && b.pair === a.pair)
    if (others.length !== 1) throw new Error(`Portal "${a.pair}" needs exactly two sides`)
    const [b] = others
    if (a.width !== b.width || a.height !== b.height) throw new Error(`Portal "${a.pair}" has sides of different sizes`)
    a.exit = b
    a.to = b.place
    a.through = b.matrix.clone().multiply(HALF_TURN).multiply(a.inverse)
  }
  return portals
}

const a = new Vector3()
const b = new Vector3()

/** Whether going straight from one point to another passes in through the opening. */
export function crosses(portal: Portal, from: Vector3, to: Vector3): boolean {
  a.copy(from).applyMatrix4(portal.inverse)
  b.copy(to).applyMatrix4(portal.inverse)
  if (a.z < 0 || b.z >= 0) return false
  a.lerp(b, a.z / (a.z - b.z))
  return Math.abs(a.x) <= portal.width / 2 && a.y >= 0 && a.y <= portal.height
}

/** From a point to the nearest part of the opening, from either side. */
export function distanceTo(portal: Portal, point: Vector3): number {
  a.copy(point).applyMatrix4(portal.inverse)
  const dx = Math.max(Math.abs(a.x) - portal.width / 2, 0)
  const dy = Math.max(-a.y, a.y - portal.height, 0)
  return Math.hypot(dx, dy, a.z)
}

/** How far a step through turns you, in radians. Portals stand upright, so it's only ever about Y. */
export function turnOf(portal: Portal): number {
  const q = new Quaternion().setFromRotationMatrix(portal.through)
  return 2 * Math.atan2(q.y, q.w)
}
