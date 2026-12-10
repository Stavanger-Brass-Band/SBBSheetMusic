<script lang="ts">
  import { onDestroy, tick } from "svelte";
  import { Plus, X } from "@lucide/svelte";
  import type { PlayPosition } from "$lib/audio/clickPlayer.svelte";
  import { barLengthInSixteenths, meterText } from "$lib/utils/meterSequence";
  import { dropSpot, type DropSpot, type TileBox } from "$lib/utils/reorder";
  import type { Meter } from "$lib/utils/rhythm";
  import type { SequencePanelState } from "./SequenceTool.svelte";

  /**
   * The passage as a line of score: one tile per bar, numbered as the part
   * numbers them, its time signature printed the way the part prints it, and
   * as wide as the bar is long — so a 3/16 among 3/8s looks as short as it
   * feels. The bar being played lights up, and the beat within it.
   *
   * Tapping a tile opens that bar's panel; the "+" tile after the last bar
   * opens the time signatures to add with. While bars are being added
   * somewhere else than the end, a brass line marks where the next one goes.
   * Whichever of these the open panel belongs to carries `data-panel-anchor`,
   * for the panel to open under it. A bar is moved by dragging it (on a touch
   * screen, holding it first) or with Alt + ← / →; its × removes it — on
   * hover, and always on the open bar, since a touch screen has no hover.
   *
   * Pointer events rather than HTML5 drag-and-drop, which never fires on touch
   * — the same reason `SetOrderList` uses them.
   */
  let {
    bars,
    beatCounts,
    panel,
    position,
    onselect,
    onadd,
    onmove,
    onremove,
  }: {
    bars: readonly Meter[];
    /** Clicks per bar — more than its beats where it is beaten in a smaller
        note value, as a 3/4 beaten in eighths has six. */
    beatCounts: readonly number[];
    /** What the editing panel is open on, if anything. */
    panel: SequencePanelState;
    position: PlayPosition | null;
    onselect: (index: number) => void;
    /** The "+" tile: add bars at the end. */
    onadd: () => void;
    /** Move the bar at `from` to `to` (`splice` semantics, as `moveItem`). */
    onmove: (from: number, to: number) => void;
    onremove: (index: number) => void;
  } = $props();

  /** A mouse drag starts once the pointer has moved this far — so a click is
      still a click. */
  const DRAG_START_PX = 6;
  /** A finger must rest this long before it picks a bar up; moving sooner is a
      scroll, and the page scrolls. */
  const LONG_PRESS_MS = 350;
  const SCROLL_SLOP_PX = 8;

  let selectedIndex = $derived(panel?.kind === "bar" ? panel.index : null);
  /** Where bars being added go, when that isn't the end. */
  let insertAt = $derived(
    panel?.kind === "add" && panel.at < bars.length ? panel.at : null,
  );
  let addingAtEnd = $derived(panel?.kind === "add" && panel.at >= bars.length);

  let playingIndex = $derived(
    position && !position.isCountIn ? position.sequenceIndex : -1,
  );
  let playingBeat = $derived(
    position && playingIndex >= 0
      ? Math.floor(position.fraction * beatCounts[playingIndex])
      : -1,
  );

  let stripElement = $state<HTMLOListElement>();

  interface Drag {
    from: number;
    x: number;
    y: number;
    spot: DropSpot | null;
  }
  let drag = $state<Drag | null>(null);
  /** The tiles' boxes, measured as the drag starts: nothing reflows during it. */
  let boxes: TileBox[] = [];
  let stripBox: TileBox = { left: 0, top: 0, right: 0, bottom: 0 };

  /** The insertion line, in the strip's own coordinates. */
  let marker = $derived.by(() => {
    if (!drag?.spot) return null;
    const box = boxes[drag.spot.anchor];
    // Centred in the 6px gap beside the tile.
    const x = drag.spot.edge === "left" ? box.left - 4 : box.right + 2;
    return {
      left: x - stripBox.left,
      top: box.top - stripBox.top,
      height: box.bottom - box.top,
    };
  });

  /**
   * The click that ends a drag isn't a selection. Cleared on the next task, in
   * case that click lands elsewhere and never reaches a tile.
   */
  let swallowNextClick = false;
  let stopListening: (() => void) | null = null;
  onDestroy(() => stopListening?.());

  function preventScroll(event: TouchEvent) {
    event.preventDefault();
  }

  function startPress(event: PointerEvent, index: number) {
    if (event.button !== 0 || bars.length < 2) return;
    const isTouch = event.pointerType !== "mouse";
    const startX = event.clientX;
    const startY = event.clientY;
    let lastX = startX;
    let lastY = startY;
    let pressTimer: ReturnType<typeof setTimeout> | undefined;

    const begin = () => {
      const tiles =
        stripElement?.querySelectorAll<HTMLElement>(".strip__item") ?? [];
      boxes = [...tiles].map((tile) => tile.getBoundingClientRect());
      stripBox = stripElement!.getBoundingClientRect();
      drag = { from: index, x: lastX, y: lastY, spot: null };
      follow(lastX, lastY);
      // Held: the finger now drags the bar, so the page must not scroll.
      if (isTouch) {
        window.addEventListener("touchmove", preventScroll, { passive: false });
      }
    };

    const follow = (x: number, y: number) => {
      if (!drag) return;
      drag.x = x;
      drag.y = y;
      drag.spot = dropSpot(boxes, x, y);
    };

    const onPointerMove = (moveEvent: PointerEvent) => {
      lastX = moveEvent.clientX;
      lastY = moveEvent.clientY;
      if (drag) {
        follow(lastX, lastY);
        return;
      }
      const moved = Math.hypot(lastX - startX, lastY - startY);
      if (isTouch) {
        if (moved > SCROLL_SLOP_PX) stop();
      } else if (moved > DRAG_START_PX) {
        begin();
      }
    };

    const onPointerUp = () => {
      if (drag) {
        const spot = drag.spot;
        if (spot) {
          const to = spot.index > index ? spot.index - 1 : spot.index;
          if (to !== index) onmove(index, to);
        }
        swallowNextClick = true;
        setTimeout(() => (swallowNextClick = false));
      }
      stop();
    };

    const stop = () => {
      clearTimeout(pressTimer);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("touchmove", preventScroll);
      drag = null;
      stopListening = null;
    };

    stopListening?.();
    stopListening = stop;
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", stop);
    if (isTouch) pressTimer = setTimeout(begin, LONG_PRESS_MS);
  }

  function select(index: number) {
    if (swallowNextClick) return;
    onselect(index);
  }

  /** Alt + ← / → moves the focused bar one place, and focus goes with it. */
  async function onKeydown(event: KeyboardEvent, index: number) {
    if (!event.altKey) return;
    const step =
      event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    const to = index + step;
    if (step === 0 || to < 0 || to >= bars.length) return;
    event.preventDefault();
    onmove(index, to);
    await tick();
    stripElement?.querySelectorAll<HTMLButtonElement>(".bar")[to]?.focus();
  }
</script>

<ol
  class="strip"
  class:dragging={drag !== null}
  aria-label="Takter"
  bind:this={stripElement}
>
  {#each bars as meter, index (index)}
    {@const isPlaying = index === playingIndex}
    {#if index === insertAt}
      <li class="strip__insert" aria-hidden="true" data-panel-anchor></li>
    {/if}
    <li
      class="strip__item"
      class:selected={index === selectedIndex}
      class:lifted={drag?.from === index}
      style:--length={barLengthInSixteenths(meter)}
      data-panel-anchor={index === selectedIndex ? "" : undefined}
    >
      <button
        type="button"
        class="bar"
        class:selected={index === selectedIndex}
        class:playing={isPlaying}
        aria-pressed={index === selectedIndex}
        aria-label={`Takt ${index + 1}, ${meterText(meter)}`}
        aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
        onpointerdown={(event) => startPress(event, index)}
        onclick={() => select(index)}
        onkeydown={(event) => onKeydown(event, index)}
      >
        <span class="bar__number">{index + 1}</span>
        <span class="bar__meter" aria-hidden="true">
          <b>{meter.beats}</b>
          <b>{meter.unit}</b>
        </span>
        <span class="bar__beats" aria-hidden="true">
          {#each { length: beatCounts[index] }, beat (beat)}
            <i
              class:accent={beat === 0}
              class:lit={isPlaying && beat === playingBeat}
            ></i>
          {/each}
        </span>
      </button>
      <button
        type="button"
        class="bar__remove"
        aria-label={`Fjern takt ${index + 1}`}
        title={`Fjern takt ${index + 1}`}
        onclick={() => onremove(index)}
      >
        <X size={12} strokeWidth={2.5} />
      </button>
    </li>
  {/each}
  <!-- Where the next bar goes at the end: tapping it opens the time
       signatures. With no bars yet it is the empty state, the whole row wide
       and saying what it does. -->
  <li
    class="strip__add"
    class:empty={bars.length === 0}
    data-panel-anchor={addingAtEnd ? "" : undefined}
  >
    <button
      type="button"
      class="add"
      class:open={addingAtEnd}
      aria-label={bars.length ? "Legg til takter" : undefined}
      title={bars.length ? "Legg til takter" : undefined}
      aria-expanded={addingAtEnd}
      onclick={onadd}
    >
      <Plus size={26} strokeWidth={1.75} />
      {#if bars.length === 0}
        <span class="add__label">Legg til første takt</span>
      {/if}
    </button>
  </li>
  <!-- Takes up the last row's spare width, so that row isn't stretched. -->
  <li class="strip__rest" aria-hidden="true"></li>

  {#if marker}
    <li
      class="strip__marker"
      aria-hidden="true"
      style:left={`${marker.left}px`}
      style:top={`${marker.top}px`}
      style:height={`${marker.height}px`}
    ></li>
  {/if}
</ol>

<!-- The bar's time signature follows the pointer, so it's clear what is being
     carried while the tile itself stays put. -->
{#if drag}
  <div
    class="carried"
    aria-hidden="true"
    style:left={`${drag.x + 14}px`}
    style:top={`${drag.y + 14}px`}
  >
    {meterText(bars[drag.from])}
  </div>
{/if}

<style>
  /* Bars wrap onto new lines like systems on a page. A sixteenth is the unit
     the widths are drawn in, large enough that 3/16, 2/8 and 3/8 come out
     visibly different; the floor only keeps the shortest bars wide enough for
     their number and time signature. */
  .strip {
    --sixteenth: 16px;
    --shortest: 48px;
    position: relative;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  /* Each row is justified like a system in a score: the spare width is
     shared out in proportion to each bar's length, so the rows end flush and
     the bars keep their proportions. */
  /* Room for the × in the corner without it covering the bar number. */
  .strip__item {
    position: relative;
    flex: var(--length) 1
      max(var(--shortest), calc(var(--sixteenth) * var(--length)));
  }
  .strip__rest {
    flex: 1000 1 0;
  }

  .bar {
    position: relative;
    /* Holding a bar to drag it mustn't select its text or open the
       long-press menu. */
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 100%;
    height: 92px;
    padding: 8px 6px 10px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    background: var(--surface-sunken);
    color: var(--text-primary);
    cursor: pointer;
    transition:
      border-color var(--dur-fast),
      background var(--dur-fast),
      box-shadow var(--dur-fast);
  }
  .bar:hover {
    border-color: var(--gray-400);
  }
  .bar:focus-visible {
    outline: none;
    box-shadow: var(--ring-focus);
  }
  .bar.selected {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .bar.playing {
    background: var(--accent-soft);
  }

  .bar__number {
    align-self: flex-start;
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 600;
    line-height: 1;
    color: var(--text-muted);
  }
  .bar.playing .bar__number {
    color: var(--accent);
  }

  /* Printed as a time signature: the numbers stacked, as in the part. */
  .bar__meter {
    display: flex;
    flex-direction: column;
    align-items: center;
    margin-top: 2px;
    font-family: var(--font-display);
    font-weight: 600;
    font-size: 20px;
    line-height: 0.95;
  }

  .bar__beats {
    display: flex;
    justify-content: space-around;
    align-items: flex-end;
    width: 100%;
    height: 12px;
    margin-top: auto;
  }
  .bar__beats i {
    width: 3px;
    height: 8px;
    border-radius: 2px;
    background: var(--gray-500);
    transition: background var(--dur-fast);
  }
  .bar__beats i.accent {
    height: 12px;
    background: var(--gray-300);
  }
  .bar__beats i.lit {
    background: var(--accent);
  }

  /* Removing a bar: a small × badge on its top-right corner — on the corner
     rather than inside, so even the narrowest bar keeps its time signature in
     view. There on hover and always on the selected bar, since a phone has no
     hover; hidden, not merely transparent, so an unseen × can't be tapped. */
  .bar__remove {
    position: absolute;
    z-index: 1;
    top: -7px;
    right: -7px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-full);
    background: var(--surface-hover);
    color: var(--text-secondary);
    cursor: pointer;
    visibility: hidden;
  }
  @media (hover: hover) {
    .strip__item:hover .bar__remove {
      visibility: visible;
    }
  }
  .strip__item.selected .bar__remove {
    visibility: visible;
  }
  .bar__remove:hover {
    background: var(--danger-soft);
    color: var(--danger);
  }
  .bar__remove:focus-visible {
    outline: none;
    box-shadow: var(--ring-focus);
  }

  /* While dragging: the carried bar fades where it stood, nothing else offers
     a ×, and a brass line shows where it will land. */
  .strip.dragging {
    cursor: grabbing;
  }
  .strip.dragging .bar {
    cursor: grabbing;
  }
  .strip.dragging .bar__remove {
    visibility: hidden;
  }
  .strip__item.lifted .bar {
    opacity: 0.35;
  }
  .strip__marker {
    position: absolute;
    width: 2px;
    border-radius: 1px;
    background: var(--accent);
    pointer-events: none;
  }
  .carried {
    position: fixed;
    z-index: 60;
    padding: 4px 10px;
    border-radius: var(--radius-sm);
    background: var(--accent);
    color: var(--accent-on);
    font-family: var(--font-display);
    font-size: 15px;
    font-weight: 600;
    box-shadow: var(--shadow-md);
    pointer-events: none;
  }

  /* Last, so it overrides the rules above at equal specificity. */
  /* A phone gets compact tiles on a smaller scale — a long passage is then
     a few rows rather than a screen of them. */
  @media (max-width: 700px) {
    .strip {
      --sixteenth: 9px;
      --shortest: 34px;
      gap: 5px;
    }
    .bar {
      height: 66px;
      padding: 6px 4px 7px;
    }
    .bar__number {
      font-size: 9.5px;
    }
    .bar__meter {
      font-size: 16px;
    }
    .bar__beats {
      height: 9px;
    }
    .bar__beats i {
      width: 2px;
      height: 6px;
    }
    .bar__beats i.accent {
      height: 9px;
    }
  }

  /* The "+" tile: as tall as a bar, as narrow as the shortest, dashed so it
     reads as a place for a bar rather than one. */
  .strip__add {
    flex: 0 0 var(--shortest);
  }
  .strip__add.empty {
    flex: 1 1 100%;
  }
  .add {
    display: flex;
    flex-direction: column;
    gap: 6px;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 92px;
    border: 1px dashed var(--border-strong);
    border-radius: var(--radius-sm);
    background: none;
    color: var(--text-muted);
    cursor: pointer;
    transition:
      border-color var(--dur-fast),
      color var(--dur-fast),
      background var(--dur-fast);
  }
  .add:hover,
  .add.open {
    border-color: var(--accent);
    color: var(--accent);
  }
  .add.open {
    background: var(--accent-soft);
  }
  .add:focus-visible {
    outline: none;
    box-shadow: var(--ring-focus);
  }
  .add__label {
    font-size: 13px;
    font-weight: 500;
  }
  /* Where bars being added in mid-passage go: a brass line in the gap. */
  .strip__insert {
    flex: 0 0 3px;
    align-self: stretch;
    border-radius: 2px;
    background: var(--accent);
  }
  /* The empty state keeps a bar's full height on a phone too: it is all
     there is to tap. */
  @media (max-width: 700px) {
    .add {
      height: 66px;
    }
    .empty .add {
      height: 92px;
    }
  }
</style>
