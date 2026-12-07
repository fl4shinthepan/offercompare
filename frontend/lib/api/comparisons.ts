/**
 * POST /api/comparisons — compare 2–4 of the user's schools.
 * Python does all the math and decides which school (if any) is lowest.
 */
import { apiFetch } from "@/lib/api/client";
import type { CostScope, ScholarshipType } from "@/lib/api/offers";
import type { AdmissionStatus, School } from "@/lib/api/schools";
import type { CalculatedAmount, Figures } from "@/lib/api/summary";

export const MIN_COMPARE = 2;
export const MAX_COMPARE = 4;

export type ComparedSchool = {
  school_id: string;
  name: string;
  admission_status: AdmissionStatus;
  deposit_deadline: string | null;
  directory: School["directory"];
  currency: "USD" | "CAD";
  cost_scope: CostScope;
  has_offer: boolean;
  has_costs: boolean;
  scholarship_type: ScholarshipType | null;
  scholarship_conditions: string | null;
  minimum_renewal_gpa: string | null;
  years:
    | {
        academic_year: 1 | 2 | 3;
        tuition_and_fees: CalculatedAmount;
        scholarship: string | null;
      }[]
    | null;
  three_year: Figures | null;
};

export type Comparison = {
  schools: ComparedSchool[];
  lowest_net_cost_school_ids: string[];
  ranking_note: string | null;
  disclaimer: string;
};

export const compareSchools = (schoolIds: string[]) =>
  apiFetch<Comparison>("/api/comparisons", {
    method: "POST",
    body: JSON.stringify({ school_ids: schoolIds }),
  });
