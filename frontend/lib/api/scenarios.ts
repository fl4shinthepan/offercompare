/**
 * POST /api/scenarios/calculate — "what if" scholarship scenarios.
 * Python does the math on a copy; the saved offer is never changed.
 */
import { apiFetch } from "@/lib/api/client";
import type { CostScope } from "@/lib/api/offers";
import type { CalculatedAmount, Figures } from "@/lib/api/summary";

export const SCENARIOS = [
  "original",
  "lost_after_year_1",
  "reduced_50",
  "custom",
] as const;
export type Scenario = (typeof SCENARIOS)[number];

type YearFigures = { academic_year: 1 | 2 | 3 } & Figures;

export type ScenarioResult = {
  school_id: string;
  school_name: string;
  currency: "USD" | "CAD";
  cost_scope: CostScope;
  scenario: Scenario;
  label: string;
  years: {
    academic_year: 1 | 2 | 3;
    original_scholarship: string | null;
    revised_scholarship: string | null;
    original: YearFigures;
    revised: YearFigures;
  }[];
  original: Figures;
  revised: Figures;
  net_cost_difference: CalculatedAmount;
  net_cost_percent_change: string | null;
  hypothetical_note: string;
  disclaimer: string;
};

export type ScenarioRequest = {
  school_id: string;
  scenario: Scenario;
  custom_year_2_scholarship?: string;
  custom_year_3_scholarship?: string;
};

export const calculateScenario = (body: ScenarioRequest) =>
  apiFetch<ScenarioResult>("/api/scenarios/calculate", {
    method: "POST",
    body: JSON.stringify(body),
  });
