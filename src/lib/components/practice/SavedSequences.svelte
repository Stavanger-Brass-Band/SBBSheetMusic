<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { Save, X } from "@lucide/svelte";
  import { Input } from "flowbite-svelte";
  import { Button } from "$lib/components/ui";
  import ConfirmDialog from "$lib/components/ConfirmDialog.svelte";
  import { savedSequences } from "$lib/stores/savedSequences.svelte";
  import { readBarsParam } from "$lib/utils/meterSequence";
  import {
    MAX_SAVED_NAME_LENGTH,
    suggestedName,
    type SavedSequence,
  } from "$lib/utils/savedSequences";

  /**
   * The passages saved on this device, in two sections: the list, where a tap
   * loads one, and the form that saves the current one under a name. Saving under a name that's taken updates that passage,
   * so the name is the only thing to manage — no separate rename or overwrite.
   *
   * The loaded passage is remembered, so the screen can say when it has been
   * changed since it was saved, and offers its name for saving it again.
   */
  let {
    params,
    canSave,
    onload,
  }: {
    /** The current passage as link query pairs, `tool=` left out. */
    params: string;
    /** False for an empty passage, which isn't worth saving. */
    canSave: boolean;
    onload: (params: string) => void;
  } = $props();

  const SAVED_VISIBLE_MS = 2500;

  // A link to a saved passage opens it as that passage, not as a stranger.
  let loadedId = $state<string | null>(
    untrack(
      () =>
        savedSequences.items.find((item) => item.params === params)?.id ?? null,
    ),
  );
  let loaded = $derived(
    savedSequences.items.find((item) => item.id === loadedId) ?? null,
  );
  let isChanged = $derived(loaded !== null && loaded.params !== params);

  /** What's been typed; until then the field offers a name. */
  let typedName = $state<string | null>(null);
  // Until it's named, a passage is offered the first free "Parti n".
  let name = $derived(
    typedName ?? loaded?.name ?? suggestedName(savedSequences.items),
  );

  let justSaved = $state(false);
  // "Lagret" only while it's still true: a change after saving ends it at once.
  let showSaved = $derived(justSaved && !isChanged);
  let savedTimer: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(savedTimer));

  function save() {
    if (!canSave || !name.trim()) return;
    const saved = savedSequences.save(name, params);
    if (!saved) return;
    loadedId = saved.id;
    typedName = null;
    justSaved = true;
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => (justSaved = false), SAVED_VISIBLE_MS);
  }

  function load(item: SavedSequence) {
    onload(item.params);
    loadedId = item.id;
    typedName = null;
  }

  let pendingRemoval = $state<SavedSequence | null>(null);
  let confirmOpen = $state(false);

  function askToRemove(item: SavedSequence) {
    pendingRemoval = item;
    confirmOpen = true;
  }

  function remove() {
    if (!pendingRemoval) return;
    savedSequences.remove(pendingRemoval.id);
    if (loadedId === pendingRemoval.id) loadedId = null;
    pendingRemoval = null;
  }

  const barCount = (item: SavedSequence) =>
    readBarsParam(new URLSearchParams(item.params).get("bars")).length;
</script>

<!-- Two jobs, two sections: opening a passage that is saved, and saving the
     one on screen — headed apart, so the name field can't be read as one more
     saved passage. -->
<section class="part" aria-labelledby="saved-heading">
  <h2 id="saved-heading" class="sbb-overline part__heading">Lagrede partier</h2>
  {#if savedSequences.items.length}
    <ul class="saved">
      {#each savedSequences.items as item (item.id)}
        <li class="saved__item" class:loaded={item.id === loadedId}>
          <button
            type="button"
            class="saved__load"
            aria-current={item.id === loadedId ? "true" : undefined}
            aria-label={`Åpne ${item.name}, ${barCount(item)} takter`}
            title={`Åpne ${item.name}`}
            onclick={() => load(item)}
          >
            {item.name}
            <span class="saved__count">{barCount(item)}</span>
          </button>
          <button
            type="button"
            class="saved__remove"
            aria-label={`Fjern ${item.name}`}
            title={`Fjern ${item.name}`}
            onclick={() => askToRemove(item)}
          >
            <X size={14} />
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="part__note">Ingen lagrede partier ennå.</p>
  {/if}
</section>

<section class="part part--save" aria-labelledby="save-heading">
  <h2 id="save-heading" class="sbb-overline part__heading">
    Lagre dette partiet
  </h2>
  <p class="part__note">Lagres i denne nettleseren.</p>
  <form
    class="save"
    onsubmit={(event) => {
      event.preventDefault();
      save();
    }}
  >
    <!-- Flowbite's small input at the selects' height and text size:
         at its own 26px the theme's 12px corners turned it into a pill. -->
    <Input
      size="sm"
      class="save__name h-[38px] py-0 text-[13px]"
      aria-label="Navn på partiet"
      maxlength={MAX_SAVED_NAME_LENGTH}
      value={name}
      oninput={(event) =>
        (typedName = (event.currentTarget as HTMLInputElement).value)}
    />
    <Button
      type="submit"
      variant="secondary"
      size="sm"
      disabled={!canSave || !name.trim()}
    >
      <Save size={14} />
      {showSaved ? "Lagret" : "Lagre"}
    </Button>
  </form>
  {#if savedSequences.writeFailed}
    <p class="part__note part__note--error" role="alert">
      Fikk ikke lagret — nettleseren tillater ikke lagring her.
    </p>
  {:else if isChanged}
    <p class="part__note" role="status">Endret siden lagring</p>
  {/if}
</section>

<ConfirmDialog
  bind:open={confirmOpen}
  title={`Fjerne «${pendingRemoval?.name ?? ""}»?`}
  description="Partiet forsvinner fra denne nettleseren."
  confirmTitle="Fjern"
  onconfirm={remove}
/>

<style>
  .part {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  /* The rule between the sections, bled to the card's edges like the rule
     over the playback bar. */
  .part--save {
    margin: 22px calc(-1 * var(--side-padding-x, 22px)) 0;
    padding: 22px var(--side-padding-x, 22px) 0;
    border-top: 1px solid var(--border-subtle);
  }
  .part__heading {
    margin: 0;
    color: var(--text-muted);
  }
  .part__note {
    margin: 0;
    font-size: 12.5px;
    color: var(--text-muted);
  }
  .part__note--error {
    color: var(--danger);
  }
  /* A column in the side card: one passage per line, its name to read in
     full. */
  .saved {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  /* One chip, two actions: the name opens the passage, the cross removes it. */
  .saved__item {
    display: flex;
    align-items: stretch;
    height: 36px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    background: var(--surface-sunken);
    overflow: hidden;
    transition: border-color var(--dur-fast);
  }
  .saved__item:hover {
    border-color: var(--gray-400);
  }
  .saved__item.loaded {
    border-color: var(--accent);
  }
  .saved__load,
  .saved__remove {
    display: inline-flex;
    align-items: center;
    border: 0;
    background: none;
    color: var(--text-primary);
    cursor: pointer;
  }
  .saved__load {
    flex: 1;
    min-width: 0;
    justify-content: space-between;
    gap: 8px;
    padding: 0 10px 0 12px;
    font-size: 13.5px;
    font-weight: 500;
  }
  .saved__count {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--text-muted);
  }
  .saved__remove {
    padding: 0 8px;
    color: var(--text-muted);
    border-left: 1px solid var(--border-subtle);
  }
  .saved__load:hover,
  .saved__remove:hover {
    background: var(--surface-hover);
  }
  .saved__remove:hover {
    color: var(--danger);
  }
  .saved__load:focus-visible,
  .saved__remove:focus-visible {
    outline: none;
    box-shadow: inset var(--ring-focus);
  }

  /* The name and its button on one line: what to save it as, and saving. */
  .save {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .save > :global(div:has(> .save__name)) {
    flex: 1;
    min-width: 0;
  }
  .save :global(button) {
    flex-shrink: 0;
    height: 38px;
  }
</style>
