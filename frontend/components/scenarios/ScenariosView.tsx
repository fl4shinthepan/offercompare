"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ApiError } from "@/lib/api/client";
import { listSchools, type School } from "@/lib/api/schools";
import {
  calculateScenario,
  type Scenario,
  type ScenarioResult,
} from "@/lib/api/scenarios";
import type { CalculatedAmount } from "@/lib/api/summary";
import { formatMoney, formatMoneyChange } from "@/lib/format";
import ErrorMessage from "@/components/ui/ErrorMessage";
import LoadingState from "@/components/ui/LoadingState";

type Load =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "no-costs" }
  | { kind: "error"; message: string }
  | { kind: "ready"; results: Partial<Record<Scenario, ScenarioResult>> };

const PRESETS: Scenario[] = ["lost_after_year_1", "reduced_50"];

function Money({ amount }: { amount: CalculatedAmount }) {
  return (
    <span className="tabular-nums">
      {formatMoney(amount.value)}
      {!amount.complete && (
        <>
          <span className="text-amber-700" aria-hidden="true">
            *
          </span>
          <span className="sr-only"> (incomplete)</span>
        </>
      )}
    </span>
  );
}

/** Pick a school, then see scenarios B and C, and try a custom D. */
export default function ScenariosView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [schools, setSchools] = useState<School[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [schoolId, setSchoolId] = useState("");
  const [load, setLoad] = useState<Load>({ kind: "idle" });

  useEffect(() => {
    const fromUrl = searchParams.get("school") ?? "";
    listSchools()
      .then((list) => {
        setSchools(list);
        if (list.some((s) => s.id === fromUrl)) setSchoolId(fromUrl);
      })
      .catch((err) => {
        if (!(err instanceof ApiError && err.status === 401)) {
          setLoadError(err instanceof Error ? err.message : "Unknown error.");
        }
      });
    // Read the URL once; afterwards the select is the source of truth.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!schools) return;
    router.replace(schoolId ? `/scenarios?school=${schoolId}` : "/scenarios", {
      scroll: false,
    });
    if (!schoolId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoad({ kind: "idle" });
      return;
    }
    let cancelled = false;
    setLoad({ kind: "loading" });
    Promise.all(
      PRESETS.map((scenario) =>
        calculateScenario({ school_id: schoolId, scenario }),
      ),
    )
      .then(([lost, reduced]) => {
        if (!cancelled)
          setLoad({
            kind: "ready",
            results: { lost_after_year_1: lost, reduced_50: reduced },
          });
      })
      .catch((err) => {
        if (cancelled || (err instanceof ApiError && err.status === 401))
          return;
        if (err instanceof ApiError && err.status === 409) {
          setLoad({ kind: "no-costs" });
        } else {
          setLoad({
            kind: "error",
            message: err instanceof Error ? err.message : "Unknown error.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId, schools]);

  if (loadError)
    return (
      <ErrorMessage title="Couldn't load your schools" message={loadError} />
    );
  if (!schools) return <LoadingState label="Loading your schools…" />;

  const anyResult =
    load.kind === "ready" ? Object.values(load.results)[0] : undefined;

  return (
    <div>
      <Link href="/dashboard" className="text-sm text-teal-700 hover:underline">
        ← Back to dashboard
      </Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-navy-900">
        Scholarship scenarios
      </h1>
      <p className="mt-1 max-w-prose text-slate-600">
        See how your three-year net cost changes if a scholarship isn&apos;t
        renewed in full. These are hypothetical “what if” results, not
        predictions, and your saved offer is never changed.
      </p>

      {schools.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <h2 className="font-semibold text-navy-900">No schools yet</h2>
          <Link
            href="/schools/new"
            className="mt-4 inline-flex rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-800"
          >
            Add a school
          </Link>
        </div>
      ) : (
        <div className="mt-6">
          <label
            htmlFor="scenario-school"
            className="block text-sm font-medium text-slate-800"
          >
            School
          </label>
          <select
            id="scenario-school"
            value={schoolId}
            onChange={(e) => setSchoolId(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 sm:w-96"
          >
            <option value="">Choose a school…</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="mt-8" aria-live="polite">
        {load.kind === "loading" && <LoadingState label="Calculating…" />}
        {load.kind === "error" && (
          <ErrorMessage
            title="Couldn't calculate scenarios"
            message={load.message}
          />
        )}
        {load.kind === "no-costs" && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center">
            <h2 className="font-semibold text-navy-900">No costs saved yet</h2>
            <p className="mt-1 text-sm text-slate-600">
              Enter this school&apos;s offer and Year 1–3 costs first.
            </p>
            <Link
              href={`/schools/${schoolId}/offer`}
              className="mt-4 inline-flex rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800"
            >
              Add offer and costs
            </Link>
          </div>
        )}
        {load.kind === "ready" && anyResult && (
          <>
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-500">
                A — Original offer
              </h2>
              <p className="mt-1 text-3xl font-semibold text-navy-900">
                <Money amount={anyResult.original.net_cost} />
              </p>
              <p className="text-sm text-slate-600">
                Three-year net cost as saved
                {anyResult.currency === "CAD" ? " (Canadian dollars)" : ""}.
                Scholarship:{" "}
                {anyResult.years
                  .map(
                    (y) =>
                      `Year ${y.academic_year} ${formatMoney(y.original_scholarship)}`,
                  )
                  .join(" · ")}
              </p>
            </section>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {PRESETS.map((s) =>
                load.results[s] ? (
                  <ScenarioCard key={s} result={load.results[s]!} />
                ) : null,
              )}
            </div>

            <CustomScenario key={schoolId} schoolId={schoolId} />

            {(!anyResult.original.funding_gap.complete ||
              !anyResult.revised.funding_gap.complete) && (
              <p className="mt-4 text-xs text-slate-600">
                <span className="font-semibold text-amber-800">*</span>{" "}
                Incomplete: some amounts were left blank, so these figures only
                add up what was entered, and no percentage is shown.
              </p>
            )}
            <p className="mt-4 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600">
              {anyResult.hypothetical_note} {anyResult.disclaimer}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

/** One scenario's result. `nested` = shown inside the D section, which already has its heading and box. */
function ScenarioCard({
  result,
  nested = false,
}: {
  result: ScenarioResult;
  nested?: boolean;
}) {
  const diff = result.net_cost_difference;
  const worse = !diff.value.startsWith("-") && diff.value !== "0.00";
  return (
    <section
      aria-label={nested ? result.label : undefined}
      className={
        nested
          ? "border-t border-slate-100 pt-4"
          : "rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      }
    >
      {!nested && (
        <h2 className="font-semibold text-navy-900">{result.label}</h2>
      )}
      <p
        className={`${nested ? "" : "mt-2 "}text-2xl font-semibold text-navy-900`}
      >
        <Money amount={result.revised.net_cost} />
      </p>
      <p className="text-sm text-slate-600">
        3-year net cost, vs <Money amount={result.original.net_cost} />{" "}
        originally
      </p>
      <p
        className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-sm font-medium ${worse ? "bg-amber-50 text-amber-900" : "bg-teal-50 text-teal-800"}`}
      >
        {formatMoneyChange(diff.value)}
        {result.net_cost_percent_change !== null &&
          ` (${result.net_cost_percent_change.startsWith("-") ? "−" + result.net_cost_percent_change.slice(1) : "+" + result.net_cost_percent_change}%)`}
      </p>

      <table className="mt-4 w-full table-fixed text-xs sm:text-sm">
        <caption className="sr-only">
          Year-by-year scholarship and net cost, original and in this scenario
        </caption>
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
            <th scope="col" className="w-[22%] py-1 font-semibold">
              Year
            </th>
            <th scope="col" className="py-1 text-right font-semibold">
              Scholarship
            </th>
            <th scope="col" className="py-1 text-right font-semibold">
              Net cost
            </th>
          </tr>
        </thead>
        <tbody>
          {result.years.map((y) => {
            const changed = y.original_scholarship !== y.revised_scholarship;
            return (
              <tr key={y.academic_year} className="border-t border-slate-100">
                <th
                  scope="row"
                  className="py-1.5 text-left font-normal text-slate-700"
                >
                  Year {y.academic_year}
                </th>
                <td className="py-1.5 text-right tabular-nums">
                  {changed && (
                    <span className="mr-1 text-slate-400 line-through">
                      {formatMoney(y.original_scholarship)}
                    </span>
                  )}
                  {formatMoney(y.revised_scholarship)}
                </td>
                <td className="py-1.5 text-right">
                  <Money amount={y.revised.net_cost} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** Scenario D: the user types the Year 2 and Year 3 scholarship. */
function CustomScenario({ schoolId }: { schoolId: string }) {
  const [year2, setYear2] = useState("");
  const [year3, setYear3] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<ScenarioResult | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      setResult(
        await calculateScenario({
          school_id: schoolId,
          scenario: "custom",
          custom_year_2_scholarship: year2,
          custom_year_3_scholarship: year3,
        }),
      );
    } catch (err) {
      setResult(null);
      if (err instanceof ApiError) {
        setFieldErrors(err.fieldErrors);
        setError(err.message);
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setPending(false);
    }
  }

  const input = (
    id: "custom_year_2_scholarship" | "custom_year_3_scholarship",
    label: string,
    value: string,
    onChange: (v: string) => void,
  ) => (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-800">
        {label}
      </label>
      <div className="relative mt-1">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
        >
          $
        </span>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(fieldErrors[id]) || undefined}
          aria-describedby={fieldErrors[id] ? `${id}-error` : undefined}
          className={`block w-full rounded-lg border bg-white py-2 pr-3 pl-7 text-base text-slate-900 shadow-sm outline-none focus:ring-2 sm:w-44 sm:text-sm ${fieldErrors[id] ? "border-red-400 focus:ring-red-200" : "border-slate-300 focus:border-teal-600 focus:ring-teal-100"}`}
        />
      </div>
      {fieldErrors[id] && (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-700">
          {fieldErrors[id]}
        </p>
      )}
    </div>
  );

  return (
    <section className="mt-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="font-semibold text-navy-900">
        D — Custom Year 2 and Year 3 scholarship
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Year 1 stays as saved. Enter 0 for a year with no scholarship.
      </p>
      <form
        onSubmit={submit}
        noValidate
        className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        {input(
          "custom_year_2_scholarship",
          "Year 2 scholarship",
          year2,
          setYear2,
        )}
        {input(
          "custom_year_3_scholarship",
          "Year 3 scholarship",
          year3,
          setYear3,
        )}
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-60"
        >
          {pending ? "Calculating…" : "Calculate"}
        </button>
      </form>
      {error && Object.keys(fieldErrors).length === 0 && (
        <p className="mt-2 text-sm text-red-700">{error}</p>
      )}
      <div className="mt-4" aria-live="polite">
        {result && <ScenarioCard result={result} nested />}
      </div>
    </section>
  );
}
