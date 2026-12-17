import type { PlaceName } from '../audio/score'

export interface PlaceSpec {
  name: PlaceName
  url: string
  sky: string
  /** Printed on the ticket, in Finnish and Swedish like the city's own signs. */
  names: [string, string]
  /** What a screen reader says on arrival. */
  label: string
}

export const ROOMS: PlaceSpec[] = [
  { name: 'sornainen', url: 'scenes/rooms/sornainen.glb', sky: 'kurvi', names: ['Sörnäinen', 'Sörnäs'], label: 'On the square above Sörnäinen metro station' },
  // A placeholder, until the yellow house's passage has a place of its own (blender/rooms.py).
  { name: 'hall', url: 'scenes/rooms/hall.glb', sky: 'coldNight', names: ['Pylvässali', 'Pelarsalen'], label: 'In a pillared hall above the clouds' },
  { name: 'hakaniemi', url: 'scenes/rooms/hakaniemi.glb', sky: 'marketMorning', names: ['Hakaniemi', 'Hagnäs'], label: 'On a landing above the water at Hakaniemi market' },
]

/** Where the piece starts, and what Reset goes back to. */
export const AUTHORED = { disc: 0.3, panes: [false, false, false, false], pulled: false }
