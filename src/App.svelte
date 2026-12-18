<script lang="ts">
  import { onMount } from 'svelte'
  import { AudioEngine } from './audio/engine'
  import { breathUnder, flickAt, INVITED, mixFor, PANES, passed, SCORE, type Arrival } from './audio/score'
  import { Controls, type Stick as StickState } from './scene/controls'
  import { STILL_BEAT } from './scene/line'
  import { Player } from './scene/player'
  import { distanceTo } from './scene/portal'
  import { AUTHORED, ROOMS } from './scene/rooms'
  import { NoGraphics, View, type Playable, type Rect } from './scene/view'
  import Brackets from './ui/Brackets.svelte'
  import Loading from './ui/Loading.svelte'
  import Prompt from './ui/Prompt.svelte'
  import Radio from './ui/Radio.svelte'
  import Stick from './ui/Stick.svelte'
  import Ticket from './ui/Ticket.svelte'
  import { listenForArrivals } from './transit'

  // For scripts/ and for trying things: ?disc=0.5, ?panes=0101, ?pulled, ?place=hakaniemi, ?still (no motion, no band, no UI), ?flat
  // (doorways filled with plain colour, as in the Cycles frames).
  const params = new URLSearchParams(location.search)
  const still = params.has('still')
  const authored = {
    disc: params.has('disc') ? Number(params.get('disc')) : AUTHORED.disc,
    panes: AUTHORED.panes.map((open, i) => (params.has('panes') ? params.get('panes')![i] === '1' : open)),
    pulled: params.has('pulled') || AUTHORED.pulled,
  }
  const startPlace = Math.max(ROOMS.findIndex((r) => r.name === params.get('place')), 0)

  const FINGER_SLACK = 24
  /** A press that moves less than this and ends sooner is a tap, not a look round. */
  const TAP_PIXELS = 10
  const TAP_MS = 400
  /** How much of its travel an arrow key moves the disc while you hold it. */
  const NUDGE = 0.05
  const BAND_REST = 0.5
  const VOLUME_KEY = 'volume'
  const PANES_PLACE = ROOMS.findIndex((r) => r.name === 'sornainen')
  const touch = matchMedia('(pointer: coarse)').matches
  const calm = matchMedia('(prefers-reduced-motion: reduce)')

  /** The one set of scene values. The picture and the sound both read it, and Reset restores it. */
  const values = $state({ disc: authored.disc, panes: [...authored.panes], pulled: authored.pulled })
  /** Until a pane has moved, the next train lifts one by itself. */
  let inviting = $state(!still && !params.has('panes'))

  let canvas: HTMLCanvasElement
  let view = $state.raw<View>()
  let player: Player | undefined
  let place = $state(startPlace)
  let loaded = $state(0)
  let failed = $state<'graphics' | 'files'>()
  let sound = $state<'off' | 'on' | 'muted'>('off')
  let volume = $state(savedVolume())
  /** The beat the picture is on. The audio clock sets it once there is one. */
  let beat = 0
  /** What the visitor has found out how to do. Each takes its hint away; the ticket brings them back. */
  let found = $state({ look: false, walk: false, disc: false, glass: false })
  /** A finger on the disc. */
  let grab = $state<{ pointer: number; y: number; disc: number }>()
  /** The disc in your hands: how far above your gaze you hold it, as a share of its travel. */
  let held = $state<number>()
  let press: { pointer: number; x: number; y: number; at: number } | undefined
  /** What you're facing and could reach, and what has the keyboard. */
  let aimed = $state<Playable>()
  let focused = $state<Playable>()
  /** Whether the mouse is ours, so that moving it looks round. */
  let captured = $state(false)
  let ring = $state<Rect>()
  let ticket = $state<Ticket>()
  let ticketFull = $state(false)
  let stick = $state<StickState>()
  let audio: AudioEngine | undefined
  /** Stops listening for HSL's arrivals, which only start once there's sound to hear them by. */
  let deafen: (() => void) | undefined
  const controls = new Controls()
  controls.onstick = (s) => (stick = s)

  /** The visitor's own setting, so Reset leaves it alone and it's there next time. */
  function savedVolume() {
    try {
      const saved = parseFloat(localStorage.getItem(VOLUME_KEY) ?? '')
      return saved >= 0 && saved <= 1 ? saved : 1
    } catch {
      return 1 // storage is blocked
    }
  }

  function setVolume() {
    audio?.setVolume(volume)
    // Reaching for the volume while it's muted means you want to hear it.
    if (sound === 'muted' && volume > 0) void toggleSound()
    try {
      localStorage.setItem(VOLUME_KEY, String(volume))
    } catch {
      // It still holds for this visit.
    }
  }

  function reset() {
    held = undefined
    values.disc = authored.disc
    values.panes = [...authored.panes]
    values.pulled = authored.pulled
    inviting = !params.has('panes')
    if (inviting && calm.matches) lift()
    if (view) player?.putAt(arrival(view))
    place = startPlace
  }

  const arrival = ({ places }: View) => (innerWidth < innerHeight ? places[startPlace].uprightStart : places[startPlace].start)

  /** The invitation: the train raises a pane as it passes. */
  function lift() {
    values.panes[INVITED] = true
    inviting = false
  }

  /** The awning's cord. It holds the awning open, and the next pull lets it follow the disc again. */
  function pull() {
    values.pulled = !values.pulled
    audio?.snap()
  }

  function toggle(pane: number) {
    inviting = false
    found.glass = true
    values.panes[pane] = !values.panes[pane]
    if (values.panes[pane]) audio?.tap(pane)
  }

  const hint = $derived.by(() => {
    if (!view || failed) return
    const glass = !found.glass && view.places[place].panes.length
    if (touch) {
      if (!found.walk) return 'Left thumb to walk, right to look'
      if (!found.disc) return 'Drag the disc up or down'
      return glass ? 'Tap the glass before the train arrives' : undefined
    }
    if (!found.walk) return found.look ? 'W A S D to walk' : 'Click to look round, W A S D to walk'
    if (!found.disc) return 'Walk up to the chrome disc'
    if (glass) return 'Find the white-edged glass before the train does'
    if (!captured) return 'Click to look round'
  })

  function mix() {
    const here = ROOMS[player?.place ?? startPlace].name
    const near = view && player ? view.portals.filter((p) => p.place === player!.place) : []
    return mixFor(here, near.map((p) => ({ to: ROOMS[p.to].name, distance: distanceTo(p, player!.eye) })))
  }

  async function toggleSound() {
    if (sound === 'on') {
      audio?.mute()
      sound = 'muted'
      return
    }
    audio ??= new AudioEngine(values.disc, mix(), beat, volume)
    deafen ??= listenForArrivals(({ place, mode }) => audio?.arrive(place, mode))
    audio.setPanes(values.panes, inviting)
    audio.setPulled(values.pulled)
    sound = 'on'
    await audio.play()
  }

  $effect(() => {
    const { disc } = values // read first: with no audio yet, `audio?.setDisc(values.disc)` would never track it
    audio?.setDisc(disc)
  })
  $effect(() => {
    const [panes, invite] = [$state.snapshot(values.panes), inviting]
    audio?.setPanes(panes, invite)
  })

  const prompt = $derived.by(() => {
    if (held !== undefined) return { text: 'Let go', note: 'Look up or down to move it' }
    if (aimed === 'disc') return { text: 'Grab the disc' }
    if (aimed === 'cord') return { text: values.pulled ? 'Let the awning go' : 'Pull the awning open' }
    if (aimed !== undefined) return { text: values.panes[aimed] ? 'Close the glass' : 'Open the glass' }
  })

  /** E, or a click: does what the prompt says. */
  function use() {
    if (held !== undefined) held = undefined
    else if (aimed === 'disc') {
      held = values.disc - view!.gazeOnDisc(player!)
      found.disc = true
    } else if (aimed === 'cord') pull()
    else if (aimed !== undefined) toggle(aimed)
  }

  const clamp = (n: number) => Math.min(Math.max(n, 0), 1)

  function nudge(by: number) {
    values.disc = clamp(values.disc + by)
    held = values.disc - view!.gazeOnDisc(player!)
  }

  /**
   * Asks for the mouse's own movement where there is such a thing. The usual kind can leap about on Windows. Not under
   * scripts/drive.mjs: its hidden browser would feel the real mouse of whoever is at the computer.
   */
  async function takeMouse() {
    try {
      await canvas.requestPointerLock?.({ unadjustedMovement: !params.has('drive') })
    } catch (error) {
      if ((error as DOMException).name !== 'NotSupportedError') return // too soon after Esc; the next click will do
      await Promise.resolve(canvas.requestPointerLock()).catch(() => {})
    }
  }

  function oncapture() {
    captured = document.pointerLockElement === canvas
    controls.capture(captured)
    if (captured) found.look = true
    else held = undefined
  }

  $effect(() => {
    const { pulled } = values
    audio?.setPulled(pulled)
  })

  function onpointerdown(e: PointerEvent) {
    if (captured) {
      if (e.button === 0) use()
      return
    }
    press = undefined
    canvas.setPointerCapture(e.pointerId)
    if (e.pointerType === 'mouse') {
      // Where the browser won't give us the mouse, and just after Esc, when Chrome won't, dragging still looks round.
      controls.pointerdown(e)
      if (view) void takeMouse()
      return
    }
    if (!grab && view && player && view.isOnDisc(player, e.clientX, e.clientY, FINGER_SLACK)) {
      grab = { pointer: e.pointerId, y: e.clientY, disc: values.disc }
    } else {
      press = { pointer: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now() }
      controls.pointerdown(e)
    }
  }

  function onpointermove(e: PointerEvent) {
    if (!view || !player) return
    if (grab?.pointer === e.pointerId) {
      const moved = (grab.y - e.clientY) / view.travelPixels(player)
      values.disc = clamp(grab.disc + moved)
      found.disc = true
      return
    }
    controls.pointermove(e)
  }

  function onpointerup(e: PointerEvent) {
    if (grab?.pointer === e.pointerId) grab = undefined
    controls.pointerup(e)
    if (press?.pointer !== e.pointerId || !view || !player || e.type !== 'pointerup') return
    const { x, y, at } = press
    press = undefined
    if (Math.hypot(e.clientX - x, e.clientY - y) > TAP_PIXELS || performance.now() - at > TAP_MS) return
    const pane = view.paneAt(player, x, y, FINGER_SLACK)
    if (pane !== undefined) toggle(pane)
    else if (view.isOnCord(player, x, y, FINGER_SLACK)) pull()
  }

  /** E plays what you're facing, M is the sound, and 1 to 4 play the panes from anywhere. */
  function onkeydown(e: KeyboardEvent) {
    const modified = e.ctrlKey || e.metaKey || e.altKey
    const arrow = e.code === 'ArrowUp' ? 1 : e.code === 'ArrowDown' ? -1 : 0
    if (held !== undefined && arrow && !modified && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault()
      nudge(arrow * NUDGE)
      return
    }
    controls.keydown(e)
    if (e.repeat || modified || still) return
    if (e.code === 'KeyE') use()
    if (e.code === 'KeyM') void toggleSound()
    const pane = /^(Digit|Numpad)[1-4]$/.test(e.code) ? Number(e.code.at(-1)) - 1 : -1
    if (view?.places[place].panes[pane]) toggle(pane)
  }

  onMount(() => {
    let request = 0
    let gone = false
    let last = 0
    let time = 0
    if (still || calm.matches) beat = Number(params.get('beat') ?? STILL_BEAT)
    const shown = { disc: values.disc, panes: values.panes.map(Number), awning: values.pulled ? 1 : values.disc, cord: Number(values.pulled), band: still ? 0 : BAND_REST }
    if (inviting && calm.matches) lift()

    const resize = () => view?.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2))
    const keyup = (e: KeyboardEvent) => controls.keyup(e)
    const blur = () => controls.release()

    function draw(now: number) {
      request = requestAnimationFrame(draw)
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      const asked = controls.read(dt)
      if (!still) {
        if (!calm.matches) {
          time += dt
          const before = beat
          beat = audio ? audio.beat() : beat + (dt * SCORE.bpm) / 60
          if (inviting && passed(PANES[INVITED].beat, before, beat)) lift()
        }
        player!.look(asked.turn, asked.tilt)
        player!.walk(dt, asked)
        if (asked.forward || asked.right) found.walk = true
        if (held !== undefined) {
          // It follows your gaze, until you walk off.
          if (player!.place === place && view!.discInReach(player!)) values.disc = clamp(view!.gazeOnDisc(player!) + held)
          else held = undefined
        }
        place = player!.place
        audio?.setMix(mix())
        // The disc has a little weight. The band glows with each beat the visitor hears, and more when held.
        shown.disc += (values.disc - shown.disc) * (1 - Math.exp(-dt * 18))
        if (Math.abs(values.disc - shown.disc) < 1e-4) shown.disc = values.disc
        values.panes.forEach((open, i) => {
          const to = Number(open)
          shown.panes[i] += (to - shown.panes[i]) * (calm.matches ? 1 : 1 - Math.exp(-dt * 16))
        })
        // Cloth is slower than chrome.
        const cloth = calm.matches ? 1 : 1 - Math.exp(-dt * 7)
        shown.awning += ((values.pulled ? 1 : shown.disc) - shown.awning) * cloth
        if (Math.abs((values.pulled ? 1 : shown.disc) - shown.awning) < 1e-3) shown.awning = values.pulled ? 1 : shown.disc
        shown.cord += (Number(values.pulled) - shown.cord) * cloth
        const pulse = sound === 'on' && !calm.matches ? 0.22 * Math.exp(-(beat % 2) * 1.6) : 0
        const rest = BAND_REST + (grab || held !== undefined || focused === 'disc' ? 0.3 : 0)
        shown.band += (rest + pulse - shown.band) * (1 - Math.exp(-dt * 14))
      }
      const panes = still || calm.matches ? shown.panes : shown.panes.map((open, i) => open * (1 + 0.5 * breathUnder(i, beat)))
      view!.render(player!, { ...shown, panes, flick: still || calm.matches ? 0 : flickAt(beat, values.pulled), time, beat })
      ticket?.follow(beat)
      aimed = touch || still ? undefined : view!.inReach(player!)
      const marked = grab || held !== undefined ? 'disc' : (focused ?? aimed)
      ring = marked === undefined ? undefined : marked === 'disc' ? view!.discRect(player!) : marked === 'cord' ? view!.cordRect(player!) : view!.paneRect(player!, marked)
      document.documentElement.dataset.ready = 'true'
    }

    View.load(canvas, ROOMS, (done) => (loaded = done))
      .then((city) => {
        if (gone) return city.dispose()
        city.flatPortals = params.has('flat')
        player = new Player(city.places.map((p) => p.colliders), city.portals, arrival(city))
        if (import.meta.env.DEV || params.has('drive')) Object.assign(window, { player, view: city, beat: () => beat, arrive: (a: Arrival) => audio?.arrive(a.place, a.mode) })
        view = city
        resize()
        last = performance.now()
        request = requestAnimationFrame(draw)
      })
      .catch((error) => {
        // No WebGL, or a file didn't arrive. The poster stays up, and the sound still works.
        console.error(error)
        failed = error instanceof NoGraphics ? 'graphics' : 'files'
      })
    addEventListener('resize', resize)
    addEventListener('keydown', onkeydown)
    addEventListener('keyup', keyup)
    addEventListener('blur', blur)
    document.addEventListener('pointerlockchange', oncapture)
    return () => {
      gone = true
      cancelAnimationFrame(request)
      removeEventListener('resize', resize)
      removeEventListener('keydown', onkeydown)
      removeEventListener('keyup', keyup)
      removeEventListener('blur', blur)
      document.removeEventListener('pointerlockchange', oncapture)
      view?.dispose()
      deafen?.()
      audio?.dispose()
    }
  })
</script>

<main>
  <img src="scenes/rooms/poster.jpg" alt="" />
  <canvas
    bind:this={canvas}
    class:ready={view}
    aria-hidden="true"
    {onpointerdown}
    {onpointermove}
    {onpointerup}
    onpointercancel={onpointerup}
    oncontextmenu={(e) => e.preventDefault()}
  ></canvas>

  {#if !still}
    <p class="unseen" aria-live="polite">{ROOMS[place].label}</p>

    {#if ring}<Brackets {...ring} />{/if}
    {#if captured}<div class="dot"></div>{/if}
    {#if prompt}<Prompt {...prompt} />{/if}
    {#if stick}<Stick {...stick} />{/if}
    {#if !view && !failed}<Loading done={loaded} />{/if}

    <div class="edge">
      <div class="left">
        <Ticket
          bind:this={ticket}
          bind:full={ticketFull}
          names={ROOMS[place].names}
          panes={values.panes}
          playable={place === PANES_PLACE}
          ontoggle={toggle}
          onpoint={(pane) => (focused = pane)}
          onhints={() => (found = { look: false, walk: false, disc: false, glass: false })}
        />
        {#if failed}
          <div class="slip">
            {#if failed === 'graphics'}
              This browser can't draw the city, so this is a still.
            {:else}
              Part of the city didn't arrive.
              <button onclick={() => location.reload()}>Try again</button>
            {/if}
          </div>
        {:else if hint}
          {#key hint}<p class="slip">{hint}</p>{/key}
        {/if}
      </div>
      <Radio {sound} bind:volume onsound={toggleSound} onvolume={setVolume} onreset={reset} />
    </div>

    <!-- The disc for a keyboard or a screen reader. Focusing it brackets the disc in the picture. -->
    <input
      class="disc"
      type="range"
      aria-label="Disc height"
      min="0"
      max="1"
      step="0.02"
      bind:value={values.disc}
      oninput={() => (found.disc = true)}
      onfocus={(e) => (focused = e.currentTarget.matches(':focus-visible') ? 'disc' : undefined)}
      onblur={() => (focused = undefined)}
    />
    {#if view?.places[place].cord}
      <button
        class="disc"
        aria-pressed={values.pulled}
        onclick={pull}
        onfocus={(e) => (focused = e.currentTarget.matches(':focus-visible') ? 'cord' : undefined)}
        onblur={() => (focused = undefined)}>Hold the awning open</button
      >
    {/if}
  {/if}
</main>

<style>
  img,
  canvas {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  canvas {
    opacity: 0;
    transition: opacity 0.6s;
  }

  canvas.ready {
    opacity: 1;
  }

  /* The middle of the view, while there's no cursor. */
  .dot {
    position: fixed;
    left: calc(50% - 2.5px);
    top: calc(50% - 2.5px);
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 0 0 1px #0d0b1c80;
    pointer-events: none;
  }

  .unseen {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  /* Everything keeps to the top corners, so the middle is the city's. */
  .edge {
    --edge: max(14px, env(safe-area-inset-top));
    position: fixed;
    inset: var(--edge) max(14px, env(safe-area-inset-right)) auto max(14px, env(safe-area-inset-left));
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    pointer-events: none;
  }

  .slip {
    width: max-content;
    max-width: 200px;
    margin: 10px 0 0 6px;
    padding: 7px 12px 8px;
    border-left: 4px solid #e8521c;
    background: linear-gradient(#fdf4da, #f0e2bd);
    box-shadow: 0 2px 6px #0d0b1c70;
    color: #2b2440;
    pointer-events: auto;
  }

  .slip button {
    display: block;
    min-height: 44px;
    margin-top: 4px;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }

  .slip button:focus-visible {
    outline: 2px solid #2b2440;
  }

  .disc {
    position: fixed;
    opacity: 0;
    width: 1px;
    height: 1px;
    pointer-events: none;
  }

  @media (max-width: 640px) {
    .edge {
      inset-inline: 10px;
    }

    .slip {
      max-width: 150px;
      box-sizing: border-box;
      margin-left: 0;
    }
  }
</style>
