<script lang="ts">
  import type { Snippet } from "svelte";
  import { Volume2, VolumeX } from "@lucide/svelte";
  import { Button } from "$lib/components/ui";
  import type { PlayPosition } from "$lib/audio/clickPlayer.svelte";
  import NotationTrack, { type TimelineMark } from "./NotationTrack.svelte";
  import {
    clickKey,
    clicksInBar,
    currentClickIndex,
    tupletName,
    subdivisionNotation,
    tupletNotation,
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
  } = $props();

  type Mark = TimelineMark;

  let clicks = $derived(clicksInBar(rhythm));
  let fraction = $derived(position?.fraction ?? -1);
  let isCountIn = $derived(position?.isCountIn ?? false);

  /**
   * The click sounding now in the beat lane — a beat, or a subdivision between
   * beats — as its key: the last one played at or before the position. Muted
   * clicks are passed over, since they don't sound; the count-in plays the
   * beats alone.
   */
  let soundingBeatKey = $derived.by((): ClickKey | null => {
    let sounding: ClickKey | null = null;
    for (const click of clicks) {
      if (click.offset > fraction) break;
      if (click.layer === "tuplet") continue;
      if (isCountIn && click.layer !== "pulse") continue;
      const key = clickKey(click.layer, click.index);
      if (!isCountIn && mutedClicks.has(key)) continue;
      sounding = key;
    }
    return sounding;
  });

  /**
   * The beat lane: the beats, and in the metronome the subdivisions between
   * them as shorter lines — the pattern of the bar in one row, each line a
   * click that can be left out.
   */
  let pulseMarks = $derived.by((): Mark[] =>
    clicks
      .filter((click) => click.layer !== "tuplet")
      .map((click) => {
        const key = clickKey(click.layer, click.index);
        const isBeat = click.layer === "pulse";
        const off = mutedClicks.has(key) && !(isBeat && isCountIn);
        return {
          key,
          offset: click.offset,
          number: click.index + 1,
          name: isBeat
            ? `slag ${click.index + 1}`
            : `underdeling ${click.index + 1}`,
          accent: click.accent,
          lit: key === soundingBeatKey,
          off,
        };
      }),
  );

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

  /** How the tuplet lane is written. */
  /** The metronome's bar as it is written, in its subdivision. */
  let barWriting = $derived(subdivisionNotation(rhythm));
  /** The trainer's top staff: the beats alone, as quarters (dotted in 6/8). */
  let beatWriting = $derived(
    subdivisionNotation({ ...rhythm, subdivision: 1 }),
  );
  let tupletWriting = $derived(
    rhythm.tuplet ? tupletNotation(rhythm, rhythm.tuplet) : null,
  );
  let playheadFraction = $derived(position ? position.fraction : null);

  /** A mark's position, as a percentage of the bar. */
  const at = (offset: number) => `${offset * 100}%`;
</script>

<!--
  The tool's one row of controls over its lanes: the time signature on the
  left, what the lanes below are filled with on the right — the metronome's
  subdivision, the trainer's tuplet. No labels: the selects say what they set.
-->
{#snippet controlsRow(start?: Snippet, end?: Snippet)}
  <div class="lane__margin">
    <div class="lane__controls">
      {@render start?.()}
      {#if end}
        <div class="lane__controls-end">{@render end()}</div>
      {/if}
    </div>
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

<div class="timeline">
  {#if rhythm.tuplet}
    <!-- The trainer: its controls in one row, then the bar as a two-voice
         rhythm score — the beats on the top staff, the tuplet under them,
         joined by a bracket as a score joins its staves — and the phrase to
         say under it all. Each staff has its speaker at the right end. -->
    <div class="lane lane--stacked lane--controls">
      {@render controlsRow(pulseControls, tupletControls)}
    </div>

    <div class="system">
      <div class="lane lane--stacked" class:muted={muted.pulse && !isCountIn}>
        <div class="lane__body">
          <NotationTrack
            meter={rhythm.meter}
            marks={pulseMarks}
            notation={beatWriting}
            {playheadFraction}
            ontoggle={onclicktoggle}
          />
          {@render laneEnd({ layer: "pulse", name: "slagene" })}
        </div>
      </div>

      <div class="lane lane--stacked" class:muted={muted.tuplet || isCountIn}>
        <div class="lane__body">
          {#if tupletWriting}
            <NotationTrack
              meter={rhythm.meter}
              marks={tupletMarks}
              notation={tupletWriting}
              {playheadFraction}
              ontoggle={onclicktoggle}
            />
          {/if}
          {@render laneEnd({
            layer: "tuplet",
            name: `${tupletName(rhythm.tuplet.notes)}en`,
          })}
        </div>
      </div>
    </div>

    {#if phrase.length}
      <div class="lane lane--stacked lane--phrase">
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
    <!-- The metronome's bar is all it shows, so it is written out as notes in
         its subdivision and given the card's whole width under its controls.
         No label: the time signature and the notes say what it is. -->
    <div class="lane lane--stacked lane--metronome">
      {@render controlsRow(pulseControls)}
      <div class="lane__body">
        <NotationTrack
          meter={rhythm.meter}
          large
          centered
          marks={pulseMarks}
          notation={barWriting}
          {playheadFraction}
          ontoggle={onclicktoggle}
        />
      </div>
    </div>
  {/if}

  <div class="lane lane--hint lane--stacked">
    <div class="lane__spacer"></div>
    <p class="hint">
      {rhythm.tuplet
        ? "Trykk på et slag eller en note for å dempe den."
        : "Trykk på en note for å dempe den."}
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
  /* `--staff-lead` is the room for a staff's time signature — just
     enough for a two-digit one (12/8) and a little air: read by
     `NotationTrack`, and by the lyrics, which line up with its notes. The
     metronome's needs less, because its first note is centred in its slot
     rather than standing on the bar's start. */
  .timeline {
    --staff-lead: 26px;
    --system-indent: 12px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  /* The trainer's two staves, joined at the left the way a score joins the
     staves of one system: a bracket the full height of the staves, which for
     a one-line staff is its time signature's — from the top of the first
     one's digits to the bottom of the last one's. The geometry mirrors
     `NotationTrack`'s small staff: 56px tall, its line 12.75px up (head
     bottom + half a head), and 13px digits reaching 0.9175em either side of
     it. */
  .system {
    --staff-height: 56px;
    --staff-line-height: 12.75px;
    --signature-reach: calc(13px * 0.9175);
    position: relative;
    display: flex;
    flex-direction: column;
    /* Room enough that a tuplet's bracket or number reads with the staff it
       stands over, not as a line between the two. */
    gap: 28px;
    padding-left: var(--system-indent);
  }
  .system::before {
    content: "";
    position: absolute;
    left: 0;
    top: calc(
      var(--staff-height) - var(--staff-line-height) - var(--signature-reach)
    );
    bottom: calc(var(--staff-line-height) - var(--signature-reach));
    width: 3px;
    border-radius: 1.5px;
    background: var(--gray-400);
  }
  .lane--metronome {
    --staff-lead: 20px;
  }
  .lane {
    display: grid;
    grid-template-columns: var(--margin-width) minmax(0, 1fr);
    column-gap: var(--margin-gap);
    align-items: end;
  }
  /* One column even on a wide screen: controls, then what they set, with
     room above the notes to let the bar stand on its own. `.lane` too, to
     outrank the phone's lane gap. */
  .lane.lane--stacked {
    grid-template-columns: minmax(0, 1fr);
    row-gap: 28px;
  }
  /* The hint is a caption to the notes, so it sits close under them. Three
     classes to outrank the phone's gap between lanes. */
  .lane.lane--hint.lane--stacked {
    margin-top: -4px;
  }
  .lane--hint.lane--stacked .hint {
    justify-content: center;
    text-align: center;
  }
  .lane--stacked > .lane__spacer {
    display: none;
  }
  .lane__margin {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .lane__controls {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  /* Pushed to the row's far end, lined up with the lanes' right edge. */
  .lane__controls-end {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
    margin-left: auto;
  }
  /* Room between the trainer's controls and the lanes they set. */
  .lane.lane--controls {
    margin-bottom: 10px;
  }
  /* The track and, at its right end, the lane's mute switch or a slot as
     wide as one. */
  .lane__body {
    display: flex;
    align-items: flex-end;
    gap: 14px;
    min-width: 0;
  }
  /* The lyrics start where the staff's notes do — after the bracket's indent
     and the time signature — so each syllable sits under its note. */
  .lane--phrase {
    padding-left: var(--system-indent);
  }
  .phrase {
    flex: 1;
    min-width: 0;
    margin-left: var(--staff-lead);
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

  /* A muted lane fades its marks, not its margin: the controls stay usable. */
  .lane.muted :global(.notation) {
    opacity: 0.35;
    transition: opacity var(--dur-base);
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
    /* The mute icon pulled out by its button's padding, so the icon itself
       ends on the content edge, like the Tapp button above it. */
    .lane__body :global(.lane__mute),
    .lane__end-space {
      margin-right: -8px;
    }
    .lane--hint > div:first-child {
      display: none;
    }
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
</style>
