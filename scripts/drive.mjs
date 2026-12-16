/**
 * Plays the built site the way a visitor would, and fails if anything doesn't respond.
 *
 *   npm run build && npm run drive
 *
 * Desktop drag, keyboard, sound on/mute/reset and a phone-sized touch window, in the installed Chrome.
 * Screenshots go to blender/out/bench/drive_*.png.
 */
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const OUT = 'blender/out/bench'
const URL = 'http://localhost:4180/'
const server = await preview({ preview: { port: 4180, strictPort: true }, logLevel: 'error' })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=user-gesture-required', '--mute-audio'],
})
const problems = []

/** Records every AudioContext and taps what reaches the speakers, so the sound can be measured. */
const tapAudio = () => {
  const Real = window.AudioContext
  window.__contexts = []
  window.AudioContext = class extends Real {
    constructor(...args) {
      super(...args)
      window.__contexts.push(this)
    }
  }
  const connect = AudioNode.prototype.connect
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode) {
      window.__tap = this.context.createAnalyser()
      window.__tap.fftSize = 8192
      window.__tap.smoothingTimeConstant = 0
      connect.call(this, window.__tap)
    }
    return connect.call(this, to, ...rest)
  }
}

const listen = (page) =>
  page.evaluate(() => {
    const a = window.__tap
    const wave = new Float32Array(a.fftSize)
    const bins = new Float32Array(a.frequencyBinCount)
    a.getFloatTimeDomainData(wave)
    a.getFloatFrequencyData(bins)
    const hz = a.context.sampleRate / a.fftSize
    let high = 0
    bins.forEach((db, i) => i * hz > 1500 && (high += 10 ** (db / 10)))
    return { peak: Math.max(...wave.map(Math.abs)), highDb: 10 * Math.log10(high + 1e-20) }
  })

async function open(options) {
  const page = await (await browser.newContext(options)).newPage()
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()))
  page.on('pageerror', (e) => problems.push(e.message))
  await page.addInitScript(tapAudio)
  await page.goto(URL)
  await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60_000 })
  await page.waitForTimeout(800)
  return page
}

const height = (page) => page.getByLabel('Disc height').inputValue().then(Number)

try {
  const page = await open({ viewport: { width: 1600, height: 900 } })
  const start = await height(page)
  assert.equal(await page.evaluate(() => window.__contexts.length), 0, 'no audio before a gesture')
  await page.screenshot({ path: `${OUT}/drive_start.png` })

  await page.getByRole('button', { name: 'Enable sound' }).click()
  await page.waitForTimeout(1800)
  const closed = await listen(page)
  assert.ok(closed.peak > 0.02, 'sound plays')

  // From 0.3 of the travel: the middle of the disc on a 1600x900 window.
  await page.mouse.move(800, 522)
  await page.mouse.down()
  await page.mouse.move(800, 330, { steps: 12 })
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${OUT}/drive_raised.png` })
  const open1 = await listen(page)
  await page.mouse.up()
  assert.ok((await height(page)) > start + 0.4, 'a drag lifts the disc')
  assert.ok(open1.highDb > closed.highDb + 10, `lifting it opens the filter (${closed.highDb.toFixed(0)} to ${open1.highDb.toFixed(0)} dB above 1.5 kHz)`)
  assert.ok(open1.peak < 1, 'no clipping')

  await page.getByRole('button', { name: 'Reset' }).click()
  assert.equal(await height(page), start, 'Reset restores the authored height')

  await page.getByRole('button', { name: 'Mute' }).click()
  await page.waitForTimeout(800)
  assert.ok((await listen(page)).peak < 0.001, 'Mute is silent')
  await page.getByRole('button', { name: 'Unmute' }).click()
  await page.waitForTimeout(1200)
  assert.ok((await listen(page)).peak > 0.02, 'Unmute brings it back')
  assert.equal(await page.evaluate(() => window.__contexts.length), 1, 'one audio context, never doubled')

  await page.getByRole('button', { name: 'Reset' }).focus()
  await page.keyboard.press('Tab')
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowUp')
  await page.waitForTimeout(400)
  assert.ok((await height(page)) > start + 0.15, 'arrow keys move the disc')
  await page.screenshot({ path: `${OUT}/drive_keyboard.png` })

  const fps = await page.evaluate(
    () =>
      new Promise((done) => {
        let n = 0
        const from = performance.now()
        const tick = () => (++n, performance.now() - from < 2000 ? requestAnimationFrame(tick) : done(n / 2))
        requestAnimationFrame(tick)
      }),
  )

  const phone = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })
  await phone.screenshot({ path: `${OUT}/drive_phone.png` })

  assert.deepEqual(problems, [], 'nothing in the console')
  console.log(`ok   high band ${closed.highDb.toFixed(0)} to ${open1.highDb.toFixed(0)} dB, peak ${open1.peak.toFixed(2)}, ${fps} fps at 1600x900`)
} finally {
  await browser.close()
  await server.close()
}
