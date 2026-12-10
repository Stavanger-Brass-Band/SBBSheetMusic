<script lang="ts">
  import { Play, Square } from "@lucide/svelte";
  import { Button } from "$lib/components/ui";

  /**
   * Start/stop, and the space bar for it — on a music stand the instrument is
   * already in both hands, and a laptop's space bar is the biggest key to hit
   * with a free finger.
   */
  let {
    playing,
    disabled = false,
    size = "lg",
    listensForSpace = true,
    ontoggle,
  }: {
    playing: boolean;
    /** Nothing to play yet — an empty sequence. */
    disabled?: boolean;
    size?: "md" | "lg";
    /** Off for a second copy of the button — the phone's playback bar — so
        one press of space doesn't start and stop at once. */
    listensForSpace?: boolean;
    ontoggle: () => void;
  } = $props();

  /**
   * Space belongs to whatever has focus when that is a control — a focused
   * button already clicks on it, a select opens — so only space pressed
   * anywhere else is taken.
   */
  function onKeydown(event: KeyboardEvent) {
    if (!listensForSpace || event.key !== " " || event.repeat || disabled) {
      return;
    }
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target.closest("input, select, textarea, button, a, [role='button']")
    ) {
      return;
    }
    event.preventDefault();
    ontoggle();
  }
</script>

<svelte:window onkeydown={onKeydown} />

<!-- The space bar is offered as a tooltip rather than a line of text: it's
     only any use where there is a keyboard, and that is where there is a
     pointer to hover with. -->
<Button
  variant={playing ? "secondary" : "primary"}
  {size}
  class="transport"
  aria-keyshortcuts="Space"
  {disabled}
  title={playing ? "Stopp (mellomrom)" : "Start (mellomrom)"}
  onclick={ontoggle}
>
  {#if playing}
    <Square size={16} fill="currentColor" /> Stopp
  {:else}
    <Play size={16} fill="currentColor" /> Start
  {/if}
</Button>
