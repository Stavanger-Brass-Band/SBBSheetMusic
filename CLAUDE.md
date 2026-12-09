# CLAUDE.md

Guidance for working in this repo. Read this before making changes.

## What this is

**Notearkiv** — Stavanger Brass Band's members' sheet-music archive. A
**SvelteKit static SPA** (Svelte 5 runes, TypeScript) that talks to an external
.NET "Sheetmusic API". UI text is **Norwegian (Bokmål)**. See `README.md` for
architecture and deployment.

## Commands

| Command           | What                                             |
| ----------------- | ------------------------------------------------ |
| `npm run dev`     | Vite dev server on **port 5100**                 |
| `npm run build`   | Static build to `build/`                         |
| `npm run check`   | `svelte-kit sync` + `svelte-check` (types)       |
| `npm run lint`    | `prettier --check` + `eslint`                    |
| `npm run format`  | `prettier --write`                               |
| `npm test`        | Vitest unit tests (`src/**/*.test.ts`), one pass |
| `npm run api:gen` | Regenerate API types from the live OpenAPI specs |

**Always run `npm run check`, `npm run lint` and `npm test` before considering
work done.**
All three must be clean (0 errors). Run `npm run format` to fix Prettier issues.
Use the **PowerShell** tool for commands (Windows); the Bash tool prints a
harmless `ng completion` warning.

## Code quality

Write clean, readable, maintainable code. These apply everywhere:

- **DRY — reuse what exists.** Before writing logic, check for an existing
  helper/component and use it: API calls go through `src/lib/api/*` (never raw
  `fetch` in components), dates through `src/lib/utils/date.ts`, PDF downloads
  through `src/lib/utils/download.ts`, shared UI through
  `src/lib/components/ui/*`. If you copy-paste a block, extract it instead.
- **Rule of three / avoid premature abstraction.** Don't build a generic
  abstraction for a single caller. Extract a helper/component once a pattern
  genuinely repeats (≈3×). Keep it simple (KISS) and don't add config/options
  nothing uses (YAGNI).
- **Small, focused units.** One component/function does one thing. If a
  component grows past a few responsibilities or a function past a screenful,
  split it. Prefer pure functions; isolate side effects (API, navigation).
- **Write human-readable code — spell names out in full.** Code is read far
  more often than it's written, so always favour clarity over brevity. Don't
  shorten or abbreviate identifiers: prefer `index` over `idx`, `button` over
  `btn`, `count` over `cnt`, `selectedIds` over `selIds`, `loadingMore` over
  `ldMore`. Names should be descriptive and intention-revealing, in the
  codebase's language (Norwegian UI strings, English code identifiers). The
  only short forms to use are ones genuinely universal (`id`, `url`, `api`) or
  an idiomatic loop index (`i`). This applies to variables, functions,
  parameters, types, and CSS classes alike — and avoid single-letter or cryptic
  names that force the reader to decode intent.
- **Types over `any`.** Lean on the generated API types and `src/lib/types`.
  Don't reach for `any`/`as` to silence the checker — model the data correctly.
- **Handle the unhappy paths.** Cover loading, empty, and error states for
  anything async (see existing pages for the pattern). Don't leave a spinner
  that can hang forever.
- **Comments explain _why_, not _what_.** The code says what; a comment
  justifies a non-obvious choice, workaround, or constraint. Delete dead code
  and stale comments rather than commenting them out.
- **Match the surrounding code.** Mirror nearby files' structure, naming, and
  idioms so the codebase reads as one hand. Let Prettier/ESLint format — don't
  hand-format against them.

## Svelte 5 conventions (this is a runes codebase)

- Use **runes**: `$state`, `$derived`, `$props`, `$effect`. No legacy
  `export let` / `$:` reactive statements.
- Use **event attributes** (`onclick`, `oninput`, `onsubmit`) — not the legacy
  `on:` directives, and no event modifiers (call `e.preventDefault()` yourself).
- Use **snippets** (`{#snippet}` / `{@render}`), not slots.
- `page` comes from **`$app/state`** (not `$app/stores`); navigate with `goto`
  from `$app/navigation`.
- Route params are typed `string | undefined`; assert with `!` for guaranteed
  params: `let id = $derived(page.params.id!)`.
- **Do not `bind:value` to nullable API fields** — Flowbite/typed inputs reject
  `null`. Use `value={x ?? ""}` + `oninput` and assign back (see
  `MusicSetModalBody.svelte`).
- Set-part `{#each}` lists are intentionally **unkeyed** — `musicPartId` is not
  unique across a set's parts and keying on it crashes (`each_key_duplicate`).
  `svelte/require-each-key` is disabled in `eslint.config.js` for this reason.

## State

Global state is **rune-class singletons** in `src/lib/stores/*.svelte.ts`:

- `auth` (`auth.svelte.ts`) — `auth.isAuthenticated`, `auth.isAdmin`,
  `login()/checkAdmin()/logout()`. Seeded from `localStorage`. Read it directly
  in components (no `$` prefix).
- `catalog` (`catalog.svelte.ts`) — cached music sets / active projects. **Mutate
  via its methods** (`setMusicSets`, `addMusicSet`, …), never by mutating arrays
  in components.

## API layer (`src/lib/api/`)

- **Never edit `schema.v1.d.ts` / `schema.v2.d.ts`** — they're generated by
  `npm run api:gen` (`openapi-typescript` against the live specs). Regenerate
  when the backend changes and commit the result.
- **Both versions generate from the test environment's OpenAPI documents**
  (`/openapi/1.0.json`, `/openapi/2.0.json`), browsable as Scalar docs at
  `/scalar`. These replaced the old Swashbuckle `/swagger/{version}/swagger.json`
  routes, which no longer exist. Generating from test means the schemas can run
  ahead of prod — they're expected to ship alongside the API release.
- The documents declare every `int32` as `["integer","string"]`, so
  `openapi-typescript` widens numeric fields to `number | string`. The affected
  fields the app does arithmetic on are pinned back to `number` in
  `src/lib/types/index.ts` — see the note there.
- `client.ts` is a thin typed fetch wrapper: it injects the `Authorization`
  bearer header and the required **`?api-version`** query param, and calls
  `auth.endExpiredSession()` on `401`. Create a client per version with
  `createClient("2.0" | "1.0")`.
- **Token refresh.** v2's `/token` supports two grants via `grant_type`:
  `basic` (username/password, sent by `requestToken`) and `refresh_token`
  (rotates the pair, sent by `refreshTokens`). Login stores both tokens; the
  shared `client` intercepts a 401, calls `auth.refreshSession()` once
  (single-flight — the grant rotates the refresh token, so concurrent refreshes
  would spend a consumed one) and replays the request. Only if refresh is
  missing or rejected does `endExpiredSession()` send the user to
  `/login?expired=1`.
- **Version split:** sheetmusic-set, user and auth endpoints → **v2.0**;
  projects, parts, categories → **v1.0**.
- **Auth must stay on v2.** v1's `/token` validates the _legacy HMAC_ password
  hash; v2's validates the **Identity** one, and the endpoints that write
  passwords (register, update, forgot/reset) are Identity-backed — `forgot`/
  `reset` exist only on v2. Mixing the two means accounts created or reset in the
  app can't sign in. `auth.isAdmin` comes from the **roles on `/users/me`**, not
  its status code: that endpoint answers for any authenticated user, so a 200
  proves nothing. The role is named **`Admin`** (`ADMIN_ROLE` in
  `src/lib/api/auth.ts`) — _not_ `Administrator`, despite the endpoint summaries
  saying "Requires Administrator privileges". Nothing lists the available roles,
  so the only way to read a role name back is the `roles` array on a user.
- App-facing types live in `src/lib/types/` as aliases over the generated
  `components["schemas"]`, plus a few hand-authored types where the spec leaves
  responses undefined (`User`).
- **OData query options** — flat query-string params on every collection
  endpoint (sets, projects, parts, categories): `$search` (free text), `$filter`
  (e.g. `archiveNumber gt 100`), `$orderby` (comma separated `field [asc|desc]`,
  e.g. `composer asc,title desc`), `$top`, `$skip`, `$expand` (related
  collections, e.g. `parts`). The sets endpoint also takes a plain `category`
  param matching on category name. Responses are bare arrays (no total-count
  envelope) → offset paging with "load more". The archive and the project list
  drive search, sorting and paging entirely server-side through these, keeping
  the state in the URL — shared helpers in `src/lib/utils/listQuery.ts`, sortable
  columns via the `SortableTableHeader` UI primitive.
- **Profile pictures need the token, so they can't be an `<img src>`.**
  `GET /users/{id}/profile-picture` (v2) is bearer-authenticated like every other
  endpoint — there is no download-token query param as there is for a set ZIP —
  so the bytes have to be fetched and wrapped in a `blob:` URL. The
  `profilePictures` store (`src/lib/stores/profilePictures.svelte.ts`) owns that
  and the revoking that goes with it; `ui/UserAvatar` is the only component that
  reads it, and nothing else should call `users.picture`. A picture is only
  fetched for a user whose `profilePicture` version says they have one, and the
  version doubles as a cache key and as a `?v=` cache-buster. `PUT` takes the
  file plus an `X`/`Y`/`Size` square in the source image's own pixels — the API
  crops and re-encodes to WebP, so nothing client-side resizes an image (crop
  geometry: `src/lib/utils/profilePicture.ts`).
- **`$expand` is not optional for related collections** — they're omitted from
  collection responses unless asked for. `GET /parts` needs `$expand=aliases`
  or every part comes back with its aliases missing. Check the Scalar docs for
  which expansions an endpoint supports before assuming a field is broken.

## Styling & design system

The look is the **SBB "Tuxedo"** system: black-first, monochrome, one brass
accent (`#EA5B0C`).

- **Tokens** are CSS custom properties in `src/app.css` (`--accent`,
  `--surface-card`, `--text-secondary`, `--radius-lg`, `--shadow-paper`, the
  `--brass-*` / `--ink-*` scales, motion vars). Style with these, not hardcoded
  colors.
- Type roles: classes `.sbb-h1`, `.sbb-h2`, `.sbb-h3`, `.sbb-overline`,
  `.sbb-mono` (mono = JetBrains Mono for dates/catalog numbers/counts).
- **Build UI from the bespoke primitives** in `src/lib/components/ui/`
  (`Button`, `Input`, `Badge`, `Avatar`, `Breadcrumb`, `Spinner`, `SetCard`,
  `PartTile`). The signature object is `SetCard` (white stacked-sheet card).
- **Loading has one vocabulary, and where the wait is decides which part of it
  you use.** `Loader` carries the five brass marks (`valves`, `slide`, `needle`,
  `notes`, `metronome`), and every mark is two greys plus one brass part in
  motion — so never run two different marks on one screen.
  - **Marks belong on a page or panel surface.** A whole page is `valves`, the
    most iconic mark a brass band has (`PageLoader`, which is the one place that
    decides); a section is `slide` (`PageLoader inline`); a sentence is `valves`
    too; a dark-surfaced button is `notes` (`Button` picks it); the minutes-long
    PDF import is `metronome`. `needle` is the exception to the by-place rule:
    it's for a wait that resolves into a verdict rather than just ending, which
    today means the set editor's file matching, where every PDF settles into
    matchet / ingen stemme / duplikat.
  - **Inside a filled or tiny control, use the ring `Spinner`.** A brass mark
    disappears into a brass or red fill, and its five parts can't read below
    about 16px — so `primary`/`danger` buttons, save chips, input affordances
    and ≤18px icon buttons keep the ring.
  - **`Skeleton` where the shape is already known** — `row` for the list tables
    (archive, brukere, stemmekatalog, kategorier), `card` for the Korpset grid,
    which it is modelled on. Card grids the design system doesn't model
    (prosjekter, Hjem) stay on `PageLoader`.
  - `LoadingBar` is page-level progress, indeterminate unless something really
    reports a percentage; `LoadingOverlay` is for blocking work, and nothing
    blocks yet, so it has no caller.
  - A reader who asked for **reduced motion** gets the ring instead of a mark,
    and a bar that fills and pulses rather than sweeping.
- Use **Tailwind utilities** for layout/spacing; component-specific visuals go in
  scoped `<style>` referencing the tokens.
- **Prefer Flowbite Svelte for overlay & complex form widgets** — Modal,
  Dropdown, Datepicker, Select — rather than hand-rolling native equivalents
  (e.g. use Flowbite `Datepicker`, **not** `<input type="date">`; Flowbite
  `Select`, not a bespoke combobox). It's re-skinned to the tuxedo palette via
  the `@theme` bridge in `app.css` (`primary`→brass, `gray`→ink). The
  `ProjectModalBody` (name + Flowbite Datepickers) is the shared project
  create/edit form — reuse it. Still reach for the bespoke `ui/` primitives for
  the basics (Button, Input, Badge, …) where they exist.
- Icons: **`@lucide/svelte`** (PascalCase imports, e.g. `import { Download } from
"@lucide/svelte"`). Do not reintroduce FontAwesome or Bootstrap.
- Dates: `src/lib/utils/date.ts` (native `Intl` with `nb-NO`). **No moment.js.**

## Routing & auth

- SPA only: `+layout.ts` sets `ssr = false; prerender = false; csr = true`.
- The root `+layout.svelte` is the auth gate (redirects to `/login` when not
  authenticated). Admin-only pages add a `+page.ts` calling `requireAdmin()`
  (`src/lib/guards.ts`).
- Member hierarchy lives **under Hjem**: `/`, `/project/[id]`,
  `/project/[projectId]/set/[id]`. `/set/[id]` is its counterpart reached from
  Arkivliste — a read-only set view (parts, downloads, no edit controls) for a
  library reader (`requireReadLibrary`) who isn't also a Noteansvarlig/Admin.
  Editors are admin: `/set/edit/[id]` (under Arkivliste), `/project/edit/[id]`
  (under Prosjekter), `/user/edit/[id]` (under Brukere), `/part/edit/[id]`
  (under Stemmekatalog). `sectionFor()` in **`src/lib/navigation.ts`** maps paths
  to the active nav section accordingly — add new editor routes there or the nav
  loses its active section.
- **The navigation is data, not markup** (`src/lib/navigation.ts`).
  `navigationFor(capabilities)` returns the `primary` row (Hjem, Arkivliste,
  Prosjekter, Korpset — capped at four) and two groups folded behind "Mer":
  `tools` (Øving, offered to everyone) and `admin` (Stemmekatalog, Kategorier,
  Brukere). Every entry is gated on the same flag that guards its page. Since
  every member has a "Mer" now, a Musikant's row collapses below `TABLET_WIDTH`
  too. Two things read it: the `Header`, and `QuickJump`,
  which offers the same destinations as its standing answer. The header's
  `TABLET_WIDTH` is measured against the widest row the navigation can produce,
  so re-read the comment there before adding a link.
- **Quick jump** (`QuickJump.svelte`, opened with ⌘K / Ctrl+K or the header's
  `QuickJumpTrigger`) searches sets, projects, members and pages. Sets and
  projects are server-side (`$search`, capped at `QUICK_JUMP_GROUP_LIMIT`);
  members come from one `GET /musicians` filtered on the client. When
  `canOpenSetRoute()` is false — a Musikant, who reaches a set only through a
  project — the sets search adds `$expand=projects` and `setRouteFor()` routes
  each hit through the first project the API expanded, since it expands only the
  ones that reader may see. Sets on none of them are dropped. The result
  model is pure and tested in `src/lib/utils/quickJump.ts`; the component keeps
  only the overlay, the keystrokes and the requests. Built on Flowbite's
  `Dialog`, **not** its `CommandPalette`, which filters a client-side list and
  has untranslatable chrome.
- `/roster?member=<id>` opens one member's dialog and then **clears the param**
  (`replaceListUrl`) — it is an instruction, not state, or closing the dialog
  would reopen it. Quick jump's Korpset rows are what link there.
- **Øving (`/practice`)** — a metronome and a rhythm trainer that plays a tuplet
  (5 quarters over 3/4, 7 eighths over 3/4, …) against the beats. No API, no
  guard. The timing model is pure and tested in `src/lib/utils/rhythm.ts`
  (offsets as fractions of the bar); `src/lib/audio/clickPlayer.svelte.ts`
  turns it into sound with a Web Audio **look-ahead scheduler** — never time
  clicks with `setTimeout`, which drifts audibly. The `AudioContext` must be
  made and resumed inside the user's tap (Safari), the player sets
  `navigator.audioSession.type = "playback"` so the iOS silent switch doesn't
  mute it, holds a screen wake lock while playing, and stops when the page is
  hidden (timers are throttled there). A settings change while playing applies
  at once, from the point the bar has reached (`#rebookFromNow`) — never "from
  the next bar", and never by restarting at beat 1, which breaks dragging the
  tempo slider. Single beats/notes can be muted by tapping them; the mutes are
  keyed by place in the bar (`ClickKey`) and cleared when a change moves the
  places (`hasSameClicks`). Tool and settings live in the URL
  (`?tool=tuplets&meter=3/4&bpm=80&tuplet=5&span=3&mute=p2,t3` — `mute` is
  lane letter + 1-based number: `p` beats, `s` subdivision, `t` tuplet) so a conductor can send a
  link to one exercise.
- `/profile` is self-service, reached from the account menu's "Min profil"
  (`src/lib/components/AccountMenu.svelte`) rather than a nav item — any
  authenticated user may edit their own name/email/password there, same
  `UserModalBody` panel as the admin editor's "Profil" section. The API allows
  this on the same `PUT /users/{id}` the admin editor uses: its handler permits
  `authenticatedUserId == id` regardless of role, Admin or not — no separate
  policy or endpoint. A successful save calls `auth.loadRoles()` so the account
  menu's cached name/email (read once at login) picks up the change
  immediately.
  The page is open to every authenticated user and carries no guard of its own —
  it has no `+page.ts`, since the root layout's auth gate is the only condition
  there is. It was once closed to a pure Musikant, while that role was one shared
  login many people used and self-service would have let any of them change it
  for everyone; that gate came out when every member got their own account.
- **Roles are additive grants, not tiers** (`src/lib/roles.ts` — keep it in step
  with the backend's `Roles.All` by hand). `capabilitiesFrom()` is the single
  place that turns role names into what the UI may offer; the `auth` store only
  caches its answer (`isAdmin`, `canManageMusic`, `canManageProjects`,
  `canReadLibrary`, `canAccessCatalog`) and the guards/pages read the flags.
- **Catalog access is role-scoped server-side** (the API's
  `CatalogAccessService`): `Musikant` sees only projects running today and the
  sets on them, `Arkivleser` (plus `Noteansvarlig`/`Admin`) sees the whole
  library, and a user with none of those gets no sets, projects or download
  tokens. Collections come back filtered; a resource outside the scope answers
  **403**, including `/zip/token`. So catalog reads use `client.getCatalog*` and
  return a `CatalogResult` — pages must show "ingen tilgang" separately from
  "kunne ikke laste", and neither may name the resource they couldn't show. Admin
  editors that can't normally be refused unwrap it with `catalogData()`.
- **Download tokens are one-time and bound to the token, not the set**, so every
  download fetches its own (`downloadSetPart`/`downloadSetZip`, which report a
  `DownloadOutcome` the caller turns into a message).
- **Create in a modal, edit on a page.** List pages (`/users`, `/parts`) keep a
  create-only Flowbite `Modal`; clicking a row navigates to the editor page. The
  `*ModalBody` component is shared by both, so it holds only the fields of the
  create/update request body. Sub-resources with their own endpoints (user roles
  and status, part aliases) belong on the editor page as their own panel, applied
  **immediately** with a per-panel error message — not diffed and flushed on
  save, which hides partial failures.

## Deploy gotchas

- Build output is `build/` (not `public/`). `PUBLIC_API_BASE_URL` is inlined at
  **build time** (`$env/static/public`); CI injects it per environment.
- Both test and production deploy to **Azure Static Web Apps** via
  `Azure/static-web-apps-deploy@v1`. Deep-link fallback is handled by
  `static/staticwebapp.config.json` (`navigationFallback` → `/index.html`),
  not a server startup command. See `README.md`.

## Commits & releases

- PRs are **squash-merged**, so the PR title becomes the commit message on
  `master` — it **must** follow
  [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`,
  `fix:`, `chore:`, `ci:`, `docs:`, `style:`, `refactor:`, `perf:`, `test:`,
  `build:`, `revert:`). This is enforced by a PR-title-lint workflow.
- [release-please](https://github.com/googleapis/release-please) reads those
  commits on every push to `master` and keeps a `chore(main): release X.Y.Z`
  PR up to date with the version bump and `CHANGELOG.md` entries. Merging that
  PR tags the release and publishes it on GitHub.
- Release type is `simple` (`release-please-config.json` +
  `.release-please-manifest.json`) — the version lives in the manifest, not in
  `package.json`'s `version` field.

## Don't

- Commit/push unless asked. Don't edit generated schema files. Don't add
  Bootstrap/FontAwesome/moment. Don't bypass the design tokens with ad-hoc hex
  colors. Don't use `$app/stores` or legacy Svelte 4 syntax.
