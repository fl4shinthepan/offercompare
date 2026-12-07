"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ApiError } from "@/lib/api/client";
import {
  COST_FIELDS,
  COST_GROUPS,
  getCosts,
  getOffer,
  type Costs,
  type Offer,
} from "@/lib/api/offers";
import { getSummary, type FinancialSummary } from "@/lib/api/summary";
import { formatMoney } from "@/lib/format";
import { COST_SCOPE_LABELS, isExcluded } from "@/lib/cost-scope";
import ErrorMessage from "@/components/ui/ErrorMessage";
import LoadingState from "@/components/ui/LoadingState";
import CostTotals from "@/components/offers/CostTotals";

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | {
      kind: "ready";
      offer: Offer | null;
      costs: Costs;
      // null if the calculation request failed; the saved amounts still show.
      summary: FinancialSummary | null;
    };

function Detail({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words font-medium text-slate-800">
        {children}
      </dd>
    </div>
  );
}

/** Saved scholarship details and Year 1–3 amounts, shown on the school page. */
export default function OfferSummary({ schoolId }: { schoolId: string }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const editHref = `/schools/${schoolId}/offer`;

  useEffect(() => {
    Promise.all([
      getOffer(schoolId),
      getCosts(schoolId),
      getSummary(schoolId).catch(() => null),
    ])
      .then(([offer, costs, summary]) =>
        setState({ kind: "ready", offer, costs, summary }),
      )
      .catch((err) => {
        if (!(err instanceof ApiError && err.status === 401)) {
          setState({
            kind: "error",
            message: err instanceof Error ? err.message : "Unknown error.",
          });
        }
      });
  }, [schoolId]);

  if (state.kind === "loading") return <LoadingState label="Loading offer…" />;
  if (state.kind === "error")
    return (
      <div className="mt-6">
        <ErrorMessage title="Couldn't load the offer" message={state.message} />
      </div>
    );

  const { offer, costs, summary } = state;

  if (!offer) {
    return (
      <section className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center">
        <h2 className="font-semibold text-navy-900">No financial offer yet</h2>
        <p className="mt-1 text-sm text-slate-600">
          Add the scholarship details and Year 1–3 costs from your offer letter.
        </p>
        <Link
          href={editHref}
          className="mt-4 inline-block rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800"
        >
          Add offer and costs
        </Link>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="offer-heading"
      className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id="offer-heading" className="font-semibold text-navy-900">
          Financial offer
        </h2>
        <Link
          href={editHref}
          className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Edit offer
        </Link>
      </div>

      <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Detail label="Scholarship type">{offer.scholarship_type}</Detail>
        <Detail label="Minimum GPA to renew">
          {offer.minimum_renewal_gpa ?? "—"}
        </Detail>
        <Detail label="Scholarship lasts">
          {offer.scholarship_duration_years
            ? `${offer.scholarship_duration_years} year${offer.scholarship_duration_years > 1 ? "s" : ""}`
            : "—"}
        </Detail>
        <Detail label="Enrollment deposit">
          {formatMoney(offer.deposit_amount)}
        </Detail>
      </dl>
      {(offer.scholarship_conditions || offer.notes) && (
        <dl className="mt-4 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
          {offer.scholarship_conditions && (
            <div>
              <dt className="text-sm text-slate-500">Renewal conditions</dt>
              <dd className="mt-0.5 whitespace-pre-line text-slate-800">
                {offer.scholarship_conditions}
              </dd>
            </div>
          )}
          {offer.notes && (
            <div>
              <dt className="text-sm text-slate-500">Offer notes</dt>
              <dd className="mt-0.5 whitespace-pre-line text-slate-800">
                {offer.notes}
              </dd>
            </div>
          )}
        </dl>
      )}

      <h3 className="mt-6 border-t border-slate-100 pt-4 text-sm font-semibold text-navy-900">
        Costs and aid by year
      </h3>
      {costs.saved ? (
        <>
          {offer.cost_scope !== "all" && (
            <p className="mt-1 text-sm text-slate-600">
              Counting{" "}
              <span className="font-medium text-slate-800">
                {COST_SCOPE_LABELS[offer.cost_scope].toLowerCase()}
              </span>{" "}
              for this school. Greyed-out amounts are kept but not counted.
            </p>
          )}
          <table className="mt-2 w-full table-fixed text-xs sm:text-sm">
            <caption className="sr-only">
              Saved costs and aid for Years 1, 2 and 3
            </caption>
            <colgroup>
              <col className="w-[30%] sm:w-[34%]" />
              <col />
              <col />
              <col />
            </colgroup>
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                <td />
                {[1, 2, 3].map((n) => (
                  <th
                    key={n}
                    scope="col"
                    className="py-1 text-right font-semibold"
                  >
                    Year {n}
                  </th>
                ))}
              </tr>
            </thead>
            {COST_GROUPS.map((group) => (
              <tbody key={group}>
                <tr>
                  <th
                    scope="rowgroup"
                    colSpan={4}
                    className="pt-3 pb-1 text-left text-xs font-semibold text-slate-500"
                  >
                    {group}
                  </th>
                </tr>
                {COST_FIELDS.filter((f) => f.group === group).map((field) => {
                  const excluded = isExcluded(offer.cost_scope, field.key);
                  return (
                    <tr
                      key={field.key}
                      className={`border-t border-slate-100 ${excluded ? "bg-slate-50" : ""}`}
                    >
                      <th
                        scope="row"
                        className={`py-1.5 pr-2 text-left font-normal ${excluded ? "text-slate-400" : "text-slate-700"}`}
                      >
                        {field.label}
                        {excluded && (
                          <span className="block text-xs">not counted</span>
                        )}
                      </th>
                      {costs.years.map((year) => (
                        <td
                          key={year.academic_year}
                          className={`py-1.5 text-right tabular-nums ${excluded ? "text-slate-400 line-through" : year[field.key] === null ? "text-slate-400" : "text-slate-900"}`}
                        >
                          {formatMoney(year[field.key])}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
          <p className="mt-3 text-xs text-slate-500">
            “—” means not entered yet (unknown), which is different from $0.
          </p>
          {summary ? (
            <>
              <CostTotals summary={summary} />
              <Link
                href={`/scenarios?school=${schoolId}`}
                className="mt-3 inline-block text-sm font-medium text-teal-700 hover:underline"
              >
                What if the scholarship changes? Try scenarios →
              </Link>
            </>
          ) : (
            <p className="mt-4 text-sm text-amber-800">
              Totals couldn&apos;t be calculated right now. Reload the page to
              try again.
            </p>
          )}
        </>
      ) : (
        <p className="mt-1 text-sm text-slate-600">
          No costs entered yet.{" "}
          <Link
            href={editHref}
            className="font-medium text-teal-700 hover:underline"
          >
            Add Year 1–3 costs
          </Link>
        </p>
      )}
    </section>
  );
}
