/**
 * Supabase client for code that runs on the SERVER (Server Components).
 * It reads the session from the request's cookies.
 *
 * Create a new client for every request — never share one between users.
 */
import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Server Components cannot set cookies. That's fine: the proxy
            // (proxy.ts) refreshes the session cookie on every request.
          }
        },
      },
    },
  );
}
