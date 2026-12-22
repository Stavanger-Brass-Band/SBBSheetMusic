/**
 * The app's navigation, as data rather than markup.
 *
 * It lives here and not in `Header` because two things now need to agree on it:
 * the header's own links, and Quick jump — which offers the same destinations as
 * its standing answer before anything has been typed. A second copy of the
 * role-to-link rules would drift the moment a section is added.
 *
 * Pure on purpose, like `$lib/roles`: it takes capabilities and a pathname and
 * answers with plain data, so the unit tests reach it directly.
 */

import type { Capabilities } from "$lib/roles";

/** One destination in the navigation. */
export interface NavItem {
  /**
   * The section this item stands for. `sectionFor` answers in the same
   * vocabulary, which is how a link knows when it is the current one — including
   * from an editor route that has no link of its own.
   */
  id: string;
  label: string;
  href: string;
}

/**
 * The navigation the header renders: the sections every reader navigates by,
 * and two groups folded behind "Mer" — tools any member may open, and the
 * administrative pages.
 *
 * The split is by how often a page is wanted, not by how privileged it is —
 * Prosjekter stays primary because managing projects is a Prosjektleder's whole
 * job, while Øving is somewhere you go to practise rather than to find music,
 * and the stemme catalogue, the categories and the accounts are places you go
 * to set something up and then leave. Keeping the primary row to four links is
 * also what let the header's collapse threshold come down (see `TABLET_WIDTH`
 * in `Header`).
 */
export interface Navigation {
  primary: NavItem[];
  tools: NavItem[];
  admin: NavItem[];
}

/**
 * The navigation a set of capabilities produces. Every entry is gated on the
 * same flag that guards the page it leads to, so the nav never offers a
 * destination the guard will turn the reader away from.
 */
export function navigationFor(capabilities: Capabilities): Navigation {
  return {
    primary: [
      { id: "home", label: "Hjem", href: "/" },
      // Reading the catalogue — Musikant (active projects only), Arkivleser,
      // Noteansvarlig or Admin. Without one of them the list has nothing in it.
      ...(capabilities.canAccessCatalog
        ? [{ id: "archive", label: "Arkivliste", href: "/archive" }]
        : []),
      // Project admin — Admin, Noteansvarlig or Prosjektleder.
      ...(capabilities.canManageProjects
        ? [{ id: "projects", label: "Prosjekter", href: "/projects" }]
        : []),
      // The roster. No role gates it: `GET /musicians` answers any session, and
      // who plays which stemme is the one thing in the app that belongs to every
      // member equally.
      { id: "roster", label: "Korpset", href: "/roster" },
    ],
    // The practice tools read nothing from the API, so nothing gates them.
    tools: [{ id: "practice", label: "Øving", href: "/practice" }],
    admin: [
      // Music-catalogue admin — Admin or Noteansvarlig.
      ...(capabilities.canManageMusic
        ? [
            { id: "parts", label: "Stemmekatalog", href: "/parts" },
            { id: "categories", label: "Kategorier", href: "/categories" },
          ]
        : []),
      // User administration, and the organization's profile and bands —
      // Admin only.
      ...(capabilities.isAdmin
        ? [
            { id: "users", label: "Brukere", href: "/users" },
            {
              id: "organization",
              label: "Organisasjon",
              href: "/organization",
            },
          ]
        : []),
    ],
  };
}

/**
 * Which top-level section a path belongs to. The project view and set view live
 * *under* Hjem, so Hjem stays active there. Editing screens belong to their
 * admin section (Prosjekter / Arkivliste / …) — add new editor routes here or
 * the nav loses its active section.
 */
export function sectionFor(pathname: string): string {
  if (pathname.startsWith("/archive") || pathname.startsWith("/set/"))
    return "archive";
  if (pathname.startsWith("/projects") || pathname.startsWith("/project/edit"))
    return "projects";
  if (pathname.startsWith("/users") || pathname.startsWith("/user/edit"))
    return "users";
  if (pathname.startsWith("/parts") || pathname.startsWith("/part/edit"))
    return "parts";
  if (pathname.startsWith("/categories")) return "categories";
  if (pathname.startsWith("/organization")) return "organization";
  if (pathname.startsWith("/roster")) return "roster";
  if (pathname.startsWith("/practice")) return "practice";
  return "home"; // "/", "/project/[id]", "/project/[projectId]/set/[id]"
}

/**
 * Where the reader goes when they switch band while on `pathname`, or `null` to
 * stay. Staying is the point — edit a user in SBB, switch to SBB Ung, carry on
 * with the same user there — and the page mounts afresh for the new band. It is
 * left only when it can't follow:
 *
 * - A project belongs to one band, so its pages belong to the band being left —
 *   and opening one switches straight back (`auth.followBand`). Those go to the
 *   list they came from.
 * - Sets, parts and users belong to an organization, so a band in another
 *   organization can't show them; those go to their list too.
 * - A section the new band's roles don't reach goes to Hjem, as its guard would.
 *   The navigation is gated on the same flags as the guards, so being offered in
 *   it is what "allowed" means here.
 */
export function pathAfterBandSwitch(
  pathname: string,
  capabilities: Capabilities,
  organizationChanged: boolean,
): string | null {
  const navigation = navigationFor(capabilities);
  const offered = [
    ...navigation.primary,
    ...navigation.tools,
    ...navigation.admin,
  ];
  const reachable = (path: string) => {
    const section = sectionFor(path);
    return section === "home" || offered.some((item) => item.id === section);
  };
  const listOr = (list: string) => (reachable(list) ? list : "/");

  if (pathname.startsWith("/project/edit/")) return listOr("/projects");
  if (pathname.startsWith("/project/")) return "/";
  if (organizationChanged) {
    if (pathname.startsWith("/set/")) return listOr("/archive");
    if (pathname.startsWith("/part/edit/")) return listOr("/parts");
    if (pathname.startsWith("/user/edit/")) return listOr("/users");
  }
  return reachable(pathname) ? null : "/";
}

/**
 * A link that switches to `bandId` from the page `url` is on: the same page, with
 * `band` added to what it already carries. The root layout carries it out and
 * takes the parameter off again (see `pathAfterBandSwitch`).
 */
export function bandSwitchHref(
  url: { pathname: string; search: string },
  bandId: string,
): string {
  const params = new URLSearchParams(url.search);
  params.set("band", bandId);
  return `${url.pathname}?${params}`;
}
