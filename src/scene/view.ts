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
import { Place } from './place'
import type { Player } from './player'
import { linkPortals, type Portal } from './portal'
import type { PlaceSpec } from './rooms'

export interface Played {
  /** The disc's place in its travel, 0 at the bottom and 1 at the top. It's the same disc in every place. */
  disc: number
  /** Brightness of the light band, 0 for none. */
  band: number
  /** Seconds, for the water. */
  time: number
}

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

const NOWHERE = new Plane(new Vector3(0, 1, 0), 1e6)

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
  private readonly drawn: { disc: number; band: number }[]
  private size = { width: 1, height: 1, ratio: 1 }
  /** For tests: fill every doorway with flat colour, as the Cycles frames do. */
  flatPortals = false

  private constructor(renderer: WebGLRenderer, places: Place[]) {
    this.renderer = renderer
    this.places = places
    this.portals = linkPortals(places.flatMap((p) => p.portals))
    this.drawn = places.map(() => ({ disc: NaN, band: NaN }))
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

  static async load(canvas: HTMLCanvasElement, specs: PlaceSpec[]): Promise<View> {
    const renderer = new WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' })
    const loader = new GLTFLoader()
    const roots = await Promise.all(specs.map((s) => loader.loadAsync(s.url)))
    const view = new View(renderer, roots.map((gltf, i) => new Place(renderer, i, gltf.scene, specs[i].sky)))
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

  render(player: Player, { disc, band, time }: Played): void {
    const { renderer, camera } = this
    camera.position.copy(player.eye)
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ')
    camera.updateMatrixWorld()

    for (const place of this.places) place.setPlayed(disc, band, time)
    const sight = this.lookFrom(this.places[player.place], camera, NOWHERE, new Vector4(-1, -1, 1, 1), 0)
    const sights = [sight, ...sight.doors.flatMap((d) => d.beyond ?? [])]
    for (const place of new Set(sights.map((s) => s.place))) this.drawSurroundings(place, disc, band)
    sights.slice(0, this.reflections.length).forEach((s, i) => this.drawReflection(s, this.reflections[i], i === 0))

    renderer.setRenderTarget(null)
    renderer.clear()
    this.drawSight(sight, 0)
    renderer.setScissorTest(false)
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
  discRect(player: Player): { left: number; top: number; right: number; bottom: number } | undefined {
    const { disc } = this.places[player.place]
    disc.geometry.computeBoundingBox()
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
      if (!part) continue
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

  /** The disc's shadow and what it mirrors, when it has moved or the light on things has changed. */
  private drawSurroundings(place: Place, disc: number, band: number): void {
    const { renderer } = this
    const last = this.drawn[this.places.indexOf(place)]
    const moved = disc !== last.disc
    if (!moved && Math.abs(band - last.band) < BAND_STEP) return
    renderer.clippingPlanes = [NOWHERE, NOWHERE]
    this.setReflecting(place, true)
    if (moved) {
      place.sun.shadow.needsUpdate = true
      renderer.setRenderTarget(this.shadowPass)
      renderer.render(place.scene, this.camera)
    }
    place.disc.visible = false
    renderer.autoClear = true
    place.cube.update(renderer, place.scene)
    renderer.autoClear = false
    place.disc.visible = true
    this.setReflecting(place, false)
    Object.assign(last, { disc, band })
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
    this.onlyInside(level, () => renderer.render(place.scene, sight.camera))
    this.drawDoors(sight, level)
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
      this.door.matrix
        .copy(portal.matrix)
        .multiply(new Matrix4().makeTranslation(0, portal.height / 2, close ? -THRESHOLD : 0))
        .multiply(new Matrix4().makeScale(portal.width, portal.height, 1))
      const draw = (material: Material, ref: number) => {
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
