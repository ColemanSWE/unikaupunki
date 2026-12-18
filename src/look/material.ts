import { Color, MeshPhongMaterial, Vector3 } from 'three'
import { NOISE_GLSL } from './noise.glsl'
import type { MaterialPreset } from './presets'
import { SKY_GLSL, type Uniforms } from './sky'

const glslFloat = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n))
const glslVec3 = (c: readonly number[]) => `vec3(${c.map(glslFloat).join(', ')})`

/** Blender's colour ramp, reading n and leaving its colour in c. */
const rampSteps = (stops: [number, readonly number[]][]) =>
  [
    `vec3 c = ${glslVec3(stops[0][1])};`,
    ...stops.slice(1).map(([pos, col], i) => {
      const from = stops[i][0]
      return `c = mix(c, ${glslVec3(col)}, clamp((n - ${glslFloat(from)}) / ${glslFloat(pos - from)}, 0.0, 1.0));`
    }),
  ].join('\n      ')

/** A gradient from one height to another. */
const rampGlsl = ({ from, to, stops }: NonNullable<MaterialPreset['ramp']>) => /* glsl */ `
    {
      float n = (vObject.z - ${glslFloat(from)}) / ${glslFloat(to - from)};
      ${rampSteps(stops)}
      diffuseColor.rgb *= c;
    }`

/** The colour of a procedural stone: Blender's noise through a colour ramp, as GLSL. */
function speckleGlsl({ scale, detail, roughness, stops }: NonNullable<MaterialPreset['speckle']>): string {
  return /* glsl */ `
    {
      // Between the pixel's long side and its short one, or a floor seen at a low angle would go blank.
      float pixel = sqrt(length(dFdx(vObject)) * length(dFdy(vObject))) * ${glslFloat(scale)};
      float n = blNoiseSeen(vObject * ${glslFloat(scale)}, ${detail}, ${glslFloat(roughness)}, pixel);
      ${rampSteps(stops)}
      diffuseColor.rgb *= c;
    }`
}

/** Two colours in square tiles, level with the floor. */
const checkerGlsl = ({ size, a, b }: NonNullable<MaterialPreset['checker']>) => /* glsl */ `
    {
      // Averaged over the pixel, so far tiles blend to grey instead of crawling as you walk.
      vec2 at = vObject.xy / ${glslFloat(size)};
      vec2 w = max(fwidth(at), 1e-4);
      vec2 i = 2.0 * (abs(fract((at - 0.5 * w) * 0.5) - 0.5) - abs(fract((at + 0.5 * w) * 0.5) - 0.5)) / w;
      diffuseColor.rgb *= mix(${glslVec3(b)}, ${glslVec3(a)}, 0.5 - 0.5 * i.x * i.y);
    }`

/** Water's horizontal streaks: the slope of the same noise the Bump node reads. */
function rippleGlsl({ scale, strength, detail }: NonNullable<MaterialPreset['ripple']>): string {
  return /* glsl */ `
    {
      // Ripples too small to see average out instead of sparkling.
      vec3 scale = ${glslVec3(scale)};
      vec2 pixel = vec2(length(vec2(dFdx(vObject.x), dFdy(vObject.x))), length(vec2(dFdx(vObject.y), dFdy(vObject.y))));
      vec2 slope = blNoiseSlope((vObject + vec3(0.0, 0.0, rippleTime)) * scale, ${detail}, 0.55, pixel * scale.xy);
      slope *= scale.xy * ${glslFloat(strength)};
      normal = normalize(mat3(viewMatrix) * vec3(-slope.x, 1.0, slope.y));
    }`
}

/**
 * One of Blender's Bryce materials (material() in blender/bryce_look.py) on Three's Phong: Phong already is
 * Bryce's model, so lights, hard shadows and maps stay Three's. The patch swaps in the flat ambient colour,
 * the sharp mirror and the distance haze.
 *
 * shared holds the place's uniforms: its sky, its reflection textures and its light band (see Place).
 *
 * mirrors says what a surface can reflect besides the sky. It's compiled in, not switched, because WebGL refuses
 * a draw into a texture the shader can also read:
 *   plane  the place's one level mirror, water or a polished floor, from the mirrored camera's picture
 *   cube   the disc, from a cube map drawn around it
 *   near   anything else shiny, from the disc's cube map, as if it all stood on a sphere the size of the square.
 *          Right in kind but not in detail: a window shows the houses opposite, not exactly the ones it should.
 */
export function createBryceMaterial(
  p: MaterialPreset,
  shared: Uniforms,
  mirrors: 'sky' | 'plane' | 'cube' | 'near' = 'sky',
): MeshPhongMaterial {
  const alpha = p.specSize * p.specSize
  const mat = new MeshPhongMaterial({
    color: new Color().setRGB(p.diffuse[0], p.diffuse[1], p.diffuse[2]),
    specular: new Color().setRGB(p.spec[0] * p.specAmt, p.spec[1] * p.specAmt, p.spec[2] * p.specAmt),
    shininess: Math.min(2 / (alpha * alpha) - 2, 20000),
    dithering: true,
    transparent: p.opacity !== undefined,
    opacity: p.opacity ?? 1,
  })
  const isPlane = mirrors === 'plane'
  const own: Uniforms = {
    bDiffuseAmt: { value: p.diffuseAmt },
    bAmbient: { value: new Vector3(...p.ambient).multiplyScalar(p.ambientAmt) },
    bReflect: { value: p.reflect },
    bReflectCol: { value: new Vector3(...p.reflectCol) },
    bSpec: { value: new Vector3(...p.spec).multiplyScalar(p.specAmt) },
  }

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, own)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObject;\nvarying vec3 vWorld;')
      .replace(
        '#include <fog_vertex>',
        /* glsl */ `
        vObject = vec3(position.x, -position.z, position.y); // Blender's object coordinates
        vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        ${NOISE_GLSL}
        ${SKY_GLSL}
        varying vec3 vObject;
        varying vec3 vWorld;
        uniform vec3 bAmbient, bReflectCol, bSpec;
        uniform float bDiffuseAmt, bReflect;
        uniform float hazeDist, hazeAmount, hazeOn;
        uniform sampler2D planarMap, planarDepth;
        uniform mat4 planarMatrix;
        uniform float planarOn, hasWater;
        uniform vec3 waterBody, waterMirror;

        vec3 inPlanar(vec3 p) {
          vec4 q = planarMatrix * vec4(p, 1.0);
          return q.xyz / q.w;
        }
        uniform samplerCube localCube;
        uniform vec3 localCubeAt;
        uniform float localCubeReach, nearReach, nearOn;
        uniform vec3 bandCol;
        uniform float bandHeight, bandWidth, rippleTime;`,
      )
      // Three's Phong adds a Fresnel glint at grazing angles even with no specular colour, which Bryce hasn't got: under
      // a low sun a matt floor would flash. Without specular, no highlight at all.
      .replace('#include <specularmap_fragment>', `#include <specularmap_fragment>${p.specAmt > 0 ? '' : '\n        specularStrength = 0.0;'}`)
      .replace('#include <map_fragment>', `#include <map_fragment>${p.speckle ? speckleGlsl(p.speckle) : ''}${p.ramp ? rampGlsl(p.ramp) : ''}${p.checker ? checkerGlsl(p.checker) : ''}
        vec3 bBase = diffuseColor.rgb;
        diffuseColor.rgb *= bDiffuseAmt;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${p.ripple ? rippleGlsl(p.ripple) : ''}`)
      .replace(
        '#include <envmap_fragment>',
        /* glsl */ `
        vec3 toFrag = normalize(vWorld - cameraPosition);
        vec3 worldN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        vec3 refl = reflect(toFrag, worldN);
        ${p.ripple ? 'refl.y = abs(refl.y); // a ripple steep enough to aim down would meet another ripple' : ''}
        ${
          isPlane
            ? 'vec3 seen = brycesky(refl, 1.0);'
            : /* glsl */ `
        // Where there's water, a mirror aimed down sees it, and the sky in that.
        bool atWater = hasWater > 0.5 && refl.y < 0.0;
        vec3 seen = brycesky(atWater ? refl * vec3(1.0, -1.0, 1.0) : refl, 1.0);
        if (atWater) seen = waterBody + waterMirror * seen;`
        }
        ${
          isPlane
            ? /* glsl */ `
        if (planarOn > 0.5) {
          // Follow the reflected ray through the mirrored camera's picture until it goes behind something. Near
          // steps are short, so a reflection stays joined to whatever stands in the water.
          float near = 0.0, far = 0.12;
          vec3 q;
          ${
            p.ripple
              ? /* glsl */ `
          for (int i = 0; i < 12; i++) {
            q = inPlanar(vWorld + refl * far);
            if (q.z > texture2D(planarDepth, q.xy).r) break;
            near = far;
            far *= 1.75;
          }
          for (int i = 0; i < 4; i++) {
            float mid = 0.5 * (near + far);
            q = inPlanar(vWorld + refl * mid);
            if (q.z > texture2D(planarDepth, q.xy).r) far = mid; else near = mid;
          }`
              : '// Flat: the ray stays on one pixel of the picture, however far it goes.'
          }
          vec4 hit = texture2D(planarMap, inPlanar(vWorld + refl * far).xy);
          seen = seen * (1.0 - hit.a) + hit.rgb;
        }`
            : ''
        }
        ${
          mirrors === 'near'
            ? /* glsl */ `
        {
          vec3 o = vWorld - localCubeAt;
          float b = dot(o, refl);
          float t = -b + sqrt(max(b * b - dot(o, o) + nearReach * nearReach, 0.0));
          // Beyond the square that guess stops holding, so it goes soft there rather than showing houses askew.
          float soft = 6.0 * smoothstep(0.6 * nearReach, 1.3 * nearReach, length(o));
          vec4 hit = textureLod(localCube, o + refl * t, soft) * nearOn;
          seen = seen * (1.0 - hit.a) + hit.rgb;
        }`
            : ''
        }
        ${
          mirrors === 'cube'
            ? /* glsl */ `
        {
          // Aim at where the ray meets a sphere round the object, so near things don't slide about.
          vec3 o = vWorld - localCubeAt;
          float b = dot(o, refl);
          float t = -b + sqrt(max(b * b - dot(o, o) + localCubeReach * localCubeReach, 0.0));
          vec3 look = o + refl * t;
          vec4 hit = textureLod(localCube, look, 0.0);
          seen = seen * (1.0 - hit.a) + hit.rgb;
        }`
            : ''
        }
        vec3 direct = reflectedLight.directDiffuse + bBase * bAmbient;
        // The playable light: a level sheet of it, crossing whatever stands at that height.
        direct += bBase * bandCol * smoothstep(1.0, 0.75, abs(vWorld.y - bandHeight) / bandWidth);
        outgoingLight = mix(direct, seen * bReflectCol, bReflect)
          + reflectedLight.directSpecular
          + bSpec * seen;
        float haze = hazeOn * hazeAmount * (1.0 - exp(-distance(vWorld, cameraPosition) / hazeDist));
        ${
          p.opacity === undefined
            ? 'outgoingLight = mix(outgoingLight, skyHaze, haze);'
            : /* glsl */ `
        // The haze in front of glass is solid, so it also hides what's behind.
        float seenThrough = (1.0 - opacity) * (1.0 - haze);
        outgoingLight = mix(outgoingLight * opacity, skyHaze, haze) / (1.0 - seenThrough);
        diffuseColor.a = 1.0 - seenThrough;`
        }`,
      )
  }
  // Materials with different GLSL must not share a compiled program.
  mat.customProgramCacheKey = () => JSON.stringify([p.speckle, p.ramp, p.checker, p.ripple, p.opacity !== undefined, p.specAmt > 0, mirrors])
  return mat
}
