<script lang="ts">
  import { CARRIAGES, LAP, PANES } from '../audio/score'

  /**
   * The ticket in the corner: where you are, and the arrangement you've made. Each open pane is a hole punched right
   * through it. Press it to pull it down, and the holes become buttons.
   */
  let {
    names,
    panes,
    playable,
    full = $bindable(false),
    ontoggle,
    onpoint,
    onhints,
  }: {
    names: [string, string]
    panes: boolean[]
    /** Whether the panes are in this place. */
    playable: boolean
    full?: boolean
    ontoggle: (pane: number) => void
    /** Which pane's button has the keyboard, so that the picture can show it. */
    onpoint: (pane: number | undefined) => void
    onhints: () => void
  } = $props()

  const dashes: HTMLElement[] = $state([])
  /** Where a carriage is along the row of marks, 0 to 3, this long after it crossed the first pane. */
  const beats = PANES.map((p) => p.beat - PANES[0].beat)
  const last = beats.length - 1
  function along(since: number): number {
    if (since <= 0) return since / beats[1]
    if (since >= beats[last]) return last + (since - beats[last]) / (beats[last] - beats[last - 1])
    const i = beats.findIndex((b) => b > since) - 1
    return i + (since - beats[i]) / (beats[i + 1] - beats[i])
  }

  /** Moves the train's dashes. Called on every frame, so it goes round Svelte. */
  export function follow(beat: number): void {
    dashes.forEach((dash, carriage) => {
      if (!dash) return
      const since = beat - PANES[0].beat - carriage * CARRIAGES.beats
      const at = along(((((since + 4) % LAP) + LAP) % LAP) - 4)
      const seen = at > -0.25 && at < last + 0.6
      dash.style.opacity = seen ? String(0.35 + 0.65 * CARRIAGES.loudness[carriage]) : '0'
      if (seen) dash.style.setProperty('--at', at.toFixed(3))
    })
  }

  /** A fresh name is stamped on, a little crooked. */
  const stamp = (_: Element) => ({
    duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280,
    css: (t: number) => `opacity:${t};transform:scale(${1 + 0.5 * (1 - t) ** 2}) rotate(${-4 * (1 - t)}deg)`,
  })

  /** After a click, not a key press, so the keys go back to walking. */
  const letGo = (e: MouseEvent) => e.detail > 0 && (e.currentTarget as HTMLElement).blur()
</script>

<section
  class="ticket"
  class:full
  class:playable
  aria-label="Ticket"
  style={panes.map((open, i) => `--o${i}:${playable && open ? 1 : 0}`).join(';')}
>
  <div class="paper">
    <h1>UNIKAUPUNKI</h1>
    {#key names}<p class="place" in:stamp><span lang="fi">{names[0]}</span> / <span lang="sv">{names[1]}</span></p>{/key}
  </div>

  <button
    class="pull"
    aria-expanded={full}
    aria-label={full ? 'Fold the ticket' : playable ? 'Pull down the ticket, to play the glass panes' : 'Pull down the ticket'}
    onclick={(e) => (letGo(e), (full = !full))}
  >
    {#if full}<span>Fold</span>{/if}
  </button>

  {#if playable}
    {#each PANES as { note }, i (i)}
      <span class="mark" class:open={panes[i]} style="--i:{i}" aria-hidden="true"></span>
      {#if full}
        <button
          class="pane"
          style="--i:{i}"
          aria-label="Pane {i + 1}, {note}"
          aria-pressed={panes[i]}
          aria-keyshortcuts={String(i + 1)}
          onclick={(e) => (letGo(e), ontoggle(i))}
          onfocus={(e) => onpoint(e.currentTarget.matches(':focus-visible') ? i : undefined)}
          onblur={() => onpoint(undefined)}
        >
          <b>{note}</b><span>{i + 1}</span>
        </button>
      {/if}
    {/each}
    {#each CARRIAGES.loudness as _, i (i)}<i class="dash" bind:this={dashes[i]}></i>{/each}
  {/if}

  {#if full}<button class="hints" onclick={(e) => (letGo(e), onhints())}>Show hints</button>{/if}
</section>

<style>
  /* The lengths are registered in app.css, so they can be animated and everything that hangs on them follows. */
  .ticket {
    --w: 186px;
    --h: 68px;
    --x: 27px;
    --step: 44px;
    --y: 78px;
    --r: 8px;
    --ink: #2b2440;
    position: relative;
    width: var(--w);
    height: var(--h);
    margin-top: calc(-1 * var(--edge));
    color: var(--ink);
    pointer-events: auto;
    filter: drop-shadow(0 2px 2px #0d0b1c90) drop-shadow(0 6px 10px #0d0b1c40);
    transition: --w 0.3s, --h 0.3s, --x 0.3s, --step 0.3s, --y 0.3s, --r 0.3s, --o0 0.22s, --o1 0.22s, --o2 0.22s, --o3 0.22s;
  }

  .ticket.playable {
    --h: 104px;
  }

  .ticket.full {
    --w: 304px;
    --h: 118px;
    --x: 47px;
    --step: 70px;
    --y: 130px;
    --r: 23px;
  }

  .ticket.full.playable {
    --h: 238px;
  }

  .paper {
    position: absolute;
    inset: 0;
    padding: 14px 14px 0;
    background:
      linear-gradient(#2b244014 1px, #0000 1px) 0 64px / 100% 100% no-repeat,
      repeating-linear-gradient(115deg, #e2552010 0 2px, #0000 2px 7px),
      linear-gradient(#fdf4da, #f0e2bd);
    /* Four holes, and a torn edge along the bottom. */
    mask:
      radial-gradient(circle at calc(var(--x) + 0 * var(--step)) var(--y), #0000 calc(var(--r) * var(--o0) - 1px), #000 calc(var(--r) * var(--o0))),
      radial-gradient(circle at calc(var(--x) + 1 * var(--step)) var(--y), #0000 calc(var(--r) * var(--o1) - 1px), #000 calc(var(--r) * var(--o1))),
      radial-gradient(circle at calc(var(--x) + 2 * var(--step)) var(--y), #0000 calc(var(--r) * var(--o2) - 1px), #000 calc(var(--r) * var(--o2))),
      radial-gradient(circle at calc(var(--x) + 3 * var(--step)) var(--y), #0000 calc(var(--r) * var(--o3) - 1px), #000 calc(var(--r) * var(--o3))),
      radial-gradient(circle at 50% 100%, #0000 2.5px, #000 3px) 0 0 / 10px 100% repeat-x;
    mask-composite: intersect;
  }

  h1 {
    width: max-content;
    margin: 0;
    font: 700 24px/1 'Arial Narrow', 'Helvetica Neue', Helvetica, Arial, sans-serif;
    letter-spacing: 0.02em;
    transform: scaleX(0.8);
    transform-origin: 0 0;
  }

  .place {
    margin: 5px 0 0;
    width: max-content;
    line-height: 1.2;
    transform-origin: 30% 50%;
  }

  .mark {
    position: absolute;
    left: calc(var(--x) + var(--i) * var(--step) - var(--r));
    top: calc(var(--y) - var(--r));
    width: calc(2 * var(--r));
    height: calc(2 * var(--r));
    box-sizing: border-box;
    border: 1.5px solid #2b2440a0;
    border-radius: 50%;
    pointer-events: none;
    transition: border-color 0.2s, box-shadow 0.2s;
  }

  /* A dark rim shows a hole against the sky, and the curled tab shows it against a dark wall. */
  .mark.open {
    border-color: #2b2440;
    box-shadow: inset 0 2px 3px #0d0b1cb0, 0 0 0 1px #fffaf0;
  }

  .mark::after {
    content: '';
    position: absolute;
    left: 50%;
    bottom: calc(100% - var(--r) * 0.28);
    width: calc(var(--r) * 1.1);
    height: calc(var(--r) * 0.5);
    border-radius: 50% 50% 0 0 / 100% 100% 0 0;
    background: linear-gradient(#fffdf4, #d8c69a);
    box-shadow: 0 1px 2px #0d0b1c80;
    transform: translateX(-50%) scaleY(0);
    transform-origin: 50% 100%;
    transition: transform 0.2s;
  }

  .mark.open::after {
    transform: translateX(-50%);
  }

  .dash {
    --at: 0;
    position: absolute;
    left: calc(var(--x) + var(--at) * var(--step));
    top: calc(var(--y) + var(--r) + 5px);
    width: calc(6px + var(--r));
    height: 4px;
    margin-left: calc(-1 * (6px + var(--r)));
    background: #e8521c;
    opacity: 0;
    pointer-events: none;
  }

  button {
    position: absolute;
    border: 0;
    padding: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  button:focus-visible {
    outline: 2px solid #2b2440;
    outline-offset: -3px;
    box-shadow: 0 0 0 2px #fff;
  }

  .pane {
    left: calc(var(--x) + var(--i) * var(--step) - 33px);
    top: 70px;
    width: 66px;
    height: 120px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: 6px 0 2px;
    box-sizing: border-box;
    animation: printed 0.3s;
  }

  .pane b {
    font-size: 20px;
    line-height: 1;
  }

  .pull {
    inset: 0;
  }

  .full .pull,
  .hints {
    inset: auto;
    bottom: 3px;
    height: 44px;
    padding: 0 14px;
    animation: printed 0.3s;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .full .pull {
    right: 0;
  }

  .hints {
    left: 0;
  }

  @keyframes printed {
    0%,
    40% {
      opacity: 0;
    }
  }

  @media (max-width: 640px) {
    .ticket:not(.full) {
      --w: 158px;
      --x: 23px;
      --step: 37px;
    }

    .ticket:not(.full) h1 {
      font-size: 21px;
    }

    /* Pulled out, it comes up from the bottom instead, where a thumb can reach. */
    .ticket.full {
      position: fixed;
      left: calc(50% - 152px);
      bottom: max(14px, env(safe-area-inset-bottom));
      margin: 0;
      animation: fed 0.3s ease-out;
    }
  }

  @keyframes fed {
    from {
      transform: translateY(110%);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ticket,
    .mark,
    .mark::after,
    .ticket.full,
    button {
      transition: none;
      animation: none !important;
    }
  }
</style>
