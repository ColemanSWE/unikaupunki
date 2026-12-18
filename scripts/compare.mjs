/**
 * Measures the browser's picture against the Cycles frames from blender/sornainen.py, hakaniemi.py and senaatintori.py.
 *
 *   npm run build && npm run compare
 *
 * Draws the built site in the installed Chrome at 1600x900: each place from where you arrive, with the disc low
 * and at the top, and its doorways filled with flat colour because Cycles can't draw them. Prints the mean
 * difference per channel (of 255) and the share of pixels more than 24 out. Writes a Cycles | browser |
 * difference x4 strip for each to blender/out/rooms/.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import { preview } from 'vite'

const OUT = 'blender/out/rooms'
const W = 1600
const H = 900
const BIG = 24

const server = await preview({ preview: { port: 4179, strictPort: true }, logLevel: 'error' })
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } })
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`[browser] ${m.text()}`))
  page.on('pageerror', (e) => console.log(`[browser] ${e.message}`))
  for (const place of ['sornainen', 'hakaniemi', 'senaatintori']) {
    for (const pct of [30, 100]) {
      const ref = `${OUT}/${place}_${pct}.png`
      if (!existsSync(ref)) throw new Error(`${ref} is missing: run npm run sornainen, npm run hakaniemi and npm run rooms first`)
      await page.goto(`http://localhost:4179/?still&flat&place=${place}&disc=${pct / 100}`)
      await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60_000 })
      await page.waitForTimeout(900) // the canvas fades in over the poster
      const shot = PNG.sync.read(await page.screenshot())
      report(`${place} ${pct}%`, PNG.sync.read(readFileSync(ref)), shot, `${OUT}/diff_${place}_${pct}.png`)
    }
  }
} finally {
  await browser.close()
  await server.close()
}

function report(name, a, b, path) {
  const strip = new PNG({ width: W * 3, height: H })
  let sum = 0
  let big = 0
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      let worst = 0
      for (let c = 0; c < 4; c++) {
        const d = c < 3 ? Math.abs(a.data[i + c] - b.data[i + c]) : 0
        sum += d
        worst = Math.max(worst, d)
        const at = (col) => (y * W * 3 + x + W * col) * 4 + c
        strip.data[at(0)] = a.data[i + c]
        strip.data[at(1)] = b.data[i + c]
        strip.data[at(2)] = c < 3 ? Math.min(d * 4, 255) : 255
      }
      if (worst > BIG) big++
    }
  }
  writeFileSync(path, PNG.sync.write(strip))
  console.log(`${name.padEnd(12)} mean ${(sum / (W * H * 3)).toFixed(2)}   over ${BIG}: ${((100 * big) / (W * H)).toFixed(2)}%`)
}
