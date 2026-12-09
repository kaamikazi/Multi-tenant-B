import type { Json } from "@/lib/supabase/database.types";

// The activity log is written only by database triggers
// (supabase/migrations/20261105000013_activity_log.sql) and read only by
// owners and admins through RLS. This file only filters and displays it.

export const ACTIVITY_PAGE_SIZE = 50;

export const ACTIVITY_CATEGORIES = {
  all: { label: "All activity", subjects: null },
  team: { label: "Team", subjects: ["member", "invitation"] },
  workspace: { label: "Workspace & billing", subjects: ["workspace"] },
  leads: { label: "Leads", subjects: ["lead"] },
  appointments: { label: "Appointments", subjects: ["appointment"] },
} as const satisfies Record<string, { label: string; subjects: readonly string[] | null }>;

export type ActivityCategory = keyof typeof ACTIVITY_CATEGORIES;

export function asCategory(value: unknown): ActivityCategory {
  return typeof value === "string" && Object.hasOwn(ACTIVITY_CATEGORIES, value) ? (value as ActivityCategory) : "all";
}

export function categoryOf(subjectType: string): Exclude<ActivityCategory, "all"> | null {
  for (const [key, c] of Object.entries(ACTIVITY_CATEGORIES)) {
    if (c.subjects && (c.subjects as readonly string[]).includes(subjectType)) return key as Exclude<ActivityCategory, "all">;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Keyset pagination on (created_at desc, id desc)
//
// The cursor is interpolated into a PostgREST filter string, so it is parsed
// strictly: anything that isn't exactly a Postgres timestamp and a UUID is
// treated as "first page".
// ---------------------------------------------------------------------------
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:\d{2})?)$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ActivityCursor = { createdAt: string; id: string };

export function encodeCursor(row: { created_at: string; id: string }): string {
  return `${row.created_at}~${row.id}`;
}

export function parseCursor(value: unknown): ActivityCursor | null {
  if (typeof value !== "string" || value.length > 80) return null;
  const [createdAt, id, ...rest] = value.split("~");
  if (rest.length || !createdAt || !id || !TIMESTAMP.test(createdAt) || !UUID.test(id)) return null;
  return { createdAt, id };
}

/** PostgREST `or` filter for rows strictly older than the cursor. */
export function olderThanFilter(cursor: ActivityCursor): string {
  // Values contain ':' and '.', which PostgREST requires to be quoted.
  return `created_at.lt."${cursor.createdAt}",and(created_at.eq."${cursor.createdAt}",id.lt.${cursor.id})`;
}

// ---------------------------------------------------------------------------
// Display
// ---------------------------------------------------------------------------

/** Who did it: the teammate's current name, their name at the time, or how it happened. */
export function actorLabel(
  entry: { actor_id: string | null; metadata: Json },
  currentNames: Map<string, string>,
  meId?: string,
): string {
  const meta = entry.metadata && typeof entry.metadata === "object" && !Array.isArray(entry.metadata) ? entry.metadata : {};
  if (entry.actor_id) {
    if (entry.actor_id === meId) return "You";
    return currentNames.get(entry.actor_id) ?? (typeof meta.actor_name === "string" ? meta.actor_name : "Former teammate");
  }
  if (meta.via === "booking_page") return "Booking page";
  if (typeof meta.actor_name === "string") return `${meta.actor_name} (former teammate)`;
  return "System";
}

const RTF = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** "just now", "5 minutes ago", "yesterday", "3 days ago", then a date. */
export function relativeTime(iso: string, now: number = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const abs = Math.abs(seconds);
  if (Number.isNaN(seconds)) return "";
  if (abs < 45) return "just now";
  if (abs < 3_600) return RTF.format(Math.round(seconds / 60), "minute");
  if (abs < 86_400) return RTF.format(Math.round(seconds / 3_600), "hour");
  if (abs < 7 * 86_400) return RTF.format(Math.round(seconds / 86_400), "day");
  return new Date(iso).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}
