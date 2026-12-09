<script module lang="ts">
  export type PracticeToolId = "metronome" | "tuplets";

  export const PRACTICE_TOOLS: { id: PracticeToolId; label: string }[] = [
    { id: "metronome", label: "Metronom" },
    { id: "tuplets", label: "Rytmetrener" },
  ];

  /** The tool a link names, the metronome when it names none it knows. */
  export function practiceToolFrom(value: string | null): PracticeToolId {
    return value === "tuplets" ? "tuplets" : "metronome";
  }
</script>

<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { page } from "$app/state";
  import { CircleAlert, Link } from "@lucide/svelte";
  import { Toggle } from "flowbite-svelte";
  import { Button } from "$lib/components/ui";
  import { ClickPlayer } from "$lib/audio/clickPlayer.svelte";
  import { replaceListUrl } from "$lib/utils/listNavigation";
  import {
    DEFAULT_METRONOME,
    DEFAULT_TUPLET_TRAINER,
    mutedClicksParam,
    readMutedClicks,
    readRhythmParams,
    rhythmParams,
    tupletPhrase,
  } from "$lib/utils/rhythm";
  import BarTimeline from "./BarTimeline.svelte";
  import MeterControl from "./MeterControl.svelte";
  import SubdivisionControl from "./SubdivisionControl.svelte";
  import TempoControl from "./TempoControl.svelte";
  import TransportButton from "./TransportButton.svelte";
  import TupletControls from "./TupletControls.svelte";

  /**
   * One practice tool: the rhythm it plays, the player playing it, and the
   * controls for it — each in the margin beside what it changes rather than
   * gathered in a settings panel, the way a score names its instruments down
   * the left. The page mounts it keyed on `tool`, so switching tool is a fresh
   * instance — the old one's sound stops with it.
   *
   * The rhythm lives in the URL as well as here, the way the list pages keep
   * their search: a conductor sets up bar 88, copies the link, and every member
   * who opens it hears the same exercise at the same tempo.
   */
  let { tool }: { tool: PracticeToolId } = $props();

  /** Long enough that dragging the tempo slider doesn't navigate per pixel. */
  const URL_SYNC_DELAY_MS = 300;
  const COPIED_VISIBLE_MS = 2500;

  let rhythm = $state(
    untrack(() =>
      readRhythmParams(
        page.url.searchParams,
        tool === "tuplets" ? DEFAULT_TUPLET_TRAINER : DEFAULT_METRONOME,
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

  // Written back only when it differs: the write is itself a navigation, and
  // without the comparison the page would keep rewriting its own URL.
  $effect(() => {
    const params = query;
    const timer = setTimeout(() => {
      if (untrack(() => page.url.search) === `?${params}`) return;
      replaceListUrl(
        [params],
        untrack(() => page.url.pathname),
      );
    }, URL_SYNC_DELAY_MS);
    return () => clearTimeout(timer);
  });

  let phrase = $derived(rhythm.tuplet ? tupletPhrase(rhythm.tuplet.notes) : []);

  let isCountingIn = $derived(player.position?.isCountIn ?? false);

  let startFailed = $state(false);

  async function togglePlayback() {
    if (player.playing) {
      player.stop();
      return;
    }
    startFailed = false;
    try {
      await player.start();
    } catch {
      startFailed = true;
    }
  }

  let copyState = $state<"idle" | "copied" | "failed">("idle");
  let copyResetTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * Built from the settings rather than read from the address bar, which lags
   * them by `URL_SYNC_DELAY_MS` — a link copied straight after a change must
   * carry the change.
   */
  async function copyLink() {
    const link = `${window.location.origin}${page.url.pathname}?${query}`;
    try {
      await navigator.clipboard.writeText(link);
      copyState = "copied";
    } catch {
      copyState = "failed";
    }
    clearTimeout(copyResetTimer);
    copyResetTimer = setTimeout(() => (copyState = "idle"), COPIED_VISIBLE_MS);
  }

  onDestroy(() => clearTimeout(copyResetTimer));
</script>

<section
  class="tool"
  aria-label={tool === "tuplets" ? "Rytmetrener" : "Metronom"}
>
  <TempoControl
    tempo={rhythm.tempo}
    onchange={(tempo) => (rhythm.tempo = tempo)}
  />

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
      <MeterControl bind:rhythm />
    {/snippet}
    {#snippet tupletControls()}
      {#if rhythm.tuplet}
        <TupletControls bind:rhythm tuplet={rhythm.tuplet} />
      {/if}
    {/snippet}
    {#snippet subdivisionControls()}
      <SubdivisionControl bind:rhythm />
    {/snippet}
  </BarTimeline>

  <div class="footer">
    <TransportButton playing={player.playing} ontoggle={togglePlayback} />
    <div class="footer__lanes">
      {#if tool === "tuplets"}
        <!-- Lit while it is happening, so the switch explains the quiet bar. -->
        <div class="count-in" class:counting={isCountingIn}>
          <Toggle
            checked={player.countIn}
            onchange={() => (player.countIn = !player.countIn)}
          >
            Inntelling
          </Toggle>
        </div>
      {/if}
      <Button
        variant="ghost"
        size="sm"
        class="footer__share"
        title="Lenken åpner akkurat denne øvelsen, med samme tempo"
        onclick={copyLink}
      >
        <Link size={15} />
        {copyState === "copied" ? "Lenke kopiert" : "Kopier lenke"}
      </Button>
    </div>
  </div>

  {#if startFailed}
    <p class="notice notice--error" role="alert">
      <CircleAlert size={15} />
      Fikk ikke startet lyden. Sjekk at nettleseren får spille av lyd, og prøv igjen.
    </p>
  {:else if copyState === "failed"}
    <p class="notice" role="status">
      Fikk ikke kopiert lenken. Kopier adressen fra adressefeltet i stedet.
    </p>
  {:else if player.stoppedInBackground}
    <p class="notice" role="status">
      Stoppet fordi siden ble lagt i bakgrunnen.
    </p>
  {/if}
</section>

<style>
  /* One card on one grid: a margin of settings down the left, the bar and
     everything drawn to its scale on the right. The tempo row, the lanes and
     the footer all read these two, so every column edge is shared. */
  .tool {
    --margin-width: 260px;
    --margin-gap: 40px;
    display: flex;
    flex-direction: column;
    gap: 32px;
    background: var(--surface-card);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-lg);
    padding: 28px 32px;
  }
  @media (max-width: 600px) {
    .tool {
      padding: 20px 18px;
    }
  }
  /* Set apart by space alone: a rule here sat right under the lanes'
     baselines and read as a stray line of the bar. Start sits in the margin,
     the switches over the lanes. */
  .footer {
    display: grid;
    grid-template-columns: var(--margin-width) minmax(0, 1fr);
    column-gap: var(--margin-gap);
    row-gap: 16px;
    align-items: center;
    /* Closer than the card's 32px between sections: the hint above it is a
       footnote to the lanes, not a section of its own. */
    margin-top: -8px;
  }
  /* Its own width beside the lanes; a phone gets it full width, for a thumb. */
  @media (min-width: 701px) {
    .footer :global(.transport) {
      justify-self: start;
    }
  }
  .footer__lanes {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px 24px;
  }
  /* Pulled out by the ghost button's padding, so its text ends on the same
     line as the barlines above it. */
  .footer :global(.footer__share) {
    margin-left: auto;
    margin-right: -14px;
  }
  .count-in :global(label) {
    gap: 10px;
    font-size: 14px;
    color: var(--text-secondary);
    transition: color var(--dur-fast);
  }
  .count-in.counting :global(label) {
    color: var(--accent);
  }
  .notice {
    display: flex;
    align-items: flex-start;
    gap: 7px;
    margin: -16px 0 0;
    font-size: 13px;
    color: var(--text-muted);
  }
  .notice--error {
    color: var(--danger);
  }
  /* Last, so it overrides the rules above at equal specificity. A phone
     centres the footer: Start full width, the switches under it. */
  @media (max-width: 700px) {
    .footer {
      grid-template-columns: minmax(0, 1fr);
    }
    .footer__lanes {
      justify-content: center;
    }
    .footer :global(.footer__share) {
      margin-left: 0;
      margin-right: 0;
    }
  }
</style>
