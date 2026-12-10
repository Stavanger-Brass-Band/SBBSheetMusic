<script module lang="ts">
  import type { ClickKey } from "$lib/utils/rhythm";

  /** One tappable beat or note, as the timeline's lanes draw it. */
  export interface TimelineMark {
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
</script>

<script lang="ts">
  import { prefersReducedMotion } from "svelte/motion";
  import { beamCount, type Meter, type Notation } from "$lib/utils/rhythm";

  /**
   * A lane of the timeline written as notes, the way a score writes them: an
   * oval head tilted as engraved, a stem rising from its right side, beams
   * joining the stems of a group, a dot after a dotted note, and over a tuplet
   * its number — above the beam, or on a bracket where the notes take no beam
   * (five quarters under a "5").
   *
   * No box around it: notes don't sit in one on the page. Each head is drawn
   * on its own offset and stays a switch, tapped to leave that note out; the
   * beams and brackets are laid with the same percentages, so the notation
   * stays true to the timing, not just to the look.
   *
   * `large` is the metronome's: the bar is all it shows, so it is drawn big.
   * Its notes are all the same length, so it can also be `centered`: each
   * note in the middle of its own slot, the bar evenly spaced with half a slot
   * either side. The lit note shows where playback is there, so no playhead —
   * it would run half a note behind. No beat numbers over it either: the
   * beams already group the beats, and numbers there compete with a triplet's
   * "3".
   */
  let {
    meter,
    marks,
    notation,
    playheadFraction,
    ontoggle,
    large = false,
    centered = false,
  }: {
    /** Written at the start of the staff, as a part writes it. */
    meter: Meter;
    marks: readonly TimelineMark[];
    notation: Notation;
    /** Where the playhead is, 0–1, or `null` when stopped. */
    playheadFraction: number | null;
    ontoggle: (key: ClickKey) => void;
    large?: boolean;
    /** Only for marks of equal length: see the class comment. */
    centered?: boolean;
  } = $props();

  /** Where each mark is drawn: on its time, or centred in its slot. */
  let positions = $derived(
    marks.map((mark, index) =>
      centered ? (index + 0.5) / marks.length : mark.offset,
    ),
  );

  let isHollow = $derived(notation.denominator <= 2);

  /** Each group's span, from its first stem to its last. */
  let groups = $derived(
    notation.groups
      .filter((group) => group.length > 0)
      .map((group) => ({
        from: positions[group[0]] ?? 0,
        to: positions[group[group.length - 1]] ?? 0,
        size: group.length,
      })),
  );
  let beamLevels = $derived(beamCount(notation.denominator));
  /** A tuplet without beams to hang its number on gets a bracket instead. */
  let bracketed = $derived(notation.tuplet !== null && beamLevels === 0);

  const at = (offset: number) => `${offset * 100}%`;
</script>

<div class="notation" class:large style:--note-count={marks.length}>
  <!-- A one-line rhythm staff, as a percussion part writes rhythm: a line
       through the note heads, the time signature at the start, a barline at
       the end. No clef: on a phone, sixteen sixteenths need its room. -->
  <span class="staff-line" aria-hidden="true"></span>
  <span class="time-signature" aria-hidden="true">
    <b>{meter.beats}</b>
    <b>{meter.unit}</b>
  </span>
  <span class="end-barline" aria-hidden="true"></span>

  <!-- The bar itself, after the time signature: offsets 0–1 run from here to
       the end barline, so the bar's end is the barline, to scale. -->
  <div class="notes">
    {#each groups as group, index (index)}
      {#if group.size > 1}
        {#each { length: beamLevels }, level (level)}
          <span
            class="beam"
            style:left={`calc(${at(group.from)} + var(--stem-x))`}
            style:width={`calc(${(group.to - group.from) * 100}% + var(--stem-width))`}
            style:top={`calc(var(--stem-top) + ${level} * var(--beam-gap))`}
          ></span>
        {/each}
      {/if}
      {#if notation.tuplet !== null}
        {#if bracketed}
          <span
            class="bracket"
            style:left={`calc(${at(group.from)} + var(--stem-x))`}
            style:width={`calc(${(group.to - group.from) * 100}% + var(--stem-width))`}
          ></span>
        {/if}
        <span
          class="tuplet-number"
          class:on-bracket={bracketed}
          style:left={`calc(${at((group.from + group.to) / 2)} + var(--stem-x))`}
          >{notation.tuplet}</span
        >
      {/if}
    {/each}

    {#each marks as mark, index (mark.key)}
      <!-- Wider than the head — a finger needs more than the head — but never
         wider than the gap to the next note. -->
      <button
        type="button"
        class="mark"
        style:left={at(positions[index])}
        style:width={`min(var(--hit-width), ${100 / marks.length}%)`}
        aria-label={mark.off ? `Slå på ${mark.name}` : `Demp ${mark.name}`}
        title={mark.off ? `Slå på ${mark.name}` : `Demp ${mark.name}`}
        onclick={() => ontoggle(mark.key)}
      >
        <span
          class="notehead"
          class:hollow={isHollow}
          class:lit={mark.lit}
          class:off={mark.off}
        ></span>
        <span class="stem" class:lit={mark.lit} class:off={mark.off}></span>
        {#if notation.dotted}
          <span class="dot" class:lit={mark.lit} class:off={mark.off}></span>
        {/if}
      </button>
    {/each}

    {#if playheadFraction !== null && !centered && !prefersReducedMotion.current}
      <span class="playhead" style:left={at(playheadFraction)}></span>
    {/if}
  </div>
</div>

<style>
  /* Every size in one place, so `large` is only different numbers. */
  .notation {
    --head-size: 13px;
    --staff-y: 12.75px;
    --stem-width: 2px;
    --stem-top: 13px;
    --beam-height: 4px;
    --beam-gap: 6px;
    --hit-width: 40px;
    --time-signature-size: 13px;
    --ink: var(--gray-300);
    position: relative;
    flex: 1;
    min-width: 0;
    height: 56px;
  }
  /*
   * The metronome's size. Its height is the stems' length and nothing more,
   * with or without a tuplet: a triplet's "3" stands above the box, in the
   * gap over the staff, so choosing triplets doesn't move anything on the
   * page.
   */
  .notation.large {
    --head-size: 16px;
    --staff-y: 13.75px;
    --stem-width: 2.5px;
    --stem-top: 4px;
    --stem-length: 58px;
    --beam-height: 5px;
    --beam-gap: 8px;
    --hit-width: 48px;
    --time-signature-size: 16px;
    --ink: var(--gray-200);
    height: calc(var(--stem-top) + var(--stem-length));
  }
  /* On a phone the metronome's bar is drawn at the trainer's size. */
  @media (max-width: 700px) {
    .notation.large {
      --head-size: 13px;
      --staff-y: 12.75px;
      --stem-width: 2px;
      --stem-length: 48px;
      --beam-height: 4px;
      --beam-gap: 6px;
      --hit-width: 40px;
    }
  }

  /*
   * The staff. `--staff-lead` (set by the timeline, so the lyrics under a
   * staff can line up with its notes) is the room for the time signature;
   * the line is `--staff-y` up, and the note heads are centred on it.
   *
   * The end barline is as tall as the time signature's digits —
   * their ink, not their line boxes. Oswald's digits, two of them stacked at
   * line-height 1, are inked over 1.835em of their 2em; the signature is
   * nudged so that ink centres on the line, and `--signature-reach` is half
   * of it.
   */
  /*
   * A head is its size until the bar gets crowded — sixteen sixteenths, or
   * 12/8 in sixteenths, on a phone — and then shrinks to 60% of its note's
   * slot, so the notes never touch. The bar is a container so the slot can be
   * measured in CSS (`cqw` resolves against `.notation`, wherever the head
   * reads it); the rest of a note scales with its head.
   */
  .notation {
    --signature-reach: calc(var(--time-signature-size) * 0.9175);
    --head-width: min(
      var(--head-size),
      calc((100cqw - var(--staff-lead, 26px)) / var(--note-count) * 0.6)
    );
    --head-height: calc(var(--head-width) * 0.73);
    --stem-x: calc(var(--head-width) * 0.39);
    container-type: inline-size;
  }
  .notes {
    position: absolute;
    top: 0;
    bottom: 0;
    left: var(--staff-lead, 26px);
    right: 0;
  }
  .staff-line {
    position: absolute;
    left: 0;
    right: 0;
    bottom: calc(var(--staff-y) - 0.5px);
    height: 1px;
    background: var(--gray-500);
  }
  /* The time signature, its two numbers either side of the line. */
  .time-signature {
    position: absolute;
    left: 0;
    bottom: calc(var(--staff-y) - var(--time-signature-size) * 0.9655);
    display: flex;
    flex-direction: column;
    align-items: center;
    font-family: var(--font-display);
    font-size: var(--time-signature-size);
    font-weight: 600;
    line-height: 1;
    color: var(--text-secondary);
  }
  .end-barline {
    position: absolute;
    right: 0;
    bottom: calc(var(--staff-y) - var(--signature-reach));
    width: 1.5px;
    height: calc(var(--signature-reach) * 2);
    background: var(--gray-400);
  }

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

  .notehead,
  .stem,
  .dot {
    position: absolute;
    transition:
      background var(--dur-fast),
      border-color var(--dur-fast),
      box-shadow var(--dur-fast),
      opacity var(--dur-fast),
      transform var(--dur-fast);
  }
  .notehead {
    left: 50%;
    bottom: calc(var(--staff-y) - var(--head-height) / 2);
    width: var(--head-width);
    height: var(--head-height);
    border-radius: 50%;
    background: var(--ink);
    transform: translateX(-50%) rotate(-20deg);
  }
  .notehead.hollow {
    background: transparent;
    border: calc(var(--stem-width) * 0.9) solid var(--ink);
  }
  .stem {
    left: calc(50% + var(--stem-x));
    bottom: calc(var(--staff-y) - var(--head-height) * 0.05);
    top: var(--stem-top);
    width: var(--stem-width);
    background: var(--ink);
  }
  .dot {
    left: calc(50% + var(--head-width) * 0.75);
    bottom: calc(var(--staff-y) - var(--head-height) * 0.2);
    width: calc(var(--head-height) * 0.4);
    height: calc(var(--head-height) * 0.4);
    border-radius: 50%;
    background: var(--ink);
  }
  .mark:hover .notehead {
    box-shadow: 0 0 0 4px var(--border-subtle);
  }
  .mark:focus-visible .notehead {
    box-shadow: var(--ring-focus);
  }
  .notehead.lit,
  .stem.lit,
  .dot.lit {
    background: var(--accent);
  }
  .notehead.hollow.lit {
    background: transparent;
    border-color: var(--accent);
  }
  /* The note being played stands out a little, where the bar is in focus. */
  .large .notehead.lit {
    transform: translateX(-50%) rotate(-20deg) scale(1.15);
  }
  .notehead.off,
  .stem.off,
  .dot.off {
    opacity: 0.3;
  }

  .beam {
    position: absolute;
    height: var(--beam-height);
    background: var(--ink);
    pointer-events: none;
  }
  /* A tuplet bracket: a line over the stems with short hooks down at both
     ends, its number set into a gap in the middle. */
  .bracket {
    position: absolute;
    top: calc(var(--stem-top) - 10px);
    height: 6px;
    border: 1.5px solid var(--text-muted);
    border-bottom: 0;
    pointer-events: none;
  }
  .tuplet-number {
    position: absolute;
    top: calc(var(--stem-top) - 21px);
    transform: translateX(-50%);
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 600;
    font-style: italic;
    color: var(--text-muted);
    pointer-events: none;
  }
  .tuplet-number.on-bracket {
    top: calc(var(--stem-top) - 17px);
    padding: 0 4px;
    background: var(--surface-card);
  }
  .large .tuplet-number {
    font-size: 13px;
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
