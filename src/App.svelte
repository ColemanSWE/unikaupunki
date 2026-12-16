<script lang="ts">
  import { onMount } from 'svelte'
  import { AudioEngine } from './audio/engine'
  import { mixFor } from './audio/score'
  import { Controls, type Stick as StickState } from './scene/controls'
  import { Player } from './scene/player'
  import { distanceTo } from './scene/portal'
  import { AUTHORED, ROOMS } from './scene/rooms'
  import { View } from './scene/view'
  import Stick from './ui/Stick.svelte'

  // For scripts/ and for trying things: ?disc=0.5, ?place=hall, ?still (no motion, no band, no UI), ?flat (doorways
  // filled with plain colour, as in the Cycles frames).
  const params = new URLSearchParams(location.search)
  const still = params.has('still')
  const authored = { ...AUTHORED, ...(params.has('disc') && { disc: Number(params.get('disc')) }) }
  const startPlace = Math.max(ROOMS.findIndex((r) => r.name === params.get('place')), 0)

  const FINGER_SLACK = 24
  const BAND_REST = 0.5
  const touch = matchMedia('(pointer: coarse)').matches

  /** The one set of scene values. The picture and the sound both read it, and Reset restores it. */
  const values = $state({ ...authored })

  let canvas: HTMLCanvasElement
  let view = $state.raw<View>()
  let player: Player | undefined
  let place = $state(startPlace)
  let failed = $state(false)
  let sound = $state<'off' | 'on' | 'muted'>('off')
  let walked = $state(false)
  let played = $state(false)
  let grab = $state<{ pointer: number; y: number; disc: number }>()
  let overDisc = $state(false)
  let looking = $state(false)
  let focused = $state(false)
  let ring = $state<{ left: number; top: number; right: number; bottom: number }>()
  let stick = $state<StickState>()
  let audio: AudioEngine | undefined
  const controls = new Controls()
  controls.onstick = (s) => (stick = s)

  function reset() {
    Object.assign(values, authored)
    if (view) player?.putAt(view.places[startPlace].start)
    place = startPlace
  }

  function mix() {
    const here = ROOMS[player?.place ?? startPlace].name
    const near = view && player ? view.portals.filter((p) => p.place === player!.place) : []
    return mixFor(here, near.map((p) => ({ to: ROOMS[p.to].name, distance: distanceTo(p, player!.eye) })))
  }

  /** After a click, not a key press, so the keys go back to walking. */
  const letGo = (e: MouseEvent) => e.detail > 0 && (e.currentTarget as HTMLElement).blur()

  async function toggleSound() {
    if (sound === 'on') {
      audio?.mute()
      sound = 'muted'
      return
    }
    audio ??= new AudioEngine(values.disc, mix())
    sound = 'on'
    await audio.play()
  }

  $effect(() => {
    const { disc } = values // read first: with no audio yet, `audio?.setDisc(values.disc)` would never track it
    audio?.setDisc(disc)
  })

  function onpointerdown(e: PointerEvent) {
    canvas.setPointerCapture(e.pointerId)
    const slack = e.pointerType === 'touch' ? FINGER_SLACK : 4
    if (!grab && view && player && view.isOnDisc(player, e.clientX, e.clientY, slack)) {
      grab = { pointer: e.pointerId, y: e.clientY, disc: values.disc }
    } else {
      controls.pointerdown(e)
      looking = controls.looking
    }
  }

  function onpointermove(e: PointerEvent) {
    if (!view || !player) return
    if (grab?.pointer === e.pointerId) {
      const moved = (grab.y - e.clientY) / view.travelPixels(player)
      values.disc = Math.min(Math.max(grab.disc + moved, 0), 1)
      played = true
      return
    }
    controls.pointermove(e)
    if (e.pointerType === 'mouse' && !e.buttons) overDisc = view.isOnDisc(player, e.clientX, e.clientY, 4)
  }

  function onpointerup(e: PointerEvent) {
    if (grab?.pointer === e.pointerId) grab = undefined
    controls.pointerup(e)
    looking = controls.looking
  }

  onMount(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)')
    let request = 0
    let gone = false
    let last = 0
    let time = 0
    const shown = { disc: values.disc, band: still ? 0 : BAND_REST }

    const resize = () => view?.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2))
    const keydown = (e: KeyboardEvent) => controls.keydown(e)
    const keyup = (e: KeyboardEvent) => controls.keyup(e)
    const blur = () => controls.release()

    function draw(now: number) {
      request = requestAnimationFrame(draw)
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      const asked = controls.read(dt)
      if (!still) {
        if (!calm.matches) time += dt
        player!.look(asked.turn, asked.tilt)
        player!.walk(dt, asked)
        if (asked.forward || asked.right) walked = true
        place = player!.place
        audio?.setMix(mix())
        // The disc has a little weight. The band glows with each beat the visitor hears, and more when held.
        shown.disc += (values.disc - shown.disc) * (1 - Math.exp(-dt * 18))
        if (Math.abs(values.disc - shown.disc) < 1e-4) shown.disc = values.disc
        const beat = sound === 'on' && audio ? audio.beat() : 0
        const pulse = sound === 'on' && beat > 0 && !calm.matches ? 0.22 * Math.exp(-(beat % 2) * 1.6) : 0
        const rest = BAND_REST + (grab || focused ? 0.3 : 0)
        shown.band += (rest + pulse - shown.band) * (1 - Math.exp(-dt * 14))
      }
      view!.render(player!, { ...shown, time })
      if (focused) ring = view!.discRect(player!)
      document.documentElement.dataset.ready = 'true'
    }

    View.load(canvas, ROOMS)
      .then((loaded) => {
        if (gone) return loaded.dispose()
        loaded.flatPortals = params.has('flat')
        player = new Player(loaded.places.map((p) => p.colliders), loaded.portals, loaded.places[startPlace].start)
        if (import.meta.env.DEV || params.has('drive')) Object.assign(window, { player })
        view = loaded
        resize()
        last = performance.now()
        request = requestAnimationFrame(draw)
      })
      .catch((error) => {
        // No WebGL, or a file didn't arrive. The poster stays up, and the sound still works.
        console.error(error)
        failed = true
      })
    addEventListener('resize', resize)
    addEventListener('keydown', keydown)
    addEventListener('keyup', keyup)
    addEventListener('blur', blur)
    return () => {
      gone = true
      cancelAnimationFrame(request)
      removeEventListener('resize', resize)
      removeEventListener('keydown', keydown)
      removeEventListener('keyup', keyup)
      removeEventListener('blur', blur)
      view?.dispose()
      audio?.dispose()
    }
  })
</script>

<main>
  <img src="scenes/rooms/poster.jpg" alt="" />
  <canvas
    bind:this={canvas}
    class:ready={view}
    class:grab={overDisc && !grab && !looking}
    class:grabbing={grab || looking}
    aria-hidden="true"
    {onpointerdown}
    {onpointermove}
    {onpointerup}
    onpointercancel={onpointerup}
    oncontextmenu={(e) => e.preventDefault()}
  ></canvas>

  {#if !still}
    <h1>Helsinki After Midnight</h1>
    <p class="unseen" aria-live="polite">{ROOMS[place].label}</p>

    {#if focused && ring}
      <div
        class="ring"
        style="left:{ring.left}px;top:{ring.top}px;width:{ring.right - ring.left}px;height:{ring.bottom - ring.top}px"
      ></div>
    {/if}
    {#if stick}<Stick {...stick} />{/if}

    <div class="controls">
      <button onclick={(e) => (letGo(e), toggleSound())}>{sound === 'off' ? 'Enable sound' : sound === 'on' ? 'Mute' : 'Unmute'}</button>
      <button onclick={(e) => (letGo(e), reset())}>Reset</button>
      <!-- The disc for a keyboard or a screen reader. Focusing it rings the disc in the picture. -->
      <input
        type="range"
        aria-label="Disc height"
        min="0"
        max="1"
        step="0.02"
        bind:value={values.disc}
        oninput={() => (played = true)}
        onfocus={(e) => (focused = e.currentTarget.matches(':focus-visible'))}
        onblur={() => (focused = false)}
      />
      {#if failed}
        <p>This browser can't draw the scene, so this is a still.</p>
      {:else if !walked}
        <p>{touch ? 'Left thumb to walk, right to look' : 'W A S D to walk, drag to look'}</p>
      {:else if !played}
        <p>Drag the disc up or down</p>
      {/if}
    </div>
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

  canvas.grab {
    cursor: grab;
  }

  canvas.grabbing {
    cursor: grabbing;
  }

  h1 {
    position: fixed;
    top: max(20px, env(safe-area-inset-top));
    left: max(24px, env(safe-area-inset-left));
    margin: 0;
    font-size: 15px;
    font-weight: 400;
    letter-spacing: 0.04em;
    text-shadow: 0 1px 2px #0d0b1c80;
    pointer-events: none;
  }

  .unseen {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .controls {
    position: fixed;
    bottom: max(20px, env(safe-area-inset-bottom));
    left: max(24px, env(safe-area-inset-left));
    right: 24px;
    display: flex;
    align-items: center;
    gap: 10px;
    pointer-events: none;
  }

  button {
    min-height: 44px;
    flex: none;
    padding: 0 16px;
    border: 1px solid;
    border-color: #ffffff80 #00000060 #00000070 #ffffff70;
    background: linear-gradient(#8d86a8e0, #4a4468e0);
    color: #fff;
    font: inherit;
    cursor: pointer;
    pointer-events: auto;
  }

  button:active {
    border-color: #00000070 #ffffff70 #ffffff80 #00000060;
    background: linear-gradient(#4a4468e0, #6b6488e0);
  }

  button:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 2px;
  }

  input {
    position: absolute;
    opacity: 0;
    width: 1px;
    height: 1px;
  }

  .controls p {
    margin: 0;
    text-shadow: 0 1px 2px #0d0b1c;
  }

  .ring {
    position: fixed;
    margin: -10px;
    padding: 8px;
    border: 2px solid #fff;
    border-radius: 50%;
    pointer-events: none;
  }
</style>
