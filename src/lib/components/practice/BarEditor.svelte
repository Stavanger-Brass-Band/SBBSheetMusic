<script lang="ts">
  import {
    ChevronLeft,
    ChevronRight,
    Copy,
    Plus,
    Trash2,
  } from "@lucide/svelte";
  import { Button } from "$lib/components/ui";
  import {
    beatUnitsFor,
    MAX_BEATS_PER_BAR,
    meterText,
    SEQUENCE_UNITS,
  } from "$lib/utils/meterSequence";
  import { noteValueName, type Meter } from "$lib/utils/rhythm";
  import InlineSelect from "./InlineSelect.svelte";

  /**
   * One bar, opened by tapping it: its time signature, how bars of that time
   * signature are beaten, and what can be done with it — moved, duplicated,
   * a bar added after it, or taken out.
   */
  let {
    meter,
    beatUnit,
    canMoveLeft,
    canMoveRight,
    canAdd,
    onchange,
    onbeatunit,
    onmove,
    onduplicate,
    oninsertafter,
    onremove,
  }: {
    meter: Meter;
    /** The note value bars of this time signature are beaten in. */
    beatUnit: number;
    canMoveLeft: boolean;
    canMoveRight: boolean;
    /** False once the passage is full. */
    canAdd: boolean;
    onchange: (meter: Meter) => void;
    onbeatunit: (unit: number) => void;
    onmove: (step: -1 | 1) => void;
    onduplicate: () => void;
    oninsertafter: () => void;
    onremove: () => void;
  } = $props();

  const beatItems = Array.from({ length: MAX_BEATS_PER_BAR }, (_, index) => ({
    value: String(index + 1),
    name: String(index + 1),
  }));
  const unitItems = SEQUENCE_UNITS.map((unit) => ({
    value: String(unit),
    name: String(unit),
  }));

  /** Only offered where the bar can be beaten in more than its own value. */
  let beatUnitItems = $derived(
    beatUnitsFor(meter).map((unit) => ({
      value: String(unit),
      name: noteValueName(unit),
    })),
  );
</script>

<div class="field">
  <span class="field__label">Taktart</span>
  <InlineSelect
    label="Slag i takten"
    items={beatItems}
    value={String(meter.beats)}
    onchange={(value) => onchange({ ...meter, beats: Number(value) })}
  />
  <span class="slash">/</span>
  <InlineSelect
    label="Noteverdi"
    items={unitItems}
    value={String(meter.unit)}
    onchange={(value) => onchange({ ...meter, unit: Number(value) })}
  />
</div>

<!-- For the time signature, not the one bar: in a passage mixing 3/4 and 4/8,
     every 3/4 is beaten in eighths, not just this one. -->
{#if beatUnitItems.length > 1}
  <div class="field">
    <span class="field__label">{meterText(meter)}-takter slås i</span>
    <InlineSelect
      label={`${meterText(meter)}-takter slås i`}
      items={beatUnitItems}
      value={String(beatUnit)}
      onchange={(value) => onbeatunit(Number(value))}
    />
  </div>
{/if}

<div class="actions">
  <div class="actions__move">
    <Button
      variant="secondary"
      size="sm"
      iconOnly
      aria-label="Flytt til venstre"
      title="Flytt til venstre (Alt + ←)"
      disabled={!canMoveLeft}
      onclick={() => onmove(-1)}
    >
      <ChevronLeft size={16} />
    </Button>
    <Button
      variant="secondary"
      size="sm"
      iconOnly
      aria-label="Flytt til høyre"
      title="Flytt til høyre (Alt + →)"
      disabled={!canMoveRight}
      onclick={() => onmove(1)}
    >
      <ChevronRight size={16} />
    </Button>
  </div>
  <Button variant="ghost" size="sm" disabled={!canAdd} onclick={onduplicate}>
    <Copy size={14} /> Dupliser
  </Button>
  <Button variant="ghost" size="sm" disabled={!canAdd} onclick={oninsertafter}>
    <Plus size={14} /> Legg til etter
  </Button>
  <Button variant="ghost" size="sm" class="actions__remove" onclick={onremove}>
    <Trash2 size={14} /> Fjern
  </Button>
</div>

<style>
  .field {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .field + .field {
    margin-top: 10px;
  }
  .field__label {
    margin-right: auto;
    font-size: 13px;
    color: var(--text-secondary);
  }
  .slash {
    color: var(--text-muted);
  }
  .actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 14px;
    padding-top: 14px;
    border-top: 1px solid var(--border-subtle);
  }
  .actions__move {
    display: flex;
    gap: 6px;
    margin-right: auto;
  }
  .actions :global(.actions__remove:hover:not(:disabled)) {
    color: var(--danger);
  }
</style>
