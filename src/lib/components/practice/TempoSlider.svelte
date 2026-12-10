<script lang="ts">
  import { MAX_TEMPO, MIN_TEMPO } from "$lib/utils/rhythm";

  /**
   * The tempo slider, to get near a tempo fast. Its own component because it
   * appears in two places: the tempo row, and on a phone the playback bar
   * along the bottom of the screen, which replaces that row there.
   *
   * A native range rather than Flowbite's `Range`, whose colours are a fixed
   * palette that brass isn't in; the native one takes the accent token
   * directly.
   */
  let {
    tempo,
    onchange,
    id,
  }: {
    tempo: number;
    onchange: (tempo: number) => void;
    id?: string;
  } = $props();
</script>

<input
  {id}
  class="tempo-slider"
  type="range"
  min={MIN_TEMPO}
  max={MAX_TEMPO}
  step="1"
  value={tempo}
  aria-label="Tempo"
  oninput={(event) => onchange(Number(event.currentTarget.value))}
/>

<style>
  .tempo-slider {
    flex: 1;
    min-width: 0;
    accent-color: var(--accent);
    cursor: pointer;
  }
</style>
