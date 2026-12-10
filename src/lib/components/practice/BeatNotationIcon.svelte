<script lang="ts">
  import { beamCount, subdivisionNotation } from "$lib/utils/rhythm";

  /**
   * One beat as it is written when split `subdivision` ways: a quarter, two
   * beamed eighths, a triplet, four sixteenths — or for a compound beat
   * (`notesPerBeat` 3) a dotted quarter, three eighths, six sixteenths — in
   * the note values the meter's `unit` gives. Drawn from `subdivisionNotation`, the same rules the
   * timeline writes notes by, in `currentColor` so the button decides the
   * ink.
   */
  let {
    unit,
    notesPerBeat,
    subdivision,
  }: { unit: number; notesPerBeat: number; subdivision: number } = $props();

  const SPACING = 9;
  const HEAD_Y = 21;
  const STEM_TOP = 8;
  const HEAD_RX = 3.7;

  let notation = $derived(
    subdivisionNotation({
      meter: { beats: notesPerBeat, unit },
      notesPerBeat,
      tempo: 60,
      subdivision,
      tuplet: null,
    }),
  );
  let notes = $derived(notation.groups.flat().length);
  let beams = $derived(beamCount(notation.denominator));
  let hollow = $derived(notation.denominator <= 2);
  // Room on the right for a dot.
  // A lone note's stem, flag and dot all sit to the right of its head, so its
  // box is trimmed on that side to centre the figure — values measured in
  // the browser, like the crop below.
  let width = $derived(
    notes > 1
      ? 10 + (notes - 1) * SPACING
      : notation.dotted
        ? 12.6
        : beams > 0
          ? 12.3
          : 9,
  );
  // Cropped to the notes alone — stem tops to heads — so every figure centres
  // on its notes and all the heads in a row of buttons share one baseline. A
  // triplet's "3" is drawn above the box (the svg doesn't clip) and hangs in
  // the button's padding. The margins above and below are matched to a tenth
  // of a pixel, measured in the browser.
  let top = STEM_TOP - 0.4;
  let height = $derived(HEAD_Y + 4.1 - top);

  const headX = (note: number) => 4.5 + note * SPACING;
  const stemX = (note: number) => headX(note) + HEAD_RX - 0.6;
</script>

<svg
  viewBox={`0 ${top} ${width} ${height}`}
  {width}
  {height}
  aria-hidden="true"
  class="beat-icon"
>
  {#each { length: notes }, note (note)}
    <ellipse
      cx={headX(note)}
      cy={HEAD_Y}
      rx={HEAD_RX}
      ry="2.6"
      transform={`rotate(-20 ${headX(note)} ${HEAD_Y})`}
      fill={hollow ? "none" : "currentColor"}
      stroke={hollow ? "currentColor" : "none"}
      stroke-width="1.3"
    />
    <line
      x1={stemX(note)}
      y1={HEAD_Y - 0.5}
      x2={stemX(note)}
      y2={STEM_TOP}
      stroke="currentColor"
      stroke-width="1.3"
    />
  {/each}

  {#if notes > 1}
    {#each { length: beams }, level (level)}
      <rect
        x={stemX(0) - 0.65}
        y={STEM_TOP + level * 3.2}
        width={stemX(notes - 1) - stemX(0) + 1.3}
        height="2.2"
        fill="currentColor"
      />
    {/each}
  {:else}
    <!-- A lone eighth or shorter has a flag per beam instead. -->
    {#each { length: beams }, level (level)}
      <path
        d={`M ${stemX(0)} ${STEM_TOP + level * 3.5} q 0.6 3 4.6 5.6`}
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
      />
    {/each}
  {/if}

  {#if notation.dotted}
    <circle
      cx={headX(0) + HEAD_RX + 3}
      cy={HEAD_Y - 1}
      r="1.3"
      fill="currentColor"
    />
  {/if}

  {#if notation.tuplet !== null}
    <text
      x={(stemX(0) + stemX(notes - 1)) / 2}
      y="5.5"
      text-anchor="middle"
      font-size="6.5"
      font-style="italic"
      font-weight="700"
      fill="currentColor">{notation.tuplet}</text
    >
  {/if}
</svg>

<style>
  .beat-icon {
    display: block;
    overflow: visible;
  }
</style>
