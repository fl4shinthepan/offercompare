/**
 * Typed functions for the FastAPI offer and cost endpoints.
 *
 * Money travels as strings ("60000.50"), not JavaScript numbers, so no
 * cents are lost to floating-point rounding. The Python backend parses,
 * validates and stores the amounts; this file only moves data.
 */
import { apiFetch } from "@/lib/api/client";

export const SCHOLARSHIP_TYPES = [
  "Guaranteed",
  "Conditional",
  "Other or Unknown",
] as const;
export type ScholarshipType = (typeof SCHOLARSHIP_TYPES)[number];

export type Offer = {
  id: string;
  school_id: string;
  scholarship_type: ScholarshipType;
  scholarship_conditions: string | null;
  minimum_renewal_gpa: string | null;
  scholarship_duration_years: number | null;
  deposit_amount: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

/** What the form sends. Blank strings mean "unknown" and are stored as null. */
export type OfferInput = {
  scholarship_type: ScholarshipType;
  scholarship_conditions: string;
  minimum_renewal_gpa: string;
  scholarship_duration_years: string;
  deposit_amount: string;
  notes: string;
};

export const COST_FIELDS = [
  { key: "tuition", label: "Tuition", group: "Expenses" },
  { key: "mandatory_fees", label: "Mandatory fees", group: "Expenses" },
  { key: "housing", label: "Housing", group: "Expenses" },
  { key: "food", label: "Food", group: "Expenses" },
  { key: "transportation", label: "Transportation", group: "Expenses" },
  { key: "health_insurance", label: "Health insurance", group: "Expenses" },
  { key: "other_expenses", label: "Other expenses", group: "Expenses" },
  { key: "scholarship_amount", label: "Scholarship", group: "Gift aid" },
  { key: "additional_grants", label: "Other grants", group: "Gift aid" },
  {
    key: "personal_contribution",
    label: "Personal contribution",
    group: "Your contribution",
  },
] as const;

export type CostField = (typeof COST_FIELDS)[number]["key"];
export const COST_GROUPS = [
  "Expenses",
  "Gift aid",
  "Your contribution",
] as const;

export type YearCosts = { academic_year: 1 | 2 | 3 } & Record<
  CostField,
  string | null
>;

export type Costs = {
  saved: boolean;
  years: YearCosts[];
  updated_at: string | null;
};

const base = (schoolId: string) =>
  `/api/schools/${encodeURIComponent(schoolId)}`;

/** Resolves to null when no offer has been entered yet. */
export const getOffer = (schoolId: string) =>
  apiFetch<Offer | null>(`${base(schoolId)}/offer`, { cache: "no-store" });

export const saveOffer = (schoolId: string, input: OfferInput) =>
  apiFetch<Offer>(`${base(schoolId)}/offer`, {
    method: "PUT",
    body: JSON.stringify(input),
  });

export const getCosts = (schoolId: string) =>
  apiFetch<Costs>(`${base(schoolId)}/costs`, { cache: "no-store" });

export const saveCosts = (
  schoolId: string,
  years: ({ academic_year: number } & Record<CostField, string>)[],
) =>
  apiFetch<Costs>(`${base(schoolId)}/costs`, {
    method: "PUT",
    body: JSON.stringify({ years }),
  });
