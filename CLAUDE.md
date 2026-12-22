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
- `activeBand` (`activeBand.svelte.ts`) — the band the app works in and the ones
  the user can switch to. Free of API imports on purpose (`client.ts` reads it
  on every request); `auth` fills it from `/users/me`.
- `organization` (`organization.svelte.ts`) — the active organization's name and
  logo for the header, login page, page title and roster lead, falling back to
  SBB's bundled ones.

## Organizations and bands (multi-band)

The library (sets, parts, categories) belongs to an **organization**; projects
and the roster belong to a **band** (UI: "korps"). Spec: the Claude Doc
"Notearkiv for flere korps – spesifikasjon". The model is pure and tested in
`src/lib/utils/activeBand.ts`.

- **Roles live in memberships** (`/users/me` → `memberships`): Musikant and
  Prosjektleder in a band (`BAND_ROLES`), the rest in the organization.
  Noteansvarlig/Admin reach every band of their organization, so `auth` reads
  those organizations' bands (`GET /organizations/{id}/bands`). The capability
  flags count only the **active band's** roles plus its organization's
  (`effectiveRoles`); switching band recounts them. An API without
  `memberships` (`null`, see `membershipsOf`) falls back to the flat `roles`.
- **`X-Band-Id`** goes on every request (`client.ts`); lists narrow to it and
  creates land in it. Never send a band the user can't reach — lists answer 404.
- **Switching** is a link to the current page plus `?band=<id>`
  (`bandSwitchHref`; account menu, quick jump). The root layout carries it out
  and clears the param. The reader **stays on the page** if the new band can
  show it (`pathAfterBandSwitch`): a project page goes to its list (a project
  is one band's), another organization's set/part/user to its list, a section
  the new roles don't reach to Hjem — and such a page is left _before_ the
  switch, or it would remount, load its project and switch back. Pages are
  keyed on the active band, so the one stayed on remounts and refetches.
  Opening a project of another of the user's bands switches to it
  (`auth.followBand`), a set of another organization likewise
  (`auth.followOrganization`). Choosing the active band does nothing.
- **The user editor edits the user in the active band**: "Roller" shows
  the band's roles plus the organization's (labelled as holding in every band),
  "Stemmer" reads the band's parts from its roster — `GET /users/{id}`
  merges every band's parts into one list, so it can't be used for that.
- **With one band the app never mentions bands** — the picker, the Korps column,
  band headings in the role editor and the band select in user dialogs all show
  only when there is more than one.
- Role writes name where the role is held (`assignRole/removeRole(…, scope)`);
  new users join a band (`bandId`); `POST /users/memberships` adds an existing
  account to one. `/organization` (Admin) edits the profile, logo and bands.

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
- **Everything runs on v2.0.** Projects, parts and categories moved off v1.0
  when they gained an owner (`bandId` / `organizationId`, v2 responses only);
  v1 is deprecated and nothing calls it. This needs an API release that has v2
  for them — prod before that answers 400.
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
- The auth gate is the root **`+layout.ts` load**, not the layout component:
  page guards run in their own loads before anything mounts, and a signed-out
  visitor fails every role check, so a gate in `onMount` would only ever see
  the `/` a guard had already redirected to. It sends a signed-out visitor to
  `/login?redirect=<path>`, and signing in returns there. Build and read that
  URL only through `src/lib/utils/loginRedirect.ts`, which accepts only
  same-site paths (the param arrives in links anyone can craft). Admin-only
  pages add a `+page.ts` calling `requireAdmin()` (`src/lib/guards.ts`).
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
  Brukere, Organisasjon). Every entry is gated on the same flag that guards its page. Since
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
  ones that reader may see. Sets on none of them lead to their read-only row
  in the archive (`/archive?search=<title>`), since the archive lists every set
  to a Musikant; the archive page rebuilds from the URL on such a same-page
  arrival (`afterNavigate`), skipping the URL writes it made itself. The result
  model is pure and tested in `src/lib/utils/quickJump.ts`; the component keeps
  only the overlay, the keystrokes and the requests. Built on Flowbite's
  `Dialog`, **not** its `CommandPalette`, which filters a client-side list and
  has untranslatable chrome.
- `/roster?member=<id>` opens one member's dialog and then **clears the param**
  (`replaceListUrl`) — it is an instruction, not state, or closing the dialog
  would reopen it. Quick jump's Korpset rows are what link there.
- **Øving (`/practice`)** — three tools in one shell (`PracticeCard`, which
  owns the card grid, Start, "Kopier lenke", the notices and the URL sync).
  **Taktskifter** (`?tool=sequence`) is a metronome for a passage of changing
  time signatures: a list of bars (`src/lib/utils/meterSequence.ts`), one tempo
  in quarter notes (`bpm`), each bar clicking in its own note value;
  the player plays it via `setSequence`, with `loop` and `downbeatsOnly`. Bars
  in a link fold runs: `bars=3/8*3,3/16,2/8`. A time signature can be beaten in
  another note value that divides it evenly — `beat=3/4:8` clicks every 3/4 in
  six eighths, like the 4/8s around it — set per time signature, not per bar.
  Passages can be saved by name in `localStorage` only (no API yet):
  `stores/savedSequences.svelte.ts`, rules in `utils/savedSequences.ts`. A
  saved passage is stored as its link's query string, so anything the link
  carries is saved, and saving under an existing name replaces that passage.
  Bars are moved by dragging (pointer events; on touch a long press first, then
  `touchmove` is prevented so the page doesn't scroll — a quick swipe still
  scrolls), by Alt + ←/→, or ◀ ▶ in the edit row; drop placement in a wrapping
  grid is `dropSpot` in `utils/reorder.ts`. UI says "parti", not "rekke".
  Bars are added and edited in one `SequencePanel` (state:
  `SequencePanelState` in `SequenceTool`): the "+" tile after the last bar
  opens the time signatures, which stay open as each tap adds a bar (with no
  bars yet, that tile is the empty state, a full row wide and labelled);
  tapping a bar opens `BarEditor`. Its switches (Inntelling, Gjenta, Bare
  første slag i takten) are a labelled row of their own, "Avspilling", one
  per line. On phones the panel is a sheet fixed to the bottom of
  the screen so nothing moves under the thumb; on desktop it opens under its
  tile (`data-panel-anchor`). Bars count from 1 — there is no first-bar
  setting.
  Every tool's card is what is practised on top and how it is played at the
  bottom: `PracticeCard`'s playback bar (tempo number, −, slider, +, Tapp,
  Start — the only Start and the only tempo control), pinned to the bottom of
  the screen with `position: sticky` while the card is in view. Wide, it is
  one row on the card's grid (number in the margin, Start in the corner); at
  ≤900px still one row, but the number leaves the margin and its unit label
  so the slider gets the room (a phone on its side); on phones (≤700px) two
  rows, the number and −/+ over Start and Tapp. A tool passes `tempoUnit` for
  the label under the number, shown only above 900px. −/+ (`TempoStepButton`)
  step by one on a tap and, held, by tens to the next round tempo
  (`nextRoundTempo`). The card sets `touch-action: manipulation` so quick
  taps aren't taken as a double tap and zoomed by iOS Safari — keep it.
  Notes are drawn by `NotationTrack` from a `Notation` (`rhythm.ts`: note
  value, beam groups, tuplet number, dotted), on a one-line rhythm staff
  (percussion style: a line, the time signature, an end barline as tall as
  the signature's digits; no clef, whose room sixteenths on a phone need)
  — not a five-line
  staff, where pitch would mean nothing. The notes start `--staff-lead` in,
  just room for a 12/8, which the trainer's lyrics share so each syllable
  sits under its note. A crowded bar's heads shrink to fit (60% of a
  note's slot — `.notation` is a size container). A staff's height never
  depends on its notes: a
  tuplet's number stands above the box, so picking triplets moves nothing. The trainer is one system of two staves —
  beats written as quarters (`subdivisionNotation` at subdivision 1) over
  the tuplet (`tupletNotation`) — joined by a bracket from the top of the
  first time signature to the bottom of the last (its geometry mirrors `NotationTrack`'s small
  staff, so change both together). The metronome's bar is all it shows, so it is written out large
  (`subdivisionNotation`) and centred, each note in its slot — no beat
  numbers over it (the beams group the beats; numbers there clash with a
  triplet's "3") (all its notes are equal); no playhead there, the lit note
  is the position. Its subdivision is picked with buttons showing one beat as
  written (`BeatNotationIcon`); no "Taktart" label. The metronome offers only
  even meters (`METRONOME_METERS`); uneven ones are Taktskifter's.
  **Compound meters** (6/8, 9/8, 12/8 — `isCompound`) are beaten in dotted
  notes, as on any metronome: `Rhythm.notesPerBeat` is 3, the tempo counts
  dotted quarters, and a beat splits into 3 or 6, never 2. Taktskifter's bars
  set `notesPerBeat: 1` explicitly — a passage clicks each bar in its own note
  value. "Kopier lenke" sits under the card (`PracticeCard`), not in it. The other two tools are
  a metronome and a rhythm trainer that plays a tuplet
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
  tokens. One exception: the **archive list** (`GET /sheetmusic/sets`) returns
  every set to every catalog role, with `zipDownloadUrl`/`partsUrl` blanked
  where the caller can't open it (sheetmusic-api#456) — so a Musikant sees
  Arkivliste read-only: no row opens, no ZIP, downloads only from a running
  project. Other collections come back filtered; a resource outside the scope answers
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
