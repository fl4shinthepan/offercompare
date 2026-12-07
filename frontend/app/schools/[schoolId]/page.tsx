import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import SchoolDetail from "@/components/schools/SchoolDetail";
import LoadingState from "@/components/ui/LoadingState";

export const metadata = { title: "School details" };

export default function SchoolPage({ params }: PageProps<"/schools/[schoolId]">) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingState label="Loading school…" />}>
        <AuthorizedDetail params={params} />
      </Suspense>
    </div>
  );
}

async function AuthorizedDetail({ params }: Pick<PageProps<"/schools/[schoolId]">, "params">) {
  await requireUser();
  const { schoolId } = await params;
  // The Python API checks ownership; another user's ID returns "not found".
  return <SchoolDetail schoolId={schoolId} />;
}
