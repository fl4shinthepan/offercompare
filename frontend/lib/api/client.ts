/**
 * Centralized client for talking to the Python FastAPI backend.
 *
 * Every request to FastAPI goes through `apiFetch`, so the base URL, JSON
 * parsing, error handling and the `Authorization: Bearer <token>` header
 * live in one place.
 *
 * NEXT_PUBLIC_API_BASE_URL:
 *   - Local development: http://localhost:8000
 *   - Production: the URL of the deployed FastAPI Vercel project
 *   - Empty string: same origin (used if both apps share one domain)
 */
import { createClient } from "@/lib/supabase/client";

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    /** Per-field messages from a 422 response, e.g. { name: "School name is required." } */
    public readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Send the user to log in again when the API says the session is gone. */
function redirectToLogin() {
  if (typeof window === "undefined") return;
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  // A full page load (not router.push) so no stale signed-in UI survives.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/login?expired=1&next=${next}`);
}

type ApiFetchOptions = RequestInit & {
  /** Attach the signed-in user's access token (default: true). */
  auth?: boolean;
};

/**
 * Get the current access token from the browser session. The Supabase
 * browser client refreshes it automatically before it expires.
 */
async function getAccessToken(): Promise<string | null> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { auth = true, headers, ...init } = options;

  const authHeaders: Record<string, string> = {};
  if (auth) {
    const token = await getAccessToken();
    if (!token) {
      redirectToLogin();
      throw new ApiError("You are not signed in.", 401);
    }
    authHeaders.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...authHeaders,
        ...headers,
      },
    });
  } catch {
    // Network failure: server down, wrong URL, or blocked by CORS.
    throw new ApiError("Could not reach the OfferCompare API.", 0);
  }

  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    let fieldErrors: Record<string, string> = {};
    try {
      const body = await response.json();
      if (typeof body?.detail === "string") message = body.detail;
      if (body?.errors && typeof body.errors === "object") fieldErrors = body.errors;
    } catch {
      // Response was not JSON; keep the generic message.
    }
    if (response.status === 401 && auth) redirectToLogin();
    throw new ApiError(message, response.status, fieldErrors);
  }

  // 204 No Content (e.g. after DELETE) has no body to parse.
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

// ---------- Endpoints ----------

export type HealthResponse = {
  status: string;
  service: string;
  version: string;
};

export function getHealth(): Promise<HealthResponse> {
  return apiFetch<HealthResponse>("/api/health", { auth: false, cache: "no-store" });
}
