<script lang="ts">
  import { onDestroy } from "svelte";
  import { Minus, Plus } from "@lucide/svelte";
  import { Button } from "$lib/components/ui";
  import {
    clampTempo,
    MAX_TEMPO,
    MIN_TEMPO,
    nextRoundTempo,
  } from "$lib/utils/rhythm";

  /**
   * The playback bar's − or +. A tap moves the tempo by one; held, it moves
   * by tens to the next round tempo and keeps going until let go — getting
   * from 80 to 140 is a hold, then a tap or two to land on 138.
   */
  let {
    direction,
    tempo,
    onchange,
  }: {
    direction: 1 | -1;
    tempo: number;
    onchange: (tempo: number) => void;
  } = $props();

  /** Longer than a tap, even a deliberate one, so a tap never jumps by ten. */
  const HOLD_DELAY_MS = 450;
  const HOLD_REPEAT_MS = 300;

  let limit = $derived(direction > 0 ? MAX_TEMPO : MIN_TEMPO);
  let label = $derived(direction > 0 ? "Raskere" : "Saktere");

  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  /**
   * Set once a press has stepped by tens: letting go still fires a click,
   * which mustn't add a one on top.
   */
  let steppedByHold = false;

  function startHold(event: PointerEvent) {
    if (event.button !== 0) return;
    stopHold();
    steppedByHold = false;
    holdTimer = setTimeout(stepByHold, HOLD_DELAY_MS);
  }

  function stepByHold() {
    steppedByHold = true;
    const next = nextRoundTempo(tempo, direction);
    onchange(next);
    // At the limit the button disables itself, and a disabled button may
    // never hear the finger lift — so the repeat stops here, not there.
    holdTimer =
      next === limit ? undefined : setTimeout(stepByHold, HOLD_REPEAT_MS);
  }

  function stopHold() {
    clearTimeout(holdTimer);
    holdTimer = undefined;
  }

  function step(event: MouseEvent) {
    const releasedHold = steppedByHold;
    steppedByHold = false;
    // A keyboard's click (detail 0) is always a step of its own, even if the
    // last press was a hold released somewhere off the button.
    if (releasedHold && event.detail > 0) return;
    onchange(clampTempo(tempo + direction));
  }

  onDestroy(stopHold);
</script>

<Button
  variant="secondary"
  iconOnly
  class="tempo-step"
  aria-label={label}
  title="{label} — hold inne for ti om gangen"
  disabled={direction > 0 ? tempo >= limit : tempo <= limit}
  onpointerdown={startHold}
  onpointerup={stopHold}
  onpointerleave={stopHold}
  onpointercancel={stopHold}
  onclick={step}
>
  {#if direction > 0}
    <Plus size={16} />
  {:else}
    <Minus size={16} />
  {/if}
</Button>

<style>
  /* A held finger would otherwise start Safari's text selection or its
     callout menu on the button. */
  :global(.btn.tempo-step) {
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    user-select: none;
  }
</style>
