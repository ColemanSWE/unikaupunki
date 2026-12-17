import { Matrix4, Vector3, type Object3D } from 'three'
import { LAP } from '../audio/score'
import { fromBlender } from '../look/sky'

/** The beat a still shows, the same as in the Cycles frames (STILL_BEAT in blender/place.py). */
export const STILL_BEAT = 28

const UP = new Vector3(0, 1, 0)

export interface LineSpec {
  /** Evenly spaced along a closed curve, as one flat list in Blender's axes. */
  points: number[]
  /** How far round the train's front is at even steps of a lap. It ends one whole turn past where it starts. */
  pace: number[]
  /** A car's length and the gap to the next, in metres. */
  length: number
  gap: number
}

/** A closed track, and where each car of the train is on it. The same sums as car_at in blender/place.py. */
export class Line {
  readonly around: number
  private readonly points: Vector3[] = []
  private readonly spec: LineSpec
  private readonly fore = new Vector3()
  private readonly aft = new Vector3()
  private readonly side = new Vector3()
  private readonly top = new Vector3()

  constructor(spec: LineSpec) {
    this.spec = spec
    for (let i = 0; i < spec.points.length; i += 3) {
      this.points.push(fromBlender([spec.points[i], spec.points[i + 1], spec.points[i + 2]]))
    }
    this.around = this.points.length * this.points[0].distanceTo(this.points[1])
  }

  /** How far round the front of the train is at a beat, in metres. */
  front(beat: number): number {
    const { pace } = this.spec
    const lap = (((beat / LAP) % 1) + 1) % 1
    const i = Math.floor(lap * (pace.length - 1))
    const at = lap * (pace.length - 1) - i
    return (pace[i] + (pace[i + 1] - pace[i]) * at) * this.around
  }

  /** Puts a car, counted back from the front, where it is at a beat. */
  place(o: Object3D, car: number, beat: number): void {
    const { length, gap } = this.spec
    const { fore, aft, side, top } = this
    const middle = this.front(beat) - length / 2 - car * (length + gap)
    this.on(middle + 0.35 * length, fore)
    this.on(middle - 0.35 * length, aft)
    o.position.addVectors(fore, aft).divideScalar(2)
    fore.sub(aft).normalize()
    side.crossVectors(fore, UP).normalize()
    top.crossVectors(side, fore)
    o.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(fore, top, side))
  }

  private on(metres: number, to: Vector3): void {
    const { points, around } = this
    const at = (metres / around) * points.length
    const i = Math.floor(at)
    const wrap = (k: number) => points[((k % points.length) + points.length) % points.length]
    to.lerpVectors(wrap(i), wrap(i + 1), at - i)
  }
}
