import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import AccountConnection from "@/components/dashboard/AccountConnection";
import LoadingState from "@/components/ui/LoadingState";

export const metadata = { title: "Dashboard" };

/**
 * Protected page. The proxy already redirects signed-out visitors, and
 * requireUser() checks again on the server (defense in depth).
 */
export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingState label="Loading your dashboard…" />}>
        <DashboardContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function DashboardContent({ searchParams }: Pick<PageProps<"/dashboard">, "searchParams">) {
  const user = await requireUser();
  const { welcome } = await searchParams;

  return (
    <>
      {welcome === "1" && (
        <p role="status" className="mb-6 rounded-lg bg-teal-50 p-4 text-sm font-medium text-teal-700">
          Your account was created successfully. Welcome to OfferCompare!
        </p>
      )}

      <h1 className="text-3xl font-semibold tracking-tight text-navy-900">Your dashboard</h1>
      <p className="mt-1 text-slate-600">
        Signed in as <span className="font-medium text-slate-800">{user.email}</span>
      </p>

      <div className="mt-8 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-navy-900">Account status</h2>
        <div className="mt-3">
          <AccountConnection />
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <h2 className="font-semibold text-navy-900">No schools yet</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
          Adding schools, offers and cost comparisons is coming in the next phase of development.
        </p>
      </div>
    </>
  );
}
