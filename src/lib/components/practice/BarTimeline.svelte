<script lang="ts">
  import type { Snippet } from "svelte";
  import { prefersReducedMotion } from "svelte/motion";
  import { Volume2, VolumeX } from "@lucide/svelte";
  import { Button } from "$lib/components/ui";
  import type { PlayPosition } from "$lib/audio/clickPlayer.svelte";
  import {
    clickKey,
    clicksInBar,
    currentClickIndex,
    subdivisionNoteKey,
    subdivisionOffsets,
    tupletName,
    type ClickKey,
    type ClickLayer,
    type Rhythm,
  } from "$lib/utils/rhythm";

  /**
   * One bar drawn to scale, laid out like a score: each lane's settings in a
   * margin on the left, the lanes stacked close on the right so the eye runs
   * straight down from a beat to the note under it. The beats are the top
   * lane; under them the tuplet (the trainer) or the subdivision (the
   * metronome). Whichever note is sounding lights up as it sounds.
   *
   * Every beat and note is also a switch: tapping it leaves that one out of
   * every bar (`mutedClicks`, `onclicktoggle`), to practise against a pulse
   * with gaps in it, or to hear one note of the kvintol on its own.
   *
   * Under a tuplet, `phrase` is written like lyrics: one syllable under each
   * note, lit with it, so "Hip-po-po-ta-mus" can be said along with the clicks.
   *
   * The margin holds one label and one line of controls per lane — snippets
   * passed in — and, when `onmutetoggle` is given, a switch to hear that lane
   * or not.
   *
   * The playhead is the only continuous motion, and it goes for a reader who
   * asked for reduced motion: the marks lighting in turn still show the rhythm.
   */
  let {
    rhythm,
    position,
    muted,
    mutedClicks,
    onmutetoggle,
    onclicktoggle,
    onunmuteall,
    phrase = [],
    pulseControls,
    tupletControls,
    subdivisionControls,
  }: {
    rhythm: Rhythm;
    position: PlayPosition | null;
    muted: Record<ClickLayer, boolean>;
    mutedClicks: ReadonlySet<ClickKey>;
    onmutetoggle?: (layer: ClickLayer) => void;
    onclicktoggle: (key: ClickKey) => void;
    onunmuteall: () => void;
    phrase?: readonly string[];
    pulseControls?: Snippet;
    tupletControls?: Snippet;
    subdivisionControls?: Snippet;
  } = $props();

  /** One tappable beat or note, as the lanes draw it. */
  interface Mark {
    key: ClickKey;
    offset: number;
    /** Its place in the lane, from 1: the beat's number, the note's count. */
    number: number;
    /** What the switch says it acts on: "slag 2", "note 3". */
    name: string;
    accent: boolean;
    lit: boolean;
    /** Left out of every bar. */
    off: boolean;
  }

  let clicks = $derived(clicksInBar(rhythm));
  let fraction = $derived(position?.fraction ?? -1);
  let isCountIn = $derived(position?.isCountIn ?? false);

  let pulseMarks = $derived.by((): Mark[] => {
    const current = currentClickIndex(clicks, "pulse", fraction);
    return clicks
      .filter((click) => click.layer === "pulse")
      .map((click) => {
        const key = clickKey("pulse", click.index);
        const off = mutedClicks.has(key) && !isCountIn;
        return {
          key,
          offset: click.offset,
          number: click.index + 1,
          name: `slag ${click.index + 1}`,
          accent: click.accent,
          lit: click.index === current && !off,
          off,
        };
      });
  });

  let tupletMarks = $derived.by((): Mark[] => {
    const current = isCountIn
      ? -1
      : currentClickIndex(clicks, "tuplet", fraction);
    return clicks
      .filter((click) => click.layer === "tuplet")
      .map((click) => {
        const key = clickKey("tuplet", click.index);
        const off = mutedClicks.has(key);
        return {
          key,
          offset: click.offset,
          number: click.index + 1,
          name: `note ${click.index + 1}`,
          accent: click.accent,
          lit: click.index === current && !off,
          off,
        };
      });
  });

  let subdivisionMarks = $derived.by((): Mark[] => {
    const offsets = subdivisionOffsets(rhythm);
    const current =
      fraction < 0
        ? -1
        : Math.min(offsets.length - 1, Math.floor(fraction * offsets.length));
    return offsets.map((offset, index) => {
      const key = subdivisionNoteKey(index, rhythm.subdivision);
      const off = mutedClicks.has(key);
      return {
        key,
        offset,
        number: index + 1,
        name: `note ${index + 1}`,
        accent: false,
        lit: index === current && !off,
        off,
      };
    });
  });

  /** A mark's position, as a percentage of the bar. */
  const at = (offset: number) => `${offset * 100}%`;
</script>

{#snippet margin(label: string, controls?: Snippet)}
  <div class="lane__margin">
    <span class="lane__label sbb-overline">{label}</span>
    {#if controls}
      <div class="lane__controls">{@render controls()}</div>
    {/if}
  </div>
{/snippet}

<!--
  At the right end of a track, on its row: the switch sits beside the lane it
  silences. A lane with nothing to switch — or a tool with no lane switches at
  all, like the metronome — keeps the slot empty, so every bar ends at the same
  place and the notes still line up down the lanes.
-->
{#snippet laneEnd(mute?: { layer: ClickLayer; name: string })}
  {#if onmutetoggle}
    {#if mute}
      <Button
        variant="ghost"
        size="sm"
        iconOnly
        class="lane__mute"
        aria-pressed={!muted[mute.layer]}
        aria-label={`Spill ${mute.name}`}
        title={muted[mute.layer] ? `Slå på ${mute.name}` : `Demp ${mute.name}`}
        onclick={() => onmutetoggle(mute.layer)}
      >
        {#if muted[mute.layer]}
          <VolumeX size={17} />
        {:else}
          <Volume2 size={17} />
        {/if}
      </Button>
    {:else}
      <span class="lane__end-space"></span>
    {/if}
  {/if}
{/snippet}

<!--
  A beat or note as a switch. The button is wider than the mark — a 3px beat
  line is no target for a finger — but never wider than the gap to the next
  mark, so neighbours in a busy lane don't cover each other.
-->
{#snippet markButton(
  mark: Mark,
  count: number,
  kind: "beat" | "note" | "small",
)}
  <button
    type="button"
    class="mark"
    style:left={at(mark.offset)}
    style:width={`min(40px, ${100 / count}%)`}
    aria-label={mark.off ? `Slå på ${mark.name}` : `Demp ${mark.name}`}
    title={mark.off ? `Slå på ${mark.name}` : `Demp ${mark.name}`}
    onclick={() => onclicktoggle(mark.key)}
  >
    {#if kind === "beat"}
      <span
        class="beat"
        class:beat--accent={mark.accent}
        class:lit={mark.lit}
        class:off={mark.off}
      >
        <b class="beat__number">{mark.number}</b>
      </span>
    {:else}
      <span
        class="note"
        class:note--accent={mark.accent}
        class:note--small={kind === "small"}
        class:lit={mark.lit}
        class:off={mark.off}
      ></span>
    {/if}
  </button>
{/snippet}

<!-- One per track, so a narrow screen — where each lane's margin stacks above
     its track — doesn't have a line cutting through the controls. -->
{#snippet playhead()}
  {#if position && !prefersReducedMotion.current}
    <span class="playhead" style:left={at(position.fraction)}></span>
  {/if}
{/snippet}

<div class="timeline">
  <div class="lane" class:muted={muted.pulse && !isCountIn}>
    {@render margin("Taktart", pulseControls)}
    <div class="lane__body">
      <div class="lane__track">
        <span class="barline barline--start"></span>
        <span class="barline barline--end"></span>
        {#each pulseMarks as mark (mark.key)}
          {@render markButton(mark, pulseMarks.length, "beat")}
        {/each}
        {@render playhead()}
      </div>
      {@render laneEnd({ layer: "pulse", name: "slagene" })}
    </div>
  </div>

  {#if rhythm.tuplet}
    <div class="lane" class:muted={muted.tuplet || isCountIn}>
      {@render margin("Oppdeling", tupletControls)}
      <div class="lane__body">
        <div class="lane__track">
          <span class="barline barline--start"></span>
          <span class="barline barline--end"></span>
          {#each tupletMarks as mark (mark.key)}
            {@render markButton(mark, tupletMarks.length, "note")}
          {/each}
          {@render playhead()}
        </div>
        {@render laneEnd({
          layer: "tuplet",
          name: `${tupletName(rhythm.tuplet.notes)}en`,
        })}
      </div>
    </div>

    {#if phrase.length}
      <div class="lane lane--phrase">
        {@render margin("Si det")}
        <div class="lane__body">
          <!-- A group shorter than the bar repeats, and its phrase with it. -->
          <div class="phrase" aria-hidden="true">
            {#each tupletMarks as mark, index (mark.key)}
              <span
                class="syllable"
                class:lit={mark.lit}
                class:off={mark.off}
                style:left={at(mark.offset)}
              >
                {phrase[index % phrase.length]}
              </span>
            {/each}
          </div>
          {@render laneEnd()}
        </div>
      </div>
    {/if}
  {:else}
    <div class="lane">
      {@render margin("Underdeling", subdivisionControls)}
      <div class="lane__body">
        <div class="lane__track">
          <span class="barline barline--start"></span>
          <span class="barline barline--end"></span>
          {#each subdivisionMarks as mark, index (index)}
            {@render markButton(mark, subdivisionMarks.length, "small")}
          {/each}
          {@render playhead()}
        </div>
        {@render laneEnd()}
      </div>
    </div>
  {/if}

  <div class="lane lane--hint">
    <div></div>
    <p class="hint">
      Trykk på et slag eller en note for å dempe akkurat den.
      {#if mutedClicks.size}
        <button type="button" class="hint__reset" onclick={onunmuteall}>
          Slå på alle
        </button>
      {/if}
    </p>
  </div>
</div>

<style>
  /* The margin's width and gap come from the tool (`--margin-width`,
     `--margin-gap`), which lines the tempo slider up with the lanes too. */
  .timeline {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .lane {
    display: grid;
    grid-template-columns: var(--margin-width) minmax(0, 1fr);
    column-gap: var(--margin-gap);
    align-items: end;
  }
  .lane__margin {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .lane__label {
    color: var(--text-muted);
  }
  .lane__controls {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  /* The track and, at its right end, the lane's mute switch or a slot as
     wide as one. */
  .lane__body {
    display: flex;
    align-items: flex-end;
    gap: 14px;
    min-width: 0;
  }
  .lane__track,
  .phrase {
    flex: 1;
    min-width: 0;
  }
  .lane__body :global(.lane__mute),
  .lane__end-space {
    flex: 0 0 34px;
    margin-bottom: 4px;
  }
  .lane__body :global(.lane__mute) {
    color: var(--text-secondary);
  }
  .lane__body :global(.lane__mute[aria-pressed="false"]) {
    color: var(--text-muted);
  }

  /* As tall as a margin's label and controls together, so a track's baseline
     sits level with the bottom of the controls beside it. */
  .lane__track {
    position: relative;
    height: 56px;
    border-bottom: 1px solid var(--border-strong);
    transition: opacity var(--dur-base);
  }
  /* A muted lane fades its marks, not its margin: the controls stay usable. */
  .lane.muted .lane__track {
    opacity: 0.35;
  }

  .lane--hint,
  .lane--phrase {
    align-items: center;
  }
  .hint {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 12px;
    margin: 0;
    font-size: 12.5px;
    color: var(--text-muted);
  }
  /* Plain text on the hint's own line: a link-like action with no box of its
     own, so nothing to push the line apart or reach past its edge. */
  .hint__reset {
    padding: 0;
    border: 0;
    background: none;
    font: inherit;
    font-weight: 600;
    color: var(--text-primary);
    cursor: pointer;
    text-decoration: underline;
    text-decoration-color: var(--border-strong);
    text-underline-offset: 3px;
    transition:
      color var(--dur-fast),
      text-decoration-color var(--dur-fast);
  }
  .hint__reset:hover {
    color: var(--accent);
    text-decoration-color: currentColor;
  }
  .hint__reset:focus-visible {
    outline: none;
    border-radius: var(--radius-xs);
    box-shadow: var(--ring-focus);
  }

  /* A phone stacks each lane's label and controls over its track, one column
     read top to bottom. They stay left, by the bar they set. */
  @media (max-width: 700px) {
    .lane {
      grid-template-columns: minmax(0, 1fr);
      row-gap: 8px;
    }
    .lane + .lane {
      margin-top: 10px;
    }
    .lane__controls {
      flex-wrap: wrap;
    }
    /*
     * One left edge for everything a phone shows: the labels and selects start
     * on the content edge, and the bar steps in by exactly a circle's radius,
     * so the first circle — and the syllable centred under it — start on that
     * same edge rather than past it. On the right, the mute icon is pulled out
     * by its button's padding so the icon itself ends on the content edge,
     * like the Tapp button above it.
     */
    .lane__track,
    .phrase {
      margin-left: 11px;
    }
    .lane__body :global(.lane__mute),
    .lane__end-space {
      margin-right: -8px;
    }
    .lane--hint > div:first-child {
      display: none;
    }
  }

  /* The switch around a mark: invisible, the full height of the track. Its
     hover and focus show on the mark inside it (below). */
  .mark {
    position: absolute;
    top: 0;
    bottom: 0;
    transform: translateX(-50%);
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }
  .mark:focus-visible {
    outline: none;
  }

  /* Centred in their switch, which is centred on the mark's offset. */
  .beat,
  .note {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
    transition:
      background var(--dur-fast),
      border-color var(--dur-fast),
      box-shadow var(--dur-fast),
      opacity var(--dur-fast),
      transform var(--dur-fast);
  }

  /* Hover and focus draw a halo that follows the mark's own shape — round
     round a circle, a rounded line round a line — rather than a tile behind
     it. */
  .mark:hover .beat,
  .mark:hover .note {
    box-shadow: 0 0 0 5px var(--border-subtle);
  }
  .mark:focus-visible .beat,
  .mark:focus-visible .note {
    box-shadow: var(--ring-focus);
  }

  /* Beats are solid lines standing on the bar's line; beat 1 the tallest and
     brightest. */
  .beat {
    bottom: 0;
    width: 6px;
    height: 32px;
    border-radius: 3px;
    background: var(--gray-500);
  }
  .beat--accent {
    height: 46px;
    background: var(--gray-300);
  }
  .beat__number {
    position: absolute;
    left: 11px;
    top: -4px;
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 600;
    color: var(--text-muted);
  }
  .mark:hover .beat {
    background: var(--gray-200);
  }
  .beat.lit {
    background: var(--accent);
  }
  .beat.lit .beat__number {
    color: var(--accent);
  }
  .beat.off {
    opacity: 0.25;
  }

  /* Notes are circles: an empty outline in the bar, filled brass while they
     sound, dashed and faded when they're left out. */
  .note {
    bottom: 9px;
    width: 22px;
    height: 22px;
    border-radius: var(--radius-full);
    border: 2.5px solid var(--gray-400);
    background: var(--surface-card);
  }
  .note--accent {
    border-color: var(--gray-200);
  }
  .note--small {
    bottom: 12px;
    width: 15px;
    height: 15px;
  }
  .mark:hover .note {
    border-color: var(--white);
  }
  .note.lit {
    background: var(--accent);
    border-color: var(--accent);
    transform: translateX(-50%) scale(1.2);
  }
  .note.off {
    border-style: dashed;
    opacity: 0.4;
  }

  /* Lyrics under the notes: level with the phrase select beside them. */
  .phrase {
    position: relative;
    height: 32px;
  }
  .syllable {
    position: absolute;
    top: 50%;
    transform: translate(-50%, -50%);
    font-size: 15px;
    font-weight: 500;
    white-space: nowrap;
    color: var(--text-secondary);
    transition:
      color var(--dur-fast),
      opacity var(--dur-fast);
  }
  .syllable.lit {
    color: var(--accent);
  }
  .syllable.off {
    opacity: 0.3;
  }

  /* The bar's two ends, drawn alike in every lane so the bar reads as a closed
     box. Each note sits exactly on its time, so beat 1 and the first note of
     the tuplet sit on the opening barline, and the gap before the closing one
     is the last note's length. */
  .barline {
    position: absolute;
    bottom: 0;
    width: 1px;
    height: 38px;
    background: var(--border-strong);
  }
  .barline--start {
    left: 0;
  }
  .barline--end {
    right: 0;
  }

  .playhead {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 2px;
    transform: translateX(-50%);
    background: var(--accent);
    opacity: 0.55;
    pointer-events: none;
  }
</style>
