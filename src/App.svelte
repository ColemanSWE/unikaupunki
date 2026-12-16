<script lang="ts">
  import { onMount } from 'svelte'
  import { AudioEngine } from './audio/engine'
  import { frame, type Framing } from './scene/framing'
  import { BENCH } from './scene/bench'
  import { SceneView, type RenderMode } from './scene/view'

  // For scripts/compare.mjs and for trying things: ?mode=hybrid, ?disc=0.5, ?still (no motion, no band, no UI).
  const params = new URLSearchParams(location.search)
  const mode: RenderMode = params.get('mode') === 'hybrid' ? 'hybrid' : 'live'
  const still = params.has('still')
  const authored = { ...BENCH.authored, ...(params.has('disc') && { disc: Number(params.get('disc')) }) }

  const FINGER_SLACK = 24
  const BAND_REST = 0.5

  /** The one set of scene values. The picture and the sound both read it, and Reset restores it. */
  const values = $state({ ...authored })

  let canvas: HTMLCanvasElement
  let view = $state.raw<SceneView>()
  let picture = $state<Framing>(frame(innerWidth, innerHeight, BENCH.frame))
  let failed = $state(false)
  let sound = $state<'off' | 'on' | 'muted'>('off')
  let played = $state(false)
  let grab = $state<{ pointer: number; y: number; disc: number }>()
  let overDisc = $state(false)
  let focused = $state(false)
  let ring = $state({ left: 0, top: 0, right: 0, bottom: 0 })
  let audio: AudioEngine | undefined

  const reset = () => Object.assign(values, authored)

  async function toggleSound() {
    if (sound === 'on') {
      audio?.mute()
      sound = 'muted'
      return
    }
    audio ??= new AudioEngine(values.disc)
    sound = 'on'
    await audio.play()
  }

  $effect(() => {
    const { disc } = values // read first: with no audio yet, `audio?.setDisc(values.disc)` would never track it
    audio?.setDisc(disc)
  })

  function onpointerdown(e: PointerEvent) {
    if (grab || !view?.isOnDisc(e.clientX, e.clientY, e.pointerType === 'touch' ? FINGER_SLACK : 4)) return
    canvas.setPointerCapture(e.pointerId)
    grab = { pointer: e.pointerId, y: e.clientY, disc: values.disc }
  }

  function onpointermove(e: PointerEvent) {
    if (!view) return
    if (grab?.pointer === e.pointerId) {
      const moved = (grab.y - e.clientY) / view.travelPixels()
      values.disc = Math.min(Math.max(grab.disc + moved, 0), 1)
      played = true
    } else if (!grab) {
      overDisc = view.isOnDisc(e.clientX, e.clientY, 4)
    }
  }

  function onpointerup(e: PointerEvent) {
    if (grab?.pointer === e.pointerId) grab = undefined
  }

  onMount(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)')
    let request = 0
    let gone = false
    let last = 0
    let time = 0
    const shown = { disc: values.disc, band: still ? 0 : BAND_REST }

    function resize() {
      if (!view) picture = frame(innerWidth, innerHeight, BENCH.frame)
      else picture = view.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2))
    }

    function draw(now: number) {
      request = requestAnimationFrame(draw)
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      if (!still) {
        if (!calm.matches) time += dt
        // The disc has a little weight. The band glows with each beat the visitor hears, and more when held.
        shown.disc += (values.disc - shown.disc) * (1 - Math.exp(-dt * 18))
        if (Math.abs(values.disc - shown.disc) < 1e-4) shown.disc = values.disc
        const beat = sound === 'on' && audio ? audio.beat() : 0
        const pulse = sound === 'on' && beat > 0 && !calm.matches ? 0.22 * Math.exp(-(beat % 2) * 1.6) : 0
        const rest = BAND_REST + (grab || focused ? 0.3 : 0)
        shown.band += (rest + pulse - shown.band) * (1 - Math.exp(-dt * 14))
      }
      view!.render({ ...shown, time })
      if (focused) ring = view!.discRect()
      document.documentElement.dataset.ready = 'true'
    }

    SceneView.load(canvas, BENCH, mode)
      .then((loaded) => {
        if (gone) return loaded.dispose()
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
    return () => {
      gone = true
      cancelAnimationFrame(request)
      removeEventListener('resize', resize)
      view?.dispose()
      audio?.dispose()
    }
  })

  const box = $derived(`left:${picture.left}px;top:${picture.top}px;width:${picture.width}px;height:${picture.height}px`)
</script>

<main>
  <img class="picture" style={box} src="scenes/bench/poster.webp" alt="" />
  <canvas
    bind:this={canvas}
    class="picture"
    class:ready={view}
    class:grab={overDisc && !grab}
    class:grabbing={grab}
    style={box}
    aria-hidden="true"
    {onpointerdown}
    {onpointermove}
    {onpointerup}
    onpointercancel={onpointerup}
  ></canvas>

  {#if !still}
    <h1>Helsinki After Midnight</h1>

    {#if focused && view}
      <div
        class="ring"
        style="left:{ring.left}px;top:{ring.top}px;width:{ring.right - ring.left}px;height:{ring.bottom - ring.top}px"
      ></div>
    {/if}

    <div class="controls">
      <button onclick={toggleSound}>{sound === 'off' ? 'Enable sound' : sound === 'on' ? 'Mute' : 'Unmute'}</button>
      <button onclick={reset}>Reset</button>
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
      {:else if !played}
        <p>Drag the disc up or down</p>
      {/if}
    </div>
  {/if}
</main>

<style>
  .picture {
    position: fixed;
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

  p {
    margin: 0;
    text-shadow: 0 1px 2px #0d0b1c;
  }

  .ring {
    position: fixed;
    margin: -10px;
    padding: 10px;
    box-sizing: content-box;
    border: 2px solid #fff;
    border-radius: 50%;
    pointer-events: none;
  }
</style>
