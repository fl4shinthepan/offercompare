"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ApiError } from "@/lib/api/client";
import { listSchools, type School } from "@/lib/api/schools";
import {
  MAX_COMPARE,
  MIN_COMPARE,
  compareSchools,
  type Comparison,
} from "@/lib/api/comparisons";
import SchoolBadge from "@/components/schools/SchoolBadge";
import ErrorMessage from "@/components/ui/ErrorMessage";
import LoadingState from "@/components/ui/LoadingState";
import ComparisonResults from "@/components/compare/ComparisonResults";

type Result =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; comparison: Comparison };

/** Pick 2–4 schools; the selection lives in the URL (?ids=a,b) so it can be bookmarked. */
export default function CompareView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [schools, setSchools] = useState<School[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [result, setResult] = useState<Result>({ kind: "idle" });
  // The selection is local state (so quick clicks never read a stale URL),
  // mirrored into ?ids= so the comparison can be bookmarked or shared.
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    const idsParam = searchParams.get("ids") ?? "";
    listSchools()
      .then((list) => {
        // Keep only the user's own school IDs from the URL, at most four.
        const own = new Set(list.map((s) => s.id));
        setSelected(
          [...new Set(idsParam.split(",").filter((id) => own.has(id)))].slice(
            0,
            MAX_COMPARE,
          ),
        );
        setSchools(list);
      })
      .catch((err) => {
        if (!(err instanceof ApiError && err.status === 401)) {
          setLoadError(err instanceof Error ? err.message : "Unknown error.");
        }
      });
    // Read the URL once on load; afterwards the state is the source of truth.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedKey = selected.join(",");

  useEffect(() => {
    if (!schools) return;
    router.replace(selectedKey ? `/compare?ids=${selectedKey}` : "/compare", {
      scroll: false,
    });
    if (selected.length < MIN_COMPARE) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setResult({ kind: "loading" });
    compareSchools(selected)
      .then((comparison) => {
        if (!cancelled) setResult({ kind: "ready", comparison });
      })
      .catch((err) => {
        if (cancelled || (err instanceof ApiError && err.status === 401))
          return;
        setResult({
          kind: "error",
          message: err instanceof Error ? err.message : "Unknown error.",
        });
      });
    return () => {
      cancelled = true;
    };
    // selectedKey captures the selection; the array itself changes identity each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKey, schools]);

  function toggle(id: string, checked: boolean) {
    setSelected((prev) =>
      checked
        ? prev.includes(id) || prev.length >= MAX_COMPARE
          ? prev
          : [...prev, id]
        : prev.filter((s) => s !== id),
    );
  }

  if (loadError)
    return (
      <ErrorMessage title="Couldn't load your schools" message={loadError} />
    );
  if (!schools) return <LoadingState label="Loading your schools…" />;

  const full = selected.length >= MAX_COMPARE;

  return (
    <div>
      <Link href="/dashboard" className="text-sm text-teal-700 hover:underline">
        ← Back to dashboard
      </Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-navy-900">
        Compare schools
      </h1>
      <p className="mt-1 text-slate-600">
        Choose two to four schools to see their costs and aid side by side.
      </p>

      {schools.length < MIN_COMPARE ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <h2 className="font-semibold text-navy-900">
            Add at least two schools to compare
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            You have {schools.length === 0 ? "no schools" : "one school"} so
            far.
          </p>
          <Link
            href="/schools/new"
            className="mt-5 inline-flex rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-800"
          >
            Add a school
          </Link>
        </div>
      ) : (
        <fieldset className="mt-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <legend className="px-1 text-sm font-semibold text-navy-900">
            Schools to compare{" "}
            <span className="font-normal text-slate-500">
              ({selected.length} of {MAX_COMPARE} chosen)
            </span>
          </legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {schools.map((school) => {
              const checked = selected.includes(school.id);
              const disabled = !checked && full;
              return (
                <label
                  key={school.id}
                  className={`flex items-center gap-3 rounded-lg border p-2.5 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-teal-200 ${
                    checked
                      ? "border-teal-600 bg-teal-50/60"
                      : "border-slate-200"
                  } ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-slate-50"}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={(e) => toggle(school.id, e.target.checked)}
                    className="size-4 shrink-0 accent-teal-700"
                  />
                  <SchoolBadge
                    name={school.name}
                    shortName={school.directory?.short_name}
                    primaryColor={school.directory?.primary_color}
                    secondaryColor={school.directory?.secondary_color}
                    size="sm"
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-slate-900">
                      {school.name}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {school.admission_status}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
          {full && (
            <p className="mt-3 text-xs text-slate-500">
              That&apos;s the maximum of {MAX_COMPARE}. Uncheck one to choose
              another.
            </p>
          )}
        </fieldset>
      )}

      <div className="mt-8" aria-live="polite">
        {selected.length > 0 && selected.length < MIN_COMPARE && (
          <p className="text-sm text-slate-600">
            Choose one more school to see the comparison.
          </p>
        )}
        {selected.length >= MIN_COMPARE && result.kind === "loading" && (
          <LoadingState label="Comparing…" />
        )}
        {selected.length >= MIN_COMPARE && result.kind === "error" && (
          <ErrorMessage
            title="Couldn't compare these schools"
            message={result.message}
          />
        )}
        {selected.length >= MIN_COMPARE && result.kind === "ready" && (
          <ComparisonResults comparison={result.comparison} />
        )}
      </div>
    </div>
  );
}
