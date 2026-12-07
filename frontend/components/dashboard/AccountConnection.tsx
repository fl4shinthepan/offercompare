"use client";

/**
 * Calls the protected FastAPI endpoint GET /api/me with the user's access
 * token. Success proves the whole chain works: Supabase login → token sent
 * to Python → token verified → database queried as this user (RLS).
 */
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, getMe, type MeResponse } from "@/lib/api/client";
import LoadingState from "@/components/ui/LoadingState";
import ErrorMessage from "@/components/ui/ErrorMessage";

type State =
  | { kind: "loading" }
  | { kind: "ok"; me: MeResponse }
  | { kind: "error"; message: string };

export default function AccountConnection() {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      setState({ kind: "ok", me: await getMe() });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        // Token missing or expired: send the user to log in again.
        router.replace("/login?expired=1&next=/dashboard");
        return;
      }
      setState({ kind: "error", message: err instanceof Error ? err.message : "Unknown error." });
    }
  }, [router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (state.kind === "loading") return <LoadingState label="Connecting to your secure data…" />;
  if (state.kind === "error") {
    return <ErrorMessage title="Couldn't load your data" message={state.message} onRetry={() => void load()} />;
  }

  return (
    <p className="flex items-center gap-2 text-sm text-slate-700" data-testid="account-connection-ok">
      <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-teal-500" />
      Secure connection verified. You have {state.me.school_count}{" "}
      {state.me.school_count === 1 ? "school" : "schools"} saved.
    </p>
  );
}
