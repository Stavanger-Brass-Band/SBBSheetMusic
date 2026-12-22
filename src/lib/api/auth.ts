import { PUBLIC_API_BASE_URL } from "$env/static/public";
import type {
  AccessTokens,
  Band,
  InstrumentGroup,
  Membership,
  User,
} from "$lib/types";
import { membershipsOf } from "$lib/utils/activeBand";
import { profilePictureVersion } from "$lib/utils/profilePicture";
import type { ApiVersion } from "./client";

/**
 * Raw auth endpoints. These intentionally use bare `fetch` rather than the
 * shared client so there is no import cycle with the auth store (the client
 * calls `auth.endExpiredSession()` on 401, and the store calls these helpers).
 *
 * Auth runs on **v2**. v1's `/token` authenticates against the legacy HMAC
 * password hash, while every endpoint the app manages accounts through —
 * register, password update, forgot/reset password — is Identity-backed and
 * v2-only. Logging in on v1 validates a different credential than the one those
 * endpoints write, so an account created or reset in the app could not sign in
 * through it.
 */

const VERSION: ApiVersion = "2.0";

// On a failed grant `/token` answers 400 with a problem-details body (e.g.
// `type: "InvalidCredentialsError"`, `detail: "Username or password is
// incorrect"`) and no `access_token` — that absence is what marks failure.
export type TokenResponse = AccessTokens & {
  message?: string | null;
  type?: string | null;
  title?: string | null;
  detail?: string | null;
};

/**
 * Sign in with credentials. `/token` names this the `basic` grant (the docs
 * describe two grants: `basic` for username/password, `refresh_token` for
 * renewal); it issues the access + refresh token pair.
 */
export async function requestToken(
  email: string,
  password: string,
): Promise<TokenResponse> {
  const res = await fetch(
    `${PUBLIC_API_BASE_URL}/token?api-version=${VERSION}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body:
        "grant_type=basic" +
        `&username=${encodeURIComponent(email)}` +
        `&password=${encodeURIComponent(password)}`,
    },
  );

  // An error body is still JSON; an empty/non-JSON body counts as a failure
  // with no token rather than throwing out of the login flow.
  return (await res.json().catch(() => ({}))) as TokenResponse;
}

/**
 * Exchange a still-valid refresh token for a freshly rotated access + refresh
 * pair (the `refresh_token` grant on the same `/token` endpoint). Bare fetch,
 * like `requestToken`, so it never recurses through the shared client's own
 * 401 handling.
 */
export async function refreshTokens(
  refreshToken: string,
): Promise<TokenResponse> {
  const res = await fetch(
    `${PUBLIC_API_BASE_URL}/token?api-version=${VERSION}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body:
        "grant_type=refresh_token" +
        `&refresh_token=${encodeURIComponent(refreshToken)}`,
    },
  );

  return res.json();
}

/**
 * The outcome of reading the current user's profile.
 *
 * Failing has to be tellable from holding no roles: an empty `roles` array is a
 * real answer that should overwrite the cached access flags, while a read that
 * never landed has to leave them alone. `unauthorized` — a rejected token, the
 * one failure a refresh can undo — is kept apart from `failed` (offline, 5xx,
 * unreadable body), which no amount of refreshing helps and which must not end
 * the session.
 */
export type MeResult =
  | {
      status: "ok";
      /**
       * The user's own id, which nothing else tells the app: `/users/me` answers
       * to a token, not to an id, so this is where the signed-in user learns
       * their own — needed by anything addressing them by it, the profile-picture
       * endpoints included.
       */
      id: string | null;
      roles: string[];
      /**
       * Where those roles are held, per organization and band — `null` from an
       * API that predates organizations (see `membershipsOf`).
       */
      memberships: Membership[] | null;
      /** Ids of the parts the user plays — see `auth.assignedPartIds`. */
      partIds: string[];
      /** The instrument groups those parts belong to — see `auth.instrumentGroups`. */
      instrumentGroups: string[];
      name: string | null;
      email: string | null;
      /** The version of their profile picture, or `null` for none. */
      profilePictureVersion: string | null;
    }
  | { status: "unauthorized" }
  | { status: "failed" };

/**
 * The signed-in user's roles, identity and assigned parts — roles drive what UI
 * to show (admin vs music/project management), name, email and picture version are
 * display-only (the account menu), and the part ids let a set mark which of its
 * parts are this user's. `/users/me` answers for any authenticated user — it is reading *other*
 * users that needs admin — so the body, not the status code, is what matters.
 *
 * Bare fetch like the grants above, so the retry the shared client would have
 * given a 401 has to live with the caller: `auth.loadRoles()` does it, and owns
 * the refresh anyway.
 */
export async function fetchMe(token: string): Promise<MeResult> {
  const res = await fetch(
    `${PUBLIC_API_BASE_URL}/users/me?api-version=${VERSION}`,
    {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    },
  ).catch(() => null);

  if (!res) return { status: "failed" };
  if (res.status === 401) return { status: "unauthorized" };
  if (!res.ok) return { status: "failed" };

  try {
    const user = (await res.json()) as User;
    return {
      status: "ok",
      id: user.id ?? null,
      roles: user.roles ?? [],
      memberships: membershipsOf(user),
      partIds: (user.parts ?? [])
        .map((part) => part.id)
        .filter((id): id is string => !!id),
      // Deduplicated, and left in the order the parts arrived — the API returns
      // them by the catalogue's own sort order, which is the standard section
      // order, so the groups come out in that order for free.
      instrumentGroups: [
        ...new Set(
          (user.parts ?? [])
            .map((part) => part.instrumentGroup)
            .filter((group): group is InstrumentGroup => !!group),
        ),
      ],
      name: user.name ?? null,
      email: user.email ?? null,
      profilePictureVersion: profilePictureVersion(user),
    };
  } catch {
    // The response body is undefined in the OpenAPI document, so an empty or
    // non-JSON body is possible — it tells us nothing about the roles held.
    return { status: "failed" };
  }
}

/**
 * The bands of one organization, or `null` if they couldn't be read. Only
 * someone whose role reaches every band of the organization needs this — their
 * memberships don't name the bands (see `organizationsReachingEveryBand`).
 *
 * Bare fetch for the same reason as `fetchMe`: it is part of finding out who
 * signed in, which the auth store does, and the shared client imports that store.
 */
export async function fetchOrganizationBands(
  token: string,
  organizationId: string,
): Promise<Band[] | null> {
  const res = await fetch(
    `${PUBLIC_API_BASE_URL}/organizations/${encodeURIComponent(organizationId)}/bands?api-version=${VERSION}`,
    {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    },
  ).catch(() => null);
  if (!res?.ok) return null;
  return (await res.json().catch(() => null)) as Band[] | null;
}
