"use client";

/**
 * Small Client Component that calls the FastAPI health endpoint from the
 * browser and shows whether the Python backend is reachable.
 *
 * "use client" means this component runs in the browser, so it can use
 * React state (useState) and effects (useEffect).
 */
import { useCallback, useEffect, useState } from "react";
import { getHealth, type HealthResponse } from "@/lib/api/client";
import LoadingState from "@/components/ui/LoadingState";
import ErrorMessage from "@/components/ui/ErrorMessage";

type Status =
  | { kind: "loading" }
  | { kind: "ok"; data: HealthResponse }
  | { kind: "error"; message: string };

export default function ApiStatus() {
  const [status, setStatus] = useState<Status>({ kind: "loading" });

  const check = useCallback(async () => {
    setStatus({ kind: "loading" });
    try {
      const data = await getHealth();
      setStatus({ kind: "ok", data });
    } catch (err) {
      setStatus({
        kind: "error",
        message: err instanceof Error ? err.message : "Unknown error.",
      });
    }
  }, []);

  useEffect(() => {
    // Run the health check once when the component first appears.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void check();
  }, [check]);

  if (status.kind === "loading") {
    return <LoadingState label="Checking the Python API…" />;
  }

  if (status.kind === "error") {
    return (
      <ErrorMessage
        title="Python API unavailable"
        message={status.message}
        onRetry={() => void check()}
      />
    );
  }

  return (
    <p className="flex items-center gap-2 text-sm text-slate-700" data-testid="api-status-ok">
      <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-teal-500" />
      Python API is online ({status.data.service} v{status.data.version}).
    </p>
  );
}
