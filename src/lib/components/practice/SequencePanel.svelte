<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import { Button } from "$lib/components/ui";

  /**
   * The panel the passage is edited in — adding bars, or changing one. On a
   * wide screen a menu opening under the tile it belongs to (`position`, in
   * the bars area's own coordinates); on a phone a sheet fixed to the bottom
   * of the screen, which nothing the panel does can move — so bars can be
   * tapped in one after another without the buttons sliding away.
   *
   * Closes with "Ferdig", Escape, or (the caller's) a tap outside it.
   */
  let {
    title,
    position,
    onclose,
    element = $bindable(),
    children,
  }: {
    title: string;
    position: { left: number; top: number } | null;
    onclose: () => void;
    element?: HTMLElement;
    children: Snippet;
  } = $props();

  // The first control, not "Ferdig": opened to be used. Without scrolling to
  // it — on a phone the sheet is already in view, and a jump is what it is for
  // avoiding.
  onMount(() => {
    element
      ?.querySelector<HTMLElement>(".panel__body button, .panel__body select")
      ?.focus({ preventScroll: true });
  });

  function onKeydown(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    event.preventDefault();
    onclose();
  }
</script>

<svelte:window onkeydown={onKeydown} />

<div
  bind:this={element}
  class="panel"
  role="dialog"
  aria-label={title}
  style:--panel-left={position ? `${position.left}px` : undefined}
  style:--panel-top={position ? `${position.top}px` : undefined}
>
  <div class="panel__header">
    <span class="panel__title">{title}</span>
    <Button variant="ghost" size="sm" class="panel__done" onclick={onclose}>
      Ferdig
    </Button>
  </div>
  <div class="panel__body">
    {@render children()}
  </div>
</div>

<style>
  .panel {
    position: absolute;
    left: var(--panel-left, 0);
    top: var(--panel-top, 0);
    z-index: 30;
    width: min(380px, 100%);
    padding: 14px 18px 18px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-lg);
    background: var(--surface-hover);
    box-shadow: var(--shadow-lg);
  }
  .panel__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 12px;
  }
  .panel__title {
    font-family: var(--font-display);
    font-size: 15px;
    font-weight: 600;
    letter-spacing: 0.02em;
    color: var(--text-primary);
  }
  /* Pulled out by its padding, so "Ferdig" ends on the panel's padding edge. */
  .panel__header :global(.panel__done) {
    margin-right: -14px;
  }

  /* A phone: a sheet along the bottom of the screen, over the playback bar,
     whatever the panel's `position` says. */
  @media (max-width: 700px) {
    .panel {
      position: fixed;
      left: 0;
      right: 0;
      top: auto;
      bottom: 0;
      z-index: 60;
      width: auto;
      max-height: 70vh;
      overflow-y: auto;
      padding: 16px 18px calc(18px + env(safe-area-inset-bottom));
      border-width: 1px 0 0;
      border-radius: var(--radius-lg) var(--radius-lg) 0 0;
      box-shadow: 0 -12px 32px rgba(0, 0, 0, 0.5);
    }
  }
</style>
