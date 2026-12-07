import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import DashboardView from "@/components/dashboard/DashboardView";
import LoadingState from "@/components/ui/LoadingState";

export const metadata = { title: "Dashboard" };

/**
 * Protected page. The proxy already redirects signed-out visitors, and
 * requireUser() checks again on the server (defense in depth).
 */
export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingState label="Loading your dashboard…" />}>
        <AuthorizedDashboard />
      </Suspense>
    </div>
  );
}

async function AuthorizedDashboard() {
  await requireUser();
  return <DashboardView />;
}
