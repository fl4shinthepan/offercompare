/**
 * Supabase client for code that runs in the BROWSER (Client Components:
 * the login form, register form, sign-out button, API calls).
 *
 * @supabase/ssr stores the session in cookies (not localStorage), so the
 * server and the proxy can read the same session.
 */
import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
