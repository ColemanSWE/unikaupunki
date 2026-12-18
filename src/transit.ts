import type { Arrival, Mode, PlaceName } from './audio/score'

const PLACES: PlaceName[] = ['sornainen', 'hakaniemi', 'senaatintori']
const MODES: Mode[] = ['tram', 'bus', 'metro', 'ferry']

/** Where the server sends HSL's arrivals: beside the page, unless the build was told otherwise. */
const URL = import.meta.env.VITE_TRANSIT_URL || 'api/arrivals'

/** Only what we know how to play. Anything else from the wire is dropped. */
export function readArrival(data: string): Arrival | undefined {
  try {
    const a = JSON.parse(data) as Partial<Arrival>
    if (!PLACES.includes(a.place!) || !MODES.includes(a.mode!)) return
    return { place: a.place!, mode: a.mode!, route: String(a.route ?? ''), at: Number(a.at) }
  } catch {
    return
  }
}

/**
 * Listens for the city's real trams, buses, metros and ferries arriving (server/feed.ts). Optional: a static copy of
 * the site has no server, the browser gives up on the first refusal, and nothing is missing but these sounds.
 */
export function listenForArrivals(heard: (arrival: Arrival) => void): () => void {
  if (typeof EventSource === 'undefined') return () => {}
  const source = new EventSource(URL)
  source.addEventListener('arrival', (e) => {
    const arrival = readArrival(e.data)
    if (arrival) heard(arrival)
  })
  return () => source.close()
}
