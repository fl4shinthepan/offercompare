/**
 * Server-side helpers for reading the signed-in user.
 * This is the single place Server Components ask "who is logged in?".
 */
import "server-only";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type SessionUser = {
  id: string;
  email: string | null;
};

/** Returns the verified user, or null if nobody is signed in. */
export async function getOptionalUser(): Promise<SessionUser | null> {
  // The Supabase client reads the current time (e.g. to check token expiry).
  // io() tells Next.js this must run per request, never in a prerendered shell.
  await io();
  const supabase = await createClient();
  // getClaims() verifies the JWT signature, so a forged cookie is rejected.
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  return { id: data.claims.sub, email: (data.claims.email as string | undefined) ?? null };
}

/** Returns the verified user, or sends the visitor to /login. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getOptionalUser();
  if (!user) redirect("/login");
  return user;
}
