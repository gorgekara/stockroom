/**
 * Dates.
 *
 * Movements carry a full ISO timestamp with an offset, because a pick at
 * 23:40 in Auckland and a pick at 23:40 in Dublin are eleven hours apart and
 * the reports have to agree about which day each one landed on.
 */

/** The day a timestamp falls on, as "YYYY-MM-DD". */
export function dayKey(iso: string): string {
  return new Date(iso).toISOString().slice(0, 10);
}

/** Midnight at the start of the given local day. */
export function startOfDay(iso: string): Date {
  const d = new Date(iso);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** One millisecond before midnight at the end of the given local day. */
export function endOfDay(iso: string): Date {
  const d = new Date(iso);
  d.setHours(23, 59, 59, 999);
  return d;
}

/** Is `iso` on or before the moment `cutoff`? */
export function atOrBefore(iso: string, cutoff: string): boolean {
  return new Date(iso).getTime() <= new Date(cutoff).getTime();
}

/** Whole days between two timestamps, rounded down. Never negative. */
export function daysBetween(from: string, to: string): number {
  const ms = new Date(to).getTime() - new Date(from).getTime();
  return Math.max(0, Math.floor(ms / 86_400_000));
}

/** Sorts oldest first. Stable on equal timestamps. */
export function byTime<T extends { at: string }>(a: T, b: T): number {
  return new Date(a.at).getTime() - new Date(b.at).getTime();
}
