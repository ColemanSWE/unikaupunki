import look from '../../look/bryce.json'

/** The settings Cycles renders with, read from the same file (see docs/bryce-look.md). Colours are linear. */
export type Rgb = [number, number, number]

export interface SkyPreset {
  zenith: Rgb
  horizon: Rgb
  haze: Rgb
  cloud: Rgb
  cloudShade: Rgb
  cover: number
  cloudScale: number
  stretch: number
  hazeBand: number
  /** Toward the sun, in Blender's axes (Z up). */
  sunDir: Rgb
  sunCol: Rgb
  sunSize: number
  distanceHaze: { dist: number; amount: number }
}

export interface MaterialPreset {
  diffuse: Rgb
  diffuseAmt: number
  ambient: Rgb
  ambientAmt: number
  spec: Rgb
  specAmt: number
  specSize: number
  reflect: number
  reflectCol: Rgb
  /** Clear glass: how much of it is glass, and how much is what's behind. Solid without it. */
  opacity?: number
  speckle?: { scale: number; detail: number; roughness: number; stops: [number, Rgb][] }
  /** A gradient up the object, between two heights in metres. */
  ramp?: { from: number; to: number; stops: [number, Rgb][] }
  checker?: { size: number; a: Rgb; b: Rgb }
  ripple?: { scale: Rgb; strength: number; detail: number }
}

export const SKIES = look.skies as unknown as Record<string, SkyPreset>
export const MATERIALS = look.materials as unknown as Record<string, MaterialPreset>
export const SUN = look.sun
