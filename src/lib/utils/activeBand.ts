/**
 * The active band's model: which bands a user can work in, which of them is
 * active, and which of their roles count there. Pure, so the stores only hold
 * the answers.
 *
 * A user's roles live in memberships — one per organization (`band: null`) and
 * one per band — and only those of the active band and its organization apply:
 * a Prosjektleder in SBB Ung runs no SBB projects. An API that predates
 * organizations sends no memberships at all; every function here takes `null`
 * for that and falls back to the flat role list, so the app behaves as before.
 */

import {
  BAND_ROLES,
  EVERY_BAND_ROLES,
  holdsAnyRole,
  holdsRole,
} from "$lib/roles";
import type { Band, BandChoice, Membership, TenantReference } from "$lib/types";

/** A band list as `GET /organizations/{id}/bands` answers it, for one organization. */
export interface OrganizationBands {
  organization: TenantReference;
  bands: Band[];
}

/**
 * Where a role is held: in a band (`band` set) or in the organization itself.
 * What a role write names, and what the role editor ticks against.
 */
export interface RoleTarget {
  organization: TenantReference;
  band: TenantReference | null;
}

/** A role target as the role endpoints take it: one id, band or organization. */
export type RoleScope = { bandId: string } | { organizationId: string };

/**
 * The memberships a `/users/{id}` answer carries, or `null` from an API that
 * predates organizations and leaves the field out. `null` and an empty list
 * mean different things: no memberships at all is a real answer.
 */
export function membershipsOf(user: {
  memberships?: Membership[] | null;
}): Membership[] | null {
  return Array.isArray(user.memberships) ? user.memberships : null;
}

/** Each organization once, in the order the memberships first name it. */
function organizationsOf(memberships: Membership[]): TenantReference[] {
  const organizations: TenantReference[] = [];
  for (const { organization } of memberships)
    if (!organizations.some((known) => known.id === organization.id))
      organizations.push(organization);
  return organizations;
}

/**
 * The organizations whose every band this user reaches: those where they are
 * Noteansvarlig or Admin. Their bands aren't in the memberships — the role is
 * held in the organization — so they have to be read separately.
 */
export function organizationsReachingEveryBand(
  memberships: Membership[],
): TenantReference[] {
  return organizationsOf(
    memberships.filter(
      (membership) =>
        !membership.band && holdsAnyRole(membership.roles, EVERY_BAND_ROLES),
    ),
  );
}

/**
 * Every band the user can work in, grouped by organization in membership order:
 * an organization's full band list where one was read (in its own sort order,
 * inactive bands left out), and the bands they hold a role in.
 */
export function bandChoicesFrom(
  memberships: Membership[],
  organizationBands: OrganizationBands[],
): BandChoice[] {
  const choices: BandChoice[] = [];
  const add = (choice: BandChoice) => {
    if (!choices.some((known) => known.id === choice.id)) choices.push(choice);
  };

  for (const organization of organizationsOf(memberships)) {
    const listed =
      organizationBands.find(
        (entry) => entry.organization.id === organization.id,
      )?.bands ?? [];
    [...listed]
      .filter((band) => band.id && !band.inactive)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .forEach((band) =>
        add({
          id: band.id!,
          name: band.name ?? "",
          shortName: band.shortName ?? "",
          organization,
        }),
      );

    for (const membership of memberships)
      if (membership.band && membership.organization.id === organization.id)
        add({ ...membership.band, organization });
  }
  return choices;
}

/**
 * The band to make active: the one chosen last time while it is still on offer,
 * else the first one the user plays or leads in — a band of their own beats one
 * they only reach through an organization role — else the first on offer.
 */
export function defaultBandId(
  choices: BandChoice[],
  memberships: Membership[],
  rememberedId: string | null,
): string | null {
  if (rememberedId && choices.some((choice) => choice.id === rememberedId))
    return rememberedId;
  const own = choices.find((choice) =>
    memberships.some((membership) => membership.band?.id === choice.id),
  );
  return own?.id ?? choices[0]?.id ?? null;
}

/**
 * The roles that count while `band` is active: those held in it, and those held
 * in its organization. With no band active, only organization roles count —
 * from every organization, since nothing narrows them to one.
 */
export function rolesInBand(
  memberships: Membership[],
  band: BandChoice | null,
): string[] {
  const roles = memberships.flatMap((membership) => {
    if (membership.band)
      return membership.band.id === band?.id ? membership.roles : [];
    return !band || membership.organization.id === band.organization.id
      ? membership.roles
      : [];
  });
  return [...new Set(roles)];
}

/**
 * The roles the UI decides by: those of the active band when the API sends
 * memberships, else the flat list it has always sent.
 */
export function effectiveRoles(
  memberships: Membership[] | null,
  band: BandChoice | null,
  flatRoles: string[],
): string[] {
  return memberships ? rolesInBand(memberships, band) : flatRoles;
}

/** Where `role` is held when given in `band`: the band itself, or its organization. */
export function roleTargetFor(role: string, band: BandChoice): RoleTarget {
  return holdsAnyRole([role], BAND_ROLES)
    ? {
        organization: band.organization,
        band: { id: band.id, name: band.name, shortName: band.shortName },
      }
    : { organization: band.organization, band: null };
}

export function scopeOf(target: RoleTarget): RoleScope {
  return target.band
    ? { bandId: target.band.id }
    : { organizationId: target.organization.id };
}

/** Whether `role` is held exactly at `target` — not somewhere else that also counts. */
export function holdsRoleAt(
  memberships: Membership[],
  role: string,
  target: RoleTarget,
): boolean {
  return memberships.some(
    (membership) =>
      membership.organization.id === target.organization.id &&
      (membership.band?.id ?? null) === (target.band?.id ?? null) &&
      holdsRole(membership.roles, role),
  );
}

/**
 * The memberships with `role` granted or revoked at `target`, as the API will
 * hold them once the write lands — for showing the change before it has.
 * A membership left with no roles is dropped, as the API drops it.
 */
export function withRole(
  memberships: Membership[],
  role: string,
  target: RoleTarget,
  granted: boolean,
): Membership[] {
  const isTarget = (membership: Membership) =>
    membership.organization.id === target.organization.id &&
    (membership.band?.id ?? null) === (target.band?.id ?? null);
  const others = (roles: string[]) =>
    roles.filter((held) => held.toLowerCase() !== role.toLowerCase());

  if (!granted)
    return memberships
      .map((membership) =>
        isTarget(membership)
          ? { ...membership, roles: others(membership.roles) }
          : membership,
      )
      .filter((membership) => membership.roles.length > 0);

  if (memberships.some(isTarget))
    return memberships.map((membership) =>
      isTarget(membership)
        ? { ...membership, roles: [...others(membership.roles), role] }
        : membership,
    );
  return [
    ...memberships,
    { organization: target.organization, band: target.band, roles: [role] },
  ];
}
