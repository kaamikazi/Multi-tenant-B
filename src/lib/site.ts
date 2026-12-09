import { siteOrigin } from "@/lib/security/urls";

export const SITE_NAME = "TenantFlow";
export const SITE_HEADLINE = "One platform. Every customer's data kept apart.";
export const SITE_DESCRIPTION =
  "Multi-tenant AI SaaS reference build: tenant isolation in Postgres, owner/admin/member roles, Stripe plans, an AI assistant, lead scoring and public booking.";

/**
 * Origin for SEO metadata (metadataBase, robots.txt, sitemap.xml).
 *
 * Uses the same canonical origin as every other absolute link (siteOrigin()),
 * but never throws: a missing setting must not break the build or a page
 * render just because a social preview URL can't be made absolute. Security-
 * relevant links (invitations, auth emails, Stripe redirects) keep calling
 * siteOrigin() directly and still fail loudly when it is misconfigured.
 */
export function metadataOrigin(): string {
  try {
    return siteOrigin();
  } catch {
    return "http://localhost:3000";
  }
}
