<script lang="ts">
  import { onMount } from "svelte";
  import { Modal, Label, Input, Toggle } from "flowbite-svelte";
  import {
    Plus,
    Pencil,
    Check,
    Upload,
    Trash2,
    Building2,
  } from "@lucide/svelte";
  import { organizations } from "$lib/api/organizations";
  import { auth } from "$lib/stores/auth.svelte";
  import { activeBand } from "$lib/stores/activeBand.svelte";
  import { organization } from "$lib/stores/organization.svelte";
  import type { Band, BandRequest } from "$lib/types";
  import {
    Badge,
    Button,
    EmptyState,
    LoadFailed,
    SaveIndicator,
    SAVED_VISIBLE_MS,
  } from "$lib/components/ui";
  import PageLoader from "$lib/components/PageLoader.svelte";

  /** The logo limit the API enforces — checked here so a refusal is explained up front. */
  const LOGO_MAX_BYTES = 1024 * 1024;
  const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];

  // The organization administered here: the active band's. An Admin is Admin in
  // an organization, so that is where the page acts.
  let organizationId = $derived(activeBand.active?.organization.id ?? null);

  let loading = $state(true);
  let loadFailed = $state(false);

  // Profil — the organization's names, saved together.
  let name = $state("");
  let shortName = $state("");
  let savingProfile = $state(false);
  let profileSaved = $state(false);
  let profileError = $state("");
  let profileSavedTimer: ReturnType<typeof setTimeout> | undefined;
  let canSaveProfile = $derived(!!name.trim() && !!shortName.trim());

  // Logo — applied the moment a file is picked, as the profile picture is.
  let logoInput = $state<HTMLInputElement>();
  let logoBusy = $state(false);
  let logoError = $state("");

  // Korps.
  let bands = $state<Band[]>([]);
  let bandOpen = $state(false);
  let editingBand = $state<Band | null>(null);
  let bandForm = $state({
    name: "",
    shortName: "",
    sortOrder: 1,
    active: true,
    allowSelfRegistration: false,
  });
  let savingBand = $state(false);
  let bandError = $state("");
  let canSaveBand = $derived(
    !!bandForm.name.trim() && !!bandForm.shortName.trim(),
  );

  async function load() {
    if (!organizationId) {
      loading = false;
      return;
    }
    loading = true;
    loadFailed = false;
    const [found, foundBands] = await Promise.all([
      organizations.get(organizationId).catch(() => undefined),
      organizations.bands(organizationId).catch(() => undefined),
    ]);
    loadFailed = !found || !foundBands;
    name = found?.name ?? "";
    shortName = found?.shortName ?? "";
    bands = foundBands ?? [];
    loading = false;
  }

  onMount(load);

  /**
   * Picks up a change everywhere it shows: the header and title read the
   * profile, and the band picker and role editor read the band list, which
   * comes with the signed-in user.
   */
  async function refreshEverywhere() {
    await Promise.all([organization.load(), auth.loadRoles()]);
  }

  async function saveProfile() {
    if (!organizationId || !canSaveProfile) return;
    savingProfile = true;
    profileError = "";
    const response = await organizations
      .update(organizationId, {
        name: name.trim(),
        shortName: shortName.trim(),
      })
      .catch(() => null);
    savingProfile = false;
    if (!response?.ok) {
      profileError = "Kunne ikke lagre profilen. Prøv igjen.";
      return;
    }
    profileSaved = true;
    clearTimeout(profileSavedTimer);
    profileSavedTimer = setTimeout(
      () => (profileSaved = false),
      SAVED_VISIBLE_MS,
    );
    await refreshEverywhere();
  }

  async function uploadLogo(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file || !organizationId) return;

    logoError = "";
    if (!LOGO_TYPES.includes(file.type)) {
      logoError = "Logoen må være PNG, JPEG eller WebP.";
      return;
    }
    if (file.size > LOGO_MAX_BYTES) {
      logoError = "Logoen kan være på høyst 1 MB.";
      return;
    }

    logoBusy = true;
    const response = await organizations
      .uploadLogo(organizationId, file)
      .catch(() => null);
    logoBusy = false;
    if (!response?.ok) {
      logoError = "Kunne ikke laste opp logoen. Prøv igjen.";
      return;
    }
    await organization.load();
  }

  async function removeLogo() {
    if (!organizationId) return;
    logoBusy = true;
    logoError = "";
    const response = await organizations
      .removeLogo(organizationId)
      .catch(() => null);
    logoBusy = false;
    if (!response?.ok) {
      logoError = "Kunne ikke fjerne logoen. Prøv igjen.";
      return;
    }
    await organization.load();
  }

  function openBand(band: Band | null) {
    editingBand = band;
    bandForm = band
      ? {
          name: band.name ?? "",
          shortName: band.shortName ?? "",
          sortOrder: band.sortOrder ?? 1,
          active: !band.inactive,
          allowSelfRegistration: band.allowSelfRegistration ?? false,
        }
      : {
          name: "",
          shortName: "",
          // After the last band, which is where a new one is usually wanted.
          sortOrder:
            Math.max(0, ...bands.map((each) => each.sortOrder ?? 0)) + 1,
          active: true,
          allowSelfRegistration: false,
        };
    bandError = "";
    bandOpen = true;
  }

  async function saveBand() {
    if (!organizationId || !canSaveBand) return;
    savingBand = true;
    bandError = "";
    const body: BandRequest = {
      name: bandForm.name.trim(),
      shortName: bandForm.shortName.trim(),
      sortOrder: bandForm.sortOrder,
      inactive: !bandForm.active,
      allowSelfRegistration: bandForm.allowSelfRegistration,
    };
    const response = await (
      editingBand?.id
        ? organizations.updateBand(organizationId, editingBand.id, body)
        : organizations.createBand(organizationId, body)
    ).catch(() => null);
    savingBand = false;
    if (!response?.ok) {
      bandError =
        response?.status === 409
          ? `Det finnes allerede et korps som heter «${body.name}».`
          : "Kunne ikke lagre korpset. Prøv igjen.";
      return;
    }
    bandOpen = false;
    bands =
      (await organizations.bands(organizationId).catch(() => null)) ?? bands;
    await refreshEverywhere();
  }
</script>

{#snippet bandStatus(band: Band)}
  {#if band.inactive}
    <Badge variant="neutral" dot>Inaktiv</Badge>
  {:else}
    <Badge variant="success" dot>Aktiv</Badge>
  {/if}
{/snippet}

<div class="sbb-list-head">
  <div class="title-cell">
    <h1 class="sbb-h1">Organisasjon</h1>
    <p class="lede">
      Navnet og logoen som vises i appen, og korpsene som deler notearkivet.
    </p>
  </div>
</div>

{#if loading}
  <PageLoader label="Laster organisasjonen…" />
{:else if !organizationId}
  <EmptyState
    title="Ingen organisasjon"
    description="Kontoen din er ikke knyttet til noen organisasjon ennå."
  >
    {#snippet icon()}<Building2 size={28} strokeWidth={1.6} />{/snippet}
  </EmptyState>
{:else if loadFailed}
  <LoadFailed
    title="Kunne ikke laste organisasjonen"
    description="Noe gikk galt da organisasjonen skulle hentes."
    onretry={load}
  />
{:else}
  <div class="columns">
    <section class="panel">
      <div class="panel-head">
        <h2 class="sbb-h3">Profil</h2>
        <SaveIndicator
          state={savingProfile ? "saving" : profileSaved ? "saved" : "idle"}
        />
      </div>
      <div class="fields">
        <div>
          <Label for="organizationName" class="mb-2">Navn</Label>
          <Input
            id="organizationName"
            value={name}
            oninput={(event) =>
              (name = (event.currentTarget as HTMLInputElement).value)}
          />
        </div>
        <div>
          <Label for="organizationShortName" class="mb-2">Kortnavn</Label>
          <Input
            id="organizationShortName"
            value={shortName}
            oninput={(event) =>
              (shortName = (event.currentTarget as HTMLInputElement).value)}
          />
          <p class="hint">Vises i fanen i nettleseren og der det er trangt.</p>
        </div>
      </div>
      {#if profileError}<p class="err">{profileError}</p>{/if}
      <div class="actions">
        <Button
          loading={savingProfile}
          disabled={!canSaveProfile}
          onclick={saveProfile}
        >
          <Check size={16} /> Lagre
        </Button>
      </div>

      <h3 class="sbb-overline logo-heading">Logo</h3>
      <div class="logo-row">
        <img
          class="logo"
          src={organization.profile.logoSrc}
          alt={`Logoen til ${organization.profile.name}`}
          width="64"
          height="64"
        />
        <div class="logo-actions">
          <input
            bind:this={logoInput}
            class="sr-only"
            type="file"
            accept={LOGO_TYPES.join(",")}
            onchange={uploadLogo}
          />
          <Button
            variant="secondary"
            size="sm"
            loading={logoBusy}
            onclick={() => logoInput?.click()}
          >
            <Upload size={15} /> Last opp logo
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={logoBusy}
            onclick={removeLogo}
          >
            <Trash2 size={15} /> Fjern
          </Button>
          <p class="hint">
            PNG, JPEG eller WebP, høyst 1 MB. Kvadratisk ser best ut.
          </p>
        </div>
      </div>
      {#if logoError}<p class="err">{logoError}</p>{/if}
    </section>

    <section class="panel">
      <div class="panel-head">
        <h2 class="sbb-h3">Korps</h2>
        <Button size="sm" onclick={() => openBand(null)}>
          <Plus size={15} /> Nytt korps
        </Button>
      </div>
      <p class="hint band-lead">
        Korpsene deler notearkivet, men har egne prosjekter og egen besetning.
      </p>
      <ul class="bands">
        {#each bands as band (band.id)}
          <li>
            <button
              type="button"
              class="band-row"
              onclick={() => openBand(band)}
            >
              <span class="band-name">
                {band.name}
                <!-- Only when it adds something: a band whose short name is its
                     name would read it twice. -->
                {#if band.shortName && band.shortName
                    .trim()
                    .toLowerCase() !== band.name?.trim().toLowerCase()}
                  <span class="band-short sbb-mono">{band.shortName}</span>
                {/if}
              </span>
              <span class="band-badges">
                {#if band.allowSelfRegistration}
                  <Badge variant="neutral">Åpen registrering</Badge>
                {/if}
                {@render bandStatus(band)}
                <Pencil size={15} />
              </span>
            </button>
          </li>
        {/each}
      </ul>
    </section>
  </div>
{/if}

<Modal
  title={editingBand ? "Rediger korps" : "Nytt korps"}
  bind:open={bandOpen}
  size="sm"
>
  <form class="space-y-4">
    <div>
      <Label for="bandName" class="mb-2">Navn</Label>
      <Input
        id="bandName"
        value={bandForm.name}
        oninput={(event) =>
          (bandForm.name = (event.currentTarget as HTMLInputElement).value)}
        placeholder="f.eks. SBB Ung"
      />
    </div>
    <div>
      <Label for="bandShortName" class="mb-2">Kortnavn</Label>
      <Input
        id="bandShortName"
        value={bandForm.shortName}
        oninput={(event) =>
          (bandForm.shortName = (
            event.currentTarget as HTMLInputElement
          ).value)}
        placeholder="f.eks. Ung"
      />
    </div>
    <div>
      <Label for="bandSortOrder" class="mb-2">Rekkefølge</Label>
      <Input
        id="bandSortOrder"
        type="number"
        min="1"
        value={bandForm.sortOrder}
        oninput={(event) =>
          (bandForm.sortOrder =
            Number((event.currentTarget as HTMLInputElement).value) || 1)}
      />
      <p class="hint">Korpsene listes i denne rekkefølgen i korpsvelgeren.</p>
    </div>
    <div class="toggle-field">
      <div class="tx">
        <Label for="bandActive">Aktiv</Label>
        <p class="hint">
          Et inaktivt korps forsvinner fra korpsvelgeren, og rollene i det gir
          ingen tilgang.
        </p>
      </div>
      <Toggle id="bandActive" bind:checked={bandForm.active} />
    </div>
    <div class="toggle-field">
      <div class="tx">
        <Label for="bandSelfRegistration">Åpen registrering</Label>
        <p class="hint">
          Lar nye brukere registrere seg selv i korpset. Ellers legger en
          administrator dem til.
        </p>
      </div>
      <Toggle
        id="bandSelfRegistration"
        bind:checked={bandForm.allowSelfRegistration}
      />
    </div>
  </form>
  {#if bandError}<p class="err">{bandError}</p>{/if}
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (bandOpen = false)}>Lukk</Button>
    <Button loading={savingBand} disabled={!canSaveBand} onclick={saveBand}>
      <Check size={16} /> Lagre
    </Button>
  {/snippet}
</Modal>

<style>
  .lede {
    margin: 10px 0 0;
    font-size: 14px;
    line-height: 1.5;
    color: var(--text-secondary);
  }
  .columns {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
    gap: 24px;
    align-items: start;
  }
  .panel {
    padding: 24px;
    background: var(--surface-card);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-lg);
  }
  .panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 16px;
  }
  .panel-head h2 {
    margin: 0;
    font-size: 20px;
  }
  .fields {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    margin-top: 16px;
  }
  .hint {
    margin: 6px 0 0;
    font-size: 12.5px;
    line-height: 1.45;
    color: var(--text-muted);
  }
  .err {
    margin-top: 12px;
    font-size: 13px;
    color: var(--danger);
  }
  .logo-heading {
    margin: 28px 0 12px;
  }
  .logo-row {
    display: flex;
    align-items: flex-start;
    gap: 16px;
  }
  .logo {
    flex-shrink: 0;
    width: 64px;
    height: 64px;
    object-fit: cover;
    border-radius: var(--radius-md);
    border: 1px solid var(--border-subtle);
  }
  .logo-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .logo-actions .hint {
    flex-basis: 100%;
    margin: 0;
  }
  .band-lead {
    margin: -8px 0 16px;
  }
  .bands {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .band-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    padding: 12px 14px;
    font-family: var(--font-text);
    text-align: left;
    color: var(--text-primary);
    background: var(--surface-sunken);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-md);
    cursor: pointer;
    transition: border-color var(--dur-fast);
  }
  .band-row:hover {
    border-color: var(--border-strong);
  }
  .band-name {
    display: flex;
    align-items: baseline;
    gap: 10px;
    font-weight: 600;
  }
  .band-short {
    font-size: 12px;
    font-weight: 400;
    color: var(--text-muted);
  }
  .band-badges {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--text-muted);
  }
  .toggle-field {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    padding: 16px;
    background: var(--surface-sunken);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-md);
  }
  .toggle-field .tx {
    min-width: 0;
  }
</style>
