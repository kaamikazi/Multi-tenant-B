import type { MetadataRoute } from "next";
import { metadataOrigin } from "@/lib/site";

// Public marketing pages only. Workspace pages need a session, and secret
// links (invitations, booking management) must never be listed.
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = metadataOrigin();
  return [
    { url: `${origin}/`, changeFrequency: "monthly", priority: 1 },
    { url: `${origin}/login`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${origin}/signup`, changeFrequency: "yearly", priority: 0.5 },
  ];
}
