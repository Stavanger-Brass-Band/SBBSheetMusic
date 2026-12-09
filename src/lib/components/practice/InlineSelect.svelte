<script lang="ts">
  import { Select } from "flowbite-svelte";

  /**
   * A compact select that sits in a line of text — "[5] over [hele takten]" —
   * beside the thing it changes rather than in a form of its own. It has no
   * visible label, since the line it sits in is the label, so `label` names it
   * for a screen reader and for a pointer hovering over it.
   */
  let {
    label,
    items,
    value,
    onchange,
  }: {
    label: string;
    items: { value: string; name: string }[];
    value: string;
    onchange: (value: string) => void;
  } = $props();
</script>

<!-- One-way `value` with an explicit handler, as in the users list: a bound
     value would still be the previous one when `onchange` runs. -->
<Select
  size="sm"
  placeholder=""
  aria-label={label}
  title={label}
  class="w-auto"
  classes={{ select: "w-auto py-1.5 ps-2.5 pe-8 text-[13px] font-medium" }}
  {items}
  {value}
  onchange={(event) =>
    onchange((event.currentTarget as HTMLSelectElement).value)}
/>
