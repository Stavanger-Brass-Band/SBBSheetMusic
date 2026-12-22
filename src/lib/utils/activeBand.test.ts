import { describe, expect, it } from "vitest";
import type { BandChoice, Membership } from "$lib/types";
import {
  bandChoicesFrom,
  defaultBandId,
  effectiveRoles,
  holdsRoleAt,
  membershipsOf,
  organizationsReachingEveryBand,
  roleTargetFor,
  rolesInBand,
  scopeOf,
  withRole,
} from "./activeBand";

const SBB_ORG = {
  id: "org-sbb",
  name: "Stavanger Brass Band",
  shortName: "SBB",
};
const OTHER_ORG = { id: "org-other", name: "Skolekorpset", shortName: "SK" };
const SBB = { id: "band-sbb", name: "SBB", shortName: "SBB" };
const UNG = { id: "band-ung", name: "SBB Ung", shortName: "Ung" };
const JUNIOR = { id: "band-junior", name: "Juniorkorpset", shortName: "Jr" };

const choice = (band: typeof SBB, organization = SBB_ORG): BandChoice => ({
  ...band,
  organization,
});

describe("membershipsOf", () => {
  it("tells an API without memberships from a user without any", () => {
    expect(membershipsOf({})).toBeNull();
    expect(membershipsOf({ memberships: null })).toBeNull();
    expect(membershipsOf({ memberships: [] })).toEqual([]);
  });
});

describe("organizationsReachingEveryBand", () => {
  it("names the organizations where the user is Noteansvarlig or Admin", () => {
    const memberships: Membership[] = [
      { organization: SBB_ORG, band: null, roles: ["Admin"] },
      { organization: OTHER_ORG, band: null, roles: ["Arkivleser"] },
      { organization: OTHER_ORG, band: JUNIOR, roles: ["Musikant"] },
    ];
    expect(organizationsReachingEveryBand(memberships)).toEqual([SBB_ORG]);
  });
});

describe("bandChoicesFrom", () => {
  it("offers the bands the user holds a role in", () => {
    const memberships: Membership[] = [
      { organization: SBB_ORG, band: UNG, roles: ["Prosjektleder"] },
      { organization: SBB_ORG, band: SBB, roles: ["Musikant"] },
    ];
    expect(bandChoicesFrom(memberships, []).map((band) => band.id)).toEqual([
      "band-ung",
      "band-sbb",
    ]);
  });

  it("lists an organization's own bands in their order, leaving out inactive ones", () => {
    const memberships: Membership[] = [
      { organization: SBB_ORG, band: null, roles: ["Admin"] },
    ];
    const listed = [
      { id: "band-ung", name: "SBB Ung", shortName: "Ung", sortOrder: 2 },
      {
        id: "band-old",
        name: "Veteran",
        shortName: "V",
        sortOrder: 3,
        inactive: true,
      },
      { id: "band-sbb", name: "SBB", shortName: "SBB", sortOrder: 1 },
    ];
    expect(
      bandChoicesFrom(memberships, [{ organization: SBB_ORG, bands: listed }]),
    ).toEqual([choice(SBB), choice(UNG)]);
  });

  it("names each band once, grouped by organization", () => {
    const memberships: Membership[] = [
      { organization: SBB_ORG, band: null, roles: ["Admin"] },
      { organization: OTHER_ORG, band: JUNIOR, roles: ["Musikant"] },
      { organization: SBB_ORG, band: SBB, roles: ["Musikant"] },
    ];
    const listed = [
      { ...SBB, sortOrder: 1 },
      { ...UNG, sortOrder: 2 },
    ];
    expect(
      bandChoicesFrom(memberships, [
        { organization: SBB_ORG, bands: listed },
      ]).map((band) => band.id),
    ).toEqual(["band-sbb", "band-ung", "band-junior"]);
  });
});

describe("defaultBandId", () => {
  const choices = [choice(SBB), choice(UNG)];
  const memberships: Membership[] = [
    { organization: SBB_ORG, band: null, roles: ["Admin"] },
    { organization: SBB_ORG, band: UNG, roles: ["Prosjektleder"] },
  ];

  it("keeps the band chosen last time while it is still on offer", () => {
    expect(defaultBandId(choices, memberships, "band-sbb")).toBe("band-sbb");
  });

  it("prefers a band the user holds a role in over one reached through the organization", () => {
    expect(defaultBandId(choices, memberships, null)).toBe("band-ung");
    expect(defaultBandId(choices, memberships, "band-gone")).toBe("band-ung");
  });

  it("falls back to the first band, or none", () => {
    expect(defaultBandId(choices, [], null)).toBe("band-sbb");
    expect(defaultBandId([], [], "band-sbb")).toBeNull();
  });
});

describe("rolesInBand", () => {
  const memberships: Membership[] = [
    { organization: SBB_ORG, band: null, roles: ["Arkivleser"] },
    { organization: SBB_ORG, band: SBB, roles: ["Musikant"] },
    { organization: SBB_ORG, band: UNG, roles: ["Prosjektleder", "Musikant"] },
    { organization: OTHER_ORG, band: null, roles: ["Admin"] },
  ];

  it("counts the band's own roles and its organization's", () => {
    expect(rolesInBand(memberships, choice(SBB))).toEqual([
      "Arkivleser",
      "Musikant",
    ]);
    expect(rolesInBand(memberships, choice(UNG))).toEqual([
      "Arkivleser",
      "Prosjektleder",
      "Musikant",
    ]);
  });

  it("counts only organization roles with no band active", () => {
    expect(rolesInBand(memberships, null)).toEqual(["Arkivleser", "Admin"]);
  });
});

describe("effectiveRoles", () => {
  it("keeps the flat roles when the API sends no memberships", () => {
    expect(effectiveRoles(null, null, ["Admin"])).toEqual(["Admin"]);
  });

  it("decides by the active band's roles when it does", () => {
    const memberships: Membership[] = [
      { organization: SBB_ORG, band: UNG, roles: ["Prosjektleder"] },
    ];
    expect(effectiveRoles(memberships, choice(SBB), ["Prosjektleder"])).toEqual(
      [],
    );
  });
});

describe("role targets", () => {
  it("puts band roles in the band and the rest in its organization", () => {
    expect(scopeOf(roleTargetFor("Musikant", choice(UNG)))).toEqual({
      bandId: "band-ung",
    });
    expect(scopeOf(roleTargetFor("Noteansvarlig", choice(UNG)))).toEqual({
      organizationId: "org-sbb",
    });
  });

  it("holds a role only where it was given", () => {
    const memberships: Membership[] = [
      { organization: SBB_ORG, band: SBB, roles: ["Musikant"] },
    ];
    expect(
      holdsRoleAt(
        memberships,
        "musikant",
        roleTargetFor("Musikant", choice(SBB)),
      ),
    ).toBe(true);
    expect(
      holdsRoleAt(
        memberships,
        "Musikant",
        roleTargetFor("Musikant", choice(UNG)),
      ),
    ).toBe(false);
  });
});

describe("withRole", () => {
  const target = roleTargetFor("Musikant", choice(UNG));

  it("adds a membership for a band the user wasn't in", () => {
    expect(withRole([], "Musikant", target, true)).toEqual([
      { organization: SBB_ORG, band: UNG, roles: ["Musikant"] },
    ]);
  });

  it("adds to the membership already there", () => {
    const memberships: Membership[] = [
      { organization: SBB_ORG, band: UNG, roles: ["Prosjektleder"] },
    ];
    expect(withRole(memberships, "Musikant", target, true)[0].roles).toEqual([
      "Prosjektleder",
      "Musikant",
    ]);
  });

  it("drops a membership left without roles", () => {
    const memberships: Membership[] = [
      { organization: SBB_ORG, band: UNG, roles: ["Musikant"] },
      { organization: SBB_ORG, band: SBB, roles: ["Musikant"] },
    ];
    expect(withRole(memberships, "musikant", target, false)).toEqual([
      { organization: SBB_ORG, band: SBB, roles: ["Musikant"] },
    ]);
  });
});
