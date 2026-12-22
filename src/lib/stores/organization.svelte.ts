import { browser } from "$app/environment";
import { buildUrl } from "$lib/api/client";
import { organizations } from "$lib/api/organizations";
import { activeBand } from "$lib/stores/activeBand.svelte";
import { auth } from "$lib/stores/auth.svelte";

const PROFILE_KEY = "organizationProfile";

/**
 * The organization the login page names before anyone has signed in. There is
 * one site, and it is SBB's, until the product gets a name and domain of its own
 * (an open question in the multi-band spec).
 */
const SIGNED_OUT_SLUG = "sbb";

/** The organization as the app presents it: names, and a logo to show. */
export interface OrganizationProfile {
  name: string;
  shortName: string;
  /** An `<img>`-loadable logo: the organization's own, or the bundled one. */
  logoSrc: string;
}

/**
 * What the app showed before organizations had profiles, and still shows until
 * one is read — or when the organization has uploaded no logo. SBB's, because it
 * is the only organization there is.
 */
const FALLBACK_PROFILE: OrganizationProfile = {
  name: "Stavanger Brass Band",
  shortName: "SBB",
  logoSrc: "/img/logo.jpg",
};

function storedProfile(): OrganizationProfile | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "");
    return typeof parsed?.name === "string" &&
      typeof parsed?.shortName === "string" &&
      typeof parsed?.logoSrc === "string"
      ? parsed
      : null;
  } catch {
    return null;
  }
}

/**
 * The name and logo of the organization in use — the active band's, or the
 * site's own before sign-in — for the header, the login page, the page title
 * and the roster's lead. Cached so a returning session paints the right name at
 * once, and kept to the fallback whenever the API can't say.
 */
class OrganizationState {
  #profile = $state<OrganizationProfile>(FALLBACK_PROFILE);

  constructor() {
    if (browser) this.#profile = storedProfile() ?? FALLBACK_PROFILE;
  }

  get profile(): OrganizationProfile {
    return this.#profile;
  }

  /**
   * Reads the profile for whoever is using the app. Signed in, the slug comes
   * from the organization record (which takes a membership); the names and the
   * logo then come from its public profile, because that logo needs no token.
   */
  async load(): Promise<void> {
    let slug = SIGNED_OUT_SLUG;
    if (auth.isAuthenticated) {
      const organizationId =
        activeBand.active?.organization.id ??
        auth.memberships?.[0]?.organization.id;
      if (!organizationId) return;
      const organization = await organizations
        .get(organizationId)
        .catch(() => undefined);
      if (!organization?.slug) return;
      slug = organization.slug;
    }

    const found = await organizations.getPublic(slug).catch(() => undefined);
    if (!found?.name) return;
    this.#profile = {
      name: found.name,
      shortName: found.shortName || found.name,
      logoSrc: found.logoUrl
        ? buildUrl(found.logoUrl, "2.0")
        : FALLBACK_PROFILE.logoSrc,
    };
    if (browser)
      localStorage.setItem(PROFILE_KEY, JSON.stringify(this.#profile));
  }
}

export const organization = new OrganizationState();
