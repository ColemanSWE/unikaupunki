<script lang="ts">
  /** A saucer that appears under the thumb that walks. The coffee in it runs the way you're going. x and y are from its
   * middle, in CSS pixels. */
  let { left, top, x, y }: { left: number; top: number; x: number; y: number } = $props()
</script>

<div class="saucer" style="left:{left}px;top:{top}px"><div class="coffee" style="transform:translate({x}px,{y}px)"></div></div>

<style>
  .saucer {
    position: fixed;
    box-sizing: border-box;
    width: 128px;
    height: 128px;
    margin: -64px;
    border: 3px solid #2346b8;
    border-radius: 50%;
    background: radial-gradient(circle at 50% 46%, #efe6d2 0 22px, #c9bda4 24px, #fdf8ea 27px, #f3ead6 48px, #d9cdb4 60px);
    box-shadow: 0 4px 10px #0d0b1c70, inset 0 2px 2px #ffffffc0;
    opacity: 0.9;
    pointer-events: none;
  }

  .coffee {
    width: 34px;
    height: 34px;
    margin: 44px;
    border-radius: 50%;
    background: radial-gradient(circle at 34% 28%, #a8764a, #4a2413 45%, #2a1108);
    box-shadow: 0 0 0 1px #6b3d2060;
  }
</style>
