import { ImageResponse } from "next/og";
import { SITE_HEADLINE, SITE_NAME } from "@/lib/site";

// Shared by app/opengraph-image.tsx and app/twitter-image.tsx. Rendered by
// next/og (Satori) at build time: flexbox and inline styles only, with the
// built-in font, so nothing is fetched from another host.

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_ALT = `${SITE_NAME}: ${SITE_HEADLINE}`;

const INDIGO = "#818cf8";
const PILLS = ["Row Level Security", "Role-based access", "Stripe plans", "AI assistant"];

export function renderOgCard() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: "linear-gradient(135deg, #09090b 0%, #131316 55%, #1e1b4b 100%)",
          color: "#f4f4f5",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 14,
              background: INDIGO,
              color: "#0b0b0f",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 38,
              fontWeight: 700,
            }}
          >
            T
          </div>
          <div style={{ fontSize: 40, fontWeight: 700, letterSpacing: -1 }}>{SITE_NAME}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.08, letterSpacing: -2, maxWidth: 980 }}>
            {SITE_HEADLINE}
          </div>
          <div style={{ fontSize: 30, color: "#a1a1aa", maxWidth: 960 }}>
            Multi-tenant AI SaaS reference build: Next.js, Supabase and Stripe.
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
          {PILLS.map((p) => (
            <div
              key={p}
              style={{
                display: "flex",
                padding: "10px 20px",
                borderRadius: 999,
                border: "2px solid #3f3f46",
                background: "rgba(129, 140, 248, 0.12)",
                color: "#e0e7ff",
                fontSize: 24,
              }}
            >
              {p}
            </div>
          ))}
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
