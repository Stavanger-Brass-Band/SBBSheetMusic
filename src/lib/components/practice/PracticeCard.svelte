<script lang="ts">
  import { onDestroy, untrack, type Snippet } from "svelte";
  import { page } from "$app/state";
  import { CircleAlert, Link } from "@lucide/svelte";
  import type { ClickPlayer } from "$lib/audio/clickPlayer.svelte";
  import { replaceListUrl } from "$lib/utils/listNavigation";
  import TapTempoButton from "./TapTempoButton.svelte";
  import TempoSlider from "./TempoSlider.svelte";
  import TempoStepButton from "./TempoStepButton.svelte";
  import TransportButton from "./TransportButton.svelte";

  /**
   * The shell every practice tool sits in: one card on one grid — a margin of
   * settings down the left, what's drawn to scale on the right — with the
   * playback bar along its foot, "Kopier lenke" under the card, and the
   * notices for sound that wouldn't start or stopped by itself.
   *
   * The card is in two parts: what is practised on top, the tool's own, and
   * how it is played at the bottom — the tempo (number, −, slider, +, Tapp)
   * and Start, the two things reached for while practising. That bar is
   * pinned to the bottom of the screen while the card is in view, so they
   * stay in reach however long the tool grows: a passage of thirty bars would
   * otherwise put Start a long scroll from the top. On a wide screen it is one
   * row on the card's grid, the number in the margin and Start in the corner
   * where a card's main action goes; on a phone, two rows under the thumb.
   *
   * It also keeps the tool's settings in the URL, the way the list pages keep
   * their search: a conductor sets up an exercise, copies the link, and every
   * member who opens it gets the same one. `query` is the tool's whole state
   * as query pairs, its `tool=` included.
   */
  let {
    label,
    player,
    query,
    tempo,
    ontempochange,
    tempoUnit = "Slag i minuttet",
    canPlay = true,
    children,
  }: {
    label: string;
    player: ClickPlayer;
    query: string;
    /** The tool's tempo, for the phone's playback bar. */
    tempo: number;
    ontempochange: (tempo: number) => void;
    /** What the tempo counts. Taktskifter's counts quarters, not beats: in a
     *  passage of 3/8s and 3/16s a beat could be any of them. */
    tempoUnit?: string;
    /** False while there's nothing to play — an empty sequence. */
    canPlay?: boolean;
    children: Snippet;
  } = $props();

  /** Long enough that dragging the tempo slider doesn't navigate per pixel. */
  const URL_SYNC_DELAY_MS = 300;
  const COPIED_VISIBLE_MS = 2500;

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

  let startFailed = $state(false);

  async function togglePlayback() {
    if (player.playing) {
      player.stop();
      return;
    }
    if (!canPlay) return;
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

<!-- One element around the card and the line under it, so a layout that
     places the card (Taktskifter's, beside its saved passages) places both. -->
<div class="practice">
  <section class="tool" aria-label={label}>
    {@render children()}

    {#if startFailed}
      <p class="notice notice--error" role="alert">
        <CircleAlert size={15} />
        Fikk ikke startet lyden. Sjekk at nettleseren får spille av lyd, og prøv igjen.
      </p>
    {:else if player.stoppedInBackground}
      <p class="notice" role="status">
        Stoppet fordi siden ble lagt i bakgrunnen.
      </p>
    {/if}

    <!-- The playback bar (see the class comment). Start comes last in the
         markup, as it does on a wide screen; a phone moves it to the front of
         its second row, the thumb's side of Tapp. -->
    <div class="dock" role="group" aria-label="Avspilling">
      <div class="dock__tempo">
        <output class="dock__value" for="tempo-slider" aria-label="Tempo"
          >{tempo}</output
        >
        <span class="sbb-overline dock__unit">{tempoUnit}</span>
      </div>
      <div class="dock__controls">
        <div class="dock__adjust">
          <TempoStepButton direction={-1} {tempo} onchange={ontempochange} />
          <TempoSlider id="tempo-slider" {tempo} onchange={ontempochange} />
          <TempoStepButton direction={1} {tempo} onchange={ontempochange} />
        </div>
        <div class="dock__play">
          <TapTempoButton onchange={ontempochange} />
          <TransportButton
            playing={player.playing}
            disabled={!canPlay && !player.playing}
            size="md"
            ontoggle={togglePlayback}
          />
        </div>
      </div>
    </div>
  </section>

  <!-- Sharing the exercise is something done now and then, not while
     practising, so it sits under the card rather than among the controls. -->
  <div class="below">
    {#if copyState === "failed"}
      <p class="below__note" role="status">
        Fikk ikke kopiert lenken. Kopier adressen fra adressefeltet i stedet.
      </p>
    {/if}
    <button
      type="button"
      class="share"
      title="Lenken åpner akkurat denne øvelsen, med samme tempo"
      onclick={copyLink}
    >
      <Link size={14} />
      {copyState === "copied" ? "Lenke kopiert" : "Kopier lenke til øvelsen"}
    </button>
  </div>
</div>

<style>
  /* One card on one grid: a margin of settings down the left, the bar and
     everything drawn to its scale on the right. Every row reads these two,
     so every column edge is shared. */
  .tool {
    /* A tool can narrow the margin by setting `--practice-margin` around the
       card — Taktskifter does, when its saved passages sit beside it. */
    --margin-width: var(--practice-margin, 260px);
    --margin-gap: 40px;
    /* Named, so the playback bar can bleed over them to the card's edges. */
    --card-padding-y: 28px;
    --card-padding-x: 32px;
    display: flex;
    flex-direction: column;
    gap: 32px;
    background: var(--surface-card);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-lg);
    padding: var(--card-padding-y) var(--card-padding-x);
  }
  @media (max-width: 600px) {
    .tool {
      --card-padding-y: 20px;
      --card-padding-x: 18px;
    }
  }
  .practice {
    display: flex;
    flex-direction: column;
    gap: 12px;
    /* Everything here is tapped in quick runs — −/+, Tapp, a beat to mute, a
       time signature per bar — and Safari on an iPhone takes two quick taps as
       a double tap and zooms. `manipulation` turns that off for everything in
       the card while leaving scrolling and pinch-zoom alone. */
    touch-action: manipulation;
  }
  .below {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 16px;
    padding: 0 4px;
  }
  .below__note {
    margin: 0;
    font-size: 12.5px;
    color: var(--text-muted);
  }
  .share {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 4px 0;
    border: 0;
    background: none;
    font: inherit;
    font-size: 13px;
    color: var(--text-muted);
    cursor: pointer;
    transition: color var(--dur-fast);
  }
  .share:hover {
    color: var(--text-primary);
  }
  .share:focus-visible {
    outline: none;
    border-radius: var(--radius-xs);
    box-shadow: var(--ring-focus);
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

  /*
   * The playback bar. Pinned to the bottom of the screen while the card is in
   * view, and resting at the card's foot once it scrolls past — so it never
   * covers anything below the card. Bled to the card's edges and over its
   * bottom padding, it reads as the card's own base. Its room above and below
   * is the card's own side padding.
   *
   * Wide: one row on the card's grid — the number in the margin, the slider
   * from where the bar starts, Tapp and Start at the end.
   */
  .dock {
    position: sticky;
    bottom: 0;
    z-index: 5;
    display: grid;
    grid-template-columns: var(--margin-width) minmax(0, 1fr);
    column-gap: var(--margin-gap);
    align-items: center;
    margin: -4px calc(-1 * var(--card-padding-x))
      calc(-1 * var(--card-padding-y));
    /* `max`, not a sum: the home indicator sits inside the inset, so the
       bar's own room only has to reach past it — added on top, an iPhone on
       its side got twice the room below the buttons as above them. */
    padding: 18px var(--card-padding-x) max(18px, env(safe-area-inset-bottom));
    border-top: 1px solid var(--border-subtle);
    border-radius: 0 0 var(--radius-lg) var(--radius-lg);
    background: var(--surface-card);
    box-shadow: 0 -10px 24px rgba(0, 0, 0, 0.35);
  }
  .dock__tempo {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .dock__value {
    /* Wide enough for "300", so nothing shifts as the tempo changes. */
    min-width: 52px;
    font-family: var(--font-display);
    font-size: 40px;
    font-weight: 600;
    line-height: 0.9;
    font-variant-numeric: tabular-nums;
    color: var(--white);
  }
  .dock__unit {
    color: var(--text-muted);
  }
  .dock__controls {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .dock__adjust,
  .dock__play {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .dock__adjust {
    flex: 1;
    min-width: 0;
  }
  .dock :global(svg) {
    flex-shrink: 0;
  }

  /* Too narrow for the margin: below this, a 260px margin holding one number
     left the slider a sliver between − and + (a phone on its side). The
     number takes only its own width and the slider everything left over —
     without its unit, as on a phone, which would be wider than the number. */
  @media (max-width: 900px) {
    .dock {
      grid-template-columns: auto minmax(0, 1fr);
      column-gap: 24px;
    }
    .dock__unit {
      display: none;
    }
  }

  /* Last, so it overrides the rules above at equal specificity. A phone has
     the bar in two rows, under the thumb: the tempo — the number, then −,
     slider and + — and playing underneath, Start with Tapp beside it, since
     tapping a tempo in is what's done just before starting. */
  @media (max-width: 700px) {
    .dock {
      grid-template-columns: auto minmax(0, 1fr);
      gap: 10px 8px;
    }
    /* Its two groups become the grid's own items, so the adjusters share the
       number's row and the playing buttons take the next one whole. */
    .dock__controls {
      display: contents;
    }
    .dock__play {
      grid-column: 1 / -1;
      gap: 8px;
    }
    .dock__adjust {
      gap: 8px;
    }
    .dock__play :global(.transport) {
      order: -1;
      flex: 1;
      min-width: 0;
    }
    .dock__value {
      font-size: 28px;
      line-height: 1;
    }
    /*
     * The bar's background carried on below it, down past the screen's edge.
     * Safari on an iPhone lays its address bar over the page and sticks the
     * bar above that — without this, the card's own content shows in the gap
     * between the two. The card clips it (below), so once the bar rests at
     * the card's foot it covers nothing outside the card.
     */
    .dock::after {
      content: "";
      position: absolute;
      top: 100%;
      left: 0;
      right: 0;
      height: 100vh;
      background: var(--surface-card);
    }
    /* `clip`, not `hidden`: it trims the bar's extension to the card — and to
       its rounded corners — without making the card a scroll container, which
       would stop the bar sticking to the screen at all. Only here: a wide
       screen's bar panel opens below its tile and may run past the card. */
    .tool {
      overflow: clip;
    }
  }
</style>
