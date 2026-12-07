import type { CalculatedAmount, FinancialSummary } from "@/lib/api/summary";
import { formatMoney } from "@/lib/format";
import { describeMissing } from "@/lib/missing";

const ROWS = [
  { key: "expenses", label: "Total expenses" },
  { key: "gift_aid", label: "Gift aid" },
  { key: "net_cost", label: "Net cost", strong: true },
  { key: "funding_gap", label: "Funding gap" },
] as const;

function Cell({
  amount,
  strong,
}: {
  amount: CalculatedAmount;
  strong?: boolean;
}) {
  return (
    <td
      className={`py-1.5 pl-1 text-right text-[11px] tabular-nums sm:pl-2 sm:text-sm ${strong ? "font-semibold text-navy-900" : "text-slate-900"}`}
    >
      {formatMoney(amount.value)}
      {!amount.complete && (
        <span className="text-amber-700" aria-hidden="true">
          *
        </span>
      )}
      {!amount.complete && <span className="sr-only"> (incomplete)</span>}
    </td>
  );
}

/**
 * Calculated totals from the Python backend (no math here). Figures that are
 * missing an input are marked with * and the blanks are listed below.
 */
export default function CostTotals({ summary }: { summary: FinancialSummary }) {
  if (!summary.has_costs || !summary.years || !summary.three_year) return null;
  const { years, three_year: total } = summary;
  // The funding gap depends on every input, so its list covers all blanks.
  const missing = describeMissing(total.funding_gap.missing);

  return (
    <div className="mt-6 border-t border-slate-100 pt-4">
      <h3 className="text-sm font-semibold text-navy-900">Calculated totals</h3>
      <p className="mt-0.5 text-xs text-slate-600">
        Net cost = expenses − gift aid. Funding gap = net cost − your
        contribution. Neither goes below $0.
        {summary.currency === "CAD" ? " Amounts are in Canadian dollars." : ""}
      </p>
      <table className="mt-2 w-full table-fixed text-xs sm:text-sm">
        <caption className="sr-only">
          Calculated expenses, gift aid, net cost and funding gap for each year
          and all three years
        </caption>
        <colgroup>
          <col className="w-[23%] sm:w-[30%]" />
          <col />
          <col />
          <col />
          <col className="w-[23%] sm:w-[20%]" />
        </colgroup>
        <thead>
          <tr className="text-xs uppercase tracking-wide text-slate-500">
            <td />
            {years.map((y) => (
              <th
                key={y.academic_year}
                scope="col"
                className="py-1 pl-1 text-right text-[10px] font-semibold sm:text-xs"
              >
                Year {y.academic_year}
              </th>
            ))}
            <th
              scope="col"
              className="py-1 pl-1 text-right text-[10px] font-semibold text-navy-900 sm:text-xs"
            >
              3 years
            </th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr
              key={row.key}
              className={`border-t border-slate-100 ${"strong" in row ? "bg-teal-50/60" : ""}`}
            >
              <th
                scope="row"
                className={`py-1.5 pr-2 text-left ${"strong" in row ? "font-semibold text-navy-900" : "font-normal text-slate-700"}`}
              >
                {row.label}
              </th>
              {years.map((y) => (
                <Cell
                  key={y.academic_year}
                  amount={y[row.key]}
                  strong={"strong" in row}
                />
              ))}
              <Cell amount={total[row.key]} strong />
            </tr>
          ))}
        </tbody>
      </table>
      {missing && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <span className="font-semibold">* Incomplete:</span> these totals only
          add up the amounts you entered. Blank: {missing}. Enter 0 for anything
          that is truly $0.
        </p>
      )}
      <p className="mt-3 text-xs text-slate-500">{summary.disclaimer}</p>
    </div>
  );
}
