<script lang="ts">
  import { page } from "$app/state";
  import PracticeTool from "$lib/components/practice/PracticeTool.svelte";
  import SequenceTool from "$lib/components/practice/SequenceTool.svelte";

  /**
   * Øving — tools to practise with at home: a metronome; a rhythm trainer that
   * plays a tuplet against the beats so it can be heard before it is played;
   * and Taktskifter, a metronome that follows a passage of changing time
   * signatures bar by bar.
   *
   * Open to every member and carries no guard: it reads nothing from the API,
   * so the root layout's auth gate is the only condition there is. The tool and
   * its settings are all in the URL (see `PracticeCard`).
   */
  type PracticeToolId = "metronome" | "tuplets" | "sequence";

  const PRACTICE_TOOLS: { id: PracticeToolId; label: string }[] = [
    { id: "metronome", label: "Metronom" },
    { id: "tuplets", label: "Rytmetrener" },
    { id: "sequence", label: "Taktskifter" },
  ];

  /** The tool a link names, the metronome when it names none it knows. */
  function practiceToolFrom(value: string | null): PracticeToolId {
    return PRACTICE_TOOLS.find((tool) => tool.id === value)?.id ?? "metronome";
  }

  let tool = $derived(practiceToolFrom(page.url.searchParams.get("tool")));
</script>

<div class="intro">
  <h1 class="sbb-h1">Øving</h1>
  <p>Verktøy for hjemmeøving.</p>
</div>

<nav class="tabs" aria-label="Verktøy">
  {#each PRACTICE_TOOLS as item (item.id)}
    <a
      href={`?tool=${item.id}`}
      class="tab"
      class:active={tool === item.id}
      aria-current={tool === item.id ? "page" : undefined}
    >
      {item.label}
    </a>
  {/each}
</nav>

{#key tool}
  {#if tool === "sequence"}
    <SequenceTool />
  {:else}
    <PracticeTool {tool} />
  {/if}
{/key}

<style>
  .intro {
    padding-bottom: 26px;
  }
  .intro h1 {
    margin: 0;
  }
  .intro p {
    margin: 14px 0 0;
    max-width: 560px;
    font-size: 16px;
    line-height: 1.6;
    color: var(--text-secondary);
  }

  /* Underlined like the header's nav, which is what these are: two places in
     one section. */
  .tabs {
    display: flex;
    gap: 4px;
    margin-bottom: 24px;
    border-bottom: 1px solid var(--border-subtle);
  }
  .tab {
    position: relative;
    padding: 10px 14px;
    font-size: 14.5px;
    font-weight: 500;
    color: var(--text-muted);
    text-decoration: none;
    transition: color var(--dur-fast);
  }
  .tab:hover {
    color: var(--white);
  }
  .tab.active {
    color: var(--white);
    font-weight: 600;
  }
  .tab.active::after {
    content: "";
    position: absolute;
    left: 14px;
    right: 14px;
    bottom: -1px;
    height: 2px;
    background: var(--accent);
  }
</style>
