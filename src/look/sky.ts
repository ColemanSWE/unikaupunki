import {
  BackSide,
  Camera,
  Color,
  HalfFloatType,
  Mesh,
  NoBlending,
  PlaneGeometry,
  RGFormat,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  WebGLRenderTarget,
  type IUniform,
  type WebGLRenderer,
} from 'three'
import { NOISE_GLSL } from './noise.glsl'
import { SUN, type MaterialPreset, type Rgb, type SkyPreset } from './presets'

/** Blender's Z-up axes to Three's Y-up, as the glTF exporter does it. */
export const fromBlender = ([x, y, z]: Rgb) => new Vector3(x, z, -y)

const rgb = (c: Rgb) => new Color().setRGB(c[0], c[1], c[2])

/** The clouds lie on a flat plane, seen out to where a ray climbs this little. It bounds the plane, so it fits a texture. */
const LOWEST = '0.035'

/**
 * The sky as a function of direction, the same graph as sky() in blender/bryce_look.py. The dome, every
 * mirror and the water all call it, so a reflection of the sky is as sharp as the sky itself.
 *
 * Only the clouds' noise comes from a texture (see bakeClouds). Worked out here, it was half the cost of a frame.
 */
export const SKY_GLSL = /* glsl */ `
uniform vec3 skyZenith, skyHorizon, skyHaze, skyCloud, skyCloudShade, skySunDir, skySunCol;
uniform float skyCover, skyHazeBand, skySunSize;
uniform sampler2D skyClouds;
float skyRange(float v, float lo, float hi) { return clamp((v - lo) / (hi - lo), 0.0, 1.0); }

/** dir is in Three's axes. sun is 1 to draw the sun's disc and glow. */
vec3 brycesky(vec3 dir, float sun) {
  vec3 d = vec3(dir.x, -dir.z, dir.y);
  float up = max(d.z, 0.0);
  vec3 col = mix(skyHorizon, skyZenith, pow(up, 0.45));

  float cfade = pow(min(up * 6.0, 1.0), 0.8);
  vec3 ccol = skyCloudShade;
  float cmask = 1.0;
  if (cfade > 0.0) {
    // Level 0 by hand: this is inside a branch, where the GPU can't choose one. There are no others.
    vec2 cloud = textureLod(skyClouds, d.xy / max(d.z, ${LOWEST}) * (0.5 * ${LOWEST}) + 0.5, 0.0).rg;
    float n = cloud.r + 0.5;
    float lit = skyRange(cloud.g, -0.04, 0.06);
    ccol = mix(skyCloudShade, mix(skyCloudShade, skyCloud, lit), cfade);
    cmask = max(skyRange(n, 1.0 - skyCover - 0.08, 1.0 - skyCover + 0.22), 1.0 - cfade);
  }
  col = mix(col, ccol, cmask);
  col = mix(col, skyHaze, exp(-abs(d.z) * skyHazeBand));

  float s = dot(d, skySunDir);
  float glow = pow(skyRange(s, 0.97, 1.0), 3.0) * 0.35;
  return mix(col, skySunCol, sun * max(skyRange(s, skySunSize, skySunSize + 0.0002), glow));
}
`

export type Uniforms = Record<string, IUniform>

/**
 * Draws a sky's clouds once, into a texture: their noise, and how much less of it there is a little way toward the
 * sun, which is what lights them. Blender works out the same two numbers for every ray. The finest wisp is about 14
 * texels long, so the texture adds no blur of its own.
 */
export function bakeClouds(renderer: WebGLRenderer, p: SkyPreset): WebGLRenderTarget {
  // Both are kept near 0, where half floats are finest.
  const target = new WebGLRenderTarget(1024, 2048, { type: HalfFloatType, format: RGFormat, depthBuffer: false })
  const quad = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      uniforms: {
        sunDir: { value: new Vector3(...p.sunDir).normalize() },
        scale: { value: p.cloudScale },
        stretch: { value: p.stretch },
      },
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 sunDir;
        uniform float scale, stretch;
        varying vec2 vAt;
        ${NOISE_GLSL}
        void main() {
          vec3 at = vec3(vAt / ${LOWEST} * vec2(scale / stretch, scale), 0.3);
          float n = blNoise(at, 4, 0.62, 0.15);
          float n2 = blNoise(at + vec3(sunDir.xy * 0.06, 0.0), 4, 0.62, 0.15);
          gl_FragColor = vec4(n - 0.5, n - n2, 0.0, 1.0);
        }`,
    }),
  )
  quad.frustumCulled = false
  const scene = new Scene().add(quad)
  renderer.setRenderTarget(target)
  renderer.render(scene, new Camera())
  renderer.setRenderTarget(null)
  quad.geometry.dispose()
  quad.material.dispose()
  return target
}

/** One object, shared by every material in a scene. */
export function skyUniforms(p: SkyPreset): Uniforms {
  return {
    skyZenith: { value: rgb(p.zenith) },
    skyHorizon: { value: rgb(p.horizon) },
    skyHaze: { value: rgb(p.haze) },
    skyCloud: { value: rgb(p.cloud) },
    skyCloudShade: { value: rgb(p.cloudShade) },
    skySunDir: { value: new Vector3(...p.sunDir).normalize() },
    skySunCol: { value: rgb(p.sunCol) },
    skyCover: { value: p.cover },
    skyClouds: { value: null },
    skyHazeBand: { value: p.hazeBand },
    skySunSize: { value: p.sunSize },
    hazeDist: { value: p.distanceHaze.dist },
    hazeAmount: { value: p.distanceHaze.amount },
  }
}

/** Flat water as another surface's mirror sees it: what it adds itself, and how much sky it passes on. */
export function waterUniforms(w: MaterialPreset, sky: SkyPreset): Uniforms {
  const sun = (SUN.energy / Math.PI) * new Vector3(...sky.sunDir).normalize().z
  const own = w.diffuse.map(
    (c, i) => (1 - w.reflect) * c * (w.diffuseAmt * sun * sky.sunCol[i] + w.ambientAmt * w.ambient[i]),
  )
  return {
    waterBody: { value: new Vector3(...own) },
    waterMirror: { value: new Vector3(...w.reflectCol).multiplyScalar(w.reflect) },
  }
}

export function createSkyDome(uniforms: Uniforms): Mesh {
  const dome = new Mesh(
    new SphereGeometry(1, 32, 16),
    new ShaderMaterial({
      uniforms,
      side: BackSide,
      depthWrite: false,
      depthTest: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          // Rotation only, and pushed to the far plane: the sky is infinitely far away.
          vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: /* glsl */ `
        #include <common>
        #include <dithering_pars_fragment>
        ${SKY_GLSL}
        varying vec3 vDir;
        void main() {
          gl_FragColor = vec4(brycesky(normalize(vDir), 1.0), 1.0);
          #include <colorspace_fragment>
          #include <dithering_fragment>
        }`,
      dithering: true,
    }),
  )
  dome.name = 'sky'
  dome.frustumCulled = false
  dome.renderOrder = -1
  return dome
}
