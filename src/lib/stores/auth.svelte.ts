import { browser } from "$app/environment";
import { goto } from "$app/navigation";
import {
  fetchMe,
  fetchOrganizationBands,
  refreshTokens,
  requestToken,
  type MeResult,
  type TokenResponse,
} from "$lib/api/auth";
import { capabilitiesFrom, type Capabilities } from "$lib/roles";
import { activeBand } from "$lib/stores/activeBand.svelte";
import type { BandChoice, Membership } from "$lib/types";
import {
  bandChoicesFrom,
  effectiveRoles,
  organizationsReachingEveryBand,
  type OrganizationBands,
} from "$lib/utils/activeBand";
import { LOGIN_PATH, loginUrl } from "$lib/utils/loginRedirect";

const ACCESS_TOKEN_KEY = "access_token";
const REFRESH_TOKEN_KEY = "refresh_token";
const IS_ADMIN_KEY = "isAdmin";
const CAN_MANAGE_MUSIC_KEY = "canManageMusic";
const CAN_MANAGE_PROJECTS_KEY = "canManageProjects";
const CAN_READ_LIBRARY_KEY = "canReadLibrary";
const CAN_ACCESS_CATALOG_KEY = "canAccessCatalog";
const USER_ID_KEY = "userId";
const NAME_KEY = "name";
const EMAIL_KEY = "email";
const PROFILE_PICTURE_VERSION_KEY = "profilePictureVersion";
const ASSIGNED_PART_IDS_KEY = "assignedPartIds";
const INSTRUMENT_GROUPS_KEY = "instrumentGroups";
const MEMBERSHIPS_KEY = "memberships";
const LAST_USER_NAME_KEY = "lastUserName";

/**
 * A cached list of strings, or none if there is nothing usable stored. Anything
 * that isn't a list of strings is treated as absent rather than trusted — this is
 * parsed back out of localStorage, where an older build or a hand-edit could have
 * left something else.
 */
function storedStringList(key: string): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? "");
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string")
      : [];
  } catch {
    return [];
  }
}

/**
 * The cached memberships, or `null` when none are stored — which is also what an
 * API that predates organizations leaves behind. A list whose entries don't
 * carry an organization is treated as absent rather than trusted.
 */
function storedMemberships(): Membership[] | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(MEMBERSHIPS_KEY) ?? "");
    return Array.isArray(parsed) &&
      parsed.every(
        (membership) =>
          typeof membership?.organization?.id === "string" &&
          Array.isArray(membership?.roles),
      )
      ? (parsed as Membership[])
      : null;
  } catch {
    return null;
  }
}

/** Norwegian copy for a rejected sign-in — the API's body is English. */
function loginFailureMessage(data: TokenResponse): string {
  if (data.type === "InvalidCredentialsError")
    return "Feil e-post eller passord.";
  return data.detail ?? "Kunne ikke logge inn. Prøv igjen.";
}

/**
 * Authentication state and actions, modeled as a Svelte 5 rune class.
 * Replaces the old `store.js` (isAuthenticated/isAdmin writables) and
 * `authentication.js`. Components read `auth.isAuthenticated` / `auth.isAdmin`
 * directly — no `$` store prefix.
 */
class AuthState {
  #isAuthenticated = $state(false);
  #isAdmin = $state(false);
  // Music-catalogue management (sets, parts, categories): Admin or
  // Noteansvarlig. User administration stays gated on `#isAdmin` alone.
  #canManageMusic = $state(false);
  // Project management is its own, wider grant — Prosjektleder holds it without
  // any of the catalogue rights above.
  #canManageProjects = $state(false);
  // Reading the whole library (every set and project, running or not): Admin,
  // Noteansvarlig or Arkivleser.
  #canReadLibrary = $state(false);
  // Any catalog access at all — the above plus Musikant, who is narrowed to the
  // active projects. Without it the API serves no sets, projects or download
  // tokens, so the UI offers none either.
  #canAccessCatalog = $state(false);
  // The signed-in user's own id, which only `/users/me` can tell us — the token
  // carries no id the app can read. Held for the things that address this user
  // by id rather than by token: their profile picture, and telling their own
  // avatar apart from anyone else's.
  #userId = $state<string | null>(null);
  // Display-only identity for the account menu — never used for access
  // decisions, so unlike the flags above a stale or missing value only means a
  // blank line in the menu, not a wrongly shown control.
  #name = $state<string | null>(null);
  #email = $state<string | null>(null);
  // The version of their profile picture, or null for none. Cached with the name
  // so the header can draw the picture on the first paint of a returning session
  // rather than after `loadRoles` lands.
  #profilePictureVersion = $state<string | null>(null);
  // The parts this user plays. Display-only in the same sense as the name above:
  // it decides which of a set's parts get marked as theirs and offered as a
  // batch, never whether a download is allowed — the API authorises every one of
  // those on its own, so a stale list can mislabel a tile but not open anything.
  #assignedPartIds = $state<string[]>([]);
  // The instrument groups those parts fall in — what the account menu names under
  // the user's name, since a section is the thing that explains which notes they
  // are shown. Display-only for the same reason as the ids above.
  #instrumentGroups = $state<string[]>([]);
  // Where the user's roles are held, per organization and band — what the
  // flags above are worked out from for the active band, and again whenever it
  // changes. `null` from an API that predates organizations, whose flat role
  // list decides on its own.
  #memberships = $state<Membership[] | null>(null);
  // One in-flight refresh shared by every 401 that races for it — the grant
  // rotates the refresh token, so a second concurrent call would spend an
  // already-consumed token and fail.
  #refreshInFlight: Promise<boolean> | null = null;

  constructor() {
    if (browser) {
      this.#isAuthenticated = this.accessToken !== null;
      this.#isAdmin = localStorage.getItem(IS_ADMIN_KEY) === "true";
      this.#canManageMusic =
        localStorage.getItem(CAN_MANAGE_MUSIC_KEY) === "true";
      this.#canManageProjects =
        localStorage.getItem(CAN_MANAGE_PROJECTS_KEY) === "true";
      this.#canReadLibrary =
        localStorage.getItem(CAN_READ_LIBRARY_KEY) === "true";
      // Absent counts as allowed, unlike every flag above. This one gates the
      // *member* side of the app, and it is only cached to have an answer before
      // `loadRoles` lands: a session that predates the flag would otherwise be
      // turned away from the archive on its first load after a deploy. Guessing
      // generously costs nothing — the API is what actually refuses.
      this.#canAccessCatalog =
        localStorage.getItem(CAN_ACCESS_CATALOG_KEY) !== "false";
      this.#userId = localStorage.getItem(USER_ID_KEY);
      this.#name = localStorage.getItem(NAME_KEY);
      this.#email = localStorage.getItem(EMAIL_KEY);
      this.#profilePictureVersion = localStorage.getItem(
        PROFILE_PICTURE_VERSION_KEY,
      );
      this.#assignedPartIds = storedStringList(ASSIGNED_PART_IDS_KEY);
      this.#instrumentGroups = storedStringList(INSTRUMENT_GROUPS_KEY);
      this.#memberships = storedMemberships();
    }
  }

  get isAuthenticated(): boolean {
    return this.#isAuthenticated;
  }

  get isAdmin(): boolean {
    return this.#isAdmin;
  }

  get canManageMusic(): boolean {
    return this.#canManageMusic;
  }

  get canManageProjects(): boolean {
    return this.#canManageProjects;
  }

  get canReadLibrary(): boolean {
    return this.#canReadLibrary;
  }

  get canAccessCatalog(): boolean {
    return this.#canAccessCatalog;
  }

  /**
   * The signed-in user's own id, or `null` before `loadRoles` has ever landed.
   * Used to address them on the endpoints that take an id — their profile
   * picture — and to recognise their own row among other users'.
   */
  get userId(): string | null {
    return this.#userId;
  }

  /** The signed-in user's display name, for the account menu. */
  get name(): string | null {
    return this.#name;
  }

  /** The signed-in user's email, for the account menu. */
  get email(): string | null {
    return this.#email;
  }

  /**
   * The version of the signed-in user's profile picture, or `null` when they have
   * none — what the header's avatar asks for its picture with.
   */
  get profilePictureVersion(): string | null {
    return this.#profilePictureVersion;
  }

  /**
   * Ids of the parts the signed-in user plays, empty when none are assigned. A
   * set view matches these against its own parts to mark which are the user's;
   * holding none simply means nothing is marked.
   */
  get assignedPartIds(): string[] {
    return this.#assignedPartIds;
  }

  /**
   * The instrument groups the user's parts belong to, in section order and
   * without repeats. Usually one; empty when no parts are assigned, in which case
   * the account menu simply names no section.
   */
  get instrumentGroups(): string[] {
    return this.#instrumentGroups;
  }

  /**
   * The signed-in user's memberships, or `null` from an API that predates
   * organizations — in which case there are no bands to choose between either.
   */
  get memberships(): Membership[] | null {
    return this.#memberships;
  }

  /**
   * What the user may do once `band` is active, without making it active — for
   * deciding where a band switch should land before it happens.
   */
  capabilitiesIn(band: BandChoice): Capabilities {
    return capabilitiesFrom(effectiveRoles(this.#memberships, band, []));
  }

  /**
   * Makes `bandId` the active band and recounts the role flags for it. Answers
   * whether it switched: a band the user can't work in is refused, and choosing
   * the band already active changes nothing.
   */
  switchBand(bandId: string): boolean {
    if (bandId === activeBand.id || !activeBand.select(bandId)) return false;
    this.#applyCapabilities(
      effectiveRoles(this.#memberships, activeBand.active, []),
    );
    return true;
  }

  /**
   * Follows a link into another of the user's bands: a project belongs to one
   * band, so opening it from a shared link or a search makes that band active.
   * A band they can't work in is left alone — the API refuses the project then.
   */
  followBand(bandId: string | null | undefined): boolean {
    return bandId ? this.switchBand(bandId) : false;
  }

  /**
   * The same for a set, part or category, which belong to an organization
   * rather than a band: when it is another organization's, its first band the
   * user can work in becomes active.
   */
  followOrganization(organizationId: string | null | undefined): boolean {
    if (
      !organizationId ||
      activeBand.active?.organization.id === organizationId
    )
      return false;
    const band = activeBand.bandsOf(organizationId)[0];
    return band ? this.switchBand(band.id) : false;
  }

  /**
   * The bearer token for the current session, or `null` when there is none.
   * A literal `"undefined"` can be left behind by an older build that stored a
   * missing token verbatim, so it counts as absent.
   */
  get accessToken(): string | null {
    if (!browser) return null;
    const token = localStorage.getItem(ACCESS_TOKEN_KEY);
    return token && token !== "undefined" ? token : null;
  }

  get refreshToken(): string | null {
    if (!browser) return null;
    const token = localStorage.getItem(REFRESH_TOKEN_KEY);
    return token && token !== "undefined" ? token : null;
  }

  get lastUserName(): string | null {
    return browser ? localStorage.getItem(LAST_USER_NAME_KEY) : null;
  }

  async login(
    email: string,
    password: string,
  ): Promise<{ success: boolean; message: string }> {
    localStorage.setItem(LAST_USER_NAME_KEY, email);

    // Success is the presence of a token, not the absence of an error field:
    // the failure body carries neither `access_token` nor a `message`.
    const data = await requestToken(email, password);
    if (data.access_token) {
      this.#storeTokens(data);
      this.#isAuthenticated = true;
      await this.loadRoles();
      return { success: true, message: "" };
    }

    this.#isAuthenticated = false;
    return { success: false, message: loginFailureMessage(data) };
  }

  /**
   * Renew an expired access token using the stored refresh token, single-flight
   * so racing 401s share one rotation. Returns whether a fresh token is now in
   * place — callers use that to decide between replaying the request and ending
   * the session. Never throws.
   *
   * `staleToken` is the access token the rejected request actually sent. If the
   * stored one has moved on since, another 401 has already renewed the session
   * and the caller need only replay; rotating again on top of that would spend a
   * perfectly good token pair for nothing. Requests fired together on page load
   * are the ones that race this way — the later 401s land after the first has
   * already finished refreshing.
   */
  refreshSession(staleToken?: string | null): Promise<boolean> {
    const current = this.accessToken;
    if (staleToken && current && current !== staleToken)
      return Promise.resolve(true);

    this.#refreshInFlight ??= this.#doRefresh().finally(() => {
      this.#refreshInFlight = null;
    });
    return this.#refreshInFlight;
  }

  async #doRefresh(): Promise<boolean> {
    const token = this.refreshToken;
    if (!this.#isAuthenticated || !token) return false;

    const data = await refreshTokens(token).catch(() => null);
    if (data?.access_token) {
      this.#storeTokens(data);
      return true;
    }
    return false;
  }

  #storeTokens(data: TokenResponse): void {
    if (!browser) return;
    if (data.access_token)
      localStorage.setItem(ACCESS_TOKEN_KEY, data.access_token);
    // The refresh grant rotates the pair, so persist the new refresh token too.
    if (data.refresh_token)
      localStorage.setItem(REFRESH_TOKEN_KEY, data.refresh_token);
  }

  /**
   * Refresh the cached role flags and identity from `/users/me`.
   *
   * The read is retried once behind a token renewal, because the first request
   * of a returning session routinely meets an expired access token while the
   * refresh token is still good. `/users/me` doesn't go through the shared
   * client, so nothing else would retry it: the roles came back empty and every
   * role-gated control — the admin nav links most visibly — stayed hidden until
   * the next full page load.
   *
   * Everything cached here is rewritten only from an answer we actually got. An
   * empty `roles` array is such an answer and rightly demotes, but a read that
   * failed leaves the values cached from the last successful one — otherwise a
   * single flaky request strips the user's access from the UI, and persists
   * that.
   */
  async loadRoles(): Promise<void> {
    const sentWith = this.accessToken;
    let result = await this.#readMe(sentWith);

    if (
      result.status === "unauthorized" &&
      (await this.refreshSession(sentWith))
    ) {
      result = await this.#readMe(this.accessToken);
    }

    if (result.status === "ok") {
      await this.#loadBands(result.memberships, this.accessToken);
      this.#applyMe(result);
      return;
    }

    // A token the API still rejects once a refresh has been spent is done —
    // the same conclusion the shared client draws for any other request.
    if (result.status === "unauthorized") this.endExpiredSession();
  }

  /**
   * Settles the bands on offer and the active one. Bands reached through an
   * organization role aren't in the memberships, so those organizations' band
   * lists are read; one that can't be read only narrows the choice to the
   * user's own bands. No memberships at all means no bands, as before
   * organizations existed.
   */
  async #loadBands(
    memberships: Membership[] | null,
    token: string | null,
  ): Promise<void> {
    if (!memberships) {
      activeBand.clear();
      return;
    }
    const organizations = organizationsReachingEveryBand(memberships);
    const organizationBands: OrganizationBands[] = await Promise.all(
      organizations.map(async (organization) => ({
        organization,
        bands: token
          ? ((await fetchOrganizationBands(token, organization.id)) ?? [])
          : [],
      })),
    );
    activeBand.setChoices(
      bandChoicesFrom(memberships, organizationBands),
      memberships,
    );
  }

  /** One `/users/me` read with the given token, or `unauthorized` if none. */
  async #readMe(token: string | null): Promise<MeResult> {
    return token ? fetchMe(token) : { status: "unauthorized" };
  }

  #applyMe(me: Extract<MeResult, { status: "ok" }>): void {
    this.#memberships = me.memberships;
    this.#applyCapabilities(
      effectiveRoles(me.memberships, activeBand.active, me.roles),
    );
    this.#userId = me.id;
    this.#name = me.name;
    this.#email = me.email;
    this.#profilePictureVersion = me.profilePictureVersion;
    this.#assignedPartIds = me.partIds;
    this.#instrumentGroups = me.instrumentGroups;

    if (browser) {
      this.#persist(
        MEMBERSHIPS_KEY,
        this.#memberships && JSON.stringify(this.#memberships),
      );
      this.#persist(USER_ID_KEY, this.#userId);
      this.#persist(PROFILE_PICTURE_VERSION_KEY, this.#profilePictureVersion);
      if (this.#name !== null) localStorage.setItem(NAME_KEY, this.#name);
      else localStorage.removeItem(NAME_KEY);
      if (this.#email !== null) localStorage.setItem(EMAIL_KEY, this.#email);
      else localStorage.removeItem(EMAIL_KEY);
      localStorage.setItem(
        ASSIGNED_PART_IDS_KEY,
        JSON.stringify(this.#assignedPartIds),
      );
      localStorage.setItem(
        INSTRUMENT_GROUPS_KEY,
        JSON.stringify(this.#instrumentGroups),
      );
    }
  }

  /** Sets and caches the role flags the given roles grant. */
  #applyCapabilities(roles: string[]): void {
    const capabilities = capabilitiesFrom(roles);
    this.#isAdmin = capabilities.isAdmin;
    this.#canManageMusic = capabilities.canManageMusic;
    this.#canManageProjects = capabilities.canManageProjects;
    this.#canReadLibrary = capabilities.canReadLibrary;
    this.#canAccessCatalog = capabilities.canAccessCatalog;

    if (!browser) return;
    localStorage.setItem(IS_ADMIN_KEY, String(this.#isAdmin));
    localStorage.setItem(CAN_MANAGE_MUSIC_KEY, String(this.#canManageMusic));
    localStorage.setItem(
      CAN_MANAGE_PROJECTS_KEY,
      String(this.#canManageProjects),
    );
    localStorage.setItem(CAN_READ_LIBRARY_KEY, String(this.#canReadLibrary));
    localStorage.setItem(
      CAN_ACCESS_CATALOG_KEY,
      String(this.#canAccessCatalog),
    );
  }

  /** Stores a nullable value, or clears the key when there is nothing to store. */
  #persist(key: string, value: string | null): void {
    if (value !== null) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  }

  /**
   * Signs the user out at their own request. Hard-navigates to /login rather
   * than an SPA `goto`: flipping the reactive auth flags in place would remount
   * the current page — re-running its onMount data fetch — in the layout's
   * signed-out branch before we leave, firing a request that can only 401.
   * Clearing storage and reloading lets a fresh AuthState read the signed-out
   * state cleanly (and drops all in-memory session state for free).
   */
  logout(): void {
    this.#clearStoredSession();
    if (browser) window.location.assign(LOGIN_PATH);
  }

  /**
   * Ends a session the API has stopped accepting. Reached only once a refresh
   * has already been tried and failed (or there was no refresh token), so an
   * expired session here can only mean signing in again — but the login screen
   * is told why, otherwise the user is dropped out of whatever they were doing
   * with no explanation.
   *
   * The page they were on is remembered, so signing in again puts them back.
   *
   * Every concurrent 401 lands here, so only the first still has a session to
   * end; the rest would otherwise each queue their own navigation.
   */
  endExpiredSession(): void {
    if (!this.#isAuthenticated) return;
    this.#clearSession();
    goto(loginUrl(browser ? window.location : null, { expired: true }));
  }

  /** Wipes the persisted session (tokens + role flags), leaving state alone. */
  #clearStoredSession(): void {
    if (!browser) return;
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(IS_ADMIN_KEY);
    localStorage.removeItem(CAN_MANAGE_MUSIC_KEY);
    localStorage.removeItem(CAN_MANAGE_PROJECTS_KEY);
    localStorage.removeItem(CAN_READ_LIBRARY_KEY);
    localStorage.removeItem(CAN_ACCESS_CATALOG_KEY);
    localStorage.removeItem(USER_ID_KEY);
    localStorage.removeItem(NAME_KEY);
    localStorage.removeItem(EMAIL_KEY);
    localStorage.removeItem(PROFILE_PICTURE_VERSION_KEY);
    localStorage.removeItem(ASSIGNED_PART_IDS_KEY);
    localStorage.removeItem(INSTRUMENT_GROUPS_KEY);
    localStorage.removeItem(MEMBERSHIPS_KEY);
    activeBand.clear();
  }

  #clearSession(): void {
    this.#clearStoredSession();
    this.#isAuthenticated = false;
    this.#isAdmin = false;
    this.#canManageMusic = false;
    this.#canManageProjects = false;
    this.#canReadLibrary = false;
    // Back to the constructor's generous default rather than false. Signing in
    // again without a reload reuses this instance, and the login screen sends
    // the user on to Hjem before `loadRoles` lands — a false here made Hjem skip
    // fetching the active projects and show none until the next page load.
    this.#canAccessCatalog = true;
    this.#userId = null;
    this.#name = null;
    this.#email = null;
    this.#profilePictureVersion = null;
    this.#assignedPartIds = [];
    this.#instrumentGroups = [];
    this.#memberships = null;
  }
}

export const auth = new AuthState();
