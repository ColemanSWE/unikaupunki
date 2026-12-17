<script lang="ts">
  import type { Rect } from '../scene/view'

  /** Two corners of a viewfinder, round whatever would move if you played it now. */
  let { left, top, right, bottom }: Rect = $props()
</script>

<div style="left:{left}px;top:{top}px;width:{right - left}px;height:{bottom - top}px"></div>

<style>
  div {
    position: fixed;
    margin: -12px;
    padding: 12px;
    pointer-events: none;
    filter: drop-shadow(0 0 1px #0d0b1c) drop-shadow(0 1px 1px #0d0b1ca0);
  }

  div::before,
  div::after {
    content: '';
    position: absolute;
    width: 16px;
    height: 16px;
    border: solid #fff;
  }

  div::before {
    left: 0;
    top: 0;
    border-width: 3px 0 0 3px;
  }

  div::after {
    right: 0;
    bottom: 0;
    border-width: 0 3px 3px 0;
  }
</style>
