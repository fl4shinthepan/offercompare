/**
 * Optional per-school setting: count only tuition + fees, or only living costs.
 *
 * For a student who lives with family at one school (tuition & fees only), or
 * whose tuition is covered by someone else (living costs only). Excluded
 * amounts stay saved; they are greyed out and left out of totals, so turning
 * the setting off brings them back. Aid and contribution rows are never excluded.
 * The backend's `counted_expenses()` uses the same grouping.
 */
import type { CostField, CostScope } from "@/lib/api/offers";

export const TUITION_AND_FEES: readonly CostField[] = [
  "tuition",
  "mandatory_fees",
];
export const LIVING_COSTS: readonly CostField[] = [
  "housing",
  "food",
  "transportation",
  "health_insurance",
  "other_expenses",
];

/** True when this field's amounts are left out of totals for the given scope. */
export function isExcluded(scope: CostScope, field: CostField): boolean {
  if (scope === "tuition_only") return LIVING_COSTS.includes(field);
  if (scope === "living_only") return TUITION_AND_FEES.includes(field);
  return false;
}

export const COST_SCOPE_LABELS: Record<CostScope, string> = {
  all: "All costs",
  tuition_only: "Tuition and fees only",
  living_only: "Living costs only",
};
