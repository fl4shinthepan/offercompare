import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import CompareView from "@/components/compare/CompareView";
import LoadingState from "@/components/ui/LoadingState";

export const metadata = { title: "Compare schools" };

export default function ComparePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingState label="Loading your schools…" />}>
        <AuthorizedCompare />
      </Suspense>
    </div>
  );
}

async function AuthorizedCompare() {
  await requireUser();
  return <CompareView />;
}
