import type { ReactNode } from "react";
import Link from "next/link";
import type { ComparedSchool, Comparison } from "@/lib/api/comparisons";
import type { CalculatedAmount } from "@/lib/api/summary";
import { COST_SCOPE_LABELS } from "@/lib/cost-scope";
import { formatDate, formatMoney } from "@/lib/format";
import SchoolBadge from "@/components/schools/SchoolBadge";
import StatusBadge from "@/components/schools/StatusBadge";

/** A calculated amount; * marks a figure that's missing some inputs. */
function Money({ amount }: { amount: CalculatedAmount | null | undefined }) {
  if (!amount) return <span className="text-slate-400">—</span>;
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

/** Year 1–3 values on separate lines, e.g. "Y1 $60,000". */
function ByYear({ values }: { values: ReactNode[] | null }) {
  if (!values) return <span className="text-slate-400">—</span>;
  return (
    <ul className="space-y-0.5">
      {values.map((v, i) => (
        <li key={i} className="flex justify-between gap-2 sm:justify-start">
          <span className="text-xs text-slate-500">Year {i + 1}</span>
          <span>{v}</span>
        </li>
      ))}
    </ul>
  );
}

const NO_COSTS = <span className="text-sm text-slate-500">No costs saved</span>;

type Row = {
  label: string;
  strong?: boolean;
  render: (s: ComparedSchool) => ReactNode;
};

const ROWS: Row[] = [
  {
    label: "Admission status",
    render: (s) => <StatusBadge status={s.admission_status} />,
  },
  { label: "Deposit deadline", render: (s) => formatDate(s.deposit_deadline) },
  {
    label: "Tuition and fees",
    render: (s) =>
      s.years ? (
        <ByYear
          values={s.years.map((y) => (
            <Money key={y.academic_year} amount={y.tuition_and_fees} />
          ))}
        />
      ) : (
        NO_COSTS
      ),
  },
  {
    label: "Scholarship",
    render: (s) =>
      s.years ? (
        <ByYear
          values={s.years.map((y) => (
            <span key={y.academic_year} className="tabular-nums">
              {formatMoney(y.scholarship)}
            </span>
          ))}
        />
      ) : (
        NO_COSTS
      ),
  },
  {
    label: "3-year expenses",
    render: (s) =>
      s.three_year ? <Money amount={s.three_year.expenses} /> : NO_COSTS,
  },
  {
    label: "3-year gift aid",
    render: (s) =>
      s.three_year ? <Money amount={s.three_year.gift_aid} /> : NO_COSTS,
  },
  {
    label: "3-year net cost",
    strong: true,
    render: (s) =>
      s.three_year ? <Money amount={s.three_year.net_cost} /> : NO_COSTS,
  },
  {
    label: "3-year funding gap",
    render: (s) =>
      s.three_year ? <Money amount={s.three_year.funding_gap} /> : NO_COSTS,
  },
  {
    label: "Scholarship type",
    render: (s) =>
      s.scholarship_type ?? <span className="text-slate-400">—</span>,
  },
  {
    label: "Renewal conditions",
    render: (s) => {
      const parts = [
        s.scholarship_conditions,
        s.minimum_renewal_gpa ? `Minimum GPA ${s.minimum_renewal_gpa}` : null,
      ].filter(Boolean);
      return parts.length ? (
        <span className="whitespace-pre-line text-sm">{parts.join("\n")}</span>
      ) : (
        <span className="text-slate-400">—</span>
      );
    },
  },
];

function SchoolHeading({
  school,
  lowest,
}: {
  school: ComparedSchool;
  lowest: boolean;
}) {
  return (
    <div className="flex items-start gap-2">
      <SchoolBadge
        name={school.name}
        shortName={school.directory?.short_name}
        primaryColor={school.directory?.primary_color}
        secondaryColor={school.directory?.secondary_color}
        size="sm"
      />
      <div className="min-w-0 pt-1 text-left">
        <Link
          href={`/schools/${school.school_id}`}
          className="font-semibold text-navy-900 hover:underline"
        >
          {school.name}
        </Link>
        {lowest && (
          <span className="mt-1 block w-fit rounded-full bg-teal-700 px-2 py-0.5 text-xs font-medium text-white">
            Lowest net cost
          </span>
        )}
        {school.currency === "CAD" && (
          <span className="mt-1 block text-xs font-normal text-slate-500">
            Amounts in Canadian dollars
          </span>
        )}
        {school.cost_scope !== "all" && (
          <span className="mt-1 block text-xs font-normal text-slate-500">
            Counting {COST_SCOPE_LABELS[school.cost_scope].toLowerCase()}
          </span>
        )}
      </div>
    </div>
  );
}

export default function ComparisonResults({
  comparison,
}: {
  comparison: Comparison;
}) {
  const { schools } = comparison;
  const lowest = new Set(comparison.lowest_net_cost_school_ids);
  const anyIncomplete = schools.some((s) =>
    s.three_year ? !s.three_year.funding_gap.complete : false,
  );

  return (
    <section aria-labelledby="results-heading">
      <h2 id="results-heading" className="text-xl font-semibold text-navy-900">
        Side by side
      </h2>
      {comparison.ranking_note && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {comparison.ranking_note}
        </p>
      )}

      {/* Tablets and up: one column per school. */}
      <div className="mt-4 hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm sm:block">
        <table className="w-full table-fixed text-sm">
          <caption className="sr-only">
            Costs, aid and scholarship terms for the selected schools
          </caption>
          <colgroup>
            <col className="w-44" />
            {schools.map((s) => (
              <col key={s.school_id} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <td />
              {schools.map((s) => (
                <th
                  key={s.school_id}
                  scope="col"
                  className={`p-3 align-top font-normal ${lowest.has(s.school_id) ? "bg-teal-50" : ""}`}
                >
                  <SchoolHeading school={s} lowest={lowest.has(s.school_id)} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr
                key={row.label}
                className={`border-t border-slate-100 ${row.strong ? "text-base font-semibold text-navy-900" : ""}`}
              >
                <th
                  scope="row"
                  className={`p-3 text-left align-top ${row.strong ? "font-semibold" : "font-normal text-slate-600"}`}
                >
                  {row.label}
                </th>
                {schools.map((s) => (
                  <td
                    key={s.school_id}
                    className={`p-3 align-top ${lowest.has(s.school_id) ? "bg-teal-50" : ""}`}
                  >
                    {row.render(s)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phones: one card per school. */}
      <ul className="mt-4 space-y-4 sm:hidden">
        {schools.map((s) => (
          <li
            key={s.school_id}
            className={`rounded-xl border bg-white p-4 shadow-sm ${lowest.has(s.school_id) ? "border-teal-600 ring-1 ring-teal-600" : "border-slate-200"}`}
          >
            <SchoolHeading school={s} lowest={lowest.has(s.school_id)} />
            <dl className="mt-3 divide-y divide-slate-100 text-sm">
              {ROWS.map((row) => (
                <div
                  key={row.label}
                  className="flex justify-between gap-4 py-2"
                >
                  <dt
                    className={
                      row.strong
                        ? "font-semibold text-navy-900"
                        : "text-slate-600"
                    }
                  >
                    {row.label}
                  </dt>
                  <dd
                    className={`min-w-0 text-right ${row.strong ? "font-semibold text-navy-900" : "text-slate-900"}`}
                  >
                    {row.render(s)}
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>

      {anyIncomplete && (
        <p className="mt-3 text-xs text-slate-600">
          <span className="font-semibold text-amber-800">*</span> Incomplete:
          some amounts were left blank, so this figure only adds up what was
          entered. Open the school to see which ones.
        </p>
      )}
      <p className="mt-3 text-xs text-slate-500">{comparison.disclaimer}</p>
    </section>
  );
}
