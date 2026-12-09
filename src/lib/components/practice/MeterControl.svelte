<script lang="ts">
  import InlineSelect from "./InlineSelect.svelte";
  import {
    METERS,
    meterLabel,
    withMeter,
    type Rhythm,
  } from "$lib/utils/rhythm";

  /** The time signature, in the beat lane's margin. */
  let { rhythm = $bindable() }: { rhythm: Rhythm } = $props();

  const meterItems = METERS.map((meter) => ({
    value: meterLabel(meter),
    name: meterLabel(meter),
  }));

  function selectMeter(label: string) {
    const meter = METERS.find((candidate) => meterLabel(candidate) === label);
    if (meter) rhythm = withMeter(rhythm, meter);
  }
</script>

<InlineSelect
  label="Taktart"
  items={meterItems}
  value={meterLabel(rhythm.meter)}
  onchange={selectMeter}
/>
