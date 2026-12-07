/**
 * Session refresh + route protection, called from the root proxy.ts.
 *
 * Runs before each page request:
 *  1. Lets Supabase refresh an expiring access token and write the new
 *     cookies onto the response.
 *  2. Redirects signed-out visitors away from private pages.
 *  3. Redirects signed-in users away from /login and /register.
 */
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Pages that require a logged-in user (and everything under them).
export const PROTECTED_PREFIXES = ["/dashboard", "/schools", "/compare", "/scenarios", "/settings"];
const AUTH_PAGES = ["/login", "/register"];

function matches(pathname: string, prefixes: string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          // Update the request (so pages rendered now see the new token)...
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          // ...and the response (so the browser stores the new token).
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
          // No-cache headers so a CDN never serves one user's cookies to another.
          Object.entries(headers ?? {}).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value),
          );
        },
      },
    },
  );

  // IMPORTANT: don't add code between createServerClient and getClaims().
  // getClaims() verifies the token's signature (never trust getSession()
  // on the server) and triggers the refresh above when needed.
  const { data } = await supabase.auth.getClaims();
  const isSignedIn = Boolean(data?.claims?.sub);
  const { pathname, search } = request.nextUrl;

  if (!isSignedIn && matches(pathname, PROTECTED_PREFIXES)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return withSessionCookies(NextResponse.redirect(url), supabaseResponse);
  }

  if (isSignedIn && matches(pathname, AUTH_PAGES)) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return withSessionCookies(NextResponse.redirect(url), supabaseResponse);
  }

  // Return supabaseResponse itself so refreshed cookies reach the browser.
  return supabaseResponse;
}

/** Copy refreshed auth cookies + cache headers onto a different response. */
function withSessionCookies(response: NextResponse, supabaseResponse: NextResponse) {
  supabaseResponse.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = supabaseResponse.headers.get(header);
    if (value) response.headers.set(header, value);
  }
  return response;
}
