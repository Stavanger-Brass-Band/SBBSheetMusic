<script lang="ts">
  import { page } from "$app/state";
  import PracticeTool, {
    PRACTICE_TOOLS,
    practiceToolFrom,
  } from "$lib/components/practice/PracticeTool.svelte";

  /**
   * Øving — tools to practise with at home: a metronome, and a rhythm trainer
   * that plays a tuplet against the beats so it can be heard before it is
   * played.
   *
   * Open to every member and carries no guard: it reads nothing from the API,
   * so the root layout's auth gate is the only condition there is. The tool and
   * its settings are all in the URL (see `PracticeTool`).
   */
  let tool = $derived(practiceToolFrom(page.url.searchParams.get("tool")));
</script>

<div class="intro">
  <h1 class="sbb-h1">Øving</h1>
  <p>
    Metronom, og en rytmetrener som spiller kvintoler, septoler og andre
    oppdelinger mot slagene, så du hører hvordan de skal ligge.
  </p>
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
  <PracticeTool {tool} />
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
