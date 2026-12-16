import type { PlaceName } from '../audio/score'

/** The placeholder rooms from blender/rooms.py. Real locations replace these. */
export interface PlaceSpec {
  name: PlaceName
  url: string
  sky: string
  /** What a screen reader says on arrival. */
  label: string
}

export const ROOMS: PlaceSpec[] = [
  { name: 'shore', url: 'scenes/rooms/shore.glb', sky: 'whiteNight', label: 'On a stone quay in still water' },
  { name: 'hall', url: 'scenes/rooms/hall.glb', sky: 'coldNight', label: 'In a pillared hall above the clouds' },
]

/** Where the piece starts, and what Reset goes back to. */
export const AUTHORED = { disc: 0.3 }
