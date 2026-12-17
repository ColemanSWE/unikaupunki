<script lang="ts">
  /** Sound, volume and Reset, as the face of a pocket radio the metro never sold. Always in the same corner. */
  let {
    sound,
    volume = $bindable(),
    onsound,
    onvolume,
    onreset,
  }: {
    sound: 'off' | 'on' | 'muted'
    volume: number
    onsound: () => void
    onvolume: () => void
    onreset: () => void
  } = $props()

  /** After a click, not a key press, so the keys go back to walking. */
  const letGo = (e: MouseEvent) => e.detail > 0 && (e.currentTarget as HTMLElement).blur()
</script>

<section class="radio" aria-label="Sound and reset">
  <button class="key" class:down={sound === 'on'} aria-keyshortcuts="M" onclick={(e) => (letGo(e), onsound())}>
    {sound === 'off' ? 'Enable sound' : sound === 'on' ? 'Mute' : 'Unmute'}
  </button>
  <div class="grille" class:lit={sound === 'on'} aria-hidden="true"></div>
  <div class="dial" style="--volume:{volume}">
    <input
      type="range"
      aria-label="Volume"
      min="0"
      max="1"
      step="0.05"
      bind:value={volume}
      oninput={onvolume}
      onpointerup={(e) => e.currentTarget.blur()}
    />
  </div>
  <div class="well">
    <button class="key" onclick={(e) => (letGo(e), onreset())}>
      <!-- The loop where a tram turns round at the end of the line. -->
      <svg viewBox="0 0 20 16" aria-hidden="true"><path d="M1 14h8a6 6 0 1 0-6-6M0.5 5.5 3 8.5 6 6" /></svg>
      Reset
    </button>
  </div>
</section>

<style>
  .radio {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px 10px;
    border: 1px solid;
    border-color: #a9c4ff70 #0a102480 #0a1024a0 #a9c4ff50;
    border-radius: 9px;
    background: linear-gradient(#6f8fd040, #0000 30%), linear-gradient(#223a70e0, #0f1a3ae8);
    box-shadow: 0 3px 10px #0d0b1c60, inset 0 0 14px #0a102480;
    pointer-events: auto;
  }

  .key {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    box-sizing: border-box;
    min-width: 112px;
    height: 44px;
    padding: 0 12px;
    border: 1px solid #fffdf2;
    border-radius: 5px;
    background: linear-gradient(#fffaea, #e6dabb);
    box-shadow: 0 4px 0 #9c8f70, 0 5px 5px #050a1cb0;
    color: #2b2440;
    font: inherit;
    white-space: nowrap;
    cursor: pointer;
    transform: translateY(-2px);
  }

  .key.down,
  .key:active {
    background: linear-gradient(#e9dfc4, #f3e9cf);
    box-shadow: 0 1px 0 #9c8f70, 0 1px 2px #050a1cb0;
    transform: translateY(1px);
  }

  .key:focus-visible,
  input:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 3px;
  }

  .grille {
    position: relative;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: radial-gradient(circle, #050a1c 1.6px, #0000 2px) 0 0 / 6.67px 6.67px, #2c4684;
    box-shadow: inset 0 1px 3px #050a1c, 0 1px 0 #a9c4ff40;
  }

  .grille::after {
    content: '';
    position: absolute;
    left: calc(50% - 4px);
    top: calc(50% - 4px);
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #3b2b2b;
    box-shadow: 0 0 0 2px #14224a;
    transition: background 0.2s, box-shadow 0.2s;
  }

  .grille.lit::after {
    background: #ffd9a0;
    box-shadow: 0 0 0 2px #14224a, 0 0 12px 5px #ff9d4590;
  }

  .dial {
    position: relative;
    width: 138px;
    height: 44px;
    border-radius: 4px;
    /* Ticks every tenth, and taller ones at both ends and the middle. The thumb is 16 wide, so they start 8 in. */
    background:
      repeating-linear-gradient(90deg, #f6ebcf 0 1px, #0000 1px 60.5px) 8px 5px / 122px 12px no-repeat,
      repeating-linear-gradient(90deg, #f6ebcfa0 0 1px, #0000 1px 12.1px) 8px 5px / 122px 7px no-repeat,
      linear-gradient(#0b1430, #16244c);
    box-shadow: inset 0 1px 4px #050a1c, 0 1px 0 #a9c4ff40;
  }

  .dial::after {
    content: '';
    position: absolute;
    left: calc(8px + var(--volume) * (100% - 16px) - 0.75px);
    top: 3px;
    width: 1.5px;
    height: 24px;
    background: #ff7a3c;
    pointer-events: none;
  }

  input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    appearance: none;
    background: none;
    cursor: pointer;
    touch-action: none;
  }

  input::-webkit-slider-runnable-track {
    height: 44px;
  }

  input::-moz-range-track {
    height: 44px;
    background: none;
  }

  input::-webkit-slider-thumb {
    width: 16px;
    height: 18px;
    margin-top: 23px;
    appearance: none;
    border: 1px solid;
    border-color: #fff #6a7390 #4a5270 #fff;
    border-radius: 2px;
    background: linear-gradient(90deg, #8e98b4, #f7f9ff 45%, #8e98b4);
  }

  input::-moz-range-thumb {
    box-sizing: border-box;
    width: 16px;
    height: 18px;
    border: 1px solid;
    border-color: #fff #6a7390 #4a5270 #fff;
    border-radius: 2px;
    background: linear-gradient(90deg, #8e98b4, #f7f9ff 45%, #8e98b4);
    transform: translateY(10px);
  }

  /* A thumb's width from the volume. */
  .well {
    margin-left: 36px;
    padding: 5px 4px 3px;
    border-radius: 7px;
    background: #080e22;
    box-shadow: inset 0 2px 5px #000, 0 1px 0 #a9c4ff40;
  }

  .well .key {
    min-width: 0;
    box-shadow: 0 3px 0 #9c8f70;
  }

  svg {
    width: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
  }

  @media (max-width: 640px) {
    .radio {
      flex-wrap: wrap;
      justify-content: flex-end;
      width: 160px;
      gap: 6px;
      padding: 8px 8px 8px;
    }

    .key {
      min-width: 112px;
      padding: 0 8px;
    }

    .dial {
      width: 160px;
      /* 144 between the ends. */
      background-size: 145px 12px, 145px 7px, auto;
      background-image:
        repeating-linear-gradient(90deg, #f6ebcf 0 1px, #0000 1px 72px),
        repeating-linear-gradient(90deg, #f6ebcfa0 0 1px, #0000 1px 14.4px),
        linear-gradient(#0b1430, #16244c);
    }

    .well {
      margin: 32px 0 0;
    }
  }

  /* The narrowest phones lose the speaker, and the sound key goes between the volume and Reset, to keep it short. */
  @media (max-width: 370px) {
    .radio {
      width: 114px;
    }

    .grille {
      display: none;
    }

    .well {
      order: 1;
      margin-top: 8px;
    }

    .dial {
      order: -1;
      width: 114px;
      background-size: 99px 12px, 99px 7px, auto;
      background-image:
        repeating-linear-gradient(90deg, #f6ebcf 0 1px, #0000 1px 49px),
        repeating-linear-gradient(90deg, #f6ebcfa0 0 1px, #0000 1px 9.8px),
        linear-gradient(#0b1430, #16244c);
    }
  }
</style>
