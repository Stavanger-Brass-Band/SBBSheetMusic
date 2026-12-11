<script lang="ts">
  import "../app.css";
  import { onMount } from "svelte";
  import { fade } from "svelte/transition";
  import { page } from "$app/state";
  import { ThemeProvider } from "flowbite-svelte";
  import { auth } from "$lib/stores/auth.svelte";
  import Header from "$lib/components/Header.svelte";
  import { pageFade } from "$lib/utils/motion";

  let { children } = $props();

  // App-wide Flowbite overrides: all dialog (Modal) footers right-align their
  // actions.
  const flowbiteTheme = { modal: { footer: "justify-end" } };

  // Signed-out visitors never get here on a protected route — the gate is the
  // root load in `+layout.ts`.
  onMount(async () => {
    if (auth.isAuthenticated) await auth.loadRoles();
  });
</script>

<ThemeProvider theme={flowbiteTheme}>
  {#if auth.isAuthenticated}
    <Header />
    {#key page.url.pathname}
      <main class="page" in:fade={pageFade()}>
        {@render children()}
      </main>
    {/key}
  {:else}
    {@render children()}
  {/if}
</ThemeProvider>

<style>
  .page {
    max-width: var(--container-max);
    margin: 0 auto;
    padding: calc(var(--header-height) + 24px) 24px 96px;
  }

  @media (max-width: 768px) {
    .page {
      padding-top: 96px;
    }
  }
</style>
