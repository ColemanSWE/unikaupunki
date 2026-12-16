import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Relative asset paths, so the static build runs from any folder or host.
  base: './',
  plugins: [svelte()],
  build: {
    // Three.js is most of the bundle and can't be split usefully for a single scene.
    chunkSizeWarningLimit: 900,
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
})
