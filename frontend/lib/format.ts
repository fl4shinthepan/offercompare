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

/**
 * Format a money string from the API ("60000.50") for display ("$60,000.50").
 * Works on the text directly (no JavaScript number), so cents are exact.
 * null means "not entered yet" and shows as a dash; "0.00" shows as "$0".
 */
export function formatMoney(amount: string | null | undefined): string {
  if (amount === null || amount === undefined || amount === "") return "—";
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amount.trim());
  if (!match) return amount;
  const [, whole, cents = ""] = match;
  const withCommas = whole.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const paddedCents = cents.padEnd(2, "0");
  return `$${withCommas}${paddedCents === "00" ? "" : `.${paddedCents}`}`;
}

/** Show a saved money value in an input: "60000.00" becomes "60000"; null becomes "". */
export function moneyForInput(amount: string | null | undefined): string {
  if (!amount) return "";
  return amount.endsWith(".00") ? amount.slice(0, -3) : amount;
}

/**
 * Format a signed money difference from the API ("-15000.00") as "−$15,000"
 * or "+$60,000". Display only; the sign and amount come from Python.
 */
export function formatMoneyChange(amount: string | null | undefined): string {
  if (amount === null || amount === undefined || amount === "") return "—";
  const negative = amount.trim().startsWith("-");
  const formatted = formatMoney(amount.trim().replace(/^[-+]/, ""));
  if (/^\$0(\.0+)?$/.test(formatted)) return "$0";
  return `${negative ? "−" : "+"}${formatted}`;
}
