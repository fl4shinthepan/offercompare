/**
 * Calculated financial summary from FastAPI (GET /api/schools/{id}/summary).
 *
 * All math happens in Python with Decimal. This file only describes the
 * response; the frontend never recalculates.
 */
import { apiFetch } from "@/lib/api/client";
import type { CostField, CostScope } from "@/lib/api/offers";

export type MissingValue = { academic_year: 1 | 2 | 3; field: CostField };

/** A figure plus the blank inputs it couldn't include (incomplete = not all entered). */
export type CalculatedAmount = {
  value: string;
  complete: boolean;
  missing: MissingValue[];
};

export type Figures = {
  expenses: CalculatedAmount;
  gift_aid: CalculatedAmount;
  net_cost: CalculatedAmount;
  funding_gap: CalculatedAmount;
};

export type FinancialSummary = {
  school_id: string;
  currency: "USD" | "CAD";
  cost_scope: CostScope;
  has_costs: boolean;
  years: ({ academic_year: 1 | 2 | 3 } & Figures)[] | null;
  three_year: Figures | null;
  disclaimer: string;
};

export const getSummary = (schoolId: string) =>
  apiFetch<FinancialSummary>(
    `/api/schools/${encodeURIComponent(schoolId)}/summary`,
    { cache: "no-store" },
  );
