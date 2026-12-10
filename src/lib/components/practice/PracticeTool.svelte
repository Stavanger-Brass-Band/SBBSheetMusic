<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { page } from "$app/state";
  import { ClickPlayer } from "$lib/audio/clickPlayer.svelte";
  import {
    DEFAULT_METRONOME,
    DEFAULT_TUPLET_TRAINER,
    METERS,
    METRONOME_METERS,
    mutedClicksParam,
    readMutedClicks,
    readRhythmParams,
    rhythmParams,
    tupletPhrase,
  } from "$lib/utils/rhythm";
  import BarTimeline from "./BarTimeline.svelte";
  import MeterControl from "./MeterControl.svelte";
  import PracticeCard from "./PracticeCard.svelte";
  import SubdivisionControl from "./SubdivisionControl.svelte";
  import TupletControls from "./TupletControls.svelte";

  /**
   * The metronome and the rhythm trainer: one repeating bar, the player
   * playing it, and the controls for it — each in the margin beside what it
   * changes rather than gathered in a settings panel, the way a score names
   * its instruments down the left. The page mounts it keyed on `tool`, so
   * switching tool is a fresh instance — the old one's sound stops with it.
   */
  let { tool }: { tool: "metronome" | "tuplets" } = $props();

  // The metronome keeps to the meters that beat evenly; the trainer offers
  // them all, since a tuplet over 5/4 or 7/8 is as worth practising.
  const meters = untrack(() =>
    tool === "metronome" ? METRONOME_METERS : METERS,
  );

  let rhythm = $state(
    untrack(() =>
      readRhythmParams(
        page.url.searchParams,
        tool === "tuplets" ? DEFAULT_TUPLET_TRAINER : DEFAULT_METRONOME,
        meters,
      ),
    ),
  );

  const player = new ClickPlayer(untrack(() => $state.snapshot(rhythm)));
  // A link can leave beats or notes out — "only beat 1", say — and those come
  // with it like the rest of the exercise.
  untrack(() => {
    for (const key of readMutedClicks(page.url.searchParams, rhythm)) {
      player.toggleClickMuted(key);
    }
  });

  $effect(() => player.setRhythm($state.snapshot(rhythm)));
  onDestroy(() => player.dispose());

  let query = $derived(
    [
      `tool=${tool}`,
      ...rhythmParams(rhythm),
      mutedClicksParam(player.mutedClicks),
    ]
      .filter((param) => param !== null)
      .join("&"),
  );

  let phrase = $derived(rhythm.tuplet ? tupletPhrase(rhythm.tuplet.notes) : []);
</script>

<PracticeCard
  label={tool === "tuplets" ? "Rytmetrener" : "Metronom"}
  {player}
  {query}
  tempo={rhythm.tempo}
  ontempochange={(tempo) => (rhythm.tempo = tempo)}
>
  <BarTimeline
    {rhythm}
    position={player.position}
    muted={player.muted}
    mutedClicks={player.mutedClicks}
    onclicktoggle={(key) => player.toggleClickMuted(key)}
    onunmuteall={() => player.unmuteAllClicks()}
    onmutetoggle={tool === "tuplets"
      ? (layer) => player.setMuted(layer, !player.muted[layer])
      : undefined}
    {phrase}
  >
    {#snippet pulseControls()}
      <MeterControl bind:rhythm {meters} />
      {#if tool === "metronome"}
        <SubdivisionControl bind:rhythm />
      {/if}
    {/snippet}
    {#snippet tupletControls()}
      {#if rhythm.tuplet}
        <TupletControls bind:rhythm tuplet={rhythm.tuplet} />
      {/if}
    {/snippet}
  </BarTimeline>
</PracticeCard>
