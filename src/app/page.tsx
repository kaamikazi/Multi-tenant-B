import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Logo } from "@/components/logo";
import { PLANS, type Plan } from "@/lib/billing";

const REPO_URL = "https://github.com/kaamikazi/Multi-tenant-B";
const SECURITY_URL = `${REPO_URL}/blob/main/docs/SECURITY.md`;
const DEMO_BOOKING = "/book/northwind-traders";

// Server Component only: no client JavaScript, no external assets. Icons are
// inline SVG and every color comes from the theme tokens in globals.css, so
// the page follows the visitor's light / dark preference.

const BUTTON_BASE =
  "inline-flex h-11 items-center justify-center gap-2 rounded-md px-5 text-sm font-medium transition";
const BUTTON_PRIMARY = `${BUTTON_BASE} bg-accent text-accent-foreground hover:opacity-90`;
const BUTTON_SECONDARY = `${BUTTON_BASE} border border-line bg-surface hover:border-accent hover:text-accent`;

export default function Home() {
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-accent text-sm font-medium text-accent-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="flex-1 overflow-x-clip outline-none">
        <Hero />
        <Features />
        <SecurityStrip />
        <Pricing />
        <ClosingCta />
      </main>
      <SiteFooter />
    </>
  );
}

// ---------------------------------------------------------------------------
// Header
// ---------------------------------------------------------------------------
function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          <ul className="hidden items-center gap-1 md:flex">
            {[
              ["Features", "#features"],
              ["Security", "#security"],
              ["Pricing", "#pricing"],
            ].map(([label, href]) => (
              <li key={href}>
                <a href={href} className="rounded-md px-3 py-2 text-sm text-muted hover:text-foreground">
                  {label}
                </a>
              </li>
            ))}
          </ul>
          <Link href="/login" className="rounded-md px-3 py-2 text-sm font-medium text-muted hover:text-foreground">
            Sign in
          </Link>
          <Link
            href="/signup"
            className="inline-flex h-9 items-center rounded-md bg-accent px-3.5 text-sm font-medium text-accent-foreground hover:opacity-90"
          >
            Get started
          </Link>
        </nav>
      </div>
    </header>
  );
}

// ---------------------------------------------------------------------------
// Hero
// ---------------------------------------------------------------------------
function Hero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate border-b border-line bg-[radial-gradient(70%_60%_at_50%_0%,color-mix(in_oklab,var(--accent)_16%,transparent),transparent)]"
    >
      <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[1.05fr_1fr]">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted">
            <span aria-hidden className="size-1.5 rounded-full bg-success" />
            Multi-tenant AI SaaS reference build
          </p>
          <h1
            id="hero-title"
            className="mt-5 text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl"
          >
            One platform. Every customer&apos;s data kept apart.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-pretty text-muted">
            Workspaces, roles, Stripe plans, an AI assistant, lead scoring and public booking, with every
            tenant boundary enforced by Postgres Row Level Security rather than by hidden buttons.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/signup" className={BUTTON_PRIMARY}>
              Create a free workspace
              <Icon className="size-4">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </Icon>
            </Link>
            <Link href={DEMO_BOOKING} className={BUTTON_SECONDARY}>
              View live demo booking page
            </Link>
          </div>
          <p className="mt-4 text-xs text-muted">
            Billing runs in Stripe test mode on this demo. No real charges.
          </p>
        </div>
        <IsolationDiagram />
      </div>
    </section>
  );
}

/** Two workspaces running the same query and getting only their own rows. */
function IsolationDiagram() {
  const tenants = [
    {
      name: "Northwind Traders",
      plan: "Pro",
      rows: [
        ["Initech", 86],
        ["Stark Logistics", 74],
        ["Hooli", 61],
      ],
    },
    {
      name: "Globex Health",
      plan: "Free",
      rows: [
        ["Riverside Clinic", 82],
        ["Summit Pediatrics", 77],
        ["Maple Dental", 58],
      ],
    },
  ] as const;

  return (
    <figure className="min-w-0">
      <div className="rounded-2xl border border-line bg-surface p-4 shadow-xl shadow-black/5 sm:p-5">
        <div className="flex items-center justify-between gap-3 rounded-lg bg-background px-3 py-2 font-mono text-xs">
          <span className="truncate">
            <span className="text-accent">select</span> * <span className="text-accent">from</span> leads;
          </span>
          <span className="shrink-0 text-muted">same query</span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_1fr]">
          {tenants.map((t, i) => (
            <TenantPanel key={t.name} tenant={t} divider={i === 0} />
          ))}
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-xs text-foreground">
          <Icon className="mt-px size-4 shrink-0 text-success">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </Icon>
          <span>
            Each session sees only its own workspace. The rule lives in the database, so a forged API call
            or a creative AI prompt gets the same answer.
          </span>
        </div>
      </div>
      <figcaption className="sr-only">
        Illustration: two workspaces run the same query and each receives only its own leads.
      </figcaption>
    </figure>
  );
}

function TenantPanel({
  tenant,
  divider,
}: {
  tenant: { name: string; plan: string; rows: readonly (readonly [string, number])[] };
  divider: boolean;
}) {
  return (
    <>
      <div className="min-w-0 rounded-lg border border-line p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-semibold">{tenant.name}</span>
          <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-accent">
            {tenant.plan}
          </span>
        </div>
        <ul className="mt-3 grid gap-1.5">
          {tenant.rows.map(([company, score]) => (
            <li key={company} className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate text-muted">{company}</span>
              <span className="shrink-0 font-mono tabular-nums">{score}</span>
            </li>
          ))}
        </ul>
      </div>
      {divider && (
        <div aria-hidden className="flex items-center justify-center gap-2 sm:flex-col">
          <span className="h-px flex-1 bg-line sm:h-auto sm:w-px" />
          <span className="rounded-md border border-line bg-background px-1.5 py-1 font-mono text-[10px] font-semibold tracking-wider text-accent">
            RLS
          </span>
          <span className="h-px flex-1 bg-line sm:h-auto sm:w-px" />
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Features
// ---------------------------------------------------------------------------
const FEATURES: { title: string; body: string; icon: ReactNode }[] = [
  {
    title: "Tenant isolation",
    body: "Every row belongs to one workspace, and Row Level Security on every table means users only ever read and write their own. The workspace is derived in the database, never taken from the client.",
    icon: <path d="M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6l7-3zM9 12l2 2 4-4" />,
  },
  {
    title: "Owner, admin and member roles",
    body: "Invitations, removals, role changes, billing and settings are permissioned by RLS policies and checked database functions, and the UI mirrors the same rules.",
    icon: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5M16 4.8a3.5 3.5 0 010 6.4M18.5 14.8c1.6.9 2.7 2.6 3 5.2" />
      </>
    ),
  },
  {
    title: "Stripe plans",
    body: "Free and Pro with Checkout and the Customer Portal. Plan limits are enforced by database triggers, and the plan is written only from verified Stripe state, with daily reconciliation.",
    icon: (
      <>
        <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
        <path d="M2.5 10h19M6.5 15h4" />
      </>
    ),
  },
  {
    title: "AI assistant",
    body: "A Gemini chat that answers questions about the workspace: team, leads, calendar and billing. Its read-only tools query as the signed-in user, so RLS limits what it can see.",
    icon: <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3zM18.5 15l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1z" />,
  },
  {
    title: "Lead scoring",
    body: "A transparent 0 to 100 score from fit, source and recency, with a reason for every point. One SQL function serves both the UI and the assistant.",
    icon: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  },
  {
    title: "Public booking",
    body: "A booking page per workspace and a shared team calendar. An exclusion constraint makes double-booking impossible, with rate limits and an optional CAPTCHA in front.",
    icon: (
      <>
        <rect x="3" y="4.5" width="18" height="16" rx="2.5" />
        <path d="M3 9.5h18M8 2.5v4M16 2.5v4M8 14l2.5 2.5L16 12" />
      </>
    ),
  },
];

function Features() {
  return (
    <section id="features" aria-labelledby="features-title" className="scroll-mt-20">
      <div className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6">
        <SectionIntro
          id="features-title"
          eyebrow="What's inside"
          title="The hard part of a SaaS MVP, already built"
          body="Many customers sharing one app, each seeing only their own data, with different permissions for different people on the same team. Plus the features clients usually ask for next."
        />
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <li key={f.title} className="rounded-xl border border-line bg-surface p-6">
              <span className="grid size-10 place-items-center rounded-lg bg-accent/12 text-accent">
                <Icon className="size-5">{f.icon}</Icon>
              </span>
              <h3 className="mt-4 font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{f.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Security you can verify
// ---------------------------------------------------------------------------
// Counts are taken from the repository: the pgTAP plan() totals in
// supabase/tests and `npm run test:unit`. Update them with the README.
const PROOF = [
  { value: "253", label: "database security assertions", detail: "pgTAP suites run in CI against a throwaway local Supabase stack" },
  { value: "65", label: "unit tests", detail: "Entitlement rules, redirects, CSP, rate limits, CAPTCHA, AI output sanitising" },
  { value: "Stripe", label: "billing tested live", detail: "Checkout, webhooks, renewals on a test clock and cancellations, against real Stripe test mode" },
  { value: "CSP", label: "strict, nonce-based", detail: "Per-request script nonce; images, fonts and connections same-origin only" },
];

function SecurityStrip() {
  return (
    <section id="security" aria-labelledby="security-title" className="scroll-mt-20 border-y border-line bg-surface">
      <div className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6">
        <SectionIntro
          id="security-title"
          eyebrow="Security you can verify"
          title="Claims backed by tests you can run"
          body="Every rule above is checked by an automated suite in the public repository, and CI runs it without any repository secrets."
        />
        <dl className="mt-12 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {PROOF.map((p) => (
            <div key={p.label} className="flex flex-col bg-background p-6">
              <dt className="order-2 mt-1 text-sm font-medium">{p.label}</dt>
              <dd className="order-1 text-4xl font-semibold tracking-tight text-accent tabular-nums">{p.value}</dd>
              <dd className="order-3 mt-2 text-sm text-muted">{p.detail}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-sm text-muted">
          Read how it works in the{" "}
          <a href={SECURITY_URL} className="font-medium text-accent underline-offset-4 hover:underline">
            security notes
          </a>{" "}
          or browse the{" "}
          <a href={REPO_URL} className="font-medium text-accent underline-offset-4 hover:underline">
            source on GitHub
          </a>
          .
        </p>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Pricing
// ---------------------------------------------------------------------------
function Pricing() {
  const plans = Object.keys(PLANS) as Plan[];
  return (
    <section id="pricing" aria-labelledby="pricing-title" className="scroll-mt-20">
      <div className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6">
        <SectionIntro
          id="pricing-title"
          eyebrow="Pricing"
          title="Two plans, enforced by the database"
          body="Seat and AI message limits are checked by database triggers, so they hold even against direct API calls."
          center
        />
        <ul className="mx-auto mt-12 grid max-w-3xl gap-4 md:grid-cols-2">
          {plans.map((key) => {
            const plan = PLANS[key];
            const featured = key === "pro";
            return (
              <li
                key={key}
                className={`relative flex flex-col rounded-2xl border bg-surface p-6 sm:p-8 ${featured ? "border-accent shadow-lg shadow-accent/10" : "border-line"}`}
              >
                {featured && (
                  <span className="absolute -top-3 left-6 rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground">
                    For growing teams
                  </span>
                )}
                <h3 className="text-lg font-semibold">{plan.name}</h3>
                <p className="mt-3 flex items-baseline gap-1">
                  <span className="text-4xl font-semibold tracking-tight">${plan.price}</span>
                  <span className="text-sm text-muted">/ month</span>
                </p>
                <ul className="mt-6 grid gap-3 text-sm">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex gap-2">
                      <Icon className="mt-0.5 size-4 shrink-0 text-accent">
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </Icon>
                      {feature}
                    </li>
                  ))}
                </ul>
                <Link
                  href="/signup"
                  className={`mt-8 ${featured ? BUTTON_PRIMARY : BUTTON_SECONDARY}`}
                >
                  {featured ? "Start free, upgrade to Pro" : "Start on Free"}
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="mt-6 text-center text-xs text-muted">
          Prices in USD. This demo uses Stripe test mode, so no card is ever charged.
        </p>
      </div>
    </section>
  );
}

function ClosingCta() {
  return (
    <section aria-labelledby="cta-title" className="border-t border-line">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-start gap-6 px-4 py-16 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 id="cta-title" className="text-2xl font-semibold tracking-tight">
            See it working in two minutes
          </h2>
          <p className="mt-2 text-muted">
            Create a workspace, invite a teammate, then try to read the other workspace&apos;s data.
          </p>
        </div>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Link href="/signup" className={BUTTON_PRIMARY}>
            Create a free workspace
          </Link>
          <Link href={DEMO_BOOKING} className={BUTTON_SECONDARY}>
            Try the booking page
          </Link>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Footer
// ---------------------------------------------------------------------------
function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1fr_auto]">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-3 text-sm text-muted">
            A portfolio reference build by Imran Ahmed: Next.js, Supabase, Stripe and Gemini.
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-2 text-sm">
          <FooterLink href="/signup">Create a workspace</FooterLink>
          <FooterLink href={REPO_URL}>Source on GitHub</FooterLink>
          <FooterLink href="/login">Sign in</FooterLink>
          <FooterLink href={SECURITY_URL}>Security notes</FooterLink>
          <FooterLink href={DEMO_BOOKING}>Demo booking page</FooterLink>
        </nav>
      </div>
    </footer>
  );
}

function FooterLink({ href, children }: { href: string; children: ReactNode }) {
  const className = "text-muted hover:text-foreground";
  return href.startsWith("/") ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <a href={href} className={className}>
      {children}
    </a>
  );
}

// ---------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------
function SectionIntro({
  id,
  eyebrow,
  title,
  body,
  center = false,
}: {
  id: string;
  eyebrow: string;
  title: string;
  body: string;
  center?: boolean;
}) {
  return (
    <div className={`max-w-2xl ${center ? "mx-auto text-center" : ""}`}>
      <p className="text-sm font-semibold text-accent">{eyebrow}</p>
      <h2 id={id} className="mt-2 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        {title}
      </h2>
      <p className="mt-4 text-pretty text-muted">{body}</p>
    </div>
  );
}

function Icon({ className, children, ...props }: ComponentProps<"svg">) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      {children}
    </svg>
  );
}
