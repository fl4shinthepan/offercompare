/**
 * Turn the API's list of blank inputs into short readable text, e.g.
 * "Housing (Years 1–3), Other grants (Year 2)". Display only, no math.
 */
import { COST_FIELDS, type CostField } from "@/lib/api/offers";
import type { MissingValue } from "@/lib/api/summary";

const LABELS = Object.fromEntries(
  COST_FIELDS.map((f) => [f.key, f.label]),
) as Record<CostField, string>;

function yearsText(years: number[]): string {
  const sorted = [...new Set(years)].sort();
  if (sorted.length === 3) return "Years 1–3";
  if (sorted.length === 1) return `Year ${sorted[0]}`;
  return `Years ${sorted.join(" and ")}`;
}

export function describeMissing(missing: MissingValue[]): string {
  const byField = new Map<CostField, number[]>();
  for (const m of missing) {
    byField.set(m.field, [...(byField.get(m.field) ?? []), m.academic_year]);
  }
  // Keep the form's row order.
  return COST_FIELDS.filter((f) => byField.has(f.key))
    .map((f) => `${LABELS[f.key]} (${yearsText(byField.get(f.key)!)})`)
    .join(", ");
}
