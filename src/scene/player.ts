import { Ray, Vector3 } from 'three'
import { Capsule } from 'three/addons/math/Capsule.js'
import type { Octree } from 'three/addons/math/Octree.js'
import { crosses, turnOf, type Portal } from './portal'

export const EYE_HEIGHT = 1.6
/** Metres a second. Faster than real walking, which feels like wading on a screen. */
const WALK = 5
const HURRY = 8.5
const RADIUS = 0.3
const HEAD = 1.75
/** The tallest step you walk up or down without noticing. Anything deeper is an edge you stop at. */
const STEP = 0.5
const MAX_PITCH = 1.35
const SUBSTEP = 1 / 60

export interface Intent {
  /** -1 to 1, in the direction you face and to your right. */
  forward: number
  right: number
  hurry: boolean
}

export interface Pose {
  place: number
  feet: Vector3
  yaw: number
  pitch?: number
}

/** Someone walking. They can't fall: a step off an edge is a step they don't take. */
export class Player {
  place = 0
  readonly feet = new Vector3()
  /** Where they look from. Lags the feet a little in height, which turns stairs into a slope. */
  readonly eye = new Vector3()
  yaw = 0
  pitch = 0
  private readonly velocity = new Vector3()
  private readonly capsule = new Capsule()
  private readonly colliders: Octree[]
  private readonly portals: Portal[]

  constructor(colliders: Octree[], portals: Portal[], at: Pose) {
    this.colliders = colliders
    this.portals = portals
    this.putAt(at)
  }

  putAt({ place, feet, yaw, pitch = 0 }: Pose): void {
    this.place = place
    this.feet.copy(feet)
    this.eye.copy(feet).setY(feet.y + EYE_HEIGHT)
    this.yaw = yaw
    this.pitch = pitch
    this.velocity.set(0, 0, 0)
  }

  look(turn: number, tilt: number): void {
    this.yaw += turn
    this.pitch = Math.min(Math.max(this.pitch + tilt, -MAX_PITCH), MAX_PITCH)
  }

  /** Returns the portals walked through, in order. */
  walk(seconds: number, intent: Intent): Portal[] {
    const passed: Portal[] = []
    for (let left = seconds; left > 1e-6; left -= SUBSTEP) {
      const portal = this.step(Math.min(left, SUBSTEP), intent)
      if (portal) passed.push(portal)
    }
    return passed
  }

  private step(dt: number, { forward, right, hurry }: Intent): Portal | undefined {
    const { feet, eye, velocity } = this
    const speed = (hurry ? HURRY : WALK) / Math.max(Math.hypot(forward, right), 1)
    const sin = Math.sin(this.yaw)
    const cos = Math.cos(this.yaw)
    const want = new Vector3((right * cos - forward * sin) * speed, 0, (-right * sin - forward * cos) * speed)
    velocity.lerp(want, 1 - Math.exp(-10 * dt))

    const before = feet.clone()
    const dx = velocity.x * dt
    const dz = velocity.z * dt
    // Along an edge, take whichever half of the step stays on the ground.
    if (!this.tryMove(dx, dz) && !this.tryMove(dx, 0) && !this.tryMove(0, dz)) velocity.set(0, 0, 0)

    const from = eye.clone()
    eye.x = feet.x
    eye.z = feet.z
    eye.y += (feet.y + EYE_HEIGHT - eye.y) * (1 - Math.exp(-14 * dt))

    const portal = this.portals.find((p) => p.place === this.place && crosses(p, from, eye))
    if (!portal) return
    const turn = turnOf(portal)
    for (const p of [feet, eye, before]) p.applyMatrix4(portal.through)
    velocity.applyAxisAngle(new Vector3(0, 1, 0), turn)
    this.yaw += turn
    this.place = portal.to
    return portal
  }

  private tryMove(dx: number, dz: number): boolean {
    const { feet, capsule } = this
    const ground = this.colliders[this.place]
    const to = feet.clone()
    to.x += dx
    to.z += dz
    // The body starts above step height, so only real walls stop it.
    capsule.start.set(to.x, to.y + STEP + RADIUS, to.z)
    capsule.end.set(to.x, to.y + HEAD - RADIUS, to.z)
    capsule.radius = RADIUS
    for (let i = 0; i < 4; i++) {
      const hit = ground.capsuleIntersect(capsule)
      if (!hit) break
      const push = hit.normal.setY(0).multiplyScalar(hit.depth)
      capsule.translate(push)
    }
    to.x = capsule.start.x
    to.z = capsule.start.z
    const below = ground.rayIntersect(new Ray(new Vector3(to.x, to.y + STEP, to.z), new Vector3(0, -1, 0)))
    if (!below || below.distance > 2 * STEP) return false
    to.y = below.position.y
    feet.copy(to)
    return true
  }
}
