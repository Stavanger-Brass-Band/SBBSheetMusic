<script lang="ts">
  import BeatNotationIcon from "./BeatNotationIcon.svelte";
  import {
    subdivisionChoices,
    subdivisionName,
    type Rhythm,
  } from "$lib/utils/rhythm";
  import { capitalize } from "$lib/utils/text";

  /**
   * What the metronome fills each beat with, chosen by how one beat is
   * written — a quarter, two eighths, a triplet, four sixteenths — rather than
   * by name, which is how a musician reads it off the page. The names stay on
   * as tooltips and for screen readers.
   */
  let { rhythm = $bindable() }: { rhythm: Rhythm } = $props();

  // What this meter's beat can be split into: a dotted beat takes three or
  // six, a plain one two, three or four.
  let choices = $derived(subdivisionChoices(rhythm));
</script>

<div class="choices" role="radiogroup" aria-label="Underdeling">
  {#each choices as subdivision (subdivision)}
    {@const name = capitalize(subdivisionName(rhythm, subdivision))}
    <button
      type="button"
      class="choice"
      role="radio"
      aria-checked={rhythm.subdivision === subdivision}
      aria-label={name}
      title={name}
      onclick={() => (rhythm = { ...rhythm, subdivision })}
    >
      <BeatNotationIcon
        unit={rhythm.meter.unit}
        notesPerBeat={rhythm.notesPerBeat}
        {subdivision}
      />
    </button>
  {/each}
</div>

<style>
  /* Joined into one control, like a segmented switch: four ways to fill the
     same beat, one of them on. */
  /* Pushed to the far end of the row it shares with the time signature, so
     it lines up with the right end of the bar below it. */
  /* Every segment as wide as the widest, so the control is even however long
     its figures are. */
  .choices {
    margin-left: auto;
    display: inline-grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    overflow: hidden;
  }
  .choice {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 44px;
    height: 36px;
    padding: 0 10px;
    border: 0;
    background: var(--surface-sunken);
    color: var(--text-muted);
    cursor: pointer;
    transition:
      background var(--dur-fast),
      color var(--dur-fast);
  }
  .choice + .choice {
    border-left: 1px solid var(--border-subtle);
  }
  .choice:hover {
    color: var(--text-primary);
    background: var(--surface-hover);
  }
  .choice[aria-checked="true"] {
    color: var(--accent);
    background: var(--accent-soft);
  }
  /* Narrower on a phone, so the control stays on the time signature's row:
     equal segments are as wide as the widest figure plus this padding. */
  @media (max-width: 700px) {
    .choice {
      min-width: 40px;
      padding: 0 6px;
    }
  }
  .choice:focus-visible {
    outline: none;
    box-shadow: inset var(--ring-focus);
  }
</style>
