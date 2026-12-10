<script module lang="ts">
  /**
   * What the editing panel is open on: adding bars, the next going in at
   * `at`, or one bar, `index`. One state for both, since opening one closes
   * the other.
   */
  export type SequencePanelState =
    | { kind: "add"; at: number }
    | { kind: "bar"; index: number }
    | null;
</script>

<script lang="ts">
  import { onDestroy, tick, untrack } from "svelte";
  import { page } from "$app/state";
  import ConfirmDialog from "$lib/components/ConfirmDialog.svelte";
  import { ClickPlayer } from "$lib/audio/clickPlayer.svelte";
  import {
    barRhythm,
    beatUnitOf,
    MAX_SEQUENCE_BARS,
    meterChoices,
    meterText,
    readSequenceParams,
    sequenceParams,
    sequenceSeconds,
  } from "$lib/utils/meterSequence";
  import { DEFAULT_METRONOME, type Meter } from "$lib/utils/rhythm";
  import { indexAfterMove, moveItem } from "$lib/utils/reorder";
  import BarEditor from "./BarEditor.svelte";
  import MeterPicker from "./MeterPicker.svelte";
  import PracticeCard from "./PracticeCard.svelte";
  import PracticeToggle from "./PracticeToggle.svelte";
  import SavedSequences from "./SavedSequences.svelte";
  import SequencePanel from "./SequencePanel.svelte";
  import SequenceStrip from "./SequenceStrip.svelte";

  /**
   * Taktskifter: a metronome for a passage whose time signature changes bar
   * by bar — 3/8, 3/16, 2/8, … — built by tapping the meters in as they stand
   * in the part, then played through at one tempo, each bar clicking in its
   * own note value.
   *
   * Editing happens in one panel (`SequencePanel`): the "+" after the last
   * bar opens the time signatures, and each tap adds a bar and moves on, the
   * panel staying open; tapping a bar opens that bar. On a phone the panel is
   * a sheet fixed to the bottom of the screen, so nothing slides away under
   * the thumb while a passage is tapped in.
   */

  let sequence = $state(
    untrack(() => readSequenceParams(page.url.searchParams)),
  );
  let panel = $state<SequencePanelState>(null);

  // Constructed with a placeholder and handed the real bars straight after —
  // a sequence can be empty, and a player can't be built from no rhythm.
  const player = new ClickPlayer(DEFAULT_METRONOME);
  $effect(() => {
    const snapshot = $state.snapshot(sequence);
    player.setSequence(
      snapshot.bars.map((meter) => barRhythm(meter, snapshot)),
    );
  });
  $effect(() => {
    player.loop = sequence.loop;
    player.downbeatsOnly = sequence.downbeatsOnly;
  });
  onDestroy(() => player.dispose());

  /** The passage as link query pairs: what the link and a saved copy hold. */
  let params = $derived(sequenceParams(sequence).join("&"));
  let query = $derived(`tool=sequence&${params}`);

  /** Opens a saved passage in place of the current one. */
  function loadSaved(savedParams: string) {
    player.stop();
    panel = null;
    sequence = readSequenceParams(new URLSearchParams(savedParams));
  }

  let isFull = $derived(sequence.bars.length >= MAX_SEQUENCE_BARS);
  let choices = $derived(meterChoices(sequence.bars));
  /** How many clicks each bar gets: its beats, in the note value it's beaten in. */
  let beatCounts = $derived(
    sequence.bars.map((meter) => barRhythm(meter, sequence).meter.beats),
  );
  let openBar = $derived(
    panel?.kind === "bar" ? sequence.bars[panel.index] : undefined,
  );
  let summary = $derived.by(() => {
    const count = sequence.bars.length;
    const seconds = Math.round(sequenceSeconds(sequence));
    const length =
      seconds < 60
        ? `${seconds} s`
        : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    return `${count} ${count === 1 ? "takt" : "takter"} · ${length}`;
  });

  /** The "+" tile: add at the end — or, open there already, close. */
  function toggleAdding() {
    const atEnd = panel?.kind === "add" && panel.at >= sequence.bars.length;
    panel = atEnd ? null : { kind: "add", at: sequence.bars.length };
  }

  /** A bar's tile: open that bar — or, open already, close it. */
  function toggleBar(index: number) {
    const isOpen = panel?.kind === "bar" && panel.index === index;
    panel = isOpen ? null : { kind: "bar", index };
  }

  /** Adds a bar where the panel says, and moves the insertion point on. */
  function addBar(meter: Meter) {
    if (isFull || panel?.kind !== "add") return;
    const at = Math.min(panel.at, sequence.bars.length);
    sequence.bars = sequence.bars.toSpliced(at, 0, { ...meter });
    panel = { kind: "add", at: at + 1 };
  }

  function changeBar(index: number, meter: Meter) {
    sequence.bars = sequence.bars.with(index, meter);
  }

  /**
   * Beats every bar of `meter` in `unit`. Kept only where it differs from the
   * meter's own note value, so a meter set back to normal leaves no trace.
   */
  function setBeatUnit(meter: Meter, unit: number) {
    const beatUnits = { ...sequence.beatUnits };
    if (unit === meter.unit) delete beatUnits[meterText(meter)];
    else beatUnits[meterText(meter)] = unit;
    sequence.beatUnits = beatUnits;
  }

  /** A copy straight after the bar, which the panel then opens. */
  function duplicateBar(index: number) {
    if (isFull) return;
    sequence.bars = sequence.bars.toSpliced(index + 1, 0, {
      ...sequence.bars[index],
    });
    panel = { kind: "bar", index: index + 1 };
  }

  function removeBar(index: number) {
    sequence.bars = sequence.bars.toSpliced(index, 1);
    if (panel?.kind === "bar") {
      if (panel.index === index) panel = null;
      else if (index < panel.index)
        panel = { kind: "bar", index: panel.index - 1 };
    } else if (panel?.kind === "add" && index < panel.at) {
      panel = { kind: "add", at: panel.at - 1 };
    }
  }

  /** Moves a bar; an open bar's panel goes with it. */
  function moveBar(from: number, to: number) {
    sequence.bars = moveItem(sequence.bars, from, to);
    if (panel?.kind === "bar") {
      panel = { kind: "bar", index: indexAfterMove(panel.index, from, to) };
    }
  }

  let confirmClearOpen = $state(false);

  function clearAll() {
    player.stop();
    sequence.bars = [];
    panel = null;
  }

  let barsArea = $state<HTMLDivElement>();
  let panelElement = $state<HTMLElement>();
  /** Where the panel opens on a wide screen, in the bars area's coordinates. */
  let panelPosition = $state<{ left: number; top: number } | null>(null);

  // Re-placed whenever the panel opens elsewhere or the bars change, since
  // its tile — the "+", the insertion line — moves as bars go in.
  $effect(() => {
    void panel;
    void sequence.bars.length;
    void tick().then(placePanel);
  });

  /**
   * Under its tile on a wide screen, kept inside the bars area. On a phone the
   * panel is a sheet at the bottom of the screen instead, so what matters
   * there is the tile staying in view above it: scrolled to only when it
   * would be hidden, never otherwise.
   */
  function placePanel() {
    if (!panel || !barsArea) return;
    const anchor = barsArea.querySelector<HTMLElement>("[data-panel-anchor]");
    if (!anchor) return;
    const area = barsArea.getBoundingClientRect();
    const box = anchor.getBoundingClientRect();
    const width = panelElement?.offsetWidth ?? 380;
    panelPosition = {
      left: Math.max(0, Math.min(box.left - area.left, area.width - width)),
      top: box.bottom - area.top + 8,
    };

    if (window.matchMedia("(max-width: 700px)").matches && panelElement) {
      const visibleBottom = window.innerHeight - panelElement.offsetHeight - 12;
      if (box.bottom > visibleBottom) {
        window.scrollBy({
          top: box.bottom - visibleBottom,
          behavior: "smooth",
        });
      }
    }
  }

  /** A tap anywhere but the panel and the bars closes it. */
  function onDocumentPointerDown(event: PointerEvent) {
    if (!panel || !(event.target instanceof Node)) return;
    if (panelElement?.contains(event.target)) return;
    if (barsArea?.contains(event.target)) return;
    panel = null;
  }
</script>

<svelte:document onpointerdown={onDocumentPointerDown} />

<div class="layout">
  <PracticeCard
    label="Taktskifter"
    {player}
    {query}
    tempo={sequence.tempo}
    ontempochange={(tempo) => (sequence.tempo = tempo)}
    tempoUnit="Fjerdedeler i minuttet"
    canPlay={sequence.bars.length > 0}
  >
    <div class="row">
      <div class="row__margin">
        <!-- On a phone the label and the passage's size share a line, the
             size at the right, to keep the bars near the top. -->
        <div class="row__heading">
          <span class="sbb-overline row__label">Takter</span>
          {#if sequence.bars.length}
            <p class="row__note">
              {summary}
              <button
                type="button"
                class="text-action"
                onclick={() => (confirmClearOpen = true)}
              >
                Fjern alle
              </button>
            </p>
          {/if}
        </div>
        <p class="row__note">
          {sequence.bars.length
            ? "Trykk på en takt for å endre den, eller dra den for å flytte den."
            : "Legg inn taktartene i den rekkefølgen de står i stemmen."}
        </p>
      </div>

      <!-- The panel opens in here, under the tile it belongs to. -->
      <div class="row__body bars-area" bind:this={barsArea}>
        <SequenceStrip
          bars={sequence.bars}
          {beatCounts}
          {panel}
          position={player.position}
          onselect={toggleBar}
          onadd={toggleAdding}
          onmove={moveBar}
          onremove={removeBar}
        />

        {#if panel?.kind === "add"}
          <SequencePanel
            title={`Neste: takt ${Math.min(panel.at, sequence.bars.length) + 1}`}
            position={panelPosition}
            onclose={() => (panel = null)}
            bind:element={panelElement}
          >
            <MeterPicker {choices} {isFull} onpick={addBar} />
          </SequencePanel>
        {:else if panel?.kind === "bar" && openBar}
          {@const index = panel.index}
          <SequencePanel
            title={`Takt ${index + 1}`}
            position={panelPosition}
            onclose={() => (panel = null)}
            bind:element={panelElement}
          >
            <BarEditor
              meter={openBar}
              beatUnit={beatUnitOf(openBar, sequence)}
              canMoveLeft={index > 0}
              canMoveRight={index < sequence.bars.length - 1}
              canAdd={!isFull}
              onchange={(meter) => changeBar(index, meter)}
              onbeatunit={(unit) => setBeatUnit(openBar, unit)}
              onmove={(step) => moveBar(index, index + step)}
              onduplicate={() => duplicateBar(index)}
              oninsertafter={() => (panel = { kind: "add", at: index + 1 })}
              onremove={() => removeBar(index)}
            />
          </SequencePanel>
        {/if}
      </div>
    </div>

    <!-- How the passage plays, under the same kind of label as the bars: one
         switch per line, down the left, where a glance finds each. -->
    <div class="row row--switches">
      <div class="row__margin">
        <span class="sbb-overline row__label">Avspilling</span>
      </div>
      <div class="row__body switches">
        <PracticeToggle
          checked={player.countIn}
          active={player.position?.isCountIn ?? false}
          onchange={() => (player.countIn = !player.countIn)}
        >
          Inntelling
        </PracticeToggle>
        <PracticeToggle
          checked={sequence.loop}
          onchange={() => (sequence.loop = !sequence.loop)}
        >
          Gjenta
        </PracticeToggle>
        <PracticeToggle
          checked={sequence.downbeatsOnly}
          onchange={() => (sequence.downbeatsOnly = !sequence.downbeatsOnly)}
        >
          Bare første slag i takten
        </PracticeToggle>
      </div>
    </div>
  </PracticeCard>

  <!-- Beside the card rather than in it: finding a saved passage is something
     done once on the way in, not part of setting a passage up. -->
  <aside class="side" aria-label="Lagrede partier">
    <span class="sbb-overline row__label">Lagrede partier</span>
    <p class="row__note">Lagres i denne nettleseren.</p>
    <SavedSequences
      {params}
      canSave={sequence.bars.length > 0}
      onload={loadSaved}
    />
  </aside>
</div>

<ConfirmDialog
  bind:open={confirmClearOpen}
  title="Fjerne alle taktene?"
  description="Partiet blir tomt, og du må legge inn taktene på nytt."
  confirmTitle="Fjern alle"
  onconfirm={clearAll}
/>

<style>
  /* The card and, on a wide screen, the saved passages beside it. The card's
     margin column is narrowed there, to leave the bars room. */
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
    align-items: start;
  }
  @media (min-width: 1100px) {
    .layout {
      --practice-margin: 200px;
      grid-template-columns: minmax(0, 1fr) 280px;
    }
  }
  .side {
    display: flex;
    flex-direction: column;
    gap: 8px;
    background: var(--surface-card);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-lg);
    padding: 24px 22px;
  }
  .side .row__note {
    margin-bottom: 10px;
  }
  /* The same two columns as the tempo row and the footer: settings in the
     margin, what they act on to the right. */
  .row {
    display: grid;
    grid-template-columns: var(--margin-width) minmax(0, 1fr);
    column-gap: var(--margin-gap);
    align-items: start;
  }
  @media (max-width: 700px) {
    .row {
      grid-template-columns: minmax(0, 1fr);
      row-gap: 10px;
    }
  }
  .row__margin {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }
  .row__heading {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }
  @media (max-width: 700px) {
    .row__heading {
      flex-direction: row;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: baseline;
      align-self: stretch;
    }
  }
  .row__label {
    color: var(--text-muted);
  }
  .row__note {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    margin: 0;
    font-size: 12.5px;
    color: var(--text-muted);
  }
  .row__body {
    display: flex;
    flex-direction: column;
    gap: 14px;
    min-width: 0;
  }
  .switches {
    align-items: flex-start;
    gap: 12px;
  }
  /* Beside the switches, the label reads with the first one: centred on its
     row, which is as tall as a switch (24px). */
  @media (min-width: 701px) {
    .row--switches .row__margin {
      justify-content: center;
      min-height: 24px;
    }
  }
  /* The panel's positioning context on a wide screen. */
  .bars-area {
    position: relative;
  }

  .text-action {
    padding: 0;
    border: 0;
    background: none;
    font: inherit;
    font-weight: 600;
    color: var(--text-secondary);
    cursor: pointer;
    text-decoration: underline;
    text-decoration-color: var(--border-strong);
    text-underline-offset: 3px;
  }
  .text-action:hover {
    color: var(--danger);
    text-decoration-color: currentColor;
  }
</style>
