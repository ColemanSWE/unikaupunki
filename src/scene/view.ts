import {
  AlwaysDepth,
  BasicShadowMap,
  Color,
  DecrementStencilOp,
  DepthStencilFormat,
  DepthTexture,
  EqualStencilFunc,
  HalfFloatType,
  IncrementStencilOp,
  KeepStencilOp,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Ray,
  Raycaster,
  Scene,
  ShaderMaterial,
  UnsignedInt248Type,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
  type Material,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Place, type Played } from './place'
import type { Player } from './player'
import { linkPortals, type Portal } from './portal'
import type { PlaceSpec } from './rooms'

/** Doorways seen through doorways. Past this, an opening is filled with the far sky's haze. */
const MAX_DEPTH = 2
/** Vertical, in degrees; the same as FOV in blender/rooms.py. A tall window gets more, to keep some width. */
const FOV = 55
const MIN_WIDTH_FOV = 52
const MAX_FOV = 82
const NEAR = 0.03
const FAR = 4000
/** This close to a threshold, its surface is drawn this much further in, so the near plane can't cut it. */
const THRESHOLD = 0.25
/** The disc's cube map is redrawn when the band has changed this much, not on every frame of a pulse. */
const BAND_STEP = 0.08

/** How close you have to be to take hold of the disc, from its middle, and of a pane, from its edge. In metres. */
const DISC_REACH = 4
const PANE_REACH = 2.5
const CORD_REACH = 3
/** How far off the middle of the view they can be, as a share of its height. The disc's lets you face it without aiming. */
const DISC_AIM = 0.18
const PANE_AIM = 0.04
const CORD_AIM = 0.16
/** The handle's size, with a little room round it, in metres. */
const HANDLE = 0.2

/** Something that can be played: the disc, the awning's cord, or a pane by number. */
export type Playable = 'disc' | 'cord' | number

/** How far along loading is once every file is here, and once every place is built. The rest is the shaders. */
const DOWNLOADED = 0.6
const BUILT = 0.9

/** This browser can't draw the city at all, so trying again won't help. */
export class NoGraphics extends Error {}

/** Part of the window, in CSS pixels. */
export interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

const NOWHERE = new Plane(new Vector3(0, 1, 0), 1e6)
/** Where a doorway is looked for: its corners, the middles of its sides, and its middle, all a little way in. */
/** The share of the picture below which a doorway's water goes without its own reflection. */
const SMALL_DOOR = 0.03
const SPOTS = [0.05, 0.5, 0.95].flatMap((u) => [0.05, 0.5, 0.95].map((v) => [u, v]))

/** A place seen from somewhere: by the visitor, or through a doorway. */
interface Sight {
  place: Place
  camera: PerspectiveCamera
  /** Hides what stands between the camera and the doorway it looks through. */
  clip: Plane
  /** In a reflection, hides what's under the surface. */
  above: Plane
  /** The part of the screen it can show in, as x and y from -1 to 1: left, bottom, right, top. */
  rect: Vector4
  reflection?: Reflection
  doors: { portal: Portal; beyond?: Sight }[]
}

interface Reflection {
  target: WebGLRenderTarget
  camera: PerspectiveCamera
  matrix: Matrix4
}

export class View {
  readonly places: Place[]
  readonly portals: Portal[]
  private readonly renderer: WebGLRenderer
  private readonly camera = new PerspectiveCamera(FOV, 1, NEAR, FAR)
  private readonly reflections: Reflection[]
  private readonly shadowPass = new WebGLRenderTarget(1, 1)
  private readonly raycaster = new Raycaster()
  private readonly doorway = new Scene()
  private readonly door = new Mesh<PlaneGeometry, Material>(new PlaneGeometry(1, 1))
  private readonly paint = doorMaterials()
  /** Sees nothing, so drawing with it only makes the shadows. */
  private readonly blind = new PerspectiveCamera(1, 1, 0.001, 0.002)
  /** How things stood when each place's shadows and the disc's reflections were last drawn, and the band then. */
  private readonly drawn: { shadows: string; mirrored: string; band: number; shadowsNext: boolean }[]
  private size = { width: 1, height: 1, ratio: 1 }
  /** For tests: fill every doorway with flat colour, as the Cycles frames do. */
  flatPortals = false

  private constructor(renderer: WebGLRenderer, places: Place[]) {
    this.renderer = renderer
    this.places = places
    this.portals = linkPortals(places.flatMap((p) => p.portals))
    this.drawn = places.map(() => ({ shadows: '', mirrored: '', band: NaN, shadowsNext: true }))
    this.blind.position.y = 1e5
    this.blind.updateMatrixWorld()
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = BasicShadowMap
    renderer.autoClear = false
    renderer.setClearColor(0, 0)
    // One for the place you're in, and one for each doorway you might see from it.
    // Not multisampled: Three resolves the whole picture again after every draw into it, 30 ms a frame on a Retina
    // screen (M4), and the result looked no different.
    this.reflections = [0, 1, 2].map(() => ({
      target: new WebGLRenderTarget(1, 1, {
        type: HalfFloatType,
        stencilBuffer: true,
        depthTexture: new DepthTexture(1, 1, UnsignedInt248Type, undefined, undefined, undefined, undefined, undefined, undefined, DepthStencilFormat),
      }),
      camera: fixedCamera(),
      matrix: new Matrix4(),
    }))
    this.door.matrixAutoUpdate = false
    this.door.frustumCulled = false
    this.doorway.add(this.door)
  }

  /** onprogress hears how much is done, from 0 to 1. It only ever goes up. */
  static async load(canvas: HTMLCanvasElement, specs: PlaceSpec[], onprogress: (done: number) => void): Promise<View> {
    let renderer: WebGLRenderer
    try {
      renderer = new WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' })
    } catch (cause) {
      throw new NoGraphics('WebGL is unavailable', { cause })
    }
    const loader = new GLTFLoader()
    const arrived = specs.map(() => 0)
    const report = () => onprogress(DOWNLOADED * (arrived.reduce((a, b) => a + b) / specs.length))
    const roots = await Promise.all(
      specs.map(async (s, i) => {
        const gltf = await loader.loadAsync(s.url, ({ loaded, total }) => {
          // A compressing host doesn't say how long a file is. Then it counts once it's here.
          if (total) arrived[i] = Math.max(arrived[i], Math.min(loaded / total, 1))
          report()
        })
        arrived[i] = 1
        report()
        return gltf.scene
      }),
    )
    const places: Place[] = []
    for (const [i, root] of roots.entries()) {
      await painted() // building one blocks the page, so show how far it got first
      places.push(new Place(renderer, i, root, specs[i].sky))
      onprogress(DOWNLOADED + (BUILT - DOWNLOADED) * ((i + 1) / roots.length))
    }
    await painted()
    const view = new View(renderer, places)
    // Compile with the clipping every real draw uses, or each program would be built twice.
    renderer.clippingPlanes = [NOWHERE, NOWHERE]
    await Promise.all(view.places.map((p) => renderer.compileAsync(p.scene, view.camera)))
    return view
  }

  resize(width: number, height: number, ratio: number): void {
    this.size = { width, height, ratio }
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(width, height)
    const aspect = width / height
    const tall = (2 * Math.atan(Math.tan((MIN_WIDTH_FOV * Math.PI) / 360) / aspect) * 180) / Math.PI
    this.camera.aspect = aspect
    this.camera.fov = Math.min(Math.max(FOV, tall), MAX_FOV)
    this.camera.updateProjectionMatrix()
    this.reflections.forEach(({ target }, i) => {
      // On a dense screen one pixel per CSS pixel is plenty for a reflection.
      const scale = i === 0 ? Math.min(ratio, 1) : ratio / 2
      target.setSize(Math.ceil(width * scale), Math.ceil(height * scale))
    })
  }

  render(player: Player, played: Played): void {
    const { renderer, camera } = this
    const { disc, awning, band } = played
    camera.position.copy(player.eye)
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ')
    camera.updateMatrixWorld()

    for (const place of this.places) place.setPlayed(played)
    const sight = this.lookFrom(this.places[player.place], camera, NOWHERE, new Vector4(-1, -1, 1, 1), 0)
    // There are only so many reflections, and each costs as much as the place itself. The doorways that fill most of the
    // picture get them, so that the one you're stepping through always has one; one too small to notice gets none.
    const size = ({ rect }: Sight) => ((rect.z - rect.x) * (rect.w - rect.y)) / 4
    const doors = sight.doors
      .flatMap((d) => d.beyond ?? [])
      .filter((s) => size(s) > SMALL_DOOR)
      .sort((a, b) => size(b) - size(a))
    const sights = [sight, ...doors]
    for (const place of new Set(sights.map((s) => s.place))) this.drawSurroundings(place, `${disc} ${place.cord ? awning : 0}`, band)
    sights.slice(0, this.reflections.length).forEach((s, i) => this.drawReflection(s, this.reflections[i], i === 0))

    renderer.setRenderTarget(null)
    renderer.clear()
    this.drawSight(sight, 0)
    renderer.setScissorTest(false)
  }

  /** What you could take hold of from where you stand: whatever you're looking at, if it's within reach. */
  inReach(player: Player): Playable | undefined {
    const { width, height } = this.size
    const [x, y] = [width / 2, height / 2]
    if (this.discInReach(player) && this.isOnDisc(player, x, y, height * DISC_AIM)) return 'disc'
    const { cord } = this.places[player.place]
    if (cord && Math.hypot(cord.position.x - player.eye.x, cord.position.z - player.eye.z) < CORD_REACH && this.isOnCord(player, x, y, height * CORD_AIM)) return 'cord'
    const near = this.places[player.place].panes.map(({ group, width, depth }) => {
      const p = group.worldToLocal(player.feet.clone())
      return Math.hypot(Math.max(Math.abs(p.x) - width / 2, 0), Math.max(p.z, -depth - p.z, 0)) < PANE_REACH
    })
    if (!near.includes(true)) return
    const pane = this.paneAt(player, x, y, height * PANE_AIM)
    return pane !== undefined && near[pane] ? pane : undefined
  }

  discInReach(player: Player): boolean {
    return this.toDisc(player) < DISC_REACH
  }

  /** Where your gaze meets the disc's upright path, on the disc's own scale: 0 is the bottom of its travel, 1 the top. */
  gazeOnDisc(player: Player): number {
    const [lo, hi] = this.places[player.place].travel
    return (player.eye.y + Math.tan(player.pitch) * Math.max(this.toDisc(player), 1) - lo) / (hi - lo)
  }

  private toDisc({ place, eye }: Player): number {
    const { position } = this.places[place].disc
    return Math.hypot(position.x - eye.x, position.z - eye.z)
  }

  /** Whether a point in the window, in CSS pixels, is on the disc. slack widens it, for fingers. */
  isOnDisc(player: Player, x: number, y: number, slack = 0): boolean {
    const place = this.places[player.place]
    const rect = this.discRect(player)
    if (!rect) return false
    if (x < rect.left - slack || x > rect.right + slack || y < rect.top - slack || y > rect.bottom + slack) return false
    // Whatever is nearest at the disc's middle, or at the pointer, has to be the disc: not a pillar, not a doorway.
    const points = [[x, y], [(rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2]]
    return points.some(([px, py], i) => {
      if (i === 1 && slack === 0) return false
      const { width, height } = this.size
      this.raycaster.setFromCamera(new Vector2((px / width) * 2 - 1, 1 - (py / height) * 2), this.camera)
      const hit = this.raycaster.intersectObject(place.disc)[0]
      if (!hit) return false
      const { ray } = this.raycaster
      const wall = place.colliders.rayIntersect(ray)
      if (wall && wall.distance < hit.distance) return false
      return !this.portals.some((p) => p.place === player.place && blocks(p, ray.origin, ray.direction, hit.distance))
    })
  }

  /** The disc's bounds in the window in CSS pixels, or nothing if it's behind you. */
  discRect(player: Player): Rect | undefined {
    const { disc } = this.places[player.place]
    if (!disc.geometry.boundingBox) disc.geometry.computeBoundingBox()
    const { min, max } = disc.geometry.boundingBox!
    const out = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
    // The disc is round, so its width is the same from anywhere: measure it square to the camera.
    const side = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).multiplyScalar(max.x)
    for (const s of [-1, 1]) {
      for (const y of [min.y, max.y]) {
        const p = this.toWindow(disc.position.clone().addScaledVector(side, s).setY(disc.position.y + y))
        if (!p) return
        out.left = Math.min(out.left, p.x)
        out.right = Math.max(out.right, p.x)
        out.top = Math.min(out.top, p.y)
        out.bottom = Math.max(out.bottom, p.y)
      }
    }
    return out
  }

  /** The pane at a point in the window, in CSS pixels. slack widens them, since from far off they're very flat. */
  paneAt(player: Player, x: number, y: number, slack = 0): number | undefined {
    const place = this.places[player.place]
    const { width, height } = this.size
    const at = new Vector2(x, y)
    const found = place.panes
      .map((pane, i) => {
        this.raycaster.setFromCamera(new Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), this.camera)
        // Close by, a pane can reach behind you, where it has no place in the window. So follow the pointer to it.
        const ray = this.raycaster.ray.clone().applyMatrix4(pane.group.matrixWorld.clone().invert())
        const t = -ray.origin.y / ray.direction.y
        const p = ray.at(t, new Vector3())
        if (t > 0 && Math.abs(p.x) <= pane.width / 2 && p.z <= 0 && p.z >= -pane.depth) return { i, off: 0 }
        const corners = this.paneCorners(place, i)
        return { i, off: corners ? toEdges(at, corners) : Infinity }
      })
      .filter(({ off }) => off <= slack)
      .sort((a, b) => a.off - b.off)[0]
    if (!found) return
    // Not through a wall or a doorway. The floor just over a shut pane doesn't count.
    const pane = place.panes[found.i]
    const middle = pane.group.localToWorld(new Vector3(0, 0, -pane.depth / 2))
    const { ray } = this.raycaster
    ray.set(this.camera.position.clone(), middle.clone().sub(this.camera.position).normalize())
    const distance = middle.distanceTo(ray.origin)
    const wall = place.colliders.rayIntersect(ray)
    if (wall && wall.distance < distance - 1.5) return
    if (this.portals.some((p) => p.place === player.place && blocks(p, ray.origin, ray.direction, distance))) return
    return found.i
  }

  /** A pane's bounds in the window, or nothing if any of it is behind you. */
  paneRect(player: Player, pane: number): Rect | undefined {
    const corners = this.paneCorners(this.places[player.place], pane)
    if (!corners) return
    const [xs, ys] = [corners.map((c) => c.x), corners.map((c) => c.y)]
    return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) }
  }

  /** Whether a point in the window is on the cord's handle, or within slack of it. */
  isOnCord(player: Player, x: number, y: number, slack: number): boolean {
    const rect = this.cordRect(player)
    if (!rect) return false
    if (x < rect.left - slack || x > rect.right + slack || y < rect.top - slack || y > rect.bottom + slack) return false
    // Not through a wall or a doorway.
    const place = this.places[player.place]
    const { ray } = this.raycaster
    ray.set(this.camera.position.clone(), place.cord!.position.clone().sub(this.camera.position).normalize())
    const distance = place.cord!.position.distanceTo(ray.origin)
    const wall = place.colliders.rayIntersect(ray)
    if (wall && wall.distance < distance - HANDLE) return false
    return !this.portals.some((p) => p.place === player.place && blocks(p, ray.origin, ray.direction, distance))
  }

  /** The cord's handle in the window, or nothing if it's behind you. */
  cordRect(player: Player): Rect | undefined {
    const { cord } = this.places[player.place]
    if (!cord) return
    const side = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).multiplyScalar(HANDLE)
    const at = this.toWindow(cord.position.clone())
    const edge = this.toWindow(cord.position.clone().add(side))
    if (!at || !edge) return
    const r = Math.hypot(edge.x - at.x, edge.y - at.y)
    return { left: at.x - r, top: at.y - r, right: at.x + r, bottom: at.y + r }
  }

  /** How far the disc's whole travel is on screen, in CSS pixels, so a drag keeps it under the pointer. */
  travelPixels(player: Player): number {
    const { disc, travel } = this.places[player.place]
    const [lo, hi] = travel.map((y) => this.toWindow(disc.position.clone().setY(y))?.y ?? 0)
    return Math.max(Math.abs(lo - hi), 80)
  }

  dispose(): void {
    for (const place of this.places) place.dispose()
    for (const { target } of this.reflections) {
      target.depthTexture?.dispose()
      target.dispose()
    }
    for (const m of Object.values(this.paint)) m.dispose()
    this.door.geometry.dispose()
    this.shadowPass.dispose()
    this.renderer.dispose()
  }

  private paneCorners(place: Place, i: number): Vector2[] | undefined {
    const pane = place.panes[i]
    if (!pane) return
    const { group, width, depth } = pane
    const corners = [[-1, 0], [1, 0], [1, -1], [-1, -1]].map(([x, z]) =>
      this.toWindow(group.localToWorld(new Vector3((x * width) / 2, 0, z * depth))),
    )
    return corners.every((c) => c !== undefined) ? corners : undefined
  }

  private toWindow(p: Vector3): Vector2 | undefined {
    p.applyMatrix4(this.camera.matrixWorldInverse)
    if (p.z > -NEAR) return
    p.applyMatrix4(this.camera.projectionMatrix)
    return new Vector2(((p.x + 1) / 2) * this.size.width, ((1 - p.y) / 2) * this.size.height)
  }

  /** Works out what can be seen, doorway by doorway, before anything is drawn. */
  private lookFrom(place: Place, camera: PerspectiveCamera, clip: Plane, rect: Vector4, depth: number): Sight {
    const sight: Sight = { place, camera, clip, above: NOWHERE, rect, doors: [] }
    const eye = new Vector3().setFromMatrixPosition(camera.matrixWorld)
    for (const portal of this.portals) {
      if (this.places[portal.place] !== place) continue
      const at = new Vector3().setFromMatrixPosition(portal.matrix)
      if (eye.clone().sub(at).dot(portal.normal) <= 0) continue
      const part = onScreen(portal, camera, rect)
      if (!part || this.hidden(place, eye, clip, portal)) continue
      if (depth >= MAX_DEPTH || this.flatPortals) {
        sight.doors.push({ portal })
        continue
      }
      const through = fixedCamera()
      through.projectionMatrix.copy(camera.projectionMatrix)
      through.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
      through.matrixWorld.multiplyMatrices(portal.through, camera.matrixWorld)
      through.matrixWorldInverse.copy(through.matrixWorld).invert()
      const { exit } = portal
      const far = new Plane().setFromNormalAndCoplanarPoint(exit.normal, new Vector3().setFromMatrixPosition(exit.matrix))
      const beyond = this.lookFrom(this.places[portal.to], through, far, part, depth + 1)
      sight.doors.push({ portal, beyond })
    }
    return sight
  }

  /**
   * Whether stone stands between the eye and every part of a doorway. Each one in sight draws a whole place again, and
   * in Hakaniemi most of them are behind something. Only what you can walk into counts, so it can miss a doorway hidden
   * behind something that moves, but never hides one you could see.
   */
  private hidden(place: Place, eye: Vector3, clip: Plane, portal: Portal): boolean {
    const ray = new Ray()
    for (const [u, v] of SPOTS) {
      const spot = new Vector3((u - 0.5) * portal.width, v * portal.height, 0).applyMatrix4(portal.matrix)
      ray.origin.copy(eye)
      ray.direction.copy(spot).sub(eye).normalize()
      // Nothing counts before the ray comes out of the water, for a reflection, or past the far side of a doorway, which
      // is somewhere in front of an eye that looks through one.
      let start = 0
      if (eye.y < place.mirrorLevel && ray.direction.y > 0) start = (place.mirrorLevel - eye.y) / ray.direction.y
      if (clip.distanceToPoint(eye) < 0) start = Math.max(start, -clip.distanceToPoint(eye) / clip.normal.dot(ray.direction))
      if (start > 0) ray.at(start + 0.01, ray.origin)
      const hit = place.colliders.rayIntersect(ray)
      if (!hit || hit.distance > ray.origin.distanceTo(spot) - 0.05) return false
    }
    return true
  }

  /**
   * The shadows and what the disc mirrors, when it or the awning has moved, or the light on things has changed. Meanwhile they
   * take turns, a frame each: both together took longer than everything else in the picture.
   */
  private drawSurroundings(place: Place, stands: string, band: number): void {
    const { renderer } = this
    const last = this.drawn[this.places.indexOf(place)]
    const first = last.shadows === ''
    const behind = stands !== last.mirrored || Math.abs(band - last.band) >= BAND_STEP
    const shadows = stands !== last.shadows && (last.shadowsNext || !behind)
    if (!shadows && !behind) return
    renderer.clippingPlanes = [NOWHERE, NOWHERE]
    if (shadows) {
      place.sun.shadow.needsUpdate = true
      renderer.setRenderTarget(this.shadowPass)
      renderer.render(place.scene, this.blind)
      Object.assign(last, { shadows: stands, shadowsNext: false })
      if (!first) return
    }
    this.setReflecting(place, true)
    place.disc.visible = false
    renderer.autoClear = true
    // Shiny things read this picture, so they go without while it's drawn.
    const { localCube, nearOn } = place.uniforms
    const picture = localCube.value
    localCube.value = null
    nearOn.value = 0
    place.cube.update(renderer, place.scene)
    localCube.value = picture
    nearOn.value = 1
    renderer.autoClear = false
    place.disc.visible = true
    this.setReflecting(place, false)
    Object.assign(last, { mirrored: stands, band, shadowsNext: true })
  }

  /** What the water or the floor shows: the place from the camera's mirror image, under the surface. */
  private drawReflection(sight: Sight, reflection: Reflection, withDoors: boolean): void {
    const { place, camera } = sight
    const eye = new Vector3().setFromMatrixPosition(camera.matrixWorld)
    if (eye.y <= place.mirrorLevel) return // below the surface there's nothing to see it from
    const { renderer } = this
    const mirrored = reflection.camera
    const flip = new Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * place.mirrorLevel, 0, 0, 1, 0, 0, 0, 0, 1)
    // Its x axis is flipped as well, to keep the triangles' winding. That suits only a centred lens, like ours.
    mirrored.matrixWorld.multiplyMatrices(flip, camera.matrixWorld).multiply(new Matrix4().makeScale(-1, 1, 1))
    mirrored.matrixWorldInverse.copy(mirrored.matrixWorld).invert()
    mirrored.projectionMatrix.copy(camera.projectionMatrix)
    mirrored.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
    reflection.matrix
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1) // -1 to 1, to a texture's 0 to 1
      .multiply(mirrored.projectionMatrix)
      .multiply(mirrored.matrixWorldInverse)

    const above = new Plane(new Vector3(0, 1, 0), -place.mirrorClip)
    const full = new Vector4(-1, -1, 1, 1)
    const depth = withDoors ? MAX_DEPTH - 1 : MAX_DEPTH
    const seen = this.lookFrom(place, mirrored, sight.clip, full, depth)
    seen.above = above
    renderer.setRenderTarget(reflection.target)
    renderer.clear()
    this.setReflecting(place, true)
    place.mirror.visible = false
    renderer.clippingPlanes = [sight.clip, above]
    renderer.render(place.scene, mirrored)
    place.mirror.visible = true
    this.setReflecting(place, false)
    this.drawDoors(seen, 0)
    sight.reflection = reflection
  }

  /** In a reflection there's no haze and no sky: the shaders work out the sky themselves. */
  private setReflecting(place: Place, on: boolean): void {
    place.sky.visible = !on
    place.uniforms.hazeOn.value = on ? 0 : 1
    if (on) place.uniforms.planarOn.value = 0
  }

  private drawSight(sight: Sight, level: number): void {
    const { renderer } = this
    const { place, reflection, rect } = sight
    const { uniforms } = place
    // Emptied when unused: a picture can't stay bound while something else is being drawn into it.
    uniforms.planarOn.value = reflection ? 1 : 0
    uniforms.planarMap.value = reflection?.target.texture ?? null
    uniforms.planarDepth.value = reflection?.target.depthTexture ?? null
    if (reflection) uniforms.planarMatrix.value.copy(reflection.matrix)
    this.scissor(rect)
    renderer.clippingPlanes = [sight.clip, NOWHERE]
    this.onlyInside(level, () => this.narrowed(sight, level, () => renderer.render(place.scene, sight.camera)))
    this.drawDoors(sight, level)
  }

  /**
   * Draws a doorway's far side through only the part of the lens that the doorway covers. Three then leaves out
   * whatever is outside it, which for a small doorway is nearly everything: a place drawn through one costs as much as
   * the place itself otherwise.
   */
  private narrowed({ rect, camera }: Sight, level: number, draw: () => void): void {
    const { renderer } = this
    if (level === 0) return draw()
    // A reflection's picture is measured in its own pixels, and takes its lens's part from itself.
    const target = renderer.getRenderTarget()
    const { width, height } = target ?? this.size
    const aim = (x: number, y: number, w: number, h: number) => {
      if (!target) return renderer.setViewport(x, y, w, h)
      target.viewport.set(x, y, w, h)
      renderer.setRenderTarget(target)
    }
    const x0 = Math.floor(((rect.x + 1) / 2) * width)
    const y0 = Math.floor(((rect.y + 1) / 2) * height)
    const x1 = Math.ceil(((rect.z + 1) / 2) * width)
    const y1 = Math.ceil(((rect.w + 1) / 2) * height)
    if (x1 - x0 >= width && y1 - y0 >= height) return draw()
    // The same rectangle, in whole pixels, from -1 to 1 across the screen.
    const [a, b, c, d] = [(2 * x0) / width - 1, (2 * y0) / height - 1, (2 * x1) / width - 1, (2 * y1) / height - 1]
    const [sx, sy] = [2 / (c - a), 2 / (d - b)]
    const full = camera.projectionMatrix.clone()
    camera.projectionMatrix.premultiply(new Matrix4().set(sx, 0, 0, (-sx * (a + c)) / 2, 0, sy, 0, (-sy * (b + d)) / 2, 0, 0, 1, 0, 0, 0, 0, 1))
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    aim(x0, y0, x1 - x0, y1 - y0)
    draw()
    camera.projectionMatrix.copy(full)
    camera.projectionMatrixInverse.copy(full).invert()
    aim(0, 0, width, height)
  }

  /**
   * Each doorway is cut out of the picture with the stencil: mark the opening, wipe its depth, draw the far
   * place inside the mark, then put back the mark and the opening's own depth.
   */
  private drawDoors(sight: Sight, level: number): void {
    const { paint, renderer } = this
    const eye = new Vector3().setFromMatrixPosition(sight.camera.matrixWorld)
    for (const { portal, beyond } of sight.doors) {
      const at = new Vector3().setFromMatrixPosition(portal.matrix)
      const close = eye.clone().sub(at).dot(portal.normal) < THRESHOLD
      // Kept apart from the shape that draws it: the doorways beyond this one move that before this one is put back.
      const opening = portal.matrix
        .clone()
        .multiply(new Matrix4().makeTranslation(0, portal.height / 2, close ? -THRESHOLD : 0))
        .multiply(new Matrix4().makeScale(portal.width, portal.height, 1))
      const draw = (material: Material, ref: number) => {
        this.door.matrix.copy(opening)
        this.scissor(sight.rect)
        renderer.clippingPlanes = [sight.clip, sight.above]
        material.stencilRef = ref
        this.door.material = material
        renderer.render(this.doorway, sight.camera)
      }
      if (!beyond) {
        paint.fill.color.copy(this.places[portal.to].uniforms.skyHaze.value as Color)
        draw(paint.fill, level)
        continue
      }
      draw(paint.mark, level)
      draw(paint.wipe, level + 1)
      this.drawSight(beyond, level + 1)
      draw(paint.restore, level + 1)
    }
  }

  /** Draws only where the stencil holds this level. Locking it keeps Three's materials from turning it off. */
  private onlyInside(level: number, draw: () => void): void {
    const { stencil } = this.renderer.state.buffers
    stencil.setTest(true)
    stencil.setFunc(EqualStencilFunc, level, 0xff)
    stencil.setOp(KeepStencilOp, KeepStencilOp, KeepStencilOp)
    stencil.setLocked(true)
    draw()
    stencil.setLocked(false)
    stencil.setTest(false)
  }

  private scissor(rect: Vector4): void {
    const { renderer } = this
    const target = renderer.getRenderTarget()
    if (target) return // reflections are drawn whole
    const { width, height } = this.size
    const x = Math.floor(((rect.x + 1) / 2) * width)
    const y = Math.floor(((rect.y + 1) / 2) * height)
    renderer.setScissor(x, y, Math.ceil(((rect.z + 1) / 2) * width) - x, Math.ceil(((rect.w + 1) / 2) * height) - y)
    renderer.setScissorTest(true)
  }
}

/** Waits until what has changed on the page can be seen. A hidden tab never paints, so it doesn't wait for that. */
const painted = () =>
  new Promise<void>((done) => {
    if (document.hidden) setTimeout(done)
    else requestAnimationFrame(() => setTimeout(done))
  })

/** How far a point is from the nearest side of an outline. */
function toEdges(p: Vector2, outline: Vector2[]): number {
  return Math.min(
    ...outline.map((a, i) => {
      const side = outline[(i + 1) % outline.length].clone().sub(a)
      const t = Math.min(Math.max(p.clone().sub(a).dot(side) / Math.max(side.lengthSq(), 1e-6), 0), 1)
      return p.distanceTo(a.clone().addScaledVector(side, t))
    }),
  )
}

/** A camera whose matrices are set by hand. */
function fixedCamera(): PerspectiveCamera {
  const camera = new PerspectiveCamera(FOV, 1, NEAR, FAR)
  camera.matrixAutoUpdate = false
  camera.matrixWorldAutoUpdate = false
  return camera
}

function doorMaterials() {
  const stencil = { stencilWrite: true, stencilFunc: EqualStencilFunc }
  return {
    fill: new MeshBasicMaterial({ ...stencil }),
    mark: new MeshBasicMaterial({ ...stencil, colorWrite: false, depthWrite: false, stencilZPass: IncrementStencilOp }),
    wipe: new ShaderMaterial({
      ...stencil,
      colorWrite: false,
      depthFunc: AlwaysDepth,
      vertexShader: 'void main() { gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }',
      fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
    }),
    restore: new MeshBasicMaterial({
      ...stencil,
      colorWrite: false,
      depthFunc: AlwaysDepth,
      stencilZPass: DecrementStencilOp,
    }),
  }
}

/** The part of rect an opening covers, or nothing if it's out of sight. */
function onScreen(portal: Portal, camera: PerspectiveCamera, rect: Vector4): Vector4 | undefined {
  const toView = new Matrix4().multiplyMatrices(camera.matrixWorldInverse, portal.matrix)
  const corners = [-0.5, 0.5].flatMap((x) =>
    [0, 1].map((y) => new Vector3(x * portal.width, y * portal.height, 0).applyMatrix4(toView)),
  )
  const ahead = corners.filter((c) => c.z < -THRESHOLD)
  if (corners.every((c) => c.z >= 0)) return
  if (ahead.length < 4) return rect.clone() // it reaches past the camera: don't try to bound it
  const box = new Vector4(Infinity, Infinity, -Infinity, -Infinity)
  for (const c of corners) {
    c.applyMatrix4(camera.projectionMatrix)
    box.set(Math.min(box.x, c.x), Math.min(box.y, c.y), Math.max(box.z, c.x), Math.max(box.w, c.y))
  }
  box.set(Math.max(box.x, rect.x), Math.max(box.y, rect.y), Math.min(box.z, rect.z), Math.min(box.w, rect.w))
  return box.x < box.z && box.y < box.w ? box : undefined
}

/** Whether a ray enters an opening before it has gone that far. */
function blocks(portal: Portal, origin: Vector3, direction: Vector3, distance: number): boolean {
  const o = origin.clone().applyMatrix4(portal.inverse)
  const d = direction.clone().transformDirection(portal.inverse)
  if (o.z <= 0 || d.z >= 0) return false
  const t = -o.z / d.z
  const y = o.y + d.y * t
  return t < distance && Math.abs(o.x + d.x * t) < portal.width / 2 && y > 0 && y < portal.height
}
