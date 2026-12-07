"use client";

/**
 * Add / edit form for a law school. Used by /schools/new and
 * /schools/[id]/edit. The browser does quick checks for instant feedback;
 * FastAPI does the authoritative validation and its per-field messages are
 * shown next to the matching inputs.
 */
import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/api/client";
import {
  ADMISSION_STATUSES,
  createSchool,
  updateSchool,
  type AdmissionStatus,
  type School,
  type SchoolInput,
} from "@/lib/api/schools";
import type { Country, DirectorySchool } from "@/lib/api/directory";
import DirectoryCombobox from "@/components/schools/DirectoryCombobox";
import SchoolBadge from "@/components/schools/SchoolBadge";
import ErrorMessage from "@/components/ui/ErrorMessage";

/** Text inputs; the directory link and country are tracked separately. */
type FormKey = Exclude<keyof SchoolInput, "directory_school_id" | "country">;
type Values = Record<FormKey, string>;
type Errors = Partial<Record<keyof SchoolInput, string>>;

/** The directory entry this school is linked to (for the badge). */
type Linked = {
  id: string;
  name: string;
  short_name: string;
  primary_color: string;
  secondary_color: string;
};

const inputClass = (hasError: boolean) =>
  `mt-1 block w-full rounded-lg border bg-white px-3 py-2.5 text-slate-900 shadow-sm outline-none focus:ring-2 ${
    hasError
      ? "border-red-400 focus:border-red-500 focus:ring-red-200"
      : "border-slate-300 focus:border-teal-600 focus:ring-teal-100"
  }`;

function toValues(school?: School): Values {
  return {
    name: school?.name ?? "",
    city: school?.city ?? "",
    state: school?.state ?? "",
    website_url: school?.website_url ?? "",
    admission_status: school?.admission_status ?? "Planning to Apply",
    offer_received_date: school?.offer_received_date ?? "",
    deposit_deadline: school?.deposit_deadline ?? "",
    notes: school?.notes ?? "",
  };
}

function toLinked(school?: School): Linked | null {
  if (!school?.directory_school_id || !school.directory) return null;
  return {
    id: school.directory_school_id,
    name: school.name,
    ...school.directory,
  };
}

/** Empty inputs are sent as null ("not provided"). */
function toInput(
  values: Values,
  linked: Linked | null,
  country: Country | null,
): SchoolInput {
  const orNull = (v: string) => (v.trim() === "" ? null : v.trim());
  return {
    directory_school_id: linked?.id ?? null,
    country,
    name: values.name.trim(),
    city: orNull(values.city),
    state: orNull(values.state),
    website_url: orNull(values.website_url),
    admission_status: values.admission_status as AdmissionStatus,
    offer_received_date: orNull(values.offer_received_date),
    deposit_deadline: orNull(values.deposit_deadline),
    notes: orNull(values.notes),
  };
}

function Field({
  id,
  label,
  required,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-800">
        {label}
        {required ? (
          <span className="text-red-700" aria-hidden="true">
            {" "}
            *
          </span>
        ) : (
          <span className="font-normal text-slate-500"> (optional)</span>
        )}
      </label>
      {children}
      {hint && !error && (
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

export default function SchoolForm({ school }: { school?: School }) {
  const router = useRouter();
  const isEdit = Boolean(school);
  const [values, setValues] = useState<Values>(() => toValues(school));
  const [linked, setLinked] = useState<Linked | null>(() => toLinked(school));
  const [country, setCountry] = useState<Country | null>(
    school?.country ?? null,
  );
  // New schools start with the directory search; edits start with the fields.
  const [picking, setPicking] = useState(!isEdit);
  const [manualNote, setManualNote] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = (key: keyof Values) => (value: string) =>
    setValues((current) => ({ ...current, [key]: value }));

  function pickFromDirectory(entry: DirectorySchool) {
    // Picking a school overwrites the identity fields; dates/notes are kept.
    setValues((current) => ({
      ...current,
      name: entry.name,
      city: entry.city,
      state: entry.region,
      website_url: entry.website_url ?? "",
    }));
    setLinked({
      id: entry.id,
      name: entry.name,
      short_name: entry.short_name,
      primary_color: entry.primary_color,
      secondary_color: entry.secondary_color,
    });
    setCountry(entry.country);
    setErrors({});
    setPicking(false);
    setManualNote(false);
    // The search box disappears, so move focus to the filled-in name field.
    requestAnimationFrame(() => document.getElementById("name")?.focus());
  }

  function enterManually() {
    setLinked(null);
    setPicking(false);
    setManualNote(true);
    // Move focus to the first field so keyboard users can start typing.
    requestAnimationFrame(() => document.getElementById("name")?.focus());
  }

  const describedBy = (key: keyof Values, hasHint = false) =>
    errors[key] ? `${key}-error` : hasHint ? `${key}-hint` : undefined;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const clientErrors: Errors = {};
    if (!values.name.trim()) clientErrors.name = "School name is required.";
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) return;

    setSaving(true);
    try {
      const input = toInput(values, linked, country);
      const saved = isEdit
        ? await updateSchool(school!.id, input)
        : await createSchool(input);
      router.push(
        `/schools/${saved.id}?saved=${isEdit ? "updated" : "created"}`,
      );
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fieldErrors as Errors);
        setFormError(
          err.status === 404 ? "This school no longer exists." : err.message,
        );
      } else {
        setFormError("Something went wrong. Please try again.");
      }
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {formError && (
        <ErrorMessage title="Couldn't save school" message={formError} />
      )}

      {picking ? (
        <div className="rounded-xl border border-teal-100 bg-teal-50/50 p-4">
          <DirectoryCombobox
            onSelect={pickFromDirectory}
            onManual={enterManually}
            autoFocus={!isEdit}
          />
          {isEdit && (
            <button
              type="button"
              onClick={() => setPicking(false)}
              className="mt-2 text-sm font-medium text-slate-600 hover:underline"
            >
              Cancel
            </button>
          )}
        </div>
      ) : linked ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-teal-100 bg-teal-50/50 p-3">
          <SchoolBadge
            name={linked.name}
            shortName={linked.short_name}
            primaryColor={linked.primary_color}
            secondaryColor={linked.secondary_color}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900">
              {linked.name}
            </p>
            <p className="text-xs text-slate-600">
              Filled from the law school directory. You can still edit the
              details below.
            </p>
          </div>
          <div className="flex gap-3 text-sm font-medium">
            <button
              type="button"
              onClick={() => setPicking(true)}
              className="text-teal-700 hover:underline"
            >
              Change
            </button>
            <button
              type="button"
              onClick={() => {
                setLinked(null);
                setCountry(null);
              }}
              className="text-slate-600 hover:underline"
            >
              Unlink
            </button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-slate-600">
          {manualNote ? "Entering a school manually. " : ""}
          <button
            type="button"
            onClick={() => setPicking(true)}
            className="font-medium text-teal-700 hover:underline"
          >
            Search the law school directory
          </button>{" "}
          to fill in the details automatically.
        </p>
      )}
      {errors.directory_school_id && (
        <p className="text-sm text-red-700">{errors.directory_school_id}</p>
      )}

      <Field id="name" label="School name" required error={errors.name}>
        <input
          id="name"
          value={values.name}
          onChange={(e) => set("name")(e.target.value)}
          maxLength={200}
          required
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={describedBy("name")}
          className={inputClass(Boolean(errors.name))}
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="city" label="City" error={errors.city}>
          <input
            id="city"
            value={values.city}
            onChange={(e) => set("city")(e.target.value)}
            maxLength={100}
            autoComplete="address-level2"
            aria-describedby={describedBy("city")}
            className={inputClass(Boolean(errors.city))}
          />
        </Field>
        <Field id="state" label="State / province" error={errors.state}>
          <input
            id="state"
            value={values.state}
            onChange={(e) => set("state")(e.target.value)}
            maxLength={100}
            autoComplete="address-level1"
            aria-describedby={describedBy("state")}
            className={inputClass(Boolean(errors.state))}
          />
        </Field>
      </div>

      <Field
        id="website_url"
        label="Official website"
        error={errors.website_url}
        hint="For example: law.example.edu"
      >
        <input
          id="website_url"
          type="url"
          inputMode="url"
          value={values.website_url}
          onChange={(e) => set("website_url")(e.target.value)}
          maxLength={500}
          aria-invalid={errors.website_url ? true : undefined}
          aria-describedby={describedBy("website_url", true)}
          className={inputClass(Boolean(errors.website_url))}
        />
      </Field>

      <Field
        id="admission_status"
        label="Admission status"
        required
        error={errors.admission_status}
      >
        <select
          id="admission_status"
          value={values.admission_status}
          onChange={(e) => set("admission_status")(e.target.value)}
          aria-describedby={describedBy("admission_status")}
          className={inputClass(Boolean(errors.admission_status))}
        >
          {ADMISSION_STATUSES.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          id="offer_received_date"
          label="Admissions offer date"
          error={errors.offer_received_date}
        >
          <input
            id="offer_received_date"
            type="date"
            value={values.offer_received_date}
            onChange={(e) => set("offer_received_date")(e.target.value)}
            aria-describedby={describedBy("offer_received_date")}
            className={inputClass(Boolean(errors.offer_received_date))}
          />
        </Field>
        <Field
          id="deposit_deadline"
          label="Enrollment deposit deadline"
          error={errors.deposit_deadline}
        >
          <input
            id="deposit_deadline"
            type="date"
            value={values.deposit_deadline}
            onChange={(e) => set("deposit_deadline")(e.target.value)}
            aria-describedby={describedBy("deposit_deadline")}
            className={inputClass(Boolean(errors.deposit_deadline))}
          />
        </Field>
      </div>

      <Field id="notes" label="Notes" error={errors.notes}>
        <textarea
          id="notes"
          rows={4}
          value={values.notes}
          onChange={(e) => set("notes")(e.target.value)}
          maxLength={5000}
          aria-describedby={describedBy("notes")}
          className={inputClass(Boolean(errors.notes))}
        />
      </Field>

      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
        <Link
          href={isEdit ? `/schools/${school!.id}` : "/dashboard"}
          className="rounded-lg border border-slate-300 px-5 py-2.5 text-center font-medium text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-navy-900 px-5 py-2.5 font-medium text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? "Saving…" : isEdit ? "Save changes" : "Add school"}
        </button>
      </div>
    </form>
  );
}
