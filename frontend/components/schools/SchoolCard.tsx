import Link from "next/link";
import type { School } from "@/lib/api/schools";
import { formatDate, formatLocation } from "@/lib/format";
import SchoolBadge from "@/components/schools/SchoolBadge";
import StatusBadge from "@/components/schools/StatusBadge";

/** One school in the dashboard list. */
export default function SchoolCard({
  school,
  onDelete,
}: {
  school: School;
  onDelete: (school: School) => void;
}) {
  const location = formatLocation(school.city, school.state);

  return (
    <li className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <SchoolBadge
          name={school.name}
          shortName={school.directory?.short_name}
          primaryColor={school.directory?.primary_color}
          secondaryColor={school.directory?.secondary_color}
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/schools/${school.id}`}
              className="truncate text-lg font-semibold text-navy-900 hover:underline"
            >
              {school.name}
            </Link>
            <StatusBadge status={school.admission_status} />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {location ?? "Location not added"}
            {school.deposit_deadline && (
              <>
                <span aria-hidden="true"> · </span>
                Deposit due {formatDate(school.deposit_deadline)}
              </>
            )}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 gap-2 text-sm">
        <Link
          href={`/schools/${school.id}`}
          className="rounded-lg border border-slate-300 px-3 py-2 font-medium text-slate-700 hover:bg-slate-50"
        >
          View<span className="sr-only"> {school.name}</span>
        </Link>
        <Link
          href={`/schools/${school.id}/edit`}
          className="rounded-lg border border-slate-300 px-3 py-2 font-medium text-slate-700 hover:bg-slate-50"
        >
          Edit<span className="sr-only"> {school.name}</span>
        </Link>
        <button
          type="button"
          onClick={() => onDelete(school)}
          className="rounded-lg border border-red-200 px-3 py-2 font-medium text-red-700 hover:bg-red-50"
        >
          Delete<span className="sr-only"> {school.name}</span>
        </button>
      </div>
    </li>
  );
}
