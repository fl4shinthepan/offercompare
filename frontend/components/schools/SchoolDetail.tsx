"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ApiError } from "@/lib/api/client";
import { deleteSchool, getSchool, type School } from "@/lib/api/schools";
import { formatDate, formatLocation } from "@/lib/format";
import SchoolBadge from "@/components/schools/SchoolBadge";
import StatusBadge from "@/components/schools/StatusBadge";
import ConfirmDeleteDialog from "@/components/ui/ConfirmDeleteDialog";
import ErrorMessage from "@/components/ui/ErrorMessage";
import LoadingState from "@/components/ui/LoadingState";
import Notice from "@/components/ui/Notice";

type State =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "error"; message: string }
  | { kind: "ready"; school: School };

const SAVED_MESSAGES: Record<string, string> = {
  created: "School added.",
  updated: "Changes saved.",
};

export function SchoolNotFound() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
      <h1 className="text-xl font-semibold text-navy-900">School not found</h1>
      <p className="mt-2 text-sm text-slate-600">
        This school doesn&apos;t exist or isn&apos;t part of your account.
      </p>
      <Link
        href="/dashboard"
        className="mt-5 inline-block rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-800"
      >
        Back to dashboard
      </Link>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words font-medium text-slate-800">{children}</dd>
    </div>
  );
}

export default function SchoolDetail({ schoolId }: { schoolId: string }) {
  const router = useRouter();
  const savedMessage = SAVED_MESSAGES[useSearchParams().get("saved") ?? ""];
  const [state, setState] = useState<State>({ kind: "loading" });
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setState({ kind: "ready", school: await getSchool(schoolId) });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 422)) {
        setState({ kind: "not-found" });
      } else if (!(err instanceof ApiError && err.status === 401)) {
        setState({ kind: "error", message: err instanceof Error ? err.message : "Unknown error." });
      }
    }
  }, [schoolId]);

  useEffect(() => {
    // Fetch on first render; load() only sets state after the request finishes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function handleDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteSchool(schoolId);
      router.push("/dashboard?deleted=1");
      router.refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not delete the school.");
      setDeleting(false);
    }
  }

  if (state.kind === "loading") return <LoadingState label="Loading school…" />;
  if (state.kind === "not-found") return <SchoolNotFound />;
  if (state.kind === "error") {
    return (
      <ErrorMessage
        title="Couldn't load this school"
        message={state.message}
        onRetry={() => {
          setState({ kind: "loading" });
          void load();
        }}
      />
    );
  }

  const { school } = state;
  const location = formatLocation(school.city, school.state);

  return (
    <div>
      <Link href="/dashboard" className="text-sm font-medium text-teal-700 hover:underline">
        ← Back to dashboard
      </Link>

      {savedMessage && (
        <div className="mt-4">
          <Notice>{savedMessage}</Notice>
        </div>
      )}

      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <SchoolBadge
            name={school.name}
            shortName={school.directory?.short_name}
            primaryColor={school.directory?.primary_color}
            secondaryColor={school.directory?.secondary_color}
            size="lg"
          />
          <div className="min-w-0">
            <h1 className="break-words text-3xl font-semibold tracking-tight text-navy-900">
              {school.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-slate-600">
              <StatusBadge status={school.admission_status} />
              {location && <span>{location}</span>}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Link
            href={`/schools/${school.id}/edit`}
            className="rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-800"
          >
            Edit school
          </Link>
          <button
            type="button"
            onClick={() => {
              setDeleteError(null);
              setConfirming(true);
            }}
            className="rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50"
          >
            Delete
          </button>
        </div>
      </div>

      <section className="mt-8 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-navy-900">School details</h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <Detail label="Admission status">{school.admission_status}</Detail>
          <Detail label="Location">{location ?? "—"}</Detail>
          <Detail label="Admissions offer date">{formatDate(school.offer_received_date)}</Detail>
          <Detail label="Enrollment deposit deadline">{formatDate(school.deposit_deadline)}</Detail>
          <Detail label="Official website">
            {school.website_url ? (
              <a
                href={school.website_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-teal-700 hover:underline"
              >
                {school.website_url.replace(/^https?:\/\//, "")}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ) : (
              "—"
            )}
          </Detail>
        </dl>
        {school.notes && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <h3 className="text-sm text-slate-500">Notes</h3>
            {/* React escapes this text, so user-entered notes can't inject HTML. */}
            <p className="mt-1 whitespace-pre-line text-slate-800">{school.notes}</p>
          </div>
        )}
      </section>

      <section className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white p-6">
        <h2 className="font-semibold text-navy-900">Financial offer and costs</h2>
        <p className="mt-1 text-sm text-slate-600">
          Scholarship details and three-year cost estimates will be added here in the next
          phase.
        </p>
      </section>

      <ConfirmDeleteDialog
        open={confirming}
        title={`Delete ${school.name}?`}
        message="This permanently deletes the school and any offer and cost information saved for it. This can't be undone."
        pending={deleting}
        error={deleteError}
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
