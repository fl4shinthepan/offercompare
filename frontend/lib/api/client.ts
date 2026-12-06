/**
 * Centralized client for talking to the Python FastAPI backend.
 *
 * Every request to FastAPI goes through `apiFetch`, so things like the
 * base URL, JSON parsing, error handling and (in Phase 2) the
 * `Authorization: Bearer <access token>` header live in one place.
 *
 * NEXT_PUBLIC_API_BASE_URL:
 *   - Local development: http://localhost:8000
 *   - Production: the URL of the deployed FastAPI Vercel project
 *   - Empty string: same origin (used if both apps share one domain)
 */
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

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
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

export type HealthResponse = {
  status: string;
  service: string;
  version: string;
};

export function getHealth(): Promise<HealthResponse> {
  return apiFetch<HealthResponse>("/api/health", { cache: "no-store" });
}
