import type { components as V2 } from "$lib/api/schema.v2";

/**
 * App-facing type aliases over the OpenAPI-generated schemas.
 * Regenerate the schemas with `npm run api:gen` when the backend changes.
 *
 * Every type comes from the v2.0 document: parts, projects and categories moved
 * there from v1.0 when they gained the organization or band that owns them
 * (`organizationId`, `bandId`). v1.0 stays generated for reference but nothing
 * calls it. Where the document leaves a response body undefined, a minimal
 * supplementary interface is authored below from observed usage.
 *
 * The documents declare every `int32` as `["integer","string"]` — a
 * `JsonNumberHandling.AllowReadingFromString` artifact of .NET's schema
 * exporter — so `openapi-typescript` widens those fields to `number | string`.
 * The API only ever sends numbers, so the numeric fields the app sorts on and
 * assigns to are pinned back to `number` with `Omit` below. Drop those
 * overrides once the documents stop widening them.
 */

// --- Sheetmusic (v2.0) ---
export type MusicSet = Omit<V2["schemas"]["ApiSet"], "archiveNumber"> & {
  archiveNumber?: number;
};
export type MusicSetPart = V2["schemas"]["ApiSheetMusicPart"];
export type SetRequest = V2["schemas"]["SetRequest"];
/** Body of the part-change endpoint: the part that takes over the assignment. */
export type ChangePartRequest = V2["schemas"]["ChangePartRequest"];

/**
 * A project as it appears inside an expanded set (`$expand=projects`): its id,
 * name and dates, and only for the projects the caller's roles reach. Enough to
 * render a set's usage history without reading the projects themselves.
 */
export type ProjectSummary = V2["schemas"]["ApiProjectSummary"];

// --- Categories (v2.0) ---
export type Category = V2["schemas"]["ApiCategory"];
export type CategoryRequest = V2["schemas"]["CategoryRequest"];
export type AssignCategoryRequest = V2["schemas"]["AssignCategoryRequest"];

/** UI-only working model for the category create/edit form. */
export interface CategoryForm {
  name: string;
  active: boolean;
}

// --- Parts catalog (v2.0) ---
export type Part = Omit<V2["schemas"]["ApiPart"], "sortOrder"> & {
  sortOrder?: number;
};
export type PartRequest = Omit<V2["schemas"]["PartRequest"], "sortOrder"> & {
  sortOrder?: number;
};

/**
 * The instrument-group classification a part can carry. Fixed by the backend
 * (an `InstrumentGroup` enum, not user-definable) — a part's group is how its
 * musicians get grouped wherever they're presented. `INSTRUMENT_GROUPS` lists
 * them in the standard brass band section order, which drives the picker.
 */
export type InstrumentGroup = NonNullable<V2["schemas"]["InstrumentGroup"]>;
export const INSTRUMENT_GROUPS: readonly InstrumentGroup[] = [
  "Kornett",
  "Horn og flygelhorn",
  "Euphonium og baryton",
  "Tromboner",
  "Tuba",
  "Slagverk",
];

/**
 * UI-only working model for the part create/edit form, mapping onto
 * `PartRequest`. Aliases are not here: the API manages them through dedicated
 * `/parts/{id}/aliases` endpoints, applied one at a time on the part edit page.
 * `instrumentGroup` uses `""` as the "no group" sentinel since the Flowbite
 * `Select` it binds to works on strings, not `null`.
 */
export interface PartForm {
  name: string;
  sortOrder: number;
  indexable: boolean;
  alwaysDisplay: boolean;
  instrumentGroup: InstrumentGroup | "";
}

// --- Projects (v2.0) ---
export type NewProjectRequest = V2["schemas"]["NewProjectRequest"];
export type UpdateProjectRequest = V2["schemas"]["UpdateProjectRequest"];
export type SetCollectionRequest = V2["schemas"]["SetCollectionRequest"];

/**
 * `sets` is composed client-side: `ApiProject` carries the project's own fields
 * only, so the pages that need its music sets fetch `/projects/{id}/sets` and
 * attach the result here.
 */
export type Project = V2["schemas"]["ApiProject"] & {
  sets?: MusicSet[];
};

/**
 * One appearance of a set on a project — a row of the set's usage history, as
 * the expanded summary settles into once it has an id to be listed by. The dates
 * stay optional: a project whose own dates were never set has none to carry, and
 * the row belongs in the history regardless.
 */
export interface SetProjectUsage {
  id: string;
  name: string;
  startDate?: string;
  endDate?: string;
}

// --- Organizations and bands (v2.0) ---
// An organization owns the sheet-music library (sets, the part catalogue,
// categories); a band ("korps" in the UI) owns projects and its roster. A user
// belongs to either through memberships, each carrying the roles held there.

/** An organization or band as a membership names it: id and both names. */
export type TenantReference = V2["schemas"]["ApiTenantReference"];

/**
 * The roles a user holds in one organization (`band: null` — Arkivleser,
 * Noteansvarlig, Admin) or in one of its bands (Musikant, Prosjektleder).
 */
export type Membership = V2["schemas"]["ApiUserMembership"];

export type Band = Omit<V2["schemas"]["ApiBand"], "sortOrder"> & {
  sortOrder?: number;
};
export type BandRequest = Omit<V2["schemas"]["BandRequest"], "sortOrder"> & {
  sortOrder?: number;
};
export type Organization = V2["schemas"]["ApiOrganization"];
/** What anyone may read about an organization, signed in or not. */
export type PublicOrganization = V2["schemas"]["ApiPublicOrganization"];
export type UpdateOrganizationRequest =
  V2["schemas"]["UpdateOrganizationRequest"];
/** Adds an existing account to a band, by e-mail or by user id. */
export type AddMemberRequest = V2["schemas"]["AddMemberRequest"];

/**
 * A band the signed-in user can work in, with the organization it belongs to —
 * one option of the band picker, and what the active band is.
 */
export interface BandChoice {
  id: string;
  name: string;
  shortName: string;
  organization: TenantReference;
}

// --- Users (v2.0) ---
// User management runs on v2 throughout, so these all alias the v2 schema —
// including the role and password-reset bodies that previously had to be
// hand-authored while `api:gen` pulled v2 from prod.
export type UserRequest = V2["schemas"]["UserRequest"];
export type UpdateUserRequest = V2["schemas"]["UpdateUserRequest"];
export type AssignRoleRequest = V2["schemas"]["AssignRoleRequest"];
export type AssignPartsToUserRequest =
  V2["schemas"]["AssignPartsToUserRequest"];
export type ForgotPasswordRequest = V2["schemas"]["ForgotPasswordRequest"];
export type ResetPasswordRequest = V2["schemas"]["ResetPasswordRequest"];

/**
 * A user's profile picture, which is only ever its version — the bytes come
 * from `GET /users/{id}/profile-picture` and never travel with the user. The
 * version changes on every upload, which is what lets a client tell the picture
 * it holds from the one now stored; `profilePictureVersion` in
 * `$lib/utils/profilePicture` is the one place that reads it.
 */
export type ProfilePicture = V2["schemas"]["ApiProfilePicture"];

/**
 * The password complexity policy the API enforces, served so a client can show
 * the rules up front instead of hardcoding them. `minimumLength` and
 * `requiredUniqueChars` are pinned back to `number` for the same int32-widening
 * reason as the fields above — both are compared against a password's length.
 */
export type PasswordRequirements = Omit<
  V2["schemas"]["ApiPasswordRequirements"],
  "minimumLength" | "requiredUniqueChars"
> & {
  minimumLength?: number;
  requiredUniqueChars?: number;
};

/**
 * User response shape — not defined in the OpenAPI document, authored here.
 * `GET /users/{identifier}` is documented to answer with "the user details,
 * including assigned roles", but without a schema, so `roles` stays optional —
 * `fetchRoles` reads it to derive access and treats its absence as none.
 *
 * `parts` is the user's assigned parts, carried by both the collection and the
 * single-user read, ordered by the part's `sortOrder`. The API serves them as the
 * very same view model as the parts catalogue, so the `Part` alias above types
 * them — it is where the widened `sortOrder` is pinned back to a number.
 *
 * `profilePicture` is the version of the picture the user has, or `null` for a
 * user with none — the collection carries it, so a list knows whose picture to
 * fetch without asking after every row. It is typed as the nested
 * `ApiProfilePicture` the upload endpoint answers with, the only shape the
 * document describes; every observed value so far has been `null`, so if it
 * turns out to be a bare version string this is the line to change (and
 * `profilePictureVersion` the only reader to follow).
 *
 * `lastLoginAt` is an ISO instant, `null` for a user who has never signed in. It
 * is the server's own record of the account and read-only here — never sent back
 * as part of an update.
 *
 * `memberships` is where the user's roles live per organization and band;
 * `roles` is the same roles flattened, with no word on where each one applies.
 * An API that predates organizations leaves `memberships` out altogether, which
 * is how the app tells it apart — see `membershipsOf`.
 */
export interface User {
  id: string;
  name: string | null;
  email: string | null;
  inactive: boolean;
  roles?: string[] | null;
  memberships?: Membership[] | null;
  parts?: Part[] | null;
  profilePicture?: ProfilePicture | null;
  lastLoginAt?: string | null;
}

/**
 * A member as the roster serves them — `GET /musicians`, the one user-shaped
 * endpoint every authenticated member may read.
 *
 * It is deliberately narrower than `User`: the API leaves out `email`,
 * `lastLoginAt` and the account state, so a member-facing page can show who
 * plays what without handing out administrative data. `roles` is required rather
 * than optional here, unlike on `User` — the endpoint always serialises it, as an
 * empty array for a member holding none.
 *
 * `parts` carries the musician's stemmer fully filled in, `instrumentGroup` and
 * `sortOrder` included, which is what lets the roster group and order them
 * without reading the parts catalogue — an ordinary Musikant has no access to
 * that. They are typed as the `Part` alias for the same reason `User.parts`
 * is: both endpoints serve the catalogue's own view model, and the alias is
 * where the widened `sortOrder` is pinned back to a number.
 */
export type Musician = Omit<
  V2["schemas"]["ApiMusician"],
  "parts" | "profilePicture"
> & {
  parts?: Part[] | null;
  /**
   * Widened to include `null`, which the document doesn't declare and the API
   * nonetheless sends for a member with no picture — the same value `User`
   * already types for the same field.
   */
  profilePicture?: ProfilePicture | null;
};

/**
 * UI-only working model for the user create/edit form. `active` maps onto the
 * activate/deactivate endpoints and `roles` onto the role endpoints — both
 * applied by diffing on save, not sent in the update body.
 */
export interface UserForm {
  name: string;
  email: string;
  password: string;
  active: boolean;
  roles: string[];
}

// --- Auth (v2.0) ---
export type AccessTokens = V2["schemas"]["ApiAccessTokens"];

/**
 * Progress of anything that saves without a Lagre button. Anything that writes
 * on its own — an autosaving field, a toggle that takes effect on release — owes
 * the user this, rendered through `ui/SaveIndicator`. `error` outlives the other
 * states on purpose: there is no button left holding the user's attention, so a
 * write that didn't land has to keep saying so until the next attempt.
 */
export type SaveState = "idle" | "saving" | "saved" | "error";

/**
 * UI-only view model for the file-upload flow in the set editor. Wraps a
 * browser File with the transient state the upload UI tracks; deliberately
 * kept out of the wire types.
 */
export interface UploadFile {
  file: File;
  name: string;
  isCheckingStatus?: boolean;
  suggestedPart?: Part;
  uploadSuccess?: boolean;
  uploadErrorMessage?: string;
}
