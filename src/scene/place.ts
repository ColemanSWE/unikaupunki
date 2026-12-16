import {
  Box3,
  Color,
  CubeCamera,
  DirectionalLight,
  Euler,
  Group,
  HalfFloatType,
  Matrix4,
  Mesh,
  Scene,
  Vector3,
  WebGLCubeRenderTarget,
  type BufferGeometry,
  type Material,
  type Object3D,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three'
import { Octree } from 'three/addons/math/Octree.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createBryceMaterial } from '../look/material'
import { MATERIALS, SKIES, SUN, type MaterialPreset } from '../look/presets'
import { bakeClouds, createSkyDome, fromBlender, skyUniforms, waterUniforms, type Uniforms } from '../look/sky'
import type { Pose } from './player'
import type { PortalSpec } from './portal'

const BAND_COLOR = new Color().setRGB(0.95, 1.35, 1.9)
const BAND_WIDTH = 0.36
const RIPPLE_SPEED = 0.12

/** One location: its own sky, sun, mirror and disc, in its own space. Only portals join it to another. */
export class Place {
  readonly scene = new Scene()
  readonly uniforms: Uniforms
  readonly sky: Mesh
  readonly mirror: Mesh
  readonly mirrorLevel: number
  readonly mirrorClip: number
  readonly disc: Mesh
  readonly travel: [number, number]
  readonly colliders: Octree
  readonly portals: PortalSpec[] = []
  readonly start: Pose
  readonly sun: DirectionalLight
  readonly cube: CubeCamera
  private readonly clouds: WebGLRenderTarget
  private readonly surroundings = new WebGLCubeRenderTarget(384, { type: HalfFloatType, generateMipmaps: false })

  constructor(renderer: WebGLRenderer, index: number, root: Object3D, skyName: string) {
    const byRole: Record<string, Object3D[]> = { static: [], mirror: [], disc: [], portal: [], start: [] }
    root.updateMatrixWorld(true)
    root.traverse((o) => byRole[o.userData.role as string]?.push(o))
    const statics = byRole.static as Mesh[]
    this.mirror = byRole.mirror[0] as Mesh
    this.disc = byRole.disc[0] as Mesh
    this.travel = this.disc.userData.travel

    const preset = (mesh: Mesh) => MATERIALS[(mesh.material as Material).userData.bryce as string]
    const mirrorPreset: MaterialPreset = preset(this.mirror)
    const isWater = mirrorPreset.ripple !== undefined
    this.mirrorLevel = new Box3().setFromObject(this.mirror).max.y
    // Under water, keep a little of what stands in it, so a ray skimming the surface still finds its foot.
    this.mirrorClip = this.mirrorLevel - (isWater ? 0.3 : 0.01)

    const sky = SKIES[skyName]
    this.clouds = bakeClouds(renderer, sky)
    this.uniforms = {
      ...skyUniforms(sky),
      ...waterUniforms(MATERIALS.water, sky),
      skyClouds: { value: this.clouds.texture },
      hasWater: { value: isWater ? 1 : 0 },
      hazeOn: { value: 1 },
      planarMap: { value: null },
      planarDepth: { value: null },
      planarMatrix: { value: new Matrix4() },
      planarOn: { value: 0 },
      localCube: { value: this.surroundings.texture },
      localCubeAt: { value: new Vector3() },
      localCubeReach: { value: 8 },
      bandCol: { value: new Color(0, 0, 0) },
      bandHeight: { value: 0 },
      bandWidth: { value: BAND_WIDTH },
      rippleTime: { value: 0 },
    }
    this.sky = createSkyDome(this.uniforms)

    const walkable = new Group().add(...statics)
    if (this.mirror.userData.walk) walkable.add(this.mirror)
    this.colliders = new Octree().fromGraphNode(walkable)

    // One mesh per material. A frame with doorways in it draws each place several times over, so every object
    // left separate costs several draw calls.
    const byPreset = new Map<MaterialPreset, BufferGeometry[]>()
    for (const mesh of statics) {
      const p = preset(mesh)
      if (!byPreset.has(p)) byPreset.set(p, [])
      byPreset.get(p)!.push(mesh.geometry.applyMatrix4(mesh.matrixWorld))
    }
    const merged = [...byPreset].map(([p, geometries]) => {
      const mesh = new Mesh(mergeGeometries(geometries), createBryceMaterial(p, this.uniforms))
      mesh.castShadow = mesh.receiveShadow = true
      return mesh
    })
    this.mirror.material = createBryceMaterial(mirrorPreset, this.uniforms, 'plane')
    this.mirror.receiveShadow = true
    this.disc.material = createBryceMaterial(preset(this.disc), this.uniforms, 'cube')
    this.disc.castShadow = this.disc.receiveShadow = true

    // Hard, unfiltered shadows, redrawn only when the disc moves (see View).
    this.sun = new DirectionalLight(new Color().setRGB(...sky.sunCol), SUN.energy)
    this.sun.target.position.set(0, 0, -5)
    this.sun.position.copy(fromBlender(sky.sunDir)).normalize().multiplyScalar(90).add(this.sun.target.position)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(4096, 4096)
    Object.assign(this.sun.shadow.camera, { left: -44, right: 44, top: 30, bottom: -30, near: 1, far: 220 })
    this.sun.shadow.normalBias = 0.03
    this.sun.shadow.autoUpdate = false

    this.cube = new CubeCamera(0.1, 4000, this.surroundings)
    this.scene.add(this.sky, this.mirror, this.disc, ...merged, this.sun, this.sun.target, this.cube)

    for (const o of byRole.portal) {
      const { pair, width, height } = o.userData
      this.portals.push({ pair, place: index, width, height, matrix: o.matrixWorld.clone() })
    }
    const start = byRole.start[0]
    this.start = {
      place: index,
      feet: new Vector3().setFromMatrixPosition(start.matrixWorld),
      yaw: new Euler().setFromRotationMatrix(start.matrixWorld, 'YXZ').y,
    }
  }

  setPlayed(disc: number, band: number, time: number): void {
    const height = this.travel[0] + (this.travel[1] - this.travel[0]) * disc
    this.disc.position.y = height
    this.uniforms.bandHeight.value = height
    this.uniforms.bandCol.value.copy(BAND_COLOR).multiplyScalar(band)
    this.uniforms.localCubeAt.value.copy(this.disc.position)
    this.uniforms.rippleTime.value = time * RIPPLE_SPEED
    this.cube.position.copy(this.disc.position)
  }

  dispose(): void {
    this.surroundings.dispose()
    this.clouds.dispose()
    this.sun.dispose()
    this.scene.traverse((o) => {
      const mesh = o as Mesh
      mesh.geometry?.dispose()
      ;(mesh.material as Material | undefined)?.dispose()
    })
  }
}
