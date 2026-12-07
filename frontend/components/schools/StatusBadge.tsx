import type { AdmissionStatus } from "@/lib/api/schools";

const STYLES: Record<AdmissionStatus, string> = {
  "Planning to Apply": "bg-slate-100 text-slate-700",
  Applied: "bg-blue-50 text-blue-800",
  "Under Review": "bg-indigo-50 text-indigo-800",
  Accepted: "bg-teal-100 text-teal-700",
  Waitlisted: "bg-amber-50 text-amber-800",
  Rejected: "bg-red-50 text-red-800",
  Withdrawn: "bg-slate-100 text-slate-500",
};

export default function StatusBadge({ status }: { status: AdmissionStatus }) {
  return (
    <span
      className={`inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STYLES[status]}`}
    >
      {status}
    </span>
  );
}
