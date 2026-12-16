import {
  BasicShadowMap,
  Color,
  CubeCamera,
  DepthTexture,
  DirectionalLight,
  HalfFloatType,
  Matrix4,
  PerspectiveCamera,
  Plane,
  Raycaster,
  Scene,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLCubeRenderTarget,
  WebGLRenderer,
  WebGLRenderTarget,
  type Material,
  type Mesh,
  type Texture,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createBryceMaterial } from '../look/material'
import { MATERIALS, SKIES, SUN } from '../look/presets'
import { createSkyDome, fromBlender, skyUniforms, waterUniforms, type Uniforms } from '../look/sky'
import { frame, type Framing, type FrameSpec } from './framing'

/**
 * live draws everything in the browser. hybrid shows the Cycles plate for whatever stands still and draws
 * only the disc and the water, with the still objects there to hide and be reflected.
 */
export type RenderMode = 'live' | 'hybrid'

export interface SceneSpec {
  /** Folder holding scene.glb, plate.webp and poster.webp. */
  url: string
  sky: string
  frame: FrameSpec
}

export interface ViewValues {
  /** The disc's place in its travel, 0 at the bottom and 1 at the top. */
  disc: number
  /** Brightness of the light band, 0 for none. */
  band: number
  /** Seconds, for the water. */
  time: number
}

const BAND_COLOR = new Color().setRGB(0.95, 1.35, 1.9)
const BAND_WIDTH = 0.42
const RIPPLE_SPEED = 0.12

export class SceneView {
  framing!: Framing
  private readonly scene = new Scene()
  private readonly sky: Mesh
  private readonly planar = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    samples: 4,
    depthTexture: new DepthTexture(1, 1),
  })
  private readonly planarCamera = new PerspectiveCamera()
  private readonly surroundings = new WebGLCubeRenderTarget(512, { type: HalfFloatType, generateMipmaps: false })
  private readonly cube = new CubeCamera(0.1, 5000, this.surroundings)
  private readonly abovewater: Plane
  private readonly raycaster = new Raycaster()
  private readonly uniforms: Uniforms
  private readonly travel: [number, number]
  private drawn = { disc: NaN, band: NaN }

  private constructor(
    private readonly renderer: WebGLRenderer,
    private readonly spec: SceneSpec,
    private readonly camera: PerspectiveCamera,
    private readonly disc: Mesh,
    private readonly water: Mesh,
    private readonly statics: Mesh[],
    private readonly plate: Texture | null,
  ) {
    const sky = SKIES[spec.sky]
    const sun = new DirectionalLight(new Color().setRGB(...sky.sunCol), SUN.energy)
    this.uniforms = {
      ...skyUniforms(sky),
      hazeOn: { value: 1 },
      planarMap: { value: this.planar.texture },
      planarMatrix: { value: new Matrix4() },
      planarOn: { value: 0 },
      planarDepth: { value: this.planar.depthTexture },
      ...waterUniforms(MATERIALS.water, sky),
      localCube: { value: this.surroundings.texture },
      localCubeAt: { value: new Vector3() },
      localCubeReach: { value: 6 },
      bandCol: { value: new Color(0, 0, 0) },
      bandHeight: { value: 0 },
      bandWidth: { value: BAND_WIDTH },
      rippleTime: { value: 0 },
    }
    this.sky = createSkyDome(this.uniforms)

    const materials = new Map<string, Material>()
    for (const mesh of [disc, water, ...statics]) {
      const preset = (mesh.material as Material).userData.bryce as string
      const key = mesh === disc ? 'disc' : preset
      if (!materials.has(key)) {
        materials.set(key, createBryceMaterial(MATERIALS[preset], this.uniforms, mesh === disc))
      }
      mesh.material = materials.get(key)!
      mesh.castShadow = mesh !== water
      // After the still objects: in hybrid mode they hold out the plate only if their depth is there first.
      mesh.renderOrder = statics.includes(mesh) ? 0 : 1
      mesh.receiveShadow = true
    }
    this.travel = disc.userData.travel
    // A little under the surface, so a ray skimming it still finds the foot of whatever it meets.
    this.abovewater = new Plane(new Vector3(0, 1, 0), 0.3 - water.position.y)

    // Hard, unfiltered shadows. The box covers the bench; a deeper scene will want it fitted to the view.
    sun.position.copy(fromBlender(sky.sunDir)).normalize().multiplyScalar(80)
    sun.target.position.set(0, 0, -16)
    sun.position.add(sun.target.position)
    sun.castShadow = true
    sun.shadow.mapSize.set(4096, 4096)
    Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 24, bottom: -24, near: 1, far: 200 })
    sun.shadow.normalBias = 0.03
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = BasicShadowMap
    renderer.shadowMap.autoUpdate = false

    this.scene.add(this.sky, disc, water, ...statics, sun, sun.target, this.cube)
    this.planarCamera.matrixAutoUpdate = false
    this.planarCamera.matrixWorldAutoUpdate = false
  }

  static async load(canvas: HTMLCanvasElement, spec: SceneSpec, mode: RenderMode): Promise<SceneView> {
    const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    const [gltf, plate] = await Promise.all([
      new GLTFLoader().loadAsync(`${spec.url}/scene.glb`),
      mode === 'hybrid' ? new TextureLoader().loadAsync(`${spec.url}/plate.webp`) : null,
    ])
    if (plate) {
      plate.colorSpace = SRGBColorSpace
      plate.generateMipmaps = false
    }
    const byRole: Record<string, Mesh[]> = { live: [], water: [], static: [] }
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((o) => byRole[o.userData.role as string]?.push(o as Mesh))
    const camera = gltf.cameras[0] as PerspectiveCamera
    camera.removeFromParent()
    const view = new SceneView(renderer, spec, camera, byRole.live[0], byRole.water[0], byRole.static, plate)
    await renderer.compileAsync(view.scene, camera)
    return view
  }

  resize(windowW: number, windowH: number, pixelRatio: number): Framing {
    const f = (this.framing = frame(windowW, windowH, this.spec.frame))
    const { crop } = f
    this.renderer.setPixelRatio(pixelRatio)
    this.renderer.setSize(f.width, f.height)
    const fullW = f.width / crop.w
    const fullH = f.height / crop.h
    this.camera.aspect = this.spec.frame.aspect
    this.camera.setViewOffset(fullW, fullH, crop.x * fullW, crop.y * fullH, f.width, f.height)
    this.planar.setSize(Math.ceil(f.width * pixelRatio), Math.ceil(f.height * pixelRatio))
    if (this.plate) {
      this.plate.repeat.set(crop.w, crop.h)
      this.plate.offset.set(crop.x, 1 - crop.y - crop.h)
    }
    this.aimPlanarCamera()
    return f
  }

  render({ disc, band, time }: ViewValues): void {
    const { renderer, scene, uniforms } = this
    const height = this.travel[0] + (this.travel[1] - this.travel[0]) * disc
    this.disc.position.y = height
    uniforms.bandHeight.value = height
    uniforms.bandCol.value.copy(BAND_COLOR).multiplyScalar(band)
    uniforms.localCubeAt.value.copy(this.disc.position)
    uniforms.rippleTime.value = time * RIPPLE_SPEED

    // Reflections hold only objects, on a clear background: the shaders work out the sky themselves.
    this.sky.visible = false
    scene.background = null
    renderer.setClearColor(0, 0)
    uniforms.hazeOn.value = 0
    uniforms.planarOn.value = 0
    this.showStatics(true)
    if (disc !== this.drawn.disc) renderer.shadowMap.needsUpdate = true
    // The water's reflection comes first because it has the disc in it, so the shadow map gets it too.
    this.water.visible = false
    renderer.clippingPlanes = [this.abovewater]
    renderer.setRenderTarget(this.planar)
    renderer.render(scene, this.planarCamera)
    renderer.setRenderTarget(null)
    renderer.clippingPlanes = []
    this.water.visible = true
    if (disc !== this.drawn.disc || band !== this.drawn.band) {
      this.disc.visible = false
      this.cube.position.copy(this.disc.position)
      this.cube.update(renderer, scene)
      this.disc.visible = true
      this.drawn = { disc, band }
    }

    uniforms.hazeOn.value = 1
    uniforms.planarOn.value = 1
    this.sky.visible = !this.plate
    scene.background = this.plate
    this.showStatics(!this.plate)
    renderer.render(scene, this.camera)
  }

  /** Whether a point in the window, in CSS pixels, is on the disc. slack widens it, for fingers. */
  isOnDisc(x: number, y: number, slack = 0): boolean {
    const { left, top, width, height } = this.framing
    const ndc = new Vector2(((x - left) / width) * 2 - 1, 1 - ((y - top) / height) * 2)
    this.raycaster.setFromCamera(ndc, this.camera)
    if (this.raycaster.intersectObject(this.disc).length > 0) return true
    const r = this.discRect()
    return slack > 0 && x > r.left - slack && x < r.right + slack && y > r.top - slack && y < r.bottom + slack
  }

  /** The disc's bounds in the window, in CSS pixels. */
  discRect(): { left: number; top: number; right: number; bottom: number } {
    const { boundingBox: box } = this.disc.geometry
    const a = this.toWindow(new Vector3(box!.min.x, box!.max.y, 0).add(this.disc.position))
    const b = this.toWindow(new Vector3(box!.max.x, box!.min.y, 0).add(this.disc.position))
    return { left: a.x, top: a.y, right: b.x, bottom: b.y }
  }

  /** How far the disc's whole travel is on screen, in CSS pixels, so a drag keeps it under the pointer. */
  travelPixels(): number {
    const [lo, hi] = this.travel.map((y) => this.toWindow(new Vector3(0, y, this.disc.position.z)).y)
    return lo - hi
  }

  dispose(): void {
    this.planar.dispose()
    this.surroundings.dispose()
    this.plate?.dispose()
    this.scene.traverse((o) => {
      const mesh = o as Mesh
      mesh.geometry?.dispose()
      ;(mesh.material as Material | undefined)?.dispose()
    })
    this.renderer.dispose()
  }

  private toWindow(p: Vector3): Vector2 {
    const { left, top, width, height } = this.framing
    p.project(this.camera)
    return new Vector2(left + ((p.x + 1) / 2) * width, top + ((1 - p.y) / 2) * height)
  }

  /** In hybrid mode the plate already shows the still objects, so they only fill the depth buffer. */
  private showStatics(visible: boolean): void {
    for (const mesh of this.statics) (mesh.material as Material).colorWrite = visible
  }

  /** The camera's reflection in the water. Its x axis is flipped to keep the triangles' winding. */
  private aimPlanarCamera(): void {
    const { camera, planarCamera } = this
    const h = this.water.position.y
    const mirror = new Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * h, 0, 0, 1, 0, 0, 0, 0, 1)
    camera.updateMatrixWorld()
    planarCamera.matrixWorld.multiplyMatrices(mirror, camera.matrixWorld).multiply(new Matrix4().makeScale(-1, 1, 1))
    planarCamera.matrixWorldInverse.copy(planarCamera.matrixWorld).invert()
    planarCamera.projectionMatrix.copy(camera.projectionMatrix)
    planarCamera.projectionMatrix.elements[8] *= -1 // an off-centre crop is off-centre the other way
    planarCamera.projectionMatrixInverse.copy(planarCamera.projectionMatrix).invert()
    // Clip space (-1 to 1) to texture space (0 to 1).
    ;(this.uniforms.planarMatrix.value as Matrix4)
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(planarCamera.projectionMatrix)
      .multiply(planarCamera.matrixWorldInverse)
  }
}
