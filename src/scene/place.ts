import {
  Box3,
  Color,
  CubeCamera,
  DirectionalLight,
  Euler,
  Group,
  HalfFloatType,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  Quaternion,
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
import { Line, type LineSpec } from './line'
import type { Pose } from './player'
import type { PortalSpec } from './portal'

const BAND_COLOR = new Color().setRGB(0.95, 1.35, 1.9)
const BAND_WIDTH = 0.36
const RIPPLE_SPEED = 0.12

/** How far off the shiny things in a place take their surroundings to be, in metres: about a square's width. */
const NEAR_REACH = 45
/** From here up, a surface mirrors its surroundings and not only the sky. */
const SHINY = 0.1

/** Something that moves by itself: up with the disc, or up and down and round on the beat. See blender/place.py. */
interface Mover {
  group: Group
  rest: Vector3
  rise: number
  bob: number
  every: number
  phase: number
  spin: number
  /** In radians, about axis. */
  sway: number
  /** Whole turns about axis. */
  roll: number
  axis: Vector3
  /** How far it swings round as the awning opens, in radians. */
  fan: number
  /** How tall it is with the disc at the bottom, as a share of its full height. */
  fold: number
  /** How far it turns as the disc goes up, in radians, and how far it moves. */
  hinge: number
  slide: Vector3
}

/** A sheet of glass on a hinge, along its own X, with its free edge toward -Z. Shut when flat. */
export interface Pane {
  group: Group
  shut: Quaternion
  width: number
  depth: number
}

/** How far a pane opens, in radians: enough to see from across the square. */
const PANE_OPEN = 0.19
const HINGE = new Vector3(1, 0, 0)

/** How far the awning's cord comes down, in metres, and how much further than open a snap of the cloth takes it. */
const CORD_PULL = 0.4
const FLICK = 0.04

/** What's being played, for drawing it. */
export interface Played {
  /** The disc's place in its travel, 0 at the bottom and 1 at the top. It's the same disc in every place. */
  disc: number
  /** How far open each pane is. 1 is open; a train's air can push it a little further. */
  panes: number[]
  /** How far open the awning is, 0 to 1, how far down its cord is, and how much of a snap is left in the cloth. */
  awning: number
  cord: number
  flick: number
  /** Brightness of the light band, 0 for none. */
  band: number
  /** Seconds, for the water. */
  time: number
  /** The beat the visitor hears, or would with the sound on. Trains run to it. */
  beat: number
}

/** One location: its own sky, sun, mirror and disc, in its own space. Only portals join it to another. */
export class Place {
  readonly scene = new Scene()
  readonly uniforms: Uniforms
  readonly sky: Mesh
  /** Everything flat that mirrors: water, glass, a floor. All level with each other, so one picture does for all. */
  readonly mirror = new Group()
  readonly mirrorLevel: number
  readonly mirrorClip: number
  readonly disc: Mesh
  readonly travel: [number, number]
  readonly colliders: Octree
  readonly portals: PortalSpec[] = []
  /** Where you arrive, and where you do in an upright window, if that's somewhere else. */
  readonly start: Pose
  readonly uprightStart: Pose
  readonly panes: Pane[] = []
  /** The awning's cord, with its handle at the group's origin. */
  readonly cord?: Group
  private readonly cordRest = new Vector3()
  readonly sun: DirectionalLight
  readonly cube: CubeCamera
  private readonly movers: Mover[] = []
  private readonly cars: Group[] = []
  private readonly line?: Line
  private readonly clouds: WebGLRenderTarget
  private readonly surroundings = new WebGLCubeRenderTarget(512, {
    type: HalfFloatType,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
  })

  constructor(renderer: WebGLRenderer, index: number, root: Object3D, skyName: string) {
    const byRole: Record<string, Object3D[]> = {
      static: [],
      decor: [],
      mirror: [],
      disc: [],
      mover: [],
      pane: [],
      cord: [],
      train: [],
      line: [],
      portal: [],
      start: [],
    }
    root.updateMatrixWorld(true)
    root.traverse((o) => byRole[o.userData.role as string]?.push(o))
    const statics = byRole.static as Mesh[]
    const solid = new Box3()
    for (const mesh of statics) solid.expandByObject(mesh)
    const mirrors = byRole.mirror as Mesh[]
    this.disc = byRole.disc[0] as Mesh
    this.travel = this.disc.userData.travel

    const preset = (mesh: Mesh) => MATERIALS[(mesh.material as Material).userData.bryce as string]
    const isWater = mirrors.some((m) => preset(m).ripple)
    const isFlat = mirrors.some((m) => !preset(m).ripple)
    this.mirrorLevel = new Box3().setFromObject(mirrors[0]).max.y
    // Under water, keep a little of what stands in it, so a ray skimming the surface still finds its foot. Not where
    // there's glass or a floor as well, which would show it.
    this.mirrorClip = this.mirrorLevel - (isFlat ? 0.01 : 0.3)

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
      nearReach: { value: NEAR_REACH },
      nearOn: { value: 1 },
      bandCol: { value: new Color(0, 0, 0) },
      bandHeight: { value: 0 },
      bandWidth: { value: BAND_WIDTH },
      rippleTime: { value: 0 },
    }
    this.sky = createSkyDome(this.uniforms)

    // In one call: add() with nothing to add complains, and a place needn't have a mirror you can walk on.
    const walkable = new Group().add(...statics, ...mirrors.filter((m) => m.userData.walk))
    this.colliders = new Octree().fromGraphNode(walkable)

    // One mesh per material. A frame with doorways in it draws each place several times over, so every object
    // left separate costs several draw calls.
    const merge = (meshes: Mesh[]) => {
      const byPreset = new Map<MaterialPreset, BufferGeometry[]>()
      for (const mesh of meshes) {
        const p = preset(mesh)
        if (!byPreset.has(p)) byPreset.set(p, [])
        byPreset.get(p)!.push(mesh.geometry.applyMatrix4(mesh.matrixWorld))
      }
      return [...byPreset].map(([p, geometries]) => {
        const mirrors = p.reflect + p.specAmt >= SHINY && !p.ripple ? 'near' : 'sky'
        const mesh = new Mesh(mergeGeometries(geometries), createBryceMaterial(p, this.uniforms, mirrors))
        mesh.castShadow = p.opacity === undefined && p.ripple === undefined // the sun goes through glass
        mesh.receiveShadow = true
        return mesh
      })
    }
    const merged = merge([...statics, ...(byRole.decor as Mesh[])])

    /** Merges the parts of each thing that moves as one, round its own origin. */
    const gather = (parts: Object3D[], key: string) => {
      const sets = new Map<unknown, Mesh[]>()
      for (const part of parts) sets.set(part.userData[key], [...(sets.get(part.userData[key]) ?? []), part as Mesh])
      return [...sets.values()].map((meshes) => {
        const { userData, position, quaternion } = meshes[0]
        const rest = position.clone()
        const turned = quaternion.clone()
        for (const mesh of meshes) mesh.matrixWorld.identity()
        const group = new Group()
        for (const mesh of merge(meshes)) group.add(mesh)
        return { group, rest, turned, userData }
      })
    }
    for (const { group, rest, userData } of gather(byRole.mover, 'group')) {
      const { rise, bob, every, phase, spin, roll } = userData
      const sway = (userData.sway * Math.PI) / 180
      const axis = fromBlender([Math.cos(userData.axis), Math.sin(userData.axis), 0])
      const fan = ((userData.fan ?? 0) * Math.PI) / 180
      const hinge = ((userData.hinge ?? 0) * Math.PI) / 180
      const [sx, sy] = userData.slide ?? [0, 0]
      const slide = fromBlender([sx, sy, 0])
      this.movers.push({ group, rest, rise, bob, every, phase, spin, sway, roll, axis, fan, fold: userData.fold ?? 1, hinge, slide })
      // Shadows are only redrawn when the disc moves. What moves on the beat leaves a resting one on the ground, and
      // would slide through its own.
      if (!userData.casts) for (const mesh of group.children) mesh.castShadow = false
      if (bob || spin || sway || roll || fan) for (const mesh of group.children) mesh.receiveShadow = false
    }
    for (const { group, rest, turned, userData } of gather(byRole.pane, 'pane')) {
      group.position.copy(rest)
      this.panes[userData.pane] = { group, shut: turned, width: userData.width, depth: userData.depth }
      for (const mesh of group.children) mesh.castShadow = mesh.receiveShadow = false
    }
    for (const { group, rest } of gather(byRole.cord, 'role')) {
      this.cord = group
      this.cordRest.copy(rest)
      for (const mesh of group.children) mesh.castShadow = false
      this.scene.add(group)
    }
    if (byRole.line[0]) this.line = new Line(byRole.line[0].userData as LineSpec)
    for (const { group, userData } of gather(byRole.train, 'car')) {
      this.cars[userData.car] = group
      for (const mesh of group.children) mesh.castShadow = mesh.receiveShadow = false
    }

    for (const mesh of mirrors) {
      mesh.material = createBryceMaterial(preset(mesh), this.uniforms, 'plane')
      mesh.receiveShadow = true
      this.mirror.add(mesh)
    }
    this.disc.material = createBryceMaterial(preset(this.disc), this.uniforms, 'cube')
    this.disc.castShadow = this.disc.receiveShadow = true

    // Hard, unfiltered shadows, redrawn only when the disc moves (see View).
    this.sun = new DirectionalLight(new Color().setRGB(...sky.sunCol), SUN.energy)
    const start = byRole.start.find((o) => !o.userData.portrait)!
    const reach: number =
      start.userData.reach ??
      Math.hypot(Math.max(-solid.min.x, solid.max.x), Math.max(-solid.min.z, solid.max.z))
    const toSun = fromBlender(sky.sunDir).normalize()
    this.sun.position.copy(toSun).multiplyScalar(300)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(4096, 4096)
    // As seen from the sun: the ground out to reach, foreshortened, and whatever stands on it.
    const level = Math.sqrt(1 - toSun.y ** 2)
    Object.assign(this.sun.shadow.camera, {
      left: -reach,
      right: reach,
      top: reach * toSun.y + solid.max.y * level,
      bottom: -reach * toSun.y + Math.max(solid.min.y, -5) * level,
      near: 1,
      far: 600,
    })
    this.sun.shadow.normalBias = 0.03
    this.sun.shadow.autoUpdate = false

    this.cube = new CubeCamera(0.1, 4000, this.surroundings)
    this.scene.add(this.sky, this.mirror, this.disc, ...merged, ...this.movers.map((m) => m.group), ...this.cars)
    for (const { group } of this.panes) this.scene.add(group)
    this.scene.add(this.sun, this.sun.target, this.cube)

    for (const o of byRole.portal) {
      const { pair, width, height } = o.userData
      this.portals.push({ pair, place: index, width, height, matrix: o.matrixWorld.clone() })
    }
    const poseAt = (o: Object3D): Pose => ({
      place: index,
      feet: new Vector3().setFromMatrixPosition(o.matrixWorld),
      yaw: new Euler().setFromRotationMatrix(o.matrixWorld, 'YXZ').y,
      pitch: o.userData.tilt ?? 0,
    })
    this.start = poseAt(start)
    this.uprightStart = poseAt(byRole.start.find((o) => o.userData.portrait) ?? start)
  }

  setPlayed({ disc, panes, awning, cord, flick, band, time, beat }: Played): void {
    for (const { group, rest, rise, bob, every, phase, spin, sway, roll, axis, fan, fold, hinge, slide } of this.movers) {
      const turn = 2 * Math.PI * (beat / every + phase)
      group.position.copy(rest).addScaledVector(slide, disc)
      group.position.y += rise * disc + bob * Math.sin(turn)
      if (sway || roll) group.quaternion.setFromAxisAngle(axis, sway * Math.sin(turn) + roll * turn)
      else group.rotation.y = turn * spin + fan * (awning + FLICK * flick) + hinge * disc
      group.scale.y = fold + (1 - fold) * disc
    }
    this.cord?.position.copy(this.cordRest).setY(this.cordRest.y - CORD_PULL * cord)
    this.panes.forEach(({ group, shut }, i) => {
      group.quaternion.setFromAxisAngle(HINGE, PANE_OPEN * panes[i]).premultiply(shut)
    })
    this.cars.forEach((car, i) => this.line!.place(car, i, beat))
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
