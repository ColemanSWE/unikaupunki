import type { Intent } from './player'

const TURN_PER_PIXEL = 0.0042
/** With the mouse captured, when it has the whole desk to move on. */
export const MOUSE_TURN = 0.0022
/**
 * Chromium on Windows now and then reports one great leap that the mouse never made. A hand speeds up over several
 * events, so a leap this many pixels long, and this many times the move before it, isn't one.
 */
const LEAP = 200
const LEAP_TIMES = 8
const TURN_SPEED = 1.9
const STICK_REACH = 46
/** A touch that lands here, left of the middle and below the top third, is for walking. */
const STICK_WIDTH = 0.45
const STICK_TOP = 0.35

const WALK_KEYS: Record<string, [forward: number, right: number, turn: number]> = {
  KeyW: [1, 0, 0],
  KeyS: [-1, 0, 0],
  KeyA: [0, -1, 0],
  KeyD: [0, 1, 0],
  ArrowUp: [1, 0, 0],
  ArrowDown: [-1, 0, 0],
  ArrowLeft: [0, 0, 1],
  ArrowRight: [0, 0, -1],
}

export interface Stick {
  left: number
  top: number
  x: number
  y: number
}

/**
 * Turns keys, mouse and fingers into walking and looking. A captured mouse looks round just by moving. Otherwise each
 * pointer has one job from the moment it lands: the stick, or looking round by dragging.
 */
export class Controls {
  stick: Stick | undefined
  onstick: (stick: Stick | undefined) => void = () => {}
  private readonly held = new Set<string>()
  private stickPointer: number | undefined
  private look: { pointer: number; x: number; y: number } | undefined
  private captured = false
  private lastMove = 0
  private turned = 0
  private tilted = 0

  keydown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (!(e.code in WALK_KEYS) && !e.code.startsWith('Shift')) return
    // Arrows on the disc's slider move the disc.
    if (e.code.startsWith('Arrow') && e.target instanceof HTMLInputElement) return
    this.held.add(e.code)
    if (e.code.startsWith('Arrow')) e.preventDefault()
  }

  keyup(e: KeyboardEvent): void {
    this.held.delete(e.code)
  }

  /** Lets go of everything, for when the window loses focus mid-stride. */
  release(): void {
    this.held.clear()
    this.look = undefined
    this.stickPointer = undefined
    this.setStick(undefined)
  }

  /** Whether the browser has given us the mouse (pointer lock). */
  capture(on: boolean): void {
    this.captured = on
    this.lastMove = 0
    this.look = undefined
  }

  pointerdown(e: PointerEvent): void {
    const forStick = e.clientX < innerWidth * STICK_WIDTH && e.clientY > innerHeight * STICK_TOP
    if (e.pointerType === 'touch' && forStick && this.stickPointer === undefined) {
      this.stickPointer = e.pointerId
      this.setStick({ left: e.clientX, top: e.clientY, x: 0, y: 0 })
    } else if (!this.look) {
      this.look = { pointer: e.pointerId, x: e.clientX, y: e.clientY }
    }
  }

  pointermove(e: PointerEvent): void {
    if (this.captured && e.pointerType === 'mouse') {
      const move = Math.hypot(e.movementX, e.movementY)
      const leapt = move > LEAP && move > LEAP_TIMES * this.lastMove
      this.lastMove = move // even after a leap, so that a real flick only ever loses its first event
      if (leapt) return
      // Your head follows the mouse: right is right, and up is up.
      this.turned -= e.movementX * MOUSE_TURN
      this.tilted -= e.movementY * MOUSE_TURN
    } else if (e.pointerId === this.stickPointer && this.stick) {
      const x = e.clientX - this.stick.left
      const y = e.clientY - this.stick.top
      const k = Math.min(STICK_REACH / Math.max(Math.hypot(x, y), 1), 1)
      this.setStick({ ...this.stick, x: x * k, y: y * k })
    } else if (e.pointerId === this.look?.pointer) {
      // The picture follows the pointer, as if you'd taken hold of it.
      this.turned += (e.clientX - this.look.x) * TURN_PER_PIXEL
      this.tilted += (e.clientY - this.look.y) * TURN_PER_PIXEL
      Object.assign(this.look, { x: e.clientX, y: e.clientY })
    }
  }

  pointerup(e: PointerEvent): void {
    if (e.pointerId === this.look?.pointer) this.look = undefined
    if (e.pointerId !== this.stickPointer) return
    this.stickPointer = undefined
    this.setStick(undefined)
  }

  /** What has been asked for since the last call. */
  read(seconds: number): Intent & { turn: number; tilt: number } {
    let forward = 0
    let right = 0
    let turning = 0
    const turned = this.turned
    const tilt = this.tilted
    this.turned = this.tilted = 0
    let hurry = false
    for (const code of this.held) {
      const [f, r, t] = WALK_KEYS[code] ?? [0, 0, 0]
      // Oldest first, so the newest key wins. Adding them up would stop you dead whenever the next key goes down
      // before the last one is up, which is how people change direction.
      forward = f || forward
      right = r || right
      turning = t || turning
      hurry ||= code.startsWith('Shift')
    }
    if (this.stick) {
      forward -= this.stick.y / STICK_REACH
      right += this.stick.x / STICK_REACH
    }
    const clamp = (n: number) => Math.min(Math.max(n, -1), 1)
    return { forward: clamp(forward), right: clamp(right), hurry, turn: turned + turning * TURN_SPEED * seconds, tilt }
  }

  private setStick(stick: Stick | undefined): void {
    this.stick = stick
    this.onstick(stick)
  }
}
