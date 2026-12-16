<script lang="ts">
  /** A thumbstick that appears where the thumb lands. x and y are from its start, in CSS pixels. */
  let { left, top, x, y }: { left: number; top: number; x: number; y: number } = $props()
</script>

<div class="base" style="left:{left}px;top:{top}px"><div class="thumb" style="transform:translate({x}px,{y}px)"></div></div>

<style>
  .base {
    position: fixed;
    width: 112px;
    height: 112px;
    margin: -56px;
    border: 2px solid #ffffff60;
    border-radius: 50%;
    background: #0d0b1c40;
    pointer-events: none;
  }

  .thumb {
    width: 48px;
    height: 48px;
    margin: 32px;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 30%, #fff, #9a93b8 60%, #5b5480);
  }
</style>
