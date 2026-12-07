/**
 * Typed functions for the shared law school directory (read-only).
 */
import { apiFetch } from "@/lib/api/client";

export type Country = "US" | "CA";

export type DirectorySchool = {
  id: string;
  name: string;
  short_name: string;
  university: string | null;
  city: string;
  region: string; // state / province code, e.g. "TX", "QC"
  country: Country;
  website_url: string | null;
  primary_color: string;
  secondary_color: string;
  colors_verified: boolean;
};

export function searchDirectory(q: string, country: Country | null, signal?: AbortSignal) {
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  if (country) params.set("country", country);
  const query = params.toString();
  return apiFetch<DirectorySchool[]>(`/api/directory${query ? `?${query}` : ""}`, { signal });
}
