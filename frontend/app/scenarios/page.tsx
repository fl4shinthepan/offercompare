import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import ScenariosView from "@/components/scenarios/ScenariosView";
import LoadingState from "@/components/ui/LoadingState";

export const metadata = { title: "Scholarship scenarios" };

export default function ScenariosPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingState label="Loading your schools…" />}>
        <AuthorizedScenarios />
      </Suspense>
    </div>
  );
}

async function AuthorizedScenarios() {
  await requireUser();
  return <ScenariosView />;
}
