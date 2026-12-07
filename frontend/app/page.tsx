import { Suspense } from "react";
import Link from "next/link";
import { getOptionalUser } from "@/lib/auth";
import ApiStatus from "@/components/status/ApiStatus";

const features = [
  {
    title: "Track every school",
    body: "Keep admissions status, deposit deadlines and notes for each school in one dashboard.",
  },
  {
    title: "Three-year cost estimates",
    body: "Enter tuition, fees and living costs for each year and see your total and net cost.",
  },
  {
    title: "Side-by-side comparison",
    body: "Compare two to four schools and see which offer has the lowest estimated net cost.",
  },
  {
    title: "Scholarship scenarios",
    body: "See what happens if a conditional scholarship is lost or reduced after your first year.",
  },
];

// Illustrative example only. Real results are calculated by the Python API.
const exampleRows = [
  { school: "Sample Law School A", expenses: "$240,000", aid: "$90,000", net: "$150,000", best: true },
  { school: "Sample Law School B", expenses: "$225,000", aid: "$60,000", net: "$165,000", best: false },
];

export default function HomePage() {
  return (
    <div>
      {/* Hero */}
      <section className="bg-navy-900 text-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-2 lg:items-center lg:pt-16">
          <div>
            <p className="text-sm font-medium uppercase tracking-wider text-teal-500">
              Law school offer comparison
            </p>
            <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
              Compare your offers. Understand your costs. Choose with confidence.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-slate-300">
              The biggest scholarship isn&apos;t always the cheapest school. OfferCompare
              puts tuition, living costs, scholarships and renewal conditions side by side
              so you can see what three years will really cost.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              {/* Who is signed in is only known per request, so the buttons stream in. */}
              <Suspense fallback={<span className="h-12" aria-hidden="true" />}>
                <HeroActions />
              </Suspense>
            </div>
          </div>

          {/* Example comparison card */}
          {/* min-w-0 lets this grid item shrink so the table scrolls inside the card on phones */}
          <div className="min-w-0 rounded-2xl bg-white p-5 text-slate-800 shadow-xl sm:p-6">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-semibold text-navy-900">Example comparison</h2>
              <span className="text-xs text-slate-500">Fictional data · 3 years</span>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[22rem] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th scope="col" className="py-2 pr-3 font-medium">School</th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">Expenses</th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">Gift aid</th>
                    <th scope="col" className="py-2 text-right font-medium">Net cost</th>
                  </tr>
                </thead>
                <tbody>
                  {exampleRows.map((row) => (
                    <tr key={row.school} className="border-b border-slate-100 last:border-0">
                      <td className="py-3 pr-3 font-medium">
                        {row.school}
                        {row.best && (
                          <span className="mt-1 block w-fit rounded-full bg-teal-100 px-2 py-0.5 text-xs font-medium text-teal-700">
                            Lowest net cost
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-right tabular-nums">{row.expenses}</td>
                      <td className="py-3 pr-3 text-right tabular-nums">{row.aid}</td>
                      <td className="py-3 text-right font-semibold tabular-nums">{row.net}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-4 rounded-lg bg-teal-50 p-3 text-sm text-teal-700">
              School B has lower total expenses, but after scholarships School A costs{" "}
              <strong>$15,000 less</strong> over three years.
            </p>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-2xl font-semibold tracking-tight text-navy-900">
          Everything you need to weigh your offers
        </h2>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <div key={f.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="font-semibold text-navy-900">{f.title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Disclaimer + API status */}
      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <div className="grid gap-5 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold text-navy-900">Estimates, not advice</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              OfferCompare calculates estimates from the numbers you enter. It is not an
              official financial aid service and does not provide financial advice. Always
              confirm figures with each school&apos;s financial aid office.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold text-navy-900">System status</h2>
            <div className="mt-3">
              <ApiStatus />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

const PRIMARY =
  "rounded-lg bg-teal-500 px-5 py-3 font-medium text-navy-950 hover:bg-teal-100";
const SECONDARY =
  "rounded-lg border border-navy-700 px-5 py-3 font-medium text-white hover:bg-navy-800";

/** Signed in: go to the dashboard. Signed out: create an account or log in. */
async function HeroActions() {
  const user = await getOptionalUser();
  if (user) {
    return (
      <Link href="/dashboard" className={PRIMARY}>
        Go to your dashboard
      </Link>
    );
  }
  return (
    <>
      <Link href="/register" className={PRIMARY}>
        Create a free account
      </Link>
      <Link href="/login" className={SECONDARY}>
        Log in
      </Link>
    </>
  );
}
