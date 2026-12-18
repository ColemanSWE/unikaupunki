/**
 * Plays the built site the way a visitor would, and fails if anything doesn't respond.
 *
 *   npm run build && npm run drive
 *
 * In the installed Chrome: loading, and a file that doesn't arrive; sound and its volume; looking round with
 * the mouse captured; grabbing the disc at its prompt, and moving it by looking, by the arrow keys and by its slider; the glass
 * panes by the train, the ticket, the number keys and the prompt; the streets to their ends; the walk across the square and down the stairs to Hakaniemi, its awning, the
 * hall's drawer to its roof, laps of the Long Bridge, the book to the stall, the tram to
 * Senaatintori, laps of its steps, the jetty to its market and the Old Market Hall, and back up; through the house's passage to the
 * gatehouse at the north end and back; the picture
 * just before and just after every threshold; people wandering everywhere at random, who mustn't fall or get stuck;
 * HSL's arrivals, one tram sent by hand; and a phone-sized touch window. Screenshots go to blender/out/rooms/drive_*.png. --poster saves the arrival view as the site's poster.
 */
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import { preview } from 'vite'

const OUT = 'blender/out/rooms'
const URL = 'http://localhost:4180/'
// HSL's real vehicles would come and go at random and upset what's measured. The routes still answer; arrivals are
// sent by hand below.
process.env.TRANSIT = 'off'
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

/** The loudest high end over a while, in dB. */
async function crackle(page, ms) {
  let most = -200
  for (const until = Date.now() + ms; Date.now() < until; await page.waitForTimeout(15)) most = Math.max(most, (await listen(page)).highDb)
  return most
}

async function open(options, query = '?drive') {
  const page = await (await browser.newContext(options)).newPage()
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()))
  page.on('pageerror', (e) => problems.push(e.message))
  await page.addInitScript(tapAudio)
  await page.goto(URL + query)
  await ready(page)
  return page
}

async function ready(page) {
  await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60_000 })
  await page.waitForTimeout(800)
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

/**
 * Walks to somewhere by holding W and turning towards it. x and y as in Blender. Going through a doorway also ends it,
 * even one that leads elsewhere in the same place.
 */
async function go(page, x, y) {
  const { place } = await where(page)
  await page.evaluate(() => (window.lastFeet = player.feet.clone()))
  await page.keyboard.down('w')
  try {
    await page.waitForFunction(
      ([x, z, place]) => {
        const [dx, dz] = [x - player.feet.x, z - player.feet.z]
        const jumped = player.feet.distanceTo(window.lastFeet) > 1.5
        window.lastFeet.copy(player.feet)
        if (jumped || player.place !== place || Math.hypot(dx, dz) < 0.5) return true
        player.yaw = Math.atan2(-dx, -dz)
      },
      [x, -y, place],
      { timeout: 20_000 },
    )
  } catch {
    throw new Error(`couldn't walk to ${x}, ${y}: stopped at ${JSON.stringify(await where(page))}`)
  } finally {
    await page.keyboard.up('w')
  }
  await page.waitForTimeout(350) // come to a stop
}

/** Gives the page the mouse, the way a visitor does. */
const mouse = { x: 0, y: 0 }
async function capture(page) {
  Object.assign(mouse, { x: 800, y: 600 })
  await page.mouse.click(mouse.x, mouse.y)
  await page.waitForFunction(() => document.pointerLockElement)
}

/** Esc only reaches the page from a real keyboard, so this asks for the same thing. */
const free = async (page) => {
  await page.evaluate(() => document.exitPointerLock())
  await page.waitForFunction(() => !document.pointerLockElement)
}

/** Turns to face a point by moving the captured mouse. x, y and z as in Blender. */
async function face(page, x, y, z) {
  const MOUSE_TURN = 0.0022 // the same as in src/scene/controls.ts
  const [right, down] = await page.evaluate(
    ([x, y, z]) => {
      const [dx, dy, dz] = [x - player.eye.x, z - player.eye.y, -y - player.eye.z]
      const yaw = Math.atan2(-dx, -dz) - player.yaw
      return [-Math.atan2(Math.sin(yaw), Math.cos(yaw)), player.pitch - Math.atan2(dy, Math.hypot(dx, dz))]
    },
    [x, y, z],
  )
  await move(page, right / MOUSE_TURN, down / MOUSE_TURN)
}

/** Moves the captured mouse. It may leave the window, as a real one on a big desk would. */
async function move(page, right, down) {
  mouse.x += right
  mouse.y += down
  // In steps a hand could make: one great leap would be taken for the browser's mistake.
  await page.mouse.move(mouse.x, mouse.y, { steps: Math.max(5, Math.ceil(Math.hypot(right, down) / 100)) })
  await page.waitForTimeout(150)
}

try {
  if (process.argv.includes('--poster')) {
    const page = await open({ viewport: { width: 1600, height: 900 } }, '?still')
    await page.screenshot({ path: 'public/scenes/rooms/poster.jpg', type: 'jpeg', quality: 82 })
    await page.context().close()
  }

  // Loading, slowed down enough to see, and then a file that doesn't arrive.
  const slow = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage()
  let held = 400
  await slow.route('**/*.glb', async (route) => {
    await new Promise((done) => setTimeout(done, (held += 500)))
    await route.continue()
  })
  await slow.goto(URL)
  const bar = slow.getByRole('progressbar', { name: 'Loading the city' })
  await bar.waitFor()
  await slow.screenshot({ path: `${OUT}/drive_loading.png` })
  const seen = []
  while (await bar.isVisible()) {
    const now = await bar.getAttribute('aria-valuenow', { timeout: 200 }).catch(() => null)
    if (now !== null && Number(now) !== seen.at(-1)) seen.push(Number(now))
    await slow.waitForTimeout(10)
  }
  assert.ok(seen.length >= 3, `the bar moves (${seen})`)
  assert.deepEqual(seen, [...seen].sort((a, b) => a - b), 'and only forwards')
  await slow.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60_000 })
  await slow.unroute('**/*.glb')
  await slow.route('**/hakaniemi.glb', (route) => route.abort())
  await slow.reload()
  await slow.getByRole('button', { name: 'Try again' }).waitFor()
  assert.equal(await bar.count(), 0, 'the bar goes when loading fails')
  await slow.unroute('**/hakaniemi.glb')
  await slow.getByRole('button', { name: 'Try again' }).click()
  await ready(slow)
  await slow.context().close()

  const page = await open({ viewport: { width: 1600, height: 900 } })
  const start = await height(page)
  const arrival = await where(page)
  assert.equal(await page.evaluate(() => window.__contexts.length), 0, 'no audio before a gesture')

  // The disc and the sound.
  await page.getByRole('button', { name: 'Enable sound' }).click()
  await page.waitForTimeout(1800)
  const closed = await listen(page)
  assert.ok(closed.peak > 0.02, 'sound plays')

  // HSL's arrivals: the stream is open once there's sound, and a tram at Sörnäinen is heard there. The square is quiet
  // in the high end between the train's last carriage and its next lap.
  const transit = await (await fetch(URL + 'api/transit')).json()
  assert.ok(!transit.live && transit.listeners === 1, `the page listens for arrivals (${JSON.stringify(transit)})`)
  await page.waitForFunction(() => window.beat() % 32 > 14 && window.beat() % 32 < 26, undefined, { timeout: 40_000 })
  const hush = await crackle(page, 1000)
  await page.evaluate(() => window.arrive({ place: 'sornainen', mode: 'tram', route: '7', at: Date.now() }))
  const gong = await crackle(page, 1800)
  assert.ok(gong > hush + 6, `a tram arriving rings its gong (${hush.toFixed(0)} to ${gong.toFixed(0)} dB)`)

  // Looking round.
  const prompt = (text) => page.locator('p', { has: page.locator('kbd') }).filter({ hasText: text })
  await page.getByText('Click to look round').waitFor()
  await capture(page)
  await page.evaluate(() => document.querySelector('canvas').dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', movementX: 900, bubbles: true })))
  await page.waitForTimeout(100)
  assert.deepEqual(await where(page), arrival, "neither taking the mouse nor a leap it never made turns you")
  await move(page, 200, 0)
  assert.ok((await where(page)).yaw < arrival.yaw - 0.3, 'moving the mouse looks round, with no button down')
  await page.keyboard.press('e')
  assert.equal(await height(page), start, 'E does nothing when nothing is in reach')

  // The disc: walk up, face it, take it with E, and it follows your gaze until E again.
  await go(page, -14.2, 16.5)
  await face(page, -11.4, 15.3, 1.9)
  await prompt('Grab the disc').waitFor()
  await page.screenshot({ path: `${OUT}/drive_prompt.png` })
  await page.keyboard.press('e')
  await prompt('Let go').waitFor()
  assert.ok(Math.abs((await height(page)) - start) < 0.01, "taking hold of the disc doesn't move it")
  await move(page, 0, -150)
  await page.waitForTimeout(700)
  const opened = await listen(page)
  const raised = await height(page)
  await page.screenshot({ path: `${OUT}/drive_held.png` })
  assert.ok(raised > start + 0.25, `looking up lifts it (${start} to ${raised})`)
  assert.ok(opened.highDb > closed.highDb + 5, 'lifting it opens the filter')
  assert.ok(opened.peak < 1, 'no clipping')
  await page.keyboard.press('ArrowDown')
  assert.ok((await height(page)) < raised - 0.03, 'the arrow keys move it too')
  await page.mouse.down()
  await page.mouse.up()
  await prompt('Let go').waitFor({ state: 'detached' })
  const left = await height(page)
  await move(page, 0, 60)
  assert.equal(await height(page), left, 'a click lets go, and it stays where you left it')
  await face(page, -11.4, 15.3, 1.1 + 2.6 * left)
  await page.mouse.down()
  await page.mouse.up()
  await prompt('Let go').waitFor()
  await go(page, -22, 20)
  await prompt('Let go').waitFor({ state: 'detached' })
  await free(page)
  await page.getByRole('button', { name: 'Reset' }).click()
  assert.equal(await height(page), start, 'Reset restores the disc')
  assert.deepEqual(await where(page), arrival, 'and takes you back to the start')
  const squareFps = await speed(page)

  // The panes. Shut at first; the train opens one; then they're the visitor's.
  const panes = () => page.locator('.pane').evaluateAll((all) => all.map((b) => b.getAttribute('aria-pressed') === 'true'))
  const quiet = [false, false, false, false]
  await page.getByRole('button', { name: 'Pull down the ticket' }).click()
  assert.deepEqual(await panes(), quiet, 'Reset shuts every pane')
  await page.waitForFunction(() => document.querySelector('[aria-label="Pane 2, A"]').ariaPressed === 'true', undefined, { timeout: 40_000 })
  assert.deepEqual(await panes(), [false, true, false, false], 'a train lifts the second pane by itself')
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${OUT}/drive_panes.png` })
  await page.keyboard.press('3')
  await page.getByRole('button', { name: 'Pane 2, A' }).click()
  assert.deepEqual(await panes(), [false, false, true, false], 'keys and the ticket open and shut them')
  await go(page, -5.7, 3.2)
  await capture(page)
  await face(page, -3.5, 5.55, 0)
  await prompt('Open the glass').waitFor()
  await page.screenshot({ path: `${OUT}/drive_prompt_glass.png` })
  const before = await listen(page)
  await page.keyboard.press('e')
  await page.waitForTimeout(60)
  const tapped = await listen(page)
  assert.deepEqual(await panes(), [false, false, true, true], 'and so does E, facing the glass')
  assert.ok(tapped.highDb > before.highDb + 3, `opening one sounds (${before.highDb.toFixed(0)} to ${tapped.highDb.toFixed(0)} dB)`)
  await prompt('Close the glass').waitFor()
  await page.keyboard.press('m')
  await page.getByRole('button', { name: 'Unmute' }).waitFor()
  await page.keyboard.press('m')
  await page.getByRole('button', { name: 'Mute', exact: true }).waitFor()
  await free(page)
  await page.getByRole('button', { name: 'Show hints' }).click()
  await page.getByText('W A S D to walk').waitFor()
  await page.getByRole('button', { name: 'Fold the ticket' }).click()
  assert.equal(await page.locator('.pane').count(), 0, 'the ticket folds away')
  await page.getByRole('button', { name: 'Reset' }).click()

  // Changing direction with both keys down for a moment, as people do.
  await page.keyboard.down('a')
  await page.waitForTimeout(150)
  await page.keyboard.down('d')
  await page.waitForTimeout(500)
  assert.ok(await page.evaluate(() => player.velocity.x * Math.cos(player.yaw) - player.velocity.z * Math.sin(player.yaw) > 4), 'the newest key wins')
  await page.keyboard.up('a')
  await page.keyboard.up('d')
  await page.getByRole('button', { name: 'Reset' }).click()

  // The volume.
  const volume = page.getByLabel('Volume')
  /** The loudest of a few bars, since the music comes and goes. */
  const loudest = async () => {
    let peak = 0
    for (let i = 0; i < 30; i++) {
      peak = Math.max(peak, (await listen(page)).peak)
      await page.waitForTimeout(130)
    }
    return peak
  }
  const loud = await loudest()
  await volume.focus()
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft')
  assert.equal(await volume.inputValue(), '0.5')
  await page.waitForTimeout(600)
  const quieter = (await loudest()) / loud
  assert.ok(quieter > 0.1 && quieter < 0.5, `halfway is a lot quieter (${quieter.toFixed(2)} of full)`)
  assert.deepEqual(await where(page), arrival, "the arrow keys don't walk while the volume has focus")
  await page.getByRole('button', { name: 'Reset' }).click()
  assert.equal(await volume.inputValue(), '0.5', "Reset leaves the visitor's volume alone")

  // Down Vaasankatu to its end, between the swaying fronts, and back.
  await go(page, -17, 42)
  await page.screenshot({ path: `${OUT}/drive_vaasankatu.png` })
  await go(page, -78, 56)
  await page.getByRole('button', { name: 'Reset' }).click()

  // Along Helsinginkatu both ways: to its far end, and through the Curve and under the bowed house on Hämeentie.
  for (const [x, y] of [[-24, 4], [-26, -22], [-110, -26]]) await go(page, x, y)
  await page.screenshot({ path: `${OUT}/drive_helsinginkatu.png` })
  await page.getByRole('button', { name: 'Reset' }).click()
  for (const [x, y] of [[-24, 4], [-26, -22], [10, -24], [34, -30], [47, -54], [43.5, -84]]) await go(page, x, y)
  await page.screenshot({ path: `${OUT}/drive_hameentie.png` })
  for (const [x, y] of [[37, -124], [34.5, -142]]) await go(page, x, y)
  await page.getByRole('button', { name: 'Reset' }).click()

  // Past the disc and over the glass, round to the station, down the stairs, round Hakaniemi, and through the passage.
  await go(page, -6, 3)
  await page.screenshot({ path: `${OUT}/drive_glass.png` })
  await go(page, -12, -3)
  await go(page, -12, -8.4)
  await page.screenshot({ path: `${OUT}/drive_station.png` })
  await go(page, 0, -8.4)
  assert.ok((await where(page)).y < -2, 'the stairs go down')
  await page.screenshot({ path: `${OUT}/drive_stairs.png` })
  await go(page, 6, -8.4)
  const landing = await where(page)
  assert.equal(landing.place, 1, 'the stairs lead to Hakaniemi')
  assert.ok(Math.abs(landing.y - 1.65) < 0.02, `and come out on its landing (${landing.y})`)
  assert.match(await page.locator('[aria-live]').textContent(), /Hakaniemi/, 'the new place is announced')
  await page.screenshot({ path: `${OUT}/drive_hakaniemi.png` })
  const marketFps = await speed(page)
  for (const [x, y] of [[1.6, 3], [1.6, 10], [1.4, 26.8]]) await go(page, x, y)
  assert.ok(Math.abs((await where(page)).y - 0.12) < 0.02, 'the steps go down to the walk')
  await capture(page)
  await face(page, 2.75, 29.2, 1.62)
  await prompt('Pull the awning open').waitFor()
  const swung = () => page.evaluate(() => Math.max(...view.places[1].movers.map((m) => m.group.rotation.y)))
  const folded = await swung()
  // The awning snaps by itself once a lap; wait until that has just gone, so it can't be taken for the cord's.
  await page.waitForFunction(() => window.beat() % 32 > 2 && window.beat() % 32 < 20, undefined, { timeout: 40_000 })
  const still = await crackle(page, 1500)
  await page.keyboard.press('e')
  const snapped = await crackle(page, 1500)
  assert.ok(snapped > still + 6, `the awning snaps as it opens (${still.toFixed(0)} to ${snapped.toFixed(0)} dB)`)
  assert.ok((await swung()) > folded + 1, 'and swings wide')
  await prompt('Let the awning go').waitFor()
  await page.screenshot({ path: `${OUT}/drive_awning.png` })
  const bars = await crackle(page, 4500)
  assert.ok(bars > still + 6, `and goes on snapping every bar (${bars.toFixed(0)} dB)`)
  await page.getByRole('button', { name: 'Hold the awning open' }).press('Enter')
  await prompt('Pull the awning open').waitFor()
  await free(page)
  await go(page, 1.4, 25)
  await go(page, 5, 24.5)
  assert.ok(Math.abs((await where(page)).y) < 0.02, 'you can wade in under the awning')

  // The hall's bottom drawer opens on its own roof, and the roof's pavilion leads back down.
  const near = (at, x, y, h) => Math.hypot(at.x - x, -at.z - y) < 1.2 && Math.abs(at.y - h) < 0.05
  for (const [x, y] of [[1.4, 24.5], [1.4, 14.5], [-12, 14.5]]) await go(page, x, y)
  await go(page, -12, 20)
  let at = await where(page)
  assert.ok(at.place === 1 && near(at, -12, 24.6, 9.12), `the hall's bottom drawer opens on its roof (${JSON.stringify(at)})`)
  await page.screenshot({ path: `${OUT}/drive_roof.png` })
  await go(page, -12, 30)
  await go(page, -12, 20)
  assert.ok(near(await where(page), -12, 15.8, 0.12), 'and its pavilion leads back down to the drawer')

  // Out along the Long Bridge the same stretch comes round again, either way, and the turning off its side leads back.
  for (const [x, y] of [[-3, 14.5], [-1.5, 30], [1.5, 50], [4.6, 55], [4.6, 65.3], [1.2, 65.3]]) await go(page, x, y)
  for (const lap of [1, 2]) {
    await go(page, 0, 95)
    assert.ok(near(await where(page), 0, 62.6, 0.12), `the far shelter brings you out of the near one (lap ${lap})`)
  }
  await page.screenshot({ path: `${OUT}/drive_bridge.png` })
  await go(page, 0, 50)
  assert.ok(near(await where(page), 0, 87.4, 0.12), 'and the near one out of the far one')
  for (const [x, y] of [[0.5, 65.3], [4.6, 65.3], [4.6, 55], [1.5, 50]]) await go(page, x, y)

  // The shop printed at the back of the book opens out of a stall under the awning, and back.
  for (const [x, y] of [[0, 54], [-12, 54]]) await go(page, x, y)
  await go(page, -16, 54)
  assert.ok(near(await where(page), 9.6, 28.6, 0.12), "the book's printed shop comes out of the stall")
  await page.screenshot({ path: `${OUT}/drive_stall.png` })
  await go(page, 14, 28.6)
  assert.ok(near(await where(page), -13.2, 54, 0.12), 'and the stall leads back into the book')

  // The tram shelter at the end of the walk goes to Senaatintori. There the steps go down through the sea, and the door
  // at the bottom opens out of the cathedral at the top, facing down them again.
  await go(page, 0, 54)
  await go(page, 0, 58)
  at = await where(page)
  assert.ok(at.place === 2 && near(at, 18.5, 23.4, 7.48), `the tram shelter leads to the terrace at Senaatintori (${JSON.stringify(at)})`)
  assert.match(await page.locator('[aria-live]').textContent(), /Senaatintori/, 'which is announced')
  await page.screenshot({ path: `${OUT}/drive_senaatintori.png` })
  const cathedralFps = await speed(page)
  for (const [x, y] of [[15, 20.6], [0, 20.6]]) await go(page, x, y)
  for (const lap of [1, 2]) {
    await go(page, 0, -30)
    assert.ok(near(await where(page), 0, 26, 7.48), `the bottom door opens out of the cathedral (lap ${lap})`)
  }
  await page.screenshot({ path: `${OUT}/drive_steps.png` })
  await go(page, 0, 30)
  assert.ok(near(await where(page), 0, -25, -10.2), "and the cathedral's door leads to the bottom")
  // Down the steps to the jetty and out to the market, and into the Old Market Hall, which is far longer inside.
  for (const [x, y] of [[0, 20.6], [15, 20.6], [12, 19.5], [12, 2], [12, -38], [9, -60], [9, -79]]) await go(page, x, y)
  assert.ok(Math.abs((await where(page)).y - 0.12) < 0.05, 'the jetty and the market are just above the sea')
  await page.screenshot({ path: `${OUT}/drive_market.png` })
  await go(page, 9, -86)
  at = await where(page)
  assert.ok(at.place === 2 && near(at, -150, -200.4, -40), `the Old Market Hall's door opens into its long inside (${JSON.stringify(at)})`)
  await go(page, -150, -258)
  await page.screenshot({ path: `${OUT}/drive_oldhall.png` })
  await go(page, -150, -190)
  assert.ok(near(await where(page), 9, -81.1, 0.12), 'and back out onto the square')
  for (const [x, y] of [[9, -60], [12, -38], [12, 2], [12, 19.5], [15, 20.6]]) await go(page, x, y)
  await go(page, 20.4, 24.8)
  assert.ok(near(await where(page), 0, 54.8, 0.12), 'and the tram goes back to Hakaniemi')

  for (const [x, y] of [[0, 54], [1.4, 24.5], [1.6, 10], [1.6, 3], [0, 2.5], [0, -1]]) await go(page, x, y)
  assert.equal((await where(page)).place, 0, 'the same frame leads back to Sörnäinen')
  await go(page, -12, -8.4)
  assert.ok((await where(page)).y > -0.1, 'and up the stairs')

  // The yellow house's passage comes out of a gatehouse at the north end of the same square, and goes back.
  const [ax, ay, nx, ny] = await page.evaluate(() => {
    const { matrix: { elements: e }, normal } = player.portals.find((q) => q.pair === 'arch' && Math.hypot(q.matrix.elements[12] + 2.5, q.matrix.elements[14] + 47) > 5)
    return [e[12], -e[14], normal.x, -normal.z]
  })
  for (const [x, y] of [[-12, -3], [-6, 3], [-5, 14], [ax + 4 * nx, ay + 4 * ny]]) await go(page, x, y)
  await page.screenshot({ path: `${OUT}/drive_table.png` })
  await go(page, ax - nx, ay - ny)
  const gate = await where(page)
  assert.ok(gate.place === 0 && Math.hypot(gate.x + 2.5, -gate.z - 46.6) < 1, `the passage comes out at the north end (${JSON.stringify(gate)})`)
  await page.screenshot({ path: `${OUT}/drive_gate.png` })
  await go(page, -2.5, 40)
  await go(page, -2.5, 52)
  const back = await where(page)
  assert.ok(back.place === 0 && Math.hypot(back.x - ax, -back.z - ay) < 1.2, 'and the gatehouse goes back through the house')
  assert.ok(Math.abs(back.y) < 0.05, 'at street level')
  await page.screenshot({ path: `${OUT}/drive_back.png` })
  assert.equal(await page.evaluate(() => window.__contexts.length), 1, 'one audio context, never doubled')

  // Mute, and the keyboard.
  await page.getByRole('button', { name: 'Mute' }).click()
  await page.waitForTimeout(800)
  assert.ok((await listen(page)).peak < 0.001, 'Mute is silent')
  await volume.focus()
  await page.keyboard.press('ArrowRight')
  await page.getByRole('button', { name: 'Mute' }).waitFor()
  assert.ok((await loudest()) > 0.005, 'reaching for the volume brings the sound back')
  await page.getByRole('button', { name: 'Reset' }).click()
  await page.getByRole('button', { name: 'Reset' }).focus()
  await page.keyboard.press('Tab')
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowUp')
  await page.waitForTimeout(400)
  assert.ok((await height(page)) > start + 0.15, 'arrow keys move the disc when it has focus')
  assert.deepEqual(await where(page), arrival, 'and not you')
  await page.screenshot({ path: `${OUT}/drive_keyboard.png` })
  await page.reload()
  await ready(page)
  await page.getByRole('button', { name: 'Enable sound' }).click()
  assert.equal(await volume.inputValue(), '0.55', 'the volume is remembered')

  await page.context().close()

  // The step through: from just in front of each threshold to just past it, the picture shouldn't change.
  const steady = await open({ viewport: { width: 1600, height: 900 } }, '?still&drive')
  const doors = await steady.evaluate(() =>
    player.portals.map((p) => {
      const e = p.matrix.elements
      // A doorway's local +Z comes out towards whoever walks in, so they face the other way.
      return [`${p.pair}, from place ${p.place}`, p.place, e[12], e[13], e[14], Math.atan2(e[8], e[10])]
    }),
  )
  assert.equal(doors.length, 16)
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

  // People wandering at random: nobody may fall, and everybody must always be able to walk on.
  const wander = await steady.evaluate(() => {
    let seed = 7
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const still = { forward: 0, right: 0, hurry: false }
    const ahead = { forward: 1, right: 0, hurry: true }
    const lows = [0, 9, 9], highs = [0, 0, 0], visits = [0, 0, 0], stuck = []
    const reach = { x: [0, 0], z: [0, 0] }
    const market = { x: [0, 0], z: [0, 0] }
    const from = { place: player.place, feet: player.feet.clone(), yaw: player.yaw }
    // Some start at the far ends, which nobody wandering from the square would get to.
    const ends = { 24: [-45, 49], 30: [-90, -26], 36: [48, -60], 42: [110, -13] }
    let end
    for (let person = 0; person < 112; person++) {
      end = person < 48 ? (ends[person] ?? end) : undefined
      // The last of them start at Hakaniemi: on the landing, along the walk, under the awning, on the hall's roof, out on
      // the bridge and in the book.
      const there = [[3, 1.65, 3], [0, 0.12, 50], [6, 0, 28], [-12, 9.12, 30], [0, 0.12, 75], [-10, 0.12, 54]][person % 6]
      // And the last of all at Senaatintori: on the terrace, behind the cathedral, at the sea, on the way down, at the bottom,
      // on the jetty, about the market and in the Old Market Hall.
      const steps = [[17, 7.48, 23], [-18, 7.48, 30], [0, 7.48, 58], [10, 0, 2.6], [0, -5.27, -9.8], [0, -10.2, -24], [12, 0.12, -20], [30, 0.12, -70], [60, 0.12, -50], [-150, -40, -230]][person % 10]
      if (person >= 72) player.putAt({ place: 2, feet: from.feet.clone().set(steps[0], steps[1], -steps[2]), yaw: 0 })
      else if (person >= 48) player.putAt({ place: 1, feet: from.feet.clone().set(there[0], there[1], -there[2]), yaw: 0 })
      else player.putAt(person < 16 ? from : end ? { place: 0, feet: from.feet.clone().set(end[0], 0, -end[1]), yaw: 0 } : { place: 0, feet: from.feet.clone().set(-2.5, 0, -40), yaw: 0 })
      player.yaw = random() * 7
      for (let leg = 0; leg < 60; leg++) {
        player.walk(0.5 + random() * 3, ahead)
        player.yaw += (random() - 0.5) * 3
        const { place, feet } = player
        visits[place]++
        lows[place] = Math.min(lows[place], feet.y)
        highs[place] = Math.max(highs[place], feet.y)
        const been = [reach, market][place]
        if (been) for (const k of ['x', 'z']) been[k] = [Math.min(been[k][0], feet[k]), Math.max(been[k][1], feet[k])]
        // From here, at least one way out.
        const here = { place, feet: feet.clone(), yaw: player.yaw }
        let best = 0
        for (let i = 0; i < 8 && best < 1; i++) {
          player.putAt({ ...here, yaw: (i * Math.PI) / 4 })
          const through = player.walk(0.4, ahead).length
          best = Math.max(best, through ? 9 : player.feet.distanceTo(here.feet))
        }
        if (best < 1) stuck.push([place, here.feet.x, -here.feet.z, here.feet.y].map((v) => +v.toFixed(2)))
        player.putAt(here)
        player.walk(0.1, still)
      }
    }
    player.putAt(from)
    return { lows, highs, visits, stuck, reach, market }
  })
  console.log(`     wanderers: ${JSON.stringify(wander)}`)
  assert.deepEqual(wander.stuck, [], 'nobody gets stuck')
  assert.ok(wander.lows[0] > -3.6 && wander.lows[1] > -0.01 && wander.lows[2] > -40.05, 'nobody falls')
  assert.ok(wander.highs[0] < 0.1 && wander.highs[1] < 9.2 && wander.highs[2] < 7.5, 'or climbs onto anything')
  assert.ok(wander.visits.every((n) => n > 100), 'they got about')
  assert.ok(wander.reach.x[0] < -110 && wander.reach.x[1] > 120 && wander.reach.z[1] > 100, 'to the ends of the streets')
  assert.ok(wander.market.z[0] < -54 && wander.market.x[1] > 9, 'and all over Hakaniemi')

  await steady.context().close()

  // A phone: the left thumb walks, the right one looks.
  const phone = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })
  const upright = await where(phone)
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
  assert.ok(Math.hypot(there.x - upright.x, there.z - upright.z) > 1.5, 'the stick walks')
  assert.ok(there.yaw < upright.yaw - 0.1, 'the other thumb looks round at the same time')
  const phoneFps = await speed(phone)
  await phone.getByRole('button', { name: 'Pull down the ticket' }).tap()
  await phone.getByRole('button', { name: 'Pane 1, D' }).tap()
  await phone.waitForTimeout(500)
  assert.equal(await phone.getByRole('button', { name: 'Pane 1, D' }).getAttribute('aria-pressed'), 'true', 'the ticket works by touch')
  const small = await phone.locator('button, input[type=range]:not(.disc)').evaluateAll((all) =>
    all.map((b) => [b.textContent.trim() || b.ariaLabel, b.getBoundingClientRect()]).filter(([, r]) => Math.min(r.width, r.height) < 44).map(([name]) => name))
  assert.deepEqual(small, [], 'everything is big enough for a thumb')
  await phone.screenshot({ path: `${OUT}/drive_phone_ticket.png` })

  assert.deepEqual([...new Set(problems)], [], 'nothing in the console')
  console.log(`ok   high band ${closed.highDb.toFixed(0)} to ${opened.highDb.toFixed(0)} dB, peak ${opened.peak.toFixed(2)}`)
  console.log(`     unlimited fps on this machine: square ${squareFps}, Hakaniemi ${marketFps}, Senaatintori ${cathedralFps}, phone-sized ${phoneFps}`)
} finally {
  await browser.close()
  await server.close()
}
