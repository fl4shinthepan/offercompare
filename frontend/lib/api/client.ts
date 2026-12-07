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
  ) {
    super(message);
    this.name = "ApiError";
  }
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
    if (!token) throw new ApiError("You are not signed in.", 401);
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
    try {
      const body = await response.json();
      if (typeof body?.detail === "string") message = body.detail;
    } catch {
      // Response was not JSON; keep the generic message.
    }
    throw new ApiError(message, response.status);
  }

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

export type MeResponse = {
  id: string;
  email: string | null;
  school_count: number;
};

export function getMe(): Promise<MeResponse> {
  return apiFetch<MeResponse>("/api/me", { cache: "no-store" });
}
