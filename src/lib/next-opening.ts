/**
 * Quiet-day text for the "Open for subscription" section (IP-17): when nothing
 * is open, say when the next IPO opens instead of a bare "none".
 * Dates are compared as UTC calendar days (openDate is stored as a UTC date).
 */
export interface OpeningLike {
  name: string;
  openDate: Date | null;
}

/** "9 Dec" for a UTC date. */
export const formatOpenDay = (d: Date) =>
  d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const fmt = formatOpenDay;

export function nextOpeningText(upcoming: OpeningLike[], now: Date = new Date()): string {
  const fallback = "No IPOs open right now — check Upcoming for what's coming next.";
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const future = upcoming
    .filter((i): i is { name: string; openDate: Date } => i.openDate != null && i.openDate.getTime() >= today)
    .sort((a, b) => a.openDate.getTime() - b.openDate.getTime());
  const next = future[0];
  if (!next) return fallback;
  const days = Math.round((next.openDate.getTime() - today) / 86400000);
  const when = days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
  return `No IPOs open right now. Next: ${next.name} opens ${when} (${fmt(next.openDate)}).`;
}
