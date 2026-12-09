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
    ontoggle,
  }: {
    playing: boolean;
    ontoggle: () => void;
  } = $props();

  /**
   * Space belongs to whatever has focus when that is a control — a focused
   * button already clicks on it, a select opens — so only space pressed
   * anywhere else is taken.
   */
  function onKeydown(event: KeyboardEvent) {
    if (event.key !== " " || event.repeat) return;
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
  size="lg"
  class="transport"
  aria-keyshortcuts="Space"
  title={playing ? "Stopp (mellomrom)" : "Start (mellomrom)"}
  onclick={ontoggle}
>
  {#if playing}
    <Square size={16} fill="currentColor" /> Stopp
  {:else}
    <Play size={16} fill="currentColor" /> Start
  {/if}
</Button>
