import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import EditSchool from "@/components/schools/EditSchool";
import LoadingState from "@/components/ui/LoadingState";

export const metadata = { title: "Edit school" };

export default function EditSchoolPage({ params }: PageProps<"/schools/[schoolId]/edit">) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingState label="Loading school…" />}>
        <AuthorizedEdit params={params} />
      </Suspense>
    </div>
  );
}

async function AuthorizedEdit({ params }: Pick<PageProps<"/schools/[schoolId]/edit">, "params">) {
  await requireUser();
  const { schoolId } = await params;
  return <EditSchool schoolId={schoolId} />;
}
