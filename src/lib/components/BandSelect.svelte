<script lang="ts">
  import { Label, Select } from "flowbite-svelte";
  import type { BandChoice } from "$lib/types";

  /**
   * Which band someone joins, for the dialogs that add a person to one. Shown
   * only by callers with more than one band to offer — with one, the band is
   * a given and the app doesn't mention it.
   */
  let {
    id,
    bands,
    value = $bindable(),
  }: { id: string; bands: BandChoice[]; value: string } = $props();

  let items = $derived(
    bands.map((band) => ({ value: band.id, name: band.name })),
  );
</script>

<div>
  <Label for={id} class="mb-2">Korps</Label>
  <!-- One-way `value` with an explicit handler, as the users list's filters:
       Flowbite's own binding runs after the spread that carries `onchange`. -->
  <Select
    {id}
    {items}
    {value}
    placeholder=""
    onchange={(event) =>
      (value = (event.currentTarget as HTMLSelectElement).value)}
  />
</div>
