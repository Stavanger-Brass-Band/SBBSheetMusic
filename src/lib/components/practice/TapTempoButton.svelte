<script lang="ts">
  import { Button } from "$lib/components/ui";
  import { addTap, tempoFromTaps } from "$lib/utils/rhythm";

  /**
   * Tap the tempo in, for a piece whose marking nobody remembers. Its own
   * component because it appears in two places: the tempo row, and on a phone
   * the playback bar along the bottom of the screen.
   */
  let {
    onchange,
    class: className = "",
  }: {
    onchange: (tempo: number) => void;
    class?: string;
  } = $props();

  let taps = $state<number[]>([]);

  function tap() {
    taps = addTap(taps, performance.now());
    const tapped = tempoFromTaps(taps);
    if (tapped !== null) onchange(tapped);
  }
</script>

<Button
  variant="secondary"
  class="tap-tempo {className}"
  title="Trykk i takt for å sette tempoet"
  onclick={tap}
>
  Tapp
</Button>
