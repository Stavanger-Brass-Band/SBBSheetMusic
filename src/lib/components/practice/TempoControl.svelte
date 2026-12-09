<script lang="ts">
  import { Minus, Plus } from "@lucide/svelte";
  import { Button } from "$lib/components/ui";
  import {
    addTap,
    clampTempo,
    MAX_TEMPO,
    MIN_TEMPO,
    tempoFromTaps,
  } from "$lib/utils/rhythm";

  /**
   * The tempo, three ways: a slider to get near it, −/+ to land on the exact
   * number a part is marked with, and tapping it in for a piece whose marking
   * nobody remembers.
   */
  let {
    tempo,
    onchange,
  }: {
    tempo: number;
    onchange: (tempo: number) => void;
  } = $props();

  let taps = $state<number[]>([]);

  function tap() {
    taps = addTap(taps, performance.now());
    const tapped = tempoFromTaps(taps);
    if (tapped !== null) onchange(tapped);
  }
</script>

<div class="tempo">
  <div class="tempo__readout">
    <output class="tempo__value" for="tempo-slider" aria-live="off">
      {tempo}
    </output>
    <span class="sbb-overline tempo__unit">Slag i minuttet</span>
  </div>

  <div class="tempo__controls">
    <Button
      variant="secondary"
      iconOnly
      aria-label="Saktere"
      title="Saktere"
      disabled={tempo <= MIN_TEMPO}
      onclick={() => onchange(clampTempo(tempo - 1))}
    >
      <Minus size={16} />
    </Button>
    <!-- A native range rather than Flowbite's `Range`, whose colours are a
         fixed palette that brass isn't in; the native one takes the accent
         token directly. -->
    <input
      id="tempo-slider"
      class="tempo__slider"
      type="range"
      min={MIN_TEMPO}
      max={MAX_TEMPO}
      step="1"
      value={tempo}
      aria-label="Tempo"
      oninput={(event) => onchange(Number(event.currentTarget.value))}
    />
    <Button
      variant="secondary"
      iconOnly
      aria-label="Raskere"
      title="Raskere"
      disabled={tempo >= MAX_TEMPO}
      onclick={() => onchange(clampTempo(tempo + 1))}
    >
      <Plus size={16} />
    </Button>
    <Button
      variant="secondary"
      class="tempo__tap"
      title="Trykk i takt for å sette tempoet"
      onclick={tap}
    >
      Tapp
    </Button>
  </div>
</div>

<style>
  /* The readout in the lanes' margin, the controls over the lanes: the slider
     starts and ends where the bar does. */
  .tempo {
    display: grid;
    grid-template-columns: var(--margin-width) minmax(0, 1fr);
    column-gap: var(--margin-gap);
    row-gap: 16px;
    align-items: end;
  }
  @media (max-width: 700px) {
    .tempo {
      grid-template-columns: minmax(0, 1fr);
    }
    .tempo__readout {
      align-items: center;
    }
  }
  .tempo__readout {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .tempo__value {
    font-family: var(--font-display);
    font-weight: 600;
    font-size: 64px;
    line-height: 0.9;
    color: var(--white);
    font-variant-numeric: tabular-nums;
  }
  .tempo__unit {
    color: var(--text-muted);
  }
  .tempo__controls {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .tempo__slider {
    flex: 1;
    min-width: 0;
    accent-color: var(--accent);
    cursor: pointer;
  }
  .tempo__controls :global(.tempo__tap) {
    min-width: 64px;
  }
</style>
