<script lang="ts">
  import type { Snippet } from "svelte";
  import { Toggle } from "flowbite-svelte";

  /**
   * A switch in a practice tool's bottom row — Inntelling, Gjenta. `active`
   * lights its label while the thing it switches is happening, so the switch
   * explains what is heard: the quiet bar is the count-in.
   */
  let {
    checked,
    onchange,
    active = false,
    children,
  }: {
    checked: boolean;
    onchange: () => void;
    active?: boolean;
    children: Snippet;
  } = $props();
</script>

<div class="practice-toggle" class:active>
  <Toggle {checked} {onchange}>{@render children()}</Toggle>
</div>

<style>
  .practice-toggle :global(label) {
    gap: 10px;
    font-size: 14px;
    color: var(--text-secondary);
    transition: color var(--dur-fast);
  }
  .practice-toggle.active :global(label) {
    color: var(--accent);
  }
</style>
