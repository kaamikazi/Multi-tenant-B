// Small, pure helpers for turning untrusted form input into safe values.
// No framework imports, so they run unchanged in Next.js and in `node --test`.

/**
 * Returns `value` if it is one of the keys of `options`, else `fallback`.
 *
 * Uses an own-property check on purpose: `value in options` would also accept
 * inherited names such as "toString" or "constructor", which then reach the
 * database as an invalid enum value and surface as a raw Postgres error.
 */
export function pickOption<T extends string>(value: unknown, options: Record<T, unknown>, fallback: T): T {
  return typeof value === "string" && Object.hasOwn(options, value) ? (value as T) : fallback;
}

/**
 * ISO weekday numbers (1 = Monday … 7 = Sunday) from checkbox values: whole
 * numbers in range only, each once, in order. Anything else is dropped.
 */
export function parseWeekdays(values: readonly unknown[]): number[] {
  const days = new Set<number>();
  for (const v of values) {
    if (typeof v !== "string" || !/^[1-7]$/.test(v.trim())) continue;
    days.add(Number(v.trim()));
  }
  return [...days].sort((a, b) => a - b);
}
