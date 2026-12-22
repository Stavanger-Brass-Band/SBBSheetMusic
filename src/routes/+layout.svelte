<script lang="ts">
  import "../app.css";
  import { onMount, untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { fade } from "svelte/transition";
  import { page } from "$app/state";
  import { ThemeProvider } from "flowbite-svelte";
  import { auth } from "$lib/stores/auth.svelte";
  import { activeBand } from "$lib/stores/activeBand.svelte";
  import { organization } from "$lib/stores/organization.svelte";
  import Header from "$lib/components/Header.svelte";
  import { pageFade } from "$lib/utils/motion";
  import { pathAfterBandSwitch } from "$lib/navigation";

  let { children } = $props();

  // App-wide Flowbite overrides: all dialog (Modal) footers right-align their
  // actions.
  const flowbiteTheme = { modal: { footer: "justify-end" } };

  // Signed-out visitors never get here on a protected route — the gate is the
  // root load in `+layout.ts`.
  onMount(async () => {
    if (auth.isAuthenticated) await auth.loadRoles();
  });

  // `?band=<id>` switches to that band — the band picker's links, in the
  // account menu and in quick jump, which point at the page the reader is on.
  // They stay on it if the new band can show it (`pathAfterBandSwitch`), and the
  // page mounts afresh for the band (see `pageKey`). The parameter is an
  // instruction, not state, so it is cleared once carried out, as
  // `/roster?member=` is.
  $effect(() => {
    const requested = page.url.searchParams.get("band");
    if (!requested) return;
    untrack(() => void switchBandFromUrl(requested));
  });

  async function switchBandFromUrl(requested: string) {
    const url = new URL(page.url);
    url.searchParams.delete("band");
    const band = activeBand.choices.find((choice) => choice.id === requested);
    const destination =
      band && band.id !== activeBand.id
        ? pathAfterBandSwitch(
            url.pathname,
            auth.capabilitiesIn(band),
            band.organization.id !== activeBand.active?.organization.id,
          )
        : null;

    // A page that can't follow is left *before* the switch: switching first
    // would remount it for the new band, and a project page would then load its
    // project and switch straight back (`auth.followBand`).
    if (destination) await goto(destination, { replaceState: true });
    else
      await goto(`${url.pathname}${url.search}${url.hash}`, {
        replaceState: true,
        noScroll: true,
        keepFocus: true,
      });
    if (band) auth.switchBand(band.id);
  }

  // The organization's name and logo follow whoever is using the app: the site's
  // own before sign-in, the active band's organization after — so they are read
  // again whenever that organization changes.
  $effect(() => {
    void auth.isAuthenticated;
    void activeBand.active?.organization.id;
    untrack(() => void organization.load());
  });

  // A page's data belongs to the band it was fetched for, so switching bands
  // mounts the page afresh rather than leaving the old band's lists on screen.
  let pageKey = $derived(`${page.url.pathname}|${activeBand.id ?? ""}`);
</script>

<svelte:head>
  <title>Notearkiv - {organization.profile.shortName}</title>
</svelte:head>

<ThemeProvider theme={flowbiteTheme}>
  {#if auth.isAuthenticated}
    <Header />
    {#key pageKey}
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
