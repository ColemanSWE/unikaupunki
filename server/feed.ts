/**
 * The server's side of the live arrivals: one connection to HSL's broker, shared by every visitor, and two routes.
 *
 *   GET api/arrivals   server-sent events, one `arrival` per real vehicle at one of our stops (src/transit.ts)
 *   GET api/transit    JSON: whether the feed is up, and the last few arrivals
 *
 * Used by the Vite dev and preview servers (vite.config.ts) and by `npm run serve` (server/main.ts).
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import mqtt, { type MqttClient } from 'mqtt'
import type { Arrival } from '../src/audio/score.ts'
import { Calls, subscriptions } from './hfp.ts'

/** HSL's public broker. No key, and the data is CC BY 4.0 (CREDITS.md). */
const BROKER = 'wss://mqtt.hsl.fi:443/'
/** A comment down each open stream this often, so proxies don't take it for dead. */
const HEARTBEAT = 25_000
/** How long a browser that lost the stream waits before asking again. */
const RETRY = 15_000
const RECENT = 20

export interface FeedOptions {
  /** false: answer the routes but never connect to HSL, so nothing arrives unless published by hand. */
  live?: boolean
  broker?: string
  /** End each stream after this long, in milliseconds, where the host caps a request's length (api/arrivals.ts). */
  streamFor?: number
  /** How soon, in milliseconds, a browser asks again after a stream ends. */
  retry?: number
}

export class TransitFeed {
  /** The newest first. */
  readonly recent: Arrival[] = []
  private readonly live: boolean
  private readonly broker: string
  private readonly streamFor?: number
  private readonly retry: number
  private readonly calls = new Calls()
  private readonly listeners = new Set<(arrival: Arrival) => void>()
  private client?: MqttClient
  private connected = false
  private messages = 0

  constructor({ live = true, broker = BROKER, streamFor, retry = RETRY }: FeedOptions = {}) {
    this.live = live
    this.broker = broker
    this.streamFor = streamFor
    this.retry = retry
  }

  /** Connects, once. Called by the first request, so a server nobody visits never does. */
  start(): void {
    if (!this.live || this.client) return
    const client = mqtt.connect(this.broker, { reconnectPeriod: 10_000, connectTimeout: 10_000 })
    this.client = client
    client.on('connect', () => {
      this.connected = true
      client.subscribe(subscriptions(), { qos: 0 }, (error) => error && console.warn(`transit: ${error.message}`))
    })
    client.on('close', () => (this.connected = false))
    client.on('error', (error) => console.warn(`transit: ${error.message}`))
    client.on('message', (topic, payload) => {
      this.messages++
      const arrival = this.calls.read(topic, payload)
      if (arrival) this.publish(arrival)
    })
  }

  stop(): void {
    this.client?.end(true)
    this.client = undefined
    this.connected = false
  }

  /** Sends an arrival to everyone listening. */
  publish(arrival: Arrival): void {
    this.recent.unshift(arrival)
    this.recent.length = Math.min(this.recent.length, RECENT)
    for (const listener of this.listeners) listener(arrival)
  }

  /** Answers the feed's routes, wherever the site is mounted. False for anything else. */
  handle(req: IncomingMessage, res: ServerResponse): boolean {
    const path = (req.url ?? '').split('?')[0]
    const route = ['arrivals', 'transit'].find((name) => path.endsWith(`/api/${name}`))
    if (!route) return false
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end()
      return true
    }
    this.start()
    if (route === 'arrivals') this.stream(req, res)
    else this.status(res)
    return true
  }

  private stream(req: IncomingMessage, res: ServerResponse): void {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Access-Control-Allow-Origin': '*',
      // Nginx and others would otherwise hold events back to fill a buffer.
      'X-Accel-Buffering': 'no',
    })
    res.write(`retry: ${this.retry}\n\n`)
    const send = (arrival: Arrival) => res.write(`event: arrival\ndata: ${JSON.stringify(arrival)}\n\n`)
    const heartbeat = setInterval(() => res.write(': still here\n\n'), HEARTBEAT)
    // Ending it ourselves, before the host cuts it off, lets the browser come straight back.
    const enough = this.streamFor ? setTimeout(() => res.end(), this.streamFor) : undefined
    this.listeners.add(send)
    req.on('close', () => {
      clearInterval(heartbeat)
      clearTimeout(enough)
      this.listeners.delete(send)
    })
  }

  private status(res: ServerResponse): void {
    const body = JSON.stringify({
      live: this.live,
      connected: this.connected,
      messages: this.messages,
      listeners: this.listeners.size,
      recent: this.recent,
    })
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache', 'Access-Control-Allow-Origin': '*' })
    res.end(body)
  }
}
