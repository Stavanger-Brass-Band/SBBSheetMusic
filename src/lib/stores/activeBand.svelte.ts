import { browser } from "$app/environment";
import type { BandChoice, Membership } from "$lib/types";
import { defaultBandId } from "$lib/utils/activeBand";

const CHOICES_KEY = "bandChoices";
const ACTIVE_BAND_KEY = "activeBandId";

/**
 * The bands cached from the last sign-in, or none if nothing usable is stored —
 * an older build or a hand-edit could have left anything there.
 */
function storedChoices(): BandChoice[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(CHOICES_KEY) ?? "");
    return Array.isArray(parsed)
      ? parsed.filter(
          (choice): choice is BandChoice =>
            typeof choice?.id === "string" &&
            typeof choice?.organization?.id === "string",
        )
      : [];
  } catch {
    return [];
  }
}

/**
 * The band the app works in, and the others the user could switch to.
 *
 * Every request carries the active band (`X-Band-Id`, see `client.ts`), which
 * narrows the lists to it, and the role flags count only its roles. Both are
 * cached so the first requests of a returning session already carry it; the
 * `auth` store refreshes them from `/users/me` on every start.
 *
 * Deliberately free of API imports: the client reads this on every request, so
 * anything this imported that imported the client would be a cycle. The bands
 * are read by `auth`, which hands them here.
 */
class ActiveBandState {
  #choices = $state<BandChoice[]>([]);
  #activeId = $state<string | null>(null);

  constructor() {
    if (browser) {
      this.#choices = storedChoices();
      const remembered = localStorage.getItem(ACTIVE_BAND_KEY);
      this.#activeId = this.#choices.some((choice) => choice.id === remembered)
        ? remembered
        : null;
    }
  }

  /** Every band the user can work in, grouped by organization. */
  get choices(): BandChoice[] {
    return this.#choices;
  }

  /** The active band, or `null` when the API knows no bands or the user has none. */
  get active(): BandChoice | null {
    return this.#choices.find((choice) => choice.id === this.#activeId) ?? null;
  }

  get id(): string | null {
    return this.active?.id ?? null;
  }

  /**
   * Whether there is a band to choose between. With one band the app never
   * mentions bands at all — that is the ordinary case.
   */
  get hasSeveral(): boolean {
    return this.#choices.length > 1;
  }

  /** The bands of one organization, in the order they are offered. */
  bandsOf(organizationId: string): BandChoice[] {
    return this.#choices.filter(
      (choice) => choice.organization.id === organizationId,
    );
  }

  /**
   * Takes a fresh band list and settles which is active: the one active before
   * while it is still on offer, else the default (`defaultBandId`).
   */
  setChoices(choices: BandChoice[], memberships: Membership[]): void {
    this.#choices = choices;
    this.#activeId = defaultBandId(choices, memberships, this.#activeId);
    this.#persist();
  }

  /** Makes `id` the active band. Refused, returning false, if it isn't on offer. */
  select(id: string): boolean {
    if (!this.#choices.some((choice) => choice.id === id)) return false;
    this.#activeId = id;
    this.#persist();
    return true;
  }

  clear(): void {
    this.#choices = [];
    this.#activeId = null;
    if (!browser) return;
    localStorage.removeItem(CHOICES_KEY);
    localStorage.removeItem(ACTIVE_BAND_KEY);
  }

  #persist(): void {
    if (!browser) return;
    localStorage.setItem(CHOICES_KEY, JSON.stringify(this.#choices));
    if (this.#activeId) localStorage.setItem(ACTIVE_BAND_KEY, this.#activeId);
    else localStorage.removeItem(ACTIVE_BAND_KEY);
  }
}

export const activeBand = new ActiveBandState();
