<script lang="ts">
  /** What E would do to the thing you're looking at, under the middle of the view. */
  let { text, note }: { text: string; note?: string } = $props()
</script>

<p><kbd>E</kbd><span>{text}{#if note}<small>{note}</small>{/if}</span></p>

<style>
  p {
    position: fixed;
    left: 50%;
    top: 60%;
    display: flex;
    align-items: center;
    gap: 10px;
    width: max-content;
    margin: 0;
    padding: 7px 14px 7px 8px;
    border-radius: 6px;
    background: #14224ae0;
    box-shadow: 0 2px 8px #0d0b1c70;
    color: #fdf4da;
    font-size: 16px;
    line-height: 1.2;
    transform: translateX(-50%);
    pointer-events: none;
  }

  /* The same ivory as the radio's keys. */
  kbd {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border-radius: 5px;
    background: linear-gradient(#fffaea, #e6dabb);
    box-shadow: 0 3px 0 #9c8f70;
    color: #2b2440;
    font: inherit;
    font-weight: 700;
    transform: translateY(-1px);
  }

  small {
    display: block;
    font-size: 13px;
    opacity: 0.8;
  }
</style>
