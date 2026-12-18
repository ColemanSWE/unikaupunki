import { svelte } from '@sveltejs/vite-plugin-svelte'
import type { Plugin, PreviewServer, ViteDevServer } from 'vite'
import { defineConfig } from 'vitest/config'
import { TransitFeed } from './server/feed.ts'

const DESCRIPTION = 'An interactive ambient album set in a Helsinki that never existed.'

/**
 * What a shared link shows: the poster, the title and a line. Previews want the picture's full address, so the site's
 * is taken from SITE_URL, or on Vercel from the production domain it gives the build. Without either it's relative.
 */
function linkPreview(): Plugin {
  const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL
  const site = (process.env.SITE_URL ?? (domain ? `https://${domain}` : '')).replace(/([^/])$/, '$1/')
  const meta = (key: 'property' | 'name', name: string, content: string) => ({ tag: 'meta', attrs: { [key]: name, content }, injectTo: 'head' as const })
  return {
    name: 'link-preview',
    transformIndexHtml: () => [
      meta('property', 'og:type', 'website'),
      meta('property', 'og:site_name', 'Unikaupunki'),
      meta('property', 'og:title', 'Unikaupunki'),
      meta('property', 'og:description', DESCRIPTION),
      ...(site ? [meta('property', 'og:url', site)] : []),
      meta('property', 'og:image', `${site}scenes/rooms/poster.jpg`),
      meta('property', 'og:image:width', '1600'),
      meta('property', 'og:image:height', '900'),
      meta('property', 'og:image:alt', 'A chrome disc over a mirrored, chequered square, with a yellow house, a red M, an orange metro flying round and a huge cup on the horizon'),
      meta('name', 'twitter:card', 'summary_large_image'),
    ],
  }
}

/** HSL's live arrivals at api/, from the dev server and `vite preview` alike. TRANSIT=off answers but never connects. */
function transit(): Plugin {
  const feed = new TransitFeed({ live: process.env.TRANSIT !== 'off' })
  const attach = ({ middlewares, httpServer }: ViteDevServer | PreviewServer) => {
    middlewares.use((req, res, next) => {
      if (!feed.handle(req, res)) next()
    })
    httpServer?.on('close', () => feed.stop())
  }
  return { name: 'transit', configureServer: attach, configurePreviewServer: attach }
}

export default defineConfig({
  // Relative asset paths, so the static build runs from any folder or host.
  base: './',
  plugins: [svelte(), transit(), linkPreview()],
  build: {
    // Three.js is most of the bundle and can't be split usefully for a single scene.
    chunkSizeWarningLimit: 900,
  },
  test: {
    include: ['src/**/*.test.ts', 'server/**/*.test.ts'],
  },
})
