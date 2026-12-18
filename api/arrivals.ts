/**
 * HSL's live arrivals on Vercel (README, "Live arrivals"). A function can't stay open for good, so each stream ends
 * itself a little before vercel.json's maxDuration and has the browser back a second later. While an instance is
 * warm, the streams it serves at once share its one connection to HSL.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { TransitFeed } from '../server/feed.ts'

const feed = new TransitFeed({ streamFor: 285_000, retry: 1000 })

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  if (!feed.handle(req, res)) res.writeHead(404).end()
}
