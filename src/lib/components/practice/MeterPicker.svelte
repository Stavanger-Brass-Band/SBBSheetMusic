<script lang="ts">
  import { Plus } from "@lucide/svelte";
  import { Button } from "$lib/components/ui";
  import {
    MAX_BEATS_PER_BAR,
    MAX_SEQUENCE_BARS,
    meterText,
    SEQUENCE_UNITS,
  } from "$lib/utils/meterSequence";
  import type { Meter } from "$lib/utils/rhythm";
  import InlineSelect from "./InlineSelect.svelte";

  /**
   * The time signatures to tap a passage in with, in the order they stand in
   * the part: the common ones and any the passage already uses, and "Annen"
   * for the rest. Each tap adds a bar; the panel stays open for the next.
   */
  let {
    choices,
    isFull,
    onpick,
  }: {
    choices: readonly Meter[];
    isFull: boolean;
    onpick: (meter: Meter) => void;
  } = $props();

  const beatItems = Array.from({ length: MAX_BEATS_PER_BAR }, (_, index) => ({
    value: String(index + 1),
    name: String(index + 1),
  }));
  const unitItems = SEQUENCE_UNITS.map((unit) => ({
    value: String(unit),
    name: String(unit),
  }));

  /** The time signature the "Annen" picker is set to. */
  let otherMeter = $state<Meter>({ beats: 5, unit: 16 });
</script>

<div class="choices">
  {#each choices as meter (meterText(meter))}
    <button
      type="button"
      class="choice"
      disabled={isFull}
      onclick={() => onpick(meter)}
    >
      {meterText(meter)}
    </button>
  {/each}
</div>

<div class="other">
  <span class="other__label">Annen</span>
  <InlineSelect
    label="Slag i takten"
    items={beatItems}
    value={String(otherMeter.beats)}
    onchange={(value) => (otherMeter = { ...otherMeter, beats: Number(value) })}
  />
  <span class="slash">/</span>
  <InlineSelect
    label="Noteverdi"
    items={unitItems}
    value={String(otherMeter.unit)}
    onchange={(value) => (otherMeter = { ...otherMeter, unit: Number(value) })}
  />
  <Button
    variant="secondary"
    size="sm"
    iconOnly
    aria-label={`Legg til ${meterText(otherMeter)}`}
    title={`Legg til ${meterText(otherMeter)}`}
    disabled={isFull}
    onclick={() => onpick(otherMeter)}
  >
    <Plus size={16} />
  </Button>
</div>

{#if isFull}
  <p class="note">Et parti kan ha opptil {MAX_SEQUENCE_BARS} takter.</p>
{/if}

<style>
  /* An even grid, so a thumb finds a time signature in the same place every
     time. */
  .choices {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(56px, 1fr));
    gap: 8px;
  }
  /* A time signature to tap in — the button reads as the meter itself. */
  .choice {
    height: 42px;
    padding: 0 8px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    background: var(--surface-sunken);
    font-family: var(--font-display);
    font-size: 16px;
    font-weight: 600;
    color: var(--text-primary);
    cursor: pointer;
    transition:
      border-color var(--dur-fast),
      background var(--dur-fast);
  }
  .choice:hover:not(:disabled) {
    border-color: var(--accent);
  }
  .choice:active:not(:disabled) {
    background: var(--accent-soft);
  }
  .choice:focus-visible {
    outline: none;
    box-shadow: var(--ring-focus);
  }
  .choice:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .other {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 14px;
    padding-top: 14px;
    border-top: 1px solid var(--border-subtle);
  }
  .other__label {
    margin-right: auto;
    font-size: 13px;
    color: var(--text-muted);
  }
  .slash {
    color: var(--text-muted);
  }
  .note {
    margin: 12px 0 0;
    font-size: 12.5px;
    color: var(--text-muted);
  }
</style>
