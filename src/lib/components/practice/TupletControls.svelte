<script lang="ts">
  import InlineSelect from "./InlineSelect.svelte";
  import { capitalize } from "$lib/utils/text";
  import {
    beatsInBar,
    MAX_TUPLET_NOTES,
    MIN_TUPLET_NOTES,
    tupletName,
    tupletSpans,
    type Rhythm,
    type Tuplet,
  } from "$lib/utils/rhythm";

  /**
   * The tuplet, in its lane's margin: "[Kvintol (5)] [over 3 slag]". Chosen by
   * name, as it's spoken of, with the count beside it for the reader who knows
   * it only as the number printed over the bracket.
   */
  let {
    rhythm = $bindable(),
    tuplet,
  }: {
    rhythm: Rhythm;
    tuplet: Tuplet;
  } = $props();

  const noteItems = Array.from(
    { length: MAX_TUPLET_NOTES - MIN_TUPLET_NOTES + 1 },
    (_, index) => {
      const notes = MIN_TUPLET_NOTES + index;
      return {
        value: String(notes),
        name: `${capitalize(tupletName(notes))} (${notes})`,
      };
    },
  );

  let spanItems = $derived(
    tupletSpans(beatsInBar(rhythm)).map((span) => ({
      value: String(span),
      name: `over ${span} slag`,
    })),
  );

  function setTuplet(change: Partial<Tuplet>) {
    rhythm = { ...rhythm, tuplet: { ...tuplet, ...change } };
  }
</script>

<InlineSelect
  label="Oppdeling"
  items={noteItems}
  value={String(tuplet.notes)}
  onchange={(value) => setTuplet({ notes: Number(value) })}
/>
<InlineSelect
  label="Fordelt over"
  items={spanItems}
  value={String(tuplet.spanBeats)}
  onchange={(value) => setTuplet({ spanBeats: Number(value) })}
/>
