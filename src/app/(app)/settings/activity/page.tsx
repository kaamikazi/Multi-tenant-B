import type { Metadata } from "next";
import Link from "next/link";
import { Alert, Card, PageHeader } from "@/components/ui";
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_PAGE_SIZE,
  actorLabel,
  asCategory,
  categoryOf,
  encodeCursor,
  olderThanFilter,
  parseCursor,
  relativeTime,
  type ActivityCategory,
} from "@/lib/activity";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Activity · TenantFlow" };

const CATEGORY_BADGE: Record<Exclude<ActivityCategory, "all">, string> = {
  team: "bg-accent/15 text-accent",
  workspace: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  leads: "bg-success/15 text-success",
  appointments: "bg-zinc-500/15 text-muted",
};

export default async function ActivityPage({ searchParams }: PageProps<"/settings/activity">) {
  // Owners and admins only. RLS enforces the same rule: for anyone else the
  // query below returns no rows.
  const member = await requireRole("owner", "admin");
  const params = await searchParams;
  const category = asCategory(params.category);
  const cursor = parseCursor(params.before);

  // The user's own client: RLS scopes every row to their tenant.
  const supabase = await createClient();
  let query = supabase
    .from("activity")
    .select("id, created_at, actor_id, action, subject_type, summary, metadata")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(ACTIVITY_PAGE_SIZE + 1);
  const subjects = ACTIVITY_CATEGORIES[category].subjects;
  if (subjects) query = query.in("subject_type", subjects);
  if (cursor) query = query.or(olderThanFilter(cursor));

  const [{ data, error }, { data: team }] = await Promise.all([
    query,
    supabase.from("users").select("id, full_name, email"),
  ]);
  const rows = data ?? [];
  const entries = rows.slice(0, ACTIVITY_PAGE_SIZE);
  const older = rows.length > ACTIVITY_PAGE_SIZE ? entries[entries.length - 1] : null;
  const names = new Map((team ?? []).map((u) => [u.id, u.full_name ?? u.email]));

  const href = (patch: { category?: ActivityCategory; before?: string | null }) => {
    const next = new URLSearchParams();
    const c = patch.category ?? category;
    if (c !== "all") next.set("category", c);
    const before = patch.before === undefined ? null : patch.before;
    if (before) next.set("before", before);
    const qs = next.toString();
    return qs ? `/settings/activity?${qs}` : "/settings/activity";
  };

  return (
    <>
      <PageHeader
        title="Activity"
        description={`Who changed what in ${member.tenant.name}. Recorded by the database; visible to owners and admins.`}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <div role="group" aria-label="Category" className="flex flex-wrap gap-1 rounded-lg border border-line bg-surface p-1">
          {(Object.keys(ACTIVITY_CATEGORIES) as ActivityCategory[]).map((c) => (
            <Link
              key={c}
              href={href({ category: c })}
              aria-current={category === c ? "true" : undefined}
              className={`rounded-md px-2.5 py-1 transition ${
                category === c ? "bg-accent text-accent-foreground" : "text-muted hover:text-foreground"
              }`}
            >
              {ACTIVITY_CATEGORIES[c].label}
            </Link>
          ))}
        </div>
      </div>

      {error && <div className="mb-4"><Alert>We couldn&apos;t load the activity log. Try again in a moment.</Alert></div>}

      <Card className="overflow-hidden">
        {entries.length ? (
          <ol className="divide-y divide-line">
            {entries.map((entry) => {
              const cat = categoryOf(entry.subject_type);
              return (
                <li key={entry.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-5 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="break-words">{entry.summary}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {actorLabel(entry, names, member.id)}
                      {cat && (
                        <span className={`ml-2 inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${CATEGORY_BADGE[cat]}`}>
                          {ACTIVITY_CATEGORIES[cat].label}
                        </span>
                      )}
                    </p>
                  </div>
                  <time
                    dateTime={entry.created_at}
                    title={new Date(entry.created_at).toUTCString()}
                    className="shrink-0 whitespace-nowrap text-xs text-muted"
                  >
                    {relativeTime(entry.created_at)}
                  </time>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="px-5 py-10 text-center text-sm text-muted">
            {cursor ? "No older activity." : "Nothing recorded here yet."}
          </p>
        )}
      </Card>

      {(cursor || older) && (
        <nav aria-label="Pagination" className="mt-4 flex justify-between text-sm">
          {cursor ? (
            <Link href={href({ before: null })} className="font-medium text-accent hover:underline">
              ← Latest
            </Link>
          ) : <span />}
          {older && (
            <Link href={href({ before: encodeCursor(older) })} className="font-medium text-accent hover:underline">
              Older →
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
