import { browser } from "$app/environment";
import { redirect } from "@sveltejs/kit";
import { auth } from "$lib/stores/auth.svelte";
import { loginUrl } from "$lib/utils/loginRedirect";

// Pure client-side SPA: no SSR, no prerendering of dynamic routes.
// adapter-static emits a single index.html fallback that boots this client.
export const ssr = false;
export const prerender = false;
export const csr = true;
export const trailingSlash = "never";

// Routes reachable without a session (login + the emailed reset-password link).
const PUBLIC_ROUTES = ["/login", "/reset-password"];

/**
 * The auth gate. It lives in the root load rather than the layout's `onMount`
 * because a page's own guard (`requireReadLibrary` & co.) runs in its load,
 * before anything mounts — and for a signed-out visitor every role flag is
 * false, so the guard would send a shared deep link to Hjem before the gate
 * could remember it. Parent loads run first, so this sees the original URL.
 */
export const load = ({ url }) => {
  if (browser && !auth.isAuthenticated && !PUBLIC_ROUTES.includes(url.pathname))
    // SvelteKit forbids `url.hash` in a load (a server never sees it), but this
    // load only acts in the browser, where the address bar has it.
    redirect(
      307,
      loginUrl({
        pathname: url.pathname,
        search: url.search,
        hash: window.location.hash,
      }),
    );
};
