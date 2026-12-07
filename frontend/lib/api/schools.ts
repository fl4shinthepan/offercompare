/**
 * Typed functions for the FastAPI law school endpoints.
 * These only send and receive data — all validation and business logic
 * happens in the Python backend.
 */
import { apiFetch } from "@/lib/api/client";
import type { Country } from "@/lib/api/directory";

export const ADMISSION_STATUSES = [
  "Planning to Apply",
  "Applied",
  "Under Review",
  "Accepted",
  "Waitlisted",
  "Rejected",
  "Withdrawn",
] as const;

export type AdmissionStatus = (typeof ADMISSION_STATUSES)[number];

export type School = {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
  website_url: string | null;
  admission_status: AdmissionStatus;
  offer_received_date: string | null; // "YYYY-MM-DD"
  deposit_deadline: string | null; // "YYYY-MM-DD"
  notes: string | null;
  directory_school_id: string | null;
  country: Country | null;
  /** Badge colors from the linked directory entry; null for manual entries. */
  directory: { short_name: string; primary_color: string; secondary_color: string } | null;
  created_at: string;
  updated_at: string;
};

/** Fields the user can send when creating or editing a school. */
export type SchoolInput = {
  name: string;
  city: string | null;
  state: string | null;
  website_url: string | null;
  admission_status: AdmissionStatus;
  offer_received_date: string | null;
  deposit_deadline: string | null;
  notes: string | null;
  directory_school_id: string | null;
  country: Country | null;
};

export type DashboardSummary = {
  total_schools: number;
  total_offers: number;
  accepted_schools: number;
  conditional_scholarships: number;
  lowest_three_year_net_cost: string | null;
  lowest_net_cost_school_id: string | null;
  lowest_net_cost_school_name: string | null;
  upcoming_deadlines: {
    school_id: string;
    school_name: string;
    deposit_deadline: string;
    days_remaining: number;
  }[];
};

export const listSchools = () => apiFetch<School[]>("/api/schools", { cache: "no-store" });

export const getSchool = (id: string) =>
  apiFetch<School>(`/api/schools/${encodeURIComponent(id)}`, { cache: "no-store" });

export const createSchool = (input: SchoolInput) =>
  apiFetch<School>("/api/schools", { method: "POST", body: JSON.stringify(input) });

export const updateSchool = (id: string, input: Partial<SchoolInput>) =>
  apiFetch<School>(`/api/schools/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });

export const deleteSchool = (id: string) =>
  apiFetch<void>(`/api/schools/${encodeURIComponent(id)}`, { method: "DELETE" });

export const getDashboardSummary = () =>
  apiFetch<DashboardSummary>("/api/dashboard", { cache: "no-store" });
