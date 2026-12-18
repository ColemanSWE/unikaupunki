import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { TransitFeed } from './feed.ts'
import { Calls, STOPS, subscriptions, type Stop } from './hfp.ts'

const NOW = Date.parse('2026-12-18T13:30:00Z')
const STOPS_HERE: Record<number, Stop> = {
  1111431: { place: 'hakaniemi', mode: 'tram', name: 'Hakaniemi' },
  1121602: { place: 'sornainen', mode: 'metro', name: 'Sörnäinen (M)' },
  1111602: { place: 'hakaniemi', mode: 'metro', name: 'Hakaniemi (M)' },
}

const at = (seconds: number) => new Date(NOW + seconds * 1000).toISOString()

function ars(stop: number, seconds = 0, vehicle = 435) {
  const topic = `/hfp/v2/journey/ongoing/ars/tram/0040/${vehicle}/1003/1/Olympiaterminaali/15:08/${stop}/5/60;24/19/75/17`
  const body = { desi: '3', dir: '1', oper: 40, veh: vehicle, tst: at(seconds), oday: '2026-12-18', start: '15:08', stop }
  return [topic, JSON.stringify({ ARS: body })] as const
}

function vp(next: number, seconds: number, vehicle = 179, mode = 'metro') {
  const topic = `/hfp/v2/journey/ongoing/vp/${mode}/0050/${vehicle}/31M1/2/Matinkylä/15:12/${next}/3/60;24/19/85/79`
  const body = { desi: 'M1', dir: '2', oper: 50, veh: vehicle, tst: at(seconds), oday: '2026-12-18', start: '15:12', stop: null }
  return [topic, JSON.stringify({ VP: body })] as const
}

describe('reading HSL', () => {
  it('hears a tram arrive at one of our stops, and only once', () => {
    const calls = new Calls(STOPS_HERE)
    expect(calls.read(...ars(1111431), NOW)).toEqual({ place: 'hakaniemi', mode: 'tram', route: '3', at: NOW })
    expect(calls.read(...ars(1111431, 1), NOW)).toBeUndefined()
  })

  it('ignores other stops, old news and nonsense', () => {
    const calls = new Calls(STOPS_HERE)
    expect(calls.read(...ars(1020457), NOW)).toBeUndefined()
    expect(calls.read(...ars(1111431, -600), NOW)).toBeUndefined()
    expect(calls.read(ars(1111431)[0], 'not json', NOW)).toBeUndefined()
    expect(calls.read(ars(1111431)[0], 'null', NOW)).toBeUndefined()
    expect(calls.read('/hfp/v2/short', '{}', NOW)).toBeUndefined()
  })

  it("takes a metro's leaving a station from the stop it's heading for", () => {
    const calls = new Calls(STOPS_HERE)
    expect(calls.read(...vp(1121602, -20), NOW)).toBeUndefined()
    expect(calls.read(...vp(1121602, -10), NOW)).toBeUndefined()
    expect(calls.read(...vp(1111602, -5), NOW)).toEqual({ place: 'sornainen', mode: 'metro', route: 'M1', at: NOW - 5000 })
  })

  it('lets a late message say nothing, and hears a pair of coupled units as one train', () => {
    const calls = new Calls(STOPS_HERE)
    calls.read(...vp(1121602, -20), NOW)
    calls.read(...vp(1111602, -5), NOW)
    // Sent before the last, arrived after it.
    expect(calls.read(...vp(1121602, -15), NOW)).toBeUndefined()
    expect(calls.read(...vp(1111602, -4), NOW)).toBeUndefined()
    // The second unit of the same train.
    calls.read(...vp(1121602, -19, 121), NOW)
    expect(calls.read(...vp(1111602, -3, 121), NOW)).toBeUndefined()
  })

  it("doesn't count the first sight of a vehicle as leaving", () => {
    const calls = new Calls(STOPS_HERE)
    expect(calls.read(...vp(1111602, -5), NOW)).toBeUndefined()
  })

  it('subscribes to each tram and bus stop, and to every metro and ferry', () => {
    expect(subscriptions(STOPS_HERE)).toEqual([
      '/hfp/v2/journey/ongoing/ars/+/+/+/+/+/+/+/1111431/#',
      '/hfp/v2/journey/ongoing/vp/metro/#',
      '/hfp/v2/journey/ongoing/vp/ferry/#',
    ])
  })

  it('has stops in every place, for every kind of vehicle', () => {
    const stops = Object.values(STOPS)
    for (const place of ['sornainen', 'hakaniemi', 'senaatintori']) expect(stops.some((s) => s.place === place)).toBe(true)
    for (const mode of ['tram', 'bus', 'metro', 'ferry']) expect(stops.some((s) => s.mode === mode)).toBe(true)
  })
})

describe('the server', () => {
  const feed = new TransitFeed({ live: false })
  let server: Server
  let base: string

  beforeAll(async () => {
    server = createServer((req, res) => feed.handle(req, res) || res.writeHead(404).end())
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })
  afterAll(() => {
    server.closeAllConnections()
    server.close()
  })

  it('streams each arrival to whoever is listening, as it happens', async () => {
    const res = await fetch(`${base}/api/arrivals`)
    expect(res.headers.get('content-type')).toBe('text/event-stream')
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
    expect((await reader.read()).value).toBe('retry: 15000\n\n')
    const arrival = { place: 'hakaniemi', mode: 'tram', route: '3', at: NOW } as const
    feed.publish(arrival)
    expect((await reader.read()).value).toBe(`event: arrival\ndata: ${JSON.stringify(arrival)}\n\n`)
    await reader.cancel()
  })

  it('says how it is, wherever the site is mounted, and leaves other paths alone', async () => {
    const status = await (await fetch(`${base}/some/folder/api/transit?x=1`)).json()
    expect(status).toMatchObject({ live: false, connected: false, recent: [{ place: 'hakaniemi', mode: 'tram' }] })
    expect((await fetch(`${base}/api/elsewhere`)).status).toBe(404)
    expect((await fetch(`${base}/api/transit`, { method: 'POST' })).status).toBe(405)
  })
})
