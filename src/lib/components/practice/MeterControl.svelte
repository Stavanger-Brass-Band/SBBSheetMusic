<script lang="ts">
  import InlineSelect from "./InlineSelect.svelte";
  import {
    meterLabel,
    withMeter,
    type Meter,
    type Rhythm,
  } from "$lib/utils/rhythm";

  /** The time signature, in the beat lane's margin, from the tool's own list. */
  let {
    rhythm = $bindable(),
    meters,
  }: { rhythm: Rhythm; meters: readonly Meter[] } = $props();

  let meterItems = $derived(
    meters.map((meter) => ({
      value: meterLabel(meter),
      name: meterLabel(meter),
    })),
  );

  function selectMeter(label: string) {
    const meter = meters.find((candidate) => meterLabel(candidate) === label);
    if (meter) rhythm = withMeter(rhythm, meter);
  }
</script>

<InlineSelect
  label="Taktart"
  items={meterItems}
  value={meterLabel(rhythm.meter)}
  onchange={selectMeter}
/>
