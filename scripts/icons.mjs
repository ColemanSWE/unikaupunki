/**
 * Draws public/icon.svg at the sizes phones and browsers ask for, in the installed Chrome.
 *
 *   npm run icons                 after changing the SVG; the PNGs are committed
 *   npm run icons -- --preview    also saves every size side by side to blender/out/icons.png
 *
 * The home-screen icons fill their square: the phone rounds the corners itself.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const svg = readFileSync('public/icon.svg', 'utf8')
const square = svg.replace(/ rx="\d+"/, '')
const SIZES = [
  { file: 'public/icon-32.png', size: 32, svg },
  { file: 'public/apple-touch-icon.png', size: 180, svg: square },
  { file: 'public/icon-192.png', size: 192, svg: square },
  { file: 'public/icon-512.png', size: 512, svg: square },
]
const url = (text) => `data:image/svg+xml;base64,${Buffer.from(text).toString('base64')}`

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  for (const { file, size, svg } of SIZES) {
    await page.setViewportSize({ width: size, height: size })
    await page.setContent(`<body style="margin:0"><img src="${url(svg)}" width="${size}" height="${size}" style="display:block">`)
    writeFileSync(file, await page.screenshot({ omitBackground: true }))
    console.log(`${file}, ${size} px`)
  }
  if (process.argv.includes('--preview')) {
    const shown = [16, 32, 64, 180]
    await page.setViewportSize({ width: 560, height: 220 })
    const row = (bg) =>
      `<div style="background:${bg};display:flex;gap:16px;align-items:center;padding:10px">${shown.map((s) => `<img src="${url(svg)}" width="${s}">`).join('')}</div>`
    await page.setContent(`<body style="margin:0">${row('#e8e8e8')}${row('#1e1e1e')}`)
    mkdirSync('blender/out', { recursive: true })
    await page.screenshot({ path: 'blender/out/icons.png', fullPage: true })
    console.log('blender/out/icons.png')
  }
} finally {
  await browser.close()
}
