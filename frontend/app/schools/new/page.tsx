import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import SchoolForm from "@/components/schools/SchoolForm";
import LoadingState from "@/components/ui/LoadingState";

export const metadata = { title: "Add a school" };

export default function NewSchoolPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <Link href="/dashboard" className="text-sm font-medium text-teal-700 hover:underline">
        ← Back to dashboard
      </Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-navy-900">Add a school</h1>
      <p className="mt-1 text-slate-600">
        Start with the basics. You can add scholarship and cost details after saving.
      </p>
      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <Suspense fallback={<LoadingState />}>
          <AuthorizedForm />
        </Suspense>
      </div>
    </div>
  );
}

async function AuthorizedForm() {
  await requireUser();
  return <SchoolForm />;
}
