"use client";

/**
 * Dashboard contents: summary cards, upcoming deadlines and the school list.
 * Loads data from FastAPI (GET /api/dashboard and GET /api/schools).
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ApiError } from "@/lib/api/client";
import {
  deleteSchool,
  getDashboardSummary,
  listSchools,
  type DashboardSummary,
  type School,
} from "@/lib/api/schools";
import { formatDate, formatDaysRemaining, formatMoney } from "@/lib/format";
import DashboardCard from "@/components/dashboard/DashboardCard";
import SchoolCard from "@/components/schools/SchoolCard";
import ConfirmDeleteDialog from "@/components/ui/ConfirmDeleteDialog";
import ErrorMessage from "@/components/ui/ErrorMessage";
import LoadingState from "@/components/ui/LoadingState";
import Notice from "@/components/ui/Notice";

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; summary: DashboardSummary; schools: School[] };

const primaryButton =
  "inline-flex items-center justify-center rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-800";

export default function DashboardView() {
  const searchParams = useSearchParams();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [notice, setNotice] = useState<string | null>(
    searchParams.get("welcome") === "1"
      ? "Your account was created successfully. Welcome to OfferCompare!"
      : searchParams.get("deleted") === "1"
        ? "School deleted."
        : null,
  );
  const [pendingDelete, setPendingDelete] = useState<School | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [summary, schools] = await Promise.all([getDashboardSummary(), listSchools()]);
      setState({ kind: "ready", summary, schools });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return; // redirecting to login
      setState({ kind: "error", message: err instanceof Error ? err.message : "Unknown error." });
    }
  }, []);

  useEffect(() => {
    // Fetch on first render; load() only sets state after the request finishes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteSchool(pendingDelete.id);
      setNotice(`${pendingDelete.name} was deleted.`);
      setPendingDelete(null);
      await load();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not delete the school.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-navy-900">Your dashboard</h1>
          <p className="mt-1 text-slate-600">Track your schools, offers and deadlines in one place.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/schools/new" className={primaryButton}>
            Add school
          </Link>
          {state.kind === "ready" && state.schools.length >= 2 && (
            <Link
              href="/compare"
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Compare schools
            </Link>
          )}
          {state.kind === "ready" && state.schools.length >= 1 && (
            <Link
              href="/scenarios"
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Scholarship scenarios
            </Link>
          )}
        </div>
      </div>

      {notice && (
        <div className="mt-6">
          <Notice>{notice}</Notice>
        </div>
      )}

      {state.kind === "loading" && (
        <div className="mt-8">
          <LoadingState label="Loading your schools…" />
        </div>
      )}

      {state.kind === "error" && (
        <div className="mt-8">
          <ErrorMessage
            title="Couldn't load your dashboard"
            message={state.message}
            onRetry={() => {
              setState({ kind: "loading" });
              void load();
            }}
          />
        </div>
      )}

      {state.kind === "ready" && (
        <>
          <section aria-label="Summary" className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <DashboardCard label="Schools added" value={state.summary.total_schools} />
            <DashboardCard
              label="Admissions offers"
              value={state.summary.accepted_schools}
              hint="Schools marked Accepted"
            />
            <DashboardCard
              label="Conditional scholarships"
              value={state.summary.conditional_scholarships}
            />
            <DashboardCard
              label="Lowest 3-year net cost"
              value={formatMoney(state.summary.lowest_three_year_net_cost)}
              hint={
                state.summary.lowest_net_cost_school_name ??
                "Needs a U.S. school with every cost entered"
              }
            />
          </section>

          {state.summary.upcoming_deadlines.length > 0 && (
            <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-navy-900">Upcoming deposit deadlines</h2>
              <ul className="mt-3 divide-y divide-slate-100">
                {state.summary.upcoming_deadlines.map((d) => (
                  <li key={d.school_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <Link href={`/schools/${d.school_id}`} className="font-medium text-navy-900 hover:underline">
                      {d.school_name}
                    </Link>
                    <span className="text-slate-600">
                      {formatDate(d.deposit_deadline)} ·{" "}
                      <span className={d.days_remaining <= 7 ? "font-medium text-amber-800" : undefined}>
                        {formatDaysRemaining(d.days_remaining)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="mt-8">
            <h2 className="text-xl font-semibold text-navy-900">Your schools</h2>
            {state.schools.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <h3 className="font-semibold text-navy-900">No schools yet</h3>
                <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
                  Add the first law school you&apos;re considering. You can enter scholarship and
                  cost details afterwards.
                </p>
                <Link href="/schools/new" className={`${primaryButton} mt-5`}>
                  Add your first school
                </Link>
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {state.schools.map((school) => (
                  <SchoolCard
                    key={school.id}
                    school={school}
                    onDelete={(s) => {
                      setDeleteError(null);
                      setPendingDelete(s);
                    }}
                  />
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <ConfirmDeleteDialog
        open={pendingDelete !== null}
        title={`Delete ${pendingDelete?.name ?? "school"}?`}
        message="This permanently deletes the school and any offer and cost information saved for it. This can't be undone."
        pending={deleting}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
