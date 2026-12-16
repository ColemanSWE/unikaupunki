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

/**
 * The Noise Texture node's Fac, for a whole-number Detail. pixel is how wide a screen pixel is at p, or 0. Layers
 * finer than that can only shimmer, so they fade out, and the ones left aren't worked out at all.
 */
float blNoiseSeen(vec3 p, int detail, float roughness, float pixel) {
  float scale = 1.0, amp = 1.0, total = 0.0, sum = 0.0;
  for (int i = 0; i <= detail; i++) {
    float seen = 1.0 - smoothstep(0.5, 1.2, pixel * scale);
    if (seen > 0.0) sum += blPerlin(p * scale) * amp * seen;
    total += amp;
    amp *= roughness;
    scale *= 2.0;
  }
  return 0.5 * sum / total + 0.5;
}

float blNoise(vec3 p, int detail, float roughness, float distortion) {
  if (distortion != 0.0) {
    p += distortion * vec3(blPerlin(p + blOffset(0.0)), blPerlin(p + blOffset(1.0)), blPerlin(p + blOffset(2.0)));
  }
  return blNoiseSeen(p, detail, roughness, 0.0);
}

/** One corner of blPerlin: its gradient, and in w what it adds at f. */
vec4 blCorner(ivec3 cell, vec3 f) {
  uint h = blHash3(cell) & 15u;
  vec3 u = h < 8u ? vec3(1, 0, 0) : vec3(0, 1, 0);
  vec3 v = h < 4u ? vec3(0, 1, 0) : (h == 12u || h == 14u) ? vec3(1, 0, 0) : vec3(0, 0, 1);
  vec3 g = ((h & 1u) != 0u ? -u : u) + ((h & 2u) != 0u ? -v : v);
  return vec4(g, dot(g, f));
}

/** The slope of blPerlin in x and y, for the price of one blPerlin. Stepping to either side takes four. */
vec2 blPerlinSlope(vec3 p) {
  vec3 base = floor(p);
  ivec3 i = ivec3(base);
  vec3 f = p - base;
  vec3 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 dw = 30.0 * f.xy * f.xy * (f.xy - 1.0) * (f.xy - 1.0);
  vec4 c00 = mix(blCorner(i, f), blCorner(i + ivec3(0, 0, 1), f - vec3(0, 0, 1)), w.z);
  vec4 c10 = mix(blCorner(i + ivec3(1, 0, 0), f - vec3(1, 0, 0)), blCorner(i + ivec3(1, 0, 1), f - vec3(1, 0, 1)), w.z);
  vec4 c01 = mix(blCorner(i + ivec3(0, 1, 0), f - vec3(0, 1, 0)), blCorner(i + ivec3(0, 1, 1), f - vec3(0, 1, 1)), w.z);
  vec4 c11 = mix(blCorner(i + ivec3(1, 1, 0), f - vec3(1, 1, 0)), blCorner(i + ivec3(1, 1, 1), f - vec3(1, 1, 1)), w.z);
  vec2 slope = mix(mix(c00.xy, c10.xy, w.x), mix(c01.xy, c11.xy, w.x), w.y);
  slope += dw * vec2(mix(c10.w - c00.w, c11.w - c01.w, w.y), mix(c01.w - c00.w, c11.w - c10.w, w.x));
  return 0.982 * slope;
}

/**
 * The slope of blNoise in x and y, as measured across a pixel: the wider the pixel is in a layer's cells, the less
 * of that layer is left. pixel is the pixel's width along each.
 */
vec2 blNoiseSlope(vec3 p, int detail, float roughness, vec2 pixel) {
  float scale = 1.0, amp = 1.0, total = 0.0;
  vec2 sum = vec2(0.0);
  for (int i = 0; i <= detail; i++) {
    vec2 wide = pixel * scale;
    vec2 seen = 1.0 / (1.0 + wide * wide);
    if (max(seen.x, seen.y) > 0.03) sum += blPerlinSlope(p * scale) * amp * scale * seen;
    total += amp;
    amp *= roughness;
    scale *= 2.0;
  }
  return 0.5 * sum / total;
}
`
