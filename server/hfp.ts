/**
 * Reads HSL's high-frequency positioning feed (HFP: https://digitransit.fi/en/developers/apis/5-realtime-api/vehicle-positions/)
 * and picks out the moments a real vehicle stops at one of the real stops our places were taken from.
 *
 * Trams and buses say so themselves, with an ARS ("arrived at stop") event. The metro and the ferries only send their
 * positions, but each carries the stop it's heading for: when that changes, the vehicle has just left the one before.
 */
import type { Arrival, Mode, PlaceName } from '../src/audio/score.ts'

/**
 * HSL's own stop numbers, as HFP gives them in `stop` and `next_stop`: the stops within a short walk of each real place,
 * found by listening to the feed round it on 18 December 2026. Names say where, and which lines stopped there then.
 */
export const STOPS: Record<number, Stop> = {
  // Sörnäinen: the square over the station, and Hämeentie and Helsinginkatu where they meet at the Curve.
  1121601: { place: 'sornainen', mode: 'metro', name: 'Sörnäinen metro, eastbound' },
  1121602: { place: 'sornainen', mode: 'metro', name: 'Sörnäinen metro, westbound' },
  1121437: { place: 'sornainen', mode: 'tram', name: 'Sörnäinen, on the square (1, 8)' },
  1121436: { place: 'sornainen', mode: 'tram', name: 'Sörnäinen, east of the square (1, 8)' },
  1113435: { place: 'sornainen', mode: 'tram', name: 'Hämeentie, north of the Curve (6, 7)' },
  1113434: { place: 'sornainen', mode: 'tram', name: 'Hämeentie, south of the Curve (6, 7)' },
  1113131: { place: 'sornainen', mode: 'bus', name: 'Hämeentie, by the square' },
  1121124: { place: 'sornainen', mode: 'bus', name: 'Helsinginkatu, east of the square' },
  1121130: { place: 'sornainen', mode: 'bus', name: 'Hämeentie, north of the square' },
  // Hakaniemi: the market square and the station under it.
  1111601: { place: 'hakaniemi', mode: 'metro', name: 'Hakaniemi metro, eastbound' },
  1111602: { place: 'hakaniemi', mode: 'metro', name: 'Hakaniemi metro, westbound' },
  1111427: { place: 'hakaniemi', mode: 'tram', name: 'Hakaniemi (6)' },
  1111428: { place: 'hakaniemi', mode: 'tram', name: 'Hakaniemi (3, 9)' },
  1111429: { place: 'hakaniemi', mode: 'tram', name: 'Hakaniemi (3, 9)' },
  1111430: { place: 'hakaniemi', mode: 'tram', name: 'Hakaniemi (6, 7)' },
  1111401: { place: 'hakaniemi', mode: 'tram', name: 'Hakaniemi, by the market (12)' },
  1111402: { place: 'hakaniemi', mode: 'tram', name: 'Hakaniemi, by the market (12)' },
  1111112: { place: 'hakaniemi', mode: 'bus', name: 'Hakaniemi, by the market' },
  1111116: { place: 'hakaniemi', mode: 'bus', name: 'Hakaniemi, west of the market' },
  1111117: { place: 'hakaniemi', mode: 'bus', name: 'Hakaniemi, east of the market' },
  1111142: { place: 'hakaniemi', mode: 'bus', name: 'Hakaniemi, by the station' },
  // Senaatintori, and the market square down at the water, which is part of the same place.
  1020450: { place: 'senaatintori', mode: 'tram', name: 'Senaatintori (2, 4, 5, 7)' },
  1020455: { place: 'senaatintori', mode: 'tram', name: 'Senaatintori (2, 5)' },
  1010419: { place: 'senaatintori', mode: 'tram', name: 'East of the cathedral (7)' },
  1010420: { place: 'senaatintori', mode: 'tram', name: 'East of the cathedral (7)' },
  1030424: { place: 'senaatintori', mode: 'tram', name: 'Kauppatori (2)' },
  1030425: { place: 'senaatintori', mode: 'tram', name: 'Kauppatori (2)' },
  1030701: { place: 'senaatintori', mode: 'ferry', name: 'Kauppatori, the Suomenlinna ferry' },
}

export interface Stop {
  place: PlaceName
  /** What stops there. A tram stop may serve buses too, and they're heard as buses. */
  mode: Mode
  /** HSL's name for it, to find it again. */
  name: string
}

const BY_ITSELF: Mode[] = ['tram', 'bus']
const BY_POSITION: Mode[] = ['metro', 'ferry']

/** What to subscribe to: each tram and bus stop's arrivals, and every metro and ferry's position. */
export function subscriptions(stops = STOPS): string[] {
  return [
    ...Object.entries(stops)
      .filter(([, { mode }]) => BY_ITSELF.includes(mode))
      .map(([stop]) => `/hfp/v2/journey/ongoing/ars/+/+/+/+/+/+/+/${stop}/#`),
    ...BY_POSITION.map((mode) => `/hfp/v2/journey/ongoing/vp/${mode}/#`),
  ]
}

/** Older than this, a message is history. The metro's positions can come in a minute late. */
const STALE = 90_000
/** A vehicle or a call not heard of for this long is forgotten. */
const FORGET = 3 * 3600_000
const TIDY_EVERY = 5000

interface Heading {
  journey: string
  next: string
  tst: number
  seen: number
}

/** Turns the feed's messages into arrivals, each once. */
export class Calls {
  private readonly stops: typeof STOPS
  /** Where each metro or ferry was last heading, by vehicle: a pair of coupled metro units each report their own. */
  private readonly heading = new Map<string, Heading>()
  /** Each journey's call at each stop, once, however many units or repeats report it. */
  private readonly called = new Map<string, number>()
  private reads = 0

  constructor(stops = STOPS) {
    this.stops = stops
  }

  /** One message from the broker. Returns the arrival it completes, if it does. */
  read(topic: string, payload: string | Uint8Array, now = Date.now()): Arrival | undefined {
    if (++this.reads % TIDY_EVERY === 0) this.tidy(now)
    // /hfp/v2/journey/ongoing/<event>/<mode>/<operator>/<vehicle>/<route>/<direction>/<headsign>/<start>/<next stop>/...
    const level = topic.split('/')
    const [event, mode, operator, vehicle, route, direction, , start, next] = level.slice(5, 14)
    const body = parse(payload)
    if (!body) return
    const tst = Date.parse(String(body.tst))
    if (!(now - tst < STALE)) return
    const journey = `${mode} ${route} ${direction} ${body.oday} ${start}`
    const line = String(body.desi ?? route)

    if (event === 'ars' && BY_ITSELF.includes(mode as Mode)) {
      return this.call(journey, Number(body.stop ?? next), mode as Mode, line, tst, now)
    }
    if (event === 'vp' && BY_POSITION.includes(mode as Mode)) {
      const key = `${mode} ${operator} ${vehicle}`
      const was = this.heading.get(key)
      // Messages overtake each other on the way. Only the newest says where a vehicle is going.
      if (was && was.journey === journey && tst <= was.tst) return
      this.heading.set(key, { journey, next, tst, seen: now })
      if (was && was.journey === journey && was.next !== next) {
        return this.call(journey, Number(was.next), mode as Mode, line, tst, now)
      }
    }
  }

  private call(journey: string, stop: number, mode: Mode, route: string, at: number, now: number): Arrival | undefined {
    const where = this.stops[stop]
    const key = `${journey} at ${stop}`
    if (!where || this.called.has(key)) return
    this.called.set(key, now)
    return { place: where.place, mode, route, at }
  }

  private tidy(now: number): void {
    for (const [key, { seen }] of this.heading) if (now - seen > FORGET) this.heading.delete(key)
    for (const [key, when] of this.called) if (now - when > FORGET) this.called.delete(key)
  }
}

function parse(payload: string | Uint8Array): Record<string, unknown> | undefined {
  try {
    const message = JSON.parse(typeof payload === 'string' ? payload : new TextDecoder().decode(payload))
    // One key, the event's name in capitals: { "VP": { ... } }.
    const body = Object.values(message ?? {})[0]
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : undefined
  } catch {
    return
  }
}
