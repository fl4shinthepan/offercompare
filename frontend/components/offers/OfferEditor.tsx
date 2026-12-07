"use client";

import {
  Fragment,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/api/client";
import { getSchool, type School } from "@/lib/api/schools";
import {
  COST_FIELDS,
  COST_GROUPS,
  SCHOLARSHIP_TYPES,
  getCosts,
  getOffer,
  getPublishedCosts,
  saveCosts,
  saveOffer,
  type CostField,
  type CostScope,
  type OfferInput,
  type PublishedCosts,
} from "@/lib/api/offers";
import { moneyForInput } from "@/lib/format";
import { fillYearsFromPublished } from "@/lib/published-costs";
import { isExcluded } from "@/lib/cost-scope";
import SchoolBadge from "@/components/schools/SchoolBadge";
import { SchoolNotFound } from "@/components/schools/SchoolDetail";
import ErrorMessage from "@/components/ui/ErrorMessage";
import LoadingState from "@/components/ui/LoadingState";

type YearValues = Record<CostField, string>;
type Errors = Record<string, string>;

const TYPE_HINTS: Record<OfferInput["scholarship_type"], string> = {
  Guaranteed: "Renews automatically as long as you stay in good standing.",
  Conditional:
    "Can be reduced or lost if you miss a GPA or class-rank requirement.",
  "Other or Unknown": "Not stated in the offer letter, or something else.",
};

const EMPTY_OFFER: OfferInput = {
  scholarship_type: "Other or Unknown",
  scholarship_conditions: "",
  minimum_renewal_gpa: "",
  scholarship_duration_years: "",
  deposit_amount: "",
  notes: "",
  cost_scope: "all",
};

const emptyYear = (): YearValues =>
  Object.fromEntries(COST_FIELDS.map((f) => [f.key, ""])) as YearValues;

/** Input id for a cost cell, e.g. "y2-housing". The API reports it as "years.1.housing". */
const cellId = (yearIndex: number, field: CostField) =>
  `y${yearIndex + 1}-${field}`;
const apiKeyToCellId = (key: string) => {
  const match = /^years\.(\d)\.(\w+)$/.exec(key);
  return match ? cellId(Number(match[1]), match[2] as CostField) : key;
};

const inputClass = (invalid: boolean, extra = "", muted = false) =>
  `block w-full rounded-lg border py-2 shadow-sm outline-none focus:ring-2 ${extra} ${
    muted ? "bg-slate-100 text-slate-400" : "bg-white text-slate-900"
  } ${
    invalid
      ? "border-red-400 focus:border-red-500 focus:ring-red-200"
      : "border-slate-300 focus:border-teal-600 focus:ring-teal-100"
  }`;

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-800">
        {label}
      </label>
      <div className="mt-1">{children}</div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-slate-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

/** A text input with a "$" in front. Text (not type="number") so "60,000" and cents work. */
function MoneyInput({
  id,
  value,
  onChange,
  invalid,
  label,
  describedBy,
  compact,
  muted,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
  label?: string;
  describedBy?: string;
  compact?: boolean;
  /** Greyed out: the amount is kept but not counted toward totals. */
  muted?: boolean;
}) {
  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-slate-400 ${compact ? "left-2 text-sm" : "left-3"}`}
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
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={inputClass(
          invalid,
          compact
            ? "pl-5 pr-1.5 text-base tabular-nums sm:text-sm"
            : "pl-7 pr-3",
          muted,
        )}
      />
    </div>
  );
}

export default function OfferEditor({ schoolId }: { schoolId: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<
    "loading" | "ready" | "not-found" | "error"
  >("loading");
  const [loadError, setLoadError] = useState("");
  const [school, setSchool] = useState<School | null>(null);
  const [hasOffer, setHasOffer] = useState(false);
  const [offer, setOffer] = useState<OfferInput>(EMPTY_OFFER);
  const [years, setYears] = useState<YearValues[]>([
    emptyYear(),
    emptyYear(),
    emptyYear(),
  ]);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copyMessage, setCopyMessage] = useState("");
  // The school's own published cost of attendance (null if none in the directory).
  const [published, setPublished] = useState<PublishedCosts | null>(null);
  const [optionIndex, setOptionIndex] = useState(0);
  const [costsSaved, setCostsSaved] = useState(false);

  useEffect(() => {
    Promise.all([
      getSchool(schoolId),
      getOffer(schoolId),
      getCosts(schoolId),
      // Optional: if this lookup fails, the form still works without prefill.
      getPublishedCosts(schoolId).catch(() => null),
    ])
      .then(([s, o, c, p]) => {
        setSchool(s);
        if (o) {
          setHasOffer(true);
          setOffer({
            scholarship_type: o.scholarship_type,
            scholarship_conditions: o.scholarship_conditions ?? "",
            minimum_renewal_gpa: o.minimum_renewal_gpa ?? "",
            scholarship_duration_years:
              o.scholarship_duration_years?.toString() ?? "",
            deposit_amount: moneyForInput(o.deposit_amount),
            notes: o.notes ?? "",
            cost_scope: o.cost_scope ?? "all",
          });
        }
        const savedYears = c.years.map(
          (y) =>
            Object.fromEntries(
              COST_FIELDS.map((f) => [f.key, moneyForInput(y[f.key])]),
            ) as YearValues,
        );
        setPublished(p);
        setCostsSaved(c.saved);
        // Prefill only until the user has saved costs once; never overwrite saved edits.
        if (p && !c.saved) {
          setYears(fillYearsFromPublished(savedYears, p.options[0]));
          setCopyMessage(
            `Prefilled from ${s.name}'s ${p.coa_year} published cost of attendance. Review and edit before saving.`,
          );
        } else {
          setYears(savedYears);
        }
        setStatus("ready");
      })
      .catch((err) => {
        if (
          err instanceof ApiError &&
          (err.status === 404 || err.status === 422)
        ) {
          setStatus("not-found");
        } else if (!(err instanceof ApiError && err.status === 401)) {
          setLoadError(err instanceof Error ? err.message : "Unknown error.");
          setStatus("error");
        }
      });
  }, [schoolId]);

  const setOfferField = (key: keyof OfferInput) => (value: string) =>
    setOffer((prev) => ({ ...prev, [key]: value }));

  /** The two checkboxes are exclusive: checking one clears the other; unchecking counts everything. */
  function toggleScope(scope: Exclude<CostScope, "all">, checked: boolean) {
    setOffer((prev) => ({ ...prev, cost_scope: checked ? scope : "all" }));
  }

  function setCell(yearIndex: number, field: CostField, value: string) {
    setYears((prev) =>
      prev.map((y, i) => (i === yearIndex ? { ...y, [field]: value } : y)),
    );
    setCopyMessage("");
  }

  function fillFromPublished(index: number) {
    if (!published) return;
    const option = published.options[index];
    setYears((prev) => fillYearsFromPublished(prev, option));
    setCopyMessage(
      `Expenses filled from the ${published.coa_year} published figures (${option.label}). Scholarship and aid amounts weren't changed.`,
    );
  }

  function chooseOption(index: number) {
    setOptionIndex(index);
    // Before the first save, switching the tuition rate refills right away.
    if (!costsSaved) fillFromPublished(index);
  }

  function copyYearOne() {
    setYears((prev) => [prev[0], { ...prev[0] }, { ...prev[0] }]);
    setCopyMessage(
      "Year 1 copied to Years 2 and 3. Adjust any amounts that change.",
    );
  }

  const describedBy = (id: string, hint = false) =>
    [hint ? `${id}-hint` : null, errors[id] ? `${id}-error` : null]
      .filter(Boolean)
      .join(" ") || undefined;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setErrors({});
    setSaving(true);

    // Step 1: the offer. Costs are attached to it, so it must exist first.
    try {
      await saveOffer(schoolId, offer);
      setHasOffer(true);
    } catch (err) {
      setSaving(false);
      if (err instanceof ApiError) {
        setErrors(err.fieldErrors);
        setFormError(
          err.status === 404 ? "This school no longer exists." : err.message,
        );
        focusFirstError(err.fieldErrors);
      } else {
        setFormError("Something went wrong. Please try again.");
      }
      return;
    }

    // Step 2: all three years in one request (saved together or not at all).
    try {
      await saveCosts(
        schoolId,
        years.map((y, i) => ({ academic_year: i + 1, ...y })),
      );
      router.push(`/schools/${schoolId}?saved=offer`);
      router.refresh();
    } catch (err) {
      setSaving(false);
      const saved =
        "The scholarship details were saved, but the costs were not.";
      if (err instanceof ApiError) {
        const cellErrors = Object.fromEntries(
          Object.entries(err.fieldErrors).map(([k, v]) => [
            apiKeyToCellId(k),
            v,
          ]),
        );
        const count = Object.keys(cellErrors).length;
        setErrors(cellErrors);
        setFormError(
          count
            ? `${saved} Fix the ${count === 1 ? "highlighted amount" : `${count} highlighted amounts`} and save again.`
            : `${saved} ${err.message}`,
        );
        focusFirstError(cellErrors);
      } else {
        setFormError(`${saved} Please try again.`);
      }
    }
  }

  /** Move focus (and scroll) to the first field with an error, in page order. */
  function focusFirstError(fieldErrors: Errors) {
    requestAnimationFrame(() => {
      const ids = Object.keys(fieldErrors).map((k) =>
        k === "notes" ? "offer_notes" : k,
      );
      const first = [
        ...document.querySelectorAll<HTMLElement>("form [id]"),
      ].find((el) => ids.includes(el.id));
      first?.focus();
    });
  }

  if (status === "loading") return <LoadingState label="Loading offer…" />;
  if (status === "not-found") return <SchoolNotFound />;
  if (status === "error")
    return (
      <ErrorMessage title="Couldn't load this offer" message={loadError} />
    );

  return (
    <>
      <Link
        href={`/schools/${schoolId}`}
        className="text-sm text-teal-700 hover:underline"
      >
        ← Back to {school!.name}
      </Link>
      <div className="mt-4 flex items-center gap-4">
        <SchoolBadge
          name={school!.name}
          shortName={school!.directory?.short_name}
          primaryColor={school!.directory?.primary_color}
          secondaryColor={school!.directory?.secondary_color}
          size="md"
        />
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-navy-900 sm:text-3xl">
            {hasOffer ? "Edit offer and costs" : "Add offer and costs"}
          </h1>
          <p className="mt-0.5 truncate text-slate-600">{school!.name}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-6">
        {formError && (
          <ErrorMessage title="Couldn't save everything" message={formError} />
        )}

        <section
          aria-labelledby="scholarship-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8"
        >
          <h2
            id="scholarship-heading"
            className="text-lg font-semibold text-navy-900"
          >
            Scholarship details
          </h2>
          <div className="mt-5 space-y-5">
            <fieldset>
              <legend className="text-sm font-medium text-slate-800">
                Scholarship type
              </legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {SCHOLARSHIP_TYPES.map((type) => (
                  <label
                    key={type}
                    className={`flex cursor-pointer flex-col rounded-lg border p-3 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-teal-200 ${
                      offer.scholarship_type === type
                        ? "border-teal-600 bg-teal-50/60"
                        : "border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium text-slate-900">
                      <input
                        type="radio"
                        name="scholarship_type"
                        value={type}
                        checked={offer.scholarship_type === type}
                        onChange={() => setOfferField("scholarship_type")(type)}
                        className="accent-teal-700"
                      />
                      {type}
                    </span>
                    <span className="mt-1 text-xs text-slate-600">
                      {TYPE_HINTS[type]}
                    </span>
                  </label>
                ))}
              </div>
              {errors.scholarship_type && (
                <p className="mt-1 text-sm text-red-700">
                  {errors.scholarship_type}
                </p>
              )}
            </fieldset>

            <Field
              id="scholarship_conditions"
              label="Renewal conditions"
              hint="Copy the wording from your offer letter, e.g. “Remain in the top 50% of the class.”"
              error={errors.scholarship_conditions}
            >
              <textarea
                id="scholarship_conditions"
                rows={3}
                maxLength={2000}
                value={offer.scholarship_conditions}
                onChange={(e) =>
                  setOfferField("scholarship_conditions")(e.target.value)
                }
                aria-invalid={
                  Boolean(errors.scholarship_conditions) || undefined
                }
                aria-describedby={describedBy("scholarship_conditions", true)}
                className={inputClass(
                  Boolean(errors.scholarship_conditions),
                  "px-3",
                )}
              />
            </Field>

            <div className="grid gap-5 sm:grid-cols-3">
              <Field
                id="minimum_renewal_gpa"
                label="Minimum GPA to renew"
                hint="Leave blank if none."
                error={errors.minimum_renewal_gpa}
              >
                <input
                  id="minimum_renewal_gpa"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="e.g. 3.00"
                  value={offer.minimum_renewal_gpa}
                  onChange={(e) =>
                    setOfferField("minimum_renewal_gpa")(e.target.value)
                  }
                  aria-invalid={
                    Boolean(errors.minimum_renewal_gpa) || undefined
                  }
                  aria-describedby={describedBy("minimum_renewal_gpa", true)}
                  className={inputClass(
                    Boolean(errors.minimum_renewal_gpa),
                    "px-3",
                  )}
                />
              </Field>
              <Field
                id="scholarship_duration_years"
                label="Scholarship lasts"
                error={errors.scholarship_duration_years}
              >
                <select
                  id="scholarship_duration_years"
                  value={offer.scholarship_duration_years}
                  onChange={(e) =>
                    setOfferField("scholarship_duration_years")(e.target.value)
                  }
                  aria-describedby={describedBy("scholarship_duration_years")}
                  className={inputClass(
                    Boolean(errors.scholarship_duration_years),
                    "px-3",
                  )}
                >
                  <option value="">Not specified</option>
                  <option value="1">1 year</option>
                  <option value="2">2 years</option>
                  <option value="3">3 years</option>
                </select>
              </Field>
              <Field
                id="deposit_amount"
                label="Enrollment deposit"
                hint="Amount due to hold your seat."
                error={errors.deposit_amount}
              >
                <MoneyInput
                  id="deposit_amount"
                  value={offer.deposit_amount}
                  onChange={setOfferField("deposit_amount")}
                  invalid={Boolean(errors.deposit_amount)}
                  describedBy={describedBy("deposit_amount", true)}
                />
              </Field>
            </div>

            <Field id="offer_notes" label="Offer notes" error={errors.notes}>
              <textarea
                id="offer_notes"
                rows={3}
                maxLength={5000}
                value={offer.notes}
                onChange={(e) => setOfferField("notes")(e.target.value)}
                aria-invalid={Boolean(errors.notes) || undefined}
                aria-describedby={
                  errors.notes ? "offer_notes-error" : undefined
                }
                className={inputClass(Boolean(errors.notes), "px-3")}
              />
            </Field>
          </div>
        </section>

        <section
          aria-labelledby="costs-heading"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-8"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2
                id="costs-heading"
                className="text-lg font-semibold text-navy-900"
              >
                Costs and aid by year
              </h2>
              <p
                id="costs-help"
                className="mt-1 max-w-prose text-sm text-slate-600"
              >
                Leave an amount blank if you don&apos;t know it yet. Enter 0
                only when it&apos;s confirmed to be $0. Use the school&apos;s
                cost-of-attendance figures for living expenses.
              </p>
            </div>
            <button
              type="button"
              onClick={copyYearOne}
              className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Copy Year 1 to Years 2 and 3
            </button>
          </div>
          {published && (
            <PublishedCostsPanel
              published={published}
              optionIndex={optionIndex}
              onChoose={chooseOption}
              onFill={() => fillFromPublished(optionIndex)}
            />
          )}
          <CostScopeOptions scope={offer.cost_scope} onToggle={toggleScope} />
          <p role="status" className="mt-2 min-h-5 text-sm text-teal-700">
            {copyMessage}
          </p>

          <table className="mt-2 w-full table-fixed border-separate border-spacing-x-1.5 border-spacing-y-1 sm:border-spacing-x-3">
            <caption className="sr-only">
              Costs and aid for Years 1, 2 and 3, in{" "}
              {published?.currency === "CAD" ? "Canadian" : "U.S."} dollars
            </caption>
            <colgroup>
              {/* Phones: labels sit above the inputs, so this column collapses. */}
              <col className="w-0 sm:w-[28%]" />
              <col />
              <col />
              <col />
            </colgroup>
            <thead>
              <tr>
                <td />
                {[1, 2, 3].map((n) => (
                  <th
                    key={n}
                    scope="col"
                    className="pb-1 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"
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
                    className="pt-4 pb-1 text-left text-sm font-semibold text-navy-900"
                  >
                    {group}
                  </th>
                </tr>
                {COST_FIELDS.filter((f) => f.group === group).map((field) => {
                  const excluded = isExcluded(offer.cost_scope, field.key);
                  const notCounted = excluded && (
                    <span className="ml-1 text-xs font-medium text-slate-500">
                      (not counted)
                    </span>
                  );
                  return (
                    <Fragment key={field.key}>
                      <tr className="sm:hidden" aria-hidden="true">
                        <td
                          colSpan={4}
                          className={`pt-2 text-sm ${excluded ? "text-slate-400" : "text-slate-700"}`}
                        >
                          {field.label}
                          {notCounted}
                        </td>
                      </tr>
                      <tr>
                        <th
                          scope="row"
                          className={`p-0 text-left align-top text-sm font-normal sm:py-1 sm:pr-1 ${excluded ? "text-slate-400" : "text-slate-700"}`}
                        >
                          <span className="sr-only sm:not-sr-only sm:block sm:pt-2">
                            {field.label}
                            {notCounted}
                          </span>
                        </th>
                        {years.map((year, i) => {
                          const id = cellId(i, field.key);
                          return (
                            <td key={id} className="align-top">
                              <MoneyInput
                                id={id}
                                compact
                                muted={excluded}
                                label={`${field.label}, Year ${i + 1}${excluded ? " (not counted)" : ""}`}
                                value={year[field.key]}
                                onChange={(v) => setCell(i, field.key, v)}
                                invalid={Boolean(errors[id])}
                                describedBy={
                                  errors[id] ? `${id}-error` : "costs-help"
                                }
                              />
                              {errors[id] && (
                                <p
                                  id={`${id}-error`}
                                  className="mt-0.5 text-xs text-red-700"
                                >
                                  {errors[id]}
                                </p>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    </Fragment>
                  );
                })}
              </tbody>
            ))}
          </table>
          <p className="mt-4 text-xs text-slate-500">
            All figures are your own estimates. Totals, net cost and funding gap
            are calculated when you save and shown on the school page.
          </p>
        </section>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Link
            href={`/schools/${schoolId}`}
            className="rounded-lg border border-slate-300 px-5 py-2.5 text-center font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-navy-900 px-5 py-2.5 font-medium text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save offer and costs"}
          </button>
        </div>
      </form>
    </>
  );
}

/** Two exclusive, optional checkboxes that leave part of the expenses out of totals. */
function CostScopeOptions({
  scope,
  onToggle,
}: {
  scope: CostScope;
  onToggle: (scope: Exclude<CostScope, "all">, checked: boolean) => void;
}) {
  const options = [
    {
      value: "tuition_only",
      label: "Count tuition and fees only",
      hint: "Living costs are covered another way, for example living with family.",
    },
    {
      value: "living_only",
      label: "Count living costs only",
      hint: "Tuition and fees are covered by someone else, for example an employer.",
    },
  ] as const;
  return (
    <fieldset className="mt-4 rounded-xl border border-slate-200 p-4">
      <legend className="px-1 text-sm font-semibold text-navy-900">
        What counts for this school (optional)
      </legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {options.map((o) => (
          <label
            key={o.value}
            className="flex cursor-pointer items-start gap-2 text-sm"
          >
            <input
              type="checkbox"
              checked={scope === o.value}
              onChange={(e) => onToggle(o.value, e.target.checked)}
              aria-describedby={`scope-${o.value}-hint`}
              className="mt-0.5 size-4 accent-teal-700"
            />
            <span>
              <span className="font-medium text-slate-900">{o.label}</span>
              <span
                id={`scope-${o.value}-hint`}
                className="block text-xs text-slate-600"
              >
                {o.hint}
              </span>
            </span>
          </label>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Excluded amounts are greyed out and left out of totals, but kept, so
        unchecking brings them back.
      </p>
    </fieldset>
  );
}

/** The school's published cost of attendance, with a tuition-rate picker and a fill button. */
function PublishedCostsPanel({
  published,
  optionIndex,
  onChoose,
  onFill,
}: {
  published: PublishedCosts;
  optionIndex: number;
  onChoose: (index: number) => void;
  onFill: () => void;
}) {
  const option = published.options[optionIndex];
  return (
    <div className="mt-4 rounded-xl border border-teal-100 bg-teal-50/50 p-4">
      <h3 className="text-sm font-semibold text-navy-900">
        Published cost of attendance
      </h3>
      <p className="mt-0.5 text-sm text-slate-600">
        The school&apos;s own {published.coa_year} one-year budget
        {published.currency === "CAD" ? ", in Canadian dollars" : ""}.{" "}
        <a
          href={option.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-teal-700 hover:underline"
        >
          Source
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </p>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
        {published.options.length > 1 && (
          <div>
            <label
              htmlFor="tuition_rate"
              className="block text-sm font-medium text-slate-800"
            >
              Tuition rate
            </label>
            <select
              id="tuition_rate"
              value={optionIndex}
              onChange={(e) => onChoose(Number(e.target.value))}
              className={inputClass(false, "mt-1 px-3 sm:w-56")}
            >
              {published.options.map((o, i) => (
                <option key={o.tuition_category} value={i}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        )}
        <button
          type="button"
          onClick={onFill}
          className="rounded-lg bg-teal-700 px-3 py-2.5 text-sm font-medium text-white hover:bg-teal-800"
        >
          Fill expenses from published figures
        </button>
      </div>
      <p className="mt-3 text-xs text-slate-600">
        The same one-year figures are used for Years 2 and 3. Schools usually
        raise costs each year, so adjust them if you know the increase. Every
        box stays editable, and what you save is yours.
        {option.notes
          ? ` School's budget: ${option.notes.replace(/\.$/, "")}.`
          : ""}
      </p>
    </div>
  );
}
