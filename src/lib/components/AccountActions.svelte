<script lang="ts">
  import { User, LogOut, Check } from "@lucide/svelte";
  import { page } from "$app/state";
  import { auth } from "$lib/stores/auth.svelte";
  import { bandSwitchHref } from "$lib/navigation";
  import { activeBand } from "$lib/stores/activeBand.svelte";

  /**
   * What you can do with your own account: open your profile, or sign out.
   *
   * The two rows render side by side with `AccountIdentity` on both surfaces that
   * carry the account — the header's account dropdown and the stacked nav the
   * header drops open once it collapses — so the labels, the icons and signing out
   * itself are written once. `surface` is what separates them: in the dropdown the
   * rows are the items of an ARIA menu and sized for a pointer, in the stack they
   * are plain rows sized for a thumb.
   *
   * No wrapper element, so the host's own container is the rows' parent — which is
   * what `focusAdjacentItem` walks, and what the host styles.
   */
  let {
    surface = "dropdown",
    onSelect,
  }: {
    surface?: "dropdown" | "stacked";
    onSelect?: () => void;
  } = $props();

  let isDropdown = $derived(surface === "dropdown");

  // The band picker, here because the account is where you say who you are
  // acting as. Only with more than one band to choose — otherwise the app never
  // mentions bands. The organization is named under each band only when the
  // bands span more than one.
  let spansOrganizations = $derived(
    new Set(activeBand.choices.map((band) => band.organization.id)).size > 1,
  );

  function focusAdjacentItem(current: HTMLElement, direction: 1 | -1) {
    const items = Array.from(
      current.parentElement?.querySelectorAll<HTMLElement>(
        "[role='menuitem'], [role='menuitemradio']",
      ) ?? [],
    );
    const index = items.indexOf(current);
    items[(index + direction + items.length) % items.length]?.focus();
  }

  function onItemKeydown(event: KeyboardEvent) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusAdjacentItem(event.currentTarget as HTMLElement, 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusAdjacentItem(event.currentTarget as HTMLElement, -1);
    }
  }

  function logOut() {
    onSelect?.();
    auth.logout();
  }
</script>

{#if activeBand.hasSeveral}
  <span class="account-section" class:stacked={!isDropdown}>Korps</span>
  {#each activeBand.choices as band (band.id)}
    {@const isActive = band.id === activeBand.id}
    <!-- The other bands are links to this same page with `?band=`, which the
         layout carries out — staying here if the new band can show it — so
         quick jump can offer the same switch. The active one is a button that
         only closes the menu — choosing the band you are in changes nothing, so
         it mustn't navigate either. -->
    <svelte:element
      this={isActive ? "button" : "a"}
      type={isActive ? "button" : undefined}
      href={isActive ? undefined : bandSwitchHref(page.url, band.id)}
      class="account-action band-option"
      class:stacked={!isDropdown}
      class:current={isActive}
      role={isDropdown ? "menuitemradio" : undefined}
      aria-checked={isDropdown ? isActive : undefined}
      aria-current={!isDropdown && isActive ? "true" : undefined}
      tabindex="0"
      onclick={onSelect}
      onkeydown={isDropdown ? onItemKeydown : undefined}
    >
      <span class="account-action__icon">
        {#if isActive}<Check size={16} />{/if}
      </span>
      <span class="band-label">
        {band.name}
        {#if spansOrganizations}
          <span class="band-label__organization">{band.organization.name}</span>
        {/if}
      </span>
    </svelte:element>
  {/each}
  <span class="account-divider" role="separator"></span>
{/if}
<a
  href="/profile"
  class="account-action"
  class:stacked={!isDropdown}
  role={isDropdown ? "menuitem" : undefined}
  onclick={onSelect}
  onkeydown={isDropdown ? onItemKeydown : undefined}
>
  <span class="account-action__icon"><User size={16} /></span>
  Min profil
</a>
<button
  class="account-action"
  class:stacked={!isDropdown}
  role={isDropdown ? "menuitem" : undefined}
  onclick={logOut}
  onkeydown={isDropdown ? onItemKeydown : undefined}
>
  <span class="account-action__icon"><LogOut size={16} /></span>
  Logg ut
</button>

<style>
  .account-action {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 9px 10px;
    font-family: var(--font-text);
    font-size: 13.5px;
    font-weight: 500;
    color: var(--text-primary);
    background: transparent;
    border: none;
    border-radius: var(--radius-sm);
    text-align: left;
    text-decoration: none;
    cursor: pointer;
  }
  .account-action:hover {
    background: var(--surface-hover);
  }
  /* Thumb-sized rows, matching the stacked nav's links rather than the dropdown's
     pointer-sized items. */
  .account-action.stacked {
    gap: 12px;
    min-height: 44px;
    padding: 0 12px;
    font-size: 15px;
  }
  .account-action__icon {
    display: inline-flex;
    flex-shrink: 0;
    width: 16px;
    color: var(--text-muted);
  }
  .account-section {
    display: block;
    padding: 6px 10px 4px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-muted);
  }
  .account-section.stacked {
    padding: 8px 12px 4px;
  }
  .account-divider {
    display: block;
    height: 1px;
    margin: 6px 0;
    background: var(--border-subtle);
  }
  /* The band in use reads at a glance, not only by its tick: a brass tint and a
     heavier name. */
  .band-option.current {
    font-weight: 600;
    background: var(--accent-soft);
  }
  .band-option.current:hover {
    background: var(--accent-soft);
  }
  .band-option.current .account-action__icon {
    color: var(--accent);
  }
  .band-label {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .band-label__organization {
    font-size: 12px;
    font-weight: 400;
    color: var(--text-muted);
  }
</style>
