export const LOGIN_PATH = "/login";

/**
 * Query param carrying where the user was headed when they were sent to the
 * login screen, so a shared deep link still lands on its page after signing in.
 */
export const REDIRECT_PARAM = "redirect";

/**
 * Query flag the login screen reads to explain that the session ran out rather
 * than the user signing out. Set by `auth.endExpiredSession`.
 */
export const SESSION_EXPIRED_PARAM = "expired";

const HOME_PATH = "/";

// Any origin works: it only lets `URL` resolve a relative path, and a target
// that resolves anywhere else is rejected.
const PLACEHOLDER_ORIGIN = "https://notearkiv.invalid";

/**
 * The login screen's URL, remembering `from` (the page the user was on or
 * headed to) unless that is Hjem, where signing in goes anyway.
 */
export function loginUrl(
  from: Pick<URL, "pathname" | "search" | "hash"> | null,
  { expired = false }: { expired?: boolean } = {},
): string {
  const params = new URLSearchParams();
  if (expired) params.set(SESSION_EXPIRED_PARAM, "1");

  const target = from ? safeRedirectTarget(pathOf(from)) : HOME_PATH;
  if (target !== HOME_PATH) params.set(REDIRECT_PARAM, target);

  const query = params.toString();
  return query ? `${LOGIN_PATH}?${query}` : LOGIN_PATH;
}

/**
 * Where to go after signing in, given the login URL's `redirect` value. Only a
 * path on this site is honoured — the param arrives in a link anyone can craft,
 * so `//evil.example`, `/\evil.example` and absolute URLs must never become a
 * navigation off the site. Anything unusable, and the login screen itself,
 * falls back to Hjem.
 */
export function safeRedirectTarget(value: string | null): string {
  if (!value?.startsWith("/")) return HOME_PATH;

  let resolved: URL;
  try {
    // Resolving normalises what browsers would (backslashes, stripped tabs
    // and newlines), so the origin check sees what navigation would see.
    resolved = new URL(value, PLACEHOLDER_ORIGIN);
  } catch {
    return HOME_PATH;
  }
  if (resolved.origin !== PLACEHOLDER_ORIGIN) return HOME_PATH;
  if (resolved.pathname === LOGIN_PATH) return HOME_PATH;

  return pathOf(resolved);
}

function pathOf(url: Pick<URL, "pathname" | "search" | "hash">): string {
  return `${url.pathname}${url.search}${url.hash}`;
}
