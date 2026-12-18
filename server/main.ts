/**
 * The whole site on its own: the build in dist/ and HSL's live arrivals beside it.
 *
 *   npm run build && npm run serve      PORT=8080 to move it, TRANSIT=off to leave HSL alone
 */
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { TransitFeed } from './feed.ts'

const ROOT = resolve(import.meta.dirname, '../dist')
const PORT = Number(process.env.PORT ?? 8787)
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.glb': 'model/gltf-binary',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
}

const feed = new TransitFeed({ live: process.env.TRANSIT !== 'off' })

/** A file in dist/ for a URL, or nothing. Never anything outside it. */
async function find(url = '/'): Promise<string | undefined> {
  let path: string
  try {
    path = decodeURIComponent(new URL(url, 'http://localhost').pathname)
  } catch {
    return
  }
  let file = resolve(join(ROOT, path))
  if (file !== ROOT && !file.startsWith(ROOT + sep)) return
  const found = await stat(file).catch(() => undefined)
  if (found?.isDirectory()) file = join(file, 'index.html')
  else if (!found?.isFile()) return
  return (await stat(file).catch(() => undefined))?.isFile() ? file : undefined
}

const server = createServer(async (req, res) => {
  if (feed.handle(req, res)) return
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }
  const file = await find(req.url)
  if (!file) {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not here.\n')
    return
  }
  // Vite names what it builds by its contents, so those can be kept for good. The rest is checked each time.
  const hashed = file.startsWith(join(ROOT, 'assets') + sep)
  res.writeHead(200, {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  if (req.method === 'HEAD') res.end()
  else createReadStream(file).pipe(res)
})

server.listen(PORT, () => console.log(`Unikaupunki on http://localhost:${PORT}/`))

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    feed.stop()
    server.close()
    server.closeAllConnections()
  })
}
