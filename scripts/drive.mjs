/**
 * Plays the built site the way a visitor would, and fails if anything doesn't respond.
 *
 *   npm run build && npm run drive
 *
 * In the installed Chrome: sound, the disc by mouse and by keyboard, the whole walk down the stairs, through the
 * hall and back up by the arch, the picture just before and just after every threshold, and a phone-sized touch
 * window. Screenshots go to blender/out/rooms/drive_*.png. --poster saves the arrival view as the site's poster.
 */
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import { preview } from 'vite'

const OUT = 'blender/out/rooms'
const URL = 'http://localhost:4180/'
const server = await preview({ preview: { port: 4180, strictPort: true }, logLevel: 'error' })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--autoplay-policy=user-gesture-required', '--mute-audio'],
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

async function open(options, query = '?drive') {
  const page = await (await browser.newContext(options)).newPage()
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()))
  page.on('pageerror', (e) => problems.push(e.message))
  await page.addInitScript(tapAudio)
  await page.goto(URL + query)
  await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60_000 })
  await page.waitForTimeout(800)
  return page
}

const height = (page) => page.getByLabel('Disc height').inputValue().then(Number)
const where = (page) => page.evaluate(() => ({ place: player.place, x: player.feet.x, y: player.feet.y, z: player.feet.z, yaw: player.yaw }))
const photo = async (page) => PNG.sync.read(await page.screenshot())

/** Frames a second, with the browser's own limit off. */
const speed = (page) =>
  page.evaluate(
    () =>
      new Promise((done) => {
        let n = 0
        const from = performance.now()
        const tick = () => (++n, performance.now() - from < 1500 ? requestAnimationFrame(tick) : done(Math.round(n / 1.5)))
        requestAnimationFrame(tick)
      }),
  )

/** Holds a key until the walker is somewhere. */
async function walk(page, key, until, arg) {
  await page.keyboard.down(key)
  try {
    await page.waitForFunction(until, arg, { timeout: 15_000 })
  } finally {
    await page.keyboard.up(key)
  }
  await page.waitForTimeout(350) // come to a stop
}

try {
  if (process.argv.includes('--poster')) {
    const page = await open({ viewport: { width: 1600, height: 900 } }, '?still')
    await page.screenshot({ path: 'public/scenes/rooms/poster.jpg', type: 'jpeg', quality: 82 })
    await page.context().close()
  }

  const page = await open({ viewport: { width: 1600, height: 900 } })
  const start = await height(page)
  assert.equal(await page.evaluate(() => window.__contexts.length), 0, 'no audio before a gesture')

  // The disc and the sound.
  await page.getByRole('button', { name: 'Enable sound' }).click()
  await page.waitForTimeout(1800)
  const closed = await listen(page)
  assert.ok(closed.peak > 0.02, 'sound plays')
  await page.mouse.move(800, 432)
  await page.mouse.down()
  await page.mouse.move(800, 340, { steps: 12 })
  await page.waitForTimeout(700)
  const opened = await listen(page)
  await page.mouse.up()
  assert.ok((await height(page)) > start + 0.4, 'a drag lifts the disc')
  assert.equal((await where(page)).yaw, 0, "and doesn't turn you")
  assert.ok(opened.highDb > closed.highDb + 10, 'lifting it opens the filter')
  assert.ok(opened.peak < 1, 'no clipping')

  // Looking round.
  await page.mouse.move(300, 700)
  await page.mouse.down()
  await page.mouse.move(400, 700, { steps: 5 })
  await page.mouse.up()
  await page.waitForTimeout(100)
  assert.ok((await where(page)).yaw > 0.3, 'a drag on the view looks round')
  await page.getByRole('button', { name: 'Reset' }).click()
  assert.equal(await height(page), start, 'Reset restores the disc')
  assert.deepEqual(await where(page), { place: 0, x: 0, y: (await where(page)).y, z: 11, yaw: 0 }, 'and takes you back to the start')
  const shoreFps = await speed(page)

  // Changing direction with both keys down for a moment, as people do.
  await page.keyboard.down('a')
  await page.waitForTimeout(150)
  await page.keyboard.down('d')
  await page.waitForTimeout(500)
  assert.ok(await page.evaluate(() => player.velocity.x > 4), 'the newest key wins')
  await page.keyboard.up('a')
  await page.keyboard.up('d')
  await page.getByRole('button', { name: 'Reset' }).click()

  // Down the stairs, out into the hall, across it, and back by the arch.
  const quay = (await where(page)).y
  await walk(page, 'd', () => player.feet.x > 5.5)
  await walk(page, 'w', () => player.feet.y < -1)
  await page.screenshot({ path: `${OUT}/drive_stairs.png` })
  await walk(page, 'w', () => player.place === 1 && player.feet.z < 5)
  assert.ok(Math.abs((await where(page)).y) < 0.01, 'the stairs come out on the hall floor')
  assert.match(await page.locator('[aria-live]').textContent(), /hall/, 'the new place is announced')
  await page.screenshot({ path: `${OUT}/drive_hall.png` })
  const hallFps = await speed(page)
  await walk(page, 'd', () => player.feet.x > 6.3)
  await walk(page, 'w', () => player.place === 0)
  const back = await where(page)
  assert.ok(Math.abs(back.y - quay) < 0.01, 'the level arch comes out at the top of the stairs')
  await page.screenshot({ path: `${OUT}/drive_back.png` })
  assert.equal(await page.evaluate(() => window.__contexts.length), 1, 'one audio context, never doubled')

  // Mute, and the keyboard.
  await page.getByRole('button', { name: 'Mute' }).click()
  await page.waitForTimeout(800)
  assert.ok((await listen(page)).peak < 0.001, 'Mute is silent')
  await page.getByRole('button', { name: 'Reset' }).click()
  await page.getByRole('button', { name: 'Reset' }).focus()
  await page.keyboard.press('Tab')
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowUp')
  await page.waitForTimeout(400)
  assert.ok((await height(page)) > start + 0.15, 'arrow keys move the disc when it has focus')
  assert.equal((await where(page)).z, 11, 'and not you')
  await page.screenshot({ path: `${OUT}/drive_keyboard.png` })

  await page.context().close()

  // The step through: from just in front of each threshold to just past it, the picture shouldn't change.
  const steady = await open({ viewport: { width: 1600, height: 900 } }, '?still&drive')
  const doors = [
    ['stairs, going down', 0, 5.75, -2.6, -3.4, 0],
    ['stairs, going up', 1, -6.5, 0, 7, Math.PI],
    ['arch, from the hall', 1, 6.5, 0, -7.5, 0],
    ['arch, from the quay', 0, -9, 0.8, -1, Math.PI / 2],
  ]
  let worst = 0
  for (const [name, place, x, y, z, yaw] of doors) {
    // Looking 30 degrees off straight, from off the middle, so a mistake in the turn would show.
    const look = async (side) => {
      await steady.evaluate(
        ([place, x, y, z, yaw, side]) => {
          const [back, aside] = [0.005, 0.4]
          const feet = player.feet.clone().set(x + Math.sin(yaw) * back + Math.cos(yaw) * aside, y, z + Math.cos(yaw) * back - Math.sin(yaw) * aside)
          player.putAt({ place, feet, yaw })
          // One short stride from a standstill is about 8 mm.
          if (side > 0 && player.walk(1 / 60, { forward: 1, right: 0, hurry: false }).length !== 1) throw new Error("didn't go through")
          player.yaw += 0.5
        },
        [place, x, y, z, yaw, side],
      )
      await steady.waitForTimeout(200)
      return photo(steady)
    }
    const [before, after] = [await look(-1), await look(1)]
    let off = 0
    for (let i = 0; i < before.data.length; i += 4) {
      const d = Math.max(...[0, 1, 2].map((c) => Math.abs(before.data[i + c] - after.data[i + c])))
      if (d > 40) off++
    }
    const share = (100 * off) / (before.data.length / 4)
    worst = Math.max(worst, share)
    console.log(`     ${name}: ${share.toFixed(1)}% of the picture changes`)
  }
  assert.ok(worst < 6, 'stepping through a doorway shows no cut')

  await steady.context().close()

  // A phone: the left thumb walks, the right one looks.
  const phone = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })
  const touch = await phone.context().newCDPSession(phone)
  const send = (type, ...points) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id })) })
  await send('touchStart', [90, 600, 0])
  await send('touchMove', [90, 550, 0])
  await send('touchStart', [90, 550, 0], [300, 500, 1])
  await send('touchMove', [90, 550, 0], [250, 500, 1])
  await phone.waitForTimeout(900)
  await phone.screenshot({ path: `${OUT}/drive_phone.png` })
  await send('touchEnd')
  const there = await where(phone)
  assert.ok(there.z < 9.5, 'the stick walks')
  assert.ok(there.yaw < -0.1, 'the other thumb looks round at the same time')
  const phoneFps = await speed(phone)

  assert.deepEqual([...new Set(problems)], [], 'nothing in the console')
  console.log(`ok   high band ${closed.highDb.toFixed(0)} to ${opened.highDb.toFixed(0)} dB, peak ${opened.peak.toFixed(2)}`)
  console.log(`     unlimited fps on this machine: quay ${shoreFps}, hall ${hallFps}, phone-sized ${phoneFps}`)
} finally {
  await browser.close()
  await server.close()
}
