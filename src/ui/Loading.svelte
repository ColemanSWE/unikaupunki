<script lang="ts">
  let { done }: { done: number } = $props()
  const percent = $derived(Math.round(done * 100))

  const SAG = 30
  let width = $state(0)
  /** The pantograph keeps clear of both edges, so its number is never cut off. */
  const x = $derived(44 + done * Math.max(width - 88, 0))
  const y = $derived(width ? SAG * 4 * (x / width) * (1 - x / width) : 0)

  /** Once the city is here the wire lifts away to join the real ones. If loading fails it just goes. */
  const away = (_: Element) => ({
    duration: done < 0.85 || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 600,
    css: (t: number, u: number) => `opacity:${t};transform:translateY(${-40 * u * u}px)`,
  })
</script>

<!-- A tram wire across the poster, with a pantograph running along it as the city arrives. -->
<div
  class="wire"
  bind:clientWidth={width}
  role="progressbar"
  aria-label="Loading the city"
  aria-valuemin="0"
  aria-valuemax="100"
  aria-valuenow={percent}
  out:away|global
>
  {#if width}
    <svg {width} height={SAG + 4}><path d="M0 1 Q{width / 2} {2 * SAG + 1} {width} 1" /></svg>
    <div class="car" style="transform:translate({x}px,{y}px)">
      <svg width="44" height="40" viewBox="-22 0 44 40"><path d="M-15 1.5h30M0 2-13 20 0 38 13 20z" /></svg>
      <span>{percent}<small>%</small></span>
    </div>
  {/if}
</div>

<style>
  .wire {
    position: fixed;
    inset: 40% 0 auto;
    height: 120px;
    overflow: hidden;
    pointer-events: none;
  }

  svg {
    display: block;
    fill: none;
    stroke: #16102c;
    stroke-width: 2;
  }

  .wire > svg {
    position: absolute;
  }

  .car {
    position: absolute;
    left: -44px;
    top: 0;
    width: 88px;
    transition: transform 0.18s linear;
  }

  .car svg {
    margin: 0 auto;
    stroke-width: 2.5;
  }

  /* A timetable's numerals. */
  span {
    display: block;
    width: 62px;
    margin: -2px auto 0;
    padding: 3px 0;
    border: 1px solid #a9c4ff70;
    border-radius: 3px;
    background: #14224aee;
    color: #fdf4da;
    font: 700 20px/1.2 'Arial Narrow', 'Helvetica Neue', Helvetica, Arial, sans-serif;
    font-variant-numeric: tabular-nums;
    text-align: center;
  }

  small {
    margin-left: 2px;
    font-size: 12px;
    font-weight: 400;
  }

  @media (prefers-reduced-motion: reduce) {
    .car {
      transition: none;
    }
  }
</style>
