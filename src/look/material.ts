import { Color, MeshPhongMaterial, Vector3 } from 'three'
import type { MaterialPreset } from './presets'
import { SKY_GLSL, type Uniforms } from './sky'

const glslFloat = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n))
const glslVec3 = (c: readonly number[]) => `vec3(${c.map(glslFloat).join(', ')})`

/** The colour of a procedural stone: Blender's noise through a colour ramp, as GLSL. */
function speckleGlsl({ scale, detail, roughness, stops }: NonNullable<MaterialPreset['speckle']>): string {
  const ramp = stops.slice(1).map(([pos, col], i) => {
    const from = stops[i][0]
    return `c = mix(c, ${glslVec3(col)}, clamp((n - ${glslFloat(from)}) / ${glslFloat(pos - from)}, 0.0, 1.0));`
  })
  return /* glsl */ `
    {
      float n = blNoise(vObject * ${glslFloat(scale)}, ${detail}, ${glslFloat(roughness)}, 0.0);
      vec3 c = ${glslVec3(stops[0][1])};
      ${ramp.join('\n      ')}
      diffuseColor.rgb *= c;
    }`
}

/** Water's horizontal streaks: the slope of the same noise the Bump node reads. */
function rippleGlsl({ scale, strength, detail }: NonNullable<MaterialPreset['ripple']>): string {
  const h = (offset: string) =>
    `blNoise((vObject + vec3(0.0, 0.0, rippleTime) + ${offset}) * ${glslVec3(scale)}, ${detail}, 0.55, 0.0) * ${glslFloat(strength)}`
  return /* glsl */ `
    {
      // Sampled about a pixel apart, so ripples too small to see average out instead of sparkling.
      float ex = max(length(vec2(dFdx(vObject.x), dFdy(vObject.x))) * 0.5, 0.002);
      float ey = max(length(vec2(dFdx(vObject.y), dFdy(vObject.y))) * 0.5, 0.002);
      float sx = (${h('vec3(ex, 0.0, 0.0)')} - ${h('vec3(-ex, 0.0, 0.0)')}) / (2.0 * ex);
      float sy = (${h('vec3(0.0, ey, 0.0)')} - ${h('vec3(0.0, -ey, 0.0)')}) / (2.0 * ey);
      normal = normalize(mat3(viewMatrix) * vec3(-sx, 1.0, sy));
    }`
}

/**
 * One of Blender's Bryce materials (material() in blender/bryce_look.py) on Three's Phong: Phong already is
 * Bryce's model, so lights, hard shadows and maps stay Three's. The patch swaps in the flat ambient colour,
 * the sharp mirror and the distance haze.
 *
 * shared holds the scene's uniforms: the sky, the reflection textures and the light band (see SceneView).
 * mirrorsScene is for the live object localCube is drawn around; everything else mirrors only the sky. It's
 * compiled in, not switched, because WebGL refuses a draw into a texture the shader can also read.
 */
export function createBryceMaterial(p: MaterialPreset, shared: Uniforms, mirrorsScene = false): MeshPhongMaterial {
  const alpha = p.specSize * p.specSize
  const mat = new MeshPhongMaterial({
    color: new Color().setRGB(p.diffuse[0], p.diffuse[1], p.diffuse[2]),
    specular: new Color().setRGB(p.spec[0] * p.specAmt, p.spec[1] * p.specAmt, p.spec[2] * p.specAmt),
    shininess: Math.min(2 / (alpha * alpha) - 2, 20000),
    dithering: true,
  })
  const isWater = p.ripple !== undefined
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
        ${SKY_GLSL}
        varying vec3 vObject;
        varying vec3 vWorld;
        uniform vec3 bAmbient, bReflectCol, bSpec;
        uniform float bDiffuseAmt, bReflect;
        uniform float hazeDist, hazeAmount, hazeOn;
        uniform sampler2D planarMap, planarDepth;
        uniform mat4 planarMatrix;
        uniform float planarOn;
        uniform vec3 waterBody, waterMirror;

        vec3 inPlanar(vec3 p) {
          vec4 q = planarMatrix * vec4(p, 1.0);
          return q.xyz / q.w;
        }
        uniform samplerCube localCube;
        uniform vec3 localCubeAt;
        uniform float localCubeReach;
        uniform vec3 bandCol;
        uniform float bandHeight, bandWidth, rippleTime;`,
      )
      .replace('#include <map_fragment>', `#include <map_fragment>${p.speckle ? speckleGlsl(p.speckle) : ''}
        vec3 bBase = diffuseColor.rgb;
        diffuseColor.rgb *= bDiffuseAmt;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${p.ripple ? rippleGlsl(p.ripple) : ''}`)
      .replace(
        '#include <envmap_fragment>',
        /* glsl */ `
        vec3 toFrag = normalize(vWorld - cameraPosition);
        vec3 worldN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        vec3 refl = reflect(toFrag, worldN);
        ${isWater ? 'refl.y = abs(refl.y); // a ripple steep enough to aim down would meet another ripple' : ''}
        ${
          isWater
            ? 'vec3 seen = brycesky(refl, 1.0);'
            : /* glsl */ `
        // Aimed down, a mirror sees the water, and the sky in that.
        vec3 seen = brycesky(vec3(refl.x, abs(refl.y), refl.z), 1.0);
        if (refl.y < 0.0) seen = waterBody + waterMirror * seen;`
        }
        ${
          isWater
            ? /* glsl */ `
        if (planarOn > 0.5) {
          // Follow the reflected ray through the mirrored camera's picture until it goes behind something. Near
          // steps are short, so a reflection stays joined to whatever stands in the water.
          float near = 0.0, far = 0.12;
          vec3 q;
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
          }
          vec4 hit = texture2D(planarMap, inPlanar(vWorld + refl * far).xy);
          seen = seen * (1.0 - hit.a) + hit.rgb;
        }`
            : ''
        }
        ${
          mirrorsScene
            ? /* glsl */ `
        {
          // Aim at where the ray meets a sphere round the object, so near things don't slide about.
          vec3 o = vWorld - localCubeAt;
          float b = dot(o, refl);
          float t = -b + sqrt(max(b * b - dot(o, o) + localCubeReach * localCubeReach, 0.0));
          vec3 look = o + refl * t;
          vec4 hit = textureCube(localCube, look);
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
        outgoingLight = mix(outgoingLight, skyHaze, haze);`,
      )
  }
  // Materials with different GLSL must not share a compiled program.
  mat.customProgramCacheKey = () => JSON.stringify([p.speckle, p.ripple, mirrorsScene])
  return mat
}
