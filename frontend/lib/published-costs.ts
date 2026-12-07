/**
 * Copy a school's published cost of attendance into the Year 1–3 form.
 *
 * Display/form convenience only: it copies text, does no math. The same
 * one-year figures go into all three years; scholarship, grants and
 * personal contribution are left exactly as the user had them.
 */
import {
  EXPENSE_FIELDS,
  type CostField,
  type PublishedCostOption,
} from "@/lib/api/offers";
import { moneyForInput } from "@/lib/format";

export type YearValues = Record<CostField, string>;

export function fillYearsFromPublished(
  years: YearValues[],
  option: PublishedCostOption,
): YearValues[] {
  const expenses = Object.fromEntries(
    EXPENSE_FIELDS.map((key) => [key, moneyForInput(option[key])]),
  );
  return years.map((year) => ({ ...year, ...expenses }) as YearValues);
}
