import type { MetadataRoute } from "next";
import { metadataOrigin } from "@/lib/site";

// Only the public marketing pages are meant to be indexed (see sitemap.ts).
// Invitation and booking-management URLs are bearer secrets: they also send
// X-Robots-Tag: noindex (src/lib/security/headers.ts), and are listed here so
// well-behaved crawlers never fetch them in the first place.
export default function robots(): MetadataRoute.Robots {
  const origin = metadataOrigin();
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/login", "/signup"],
      disallow: [
        "/api/",
        "/auth/",
        "/dashboard",
        "/leads",
        "/appointments",
        "/assistant",
        "/settings",
        "/no-workspace",
        "/invite/",
        "/book/manage/",
      ],
    },
    sitemap: `${origin}/sitemap.xml`,
  };
}
