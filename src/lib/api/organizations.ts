import { createClient } from "./client";
import type {
  Band,
  BandRequest,
  Organization,
  PublicOrganization,
  UpdateOrganizationRequest,
} from "$lib/types";

const client = createClient("2.0");

/**
 * Organizations and their bands. Reading an organization takes a membership in
 * it; changing it, its logo or its bands takes Admin there. An organization or
 * band the caller has no membership in answers 404, not 403.
 */
export const organizations = {
  get: (id: string) => client.get<Organization>(`/organizations/${id}`),

  /**
   * What anyone may see of an organization, signed in or not — its names and a
   * logo path an `<img>` can load with no token. The login page's source, and
   * the logo's everywhere, since the members-only logo would need the token.
   */
  getPublic: (slug: string) =>
    client.get<PublicOrganization>(
      `/organizations/by-slug/${encodeURIComponent(slug)}`,
    ),

  update: (id: string, body: UpdateOrganizationRequest) =>
    client.putNoContent(`/organizations/${id}`, body),

  /**
   * Replaces the logo: PNG, JPEG or WebP, at most 1 MB. The API keeps the file
   * as sent, so nothing here resizes it.
   */
  uploadLogo: (id: string, file: File) => {
    const formData = new FormData();
    formData.append("File", file);
    return client.putForm(`/organizations/${id}/logo`, formData);
  },

  removeLogo: (id: string) => client.del(`/organizations/${id}/logo`),

  /** The organization's bands in their own order, inactive ones flagged. */
  bands: (id: string) => client.get<Band[]>(`/organizations/${id}/bands`),

  /** 409 for a name another band of the organization already has. */
  createBand: (id: string, body: BandRequest) =>
    client.postNoContent(`/organizations/${id}/bands`, body),

  updateBand: (id: string, bandId: string, body: BandRequest) =>
    client.putNoContent(`/organizations/${id}/bands/${bandId}`, body),
};
