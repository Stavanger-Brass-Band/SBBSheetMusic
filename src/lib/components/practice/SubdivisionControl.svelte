<script lang="ts">
  import InlineSelect from "./InlineSelect.svelte";
  import { capitalize } from "$lib/utils/text";
  import {
    MAX_SUBDIVISION,
    subdivisionName,
    type Rhythm,
  } from "$lib/utils/rhythm";

  /** The metronome's note value, in the underdeling lane's margin. */
  let { rhythm = $bindable() }: { rhythm: Rhythm } = $props();

  // Named as notes in the current meter, so they are rebuilt when it changes.
  let subdivisionItems = $derived(
    Array.from({ length: MAX_SUBDIVISION }, (_, index) => {
      const subdivision = index + 1;
      return {
        value: String(subdivision),
        name: capitalize(subdivisionName(rhythm.meter.unit, subdivision)),
      };
    }),
  );
</script>

<InlineSelect
  label="Underdeling"
  items={subdivisionItems}
  value={String(rhythm.subdivision)}
  onchange={(value) => (rhythm = { ...rhythm, subdivision: Number(value) })}
/>
