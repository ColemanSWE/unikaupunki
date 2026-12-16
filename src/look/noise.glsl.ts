/**
 * Blender's Perlin noise and its hash, in GLSL, so a cloud or a granite speckle lands in the same place in
 * the browser as in the Cycles plate. Follows Blender's own shader (gpu_shader_common_hash.glsl and
 * gpu_shader_material_noise.glsl): Bob Jenkins' lookup3 hash and a normalised fBM with lacunarity 2.
 */
export const NOISE_GLSL = /* glsl */ `
uint blRot(uint x, int k) { return (x << k) | (x >> (32 - k)); }

uint blFinal(uint a, uint b, uint c) {
  c ^= b; c -= blRot(b, 14);
  a ^= c; a -= blRot(c, 11);
  b ^= a; b -= blRot(a, 25);
  c ^= b; c -= blRot(b, 16);
  a ^= c; a -= blRot(c, 4);
  b ^= a; b -= blRot(a, 14);
  c ^= b; c -= blRot(b, 24);
  return c;
}

uint blHash2(uint x, uint y) {
  uint s = 0xdeadbeefu + (2u << 2) + 13u;
  return blFinal(s + x, s + y, s);
}

uint blHash3(ivec3 k) {
  uint s = 0xdeadbeefu + (3u << 2) + 13u;
  return blFinal(s + uint(k.x), s + uint(k.y), s + uint(k.z));
}

float blHashFloat(float a, float b) {
  return float(blHash2(floatBitsToUint(a), floatBitsToUint(b))) / 4294967295.0;
}

vec3 blOffset(float seed) {
  return 100.0 + 100.0 * vec3(blHashFloat(seed, 0.0), blHashFloat(seed, 1.0), blHashFloat(seed, 2.0));
}

float blGrad(ivec3 cell, vec3 f) {
  uint h = blHash3(cell) & 15u;
  float u = h < 8u ? f.x : f.y;
  float vt = (h == 12u || h == 14u) ? f.x : f.z;
  float v = h < 4u ? f.y : vt;
  return ((h & 1u) != 0u ? -u : u) + ((h & 2u) != 0u ? -v : v);
}

float blPerlin(vec3 p) {
  vec3 base = floor(p);
  ivec3 i = ivec3(base);
  vec3 f = p - base;
  vec3 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec4 near = vec4(blGrad(i, f), blGrad(i + ivec3(1, 0, 0), f - vec3(1, 0, 0)),
                   blGrad(i + ivec3(0, 1, 0), f - vec3(0, 1, 0)), blGrad(i + ivec3(1, 1, 0), f - vec3(1, 1, 0)));
  vec4 far = vec4(blGrad(i + ivec3(0, 0, 1), f - vec3(0, 0, 1)), blGrad(i + ivec3(1, 0, 1), f - vec3(1, 0, 1)),
                  blGrad(i + ivec3(0, 1, 1), f - vec3(0, 1, 1)), blGrad(i + ivec3(1, 1, 1), f - vec3(1, 1, 1)));
  vec4 z = mix(near, far, w.z);
  vec2 y = mix(z.xy, z.zw, w.y);
  return 0.982 * mix(y.x, y.y, w.x);
}

/** The Noise Texture node's Fac, for a whole-number Detail. */
float blNoise(vec3 p, int detail, float roughness, float distortion) {
  if (distortion != 0.0) {
    p += distortion * vec3(blPerlin(p + blOffset(0.0)), blPerlin(p + blOffset(1.0)), blPerlin(p + blOffset(2.0)));
  }
  float scale = 1.0, amp = 1.0, total = 0.0, sum = 0.0;
  for (int i = 0; i <= detail; i++) {
    sum += blPerlin(p * scale) * amp;
    total += amp;
    amp *= roughness;
    scale *= 2.0;
  }
  return 0.5 * sum / total + 0.5;
}
`
