/**
 * Display formatting only (no business logic).
 */

/**
 * Format a "YYYY-MM-DD" date for display, e.g. "Apr 15, 2027".
 * Built from parts so the date never shifts a day because of time zones.
 */
export function formatDate(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDaysRemaining(days: number): string {
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `${days} days left`;
}

export function formatLocation(city: string | null, state: string | null): string | null {
  const parts = [city, state].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}
